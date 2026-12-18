#!/usr/bin/env python3
"""把六张跳台地图的 72 张场景从 826×460 超分成 2478×1380。

只读原图目录，只写 public/assets 里这 72 个同名 webp。
源图必须正好是 826×460 RGB。已经是 2478×1380 的高清图会直接拒绝，
避免把做好的高清版再拿去放大。源目录和目标目录也不能是同一个。

权重：realesr-animevideov3-x3
官方包：
  https://github.com/xinntao/Real-ESRGAN/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-macos.zip
包内文件：models/realesr-animevideov3-x3.param
          models/realesr-animevideov3-x3.bin
许可证：BSD 3-Clause，Copyright (c) 2021, Xintao Wang
  https://github.com/xinntao/Real-ESRGAN/blob/master/LICENSE
x2/x3/x4 的 .bin 字节相同。x3 的 param 先走 4 倍重建，再在图内按 0.75 双三次收到正好 3 倍。

依赖只放临时目录，不装进项目。验收样本用的版本是
ncnn==1.0.20261020、pillow==13.0.0、numpy==2.5.5，Python 3.12。

  uv venv /tmp/jump-sr/venv --python 3.12
  uv pip install --python /tmp/jump-sr/venv/bin/python "ncnn==1.0.20261020" "pillow==13.0.0" "numpy==2.5.5"
  mkdir -p /tmp/jump-sr/ncnn-pkg
  unzip -qo realesrgan-ncnn-vulkan-20220424-macos.zip "models/realesr-animevideov3-x3.*" -d /tmp/jump-sr/ncnn-pkg
  /tmp/jump-sr/venv/bin/python scripts/build-scene-textures.py \\
    --source /path/to/826x460-originals \\
    --dest public/assets \\
    --model-dir /tmp/jump-sr/ncnn-pkg/models

参数与已验收的 hd-cave.webp 相同：CPU、fp32、8 线程、四周复制填充 10 像素、
WebP quality 91、method 6。
"""

import argparse
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image

WORLDS = ("forest", "cave", "mushroom", "snow", "sky", "castle")
SCENE_NAMES = tuple(f"{world}scene{index}.webp" for world in WORLDS for index in range(1, 13))
SOURCE_SIZE = (826, 460)
OUTPUT_SIZE = (2478, 1380)
PREPAD = 10
SCALE = 3
WEBP_QUALITY = 91
WEBP_METHOD = 6
THREAD_COUNT = 8


def parse_args():
    parser = argparse.ArgumentParser(description="用 realesr-animevideov3-x3 生成 72 张跳台场景")
    parser.add_argument("--source", required=True, type=Path, help="826×460 原图目录")
    parser.add_argument("--dest", required=True, type=Path, help="写入同名 webp 的目录，通常是 public/assets")
    parser.add_argument("--model-dir", required=True, type=Path, help="含 realesr-animevideov3-x3.param 和 .bin 的目录")
    parser.add_argument("--only", action="append", default=[], help="只处理列出的文件名，可重复。默认 72 张全做")
    return parser.parse_args()


def selected_names(only):
    if not only:
        return SCENE_NAMES
    unknown = [name for name in only if name not in SCENE_NAMES]
    if unknown:
        raise SystemExit("只处理 72 张场景，不能写这些文件：" + " ".join(unknown))
    return tuple(only)


def load_source(path):
    image = Image.open(path)
    if image.size == OUTPUT_SIZE:
        raise SystemExit(f"{path.name} 已是 {OUTPUT_SIZE[0]}×{OUTPUT_SIZE[1]} 高清图，拒绝再次放大")
    if image.size != SOURCE_SIZE or image.mode != "RGB":
        raise SystemExit(
            f"{path.name} 必须是 {SOURCE_SIZE[0]}×{SOURCE_SIZE[1]} RGB 原图，"
            f"实际是 {image.size[0]}×{image.size[1]} {image.mode}"
        )
    return image


def load_net(model_dir):
    import ncnn

    param = model_dir / "realesr-animevideov3-x3.param"
    weights = model_dir / "realesr-animevideov3-x3.bin"
    if not param.is_file() or not weights.is_file():
        raise SystemExit(f"缺少权重：{param} 和 {weights}")
    net = ncnn.Net()
    net.opt.use_vulkan_compute = False
    net.opt.use_fp16_packed = False
    net.opt.use_fp16_storage = False
    net.opt.use_fp16_arithmetic = False
    net.opt.num_threads = THREAD_COUNT
    if net.load_param(str(param)) != 0 or net.load_model(str(weights)) != 0:
        raise SystemExit(f"加载失败：{param}")
    return ncnn, net


def upscale(ncnn, net, image):
    pixels = np.asarray(image)
    height, width = pixels.shape[:2]
    padded = np.pad(pixels, ((PREPAD, PREPAD), (PREPAD, PREPAD), (0, 0)), mode="edge")
    padded_height, padded_width = padded.shape[:2]
    mat = ncnn.Mat.from_pixels(
        np.ascontiguousarray(padded).tobytes(),
        ncnn.Mat.PixelType.PIXEL_RGB,
        padded_width,
        padded_height,
    )
    mat.substract_mean_normalize([], [1 / 255.0, 1 / 255.0, 1 / 255.0])
    extractor = net.create_extractor()
    if extractor.input("data", mat) != 0:
        raise SystemExit("ncnn 输入失败")
    code, output = extractor.extract("output")
    if code != 0:
        raise SystemExit("ncnn 推理失败")
    feature = np.clip(output.numpy("f"), 0, 1)
    crop = PREPAD * SCALE
    feature = feature[:, crop:feature.shape[1] - crop, crop:feature.shape[2] - crop]
    if feature.shape != (3, height * SCALE, width * SCALE):
        raise SystemExit(f"输出尺寸不对：{feature.shape}")
    rgb = np.rint(feature.transpose(1, 2, 0) * 255).astype(np.uint8)
    return Image.fromarray(rgb, "RGB")


def main():
    args = parse_args()
    source = args.source.resolve()
    dest = args.dest.resolve()
    if source == dest:
        raise SystemExit("源目录和目标目录是同一个，高清图会被再次放大")
    names = selected_names(args.only)
    missing = [name for name in names if not (source / name).is_file()]
    if missing:
        raise SystemExit("原图目录缺少：" + " ".join(missing))
    # 先把尺寸全部看一遍，避免写到一半才发现混进高清图。
    for name in names:
        load_source(source / name).close()
    ncnn, net = load_net(args.model_dir.resolve())
    started = time.perf_counter()
    for index, name in enumerate(names, start=1):
        image = load_source(source / name)
        tick = time.perf_counter()
        scaled = upscale(ncnn, net, image)
        image.close()
        if scaled.size != OUTPUT_SIZE:
            raise SystemExit(f"{name} 输出是 {scaled.size}，不是 {OUTPUT_SIZE}")
        scaled.save(dest / name, format="WEBP", quality=WEBP_QUALITY, method=WEBP_METHOD)
        elapsed = time.perf_counter() - tick
        print(f"{index}/{len(names)} {name} {OUTPUT_SIZE[0]}×{OUTPUT_SIZE[1]} {elapsed:.1f}s", flush=True)
    print(f"完成 {len(names)} 张，用时 {time.perf_counter() - started:.1f}s", flush=True)


if __name__ == "__main__":
    sys.exit(main())
