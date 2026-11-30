// 3 号圆月弯刀的数值：飞出的把数、碰撞半径和画出来的大小。画面用原版月牙帧（见 weapon-art.js）。

export function crescentRadius(level = 1) {
  void level;
  return 2.2;
}

/** 战场上的月牙大约 8～10 像素，不再铺满屏幕。 */
export function crescentDrawSize(r) {
  void r;
  return 9;
}
