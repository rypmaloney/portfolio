#!/usr/bin/env python3
"""Regenerate the no-script still drawings of the ribbon and inline them in index.html:
the first-screen knot (scaled into the hero art box) and the whole path below it
(in page pixels for a 1440px-wide page). Run after changing the route, the copy
or a chart (chart heights move the path):
    python3 tools/make-still.py"""
import html, os, re, subprocess
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # the repo root
chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
import sys
# Headless capture can run before the web fonts load, which lays the band text out in
# a fallback face. If that happens, open index.html?still=1 in a real browser at
# 1440px wide, save the text of #still-out to a file, and pass that file instead:
#     python3 tools/make-still.py still-out.txt
if len(sys.argv) > 1:
    dom = open(sys.argv[1]).read()
else:
    dom = subprocess.run([chrome, "--headless=new", "--hide-scrollbars", "--timeout=6000",
                          "--window-size=1440,900", "--dump-dom", f"file://{here}/index.html?still=1"],
                         capture_output=True, text=True).stdout
path = os.path.join(here, "index.html")
src = open(path).read()
for tag in ("STILL", "STILLMAIN"):
    m = re.search(r"\[\[%s\]\](.*?)\[\[/%s\]\]" % (tag, tag), dom, re.S)
    assert m, tag + " drawing not found in the page"
    svg = html.unescape(m.group(1))
    src, n = re.subn(r"<!--%s-->.*?<!--/%s-->" % (tag, tag), lambda _: "<!--%s-->" % tag + svg + "<!--/%s-->" % tag, src, flags=re.S)
    assert n == 1
    print(tag, len(svg) // 1024, "KB,", svg.count("<text"), "text runs")
open(path, "w").write(src)
