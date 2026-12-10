# Portfolio

My portfolio site, [ryanpmaloney.com](https://ryanpmaloney.com/). It's one page: where I've worked, three case studies from Fishtank with animated diagrams, a few earlier projects, and how to reach me.

This used to be a React app. Now it's plain HTML, CSS and JS with no dependencies. The old Create React App setup had rotted, and a one-page site doesn't need any of it. The ribbon that runs down the page and the three charts are drawn in code.

To look at it locally, open `index.html` in a browser. Nothing needs a server.

## How it's put together

- index.html: the page. The charts and the ribbon's still drawings get pasted in by the scripts in tools/.
- css/site.css: all the styles, including the fonts and print.
- js/ribbon.js: the ribbon, drawn on a canvas as you scroll.
- js/charts.js: plays and pauses the charts, starts them when they're on screen, and respects reduced motion.
- js/chart-*.js: one animation per chart.
- charts/*.svg: each chart's finished drawing. This is what shows with JavaScript off, with reduced motion on, or when you print.
- fonts/: Besley and Literata, self-hosted.
- resume/: the resume PDF, built from the web variant in my resume repo.
- tools/: scripts for me. Not part of the site.

Netlify copies only the site's files into build/ and publishes that (see netlify.toml), so tools/ and this README aren't public.

## Changing things

After editing a chart:

```bash
python3 tools/inline-charts.py
```

Add `--preview <name>` to get a page with just that chart. tools/chart-gen/ rebuilds the student and evals charts' SVG from their animation code. The agent chart's SVG I edit by hand.

After changing copy or layout, redraw the ribbon stills, since the ribbon's path follows the layout:

```bash
python3 tools/make-still.py
```

Before deploying:

```bash
python3 tools/check-facts.py
python3 tools/check-contrast.py
```

The first checks every role and date against master.yaml in my resume repo, and fails on any [bracketed] placeholder. The second checks text contrast in light and dark mode.

## Query flags

- ?t=0.4 scrolls to that point in the page, for ribbon screenshots.
- ?ct=6 freezes every chart 6 seconds into its loop.
- ?fps=1 shows the frame rate.
- ?still=1 writes out the ribbon's still drawings, for make-still.py.

tools/shoot.sh takes screenshots with headless Chrome.

## Page weight

The HTML, CSS and JS come to 109 KB gzipped. Most of that is the ribbon stills for visitors without JavaScript. The fonts add 206 KB. Nothing loads from another host.

Fonts: [Besley](https://github.com/indestructible-type/Besley) and [Literata](https://github.com/googlefonts/literata), SIL Open Font License 1.1.
