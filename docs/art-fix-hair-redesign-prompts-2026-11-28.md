# 姐姐 / 妹妹发型重设计提示词（2026-11-28）

上一轮是把头发从一张精灵剪下来贴到另一张上，顶髻发糊、马尾变细，攀爬图还被缩小，看起来假。这一轮作废那批贴图，按合照重新出图。

身份以 `public/assets/family.png` 为准（也可看 `public/artworks/7.jpg`、`3.jpg`）：
- 姐姐（合照左起第 3 个、两个孩子里较高的）：头顶一个小而清楚的圆顶髻，两侧头发贴着脑袋，不是马尾，也不是高椭圆发髻，也不是妈妈那种大侧髻。
- 妹妹（合照最小的那个）：头顶圆圆的，左右各一根明显翘起的「耳朵形」双马尾，头顶没有发髻。

姿势和身体参考只能用 `public/assets/_backup-2026-11-28/before-hair-fix/` 里的对应文件（已换色、发型仍反，但线条完整）。不要把当前 `public/assets/sister-*.png`、`little-*.png`（已拒绝的剪贴稿）当作风格或头发参考。

## Style block（每张提示词前面都加这一段，约 55 词）

Child's crayon and black marker drawing on ivory paper (#D8D6CF), orthographic side view, paper-cutout stick-figure. Hard uneven marker outlines in near-black ink (#1A1515). Flat crayon fills only, no soft airbrush edges, no 3D shading, no realistic hair, no background. Magenta triangular dress about #E3085F. Naïve child-drawn proportions, same family as the reference photo.

## 8 张 subject lines

把 style block 放在最前，然后接对应这一行，再接 negatives。

1. `sister-player` (1254×1254): Older sister standing, facing us, full figure filling the square. A small neat round bun sits on the crown, like the taller child in the family photo. Hair stays close to the head at the sides. No pigtails, no tall oval bun. Magenta triangular dress, simple smiling face, stick-figure arms and legs.

2. `sister-attack` (1254×1254): The same older sister, same small crown bun and magenta dress, now in her attack pose: body leaning, one arm stretched out, smiling. Full figure in the square, no pigtails, no tall bun.

3. `sister-climb` (267×387): The same older sister climbing, reaching upward, same small crown bun and magenta dress. Leave enough headroom for the bun. Keep the body the same size as the pose reference; do not shrink the figure to fit the bun.

4. `sister-crawl` (252×400): The same older sister crawling on hands and knees, same small crown bun and magenta dress, head turned forward, no pigtails.

5. `little-player` (1254×1254): Younger sister standing, facing us, full figure filling the square. Rounded head with two clear ear-shaped pigtails sticking out left and right, like the smallest child in the family photo. No bun on top. Magenta triangular dress, simple smiling face.

6. `little-attack` (1254×1254): The same younger sister, same ear-shaped pigtails and magenta dress, now in her attack pose: one arm out, smiling. Full figure in the square, no bun on top.

7. `little-climb` (199×400): The same younger sister climbing, reaching upward, same ear-shaped pigtails and magenta dress, no bun on top. Keep the body the same size as the pose reference.

8. `little-crawl` (229×400): The same younger sister crawling on hands and knees, same ear-shaped pigtails and magenta dress, no bun on top.

## Negatives

no photorealism, no anime, no pixel art, no 3D lighting, no soft airbrush edges, no baked drop shadow, no background, no text, no watermark, no adult proportions, no green or blue or purple dress, no collage, no pasted-on hair, no messy scribble bun, no tall oval bun on the younger sister, no pigtails on the older sister, no swapping the two girls' bodies, no shrinking the climb pose

## Variation grid（某一张不好时，只改其中一个变量再出）

- 顶髻大小：再小一点、更圆、只坐在头顶，不要占满后脑
- 马尾形状：更像合照里翘起的「耳朵」，不要细螺旋小卷
- 描边粗细：接近合照的蜡笔黑线
- 裙子品红饱和度：接近合照 `#E3085F`
- 头身比：接近 before-hair-fix 里的对应姿势

## 工具

用 Cursor 内置 Image Gen。每张都把 style block + subject + negatives 一齐给它，并附上 `family.png`（身份和发型）以及 before-hair-fix 里对应的那张（姿势、身体、画布）。出图后按任务书做透明底和画布对齐。
