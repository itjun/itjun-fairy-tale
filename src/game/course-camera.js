import { Color, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, SRGBColorSpace, WebGLRenderTarget } from 'three';

// 保持人物周围的像素比例不变。只在接近屏幕边沿时逐渐收进远处的地形。
// 距离用半屏表示，接缝处两边斜率都是 1，落脚面经过这里时不会突然变速。
function fitEdge(distance, start, limit) {
  if (distance <= start || limit === 1) return distance;
  const depth = distance - start;
  return start + depth / (1 + depth * (limit - 1) / ((1 - start) * (limit - start)));
}

export function courseFrame(width, height) {
  // 妹妹二段跳约 7.63，低岸落差 5，脚底到身体中心约 1.5。
  const depth = 14.15;
  const reserved = Math.min(58, height * (width <= 650 ? .2 : .145));
  const aboveKeys = (height / 2 - reserved) / depth;
  const keyWidth = width >= 1100 ? 240 : 156;
  const betweenKeys = width <= 650 ? 0 : Math.min((width / 2 - keyWidth) / 7, (height / 2 - 20) / depth);
  // 起跳前半秒的路程、最宽的坑和对岸落脚面合计 10 单位。
  const preview = 10.1;
  const baseScale = Math.min(aboveKeys * 1.1, Math.max(aboveKeys, betweenKeys), width / (2 * preview));
  const scale = baseScale * 1.10;
  const right = width / (2 * scale), top = height / (2 * scale);
  const side = Math.max(1, preview / right);
  const margin = width > 650 && width / 2 - 7 * scale >= keyWidth ? Math.min(24, reserved) : reserved;
  const edge = 1 - 2 * margin / height;
  const low = depth / top;
  const start = .25;
  // 让最深处的台面落在按键上方。空间足够时，直接使用普通正交镜头。
  const bend = low > edge ? 1 / (edge - start) - 1 / (low - start) : 0;
  const bottom = start + (1 - start) / (1 - bend * (1 - start));
  return {
    right, top, side, bottom,
    aspect: width / height,
    obliqueK: 0.21,
    project(point) {
      point.x = Math.sign(point.x) * fitEdge(Math.abs(point.x), .5, side);
      point.y = -fitEdge(-point.y, start, bottom);
      const ax = Math.abs(point.x), ay = Math.abs(point.y);
      const fade = Math.max(0, 0.86 - ay) / 0.86 * Math.max(0, 0.92 - ax) / 0.92;
      const center = Math.min(1, ax / 0.1);
      const slope = Math.min(0.16, Math.max(0.12, this.obliqueK || 0.14));
      point.y += point.x * slope * fade * center;
      return point;
    },
  };
}

// 世界先画进一张带透明底的靶，再按同一份斜投影贴到屏幕。
// 背景由 paintBackdrop 直接铺满屏幕，不跟这条斜投影走。
export class CourseLens {
  camera = new OrthographicCamera();
  screen = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
  target = new WebGLRenderTarget(1, 1, { colorSpace: SRGBColorSpace });
  mesh = new Mesh(new PlaneGeometry(2, 2, 64, 64), new MeshBasicMaterial({
    map: this.target.texture, transparent: true, depthTest: false, depthWrite: false,
  }));
  clear = new Color();
  paintBackdrop = null;

  resize(renderer, camera, frame) {
    const { width, height } = renderer.domElement;
    this.frame = frame;
    this.target.setSize(Math.round(width * frame.side), Math.round(height * (1 + frame.bottom) / 2));
    this.camera.copy(camera);
    this.camera.right *= frame.side;
    this.camera.left *= frame.side;
    this.camera.bottom *= frame.bottom;
    this.camera.updateProjectionMatrix();
    this.sync();
  }

  sync() {
    const { side, bottom } = this.frame;
    const { uv, position } = this.mesh.geometry.attributes;
    const point = { x: 0, y: 0 };
    for (let i = 0; i < uv.count; i++) {
      point.x = (2 * uv.getX(i) - 1) * side;
      point.y = (1 + bottom) * uv.getY(i) - bottom;
      this.frame.project(point);
      position.setXY(i, point.x, point.y);
    }
    position.needsUpdate = true;
  }

  render(renderer, scene, camera) {
    this.sync();
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clear);
    renderer.setRenderTarget(null);
    if (this.paintBackdrop) this.paintBackdrop(renderer);
    else renderer.clear();
    this.camera.position.copy(camera.position);
    this.camera.quaternion.copy(camera.quaternion);
    const backdrop = scene.background;
    scene.background = null;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.target);
    renderer.clear(true, true, true);
    renderer.render(scene, this.camera);
    scene.background = backdrop;
    renderer.setRenderTarget(null);
    renderer.setClearColor(this.clear, alpha);
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(this.mesh, this.screen);
    renderer.autoClear = auto;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.target.dispose();
  }
}
