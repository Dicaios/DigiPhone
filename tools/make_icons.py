#!/usr/bin/env python3
"""Draws DigiPhone's app icon (an original design: a spotted egg on a round
screen) at the sizes the PWA manifest and iOS need. Run: python3 tools/make_icons.py"""
import os
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'site', 'icons')


def draw(size):
    s = 4 * size  # draw large, downsample for smooth edges
    im = Image.new('RGB', (s, s), (11, 13, 18))
    d = ImageDraw.Draw(im)
    m = s * 0.12
    d.ellipse([m, m, s - m, s - m], fill=(27, 31, 41))
    m2 = s * 0.17
    d.ellipse([m2, m2, s - m2, s - m2], fill=(30, 60, 52))
    cx, w, top, bot = s / 2, s * 0.30, s * 0.27, s * 0.76
    d.ellipse([cx - w / 2, top, cx + w / 2, bot], fill=(255, 138, 61))
    for fx, fy, r in [(-0.05, 0.40, 0.035), (0.06, 0.52, 0.045), (-0.04, 0.63, 0.03)]:
        x, y, rr = cx + fx * s, fy * s, r * s
        d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=(255, 214, 170))
    return im.resize((size, size), Image.LANCZOS)


os.makedirs(OUT, exist_ok=True)
for n in (180, 192, 512):
    draw(n).save(os.path.join(OUT, f'icon-{n}.png'), optimize=True)
    print(f'icon-{n}.png')
