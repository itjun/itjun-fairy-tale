import { useEffect, useRef, useState } from 'react';
import { PadKey } from '../input/PadKey.jsx';

const TABS = [
  { id: 'basics', label: '体力与水果' },
  { id: 'eggs', label: '彩蛋与道具' },
  { id: 'hazards', label: '机关与奖励关' },
  { id: 'enemies', label: '怪物与魔王' },
  { id: 'controls', label: '按键与续关' },
];

const BASICS_CARDS = [
  {
    atlas: 'items',
    cell: 0,
    cols: 5,
    rows: 4,
    name: '一路吃水果',
    tag: '回复体力',
    desc: '顶部有 16 格体力槽，会随奔跑慢慢消耗。香蕉、苹果、菠萝、西瓜和草莓都能补体力并加分，连续吃还能拿连击奖励！',
  },
  {
    atlas: 'items',
    cell: 5,
    cols: 5,
    rows: 4,
    name: '彩笔牛奶瓶',
    tag: '体力全满',
    desc: '喝下牛奶立刻把 16 格体力全部补满！快没体力时一定要留意空中的牛奶瓶和隐藏花盆。',
  },
  {
    atlas: 'items',
    cell: 17,
    cols: 5,
    rows: 4,
    name: '绊脚大石头',
    tag: '小心绊倒',
    desc: '踩到路上的大石头不会立刻掉命，但会绊倒并扣掉 3 格体力。按跳越过去，或者用圆月弯刀和火球敲碎它！',
  },
  {
    atlas: 'items',
    cell: 19,
    cols: 5,
    rows: 4,
    name: '路标与花牌',
    tag: '大约 20 秒一个',
    desc: '路上每隔一小段就有一个路标，越往后的关卡越长、路标越多。失误后从最近的路标出发，已经吃掉的水果和敲开的蛋都留着，武器也还在。冲过彩笔花牌就过关啦！',
  },
];

const HAZARD_CARDS = [
  {
    atlas: 'hazards',
    cell: 0,
    cols: 5,
    rows: 4,
    name: '木筏与荷叶',
    tag: '海滩 · 飞瀑',
    desc: '木筏在两岸之间来回漂，靠岸时停一会儿，等它漂过来再站上去。踩着滑板停不下来时，木筏会赶回岸边接你。荷叶和浮木会上下摇晃，看准时机再跳。',
  },
  {
    atlas: 'hazards',
    cell: 3,
    cols: 5,
    rows: 4,
    name: '落石·椰子·冰柱',
    tag: '先摇晃再落下',
    desc: '头顶的石头、椰子和冰柱在你靠近时会先摇一摇，地上出现影子后才落下。快跑过去，或者扔圆月弯刀把它打碎！',
  },
  {
    atlas: 'hazards',
    cell: 1,
    cols: 5,
    rows: 4,
    name: '会塌的石板与碎冰',
    tag: '站稳就快走',
    desc: '有裂纹的石板、碎冰和吊桥木板，踩上去会抖动，一会儿就掉下去。别停留，一口气跑过去；过一阵它会重新长回来。',
  },
  {
    atlas: 'hazards',
    cell: 8,
    cols: 5,
    rows: 4,
    name: '喷火口与瀑布',
    tag: '看烟再走',
    desc: '火山地面的喷火口冒烟就是快要喷火了，等火柱收回再通过。瀑布冲下来时会把你往回推，水流停下再跳。',
  },
  {
    atlas: 'hazards',
    cell: 16,
    cols: 5,
    rows: 4,
    name: '升降台与冰滑坡',
    tag: '火山 · 冰原 · 云崖',
    desc: '熔岩升降台、移动浮云和树干会带着你一起移动。冰原的滑坡一路往下，站稳了再跳到下一块。',
  },
  {
    atlas: 'hazards',
    cell: 18,
    cols: 5,
    rows: 4,
    name: '云端奖励关',
    tag: '找找闪光的地方',
    desc: '有的关卡在平地上方藏着一颗看不见的蛋，旁边会闪闪发光。跳起来顶出它、敲开拿到彩虹，就能飞上云端！奖励关没有怪也不耗体力，走到彩虹门就回到原来的路上。',
  },
];

const EGGS_CARDS = [
  {
    atlas: 'items',
    cell: 9,
    cols: 5,
    rows: 4,
    name: '圆月弯刀与红火球',
    tag: '自动跟踪打爆怪物',
    desc: '主角随身自带圆月弯刀，扔出后会自动沿弧线跟踪附近怪物并一击打爆！敲开白色斑点蛋还能升级为威力双倍、可跟踪扑灭燃烧营火的红火球。',
  },
  {
    atlas: 'items',
    cell: 11,
    cols: 5,
    rows: 4,
    name: '彩笔滑板',
    tag: '冲刺＋挡伤',
    desc: '踩上滑板自动向前冲刺，跳得更远！最棒的是滑板可以替你挡住一次撞怪或撞石头，滑板碎掉后主角安全跳起。',
  },
  {
    atlas: 'items',
    cell: 12,
    cols: 5,
    rows: 4,
    name: '甜心妖精与小蜜蜂',
    tag: '无敌与徽章',
    desc: '甜心妖精会绕在身边 10 秒，碰到的怪物直接击飞！跳起顶出隐藏蛋还能拿到「小蜜蜂徽章」，续关也能留住武器。',
  },
  {
    atlas: 'items',
    cell: 16,
    cols: 5,
    rows: 4,
    name: '紫色蛋与坏茄子',
    tag: '躲开别敲',
    desc: '紫色斑点蛋里藏着淘气的坏茄子！不小心碰到会让体力掉得更快，多吃水果就能更快把它赶走。',
  },
];

const ENEMY_CARDS = [
  {
    atlas: 'enemies',
    cell: 0,
    cols: 5,
    rows: 4,
    name: '海岛小怪',
    tag: '蜗牛 / 毒蛇 / 蛙',
    desc: '蜗牛慢慢爬、青蛙定时起跳、乌鸦和蝙蝠会波浪飞行、跃鱼从水面跳出。看清节奏跳过去，或者扔圆月弯刀打败它们！',
  },
  {
    atlas: 'enemies',
    cell: 16,
    cols: 5,
    rows: 4,
    name: '营火与滚石',
    tag: '火球克星',
    desc: '燃烧的营火不怕普通圆月弯刀，必须跳过或者用红火球扑灭；滚石要打两下弯刀，或者一发火球击碎。',
  },
  {
    atlas: 'bosses',
    cell: 4,
    cols: 4,
    rows: 4,
    name: '八大变脸大魔王',
    tag: '每关终点',
    desc: '8 座海岛各是一整条长长的大关，路上会穿过四种地貌。每关终点都有一位换头大魔王，每位都有自己的招式：抛火球、落晶石、滑冰锥、喷火柱、劈落雷、跳起来踩地。出招前地上会先出现落点记号，躲开再反击吧！',
  },
  {
    atlas: 'items',
    cell: 15,
    cols: 5,
    rows: 4,
    name: '1UP 与无限续关',
    tag: '每轮 5 条命',
    desc: '每次出发有 5 条命，拿到 1UP 或达到分数里程碑会再加命。命用完也能从最后经过的路标继续，不怕卡关！',
  },
];

const CARDS_BY_TAB = { basics: BASICS_CARDS, eggs: EGGS_CARDS, hazards: HAZARD_CARDS, enemies: ENEMY_CARDS };

function SpriteThumb({ atlas, cell, cols, rows }) {
  const col = cell % cols;
  const row = Math.floor(cell / cols);
  const bx = cols > 1 ? (col / (cols - 1)) * 100 : 0;
  const by = rows > 1 ? (row / (rows - 1)) * 100 : 0;
  return (
    <span
      className="ai-manual-thumb"
      aria-hidden="true"
      style={{
        backgroundImage: `url('./adventure-island/${atlas}.webp')`,
        backgroundSize: `${cols * 100}% ${rows * 100}%`,
        backgroundPosition: `${bx}% ${by}%`,
      }}
    />
  );
}

export function IslandManual({ isPadUi, onClose }) {
  const [tab, setTab] = useState('basics');
  const tabListRef = useRef(null);

  useEffect(() => {
    tabListRef.current?.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true });
  }, []);

  const cards = CARDS_BY_TAB[tab] ?? null;

  return (
    <section className="ai-manual" aria-label="冒险岛游戏说明书">
      <header className="ai-manual-head">
        <div>
          <span className="ai-eyebrow">东海海岛 · FC 经典彩笔版</span>
          <h2>冒险岛说明书</h2>
        </div>
        <button type="button" className="ai-btn ai-btn-quiet" data-gamepad-back onClick={onClose}>
          {isPadUi ? <PadKey name="B" /> : <kbd className="ai-kbd">Esc</kbd>}
          返回
        </button>
      </header>

      <div ref={tabListRef} className="ai-manual-tabs" role="tablist" data-gamepad-tabs="切换章节">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? 'active' : ''}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="ai-manual-body">
        {cards ? (
          <div className="ai-manual-grid">
            {cards.map((card) => (
              <article key={card.name} className="ai-manual-card">
                <SpriteThumb atlas={card.atlas} cell={card.cell} cols={card.cols} rows={card.rows} />
                <div>
                  <div className="ai-card-title">
                    <strong>{card.name}</strong>
                    <small>{card.tag}</small>
                  </div>
                  <p>{card.desc}</p>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="ai-manual-controls">
            <div className="ai-control-row">
              <strong>左右奔跑</strong>
              <span>{isPadUi ? <><PadKey name="LS" /> 或 <PadKey name="Dpad" /></> : <><kbd className="ai-kbd">A</kbd><kbd className="ai-kbd">D</kbd> 或 <kbd className="ai-kbd">←</kbd><kbd className="ai-kbd">→</kbd></>}</span>
            </div>
            <div className="ai-control-row">
              <strong>跳跃 / 长按跳更高</strong>
              <span>{isPadUi ? <PadKey name="A" /> : <><kbd className="ai-kbd">K</kbd> / <kbd className="ai-kbd">Space</kbd> / <kbd className="ai-kbd">↑</kbd></>}</span>
            </div>
            <div className="ai-control-row">
              <strong>投掷圆月弯刀·火球 / 按住加速跑</strong>
              <span>{isPadUi ? <PadKey name="X" /> : <><kbd className="ai-kbd">J</kbd> / <kbd className="ai-kbd">Z</kbd></>}</span>
            </div>
            <div className="ai-control-row">
              <strong>暂停与说明书</strong>
              <span>{isPadUi ? <PadKey name="Menu" /> : <><kbd className="ai-kbd">Enter</kbd> / <kbd className="ai-kbd">Esc</kbd></>}</span>
            </div>
            <p className="ai-control-note">
              小提示：标题页可以自由选择「姐姐（红裙）」或「妹妹（紫裙）」出发！离开或关闭窗口时会自动保存当前进度与最高分。
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
