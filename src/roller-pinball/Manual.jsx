import { useState } from 'react';
import { PadKey } from '../input/PadKey.jsx';

const TABS = [
  { id: 'basics', label: '弹珠与合击' },
  { id: 'powerups', label: '八种道具' },
  { id: 'gimmicks', label: '机关与小怪' },
  { id: 'bosses', label: '四大首领' },
];

function SpriteIcon({ sheet, cols, rows, index, label }) {
  const col = index % cols;
  const row = Math.floor(index / cols);
  const bgX = cols > 1 ? (col / (cols - 1)) * 100 : 0;
  const bgY = rows > 1 ? (row / (rows - 1)) * 100 : 0;
  return (
    <span
      className="rp-manual-icon"
      role="img"
      aria-label={label}
      style={{
        backgroundImage: `url('./roller-pinball/${sheet}.webp')`,
        backgroundSize: `${cols * 100}% ${rows * 100}%`,
        backgroundPosition: `${bgX}% ${bgY}%`,
      }}
    />
  );
}

const BASICS = [
  {
    sheet: 'characters', cols: 4, rows: 2, index: 0,
    name: '1P 蓝格轮轮',
    tag: '托板与泡泡炮手',
    desc: 'A/D 或 ←/→（或摇杆）左右移动彩笔弹簧板接球。按空格、J 或手柄 A 发球，接球瞬间按一下还能触发「弹簧一顶」加速并爆火花！',
  },
  {
    sheet: 'characters', cols: 4, rows: 2, index: 2,
    name: '2P 笑脸滚滚',
    tag: '随时加入合作',
    desc: '单人时蜷成圆滚滚弹珠满屏弹跳；双人模式下由 2P 控制第二块弹簧板（←/→ + Enter 或第二支 Xbox 手柄），两块板相碰会柔和错开。',
  },
  {
    sheet: 'characters', cols: 4, rows: 2, index: 7,
    name: '金色双人合击',
    tag: '交替接球翻倍',
    desc: '2P 同屏合作时，1P 与 2P 轮流接住同一颗弹珠，它会立刻变身金色合击弹珠：撞砖和打 BOSS 伤害翻倍，还有额外合击加分！',
  },
  {
    sheet: 'characters', cols: 4, rows: 2, index: 5,
    name: '轻松防卡关',
    tag: '10 命无限续关',
    desc: '每轮共有 10 条命，用完后可以「从当前关继续」并保留分数。只剩最后 1～2 块难打的砖时，蓝格轮轮会自动发射追踪泡泡帮忙收尾！',
  },
];

const POWERUPS = [
  { index: 0, name: 'M · 多球分身', desc: '一颗弹珠瞬间变成三颗满场乱弹，清砖最快、最解压！' },
  { index: 1, name: 'E · 宽弹板', desc: '彩笔弹簧板变宽一大截，接球稳稳的。' },
  { index: 2, name: 'F · 火焰穿透', desc: '弹珠裹上彩笔火焰，直接碾穿普通砖块不反弹，打 BOSS 双倍伤害！' },
  { index: 3, name: 'G · 磁力粘球', desc: '接住弹珠后会稳稳吸在弹簧板上，等瞄准虚线对准缝隙再发射！' },
  { index: 4, name: 'L · 蓝格泡泡炮', desc: '弹簧板两侧自动喷出两道蓝泡泡，边接球边射击砖块与首领。' },
  { index: 5, name: 'S · 缓速糖浆', desc: '放慢全场弹珠速度，面对密密麻麻的机关也能从容接住。' },
  { index: 6, name: 'B · 底线橡皮筋', desc: '在底线拉起一根彩虹橡皮筋护盾，免费弹回一次漏掉的弹珠（最多叠 2 层）。' },
  { index: 7, name: '+1 · 额外命数', desc: '增加 1 条命，放心挑战 20 关！' },
];

const GIMMICKS = [
  { sheet: 'items', cols: 4, rows: 3, index: 8, name: '弹珠保险杠', desc: '圆滚滚的彩笔铃铛，撞上去会叮咚高弹并立刻 +150 分！' },
  { sheet: 'bricks', cols: 6, rows: 5, index: 28, name: '成对传送门', desc: '弹珠钻进蓝门就会从粉门飞出，轻松绕到高处砖块背面！' },
  { sheet: 'bricks', cols: 6, rows: 5, index: 11, name: '爆炸彩笔砖', desc: '打中立刻炸开周围一整片砖块，连锁引爆超痛快！' },
  { sheet: 'items', cols: 4, rows: 3, index: 10, name: '巡逻涂鸦小怪', desc: '在场中晃来晃去的小捣蛋，用弹珠撞飞它可拿 +300 分并高概率掉道具！' },
  { sheet: 'bricks', cols: 6, rows: 5, index: 26, name: '横移砖', desc: '会左右滑动的彩笔砖，像小火车一样来回跑，撞上会被推开。' },
  { sheet: 'bricks', cols: 6, rows: 5, index: 27, name: '竖移砖', desc: '会上下浮动的砖，飘上去又落下来，挡路时要趁它让开。' },
  { sheet: 'bricks', cols: 6, rows: 5, index: 13, name: '锁砖', desc: '金灿灿的锁砖打不动，先在同一关找到钥匙砖，锁才会打开。' },
  { sheet: 'bricks', cols: 6, rows: 5, index: 15, name: '钥匙砖', desc: '敲碎钥匙砖，本关所有锁砖都会「咔哒」一声打开！' },
  { sheet: 'bricks', cols: 6, rows: 5, index: 16, name: '护盾砖', desc: '罩着泡泡罩子的砖打不动，先敲碎同一关的开关砖，护盾就会熄灭。' },
  { sheet: 'bricks', cols: 6, rows: 5, index: 18, name: '开关砖', desc: '一按就「啪」地拉下电闸，把本关所有护盾砖的泡泡罩关掉。' },
  { sheet: 'bricks', cols: 6, rows: 5, index: 8, name: '彩冰砖', desc: '冰凉的彩笔冰砖有三条裂纹，敲三次才会碎，敲的时候裂纹越来越明显。' },
  { sheet: 'bricks', cols: 6, rows: 5, index: 19, name: '再生砖', desc: '敲碎后会重新长出小芽，要连敲三次才真的消失，绿色虚线就是它要回来的预告。' },
  { sheet: 'bricks', cols: 6, rows: 5, index: 21, name: '弹簧砖', desc: '踩上去会被「嗖」地高高弹起，是躲开首领子弹的好办法！' },
  { sheet: 'bricks', cols: 6, rows: 5, index: 23, name: '传送带砖', desc: '贴着砖顶会被箭头一直推着走，小心别被推到墙角。' },
  { sheet: 'bricks', cols: 6, rows: 5, index: 24, name: '翻转砖', desc: '会一会儿立着一会儿躺下，翻开时弹珠可以直接穿过去，切换前会闪一下。' },
  { sheet: 'well', cols: 1, rows: 1, index: 0, name: '磁铁井', desc: '蓝色的漩涡井会把附近的弹珠轻轻吸过去，弹珠拐弯的路线由它说了算。' },
  { sheet: 'spinner', cols: 1, rows: 1, index: 0, name: '风车挡板', desc: '一直在转的大风车，被它拍到会把弹珠甩飞并加分 +120。' },
];

const BOSSES = [
  { index: 0, stage: '第 5 关', name: '大磁铁章鱼', desc: '挥舞触手丢出慢速涂鸦弹；在弹板接弹瞬间按「弹簧一顶」能直接把涂鸦弹打回它脸上！' },
  { index: 1, stage: '第 10 关', name: '方块叠叠怪', desc: '积木拼成的厚实大家伙，会放出三发扇形涂鸦弹，看准蓄力光环左右躲开或反击！' },
  { index: 2, stage: '第 15 关', name: '旋转风车王', desc: '配合传送门与风车挡板快速移动，利用多球分身和传送门偷袭最有效！' },
  { index: 3, stage: '第 20 关', name: '巨型涂鸦陀螺', desc: '彩虹弹珠塔终章首领！蓄力后放出三连涂鸦弹，把握火焰球、合击与反击一举击破！' },
];

export function PinballManual({ isPad, onClose }) {
  const [tab, setTab] = useState('basics');

  return (
    <div className="rp-overlay rp-manual-page" role="region" aria-label="滚滚弹珠城游戏说明书">
      <header className="rp-manual-head">
        <h2>滚滚弹珠城 · 游戏说明书</h2>
        <button type="button" className="rp-btn rp-btn-ghost" data-gamepad-back="返回" onClick={onClose}>
          {isPad && <PadKey button="B" />} 返回
        </button>
      </header>

      <div className="rp-manual-tabs" data-gamepad-tabs="切换章节">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="rp-tab-btn"
            aria-pressed={tab === item.id}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="rp-manual-grid">
        {tab === 'basics' && BASICS.map((item) => (
          <article key={item.name} className="rp-manual-card">
            <SpriteIcon sheet={item.sheet} cols={item.cols} rows={item.rows} index={item.index} label={item.name} />
            <div className="rp-manual-copy">
              <strong>{item.name} <em>{item.tag}</em></strong>
              <p>{item.desc}</p>
            </div>
          </article>
        ))}

        {tab === 'powerups' && POWERUPS.map((item) => (
          <article key={item.name} className="rp-manual-card">
            <SpriteIcon sheet="items" cols={4} rows={3} index={item.index} label={item.name} />
            <div className="rp-manual-copy">
              <strong>{item.name}</strong>
              <p>{item.desc}</p>
            </div>
          </article>
        ))}

        {tab === 'gimmicks' && GIMMICKS.map((item) => (
          <article key={item.name} className="rp-manual-card">
            <SpriteIcon sheet={item.sheet} cols={item.cols} rows={item.rows} index={item.index} label={item.name} />
            <div className="rp-manual-copy">
              <strong>{item.name}</strong>
              <p>{item.desc}</p>
            </div>
          </article>
        ))}

        {tab === 'bosses' && BOSSES.map((item) => (
          <article key={item.name} className="rp-manual-card">
            <SpriteIcon sheet="bosses" cols={4} rows={2} index={item.index} label={item.name} />
            <div className="rp-manual-copy">
              <strong>{item.name} <em>{item.stage}</em></strong>
              <p>{item.desc}</p>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
