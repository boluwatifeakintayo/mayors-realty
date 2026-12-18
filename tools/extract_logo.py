"""Extract the house+globe emblem from the top of the Mayor's Realty flyer.
Produces assets/logo-mark.png (black bg) and assets/logo-mark-t.png (transparent bg)."""
from PIL import Image
import sys

SRC = sys.argv[1]
OUT_DARK = sys.argv[2]
OUT_ALPHA = sys.argv[3]

img = Image.open(SRC).convert("RGB")
w, h = img.size
print("source size:", w, h)

# The emblem occupies the top portion of the flyer; "MAYOR'S" text begins lower.
# Cut generously at 45% of height, then auto-trim to the bright content.
top = int(h * 0.45)
region = img.crop((0, 0, w, top))

# Build a mask of "bright" pixels to find the emblem bounds
gray = region.convert("L")
bbox = gray.point(lambda p: 255 if p > 55 else 0).getbbox()
print("emblem bbox:", bbox)
pad = 12
if bbox:
    x0, y0, x1, y1 = bbox
    x0, y0 = max(0, x0 - pad), max(0, y0 - pad)
    x1, y1 = min(w, x1 + pad), min(top, y1 + pad)
    emblem = img.crop((x0, y0, x1, y1))
else:
    emblem = region

# square-ish canvas with small margin, black background version
emblem.save(OUT_DARK)
print("saved", OUT_DARK, emblem.size)

# transparent version: darken-threshold -> alpha (soft ramp to keep glow smooth)
alpha = emblem.convert("RGBA")
px = alpha.load()
for yy in range(alpha.height):
    for xx in range(alpha.width):
        r, g, b, _ = px[xx, yy]
        lum = max(r, g, b)  # gold and blue both strong in at least one channel
        if lum <= 40:
            px[xx, yy] = (r, g, b, 0)
        elif lum < 110:
            a = int((lum - 40) * 255 / 70)
            px[xx, yy] = (r, g, b, a)
alpha.save(OUT_ALPHA)
print("saved", OUT_ALPHA)