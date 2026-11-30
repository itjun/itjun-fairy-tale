// 逻辑视口 256×240，y 轴向下，标准平地顶面 y = 204。
export const VIEW_W = 256;
export const VIEW_H = 240;
export const GROUND_Y = 204;
export const TILE_SIZE = 16;

// 步行起跳能稳定越过的缺口与能跳上的落差（按 vy=-4.35、重力 0.19 的跳跃曲线留足余量）
export const MAX_GAP = 48;
export const MAX_RISE = 44;
