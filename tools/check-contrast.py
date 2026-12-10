#!/usr/bin/env python3
"""Check text contrast for both colour schemes against WCAG 2.2 AA.
    python3 tools/check-contrast.py
Reads the colour variables from css/site.css (light :root, then the dark override)
and checks each text/background pair the page uses. Exit code 1 on any failure."""
import os, re, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
css = open(os.path.join(root, "css", "site.css")).read()
light_block = re.search(r":root\s*\{(.*?)\n\}", css, re.S).group(1)
dark_block = re.search(r"prefers-color-scheme: dark\)\s*\{\s*:root[^{]*\{(.*?)\}", css, re.S).group(1)
def parse(b): return dict(re.findall(r"--([\w-]+):\s*(#[0-9A-Fa-f]{6})", b))
light = parse(light_block); dark = {**light, **parse(dark_block)}

def lum(h):
    c = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
def ratio(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)

# (foreground, background, minimum, what)
PAIRS = [
    ("ink", "paper", 4.5, "body text"),
    ("accent-text", "paper", 4.5, "labels, reference marks, link hover"),
    ("paper", "accent-text", 4.5, "a targeted reference mark"),
    ("paper", "ink", 4.5, "numbered note discs"),
    ("band-ink", "band", 4.5, "ribbon text, front face"),
    ("band-ink", "band-back", 3.0, "ribbon text, red back face (decorative, aria-hidden)"),
    ("focus", "paper", 3.0, "focus ring (non-text)"),
    # Chart text sits on the paper only. Red marks carry meaning (model scores, jobs,
    # dots), so they need 3:1 against the paper as graphics. Blue only fills squares
    # that already have an ink outline, so the outline carries the edge.
    ("c-red", "paper", 3.0, "chart marks in red (non-text)"),
]
bad = 0
for scheme, v in (("light", light), ("dark", dark)):
    for fg, bg, need, what in PAIRS:
        if fg not in v or bg not in v: continue
        r = ratio(v[fg], v[bg]); ok = r >= need; bad += not ok
        print(f"{'ok  ' if ok else 'FAIL'} {scheme:5} {r:5.2f} (need {need}) {fg} on {bg}: {what}")
sys.exit(1 if bad else 0)
