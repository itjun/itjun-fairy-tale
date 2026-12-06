import { useEffect, useRef, useState } from 'react';
import { PadKey } from '../input/PadKey.jsx';

const TABS = [
  { id: 'basics', label: '雪球与连招' },
  { id: 'potions', label: '药水与道具' },
  { id: 'monsters', label: '怪物与首领' },
  { id: 'gimmicks', label: '机关' },
  { id: 'coop', label: '配合与模式' },
  { id: 'secrets', label: '隐藏与规则' },
];

// 图集规格：列数与每格尺寸。新图集（enemies-extra / gimmick-*）在素材确认切图后才会出现，
// 没加载到时预览留空，不显示破图。
const ATLASES = {
  characters: { file: 'characters.webp', cols: 5, w: 256, h: 256 },
  enemies: { file: 'enemies.webp', cols: 5, w: 256, h: 256 },
  items: { file: 'items.webp', cols: 5, w: 256, h: 256 },
  bosses: { file: 'bosses.webp', cols: 4, w: 256, h: 256 },
  enemiesExtra: { file: 'enemies-extra.webp', cols: 3, w: 1024, h: 1024 },
  gimmickSprites: { file: 'gimmick-sprites.webp', cols: 3, w: 1024, h: 1024 },
  gimmickTiles: { file: 'gimmick-tiles.webp', cols: 1, w: 2048, h: 512 },
};

const BASICS_GUIDE = [
  {
    atlas: 'characters',
    cell: 18,
    name: '投雪结球',
    blurb: '九发变雪球',
    tip: '连续丢雪花击中敌人 9 次（喝蓝药水只要 3 次）就能把怪滚成雪球。雪花会优先追离你最近的怪（飞的跑的都追），半结冰时还能暂时挡住路过的普通怪。',
    detail: '雪球不踢放着不管的话，过一段时间会慢慢融化，怪物会重新爬出来继续追你！',
  },
  {
    atlas: 'characters',
    cell: 19,
    name: '慢推与顶高',
    blurb: '搭梯子上高台',
    tip: '贴着静止雪球走过去，雪球就会顺着你的方向滚起来；从雪球下面向上跳可以把它顶飞到上一层台阶；跳到雪球顶上也能当垫脚石！',
    detail: '第 24、26、28 层的相扑手在高台上，正是靠雪球垫脚或顶上去砸到的。',
  },
  {
    atlas: 'items',
    cell: 12,
    name: '踢飞与双色连锁',
    blurb: '一滚撞一片',
    tip: '靠近静止雪球按攻击键就能用力踢飞！白色雪球撞到另一颗静止雪球，会让被撞的雪球变成蓝(1P)或红(2P)并高速飞出。',
    detail: '双色连锁雪球击破的怪物固定 +8,000 分，还会必掉最高档 2,000 分海胆寿司！触碰滚雪球还能无敌随球同行，按跳脱出。',
  },
  {
    atlas: 'items',
    cell: 8,
    name: '一球全灭红包雨',
    blurb: '10,000 分祝字袋',
    tip: '踢出的这一波雪球连锁一次性消灭了整层所有敌人，顶部就会降下「祝」字红包雨，每个 10,000 分！',
    detail: '注意：第 24/26/28 层顶层的相扑手不算过关必须，只要其余小怪一次全清就能拿满红包。',
  },
];

const POTIONS_GUIDE = [
  {
    atlas: 'items',
    cell: 0,
    name: '红药水（加速）',
    blurb: '跑得快跳得高',
    tip: '喝下后移动速度与跳跃高度明显提升，连续攀爬多层更轻巧。',
    detail: '如果已经拥有红药水效果再捡一瓶，额外加 1,000 分。阵亡扣命后药水效果会重置。',
  },
  {
    atlas: 'items',
    cell: 1,
    name: '蓝药水（强雪）',
    blurb: '大雪片三击成球',
    tip: '雪片变大，威力变为 3 倍！普通小怪只需 3 下就能裹成大雪球，打 Boss 也更顺手。',
    detail: '搭配红药水可以快速结球+走位清屏，非常容易触发一球全灭。',
  },
  {
    atlas: 'items',
    cell: 2,
    name: '黄药水（远射）',
    blurb: '加长雪片射程',
    tip: '让雪片飞得更平更远，站在安全平台也能冻结远处的小怪和隐藏点。',
    detail: '按 FC 原版规则，第 24 层以后不再掉落黄药水，前 23 层捡到可一直保留到阵亡前。',
  },
  {
    atlas: 'items',
    cell: 3,
    name: '绿药水（巨大化）',
    blurb: '飞天无敌撞怪',
    tip: '角色立刻变成巨人，可以自由向任意方向飞行并完全无敌，撞到的怪物直接消灭（+8,000 分并掉最高档寿司）！',
    detail: '持续约 9 秒。如果这层用了绿药水撞怪，则本层不会再触发一球全灭红包雨。',
  },
  {
    atlas: 'items',
    cell: 4,
    name: '雪人头与寿司',
    blurb: '集齐 S-N-O-W 奖命',
    tip: '吃下雪人头徽章会立刻出现 4 只带 S/N/O/W 字母的蓝色 Bonus Kun，裹成雪球推倒每只 +30,000 分并点亮对应字母！',
    detail: '集齐 S、N、O、W 四个字母立刻奖励 1UP！平时小怪掉落 10 档寿司（100～2,000 分）。',
  },
];

const MONSTERS_GUIDE = [
  {
    atlas: 'enemies',
    cell: 0,
    name: '紫魔怪 / 黄猴 / 喷火怪',
    blurb: '1～20 层常见伙伴',
    tip: '紫魔遇到斜坡会缩成球滚下来（21 层起平地也会突然翻滚）；黄猴喜欢往高台跳；绿喷火怪会喷火（21 层起还能向下喷火）。',
    detail: '先观察它们停步喷火或跳台的间隙再靠过去丢雪片最安全。',
  },
  {
    atlas: 'enemies',
    cell: 7,
    name: '蓝忍者 / 火焰怪 / 独角 / 蝙蝠',
    blurb: '12～49 层进阶敌群',
    tip: '蓝忍者会丢手里剑或变成无敌旋风穿墙突袭；火焰怪抛出的火弹落地留火融化雪球；独角怪直线冲撞；蝙蝠贴空盘旋。',
    detail: '旋风状态时雪片打不进去，记得躲开等它停下来变成蓝忍者再裹雪球！',
  },
  {
    atlas: 'enemiesExtra',
    cell: 0,
    name: '冰盾兵',
    blurb: '正面挡雪片',
    tip: '举着冰盾慢慢走，正面飞来的雪片会被挡掉（当！）。绕到它背后喷雪，或者用滚动的雪球把它撞飞。',
    detail: '它只走不跳，可以从它头顶跳过去再转身。',
  },
  {
    atlas: 'enemiesExtra',
    cell: 3,
    name: '弹簧怪',
    blurb: '落地就再弹',
    tip: '落地就再弹起来，姐妹站在高处时它会跳得更高。',
    detail: '它一直跳，正好趁它落地的瞬间喷雪。',
  },
  {
    atlas: 'enemiesExtra',
    cell: 6,
    name: '云朵怪',
    blurb: '在头顶吐雨滴',
    tip: '慢慢飘到姐妹的正上方，隔一会儿往正下方吐一滴雨。雨滴可以用雪片挡掉。',
    detail: '雨滴落到台面或岩浆里就溅掉了。',
  },
  {
    atlas: 'enemiesExtra',
    cell: 9,
    name: '分身史莱姆',
    blurb: '被撞会分裂',
    tip: '被滚动的雪球撞到不会消失，而是分裂成两只小史莱姆。',
    detail: '小史莱姆只要 5 发雪片就能冻成雪球，比大史莱姆好对付。',
  },
  {
    atlas: 'enemies',
    cell: 18,
    name: '南瓜头与幽灵',
    blurb: '超时催促怪',
    tip: '同一层停留太久，南瓜头才会飞进来追你并偶尔放出穿墙幽灵！页面上有南瓜倒计时，普通大约 150 秒、限时大约 75 秒。雪花会优先打贴脸的幽灵（碰到就打散）；打南瓜头可 +10 分并将它弹传到别处。',
    detail: '趁早把必需怪物清光过关，就能把南瓜头甩在上一层。雪片还能挡住怪物喷出的火焰、手里剑和火弹哦！',
  },
  {
    atlas: 'bosses',
    cell: 0,
    name: '五大守塔 Boss',
    blurb: '10 / 20 / 30 / 40 / 50 层',
    tip: '每 10 层都会遇见一座大 Boss：10F 巨蜥、20F 炮弹蛙、30F 双怪鸟、40F 大鼻绿魔、50F 双泡泡石像+下降尖刺！',
    detail: 'Boss 会吐出小恐龙、炸弹兵或火怪，把这些小怪裹成雪球踢过去砸 Boss 伤害最高，也能直接用雪片远程攻击！',
  },
];

const GIMMICK_GUIDE = [
  {
    atlas: 'gimmickTiles',
    cell: 0,
    name: '碎冰',
    blurb: '踩上去会塌',
    tip: '踩上去会抖，不到一秒就塌掉；过三秒半又会长出来。',
    detail: '塌着的时候小怪、雪球和姐妹都会掉下去，别在上面站着不动。',
  },
  {
    atlas: 'gimmickTiles',
    cell: 1,
    name: '升降台',
    blurb: '带着你走',
    tip: '沿着固定路线来回移动，站上去就会被带着走，小怪和雪球也会跟着走。',
    detail: '等它升到高处再跳向旁边的平台。',
  },
  {
    atlas: 'gimmickTiles',
    cell: 2,
    name: '传送带',
    blurb: '把人往前送',
    tip: '站上去会被往箭头方向推，小怪和雪球也会被送走。',
    detail: '顺着的传送带可以借力，逆着的要顶住慢慢走。',
  },
  {
    atlas: 'gimmickTiles',
    cell: 3,
    name: '弹簧云',
    blurb: '弹得很高',
    tip: '踩上去就会被弹起来，比普通跳跃高两倍多。小怪踩到也会被弹起来，滚动的雪球会被弹飞。',
    detail: '想上最高的那几层，就找弹簧云。',
  },
  {
    atlas: 'gimmickTiles',
    cell: 4,
    name: '岩浆',
    blurb: '掉进去融化一条命',
    tip: '掉进去会融化一条命；刚复活或无敌时会被烫得弹起来。',
    detail: '小怪不怕岩浆，会当平地走过去；雪球掉进去会连里面的小怪一起融化。',
  },
  {
    atlas: 'gimmickSprites',
    cell: 0,
    name: '风口',
    blurb: '上升气流',
    tip: '跳进风口就会被气流托起来，飞到高台上。滚动的雪球也会被托起飞过缺口。',
    detail: '被托到顶以后会慢慢落下来，落到风口里的平台上。',
  },
  {
    atlas: 'gimmickSprites',
    cell: 1,
    name: '喷火口',
    blurb: '先发红再喷火',
    tip: '先发红预警，再喷出一根火柱。火柱可以用雪片浇灭，浇灭后这一轮就不再喷。',
    detail: '看到发红就躲开，或者赶紧喷雪。',
  },
];

const COOP_GUIDE = [
  {
    atlas: 'gimmickSprites',
    cell: 3,
    name: '彩虹雪球',
    blurb: '姐妹合踢',
    tip: '一位姐妹踢飞另一位姐妹冻住的雪球，雪球会变成彩虹雪球：撞墙 10 次才碎（普通雪球 6 次），撞到怪物每只 8,000 分。',
    detail: '一个人冻球、另一个人踢球，配合起来清屏最快。',
  },
  {
    atlas: 'characters',
    cell: 4,
    cell2: 14,
    name: '合击冰冻',
    blurb: '两个人打同一只怪',
    tip: '两位姐妹在不到一秒的时间里先后用雪片打中同一只怪，第二发会多冻三成（合击！），更容易冻成雪球。',
    detail: '打 Boss 时合击也有效。',
  },
  {
    atlas: 'gimmickSprites',
    cell: 4,
    name: '救起倒地的姐妹',
    blurb: '碰一下就起来',
    tip: '命用完的姐妹不会立刻出局，而是倒地等另一位姐妹；走过去碰一下就能把她救起来，给她 3 条命。',
    detail: '两位姐妹都倒下才算彻底出局；每轮 30 条命用完可以从这一层继续。',
  },
  {
    atlas: null,
    name: '无尽塔',
    blurb: '每轮重新洗牌',
    tip: '每一轮 54 层（45 个普通层加 9 场首领）重新洗牌。第二轮起每层多两只小怪，整体也更快，最多快四成。',
    detail: '无尽塔的存档和最高分单独保存，和故事冒险互不影响。',
  },
  {
    atlas: 'bosses',
    cell: 0,
    name: '首领连战',
    blurb: '连打五位大守卫',
    tip: '直接连打 10、20、30、40、50 层的五位大守卫，每场开打前送一瓶随机药水。',
    detail: '首领连战的存档和最高分也单独保存。',
  },
];

const SECRETS_GUIDE = [
  {
    atlas: 'items',
    cell: 10,
    name: '隐藏美食坐标',
    blurb: '对着空气连续射雪',
    tip: '第 1、3、11、15、18、31、34、38、41、45、48 层的特定平台空处连续喷雪 6 次，会蹦出 5,000～15,000 分隐藏甜点！',
    detail: '苹果派 5,000、糖果奶昔 7,000、蘑菇汉堡 10,000、樱桃圣代 15,000，顺手打出来超爽！',
  },
  {
    atlas: 'items',
    cell: 9,
    name: '第 12/23/33/42 层跳关红包',
    blurb: '触发 3 轮跳关老虎机',
    tip: '在这些楼层墙角隐藏点连射 6 发，会掉出闪光红包！捡起来触发三轮跳关转轮，最多一次跳过 6 层！',
    detail: '分别对应第 12 层左侧底、23 层右侧底、33 层右上台、42 层右中台。',
  },
  {
    atlas: 'bosses',
    cell: 11,
    name: 'Boss 战后老虎机 & Time 模式',
    blurb: 'FC 版独占惊喜',
    tip: '打赢 10/20/30/40 层后进入 3 轮老虎机，抽出 S-N-O-W 或雪人娃娃直接加 50,000 分并奖 1UP！在标题页输入 ↑×2 →×8 ↓×2 ←×8 或在设置里打开「Time 模式」可体验 2 分钟极速挑战。',
    detail: '在 Time 模式下打到第 40 层，大鼻绿魔还会戴上帅气的紫色墨镜哦！',
  },
  {
    atlas: 'characters',
    cell: 10,
    name: '1P / 2P 双人同屏合作',
    blurb: '随时中途加入',
    tip: '1P 姐姐负责稳健控场，2P 妹妹随时可以按下加入键（Enter / 2P 手柄）同屏配合：一人裹球、一人踢球或叠雪球！',
    detail: '每轮有 30 条命，用完了可以从这一层接着继续；得分达到 100,000 和 600,000 还会各自额外奖 1 条命！',
  },
];

function guideFor(tab) {
  if (tab === 'basics') return BASICS_GUIDE;
  if (tab === 'potions') return POTIONS_GUIDE;
  if (tab === 'monsters') return MONSTERS_GUIDE;
  if (tab === 'gimmicks') return GIMMICK_GUIDE;
  if (tab === 'coop') return COOP_GUIDE;
  return SECRETS_GUIDE;
}

function SpritePreview({ atlas, cell, cell2 }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !atlas) return;
    const ctx = canvas.getContext('2d');
    const info = ATLASES[atlas];
    const img = new Image();
    let dead = false;
    canvas.style.visibility = 'hidden';
    img.onload = () => {
      if (dead) return;
      ctx.clearRect(0, 0, 128, 128);
      const cells = cell2 == null ? [cell] : [cell, cell2];
      const wide = info.w / info.h > 2;
      const box = wide ? 112 : cells.length === 2 ? 58 : 112;
      const boxH = wide ? 28 : box;
      const gap = cells.length === 2 ? 4 : 0;
      const totalW = box * cells.length + gap * (cells.length - 1);
      cells.forEach((idx, n) => {
        const sx = (idx % info.cols) * info.w;
        const sy = Math.floor(idx / info.cols) * info.h;
        ctx.drawImage(img, sx, sy, info.w, info.h, (128 - totalW) / 2 + n * (box + gap), (128 - boxH) / 2, box, boxH);
      });
      canvas.style.visibility = 'visible';
    };
    img.onerror = () => {
      if (!dead) canvas.style.visibility = 'hidden';
    };
    img.src = './snow-sisters/' + info.file;
    return () => {
      dead = true;
    };
  }, [atlas, cell, cell2]);

  if (!atlas) return null;
  return <canvas ref={ref} width={128} height={128} className="sn-manual-preview" aria-hidden="true" />;
}

export function SnowManual({ isGamepad, backLabel, onBack }) {
  const [tab, setTab] = useState('basics');
  const [selected, setSelected] = useState(0);
  const guide = guideFor(tab);
  const item = guide[Math.min(selected, guide.length - 1)];

  function openTab(id) {
    setTab(id);
    setSelected(0);
  }

  return (
    <div className="sn-manual-shell">
      <div className="sn-manual-head">
        <h2>小雪人姐妹说明书</h2>
        <div className="sn-manual-tabs" role="tablist" aria-label="说明书章节" data-gamepad-tabs="切页">
          {TABS.map((entry, idx) => (
            <button
              key={entry.id}
              role="tab"
              data-sn-first={idx === 0 ? true : undefined}
              aria-selected={tab === entry.id}
              aria-pressed={tab === entry.id}
              onClick={() => openTab(entry.id)}
            >
              {entry.label}
            </button>
          ))}
        </div>
        <button data-gamepad-back onClick={onBack}>
          {isGamepad ? (
            <span className="sn-btn-pad" aria-hidden="true">
              <PadKey name="B" />
            </span>
          ) : (
            <kbd className="sn-kbd" aria-hidden="true">
              Esc
            </kbd>
          )}
          {backLabel}
        </button>
      </div>

      <div className="sn-manual-stage">
        <aside className="sn-manual-rail" aria-label="条目列表">
          <ul className="sn-manual-picker">
            {guide.map((entry, idx) => (
              <li key={entry.name}>
                <button
                  type="button"
                  className="sn-manual-pick"
                  aria-pressed={idx === selected}
                  onFocus={() => setSelected(idx)}
                  onClick={() => setSelected(idx)}
                >
                  <span>
                    <strong>{entry.name}</strong>
                    <small>{entry.blurb}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="sn-manual-detail" aria-live="polite">
          <SpritePreview atlas={item.atlas} cell={item.cell} cell2={item.cell2} />
          <div className="sn-manual-copy">
            <h3>{item.name}</h3>
            <p className="sn-manual-blurb">{item.blurb}</p>
            <p>{item.tip}</p>
            <p className="sn-manual-extra">{item.detail}</p>
          </div>
        </section>
      </div>
    </div>
  );
}
