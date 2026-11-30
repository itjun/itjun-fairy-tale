// 第 7 区的侧翼火力按屏幕滚动位置左右交替：这里只给出当前该哪一侧开火，画面不再画太阳。
export function solarSide(row) {
  return Math.floor(row / 3) % 2 === 0 ? 1 : -1;
}
export function sunAt(scroll, y) {
  return solarSide(Math.ceil((scroll - y) / 240));
}
