#!/usr/bin/env python3
"""Regenerate the repl video-wall sample clips (sample-clip-{1..4}.mp4 + posters).

Replaces the original too-dark night-vision-style assets with bright,
recognizable surveillance-style scenes: distinct base scene per channel,
moving "targets" (deterministic functions of frame time), channel title /
blinking REC / ticking timecode / 1080P badges. Frames are drawn with PIL and
piped to ffmpeg as rawvideo (homebrew ffmpeg lacks drawtext).

Usage: python3 scripts/generate-repl-sample-clips.py
"""
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "apps/playground/public/repl-assets"
PINGFANG = "/System/Library/Fonts/HelveticaNeue.ttc"  # no PingFang here; CJK falls back per-glyph via STHeiti below
MENLO = "/System/Library/Fonts/Menlo.ttc"

CJK_CANDIDATES = [
    "/System/Library/Fonts/PingFang.ttc",
    "/System/Library/Fonts/STHeiti Light.ttc",
    "/System/Library/Fonts/Hiragino Sans GB.ttc",
    "/System/Library/Fonts/Supplemental/Songti.ttc",
]


def cjk_font(size):
    for p in CJK_CANDIDATES:
        try:
            return ImageFont.truetype(p, size)
        except OSError:
            continue
    raise RuntimeError("no CJK font found")
DUR = 8
FPS = 25
W, H = 640, 360

CHANNELS = [
    ("CH-01 张江园区北门", (143, 168, 188), [(232, 226, 208), (74, 106, 138)]),
    ("CH-02 外高桥仓装卸区", (184, 174, 156), [(232, 216, 176), (90, 70, 50)]),
    ("CH-03 临港 AGV 通道", (156, 176, 160), [(232, 232, 224), (58, 90, 68)]),
    ("CH-04 配电房", (168, 164, 180), [(216, 212, 224), (68, 58, 84)]),
]


def font(path, size):
    return ImageFont.truetype(path, size)


def badge(d, xy, text, fnt, fg=(26, 26, 26), bg=(255, 255, 255, 190)):
    x, y = xy
    box = d.textbbox((x, y), text, font=fnt)
    d.rounded_rectangle([box[0] - 6, box[1] - 4, box[2] + 6, box[3] + 4], 6, fill=bg)
    d.text((x, y), text, font=fnt, fill=fg)


def frame(t, idx, label, base, accents):
    c1, c2 = accents
    img = Image.new("RGB", (W, H), base)
    d = ImageDraw.Draw(img, "RGBA")
    # horizon band + floor grid
    d.rectangle([0, int(H * 0.62), W, H], fill=(0, 0, 0, 32))
    for gx in range(0, W, 64):
        d.line([(gx, 0), (gx, H)], fill=(0, 0, 0, 20), width=2)
    for gy in range(0, H, 48):
        d.line([(0, gy), (W, gy)], fill=(0, 0, 0, 20), width=2)
    # moving vehicle (crosses left->right, wraps)
    vx = int(((t - idx * 0.3) * (45 + idx * 6)) % (W + 80)) - 40
    d.rounded_rectangle([vx, int(H * 0.70), vx + 72, int(H * 0.70) + 36], 8, fill=c1 + (230,))
    # walking person (right->left)
    px = int(W - ((t - 1) * (30 + idx * 4)) % (W + 40))
    d.ellipse([px + 4, int(H * 0.53), px + 14, int(H * 0.53) + 10], fill=(40, 40, 44, 220))
    d.rounded_rectangle([px, int(H * 0.55), px + 18, int(H * 0.55) + 30], 5, fill=c2 + (230,))
    # blinking red beacon
    if t % 2 < 1:
        d.rectangle([W - 90, int(H * 0.40), W - 76, int(H * 0.40) + 14], fill=(208, 72, 60, 230))
    # badges
    badge(d, (16, 12), label, cjk_font(20))
    if t % 2 < 1.4:
        d.ellipse([W - 96, 18, W - 82, 32], fill=(192, 48, 40, 255))
        badge(d, (W - 76, 14), "REC", font(MENLO, 18), fg=(160, 40, 36))
    badge(d, (W - 70, H - 34), "1080P", font(MENLO, 15))
    badge(d, (16, H - 36), f"2026-12-16 08:32:{int(t) % 60:02d}", font(MENLO, 17))
    return img


def build(idx, label, base, accents):
    mp4 = OUT / f"sample-clip-{idx}.mp4"
    ff = subprocess.Popen(
        [
            "ffmpeg", "-y", "-v", "error",
            "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
            mp4.as_posix(),
        ],
        stdin=subprocess.PIPE,
    )
    for f in range(DUR * FPS):
        ff.stdin.write(frame(f / FPS, idx, label, base, accents).tobytes())
    ff.stdin.close()
    if ff.wait() != 0:
        raise RuntimeError(f"ffmpeg encode failed for clip {idx}")
    subprocess.run([
        "ffmpeg", "-y", "-v", "error", "-i", mp4.as_posix(), "-frames:v", "1",
        (OUT / f"sample-poster-{idx}.png").as_posix(),
    ], check=True)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for i, (label, base, accents) in enumerate(CHANNELS, start=1):
        build(i, label, base, accents)
        print(f"clip {i} done")


if __name__ == "__main__":
    main()
