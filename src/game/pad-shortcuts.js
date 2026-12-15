export const PAD_PLAY_SHORTCUTS = Object.freeze({
  confirm: { pad: 'A', intent: 'jump', label: '跳跃' },
  attack: { pad: 'X', intent: 'attack', label: '攻击' },
  pause: { pad: 'Menu', intent: 'pause', label: '暂停' },
});

export function padPlayIntent(action) {
  return PAD_PLAY_SHORTCUTS[action]?.intent || '';
}
