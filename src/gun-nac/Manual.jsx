import { useState } from 'react';
import { PadKey } from '../input/PadKey.jsx';
import { ManualDemo } from './ManualDemo.jsx';
import { AREA_NAMES, SEGMENTS } from './stages.js';

const TABS = [
  { id: 'route', label: '航线 0-9' },
  { id: 'guns', label: '武器 1-5' },
  { id: 'bombs', label: '炸弹 FBTW' },
  { id: 'items', label: '护铠与道具' },
  { id: 'drops', label: '怎么拿到' },
];

const SKIES = ['#102848', '#3a2414', '#2a2410', '#0e3040', '#241848', '#0c3058', '#083048', '#061828', '#1a1848', '#201040'];
const SHORT_AREAS = ['北疆', '西域', '黄河', '长江', '西南', '东海', '南海', '深海', '天宫', '月面'];

const ROUTE_NOTES = [
  {
    blurb: '从这里起飞',
    tip: '京冀长城、内蒙古草原风电、黑龙江大庆油田、大兴安岭林海。',
    grow: '打完进前线补给站，再飞第 1 区。枪和等级都带着走。',
    get: '新游戏直接从这一区出发。',
    desc: '开场关。无人机从燕山长城向北飞，穿过草原上的风车和大庆的油田，直到大兴安岭的林海雪原。走进新地貌时，画面会慢慢换过去，并弹出地名。',
  },
  {
    blurb: '向西',
    tip: '河西走廊、敦煌月牙泉、吐鲁番火焰山、塔里木。',
    grow: '上一区的枪、等级、机翼和炸弹都还在。',
    get: '打完北疆，在补给站出发。',
    desc: '从嘉峪关和酒泉发射场一路向西，经过敦煌的月牙泉，飞过吐鲁番的火焰山，直到塔里木的棉田和钻塔。',
  },
  {
    blurb: '从源头到入海',
    tip: '三江源、壶口瀑布、中原麦田、黄河入海口。',
    grow: '装备从前面的区带着走。',
    get: '打完西域后来这里。',
    desc: '顺着黄河飞。从青海的源头，到山西陕西的壶口瀑布，再到河南的麦田，最后在山东入海。',
  },
  {
    blurb: '向东五段',
    tip: '三峡大坝、两湖稻田、张家界、江南水乡、上海洋山港。',
    grow: '这一区地貌最多，有五段。',
    get: '打完黄河后来这里。',
    desc: '顺着长江向东。重庆的三峡大坝、两湖的稻田、湖南张家界、江浙水乡，最后是上海的集装箱码头。',
  },
  {
    blurb: '由高到低',
    tip: '西藏雪域、四川熊猫、云南雨林、贵州天眼。',
    grow: '装备从前面的区带着走。',
    get: '打完长江后来这里。',
    desc: '从西藏的雪域高原下来，经过四川，到云南的雨林茶山，再到贵州的瀑布和天眼。',
  },
  {
    blurb: '由北向南',
    tip: '渤海黄海、舟山渔场、福建海岸、宝岛台湾。',
    grow: '装备从前面的区带着走。',
    get: '打完西南后来这里。',
    desc: '沿着东海由北向南。青岛烟台的港口、浙江舟山的渔场和海上风电、福建海岸，最后飞到宝岛台湾。',
  },
  {
    blurb: '向南',
    tip: '粤港澳、海南、海上钻井、南沙灯塔。',
    grow: '装备从前面的区带着走。',
    get: '打完东海后来这里。',
    desc: '向南飞过粤港澳，到海南的椰林和发射场，再经过海上钻井平台，直到南沙的岛礁和灯塔。',
  },
  {
    blurb: '向下潜',
    tip: '海洋牧场、蛟龙号、马里亚纳海沟。',
    grow: '装备从前面的区带着走。',
    get: '打完南海后来这里。',
    desc: '从海洋牧场潜下去，经过蛟龙号作业的深海，直到马里亚纳海沟。',
  },
  {
    blurb: '终关补给',
    tip: '深圳宝安机场、北斗星空、天宫空间站。',
    grow: '离开补给站时，每 ¥10 换成 1 枚炸弹，并升一级威力。',
    get: '打完深海后来这里。',
    desc: '从深圳宝安机场拉升，穿过北斗卫星的星空，飞到天宫空间站。打完这一区是终关补给：离开补给站时，钱包里每攒够 ¥10 就自动换成一枚炸弹，威力跟着升，最高 Lv.4。月面上捡到的钱也照这样换。',
  },
  {
    blurb: '终章',
    tip: '广寒宫、月背。打完十区就通关。',
    grow: '通关后看到「山河无恙，保家卫国」。',
    get: '从天宫空间站的补给站飞来。',
    desc: '终章。先飞过广寒宫，再飞到月背。这一区的首领比前面多。十区都打完，就是结局。',
  },
];

const ROUTE_GUIDE = [
  {
    sprite: 'life',
    demo: 'fly',
    sky: '#102040',
    name: '怎么开这架无人机',
    blurb: '枪会自己打',
    tip: '键鼠：WASD 或方向键移动，K 投弹，L 换到下一档机速，Enter 或 Esc 暂停。手柄：左摇杆移动，A 投弹，Y、View、RB 把机速调高，LB 调低，Menu 暂停。',
    grow: '新局从第 0 区、1 号散射、1 级、15 条命起飞。',
    get: '世界地图左上角「空军基地」。',
    desc: '侵略者来犯，你驾驶无人机守住祖国的山川和海洋。飞机自己开枪，不用按住射击。移动是慢慢加速，松开再慢慢停。机速有 4 档，1 档最稳，4 档最快。',
  },
  {
    sprite: 'wing',
    demo: 'hit',
    sky: '#142044',
    name: '被打中与续关',
    blurb: '机翼挡一次',
    tip: '大飞机被打中只变回小飞机。小飞机被打中才扣一条命。',
    grow: '命用完可以「从本区续关」，再给 15 条命，从这一区开头重飞。',
    get: '分数到 3 万、10 万、20 万，以及之后每 20 万，也会奖一条命。',
    desc: '有机翼时被打中，只卸下机翼，不扣命；武器等级如果超过 3，就回到 3，枪还在。没有机翼时扣一条命，钱减半，炸弹威力回到 1 级，枪和等级留着。命用完后从本区续关：15 条命、1 号散射 1 级、卸下机翼，已经寄出还没送到的炸弹减半。',
  },
  ...AREA_NAMES.map((name, i) => ({
    tag: String(i),
    demo: String(i),
    sky: SKIES[i],
    short: `第 ${i} 区 ${SHORT_AREAS[i]}`,
    name,
    places: SEGMENTS[i].map((seg) => seg.name),
    ...ROUTE_NOTES[i],
  })),
];

const GUN_GUIDE = [
  {
    tag: '1',
    name: '散射',
    blurb: '前方散开',
    tip: '1 级只有一发，等级越高弹越粗、散得越开，4 级起才能打到后面。',
    grow: '同号升级；换别的枪会留下现在的等级。没有机翼最高 Lv.3。',
    get: '击落、中段补给或商店 ¥10。',
    desc: '细弹、射得快，单发伤害不高。先是正前方一发，升级后向前散开，装上机翼并升到 4 级以后才会朝后打。',
  },
  {
    tag: '2',
    name: '霹雳导弹',
    blurb: '齐射追踪',
    tip: '一次打出好几枚，会拐去追敌机，打中就炸开一大圈。',
    grow: '1 级两枚，每高一级多一枚，最多六枚。换成这把枪时，等级照旧。',
    get: '击落、中段补给或商店 ¥10。',
    desc: '中国霹雳空空导弹。一次齐射多枚，飞一会儿后各自盯住敌机，打中炸开，旁边的敌人也会被波及。不能劈掉敌方子弹。',
  },
  {
    tag: '3',
    name: '圆月弯刀',
    blurb: '会追最近的怪',
    tip: '小月牙会拐去追最近的怪。那只没了，就改追下一只。打中就没了。',
    grow: '等级是几就同时飞出几把，最多 8 把。换成别的枪时，等级照旧。',
    get: '击落、中段补给或商店 ¥10。',
    desc: '小月牙会拐弯追最近的敌人，刚从画面上方进来的也追。那只被打掉以后，改追下一只。伤害只比散射略高，打中就消失，不穿透，也不劈敌弹。',
  },
  {
    tag: '4',
    name: '火龙',
    blurb: '越飞越短',
    tip: '左右移动，火焰会跟着弯。飞远了就变短、变弱。',
    grow: '等级是几就有几条火柱，最多 6 条。换成这把枪时，等级照旧。',
    get: '击落、中段补给或商店 ¥10。',
    desc: '火焰跟着飞机左右弯。刚喷出来比较长，飞远以后变短，伤害也跟着下降。',
  },
  {
    tag: '5',
    name: '宽幅光束',
    blurb: '穿透留空',
    tip: '光束能穿过敌机。等级越高，束越多。',
    grow: '1 级两束，之后每高一级多一束，最多 8 束。换成这把枪时，等级照旧。',
    get: '击落、中段补给或商店 ¥10。',
    desc: '细光束可以穿过敌机。升级后光束变多，排成一排往前打。不能劈掉敌方子弹。',
  },
];

const BOMB_GUIDE = [
  {
    tag: 'F',
    name: '无人机雷达',
    blurb: '四周水波',
    tip: '连发四道水波纹，扫到的敌人吃重伤，圈内敌弹全部消除。',
    grow: '同字母升威力：每道波打得更痛，最高 Lv.4。',
    get: '击落、中段补给；终关可用钱自动换弹。',
    desc: '无人机雷达跟着飞机走，从机身向四周连发四道 WiFi 一样的水波纹。波前碰到的敌人和首领各吃一记重伤，波圈里的敌弹全部消除。',
  },
  {
    tag: 'B',
    name: '冰壁',
    blurb: '全屏横扫',
    tip: '大范围清弹，沿途持续伤害。',
    grow: '同字母升威力，最高 Lv.4。',
    get: '击落、中段补给；终关可用钱自动换弹。',
    desc: '一道纵贯全屏的冰墙左右横扫整个战场，沿途持续造成伤害，并清掉碰到的敌弹。',
  },
  {
    tag: 'T',
    name: '雷电',
    blurb: '整屏落雷',
    tip: '不用瞄准。1 级五道，每高一级多一道，4 级八道，从屏顶劈到屏底。',
    grow: '同字母升威力，最高 Lv.4。闪电更密，打得也更疼。',
    get: '击落、中段补给；终关可用钱自动换弹。',
    desc: '整屏落下带分叉的闪电，开头自上而下劈落，接着再闪几次。道与道之间没有空档，敌弹全部清掉，敌人和首领都会被电到。',
  },
  {
    tag: 'W',
    name: '水弹',
    blurb: '延迟砸落',
    tip: '持续时间最长，适合压首领。',
    grow: '同字母升威力，最高 Lv.4。',
    get: '击落、中段补给；终关可用钱自动换弹。',
    desc: '先向上升起，片刻后化作多波水柱从顶部接连砸落。四种炸弹里它放得最久，适合清场和压住首领，碰到的敌弹也会消掉。',
  },
];

const ITEM_GUIDE = [
  {
    sprite: 'wing',
    name: '机翼',
    blurb: '小飞机变大',
    tip: '小飞机拿到会变大，并能挡一次。已经是大飞机时，改为武器升 1 级。',
    grow: '没有机翼最高 Lv.3，有机翼最高 Lv.8。被打掉时只卸翼、不扣命；等级超过 3 就回到 3。',
    get: '掉落里很少出现；商店 ¥10。',
    desc: '让小飞机变大一点，主武器才能升过 3 级，最高到 8 级。大飞机被打中时只卸下机翼、不扣命，枪还在；等级如果超过 3，就回到 3。',
  },
  {
    tag: 'P',
    tone: 'gun',
    name: '升级芯片',
    blurb: '两枚升一级',
    tip: '集齐 2 枚 P，当前主武器自动升 1 级。',
    grow: '普通最高 Lv.3，装翼最高 Lv.8。',
    get: '击落和中段补给都会掉，比机翼常见。',
    desc: '每集齐 2 枚 P，当前主武器升 1 级。没有机翼时最高 Lv.3，有机翼时最高 Lv.8。',
  },
  {
    tag: '★',
    tone: 'gun',
    name: '清屏星',
    blurb: '瞬间清场',
    tip: '消灭画面里已出场的普通敌机并清空敌弹。',
    grow: '照常结算击落分数。',
    get: '比机翼还少，要隔很久才出现一次。',
    desc: '拾取瞬间消灭当前画面里所有已出场的普通敌机并清空敌弹，照常结算击落分数。',
  },
  {
    sprite: 'money',
    name: '钱袋 ¥',
    blurb: '过关买装备',
    tip: '每袋加 ¥3，进补给站花。',
    grow: '可买枪、机翼、连射或预送炸弹。',
    get: '击落和中段补给最常掉的就是钱袋。',
    desc: '每袋加 ¥3。打完本区后在补给站买武器、机翼、连射，或把炸弹寄到后面的区。',
  },
  {
    sprite: 'life',
    name: '备用战机 1UP',
    blurb: '加一条命',
    tip: '备用飞机 +1。如果还是小飞机，会顺便变大。',
    grow: '新局带 15 条命。这架备用战机是在现有命数上再加一条。',
    get: '比机翼更少见；分数到 3 万、10 万、20 万以及之后每 20 万也会奖一条命。',
    desc: '备用飞机 +1。这时候如果还是小飞机，会一起变大。',
  },
];

const DROP_GUIDE = [
  {
    sprite: 'wing',
    demo: 'wing',
    name: '机翼怎么拿',
    blurb: '掉落里很少',
    tip: '钱袋和升级芯片常见。机翼大约每三十件才有一只，清屏星和备用战机更少。',
    grow: '商店也能花 ¥10 买。已经是大飞机时，再拿到机翼改为升 1 级。',
    get: '击落、中段补给、商店 ¥10。',
    desc: '击落和蓝色补给机走同一条掉落顺序：大多是钱袋和升级芯片，中间夹着枪和炸弹。大约每三十件才有一只机翼，有时这一格会换成清屏星或备用战机。',
  },
  {
    sprite: 'courier',
    demo: 'courier',
    name: '枪和补给从哪来',
    blurb: '打下来才有',
    tip: '过关不收回枪。同号升级，换一种枪会留下现在的等级。',
    grow: '新局和本区续关从 1 号 1 级起飞。打过一区之后，枪带着走。',
    get: '击落、中段补给兵、海上长船、商店 ¥10。',
    desc: '新局从 1 号散射开始打，其余的枪要自己击落或到商店买。击落大约每 6 只掉一件，蓝色补给机和海上长船也走同一条顺序。商店花 ¥10 可以换成别的枪，或给现在这把升级。',
  },
  {
    sprite: 'money',
    demo: 'money',
    name: '钱袋、补给站与奖命',
    blurb: '过关花钱包',
    tip: '枪和机翼各 ¥10，连射 ¥6（最多 5 次），预送炸弹 ¥4。',
    grow: '得分达 3 万、10 万、20 万及之后每 20 万奖 1 命。',
    get: '战斗里经常掉。十个区走同一条掉落顺序。',
    desc: '每个钱袋加 ¥3。过关进前线补给站，可买 1～5 号枪、机翼、连射，或把炸弹寄到后面的区。打完第 8 区云海·天宫空间站，离开补给站时每 ¥10 自动换成 1 枚炸弹并升一级威力；月面上捡到的钱也照这样换。',
  },
];

function guideFor(tab) {
  if (tab === 'route') return ROUTE_GUIDE;
  if (tab === 'guns') return GUN_GUIDE;
  if (tab === 'bombs') return BOMB_GUIDE;
  if (tab === 'items') return ITEM_GUIDE;
  return DROP_GUIDE;
}

function itemKey(item) {
  return item.tag || item.sprite || item.name;
}

function leadText(tab) {
  if (tab === 'route')
    return '十个区从北疆飞到月面。每一区里地貌会换，画面慢慢渐变，并弹出地名。过关后枪、等级、机翼和炸弹都带着走进下一区。';
  if (tab === 'guns') return '共有 1～5 五种主武器。捡到相同数字就升级，换一种数字会换成那把枪，并留下现在的等级。小飞机最高 Lv.3，装上机翼最高 Lv.8。';
  if (tab === 'bombs')
    return '捡到相同字母升 1 级（最高 Lv.4），换成别的字母就换炸弹，威力从 1 级重新算。Lv.1 用掉 1 枚，Lv.2 及以上用掉 2 枚。炸弹还在放的时候，主武器暂时变成散射。';
  if (tab === 'items') return '机翼很少见到。拿到后小飞机变大，武器才能升过 3 级；被打中只卸翼、不扣命，等级超过 3 就回到 3。';
  return '掉落以钱袋和升级芯片为主。枪和炸弹夹在中间，机翼大约每三十件才有一只，清屏星和备用战机更少。';
}

function titleOf(tab, item) {
  if (tab === 'guns') return `${item.tag} 号 ${item.name}`;
  if (tab === 'bombs') return `${item.tag} ${item.name}`;
  if (tab === 'route' && item.tag) return `第 ${item.tag} 区 ${item.name}`;
  return item.name;
}

export function FlightManual({ isGamepad, backLabel, onBack }) {
  const [tab, setTab] = useState('route');
  const [selected, setSelected] = useState(0);
  const [level, setLevel] = useState(4);
  const guide = guideFor(tab);
  const item = guide[Math.min(selected, guide.length - 1)];

  function openTab(id) {
    setTab(id);
    setSelected(0);
    setLevel(4);
  }

  return (
    <div className="gn-manual-shell">
      <div className="gn-manual-head">
        <h2>中国战机说明书</h2>
        <div className="gn-manual-tabs" role="tablist" aria-label="说明书章节" data-gamepad-tabs="切页">
          {TABS.map((entry, idx) => (
            <button
              key={entry.id}
              role="tab"
              data-gn-first={idx === 0 ? true : undefined}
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
            <span className="gn-btn-pad" aria-hidden="true">
              <PadKey name="B" />
            </span>
          ) : (
            <kbd className="gn-kbd" aria-hidden="true">
              Esc
            </kbd>
          )}
          {backLabel}
        </button>
      </div>

      <div className="gn-manual-stage">
        <aside className="gn-manual-rail" aria-label="条目列表">
          <p className="gn-manual-lead">{leadText(tab)}</p>
          <ul className="gn-manual-picker">
            {guide.map((entry, idx) => (
              <li key={itemKey(entry)}>
                <button
                  type="button"
                  className="gn-manual-pick"
                  aria-pressed={idx === selected}
                  data-gn-manual-item={idx}
                  onFocus={() => setSelected(idx)}
                  onClick={() => setSelected(idx)}
                >
                  {entry.sprite ? (
                    <i className={'gn-item-sprite gn-sprite-' + entry.sprite} aria-hidden="true" />
                  ) : (
                    <i
                      className={'gn-badge gn-badge-' + (entry.tone || (tab === 'bombs' ? 'bomb' : 'gun'))}
                      aria-hidden="true"
                    >
                      {entry.tag}
                    </i>
                  )}
                  <span>
                    <strong>{entry.short || titleOf(tab, entry)}</strong>
                    <small>{entry.blurb}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="gn-manual-detail" aria-live="polite">
          <div className="gn-manual-showcase">
            <ManualDemo tab={tab} item={item} level={level} />
            {tab === 'guns' && (
              <div className="gn-manual-levels" role="group" aria-label="武器等级预览">
                {[
                  { lv: 1, label: 'Lv.1' },
                  { lv: 4, label: 'Lv.4' },
                  { lv: 8, label: 'Lv.8 机翼' },
                ].map((opt) => (
                  <button
                    key={opt.lv}
                    type="button"
                    aria-pressed={level === opt.lv}
                    onClick={() => setLevel(opt.lv)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="gn-manual-copy">
            <h3>{titleOf(tab, item)}</h3>
            <p className="gn-manual-blurb">{item.blurb}</p>
            <p>{item.desc}</p>
            <dl className="gn-manual-facts">
              <div>
                <dt>实战提示</dt>
                <dd>{item.tip}</dd>
              </div>
              <div>
                <dt>成长</dt>
                <dd>{item.grow}</dd>
              </div>
              <div>
                <dt>怎么拿到</dt>
                <dd>{item.get}</dd>
              </div>
            </dl>
          </div>
        </section>
      </div>
    </div>
  );
}
