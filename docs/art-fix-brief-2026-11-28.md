# 花园王国：修改目标与提示词

日期：2026-11-28（北京时间）
仓库：https://github.com/itjun/itjun-fairy-tale（当时的 `main` @ `376d8f69939d48d8706b576ced37e01649421753`）
范围：只改下面列出的问题。不要重画加纳战机、雪姐妹，也不要覆盖原文件；先把结果写到副本，确认后再替换。

像素由 Image Gen 出图。画布补边、对照片检查、更新文档，Cursor 可以直接做。出图后请把 PNG 发回，由美术指导对照原画挑图并再检查一遍。

---

## 共用风格块（每条出图提示词都放在最前面）

约 55 词，不要改写。色值是 2026-11-28 从 11 张画展照片和第 12 幅原画推断的，尚未正式锁定。

```text
Six-year-old child's naive felt-tip drawing on warm ivory paper #D8D6CF. Heavy uneven charcoal-black contours near #2A2426. Vivid scribble fills in magenta #D876B8, cobalt #394988, lime #87A059 and crimson #A33E45, with paper-white gaps inside the color. Crooked geometry, primitive proportions, flat coloring, no directional light, no smooth vector, no 3D shading.
```

共用否定：no baked drop shadow, no text, no numerals, no watermark, no logo, no UI, no photorealism, no professional illustration, no airbrushed soft edges, no photographed table or page border.

出图方式与仓库现有素材相同：内置 Image Gen。关卡背景用 `Use case: illustration-story`，角色和透明物件不用这个 use case。尺寸写进提示词。不要用像素风的网格规则。

参考图请一并交给 Image Gen：

- 风格与身份：`public/artworks/7.jpg`、`3.jpg`（画展阅读方向见 `src/HomeMenu.jsx` 的 `turns`；这两张照片在磁盘上是侧向的，先在心里转正再看）
- 衣服颜色对照：`public/assets/family.png`
- 关卡疏密对照：`public/assets/level-rainbow.png`、`level-family.png`、`level-sweet.png`
- 姿势对照（只改衣服、不改动作时）：当前对应的 `*-player.png` / `*-attack.png` / `*-climb.png` / `*-crawl.png`

---

## 问题 1：爸爸攻击图画布不是正方形

### 问题

- `public/assets/dad-attack.png` 实测 1086×1448，不是正方形。
- `src/game/engine.js` 在非爬、非爬行时用 `width = height = CHARACTERS[id].height`，站立和攻击都铺在正方形平面上。
- 其余可玩角色的站立/攻击图都是 1254×1254。结果是爸爸攻击时被横向拉宽。

### 目标

做成正方形画布，人物本身不要被拉伸。优先统一到 1254×1254，真透明底。原文件只复制，不覆盖。

### Cursor 直接做（先做这一项，不必出新图）

1. 复制 `public/assets/dad-attack.png`，不要改原件。
2. 按不透明像素的外接框，把图形等比放进正方形：先左右补透明边得到 1448×1448，再按 `dad-player.png` 的主体占比（站立图内容框约占画布 59%–62%）缩放到 1254×1254。禁止非等比缩放。
3. 保存为副本，例如 `dad-attack-square.png`，用透明 PNG。
4. 验收：画布正好 1254×1254；用正方形预览时，头身和四肢比例与补边前的原图一致，不再变胖；四周是真透明，不要白底。

`public/assets/girl-attack.png` 是 768×1024，而且代码没有引用（花园小游戏只用 `girl-player.png`）。这次可以不动；如果也要补，用同一规则做成 1254×1254 副本。

---

## 问题 2：沙漠关背景尺寸和画风都不对

### 问题

- `public/assets/level-desert.png` 实测 800×387，宽高比约 2.07。同系列另外 8 张 `level-*.png` 都是文档中的 1536×1024（3:2），像素大约只有同伴的五分之一。
- 画风像分层着色的关卡概念图：峡谷剖面、背景里有奔跑的角色、洞穴灯光、石拱、字母 A。不像象牙纸上疏朗的彩笔画。
- 相关：`public/assets/landscape-desert.png` 是 1280×720，几乎只剩一层淡沙色，母题几乎看不见。其他 `landscape-*.png` 多为 1600×900。

### 目标

重做 `level-desert.png`：1536×1024，3:2，不透明象牙纸底，疏朗、没有连续地面、不要把玩家或关卡标注画进背景。母题可以是沙漠（仙人掌、简单的土屋或风车、灯笼洞口、歪斜的太阳），但必须和彩虹关、家庭关说同一种笔。

可选：顺手重做 `landscape-desert.png` 为 1600×900，同一套母题，更疏，供风景条使用。

### 生成提示词：level-desert.png

把「共用风格块」放在最前面，然后贴下面整段。同时附上 `level-rainbow.png`、`level-family.png` 作疏密和笔触参考，不要附上现有的 `level-desert.png`（它就是要被替换的那张）。

```text
Use case: illustration-story.
Asset type: wide 1536x1024 backdrop image for a young child's side-scrolling game, NOT a game screenshot, NOT a level design mockup.
Style block: Six-year-old child's naive felt-tip drawing on warm ivory paper #D8D6CF. Heavy uneven charcoal-black contours near #2A2426. Vivid scribble fills in magenta #D876B8, cobalt #394988, lime #87A059 and crimson #A33E45, with paper-white gaps inside the color. Crooked geometry, primitive proportions, flat coloring, no directional light, no smooth vector, no 3D shading.
The two supplied images are style and density references only (sparse felt-tip landscape on ivory paper). Create a NEW desert-themed arrangement in that exact same language.
Warm ivory paper background with delicate paper grain, evenly lit, no photographed table, shadows, page borders, folds or hands.
Sparse naive desert motifs distributed in the lower-middle, generous blank paper between them: two or three wobbly lime or olive cacti with simple black outlines; one small crooked sand-colored or pale-yellow adobe hut with a simple triangular roof; one simple child-drawn windmill with an uneven star of blades; one small dark arch as a lantern cave mouth, just a naive doorway with a tiny yellow-orange scribbled lantern, not a realistic cave interior; a small wobbly crimson sun with black rays in the upper-right. Optional: a few sparse brown-orange dune marks, each a short separate crayon hill, not a continuous ground strip. Bottoms of objects about 80% down the canvas, tops of buildings no higher than about 55% down. Upper 35% and bottom 12% mostly empty ivory paper.
No player character, no running child, no stick figures, no animals with faces unless a tiny simple bird mark, no letter A, no labels, no arrows, no platforms, no ledges for gameplay, no aqueduct, no realistic canyon strata, no shaded rock volumes, no horizon line, no continuous sand ground, no photoreal dunes.
Composition: 3:2 landscape, airy and readable, isolated elements separated by blank paper. No UI, no text, no numerals, no decorative frame, no gradient sky, no 3D rendering, no professional concept art.
```

变更网格（每次只改一件事）：

1. 再疏一些：只留仙人掌、土屋、太阳，拿掉风车和洞口。
2. 把风车画得更大、更歪，放在右下，仍不超过画面高度的 42%。
3. 沙丘改成更暖的筒橙 `#C87B4D` 短笔触，仍然不是连续地面。
4. 洞口只画成一个歪歪的黑拱门加一盏小黄灯，不要画出洞内。

验收：正好 1536×1024；象牙纸底；没有人物、字母、跳台、连续地面；笔触和留白能对上彩虹关；缩小到游戏里大约 18 个世界单位高（1080p 下约 1080 像素高）时，仙人掌和小屋仍能认出来。

### 生成提示词：landscape-desert.png（可选）

```text
Use case: illustration-story.
Asset type: wide 1600x900 (16:9) sparse landscape strip, same desert motifs as the 1536x1024 level backdrop, even more empty paper in the center. Six-year-old child's naive felt-tip drawing on warm ivory paper #D8D6CF. Heavy uneven charcoal-black contours near #2A2426. Vivid scribble fills, paper-white gaps, flat coloring, no directional light.
A tiny crooked adobe hut and two simple cacti sit far apart on the lower third; a small wobbly crimson sun in a corner. No player, no cave interior, no continuous ground, no text, no 3D shading. Leave the middle mostly blank ivory so gameplay can sit in front.
```

---

## 问题 3：可玩角色衣服颜色和原画、首页合照不一致

### 问题

- `public/assets/family.png`（仍用于首页和聚会弹窗）以及第 7、第 3 幅原画、设计说明 `docs/design/single-player-characters/README.md` 是一致的：爸爸是白或象牙色四方口袋衬衫，妈妈是偏红的三角裙，姐姐和妹妹是品红或粉的三角裙。
- 可玩素材却是：`dad-player` 蓝衫白窗格，`mom-player` 绿裙，`sister-player` 红裙，`little-player` 紫裙。
- 发型和身高差是对的，衣服色不对。爬和爬行图也是同一套错色。

### 目标

身份锁在原画上，不要靠换色识别角色。重做四位角色的站立、攻击、攀爬、爬行，共 16 张（不含未使用的 `girl-attack.png`，也不改花园用的 `girl-player.png`）。

| 角色 | 画布 | 身份（必须认得出） | 衣服目标色 |
| --- | --- | --- | --- |
| 爸爸 dad | 站立/攻击 1254×1254；爬/爬行按现图宽高比，不要强行改方 | 短发、细长四肢、方形四口袋上衣 | 白或象牙衫，黑线四个口袋。不要蓝衫。 |
| 妈妈 mom | 同上 | 最高的女角色，顶髻加两侧长发，三角裙 | 品红偏红三角裙，主色 `#D876B8`，深处可到 `#A33E45`。不要绿裙。 |
| 姐姐 sister | 同上 | 较高的小女孩，两侧发束，三角裙 | 品红/粉三角裙 `#D876B8`。现有红裙接近，仍统一到品红，不要变成另一种模板。 |
| 妹妹 little | 同上 | 最矮，明显的高椭圆发髻，短三角裙 | 同一品红家族的短三角裙 `#D876B8` 或稍深的 `#AD6391`。不要紫裙。 |

共同：不规则圆白脸、弯眼、简单笑容、火柴人细肢、粗细不均的近黑轮廓、涂色里露出纸白。姿势跟当前对应文件一致，只修正衣服颜色和线质。真透明底。站立/攻击主体约占画布 90% 的宽或高，也可对标现有站立图 59%–62% 的内容框，但同一套 16 张要统一，不要一张大一张小。填充尽量落到真不透明（α=255），边缘是硬彩笔线，不要整张停在 α≈249–251。

`family.png` 本身不用改。

### 角色共用前缀（每条角色提示词都先贴这段，再贴下面的主体句）

```text
Asset type: a single character sprite, true transparent background, no paper backdrop, no checkerboard, no ground shadow, no other characters, no props, no text.
Style block: Six-year-old child's naive felt-tip drawing. Heavy uneven charcoal-black contours near #2A2426. Vivid scribble fills with paper-white gaps, crooked geometry, flat coloring, no directional light, no smooth vector, no 3D shading.
The supplied photos of the child's drawings (mentally rotate sideways photos upright) and family.png define identity and outfit colors. The supplied current sprite defines the pose only; keep that pose, do not invent a new action. Recolor and redraw the outfit to match the original drawings, preserving this character's unique hair and body proportions. Do not turn all four family members into the same template.
White face, curved happy eyes, simple smile, thin stick limbs. Centered on a square 1254x1254 canvas for stand and attack (climb and crawl keep the source aspect and almost fill the frame). Motif large and readable. Crisp irregular marker edges, opaque fills (alpha 255), actual transparency around the figure.
```

站立/攻击把画布写成 1254×1254。爬/爬行改成：keep the source aspect ratio, almost fill the frame, true transparent background.

### 主体句（一条资产一句，接在前缀后面）

```text
dad-player.png: father standing, short black hair, thin stick limbs, ivory-white square shirt with four black-outlined pockets (two-by-two), facing us, full figure, 1254x1254.
dad-attack.png: the same father in an attacking stride, one arm stretched out, same ivory-white four-pocket shirt, same short hair, 1254x1254, do not widen the body.
dad-climb.png: the same father climbing upward, same ivory-white four-pocket shirt, source aspect, almost fill the frame.
dad-crawl.png: the same father crawling, same ivory-white four-pocket shirt, source aspect, almost fill the frame.

mom-player.png: mother standing, tallest female, hair in a top bun with long hair at both sides, magenta-crimson triangular dress #D876B8 with deeper #A33E45 strokes, 1254x1254.
mom-attack.png: the same mother in an attacking stride, same bun and long side hair, same magenta-crimson triangular dress, 1254x1254.
mom-climb.png: the same mother climbing upward, same dress and hair, source aspect, almost fill the frame.
mom-crawl.png: the same mother crawling, same dress and hair, source aspect, almost fill the frame.

sister-player.png: older daughter standing, taller girl, two side hair bunches, magenta-pink triangular dress #D876B8, 1254x1254.
sister-attack.png: the same older daughter in an attacking stride, same side bunches, same magenta-pink dress, 1254x1254.
sister-climb.png: the same older daughter climbing upward, same dress and hair, source aspect, almost fill the frame.
sister-crawl.png: the same older daughter crawling, same dress and hair, source aspect, almost fill the frame.

little-player.png: youngest daughter standing, smallest figure, a distinctly tall oval bun on top of the head, short magenta triangular dress #D876B8 or slightly deeper #AD6391, 1254x1254.
little-attack.png: the same youngest daughter in an attacking stride, same tall oval bun, same short magenta dress, 1254x1254.
little-climb.png: the same youngest daughter climbing upward, same dress and bun, source aspect, almost fill the frame.
little-crawl.png: the same youngest daughter crawling, same dress and bun, source aspect, almost fill the frame.
```

变更网格（每次只改一件事，先在爸爸站立图上试）：

1. 只改衣服颜色，线宽和姿势完全跟当前精灵走。
2. 轮廓再接近炭黑 `#2A2426`，略加粗一点，仍保持粗细不均。
3. 涂色里多留一些纸白空隙，不要涂满。
4. 四个口袋画得更像原画：方格子，黑线框，衫是象牙白不是蓝。
5. 缩小到大约 159 像素高（1080p 下爸爸的游戏尺寸）仍能看清四口袋和剪影。

验收：并排对比 `family.png` 和第 7 幅原画，四个人的发型仍能分开；爸爸不是蓝衫，妈妈不是绿裙，妹妹不是紫裙；站立/攻击都是 1254×1254；攻击图在正方形预览里不变形；透明底，没有白边光晕。

如果先只做问题 1 的补边，等这批新图回来后再替换 `dad-attack.png`，避免做两次。

---

## 可以稍后做，这次不必出图

1. 文档尺寸过时，但还能运行：`ui-paper-panel.png` 实测 1254²（文档写 1024²），按钮 2172×724（文档写 1536×512，比例仍是 3:1），`build/icon-source.png` 1254²（构建脚本会缩到 1024，输出是对的）。Cursor 可以先把文档改成实测值，不必重画 UI。
2. 生成图边缘偏软：例如 `dad-player.png` 真正 α=255 的像素只有约 0.05%，可见区平均 α≈249.5；`ui-button-pink.png` 有 9,898 个浅色光晕像素。以后可用脚本把 α≥240 收成 255，并收硬边缘，保留 before/after，不覆盖原件。新角色图请尽量直接出到硬边。
3. `public/` 里约有 103 种画布。新主线角色和关卡背景请分别锁在 1254×1254 与 1536×1024，不要再引入新尺寸。
4. `boss-mushroom.png` 未被森林首领引用（森林用的是 `boss-tree`）。不要删，除非另有说明。

---

## 建议交给 Cursor 的顺序

1. 给 `dad-attack.png` 补正方形副本（问题 1，不用出图）。
2. 用上面的提示词重做 `level-desert.png`（问题 2）。
3. 用上面的提示词重做 16 张角色图（问题 3）。若第 3 步会重出 `dad-attack.png`，第 1 步的副本只作临时修复。
4. 把新图放到副本目录，跑一次游戏：爸爸攻击时不再被拉宽；沙漠关在 1080p 下不发糊，也看不到字母 A 或背景里的小人；选角和站立图的衣服能对上首页合照。

把生成结果和补边后的预览发回美术指导，再决定哪些替换进 `public/assets/`。
