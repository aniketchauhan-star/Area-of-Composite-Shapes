"""Cut the hedge line out of the lesson background, so zombies can walk behind it.

Reads assets/background.jpg and writes assets/bg/hedge.png: the band of the artwork
from just above the bushes down to the grass, with the purple mountains and sky made
transparent. js/bg_life.js draws the zombies on a canvas between the artwork and this
cut-out, so the bushes, fence, gate pillars and grass hide their legs.

Run it again after replacing assets/background.jpg:
    python3 tools/make_hedge_mask.py        (needs: pip install numpy pillow)
If the new artwork has its horizon elsewhere, update BAND here and HORIZON in js/bg_life.js.
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets' / 'background.jpg'
OUT = ROOT / 'assets' / 'bg' / 'hedge.png'
BAND = (560, 745)      # artwork rows kept: from above the bushes to below the grass line
GRASS_TOP = 729        # from here down everything is grass, so fully opaque


def main():
    im = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float32)
    y0, y1 = BAND
    band = im[y0:y1]
    g, b = band[..., 1], band[..., 2]
    # The sky and mountains are strongly purple (blue far above green, about 120-155).
    # The bushes, fence, pillars and tree trunks are navy (about 45-75), the grass is green.
    purple = b - g
    alpha = np.clip((118.0 - purple) / 45.0, 0.0, 1.0)
    alpha[GRASS_TOP - y0:] = 1.0
    band = band * (alpha[..., None] > 0)          # blank colour where it can't show: smaller file
    rgba = np.dstack([band, alpha * 255.0]).round().clip(0, 255).astype(np.uint8)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(rgba).save(OUT, optimize=True)
    w = im.shape[1]
    print(f'{OUT.relative_to(ROOT)}: {w} x {y1 - y0}, rows {y0}-{y1} of the artwork, '
          f'{OUT.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
