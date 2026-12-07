#!/usr/bin/env python3
"""Render every line in js/vo_lines.js to assets/vo/<key>.m4a with macOS `say`.

Usage:  python3 tools/make_vo.py [--voice Samantha] [--rate 168] [--force]

A clip is re-rendered only when its spoken text (or voice/rate) changed, tracked in
assets/vo/manifest.json. To use studio recordings instead, drop <key>.m4a files into
assets/vo/ and do not run this script (or run without --force: changed lines only).
"""
import hashlib, json, os, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "js", "vo_lines.js")
OUT = os.path.join(ROOT, "assets", "vo")


def load_lines():
    raw = open(SRC, encoding="utf-8").read()
    start = raw.index("{", raw.index("window.VO_LINES"))
    body = raw[start: raw.rindex("}") + 1]
    return json.loads(body)


def main():
    args = sys.argv[1:]
    voice = args[args.index("--voice") + 1] if "--voice" in args else "Samantha"
    rate = args[args.index("--rate") + 1] if "--rate" in args else "168"
    force = "--force" in args
    os.makedirs(OUT, exist_ok=True)
    man_path = os.path.join(OUT, "manifest.json")
    manifest = json.load(open(man_path)) if os.path.exists(man_path) else {}
    lines = load_lines()
    done = 0
    for key, line in lines.items():
        spoken = line.get("say") or line["text"]
        h = hashlib.sha1(f"{voice}|{rate}|{spoken}".encode()).hexdigest()[:12]
        dst = os.path.join(OUT, key + ".m4a")
        if not force and manifest.get(key) == h and os.path.exists(dst):
            continue
        with tempfile.TemporaryDirectory() as td:
            aiff = os.path.join(td, "x.aiff")
            subprocess.run(["say", "-v", voice, "-r", rate, "-o", aiff, spoken], check=True)
            subprocess.run(["afconvert", aiff, "-o", dst, "-f", "m4af", "-d", "aac", "-b", "64000"], check=True,
                           stdout=subprocess.DEVNULL)
        manifest[key] = h
        done += 1
    json.dump(manifest, open(man_path, "w"), indent=1, sort_keys=True)
    print(f"rendered {done} clip(s); {len(lines)} lines total")


if __name__ == "__main__":
    main()
