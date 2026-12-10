#!/usr/bin/env python3
"""Check the page's facts against the resume's master file.
    python3 tools/check-facts.py [path/to/resume/data/master.yaml]
Compares every employer, role title and date range in the Path section, the role
line on the first screen, and education. Also fails on any [bracketed] placeholder
left in the page's text. Exit code 1 on any mismatch."""
import html, os, re, sys
import yaml

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
master_path = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser("~/repos/resume/data/master.yaml")
m = yaml.safe_load(open(master_path))
page = open(os.path.join(root, "index.html")).read()
text = lambda s: html.unescape(re.sub(r"<[^>]+>", "", s)).strip()
bad = []

def norm_dash(s): return re.sub(r"\s*[–—-]\s*", " – ", s)

# Path section: each <li> has <p class="org">Org <span>Place</span></p> then role rows
path = re.search(r'<section class="sec" id="n-path".*?</section>', page, re.S).group(0)
want_orgs = {e["org"]: e for e in m["experience"]}
for li in re.findall(r'<p class="org">(.*?)</ul>', path, re.S):
    org_html = re.match(r"(.*?)</p>", li, re.S).group(1)
    org = text(re.sub(r"<span>.*?</span>", "", org_html))
    place = text((re.search(r"<span>(.*?)</span>", org_html) or [None, ""])[1]) if "<span>" in org_html else ""
    rows = [(text(a), norm_dash(text(b))) for a, b in re.findall(r'<li><span>(.*?)</span><span class="when">(.*?)</span></li>', li, re.S)]
    if org in want_orgs:
        e = want_orgs[org]
        if place and place != e.get("location"): bad.append(f"{org}: place {place!r}, master {e.get('location')!r}")
        want = [(r["title"], norm_dash(f"{r['start']} – {r.get('end', 'present')}")) for r in e["roles"]]
        if rows != want: bad.append(f"{org}: roles {rows}\n   master {want}")
        continue
    edu = next((s for s in m.get("education", []) if s["school"] == org), None)
    if edu:
        if rows[0][0] != edu["degree"]: bad.append(f"{org}: degree {rows[0][0]!r}, master {edu['degree']!r}")
        if not any(str(v) == rows[0][1] for v in edu.values()): bad.append(f"{org}: date {rows[0][1]!r} not in master entry {edu}")
        continue
    bad.append(f"Employer or school not in master.yaml: {org!r}")

# every master employer appears on the page
for org in want_orgs:
    if org not in path: bad.append(f"master.yaml employer missing from Path: {org!r}")

# first screen role line: current title and start
role = text(re.search(r'<p class="role"><span>(.*?)</span>', page, re.S).group(1))
cur = m["experience"][0]["roles"][0]
if role != cur["title"]: bad.append(f"First-screen role {role!r}, master {cur['title']!r}")
if f"since {cur['start']}" not in text(re.search(r'<p class="role">(.*?)</p>', page, re.S).group(1)):
    bad.append(f"First-screen start date does not say 'since {cur['start']}'")

# no [bracketed] placeholder in visible text (scripts, styles and SVG stills removed)
visible = re.sub(r"<(script|style|noscript|svg)\b.*?</\1>", "", page, flags=re.S)
for b in re.findall(r"\[[^\]\n]{1,80}\]", text(visible)):
    bad.append(f"Placeholder left in page: {b}")

print("\n".join("FAIL " + b for b in bad) if bad else "Facts match master.yaml.")
sys.exit(1 if bad else 0)
