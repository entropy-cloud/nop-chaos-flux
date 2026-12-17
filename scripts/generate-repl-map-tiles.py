#!/usr/bin/env python3
"""Generate the deterministic offline basemap tile pyramid for replication pages.

Serves `public/repl-assets/tiles/{z}/{x}/{y}.png` consumed by map `basemap.url`
templates (OL XYZ). Tiles are procedurally drawn (land/water/park/road grid +
Chinese place labels), seeded by (z, x, y) so output is fully deterministic.

Usage: python3 scripts/generate-repl-map-tiles.py
"""
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "apps/playground/public/repl-assets/tiles"
TILE = 256
# Centered on the geofence videowall page viewport (121.76, 31.13), zooms 9-10.
# y uses the correct mercator formula y_norm=(1-asinh(tan(lat))/pi)/2 (429,209@z9 / 858,418@z10).
RANGES = {9: (429, 209, 3), 10: (858, 418, 6)}

LAND = (233, 236, 231)
WATER = (170, 200, 224)
PARK = (200, 224, 190)
ROAD_MINOR = (255, 255, 255)
ROAD_MAJOR = (252, 224, 152)
TEXT = (110, 110, 110)

LABELS = ["临港大道", "申港公路", "海港大道", "环湖环路", "滴水湖", "南汇嘴路", "橄榄路", "水芸路"]


def font(size):
    for name in ("/System/Library/Fonts/PingFang.ttc", "/System/Library/Fonts/STHeiti Light.ttc", "/System/Library/Fonts/Hiragino Sans GB.ttc"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def draw_tile(z, x, y):
    rng = random.Random(f"{z}/{x}/{y}")
    img = Image.new("RGB", (TILE, TILE), LAND)
    d = ImageDraw.Draw(img)

    # water blob(s)
    for _ in range(rng.randint(0, 2)):
        cx, cy = rng.randint(0, TILE), rng.randint(0, TILE)
        r = rng.randint(40, 90)
        d.ellipse([cx - r, cy - r // 2, cx + r, cy + r // 2], fill=WATER)

    # park patches
    for _ in range(rng.randint(1, 3)):
        cx, cy = rng.randint(0, TILE), rng.randint(0, TILE)
        r = rng.randint(20, 45)
        d.rounded_rectangle([cx - r, cy - r // 2, cx + r, cy + r // 2], 10, fill=PARK)

    # road grid: minor lines every 64px, one major axis
    for px in range(0, TILE, 64):
        d.line([(px, 0), (px, TILE)], fill=ROAD_MINOR, width=2)
        d.line([(0, px), (TILE, px)], fill=ROAD_MINOR, width=2)
    if rng.random() < 0.7:
        d.line([(0, rng.randint(32, TILE - 32)), (TILE, rng.randint(32, TILE - 32))], fill=ROAD_MAJOR, width=5)

    # labels
    f = font(11)
    for _ in range(rng.randint(1, 2)):
        tx, ty = rng.randint(20, TILE - 60), rng.randint(20, TILE - 30)
        d.text((tx, ty), rng.choice(LABELS), font=f, fill=TEXT)

    # tile grid hairline so zoom level is readable
    d.rectangle([0, 0, TILE - 1, TILE - 1], outline=(220, 220, 216))
    return img


def main():
    total = 0
    for z, (cx, cy, margin) in RANGES.items():
        n = 2**z
        for x in range(max(0, cx - margin), min(n, cx + margin + 1)):
            out_x = OUT / str(z) / str(x)
            out_x.mkdir(parents=True, exist_ok=True)
            for y in range(max(0, cy - margin), min(n, cy + margin + 1)):
                draw_tile(z, x, y).save(out_x / f"{y}.png")
                total += 1
    print(f"generated {total} tiles under {OUT}")


if __name__ == "__main__":
    main()
