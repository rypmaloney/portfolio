# ryanpmaloney.com

Ryan Maloney's portfolio: one page with his path, three case studies with animated diagrams, earlier work, skills and contact.

It is plain HTML, CSS and JavaScript. There is no build step and there are no dependencies. Netlify publishes the repo root (`netlify.toml`).

## Preview

Open `index.html` in a browser. Nothing needs a server.

```bash
open index.html
```

## What is where

| Path | What it holds |
|---|---|
| `index.html` | The page. The three charts and the two ribbon still drawings are inlined into it by the tools below. |
| `css/site.css` | All styles, including the self-hosted fonts and print styles. |
| `js/ribbon.js` | The ribbon: a band of text drawn on a canvas that follows the page down as it scrolls. |
| `js/charts.js` | The chart runner: play and pause, start when on screen, reduced motion. |
| `js/chart-*.js` | One animation per chart. |
| `charts/*.svg` | Each chart's finished drawing. This is what shows with scripts off, under reduced motion and in print. |
| `fonts/` | Besley and Literata, Latin subset, under the SIL Open Font License (`OFL-*.txt`). |
| `resume/` | The resume PDF, built from the `web` variant in Ryan's resume repo. |
| `tools/` | Developer scripts. They are not part of the page. `tools/chart-gen/` regenerates the student and evals charts' SVG from their animation code; the agent chart's SVG is edited by hand. |

## Changing things

- **A chart:** edit `charts/<name>.svg` or `js/chart-<name>.js`, then run `python3 tools/inline-charts.py`. To work on one chart alone, `python3 tools/inline-charts.py --preview <name>` writes `charts/_preview-<name>.html`.
- **The copy or the layout:** after the change, run `python3 tools/make-still.py`. The ribbon's path follows the layout, so its still drawings for scripts-off visitors must be redrawn.
- **Facts:** `python3 tools/check-facts.py` compares every role, date and employer with the resume's `data/master.yaml` and fails on any `[bracketed]` placeholder.
- **Contrast:** `python3 tools/check-contrast.py` checks every text and background pair in both colour schemes against WCAG AA.
- **Screenshots:** `tools/shoot.sh <out.png> [query] [1 light | 0 dark] [width] [height]`.

## Query flags for checking

| Flag | Effect |
|---|---|
| `?t=0.4` | Scrolls the page to that fraction, for ribbon screenshots. |
| `?ct=6` | Freezes every chart 6 seconds into its loop. |
| `?fps=1` | Shows the frame rate. |
| `?still=1` | Writes the ribbon's still drawings into the page, for `make-still.py`. |

## Page weight

Measured 2026-12-10: the page's HTML, CSS and scripts are 364 KB, or 109 KB gzipped. Most of the HTML is the ribbon's still drawings for visitors without scripts. The three fonts add 206 KB. A first visit loads about 315 KB and makes no request to another host.

## Credits

Fonts: [Besley](https://github.com/indestructible-type/Besley) and [Literata](https://github.com/googlefonts/literata), SIL Open Font License 1.1.
