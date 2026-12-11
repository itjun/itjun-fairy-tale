// 游玩中手柄按键的去处：界面按这张表接线，键位说明和测试也按这张表核对。
// 2026-12-11 用户确认：给手柄接一个单键入口打开选技能面板，用 View 键。
export const PAD_PLAY_SHORTCUTS = Object.freeze({
  confirm: { pad: 'A', intent: 'jump', label: '跳跃' },
  attack: { pad: 'X', intent: 'attack', label: '攻击当前武器' },
  spell: { pad: 'Y', intent: 'spell', label: '放当前选中的技能' },
  back: { pad: 'B', intent: 'use', label: '互动' },
  previous: { pad: 'LB', intent: 'weapon-previous', label: '换上一把武器' },
  next: { pad: 'RB', intent: 'weapon-next', label: '换下一把武器' },
  interact: { pad: 'View', intent: 'skills', label: '打开选技能面板' },
  pause: { pad: 'Menu', intent: 'pause', label: '暂停' },
});

// 游玩中按下某个手柄键，对应哪个玩法动作；界面只认这张表。
export function padPlayIntent(action) {
  return PAD_PLAY_SHORTCUTS[action]?.intent || '';
}
