import { Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, SRGBColorSpace, WebGLRenderTarget } from 'three';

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
    project(point) {
      point.x = Math.sign(point.x) * fitEdge(Math.abs(point.x), .5, side);
      point.y = -fitEdge(-point.y, start, bottom);
      return point;
    },
  };
}

// 每帧只画一次场景，再用固定网格把下沿映到屏幕。网格只在窗口改变时更新。
// 屏幕上的加分、伤害数字也用上面的同一份投影。
export class CourseLens {
  camera = new OrthographicCamera();
  screen = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
  target = new WebGLRenderTarget(1, 1, { colorSpace: SRGBColorSpace });
  mesh = new Mesh(new PlaneGeometry(2, 2, 64, 64), new MeshBasicMaterial({
    map: this.target.texture, depthTest: false, depthWrite: false,
  }));

  resize(renderer, camera, frame) {
    const { width, height } = renderer.domElement;
    const { side, bottom } = frame;
    this.target.setSize(Math.round(width * side), Math.round(height * (1 + bottom) / 2));
    this.camera.copy(camera);
    this.camera.right *= side;
    this.camera.left *= side;
    this.camera.bottom *= bottom;
    this.camera.updateProjectionMatrix();
    const { uv, position } = this.mesh.geometry.attributes;
    const point = { x: 0, y: 0 };
    for (let i = 0; i < uv.count; i++) {
      point.x = (2 * uv.getX(i) - 1) * side;
      point.y = (1 + bottom) * uv.getY(i) - bottom;
      frame.project(point);
      position.setXY(i, point.x, point.y);
    }
    position.needsUpdate = true;
  }

  render(renderer, scene, camera) {
    if (this.camera.bottom === camera.bottom && this.camera.right === camera.right) {
      renderer.render(scene, camera);
      return;
    }
    this.camera.position.copy(camera.position);
    renderer.setRenderTarget(this.target);
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(null);
    this.mesh.updateMatrixWorld();
    renderer.render(this.mesh, this.screen);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.target.dispose();
  }
}
