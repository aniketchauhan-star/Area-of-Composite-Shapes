"""Split the lesson background into layers so its clouds, trees and grass can move.

Reads background.png (the lossless artwork; assets/background.jpg if that is missing) and writes:
  assets/bg/plate.jpg     the artwork with the clouds, the tops of the two trees and the bright
                          grass tufts taken out, and what lay behind them filled in: the sky
                          gradient, the whole moon, the ground and gravestones
  assets/bg/scenery.png   one atlas holding the cut-outs: three clouds, two trees, the grass tufts,
                          each with soft edges (alpha unmixed against what lies behind it)
  js/bg_layout.js         where each cut-out sits in the artwork, its spot in the atlas, and the
                          point it bends from; js/bg_scenery.js reads it

At rest, the plate with the cut-outs drawn over it matches the artwork (the script prints the
difference). Run it again after replacing the artwork:
    python3 tools/make_bg_layers.py            (needs: pip install numpy pillow scipy opencv-contrib-python-headless;
                                                plain opencv-python-headless works too, with a softer fill behind the grass)
Add --debug DIR to write the masks and a re-composite for checking.
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'background.png'
SRC_FALLBACK = ROOT / 'assets' / 'background.jpg'
OUT_PLATE = ROOT / 'assets' / 'bg' / 'plate.jpg'
OUT_ATLAS = ROOT / 'assets' / 'bg' / 'scenery.png'
OUT_LAYOUT = ROOT / 'js' / 'bg_layout.js'

SKY_COLS = (760, 880)   # columns of clear sky, top to bottom: the sky colour of each row comes from here
SKY_Y = 520             # nothing above this row is ground
CLOUD_Y = 300           # clouds are all above this row
TREE_CUT = 500          # the trees are lifted out above this row...
TREE_KEEP = 470         # ...but the plate keeps them from this row down, and they don't bend below it
GRASS_Y = 745           # bright grass tufts are below this row (under the hedge cut-out, assets/bg/hedge.png)
EXTEND = 40             # clouds cut by the picture's edge are carried on this far past it, row by row
PAD = 3                 # spacing between sprites in the atlas


def comps(mask, min_area):
    """the parts of a mask made of connected pieces at least min_area pixels big"""
    lab, n = ndi.label(mask, structure=np.ones((3, 3)))
    if n == 0:
        return np.zeros_like(mask)
    areas = ndi.sum(np.ones_like(lab), lab, index=np.arange(1, n + 1))
    keep = np.zeros(n + 1, bool)
    keep[1:] = areas >= min_area
    return keep[lab]


def nearest_colour(img, core):
    """every pixel takes the colour of the nearest pixel inside `core`"""
    _, (iy, ix) = ndi.distance_transform_edt(~core, return_indices=True)
    return img[iy, ix]


def unmix(I, Bk, F):
    """alpha of colour F over background Bk that best explains pixel colour I"""
    d = F - Bk
    den = (d * d).sum(-1)
    a = ((I - Bk) * d).sum(-1) / np.maximum(den, 1e-3)
    a = np.where(den < 60, 0.0, a)       # too alike to tell apart: call it background
    return np.clip(a, 0, 1)


def fill_rows(rgb, alpha, hole):
    """Fill a cloud layer where branches hid it, row by row. The clouds in this art are horizontal
    strata, so each row is carried straight across the hidden stretch: colour blends from one side
    to the other, and a cloud edge hidden behind a branch comes out crisp halfway across. A stretch
    open at one end (the picture's edge) carries on the last colour it has."""
    out_rgb, out_a = rgb.copy(), alpha.copy()
    W = alpha.shape[1]
    for y in np.nonzero(hole.any(1))[0]:
        h = hole[y]
        known = np.nonzero(~h)[0]
        xs = np.nonzero(h)[0]
        if not len(known):
            out_a[y, xs] = 0
            continue
        i = np.searchsorted(known, xs)
        L = known[np.maximum(i - 1, 0)]
        Rr = known[np.minimum(i, len(known) - 1)]
        has_l, has_r = i > 0, i < len(known)
        L = np.where(has_l, L, Rr)
        Rr = np.where(has_r, Rr, L)
        span = np.maximum(Rr - L, 1)
        s = np.where(has_l & has_r, (xs - L) / span, 0.0)
        aL, aR = alpha[y, L], alpha[y, Rr]
        a = aL + (aR - aL) * s
        # a hidden edge: crisp, about a pixel wide, where the blend crosses one half
        width = np.maximum(span, 2)
        a_edge = np.clip((a - 0.5) * width * 0.6 + 0.5, 0, 1)
        a = np.where(np.abs(aL - aR) > 0.5, a_edge, a)
        cL, cR = rgb[y, L], rgb[y, Rr]
        # colour comes from whichever side has cloud (a side with no cloud has no colour to give)
        wR = np.where(aL < 0.05, 1.0, np.where(aR < 0.05, 0.0, s))
        out_rgb[y, xs] = cL + (cR - cL) * wR[:, None]
        out_a[y, xs] = a
    return out_rgb, out_a


def fill_ground(im, hole, top):
    """what lies behind the grass tufts: ground, gravestones and rocks, continued into the hole.
    Frequency-selective reconstruction (opencv-contrib) keeps the stones' straight edges; plain
    OpenCV inpainting is the fallback."""
    out = im.copy()
    src = np.clip(im[top:], 0, 255).astype(np.uint8)
    h = hole[top:]
    try:
        dst = np.zeros_like(src)
        cv2.xphoto.inpaint(src, (~h).astype(np.uint8) * 255, dst, cv2.xphoto.INPAINT_FSR_FAST)
    except AttributeError:
        dst = cv2.inpaint(src, h.astype(np.uint8), 7, cv2.INPAINT_TELEA)
    out[top:] = np.where(h[..., None], dst.astype(np.float32), im[top:])
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--debug', type=Path, help='write masks and a re-composite here')
    args = ap.parse_args()
    src = SRC if SRC.exists() else SRC_FALLBACK
    im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
    H, W, _ = im.shape
    R, Gc, B = im[..., 0], im[..., 1], im[..., 2]
    yy, xx = np.mgrid[0:H, 0:W]
    dbg = args.debug
    if dbg:
        dbg.mkdir(parents=True, exist_ok=True)

    def dsave(name, a):
        if not dbg:
            return
        a = np.asarray(a)
        if a.dtype == bool:
            a = a.astype(np.uint8) * 255
        Image.fromarray(np.clip(np.round(a), 0, 255).astype(np.uint8)).save(dbg / name)

    # ---------- the sky: one colour per row ----------
    S_row = ndi.gaussian_filter1d(np.median(im[:, SKY_COLS[0]:SKY_COLS[1]], axis=1), 1.5, axis=0)
    S = np.broadcast_to(S_row[:, None, :], im.shape).astype(np.float32).copy()
    sky = yy < SKY_Y
    diff = np.abs(im - S).max(-1)
    diff_s = ndi.median_filter(diff, size=5)

    # ---------- the moon: fit its circle so the plate can show all of it ----------
    moonish = (R > 200) & (Gc > 150) & sky
    moon = comps(moonish, 300)
    edge = moon & ~ndi.binary_erosion(moon)
    skyclose = ndi.binary_dilation((diff < 6) & sky, iterations=2)
    ey, ex = np.nonzero(edge & skyclose)
    A = np.c_[2 * ex, 2 * ey, np.ones_like(ex)].astype(np.float64)
    (mcx, mcy, c0), *_ = np.linalg.lstsq(A, (ex ** 2 + ey ** 2).astype(np.float64), rcond=None)
    mr = np.sqrt(c0 + mcx * mcx + mcy * mcy) + 0.5
    mcx += 0.5
    mcy += 0.5
    box = (slice(max(0, int(mcy - mr - 6)), int(mcy + mr + 7)), slice(int(mcx - mr - 6), min(W, int(mcx + mr + 7))))
    by, bx = np.mgrid[box]

    def coverage(cx, cy, r, ss=4):
        c = np.zeros(by.shape, np.float32)
        for i in range(ss):
            for j in range(ss):
                c += (((bx + (j + 0.5) / ss - cx) ** 2 + (by + (i + 0.5) / ss - cy) ** 2) <= r * r) / (ss * ss)
        return c
    moon_in = ndi.binary_erosion(moon, iterations=2)
    mbase = np.median(im[(yy > mcy + mr - 22) & moon_in], axis=0)
    # refine the circle to the drawn edge, to a tenth of a pixel, where it meets open sky
    ring = (edge & skyclose)[box]
    ring = ndi.binary_dilation(ring, iterations=2)
    sb, ib = S[box], im[box]
    best = None
    for dr in np.arange(-1.0, 1.01, 0.1):
        for dx in np.arange(-0.6, 0.61, 0.2):
            for dy in np.arange(-0.6, 0.61, 0.2):
                c = coverage(mcx + dx, mcy + dy, mr + dr, 2)[ring]
                e = np.abs(c[:, None] * mbase + (1 - c[:, None]) * sb[ring] - ib[ring]).mean()
                if best is None or e < best[0]:
                    best = (e, dx, dy, dr)
    mcx, mcy, mr = mcx + best[1], mcy + best[2], mr + best[3]
    cov = np.zeros((H, W), np.float32)
    cov[box] = coverage(mcx, mcy, mr)
    # the moon's own colours where they show; where clouds or branches hid it, its colours carried
    # on from around (so a crater runs on behind a twig), with its base colour round the outside
    mcol = np.where(moon_in[..., None], im, mbase[None, None, :])
    hid = (cov > 0) & ~moon_in
    mcol = cv2.inpaint(np.clip(mcol, 0, 255).astype(np.uint8), hid.astype(np.uint8), 5, cv2.INPAINT_TELEA).astype(np.float32)
    sky_plate = cov[..., None] * mcol + (1 - cov[..., None]) * S
    disc = cov > 0
    print(f'moon: centre ({mcx:.1f}, {mcy:.1f}), radius {mr:.1f}')

    # ---------- stars: small white dots away from the moon; they stay on the plate ----------
    bright = (R > 170) & (Gc > 170) & (B > 170) & sky & ~ndi.binary_dilation(disc, iterations=4)
    lab, n = ndi.label(bright)
    sizes = ndi.sum(np.ones_like(lab), lab, np.arange(1, n + 1)) if n else np.zeros(0)
    stars = np.isin(lab, np.arange(1, n + 1)[sizes <= 60])
    stars = ndi.binary_dilation(stars, iterations=3) & (diff > 6)
    sky_plate[stars] = im[stars]

    # ---------- the trees: navy wood plus the violet moonlight on their edges ----------
    navy = (B < S[..., 2] - 25) & (R < 70) & (yy < TREE_CUT) & ~moonish
    navy = comps(navy, 4000)                     # the two trees, not the fence spikes or pillar caps
    rim = (Gc >= 58) & (B > 170) & (R < 200) & (yy < TREE_CUT) & ndi.binary_dilation(navy, iterations=7)
    # On the moon, a twig's thin tips are blended with yellow and fail the navy test, and so does the
    # thin edge of a cloud. Tell them apart by which explains the pixel better over the moon: wood or cloud.
    on_moon = disc & ~moon_in & sky
    navy_c = np.median(im[navy & ndi.binary_dilation(disc, iterations=30)], axis=0)
    cloud_m = np.median(im[on_moon & (np.abs(im - np.array([117, 52, 204])).max(-1) < 25)], axis=0)

    def fit(F):
        a = unmix(im, sky_plate, np.broadcast_to(F, im.shape))
        return a, np.abs(a[..., None] * F + (1 - a[..., None]) * sky_plate - im).max(-1)
    a_wood, r_wood = fit(navy_c)
    a_mcl, r_mcl = fit(cloud_m)
    twig = on_moon & (r_wood < r_mcl) & (a_wood > 0.08) & ndi.binary_dilation(navy, iterations=12)
    moon_cloud = on_moon & ~twig & (a_mcl > 0.2) & (r_mcl < 40)
    # Over a cloud, a twig's thin tips are blended with violet and fail the navy test too: find them
    # as pixels clearly darker than the brightest of their neighbours, close to the wood.
    lmax = ndi.maximum_filter(im, size=(7, 7, 1))
    twig_c = ((lmax[..., 2] - B > 35) & (lmax[..., 0] - R > 25) & (lmax[..., 1] - Gc >= 5)
              & ndi.binary_dilation(navy, iterations=16) & (yy < TREE_CUT) & ~disc)
    tree_core = navy | rim | twig | twig_c
    tree_zone = ndi.binary_dilation(tree_core, iterations=3)

    # ---------- the clouds ----------
    lighter = (B - S[..., 2] > 4) & (R - S[..., 0] > 2)
    cloudish = (diff_s > 6) & (diff > 4) & lighter & (yy < CLOUD_Y) & ~tree_zone & ~ndi.binary_dilation(moon, iterations=2) & ~stars
    cloud_core = comps(cloudish | (moon_cloud & (a_mcl > 0.9)), 200)
    strict_c = ndi.binary_erosion(cloud_core, iterations=1)
    Fc = nearest_colour(im, strict_c)
    a_c = unmix(im, sky_plate, Fc)
    a_c[strict_c] = 1
    a_c[~ndi.binary_dilation(cloud_core, iterations=3)] = 0
    cloud_rgb = np.where(strict_c[..., None], im, Fc)
    # over the moon, thin cloud edges and the streak across it come from the cloud-over-moon fit
    mc = moon_cloud & ~strict_c & ~tree_zone
    a_c[mc] = a_mcl[mc]
    cloud_rgb[mc] = np.where((a_mcl[mc] > 0.97)[..., None], im[mc], Fc[mc])
    # behind the branches (and the trunks, out to the picture's edge) the clouds are hidden: carry
    # each row across. Rows of the moon's cloud bank run on behind the right-hand trunk like this.
    hole = ndi.binary_dilation(tree_core, iterations=2) & (yy < CLOUD_Y + 20)
    a_c[hole] = 0
    # hairline gaps inside a cloud (pixels nothing claimed) next to the branches are cloud too, or rows
    # would carry them on (only there: elsewhere, closing would square off a cloud's thin tip)
    solid = a_c > 0.5
    gaps = (ndi.binary_closing(solid, structure=np.ones((5, 5)), iterations=1) & ~solid & ~hole & (yy < CLOUD_Y)
            & ndi.binary_dilation(hole, iterations=3))
    a_c[gaps] = 1
    cloud_rgb[gaps] = nearest_colour(im, solid & ~hole)[gaps]
    cloud_rgb, a_c = fill_rows(cloud_rgb, a_c, hole)
    # rows are filled one at a time: even them out up and down, so no row stands out as a streak
    # (and round off the steps where neighbouring rows' hidden edges stop at different places)
    sm_a = ndi.median_filter(a_c, size=(5, 1))
    sm_a = np.clip((ndi.gaussian_filter(sm_a, 1.6) - 0.5) * 4 + 0.5, 0, 1)
    sm_c = np.stack([ndi.median_filter(cloud_rgb[..., i], size=(5, 1)) for i in range(3)], -1)
    a_c = np.where(hole, sm_a, a_c)
    cloud_rgb = np.where(hole[..., None], sm_c, cloud_rgb)
    # and a cloud is never darker than the sky behind it: anything that is came from a branch
    dull = (a_c > 0) & ((cloud_rgb[..., 2] < S[..., 2] + 2) | (cloud_rgb[..., 0] < S[..., 0])) & ~disc
    cloud_rgb[dull] = nearest_colour(im, strict_c & ~dull)[dull]
    a_c[yy >= CLOUD_Y + 20] = 0
    a_c[a_c < 0.01] = 0

    # what lies behind the trees: the clouds over the sky
    Bt = a_c[..., None] * cloud_rgb + (1 - a_c[..., None]) * sky_plate

    # The moon's outline stays on the plate. Where a cloud touched it, the cut took a sliver of it: the
    # dark rim (sky-coloured, opaque) or its anti-aliasing (read as thin cloud). Moving with the cloud,
    # that would be a dark crescent sliding off the moon. (A cloud's own edge, next to its core, goes.)
    dist = np.hypot(xx + 0.5 - mcx, yy + 0.5 - mcy)
    skyish = (cloud_rgb[..., 2] - S[..., 2] < 10) | (cloud_rgb[..., 0] - S[..., 0] < 8)
    moonlit = Gc - S[..., 1] > 35                # some moon in the pixel: a cloud's green is close to the sky's
    rim_bit = (np.abs(dist - mr) < 3.5) & ((a_c < 0.9) & ~ndi.binary_dilation(cloud_core, iterations=1) | moonlit)
    stay = (a_c > 0) & (((dist < mr + 12) & skyish) | rim_bit)
    own = stay & moonlit & ~tree_zone            # the moon's drawn edge itself: the plate takes it as drawn
    a_stay = np.where(stay & ~own, a_c, 0)
    a_c = np.where(stay, 0, a_c)
    print(f'moon outline kept on the plate: {int(stay.sum())} px')

    # ---------- tree alpha ----------
    strict_t = ndi.binary_erosion(tree_core, iterations=1)
    Ft = nearest_colour(im, strict_t)
    a_t = unmix(im, Bt, Ft)
    a_t[strict_t] = 1
    a_t[~(ndi.binary_dilation(tree_core, iterations=3) & (yy < TREE_CUT))] = 0
    tree_rgb = np.where(strict_t[..., None], im, Ft)

    # ---------- the grass: bright tufts in the foreground ----------
    gmask = (Gc > 100) & (Gc - R > 35) & (Gc - B > 45) & (yy >= GRASS_Y)
    gmask = comps(gmask, 40)
    ground_hole = ndi.binary_dilation(gmask, iterations=3)
    ground = fill_ground(im, ground_hole, GRASS_Y - 40)
    strict_g = ndi.binary_erosion(gmask, iterations=1)
    Fg = nearest_colour(im, strict_g)
    a_g = unmix(im, ground, Fg)
    a_g[strict_g] = 1
    a_g[~ndi.binary_dilation(gmask, iterations=2)] = 0
    grass_rgb = np.where(strict_g[..., None], im, Fg)

    # ---------- the plate ----------
    # Above TREE_KEEP the artwork holds only sky, moon, stars, clouds and trees, so the plate there is
    # the rebuilt sky, with a fine grain like the artwork's so the smooth gradient can't band.
    plate = im.copy()
    top = yy < TREE_KEEP
    grain = np.random.default_rng(7).normal(0, 1.0, (H, W, 1)).astype(np.float32) * (1 - cov[..., None])
    grain[stars] = 0
    plate[top] = (sky_plate + grain)[top]
    plate[ground_hole] = ground[ground_hole]
    plate = a_stay[..., None] * cloud_rgb + (1 - a_stay[..., None]) * plate
    plate[own] = im[own]

    # ---------- check: the plate with every cut-out over it, at rest ----------
    def over(base, rgb, a):
        return a[..., None] * rgb + (1 - a[..., None]) * base
    a_t_draw = a_t.copy()
    comp = over(over(over(plate, cloud_rgb, a_c), tree_rgb, a_t_draw), grass_rgb, a_g)
    err = np.abs(comp - im).max(-1)
    print(f'at rest vs the artwork: mean {err.mean():.2f}, 99.9% of pixels within {np.percentile(err, 99.9):.1f} (of 255)')
    dsave('err.png', np.clip(err * 6, 0, 255))
    dsave('comp.png', comp)
    dsave('plate.png', plate)
    dsave('classes.png', np.dstack([rim * 255 + cloud_core * 120, navy * 255 + gmask * 255, cloud_core * 220 + navy * 255]))

    # ---------- cut the sprites ----------
    sprites = []

    def add(kind, name, rgb, a, mask, extra=None):
        ys, xs = np.nonzero(mask)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        rgba = np.dstack([rgb[y0:y1, x0:x1], a[y0:y1, x0:x1] * 255])
        rgba[..., 3] *= mask[y0:y1, x0:x1]
        sp = {'kind': kind, 'name': name, 'x': int(x0), 'y': int(y0), 'w': int(x1 - x0), 'h': int(y1 - y0), 'rgba': rgba}
        sp.update(extra or {})
        sprites.append(sp)
        return sp

    # clouds: one sprite per separate cloud; those cut by the picture's edge carry on past it
    lab, n = ndi.label(a_c > 0, structure=np.ones((3, 3)))
    clouds = []
    for i in range(1, n + 1):
        m = lab == i
        if m.sum() < 3000:          # a scrap of cloud (mostly behind a trunk): it stays put, on the plate
            a = (a_c * m)[..., None]
            plate = a * cloud_rgb + (1 - a) * plate
            continue
        ys, xs = np.nonzero(m)
        clouds.append((xs.min(), m))
    clouds.sort(key=lambda c: c[0])
    names = set()
    for x0, m in clouds:
        ys, xs = np.nonzero(m)
        left_cut, right_cut = xs.min() == 0, xs.max() == W - 1
        name = base = 'cloud-left' if left_cut else ('cloud-moon' if right_cut else 'cloud')
        while name in names:
            name = f'{base}-{len(names) + 1}'
        names.add(name)
        sp = add('cloud', name, cloud_rgb, a_c, m)
        rgba = sp['rgba']
        if left_cut:     # repeat the first column outwards: the strata run on, row by row
            rgba = np.concatenate([np.repeat(rgba[:, :1], EXTEND, axis=1), rgba], axis=1)
            sp['x'] -= EXTEND
        if right_cut:
            rgba = np.concatenate([rgba, np.repeat(rgba[:, -1:], EXTEND, axis=1)], axis=1)
        sp['rgba'], sp['w'] = rgba, rgba.shape[1]
        sp['edge'] = 'left' if left_cut else ('right' if right_cut else None)

    # trees: one sprite each, bending from the foot of the trunk
    lab, n = ndi.label(a_t > 0, structure=np.ones((3, 3)))
    for i in range(1, n + 1):
        m = lab == i
        if m.sum() < 3000:
            continue
        ys, xs = np.nonzero(m)
        left = xs.mean() < W / 2
        foot = m[TREE_KEEP - 1]
        fx = np.nonzero(foot)[0]
        ax = float(fx.mean()) if len(fx) else float(xs.min() if left else xs.max())
        reach = float((xs.max() - ax) if left else (ax - xs.min()))
        add('tree', 'tree-left' if left else 'tree-right', tree_rgb, a_t, m,
            {'ax': round(ax, 1), 'ay': TREE_KEEP, 'reach': round(reach, 1), 'tall': float(TREE_KEEP - ys.min())})

    # grass: tufts (blades close together belong to one tuft), each bending from its foot
    lab, n = ndi.label(ndi.binary_dilation(a_g > 0, iterations=6), structure=np.ones((3, 3)))
    for i in range(1, n + 1):
        m = (lab == i) & (a_g > 0)
        if m.sum() < 120:
            continue
        ys, xs = np.nonzero(m)
        add('grass', f'grass-{len([s for s in sprites if s["kind"] == "grass"]) + 1}', grass_rgb, a_g, m,
            {'ax': round(float(xs.mean()), 1), 'ay': int(ys.max() + 1), 'tall': int(ys.max() + 1 - ys.min())})

    # ---------- pack the atlas (shelves, tallest first) ----------
    AT_W = 1024
    order = sorted(sprites, key=lambda s: -s['h'])
    x = y = shelf = 0
    for s in order:
        if s['w'] + 2 * PAD > AT_W:
            raise SystemExit(f'{s["name"]} is wider than the atlas')
        if x + s['w'] + 2 * PAD > AT_W:
            x, y, shelf = 0, y + shelf, 0
        s['u'], s['v'] = x + PAD, y + PAD
        x += s['w'] + 2 * PAD
        shelf = max(shelf, s['h'] + 2 * PAD)
    AT_H = int(np.ceil((y + shelf) / 4) * 4)     # WebGL is fine with any size here (no mipmaps, clamped edges)
    atlas = np.zeros((AT_H, AT_W, 4), np.float32)
    for s in sprites:
        atlas[s['v']:s['v'] + s['h'], s['u']:s['u'] + s['w']] = s['rgba']
    atlas = np.clip(np.round(atlas), 0, 255).astype(np.uint8)
    atlas[atlas[..., 3] == 0, :3] = 0           # blank colour where nothing shows: smaller file
    OUT_ATLAS.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(atlas).save(OUT_ATLAS, optimize=True)
    Image.fromarray(np.clip(np.round(plate), 0, 255).astype(np.uint8)).save(OUT_PLATE, quality=90, optimize=True, progressive=True)

    # ---------- the layout for js/bg_scenery.js ----------
    keys = ('kind', 'name', 'x', 'y', 'w', 'h', 'u', 'v', 'ax', 'ay', 'reach', 'tall', 'edge')
    lay = {
        'art': [W, H], 'atlas': [AT_W, AT_H],
        'moon': [round(float(mcx), 1), round(float(mcy), 1), round(float(mr), 1)],
        'sprites': [{k: s[k] for k in keys if k in s and s[k] is not None} for s in sprites],
    }
    OUT_LAYOUT.write_text(
        '/* Generated by tools/make_bg_layers.py: the moving parts of the lesson background.\n'
        '   x, y, w, h: where each cut-out sits in the artwork (px); u, v: its spot in assets/bg/scenery.png;\n'
        '   ax, ay: the point a tree or tuft bends from; reach, tall: how far it spreads from there. */\n'
        'window.BG_LAYOUT = ' + json.dumps(lay, indent=1).replace('\n  ', ' ').replace('\n ', '\n  ') + ';\n')
    for s in sprites:
        print(f'{s["name"]:12s} {s["w"]:4d} x {s["h"]:3d} at ({s["x"]}, {s["y"]})' + (f'  foot ({s["ax"]}, {s["ay"]})' if 'ax' in s else ''))
    print(f'{OUT_PLATE.relative_to(ROOT)}: {OUT_PLATE.stat().st_size // 1024} KB, '
          f'{OUT_ATLAS.relative_to(ROOT)}: {AT_W} x {AT_H}, {OUT_ATLAS.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
