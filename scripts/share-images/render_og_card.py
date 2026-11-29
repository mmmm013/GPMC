#!/usr/bin/env python3
"""
gputnammusic.com share card (og:image), 1200x630.

Shared links showed a bare link because the site had no og:image. The card is in
the site's own look: deep brown to saddle brown, tan, light amber.
Writes public/share/og.png.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
ROOT = Path(__file__).resolve().parents[2]
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

TOP, FLOOR = (42, 21, 6), (98, 52, 22)          # #2A1506 deep brown -> warm saddle brown
AMBER, LIGHT_AMBER = (212, 160, 23), (255, 224, 130)  # #D4A017, #FFE082
TAN, CREAM = (210, 180, 140), (245, 230, 211)   # #D2B48C, #F5E6D3

img = Image.new("RGB", (W, H), TOP)
d = ImageDraw.Draw(img)
for y in range(H):
    k = (y / H) ** 1.4
    d.line([(0, y), (W, y)], fill=tuple(int(TOP[i] + (FLOOR[i] - TOP[i]) * k) for i in range(3)))
d.rectangle([0, 0, W, 10], fill=AMBER)

d.text((72, 92), "G PUTNAM MUSIC", font=ImageFont.truetype(BOLD, 34), fill=LIGHT_AMBER)
hf = ImageFont.truetype(BOLD, 80)
d.text((72, 200), "Songs to hear,", font=hf, fill=CREAM)
d.text((72, 296), "and HUGs to send.", font=hf, fill=CREAM)
d.text((72, 434), "All tracks are written and sung by people.", font=ImageFont.truetype(REG, 34), fill=TAN)
d.line([(72, H - 104), (W - 72, H - 104)], fill=(150, 104, 60), width=2)
d.text((72, H - 82), "gputnammusic.com", font=ImageFont.truetype(BOLD, 28), fill=LIGHT_AMBER)

out = ROOT / "public" / "share" / "og.png"
out.parent.mkdir(parents=True, exist_ok=True)
img.save(out, "PNG", optimize=True)
print(out, out.stat().st_size // 1024, "KB")
