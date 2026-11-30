// 2 号霹雳导弹的画法：白色弹体、尖尖的弹头、红色尾翼、深色鸭翼、尾部喷焰，弹身印「PL」。
// 画在 256×128 的设计坐标里，弹头朝 +x，中心线在 y=64。战场贴图（view.js）和说明书（ManualDemo.jsx）共用 paintMissile。

// 战场上导弹的长与宽（逻辑单位，含尾翼）。
export const MISSILE_W = 28;
export const MISSILE_H = 14;

export const MISSILE_COLORS = {
  flame: '#ff8a1e',
  core: '#fff3b0',
  ink: '#1b2438',
  body: '#f6f3ea',
  fin: '#de2a32',
  nose: '#ffe27a',
  band: '#de2a32',
  steel: '#7d8fbd',
};

export function paintMissile(g) {
  const { flame, core, ink, body, fin, steel } = MISSILE_COLORS;
  g.lineJoin = 'round';
  g.lineWidth = 4;
  g.strokeStyle = ink;

  const poly = (points) => {
    g.beginPath();
    g.moveTo(points[0][0], points[0][1]);
    for (const [x, y] of points.slice(1)) g.lineTo(x, y);
    g.closePath();
  };
  // 弹体：细长、尖锥形弹头，不做圆头。
  const nose = () => {
    g.beginPath();
    g.moveTo(54, 46);
    g.lineTo(196, 46);
    g.lineTo(254, 64);
    g.lineTo(196, 82);
    g.lineTo(54, 82);
    g.closePath();
  };

  // 尾焰：外层橙、内层淡黄。
  g.fillStyle = flame;
  g.beginPath();
  g.moveTo(50, 54);
  g.quadraticCurveTo(32, 48, 6, 64);
  g.quadraticCurveTo(32, 80, 50, 74);
  g.closePath();
  g.fill();
  g.fillStyle = core;
  g.beginPath();
  g.moveTo(50, 59);
  g.quadraticCurveTo(38, 58, 22, 64);
  g.quadraticCurveTo(38, 70, 50, 69);
  g.closePath();
  g.fill();

  // 喷口。
  g.fillStyle = ink;
  g.fillRect(42, 52, 14, 24);

  // 尾翼：上下各一片后掠的红色三角，根部贴着弹体。
  g.fillStyle = fin;
  poly([
    [60, 50],
    [56, 12],
    [78, 10],
    [92, 50],
  ]);
  g.fill();
  g.stroke();
  poly([
    [60, 78],
    [56, 116],
    [78, 118],
    [92, 78],
  ]);
  g.fill();
  g.stroke();

  // 鸭翼：靠近弹头的小三角，钢灰色。
  g.fillStyle = steel;
  poly([
    [176, 48],
    [186, 26],
    [198, 26],
    [198, 48],
  ]);
  g.fill();
  g.stroke();
  poly([
    [176, 80],
    [186, 102],
    [198, 102],
    [198, 80],
  ]);
  g.fill();
  g.stroke();

  // 弹体：白色尖锥。
  nose();
  g.fillStyle = body;
  g.fill();
  g.stroke();

  // 弹头导引头：深色尖帽，裁在弹体轮廓之内。
  g.save();
  nose();
  g.clip();
  g.fillStyle = steel;
  g.fillRect(232, 0, 24, 128);
  g.restore();
  nose();
  g.stroke();

  // 弹身上的「PL」，即霹雳的缩写。
  g.fillStyle = ink;
  g.font = '900 32px "Arial Black", "Helvetica Neue", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('PL', 124, 65);
}
