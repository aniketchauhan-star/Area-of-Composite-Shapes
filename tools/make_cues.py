#!/usr/bin/env python3
"""Word timings for every voice line, so the lesson can time a beat to the word that names it.

Usage:  python3 tools/make_cues.py [--voice Samantha] [--rate 168] [--force]

For each line in js/vo_lines.js the spoken text is rendered with macOS `say` (the same voice and
rate as tools/make_vo.py, so the timings match the clips in assets/vo/). The start of each word
is found by rendering every prefix of the line ("A", "A square", "A square has", ...) and
measuring where its speech ends; after a full stop or comma the start is moved to where the
voice comes back in after the pause. The words shown on screen are then matched to the spoken
words ("+" to "plus", "cm" to "centimeters"...), so each shown word gets a time as well.

Writes js/vo_cues.js:  window.VO_CUES = { key: { d: clip length, s: [[spoken word, start s]...],
                                               w: [start s of each shown word] } }
Only lines whose text changed are re-measured (unless --force). Needs only the standard library.
If studio recordings replace the clips, the lesson stretches these timings to each clip's length.
"""
import audioop, hashlib, json, os, re, subprocess, sys, tempfile, wave
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "js", "vo_lines.js")
OUT = os.path.join(ROOT, "js", "vo_cues.js")
WIN = 0.01          # analysis window, s
PUNCT = re.compile(r"[.,!?;:—]$")


def load_lines():
    raw = open(SRC, encoding="utf-8").read()
    start = raw.index("{", raw.index("window.VO_LINES"))
    return json.loads(raw[start: raw.rindex("}") + 1])


def load_old():
    if not os.path.exists(OUT):
        return {}
    raw = open(OUT, encoding="utf-8").read()
    try:
        start = raw.index("{", raw.index("window.VO_CUES"))
        return json.loads(raw[start: raw.rindex("}") + 1])
    except ValueError:
        return {}


def render(text, voice, rate, td, name):
    path = os.path.join(td, name + ".wav")
    subprocess.run(["say", "-v", voice, "-r", rate, "--file-format=WAVE", "--data-format=LEI16@22050",
                    "-o", path, text], check=True)
    f = wave.open(path)
    n, sr, sw = f.getnframes(), f.getframerate(), f.getsampwidth()
    data = f.readframes(n)
    f.close()
    win = int(sr * WIN)
    rms = [audioop.rms(data[i * sw * win:(i + 1) * sw * win], sw) for i in range(n // win)]
    return rms, n / sr


def speech_end(rms, thr):
    for i in range(len(rms) - 1, -1, -1):
        if rms[i] > thr:
            return (i + 1) * WIN
    return 0.0


def next_onset(rms, thr, t_from, t_to, gap=0.06):
    """the first place in [t_from, t_to] where the voice comes back after a pause of `gap` s"""
    i, end = max(0, int(t_from / WIN)), min(len(rms), int(t_to / WIN))
    quiet = 0
    while i < end:
        if rms[i] <= thr:
            quiet += 1
        else:
            if quiet * WIN >= gap:
                return i * WIN
            quiet = 0
        i += 1
    return None


# ---------- shown words <-> spoken words ----------
SAME = {"+": "plus", "−": "minus", "-": "minus", "=": "equals", "×": "times", "÷": "divided",
        "cm": "centimeters", "m": "meters", "cm²": "square", "m²": "square", "π": "pi",
        "½": "half", "22/7": "22", "radius²": "radius", "&": "and", "→": "so"}


def norm(w):
    w = w.lower().replace("’", "'")
    return w.strip(".,!?;:\"“”()—")


def same(d, s):
    nd, ns = norm(d), norm(s)
    if not nd or not ns:
        return False
    if nd == ns or SAME.get(nd) == ns:
        return True
    return len(nd) >= 4 and len(ns) >= 4 and (nd.startswith(ns) or ns.startswith(nd))


def align(shown, spoken, times):
    """a time for each shown word: matched words take their spoken word's time, the rest are spread
    between their matched neighbours"""
    n, m = len(shown), len(spoken)
    best = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n - 1, -1, -1):
        for j in range(m - 1, -1, -1):
            best[i][j] = max(best[i + 1][j], best[i][j + 1], best[i + 1][j + 1] + 1 if same(shown[i], spoken[j]) else 0)
    match = [None] * n
    i = j = 0
    while i < n and j < m:
        if same(shown[i], spoken[j]) and best[i][j] == best[i + 1][j + 1] + 1:
            match[i] = j
            i += 1
            j += 1
        elif best[i + 1][j] >= best[i][j + 1]:
            i += 1
        else:
            j += 1
    out = [None] * n
    for i, j in enumerate(match):
        if j is not None:
            out[i] = times[j]
    known = [i for i in range(n) if out[i] is not None]
    if not known:
        end = times[-1] if times else 0
        return [round(end * i / max(1, n), 2) for i in range(n)]
    for i in range(n):
        if out[i] is not None:
            continue
        prev = max([k for k in known if k < i], default=None)
        nxt = min([k for k in known if k > i], default=None)
        if prev is None:
            out[i] = out[nxt]
        elif nxt is None:
            out[i] = out[prev] + 0.18 * (i - prev)
        else:
            out[i] = out[prev] + (out[nxt] - out[prev]) * (i - prev) / (nxt - prev)
    return [round(t, 2) for t in out]


def speech_start(rms, thr):
    return next((i * WIN for i, r in enumerate(rms) if r > thr), 0.0)


def onsets(rms, thr):
    """where the voice starts again after any dip, in the full line"""
    return [i * WIN for i in range(1, len(rms)) if rms[i] > thr >= rms[i - 1]]


# A prefix that ends on one of these is said in its citation form ("A" as the letter, a stressed
# "the"), so its length says little; the suffix tells better.
FUNC = set("a an the of to in on at by for and or is are has have so its it be as from with we us let's can".split())


def snap(t, cands, lo, hi):
    near = [c for c in cands if t + lo <= c <= t + hi]
    return min(near, key=lambda c: abs(c - t)) if near else t


def measure(key, line, voice, rate):
    """The start of word k is estimated two ways: where the first k words end when said alone
    (late: the last word is drawn out) and the line's end minus the length of the rest of the line
    said alone (early: it starts fresh). They are blended and snapped to where the voice starts
    again after a dip in the full line, if one is close; after a full stop or comma, to where the
    voice comes back after the pause."""
    spoken = (line.get("say") or line["text"]).split()
    shown = line["text"].split()
    with tempfile.TemporaryDirectory() as td:
        full, dur = render(" ".join(spoken), voice, rate, td, "full")
        thr = max(full) * 0.04
        f_end = speech_end(full, thr)
        dips = onsets(full, thr)
        times = [speech_start(full, thr)]
        for k in range(1, len(spoken)):
            pre, _ = render(" ".join(spoken[:k]), voice, rate, td, "p%d" % k)
            suf, _ = render(" ".join(spoken[k:]), voice, rate, td, "s%d" % k)
            t_pre = speech_end(pre, thr) - 0.02
            t_suf = f_end - (speech_end(suf, thr) - speech_start(suf, thr))
            prev = spoken[k - 1]
            t = None
            if PUNCT.search(prev):
                t = next_onset(full, thr, t_pre - 0.15, t_pre + 0.7)
            if t is None:
                if norm(prev) in FUNC:
                    t = snap(t_suf, dips, -0.05, 0.16)
                else:
                    t = snap((t_pre + t_suf) / 2, dips, -0.12, 0.12)
            times.append(max(t, times[-1] + 0.05))
    times = [round(t, 2) for t in times]
    return {"d": round(dur, 3), "s": [[w, t] for w, t in zip(spoken, times)], "w": align(shown, spoken, times)}


def main():
    args = sys.argv[1:]
    voice = args[args.index("--voice") + 1] if "--voice" in args else "Samantha"
    rate = args[args.index("--rate") + 1] if "--rate" in args else "168"
    force = "--force" in args
    lines, old = load_lines(), load_old()
    todo, out = [], {}
    for key, line in lines.items():
        h = hashlib.sha1(f"{voice}|{rate}|{line.get('say') or line['text']}|{line['text']}".encode()).hexdigest()[:12]
        if not force and key in old and old[key].get("h") == h:
            out[key] = old[key]
        else:
            todo.append((key, line, h))
    with ThreadPoolExecutor(max_workers=8) as ex:
        for (key, line, h), res in zip(todo, ex.map(lambda x: measure(x[0], x[1], voice, rate), todo)):
            res["h"] = h
            out[key] = res
    out = {k: out[k] for k in lines}
    body = ",\n".join(f"  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False, separators=(',', ':'))}" for k, v in out.items())
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("/* Word timings for every voice line: generated by tools/make_cues.py, do not edit.\n"
                "   key -> { d: clip length (s), s: [[spoken word, start (s)]...], w: [start (s) of each shown word] } */\n"
                "window.VO_CUES = {\n" + body + "\n};\n")
    print(f"measured {len(todo)} line(s); {len(out)} lines total")


if __name__ == "__main__":
    main()
