# 四角色身份锁定（2026-12-01）

依据：女儿原画 `public/artworks/7.jpg`（画廊旋转 -90° 后观看，一家四口主依据）、`3.jpg`（补充发型与粉色笔触）、`docs/design/single-player-characters/README.md`。该说明写明：现有 `family.png` 不优先于原画。

用户要求：四个角色颜色要区分、发型要区分，遵循原画设计理念。

## 身份

| 角色 | 发型 | 衣服 | 参考色 |
| --- | --- | --- | --- |
| 爸爸 dad | 短发 | 象牙白四口袋方衫 | 衫约 `#F8F0E0` |
| 妈妈 mom | 较大顶髻，两侧有长发 | 红色三角裙（第 7 幅的红，不是品红） | 裙约 `#C41E3A` |
| 姐姐 sister | 两侧发束，没有顶髻 | 粉红三角裙（第 3 幅中间那位） | 裙约 `#F0559A` |
| 妹妹 little | 明显的高椭圆发髻，没有马尾；最矮，裙子更短 | 深玫红短三角裙，须能同时区别于妈妈的红和姐姐的粉 | 裙约 `#C2185B` |

不要用雪人姐妹 2P 的紫裙作为主线妹妹的颜色。那是小游戏里的 2P 设定，不应写进共用的 `little-player` / `little-attack`。

## Style block（每张提示词前面都加）

Child's crayon and black marker drawing on ivory paper (#D8D6CF), orthographic side view, paper-cutout stick-figure. Hard uneven marker outlines in near-black ink (#1A1515). Flat crayon fills only, no soft airbrush edges, no 3D shading, no realistic hair, no background. Naïve child-drawn proportions, same family as the daughter's original drawings.

## Subject lines

1. `mom-player` 1254×1254: Mother standing, facing us, full figure filling the square. Larger bun on the crown and long hair at the sides, like the tallest woman in artwork 7. Red triangular dress about #C41E3A, not pink, not magenta. Simple smiling face.
2. `mom-attack` 1254×1254: The same mother, same large bun, long side hair, and red dress, in her attack pose with one arm out. Full figure in the square.
3. `mom-climb` (keep current canvas): The same mother climbing, reaching upward, same bun, side hair, and red dress. Do not shrink the body.
4. `mom-crawl` (keep current canvas): The same mother crawling, same bun, side hair, and red dress.
5. `sister-player` 1254×1254: Older sister standing, facing us, full figure filling the square. Two side hair bundles / pigtail tufts, NO bun on top, like the middle girl in artwork 3. Bright pink triangular dress about #F0559A, not red, not magenta-red. Simple smiling face.
6. `sister-attack` 1254×1254: The same older sister, same side hair bundles and pink dress, in her attack pose with one arm out. No bun.
7. `sister-climb` (keep current canvas): The same older sister climbing, same side hair bundles and pink dress, no bun. Do not shrink the body.
8. `sister-crawl` (keep current canvas): The same older sister crawling, same side hair bundles and pink dress, no bun.
9. `little-player` 1254×1254: Youngest sister standing, facing us. She MUST fill about 95% of the canvas height (very little empty space above the bun). Distinctive tall oval bun sticking up from the crown, like the smallest child in artwork 7. NO pigtails. Short deep-rose triangular dress about #C2185B, different from mother's red and sister's pink. Simple smiling face, smallest of the three girls but not tiny in the frame.
10. `little-attack` 1254×1254: The same youngest sister, same tall oval bun and short deep-rose dress, in her attack pose. Fill about 95% of the canvas height. No pigtails.
11. `little-climb` (keep current canvas): The same youngest sister climbing, same tall oval bun and short deep-rose dress, no pigtails. Body scale close to the current climb canvas fill, do not shrink.
12. `little-crawl` (keep current canvas): The same youngest sister crawling, same tall oval bun and short deep-rose dress, no pigtails.
13. `family.png` 1536×1024: The four of them holding hands in a row, left to right: dad (ivory four-pocket shirt, short hair), mom (red dress, large bun, long side hair), sister (pink dress, side hair bundles, no bun), little (short deep-rose dress, tall oval bun, no pigtails). Same crayon style as artworks 7 and 3. Transparent or plain background matching the current family.png use. Heights step down clearly from dad to little.

## Negatives

no photorealism, no anime, no pixel art, no 3D lighting, no soft airbrush, no drop shadow, no background (except family lineup paper), no text, no watermark, no adult proportions, no green or blue or purple dress, no swapping mom and sister hair, no pigtails on the youngest sister, no tall oval bun on the older sister, no making the youngest tiny in the square frame, no collage or pasted-on hair

