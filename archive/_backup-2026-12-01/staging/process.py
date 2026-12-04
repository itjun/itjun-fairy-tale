from PIL import Image, ImageDraw, ImageFilter, ImageChops
import sys, os, json

GEN = '/Users/itjun/.cursor/projects/Users-itjun-iLearn-itjun-fairy-tale/assets'
OLD = '/Users/itjun/iLearn/itjun-fairy-tale/public/assets/_backup-2026-12-01'
STG = '/Users/itjun/iLearn/itjun-fairy-tale/public/assets/_backup-2026-12-01/staging'
INK = (26, 21, 21)


def cutout(path, drop_islands=False):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    mn = ImageChops.darker(ImageChops.darker(im.getchannel('R'), im.getchannel('G')), im.getchannel('B'))
    light = mn.point(lambda v: 255 if v > 205 else 0)
    flood = light.copy()
    seeds = [(x, 0) for x in range(0, w, 7)] + [(x, h - 1) for x in range(0, w, 7)] + \
            [(0, y) for y in range(0, h, 7)] + [(w - 1, y) for y in range(0, h, 7)]
    for s in seeds:
        if flood.getpixel(s) == 255:
            ImageDraw.floodfill(flood, s, 128)
    bg = flood.point(lambda v: 255 if v == 128 else 0)
    if drop_islands:
        work = flood.point(lambda v: 255 if v == 255 else 0)
        comps = []
        while True:
            data = work.tobytes()
            i = data.find(b'\xff')
            if i < 0:
                break
            ImageDraw.floodfill(work, (i % w, i // w), 100)
            comp = work.point(lambda v: 255 if v == 100 else 0)
            comps.append((comp.histogram()[255], comp))
            work.paste(0, mask=comp)
        comps.sort(key=lambda t: -t[0])
        for area, comp in comps[1:]:
            if area > 1500:
                bg = ImageChops.lighter(bg, comp)
    # fringe: pixels within 3px of bg
    near = bg.filter(ImageFilter.MaxFilter(7))
    lum = im.convert('L')
    # soft alpha in fringe from darkness
    soft = lum.point(lambda v: max(0, min(255, int((238 - v) * 255 / 130))))
    alpha = Image.new('L', (w, h), 255)
    # outside fringe region keep 255; inside bg -> 0; in fringe use soft
    alpha = Image.composite(soft, alpha, near)
    alpha = Image.composite(Image.new('L', (w, h), 0), alpha, bg)
    # decontaminate fringe colour toward ink where pixel is dark-ish gray
    rgb = im.copy()
    ink = Image.new('RGB', (w, h), INK)
    fring = ImageChops.subtract(near, bg)
    # only for greyish pixels (low saturation)
    mx = ImageChops.lighter(ImageChops.lighter(im.getchannel('R'), im.getchannel('G')), im.getchannel('B'))
    sat = ImageChops.subtract(mx, mn).point(lambda v: 255 if v < 40 else 0)
    gray_fringe = ImageChops.multiply(fring, sat)
    rgb = Image.composite(ink, rgb, gray_fringe)
    out = rgb.convert('RGBA')
    out.putalpha(alpha)
    return out


def recolor(im, target):
    w, h = im.size
    px = im.load()
    samples = []
    for y in range(0, h, 3):
        for x in range(0, w, 3):
            r, g, b, a = px[x, y]
            if a < 250:
                continue
            mx, mn = max(r, g, b), min(r, g, b)
            if mx > 60 and (mx - mn) / mx > 0.5:
                samples.append((r, g, b))
    med = tuple(sorted(c[i] for c in samples)[len(samples) // 2] for i in range(3))
    d = tuple(target[i] - med[i] for i in range(3))
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            mx, mn = max(r, g, b), min(r, g, b)
            if mx <= 40:
                continue
            sat = (mx - mn) / mx
            k = max(0.0, min(1.0, (sat - 0.30) / 0.25))
            if k <= 0:
                continue
            px[x, y] = (max(0, min(255, round(r + d[0] * k))), max(0, min(255, round(g + d[1] * k))), max(0, min(255, round(b + d[2] * k))), a)
    return med


TARGET = {'mom': (196, 30, 58), 'sister': (240, 85, 154), 'little': (194, 24, 91)}


def bbox(im, thr=40):
    return im.getchannel('A').point(lambda v: 255 if v > thr else 0).getbbox()


def fit(src, canvas, target_h=None, target_w=None, bottom=None, cx=None, max_w=None, max_h=None):
    b = bbox(src)
    c = src.crop(b)
    cw, ch = c.size
    if target_h is not None:
        s = target_h / ch
    else:
        s = target_w / cw
    if max_w and cw * s > max_w:
        s = max_w / cw
    if max_h and ch * s > max_h:
        s = max_h / ch
    nw, nh = round(cw * s), round(ch * s)
    c = c.resize((nw, nh), Image.LANCZOS)
    out = Image.new('RGBA', canvas, (0, 0, 0, 0))
    x = round((cx if cx is not None else canvas[0] / 2) - nw / 2)
    x = max(0, min(canvas[0] - nw, x))
    y = (bottom if bottom is not None else canvas[1]) - nh
    y = max(0, y)
    out.alpha_composite(c, (x, y))
    return out, s


SPEC = {
    # name: (generated file, canvas, kwargs)
}

def run():
    P = {
      'mom-player':  ('mom-player-v2', (1254,1254), dict(target_h=1237, bottom=1239, cx=618, max_w=1200)),
      'mom-attack':  ('mom-attack-v1', (1254,1254), dict(target_h=1245, bottom=1247, cx=660, max_w=1240)),
      'sister-player': ('sister-player-v1', (1254,1254), dict(target_h=1225, bottom=1241, cx=638, max_w=1200)),
      'sister-attack': ('sister-attack-v2', (1254,1254), dict(target_h=1232, bottom=1243, cx=627, max_w=1240)),
      'little-player': ('little-player-v5', (1254,1254), dict(target_h=1190, bottom=1236, cx=619, max_w=1200)),
      'little-attack': ('little-attack-v1', (1254,1254), dict(target_h=1190, bottom=1236, cx=627, max_w=1240)),
      'mom-climb': ('mom-climb-v1', (267,387), dict(target_h=383, bottom=385, cx=133, max_w=263)),
      'sister-climb': ('sister-climb-v2', (221,400), dict(target_h=398, bottom=400, cx=110, max_w=217)),
      'little-climb': ('little-climb-v1', (199,400), dict(target_h=380, bottom=398, cx=99, max_w=195)),
      'mom-crawl': ('mom-crawl-v1', (252,400), dict(target_w=248, bottom=397, cx=126, max_h=396)),
      'sister-crawl': ('sister-crawl-v1', (253,400), dict(target_w=247, bottom=397, cx=126, max_h=396)),
      'little-crawl': ('little-crawl-v1', (229,400), dict(target_w=209, bottom=397, cx=114, max_h=396)),
      'family': ('family-v3', (1536,1024), dict(target_h=996, bottom=1011, cx=768, max_w=1500)),
    }
    only = sys.argv[1:]
    for name,(g,canvas,kw) in P.items():
        if only and name not in only: continue
        src = cutout(f'{GEN}/{g}.jpg', drop_islands=(name!='family'))
        if name != 'family':
            med = recolor(src, TARGET[name.split('-')[0]])
            print(name, 'median before', med)
        out, s = fit(src, canvas, **kw)
        out.save(f'{STG}/{name}.png', optimize=True)
        print(name, canvas, 'scale', round(s,3), 'bbox', bbox(out))

run()
