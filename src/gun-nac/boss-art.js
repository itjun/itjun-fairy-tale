// 六种新增首领的彩笔程序贴图。图集 bosses.webp 仍是原版 15 格；
// 新首领在运行时画成独立材质，不改动源图集。

const INK = '#192047';

function crayonGrain(g, size) {
  g.save();
  g.globalAlpha = 0.12;
  for (let i = 0; i < 90; i++) {
    const x = (Math.sin(i * 12.9898) * 0.5 + 0.5) * size;
    const y = (Math.sin(i * 78.233) * 0.5 + 0.5) * size;
    g.fillStyle = i % 2 ? '#fff6de' : INK;
    g.fillRect(x, y, 1.6, 1.6);
  }
  g.restore();
}

function strokeFill(g) {
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 7;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.stroke();
}

/** @param {CanvasRenderingContext2D} g */
export function paintExtraBoss(g, kind, size = 256) {
  const s = size / 96;
  g.clearRect(0, 0, size, size);
  g.save();
  g.scale(s, s);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  if (kind === 'lighthouse') {
    g.fillStyle = '#f2d39a';
    g.beginPath();
    g.moveTo(32, 86);
    g.lineTo(64, 86);
    g.lineTo(58, 28);
    g.lineTo(38, 28);
    strokeFill(g);
    g.fillStyle = '#e85d4c';
    g.beginPath();
    g.moveTo(34, 48);
    g.lineTo(62, 48);
    g.lineTo(60, 36);
    g.lineTo(36, 36);
    strokeFill(g);
    g.fillStyle = '#ffe27a';
    g.beginPath();
    g.arc(48, 22, 10, 0, Math.PI * 2);
    strokeFill(g);
    g.strokeStyle = '#ffe27a';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(48, 22);
    g.lineTo(86, 40);
    g.stroke();
  } else if (kind === 'rig') {
    g.fillStyle = '#8aa4b8';
    g.beginPath();
    g.roundRect(18, 58, 60, 22, 6);
    strokeFill(g);
    g.fillStyle = '#d9783c';
    g.beginPath();
    g.moveTo(44, 58);
    g.lineTo(52, 58);
    g.lineTo(50, 18);
    g.lineTo(46, 18);
    strokeFill(g);
    g.strokeStyle = INK;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(48, 18);
    g.lineTo(70, 48);
    g.moveTo(48, 28);
    g.lineTo(26, 52);
    g.stroke();
    g.fillStyle = '#70dcff';
    g.beginPath();
    g.arc(48, 70, 7, 0, Math.PI * 2);
    strokeFill(g);
  } else if (kind === 'coral') {
    g.fillStyle = '#ff7f9e';
    g.beginPath();
    g.moveTo(48, 82);
    g.quadraticCurveTo(18, 70, 24, 42);
    g.quadraticCurveTo(32, 22, 48, 30);
    g.quadraticCurveTo(64, 22, 72, 42);
    g.quadraticCurveTo(78, 70, 48, 82);
    strokeFill(g);
    g.fillStyle = '#ffd442';
    g.beginPath();
    g.arc(36, 46, 6, 0, Math.PI * 2);
    g.arc(58, 40, 5, 0, Math.PI * 2);
    g.arc(48, 58, 7, 0, Math.PI * 2);
    strokeFill(g);
  } else if (kind === 'trench') {
    g.fillStyle = '#3d5a80';
    g.beginPath();
    g.moveTo(10, 70);
    g.quadraticCurveTo(48, 18, 86, 70);
    g.lineTo(72, 78);
    g.quadraticCurveTo(48, 42, 24, 78);
    strokeFill(g);
    g.fillStyle = '#ff643c';
    g.beginPath();
    g.moveTo(28, 68);
    g.lineTo(48, 48);
    g.lineTo(68, 68);
    g.lineTo(60, 74);
    g.lineTo(48, 58);
    g.lineTo(36, 74);
    strokeFill(g);
  } else if (kind === 'sub') {
    g.fillStyle = '#5b6d8a';
    g.beginPath();
    g.ellipse(48, 52, 34, 16, 0, 0, Math.PI * 2);
    strokeFill(g);
    g.fillStyle = '#70dcff';
    g.beginPath();
    g.roundRect(40, 28, 16, 18, 4);
    strokeFill(g);
    g.fillStyle = '#ffe27a';
    g.beginPath();
    g.arc(28, 50, 4, 0, Math.PI * 2);
    g.arc(48, 48, 4, 0, Math.PI * 2);
    g.arc(68, 50, 4, 0, Math.PI * 2);
    strokeFill(g);
    g.strokeStyle = INK;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(78, 52);
    g.lineTo(90, 46);
    g.lineTo(90, 58);
    g.closePath();
    g.stroke();
  } else if (kind === 'arm') {
    g.fillStyle = '#b8c4d6';
    g.beginPath();
    g.roundRect(30, 20, 36, 28, 8);
    strokeFill(g);
    g.fillStyle = '#8eb6de';
    g.beginPath();
    g.moveTo(20, 40);
    g.lineTo(8, 70);
    g.lineTo(26, 74);
    g.lineTo(34, 48);
    strokeFill(g);
    g.beginPath();
    g.moveTo(76, 40);
    g.lineTo(88, 70);
    g.lineTo(70, 74);
    g.lineTo(62, 48);
    strokeFill(g);
    g.fillStyle = '#ffd442';
    g.beginPath();
    g.arc(48, 34, 6, 0, Math.PI * 2);
    strokeFill(g);
  }

  g.restore();
  crayonGrain(g, size);
}

export const EXTRA_BOSS_KINDS = ['lighthouse', 'rig', 'coral', 'trench', 'sub', 'arm'];
