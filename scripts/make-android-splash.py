#!/usr/bin/env python3
"""Rebuild the Android splash screens from Starborn's existing app icon (public/icons/app-icon-512.png).

The icon art sits on its own near-black square, so pasting it straight onto the app's #150c1f background left a hard
box around it. This fades the art's edges into #150c1f with a soft round mask, adds a faint violet glow and a few
fixed stars, and writes every density Capacitor ships (drawable, drawable-port-*, drawable-land-*) as a 256-colour
dithered PNG to keep the APK small. The launcher icons already use the same art and are left as they are.

Run from the repository root:  python3 scripts/make-android-splash.py
Needs Pillow. Output is deterministic.
"""
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android/app/src/main/res"
ICON = ROOT / "public/icons/app-icon-512.png"
BG = (0x15, 0x0C, 0x1F)
GLOW = (0x6B, 0x3F, 0xA0)
STAR = (0xE9, 0xD8, 0xFF)


def splash(width: int, height: int) -> Image.Image:
    canvas = Image.new("RGB", (width, height), BG)
    short = min(width, height)

    glow = Image.new("L", (width, height), 0)
    radius = int(short * 0.42)
    ImageDraw.Draw(glow).ellipse((width // 2 - radius, height // 2 - radius, width // 2 + radius, height // 2 + radius), fill=90)
    glow = glow.filter(ImageFilter.GaussianBlur(short * 0.12))
    canvas.paste(Image.new("RGB", (width, height), GLOW), (0, 0), glow)

    rng = random.Random(f"starborn-{width}x{height}")
    stars = ImageDraw.Draw(canvas)
    for _ in range(int(width * height / 9000)):
        x, y = rng.uniform(0, width), rng.uniform(0, height)
        if math.hypot(x - width / 2, y - height / 2) < short * 0.34:
            continue
        r = rng.choice([0.6, 0.8, 1.0, 1.4]) * max(1.0, short / 640)
        shade = rng.uniform(0.25, 0.7)
        colour = tuple(int(BG[i] + (STAR[i] - BG[i]) * shade) for i in range(3))
        stars.ellipse((x - r, y - r, x + r, y + r), fill=colour)

    size = int(short * 0.56)
    art = Image.open(ICON).convert("RGB").resize((size, size), Image.LANCZOS)
    mask = Image.new("L", (size, size), 0)
    inset = int(size * 0.1)
    ImageDraw.Draw(mask).ellipse((inset, inset, size - inset, size - inset), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(size * 0.07))
    canvas.paste(art, ((width - size) // 2, (height - size) // 2), mask)
    return canvas


def main() -> None:
    targets = sorted(RES.glob("drawable*/splash.png"))
    if not targets:
        raise SystemExit("No splash.png files under android/app/src/main/res")
    for target in targets:
        with Image.open(target) as old:
            width, height = old.size
        image = splash(width, height).quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
        image.save(target, "PNG", optimize=True)
        print(f"{target.relative_to(ROOT)} {width}x{height}")


if __name__ == "__main__":
    main()
