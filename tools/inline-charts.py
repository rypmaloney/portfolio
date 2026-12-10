#!/usr/bin/env python3
"""Put the three chart drawings (charts/<name>.svg) into index.html, between the
<!--CHART:name--> markers. Run after changing a chart's SVG:
    python3 tools/inline-charts.py

    python3 tools/inline-charts.py --preview student
writes charts/_preview-student.html instead: the page's styles and scripts with
that one chart, for working on a chart alone. Preview files are not committed."""
import os, re, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAMES = ("student", "agent", "evals")

def svg(name):
    s = open(os.path.join(root, "charts", name + ".svg")).read().strip()
    assert s.startswith("<svg") and 'class="ch"' in s.split(">", 1)[0], name + ": must start with <svg class=\"ch\" ...>"
    return s

def fill(page, name):
    page, n = re.subn(r"<!--CHART:%s-->.*?<!--/CHART:%s-->" % (name, name),
                      lambda _: "<!--CHART:%s-->%s<!--/CHART:%s-->" % (name, svg(name), name), page, flags=re.S)
    assert n == 1, name + ": marker not found in index.html"
    return page

index = os.path.join(root, "index.html")
page = open(index).read()
if len(sys.argv) > 2 and sys.argv[1] == "--preview":
    name = sys.argv[2]
    fig = re.search(r'<figure class="chart live" data-chart="%s">.*?</figure>' % name, page, re.S).group(0)
    out = ('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
           '<title>Preview: %s chart</title><script>document.documentElement.classList.add("js")</script>'
           '<link rel="stylesheet" href="../css/site.css"></head><body><main><section class="sec case" style="margin-top:3rem">'
           '<div class="body"><h2>%s chart preview</h2></div>%s</section></main>'
           '<script src="../js/charts.js"></script><script src="../js/chart-%s.js"></script></body></html>') % (name, name, fill(fig, name), name)
    path = os.path.join(root, "charts", "_preview-%s.html" % name)
    open(path, "w").write(out)
    print("wrote", path)
else:
    for name in NAMES:
        page = fill(page, name)
    open(index, "w").write(page)
    print("inlined", ", ".join(NAMES))
