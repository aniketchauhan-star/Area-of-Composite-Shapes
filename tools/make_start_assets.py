#!/usr/bin/env python3
"""Build the layered start screen from the approved artwork.

Inputs (project root):
  start screen.png               the approved start-screen composition (any size, 16:9)
  start screen ui elements .png  the UI elements sheet (transparent PNG)

Outputs:
  assets/start/plate.jpg         the artwork with the floating shapes and the Play button removed
  assets/start/<element>.png     each shape and the Play button, cut out with its own glow
  assets/start/play-pressed.png  the Play button's pressed state (lime ring, from the sheet)
  assets/start/fx-*.png          light rays, glow ring and ground glow, taken from the sheet
  assets/start/title-*.png       the title's shine mask and its underline glow
  js/start_layout.js             where every piece sits, in artwork pixels

Each element is cut out against the cleaned plate with the smallest alpha that rebuilds the
original pixel exactly, so at rest the layered screen matches the artwork, and the glow moves
with its shape when the shape floats.

Usage:  python3 tools/make_start_assets.py
Needs:  pip install numpy pillow scipy opencv-python-headless
"""
import json, os
import numpy as np
import cv2
from PIL import Image
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import cg

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "start screen.png")
SHEET = os.path.join(ROOT, "start screen ui elements .png")
OUT = os.path.join(ROOT, "assets", "start")
LAYOUT_JS = os.path.join(ROOT, "js", "start_layout.js")

# Geometry is measured on the 1672 x 941 artwork and scaled if the source differs.
REF_W, REF_H = 1672, 941

# Where each floating shape is, and how to find its pixels (colour test inside the box).
SHAPES = {
    "tri":    dict(box=(390, 370, 560, 500),   test="white",  halo=14, top=368),
    "para":   dict(box=(340, 545, 555, 655),   test="cyan",   halo=16),
    "comp":   dict(box=(635, 335, 1070, 657),  test="white",  halo=20, top=343, bottom=652),
    "semi":   dict(box=(1078, 388, 1275, 493), test="yellow", halo=16),
    "square": dict(box=(1152, 522, 1316, 678), test="cyan",   halo=16),
}
# The Play button rim is a slightly flattened circle.
PLAY = dict(cx=834.5, cy=787.5, rx=128.5, ry=126.5, halo=3)

# Pieces of the elements sheet (box in sheet pixels; labels are outside the boxes).
SHEET_FX = {
    "fx-rays":   (730, 553, 985, 672),
    "fx-ring":   (1016, 588, 1246, 644),
    "fx-ground": (1258, 568, 1524, 664),
}

# Title text (for the shine sweep) and the lime underline (for its glow pulse).
TITLE_TEXT_BOXES = [(505, 95, 1175, 178), (312, 182, 1372, 322)]
TITLE_LINE_BOX = (282, 286, 1404, 382)


def srgb01(a):
    return a.astype(np.float32) / 255.0


def to8(a):
    return np.clip(np.round(a * 255.0), 0, 255).astype(np.uint8)


def shape_mask(I8, box, test):
    x0, y0, x1, y1 = box
    sub = I8[y0:y1, x0:x1].astype(np.int32)
    R, G, B = sub[..., 0], sub[..., 1], sub[..., 2]
    if test == "white":
        m = sub.min(axis=2) > 190
    elif test == "cyan":
        m = (B > 170) & (G > 120)
    else:  # yellow
        m = (R > 200) & (G > 140)
    m = ndi.binary_fill_holes(m)
    lab, n = ndi.label(m)
    sizes = ndi.sum(m, lab, range(1, n + 1))
    m = lab == (int(np.argmax(sizes)) + 1)
    if test != "white":
        # these strokes are tinted, so the colour test can miss bits of the rim: use the hull
        ys, xs = np.where(m)
        hull = cv2.convexHull(np.stack([xs, ys], 1).astype(np.int32))
        m = np.zeros_like(m, np.uint8)
        cv2.fillConvexPoly(m, hull, 1)
        m = m.astype(bool)
    full = np.zeros(I8.shape[:2], bool)
    full[y0:y1, x0:x1] = m
    return full


def disk(r):
    y, x = np.ogrid[-r:r + 1, -r:r + 1]
    return (x * x + y * y) <= r * r


def harmonic_fill(img, hole):
    """Fill `hole` with the smooth (Laplace) interpolation of the pixels around it."""
    out = img.copy()
    init = cv2.inpaint(to8(img), hole.astype(np.uint8), 5, cv2.INPAINT_TELEA)
    init = srgb01(init)
    H, W = hole.shape
    idx = -np.ones((H, W), np.int64)
    ys, xs = np.where(hole)
    n = len(ys)
    idx[ys, xs] = np.arange(n)
    rows, cols, vals = [], [], []
    rhs = np.zeros((n, img.shape[2]), np.float64)
    diag = np.zeros(n)
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        ny, nx = ys + dy, xs + dx
        ok = (ny >= 0) & (ny < H) & (nx >= 0) & (nx < W)
        diag[ok] += 1
        nyk, nxk = ny[ok], nx[ok]
        inside = hole[nyk, nxk]
        src = np.arange(n)[ok]
        rows.append(src[inside]); cols.append(idx[nyk[inside], nxk[inside]]); vals.append(-np.ones(inside.sum()))
        rhs[src[~inside]] += img[nyk[~inside], nxk[~inside]]
    rows.append(np.arange(n)); cols.append(np.arange(n)); vals.append(diag)
    A = coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(n, n)).tocsr()
    for c in range(img.shape[2]):
        x0 = init[ys, xs, c].astype(np.float64)
        sol, _ = cg(A, rhs[:, c], x0=x0, rtol=1e-7, maxiter=6000)
        out[ys, xs, c] = np.clip(sol, 0, 1)
    return out


def rebuild_behind_button(P, hole):
    """Redraw the podium and floor behind the Play button.

    Columns are copied in from beside the hole (left half from the left, right half from the
    right), shifted down along the podium's curves so the glowing ring and the stone courses
    run on. The glow above the podium keeps the smooth fill. Near the hole's edge the
    surroundings are mirrored inward, which matches them exactly, then fade into the copy."""
    H, W = hole.shape
    yy, xx = np.mgrid[0:H, 0:W]
    yv = yy.astype(np.float32)
    d, (iy, ix) = ndi.distance_transform_edt(hole, return_indices=True)
    sy = np.clip(2 * iy - yy, 0, H - 1)
    sx = np.clip(2 * ix - xx, 0, W - 1)
    M = P[sy, sx]
    bad = hole[sy, sx]
    M[bad] = P[iy, ix][bad]

    cx = PLAY["cx"] + 3.5  # the podium's axis
    def curve(rx, ry):
        return lambda x: ry * np.sqrt(np.clip(1 - ((x - cx) / rx) ** 2, 0, 1))
    ring_f, wall_f = curve(292, 22), curve(370, 28)
    off = int(round(PLAY["rx"])) + 6
    xs_hole = np.where(hole.any(axis=0))[0]

    def copy(f):
        D = P.copy()
        for X in range(xs_hole.min(), xs_hole.max() + 1):
            xs = X - off if X < cx else X + off
            dy = int(round(f(X) - f(xs))) if f else 0
            D[:, X] = np.roll(P[:, xs], dy, axis=0)
        return D

    ramp = lambda a, b: np.clip((yv - a) / (b - a), 0, 1)[..., None]
    D = copy(ring_f) * (1 - ramp(744, 752)) + copy(wall_f) * ramp(744, 752)   # glowing ring -> stone wall
    D = D * (1 - ramp(812, 820)) + copy(None) * ramp(812, 820)               # stone wall -> paving
    D = P * (1 - ramp(700, 714)) + D * ramp(700, 714)                         # glow above stays smooth
    seam = np.clip(1 - np.abs(xx - cx) / 10.0, 0, 1)[..., None]               # where the halves meet
    D = D * (1 - seam) + cv2.GaussianBlur(D, (0, 0), 4) * seam
    w = np.clip((d - 3) / 16.0, 0, 1)[..., None]
    F = M * (1 - w) + D * w
    out = P.copy()
    out[hole] = F[hole]
    return out


def matte(I, B, region, core):
    """Smallest alpha whose colour, laid over B, gives back I. Alpha is 1 inside `core`."""
    eps = 1.0 / 255.0
    Bc = np.clip(B, eps, 1 - eps)
    up = ((I - Bc) / (1 - Bc)).max(axis=2)
    dn = ((Bc - I) / Bc).max(axis=2)
    a = np.clip(np.maximum(np.maximum(up, dn), 0), 0, 1)
    a[core] = 1.0
    # fade the outermost pixels of the region so its edge never shows as a seam
    d = ndi.distance_transform_edt(region)
    a *= np.clip(d / 3.0, 0, 1)
    a[~region] = 0
    a = np.where(a < 2.0 / 255.0, 0, a)
    safe = np.maximum(a, 1e-6)[..., None]
    C = np.clip((I - (1 - a[..., None]) * Bc) / safe, 0, 1)
    C[a == 0] = 0
    return C, a


def save_rgba(path, C, a, box):
    x0, y0, x1, y1 = box
    rgba = np.dstack([to8(C[y0:y1, x0:x1]), to8(a[y0:y1, x0:x1])])
    Image.fromarray(rgba).save(path, optimize=True)


def bbox_of(mask, pad=0):
    ys, xs = np.where(mask)
    H, W = mask.shape
    return (max(0, xs.min() - pad), max(0, ys.min() - pad), min(W, xs.max() + 1 + pad), min(H, ys.max() + 1 + pad))


def hsv_recolor_ring(C, a, ring, rho):
    """Pressed state: gold rim -> lime neon (the sheet's PRESSED button); orb a touch brighter."""
    rgb = to8(C)
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV_FULL).astype(np.float32)  # H in 0..255
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    lime = 96.0 / 360.0 * 255.0
    h = np.where(ring, lime, h)
    s = np.where(ring, np.clip(s * 0.88, 0, 255), s)
    v = np.where(ring, np.clip(v * 1.14 + 40, 0, 255), v)
    orb = (~ring) & (s > 90)  # the green orb, not the white play mark
    h = np.where(orb, np.clip(h - 8.0, 0, 255), h)
    v = np.where(orb, np.clip(v * 1.12 + 6, 0, 255), v)
    out = srgb01(cv2.cvtColor(np.dstack([h, s, v]).astype(np.uint8), cv2.COLOR_HSV2RGB_FULL))
    # neon tube: pale lime light along the ring's inner and outer edges
    w = 0.55 * np.exp(-((rho - 0.80) / 0.013) ** 2) + 0.45 * np.exp(-((rho - 0.975) / 0.012) ** 2)
    pale = np.array([0.88, 1.0, 0.72], np.float32)
    return out * (1 - w[..., None]) + pale * w[..., None]


def main():
    os.makedirs(OUT, exist_ok=True)
    src = Image.open(SRC).convert("RGB")
    if src.size != (REF_W, REF_H):
        src = src.resize((REF_W, REF_H), Image.LANCZOS)
    I8 = np.array(src)
    I = srgb01(I8)
    H, W = I.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W]

    # ---- masks -------------------------------------------------------------
    ell = (((xx - PLAY["cx"]) / (PLAY["rx"] + 0.8)) ** 2 + ((yy - PLAY["cy"]) / (PLAY["ry"] + 0.8)) ** 2) <= 1.0
    play_region = ndi.binary_dilation(ell, disk(PLAY["halo"]))
    cores, regions = {}, {}
    for k, s in SHAPES.items():
        core = shape_mask(I8, s["box"], s["test"])
        core = ndi.binary_dilation(core, disk(1))
        reg = ndi.binary_dilation(core, disk(s["halo"]))
        if "top" in s:  # keep the title sign out of the cut
            reg &= (yy >= s["top"]) | core
        if "bottom" in s:  # the platform glow under the composite stays in the plate
            reg &= (yy <= s["bottom"]) | core
        reg &= ~play_region
        cores[k], regions[k] = core, reg
    hole = play_region.copy()
    for k in SHAPES:
        hole |= regions[k]

    # ---- clean plate --------------------------------------------------------
    # The button's floor shadow goes too: the game shows the button smaller than the artwork
    # does, so the podium and floor behind it must read as real stone, not a smooth fill.
    btn_hole = ndi.binary_dilation(ell, disk(4))
    btn_hole |= (((xx - PLAY["cx"]) / 128.0) ** 2 + ((yy - 903.0) / 16.0) ** 2) <= 1.0
    hole |= btn_hole
    plate = harmonic_fill(I, hole)
    plate = rebuild_behind_button(plate, btn_hole)
    plate_path = os.path.join(OUT, "plate.jpg")
    Image.fromarray(to8(plate)).save(plate_path, quality=90, optimize=True, progressive=True, subsampling=0)
    B = srgb01(np.array(Image.open(plate_path).convert("RGB")))  # matte against what ships

    layout = {"size": [W, H], "shapes": {}, "play": {}, "fx": {}, "title": {}}

    # ---- shapes -------------------------------------------------------------
    for k in SHAPES:
        C, a = matte(I, B, regions[k], cores[k])
        bx = bbox_of(a > 0)
        save_rgba(os.path.join(OUT, f"shape-{k}.png"), C, a, bx)
        cy_, cx_ = ndi.center_of_mass(cores[k])
        layout["shapes"][k] = {"x": int(bx[0]), "y": int(bx[1]), "w": int(bx[2] - bx[0]), "h": int(bx[3] - bx[1]),
                               "cx": round(float(cx_), 1), "cy": round(float(cy_), 1)}

    # ---- play button (normal + pressed) ------------------------------------
    core = ndi.binary_erosion(ell, disk(1))
    C, a = matte(I, B, play_region, core)
    bx = bbox_of(a > 0)
    save_rgba(os.path.join(OUT, "play.png"), C, a, bx)
    rho = np.sqrt(((xx - PLAY["cx"]) / PLAY["rx"]) ** 2 + ((yy - PLAY["cy"]) / PLAY["ry"]) ** 2)
    ring = (rho >= 0.765) & play_region
    Cp = hsv_recolor_ring(C, a, ring, rho)
    save_rgba(os.path.join(OUT, "play-pressed.png"), Cp, a, bx)
    layout["play"] = {"x": int(bx[0]), "y": int(bx[1]), "w": int(bx[2] - bx[0]), "h": int(bx[3] - bx[1]),
                      "cx": PLAY["cx"], "cy": PLAY["cy"], "rx": PLAY["rx"], "ry": PLAY["ry"]}

    # ---- title shine mask + underline glow ----------------------------------
    R, G, Bc = I8[..., 0].astype(int), I8[..., 1].astype(int), I8[..., 2].astype(int)
    bright = I8.max(axis=2) > 200
    greenish = (G > R + 35) & (G > Bc + 35)
    tmask = np.zeros((H, W), bool)
    for (x0, y0, x1, y1) in TITLE_TEXT_BOXES:
        sub = np.zeros_like(tmask)
        sub[y0:y1, x0:x1] = True
        tmask |= sub & bright & ~greenish
    tmask = ndi.binary_opening(tmask, disk(1))
    ta = cv2.GaussianBlur(tmask.astype(np.float32), (0, 0), 0.8)
    tb = bbox_of(tmask, pad=3)
    white = np.ones_like(I)
    save_rgba(os.path.join(OUT, "title-shine.png"), white, ta, tb)
    layout["title"]["shine"] = {"x": int(tb[0]), "y": int(tb[1]), "w": int(tb[2] - tb[0]), "h": int(tb[3] - tb[1])}

    x0, y0, x1, y1 = TITLE_LINE_BOX
    line = np.zeros((H, W), np.float32)
    lin = ((G > 200) & (G > R + 25) & (G > Bc + 70)).astype(np.float32)
    line[y0:y1, x0:x1] = lin[y0:y1, x0:x1]
    glow = cv2.GaussianBlur(line, (0, 0), 4.0) * 1.6 + cv2.GaussianBlur(line, (0, 0), 1.2) * 0.6
    glow = np.clip(glow, 0, 1)
    gcol = np.zeros_like(I)
    gcol[...] = np.array([0.82, 1.0, 0.55], np.float32)
    gb = bbox_of(glow > 0.02, pad=2)
    save_rgba(os.path.join(OUT, "title-glow.png"), gcol, glow, gb)
    layout["title"]["glow"] = {"x": int(gb[0]), "y": int(gb[1]), "w": int(gb[2] - gb[0]), "h": int(gb[3] - gb[1])}

    # ---- glow pieces from the elements sheet ----------------------------------
    sheet = Image.open(SHEET).convert("RGBA")
    S = np.array(sheet).astype(np.float32) / 255.0
    for name, (x0, y0, x1, y1) in SHEET_FX.items():
        piece = S[y0:y1, x0:x1].copy()
        al = piece[..., 3]
        al = np.where(al < 0.06, 0, (al - 0.06) / 0.94)
        # the sheet's faint backdrop is purple, the light is green: keep only the green light
        al = al * np.clip((piece[..., 1] - piece[..., 2]) * 255.0 / 30.0, 0, 1)
        # feather the crop edges so no hard line can show
        h, w = al.shape
        fy = np.clip(np.minimum(np.arange(h), h - 1 - np.arange(h)) / 6.0, 0, 1)[:, None]
        fx = np.clip(np.minimum(np.arange(w), w - 1 - np.arange(w)) / 6.0, 0, 1)[None, :]
        al = al * fy * fx
        rgba = np.dstack([to8(piece[..., :3]), to8(al)])
        Image.fromarray(rgba).save(os.path.join(OUT, f"{name}.png"), optimize=True)
        layout["fx"][name] = {"w": w, "h": h}

    with open(LAYOUT_JS, "w", encoding="utf-8") as f:
        f.write("/* Generated by tools/make_start_assets.py: where each start-screen piece sits, in artwork pixels. */\n")
        f.write("window.START_LAYOUT = " + json.dumps(layout, indent=1) + ";\n")
    print("plate + %d shapes + play + fx written to %s" % (len(SHAPES), OUT))
    for k, v in layout["shapes"].items():
        print(" ", k, v)
    print("  play", layout["play"])
    print("  title", layout["title"])


if __name__ == "__main__":
    main()
