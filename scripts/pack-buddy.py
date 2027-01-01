#!/usr/bin/env python3
"""Packs the can holder's drawn frames for the homepage show (src/scripts/buddy.js).

    python3 scripts/pack-buddy.py [CLIPS.json] [FRAMES_DIR] [BANNER_DIR]

In:  clips.json and <clip>_<nn>.png, transparent, 288 pixels per unit (1 unit = the logo's height).
     The banner with him, without him and with only his shadow, his blinking, and boxes.json.
Out: src/assets/buddy/  push.webp (loads first), rest-N.webp (streams while push plays), blink.webp, buddy.json,
     seat.json and the banner's layers. Also src/assets/brand/banner.png and 3d/print-blank.png, now with him on them.
Needs Pillow and numpy. Prints the sizes, and stops with a message if something in the data doesn't fit.
"""
import json, io, re, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

HOME = Path("/home/claude/buddy")
clips_file = Path(sys.argv[1] if len(sys.argv) > 1 else HOME / "anim/clips.json")
frames_dir = Path(sys.argv[2] if len(sys.argv) > 2 else HOME / "render/frames")
set_dir = Path(sys.argv[3] if len(sys.argv) > 3 else HOME / "set/out")
assets = Path(__file__).resolve().parent.parent / "src/assets"
out = assets / "buddy"

UNIT, SIDE, GAP = 288, 2048, 2
PUSH_MAX, TOTAL_MAX = 118_000, 1_100_000      # bytes, a little under the promise
MOVING = ["finale", "leap", "air", "swing", "fly", "land"]
REST = [*MOVING, "perch"]
LOGO_W = 1814 / 1028                        # the plaque's width in units
# Where the clip's origin sits in its cell, from the top left, in units.
ORIGIN = {"swing": (0.85, 0.35)}
ORIGIN_ROOT = (0.85, 1.38)
warn = lambda *a: print("  note:", *a)
def stop(msg): sys.exit(f"pack-buddy: {msg}")

data = json.loads(clips_file.read_text())
clips, fps = data["clips"], data.get("fps", 30)
for need in ["push", *REST]:
    if need not in clips: stop(f"clips.json has no '{need}' clip")

# ---------- Numbers ----------
def number(where, *names):
    for n in names:
        if isinstance(where.get(n), (int, float)): return where[n]
    return None

def turn_sign():
    """+1 when a positive logoRot is counter-clockwise. A plaque can't sink into the floor, so the pivot corner tells."""
    votes = 0
    for c in ("push", "finale"):
        for f in clips[c]["frames"]:
            r = f.get("logoRot", 0)
            if abs(r) > 0.05 and f.get("logoPivot") in ("left", "right"):
                votes += np.sign(r) * (1 if f["logoPivot"] == "left" else -1)
    return 1 if votes >= 0 else -1
CCW = turn_sign()

def logo(f):
    """The plaque's move as the page uses it: x right, y DOWN, degrees clockwise, about its bottom middle."""
    a = np.radians(f.get("logoRot", 0) * CCW)
    p = {"left": -LOGO_W / 2, "right": LOGO_W / 2}.get(f.get("logoPivot"), 0)
    return [f.get("logoX", 0) + p - p * np.cos(a), -(f.get("logoY", 0) - p * np.sin(a)), -np.degrees(a)]

def numbers(name):
    frames = clips[name]["frames"]
    rows = {"x": [f.get("dx", 0) for f in frames]}
    if name in ("push", "finale"): rows["logo"] = [logo(f) for f in frames]
    if any("shadow" in f for f in frames):
        rows["shadow"] = [[f.get("shadow", {}).get("w", 0), f.get("shadow", {}).get("a", 0)] for f in frames]
    return rows

made = {n: numbers(n) for n in ["push", *REST]}
stride = abs(number(clips["push"], "stride") or stop("push has no 'stride'"))
gap = number(clips["finale"], "startGap")
if gap is None: gap = clips["finale"]["frames"][0]["logoX"]
root0 = number(clips["finale"], "startRoot", "rootX", "rootStart", "startRootX", "rootX0", "root0", "startX", "rootAtStart")
if root0 is None: stop("finale needs the root's x at its frame 0, measured from the logo's home, as 'startRoot'")

# The logo's picture has a thin clear rim, so he stands that much closer, and a hair more so his palms really press on it.
logo_art = Image.open(assets / "brand/logo-clear.png")
root0 -= (logo_art.width - logo_art.getchannel("A").getbbox()[2]) / logo_art.height + 0.008

push, finale = made["push"], made["finale"]
if push["logo"][-1][0] > push["logo"][0][0]: stop("push moves right: logoX must fall through the loop")
# Each list gets the loop's closing value too, so the page can glide from the last frame into the next loop.
push["x"].append(push["x"][0] - stride)
push["logo"].append([push["logo"][0][0] - stride, *push["logo"][0][1:]])
last, home = finale["logo"][-1], len(finale["logo"])
if max(abs(last[0]), abs(last[1])) > 0.01 or abs(last[2]) > 0.3: stop(f"the logo isn't home when finale ends: {last}")
while home and max(abs(finale["logo"][home - 1][0]), abs(finale["logo"][home - 1][1])) < 0.002 and abs(finale["logo"][home - 1][2]) < 0.04: home -= 1
for i in range(home, len(finale["logo"])): finale["logo"][i] = [0, 0, 0]
if home > 70: warn(f"the logo is home at finale frame {home}, later than 70")
if abs(finale["logo"][0][0] - gap) > 0.01: warn(f"finale starts at logoX {finale['logo'][0][0]:.3f} but startGap says {gap:.3f}")
reach = {round(a - b[0], 3) for a, b in zip(push["x"], push["logo"])}
if max(reach) - min(reach) > 0.06: warn(f"his root drifts {max(reach) - min(reach):.3f} units against the logo during push")

# ---------- Pictures ----------
def frame(name, i):
    for p in (f"{name}_{i:02d}.png", f"{name}_{i:03d}.png", f"{name}_{i}.png"):
        if not (frames_dir / p).exists(): continue
        im = Image.open(frames_dir / p).convert("RGBA")
        wide = round(1.7 * UNIT)  # quick half-size drafts are blown up, so they can be tried out too
        return im if im.width == wide else im.resize((wide, round(im.height * wide / im.width)), Image.BICUBIC)
    stop(f"missing picture {name}_{i:02d}.png in {frames_dir}")

def trim(im):
    a = np.array(im)
    a[a[..., 3] < 3] = 0
    ys, xs = np.where(a[..., 3] > 0)
    if not len(xs): return Image.new("RGBA", (1, 1)), 0, 0
    x, y, r, b = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    return Image.fromarray(a[y:b, x:r]), int(x), int(y)

def shelves(items):
    """Fills sheets row by row, tallest first."""
    sheets, where = [], {}
    x = y = row = SIDE + 1
    for key, im in sorted(items.items(), key=lambda kv: -kv[1].height):
        if x + im.width + GAP > SIDE: x, y, row = GAP, y + row + GAP, im.height
        if y + row + GAP > SIDE: sheets.append([]); x, y, row = GAP, GAP, im.height
        sheets[-1].append((im, x, y)); where[key] = (len(sheets) - 1, x, y)
        x += im.width + GAP
    done = []
    for s in sheets:
        sheet = Image.new("RGBA", (max(x + i.width for i, x, _ in s) + GAP, max(y + i.height for i, _, y in s) + GAP))
        for im, x, y in s: sheet.paste(im, (x, y))
        done.append(sheet)
    return done, where

def webp(im, q, effort=6):
    b = io.BytesIO(); im.save(b, "WEBP", quality=q, alpha_quality=65 if q < 88 else 90, method=effort); return b.getvalue()

def fit(sheets, limit, what, qualities):
    """The best quality that keeps the files within the limit, or None."""
    size = lambda q: sum(len(webp(s, q, 4)) for s in sheets)  # a quicker save, close enough
    q = next((q for q in qualities if size(q) <= limit), None)
    if q is None: return None
    files = [webp(s, q) for s in sheets]
    while sum(map(len, files)) > limit and q > 40: q -= 3; files = [webp(s, q) for s in sheets]
    print(f"  {what}: quality {q}, " + ", ".join(f"{s.width}x{s.height} {len(f) / 1000:.0f} KB" for s, f in zip(sheets, files)))
    return files

out.mkdir(parents=True, exist_ok=True)
for old in [*out.glob("push.webp"), *out.glob("rest-*.webp"), *out.glob("blink.webp"), *out.glob("buddy.json")]: old.unlink()

result = {"fps": fps, "stride": round(stride, 4), "gap": round(gap, 4), "root": round(root0, 4), "home": home, "snag": clips["finale"].get("snagFrame", 0), "clips": {}}
def middle(name, i):
    """The middle of him in a picture, in units from the clip's origin: x right, y down."""
    a = np.array(frame(name, i))[..., 3].astype(float)
    ys, xs = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    ox, oy = ORIGIN.get(name, ORIGIN_ROOT)
    return [round(float((xs * a).sum() / a.sum() / UNIT - ox), 3), round(float((ys * a).sum() / a.sum() / UNIT - oy), 3)]

def frame_at(name, i, size):
    im = frame(name, i)
    return im if size == 1 else im.resize((round(im.width * size), round(im.height * size)), Image.HAMMING)  # sharper ones ring, and that costs a quarter more bytes

STILL = 0.9  # how little a picture may differ from the one before (average, of 255) to be left out
def keep(name):
    """For each picture, the one to show: when he hardly moves, the one before does as well."""
    kept, last, old = [], 0, None
    for i in range(len(clips[name]["frames"])):
        now = np.array(frame(name, i).convert("RGBa")).astype(np.int16)
        ending = name == "land" and i >= len(clips[name]["frames"]) - 2
        if old is None or ending or np.abs(now - old).sum() / max(1, (now[..., 3] > 0).sum() * 4) > STILL: last, old = i, now
        kept.append(last)
    return kept

def pack(names, limit, what):
    """Full size first. If that only fits with poor quality, a little smaller looks better than smeared."""
    for size in (1, 8 / 9, 7 / 9, 2 / 3):
        files = pack_at(names, limit, what, size, (90, 84, 78, 72, 66) if size > 2 / 3 else (72, 66, 60, 54, 48, 40))
        if files: return files
        print(f"  {what}: too big at {UNIT * size:.0f} pixels per unit")
    stop(f"{what} doesn't fit {limit} bytes at all")

def pack_at(names, limit, what, size, qualities):
    pics, place, same = {}, {}, {}
    for n in names:
        for i in range(len(clips[n]["frames"])):
            if shown[n][i] != i: place[n, i] = place[n, shown[n][i]]; continue
            im, x, y = trim(frame_at(n, i, size))
            mark = (im.size, im.tobytes())
            same.setdefault(mark, (n, i)); pics[same[mark]] = im
            place[n, i] = (same[mark], im.size, x, y)
    sheets, where = shelves(pics)
    for n in names:
        rows = made[n]
        rows["cells"] = [[*where[place[n, i][0]], *place[n, i][1], *place[n, i][2:]] for i in range(len(clips[n]["frames"]))]
        rows["origin"] = [round(v * UNIT * size, 2) for v in ORIGIN.get(n, ORIGIN_ROOT)]
        rows["unit"] = UNIT * size
        if n in ("air", "swing", "fly"): rows["mid"] = [middle(n, i) for i in range(len(clips[n]["frames"]))]
        if clips[n].get("progress"): rows["progress"] = 1  # goes by how much of the flight is done, not by time
        result["clips"][n] = rows
    return fit(sheets, limit, what, qualities)

# stunt.js: lag +1 means his legs trail to the right, and that must be the last picture.
lags = [f.get("lag", i) for i, f in enumerate(clips["swing"]["frames"])]
backwards = lags[0] > lags[-1]

print(f"{clips_file} -> {out}")
shown = {n: keep(n) if n in MOVING else list(range(len(clips[n]["frames"]))) for n in ["push", *REST]}
skipped = sum(k != i for n in shown for i, k in enumerate(shown[n]))
print(f"  {sum(map(len, shown.values()))} pictures, {skipped} left out because he hardly moves")
first = pack(["push"], PUSH_MAX, "push")
if len(first) > 1: stop("push must fit one sheet")
(out / "push.webp").write_bytes(first[0])
# The pose he ends in is swapped for the banner's own picture of him, so it's kept as sharp as it can be.
final = pack(["perch"], 40_000, "perch")
rest = pack(MOVING, TOTAL_MAX - len(first[0]) - len(final[0]) - 45_000, "rest")
for cell in result["clips"]["perch"]["cells"]: cell[0] = len(rest)
rest.append(final[0])
for i, f in enumerate(rest): (out / f"rest-{i + 1}.webp").write_bytes(f)
if backwards:
    result["clips"]["swing"]["cells"].reverse(); print("  swing: turned around, so its last picture has the legs to the right")
result["bytes"] = sum(map(len, rest))

# ---------- The banner ----------
op = lambda name: np.array(Image.open(set_dir / f"{name}.png").convert("RGBA"))
boxes = json.loads((set_dir / "boxes.json").read_text())
box = lambda n: [boxes[n][k] for k in "xywh"]
for name, to in {"banner-hero": "brand/banner", "print-blank-hero": "brand/3d/print-blank", "print-blank-empty": "buddy/print-blank-empty", "patch-empty": "buddy/empty", "patch-shadow": "buddy/shadow"}.items():
    Image.open(set_dir / f"{name}.png").save(assets / f"{to}.png", optimize=True)

lids = [op(f"blink-{i}") for i in range(len(list(set_dir.glob("blink-*.png"))))]
strip = webp(Image.fromarray(np.concatenate(lids, axis=1)), 88)
(out / "blink.webp").write_bytes(strip)
result["blink"] = {"n": len(lids), "box": box("blink"), "w": lids[0].shape[1], "h": lids[0].shape[0]}
print(f"  blink: {len(lids)} pictures, {len(strip) / 1000:.1f} KB")

# Where he stands on the banner: feet, size across and down, and lean. The plan is in set/SET.md. From there his last page
# picture is nudged until its outline fits his outline in the finished banner, so the swap at the end can't be seen.
X, Y, W, H = box("patch")
him = np.abs(op("banner-hero")[Y:Y + H, X:X + W, :3].astype(int) - op("patch-shadow")[..., :3]).max(2) > 24  # what isn't his shadow
him = Image.fromarray(((him & (op("patch-shadow")[..., 3] > 0)) * 255).astype("uint8")).filter(ImageFilter.MedianFilter(7))
SMALL = 2
target = np.array(him.resize((W // SMALL, H // SMALL), Image.BOX)) / 255.0
alpha = frame("perch", 0).getchannel("A")
def outline(x, y, across, down, lean):
    """His page picture's outline where the page would draw it, in the patch's own (smaller) pixels."""
    c, s, k = np.cos(np.radians(lean)), np.sin(np.radians(lean)), UNIT
    ox, oy = ORIGIN_ROOT[0] * k, ORIGIN_ROOT[1] * k
    dx, dy = X - x, Y - y  # from a patch pixel back to a picture pixel
    a, b = c * k / across, s * k / across
    d, e = -s * k / down, c * k / down
    return np.array(alpha.transform(target.shape[::-1], Image.AFFINE, (a * SMALL, b * SMALL, a * dx + b * dy + ox, d * SMALL, e * SMALL, d * dx + e * dy + oy), Image.BILINEAR)) / 255.0
miss = lambda v: float(np.abs(outline(*v) - target).sum() / target.sum())
plan = [0.85218 * 2532, 0.81762 * 1004, 0.2014 * 2532, 490.0, 2.1]
best, score, step = list(plan), miss(plan), [8, 8, 10, 10, 0.8]
start = score
while step[0] > 0.2:
    moved = False
    for i in range(5):
        for way in (1, -1):
            v = list(best); v[i] += way * step[i]; m = miss(v)
            if m < score - 1e-6: best, score, moved = v, m, True
    if not moved: step = [s / 2 for s in step]
print(f"  on the banner: feet {best[0]:.1f}, {best[1]:.1f}, {best[2]:.1f} across and {best[3]:.1f} down per unit, leaning {best[4]:.2f} degrees. Outlines differ {score:.1%} (the plan: {start:.1%})")
if score > 0.12: warn("his last page picture and the banner don't show the same pose or angle, so the swap at the end will show")
if np.hypot(best[0] - plan[0], best[1] - plan[1]) > 40 or abs(best[2] / plan[2] - 1) > 0.1: warn("that's far from the plan, so the plan is used"); best = plan
(out / "seat.json").write_text(json.dumps({"banner": boxes["banner"], "patch": box("patch"), "seat": [round(v, 1) for v in best[:2]], "unit": round(best[2], 1), "tall": round(best[3] / best[2], 4), "lean": round(best[4], 2)}))

def tidy(v):
    if isinstance(v, dict): return {k: tidy(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)): return [tidy(x) for x in v]
    if isinstance(v, (float, np.floating)): return int(v) if float(v).is_integer() else round(float(v), 4)
    return int(v) if isinstance(v, np.integer) else v
(out / "buddy.json").write_text(json.dumps(tidy(result), separators=(",", ":")))
total = sum(p.stat().st_size for p in out.iterdir() if p.suffix in (".webp", ".json") and p.name != "seat.json")
print(f"  data: {(out / 'buddy.json').stat().st_size / 1000:.1f} KB. Everything: {total / 1000:.0f} KB. Logo home at finale frame {home} ({'counter-' if CCW > 0 else ''}clockwise is positive)")
if total > 1_120_000: warn("over the 1.1 MB goal")
