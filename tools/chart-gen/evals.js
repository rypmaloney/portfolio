// Generates <repo>/charts/evals.svg: the canvas piece's frame at t = 17.
const fs = require('fs');
function rnd(seed) { // copy of api.rnd in js/charts.js
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0; let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const R = 12, rowY = r => 96 + r * 27, HX = [135, 195, 255], CX = 325, MX = [500, 560, 620], AX0 = 730, AX1 = 1080;
const ax = v => AX0 + v * (AX1 - AX0);
const r0 = rnd(11), clamp = v => Math.max(0, Math.min(2, v));
const rows = Array.from({ length: R }, () => {
  const L = Math.floor(r0() * 3), h = [0, 1, 2].map(() => r0() < 0.78 ? L : clamp(L + (r0() < 0.5 ? -1 : 1)));
  const c = h.slice().sort()[1], m = [0, 1, 2].map(() => r0() < 0.68 ? c : clamp(c + (r0() < 0.68 ? -1 : 1)));
  return { h, c, m, w: [0.5 + r0() * 0.5, 0.3 + r0() * 0.6] };
});
let hp = 0, hn = 0; rows.forEach(o => [[0, 1], [0, 2], [1, 2]].forEach(([a, b]) => { hn++; if (o.h[a] === o.h[b]) hp++; }));
const HUMAN = hp / hn;
const n = v => +v.toFixed(2);
const out = [];
const T = (s, x, y, cls) => out.push(`<text x="${n(x)}" y="${n(y)}"${cls ? ` class="${cls}"` : ''}>${s}</text>`);
const L = (x1, y1, x2, y2, cls) => out.push(`<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" class="${cls}"/>`);

out.push('<svg class="ch" id="ch-evals" viewBox="0 0 1110 460" role="img" aria-labelledby="ch-evals-t ch-evals-d" xmlns="http://www.w3.org/2000/svg">');
out.push('<title id="ch-evals-t">AI scoring evals, one eval run</title>');
out.push('<desc id="ch-evals-d">A set of student responses is scored by three people, who then agree a score. The model scores the same set in three repeated runs. On the right, the model\'s agreement with people is plotted against how often two people agree with each other. Scores shown are sample values, not results.</desc>');
out.push(`<style>
#ch-evals text{fill:var(--ink);font:400 15px var(--serif)}
#ch-evals .s{font:700 16px var(--slab)}
#ch-evals .c{text-anchor:middle}
#ch-evals .e{text-anchor:end}
#ch-evals line,#ch-evals .box{fill:none;stroke:var(--ink);stroke-width:1}
#ch-evals .hd{stroke-width:1.5}
#ch-evals .o5{stroke-opacity:.5}
#ch-evals .o6{stroke-opacity:.6}
#ch-evals .o8{stroke-opacity:.8}
#ch-evals .o35{stroke-opacity:.35}
#ch-evals .bar{stroke-width:3}
#ch-evals .dash{stroke-dasharray:4 5}
#ch-evals .box{stroke-width:1.2}
#ch-evals .w{stroke-width:1.5}
#ch-evals .q{fill:none;stroke:var(--ink);stroke-width:1;stroke-opacity:.55}
#ch-evals .q.on{stroke-opacity:1}
#ch-evals .h.on{fill:var(--ink)}
#ch-evals .a.on{fill:var(--c-blue)}
#ch-evals .m.on{fill:var(--c-red)}
#ch-evals .f{fill:var(--c-red)}
#ch-evals .rd,#ch-evals .ld{fill:var(--c-red);stroke:var(--ink);stroke-width:1.5}
#ch-evals .mk circle{fill:var(--ink)}
#ch-evals .mk text{fill:var(--paper);font:700 13px var(--slab)}
</style>`);

// statics: the canvas piece's statics(), in its order
out.push('<g class="st">');
[['Set', 20, 90], ['Three people score it', 110, 360], ['The model scores it', 400, 650], ['Judged against people', 700, 1100]].forEach(([s, a, z]) => { T(s, a, 26, 's'); L(a, 36, z, 36, 'hd'); });
['A', 'B', 'C'].forEach((s, j) => T(s, HX[j], 68, 'c')); T('Agreed', CX, 68, 'c');
MX.forEach((x, j) => T('Run ' + (j + 1), x, 68, 'c'));
T('Not yet, almost, got it', 110, 424);
L(420, 84, 420, 404, 'o5'); L(450, 84, 450, 404, 'o5');
T('details removed, versions pinned', 435, 446, 'c');
T('Exact agreement', 700, 68);
L(AX0, 132, AX1, 132, 'o6');
[0, 0.5, 1].forEach(v => { L(ax(v), 128, ax(v), 136, 'o6'); T(v * 100 + '%', ax(v), 154, 'c'); });
L(ax(HUMAN), 100, ax(HUMAN), 132, 'bar');
T('two people', ax(HUMAN), 92, 'c'); L(ax(HUMAN), 136, ax(HUMAN), 262, 'o5 dash');
T('Lean', 700, 316); L(790, 340, 1050, 340, 'o6'); L(920, 334, 920, 346, 'o8');
T('harsher', 790, 364); T('easier', 1050, 364, 'e');
T('Sample scores, not results', 1100, 446, 'e');
out.push('<g class="mk">');
[[372, 26], [300, 441], [662, 26], [570, 441]].forEach(([x, y], i) => { out.push(`<circle cx="${x}" cy="${y}" r="10.5"/>`); T(i + 1, x, y + 4.5, 'c'); });
out.push('</g></g>');

// the moving layer, at its finished state
out.push('<g class="dyn">');
const gauge = (x, y, v, role) => { for (let k = 0; k < 3; k++) { const gx = x - 19 + k * 13; out.push(`<rect x="${gx}" y="${y - 5}" width="10" height="10" class="${k === v ? 'q ' + role + ' on' : 'q'}"/>`); } };
const done = [0, 0, 0], hit = [0, 0, 0], lean = [0, 0, 0];
rows.forEach((o, r) => {
  const y = rowY(r);
  out.push('<g class="r">');
  out.push(`<rect x="24" y="${y - 10}" width="34" height="20" class="box"/>`);
  o.w.forEach((w, j) => L(29, y - 4 + j * 7, 29 + 24 * w, y - 4 + j * 7, 'w'));
  HX.forEach((x, j) => gauge(x, y, o.h[j], 'h'));
  gauge(CX, y, o.c, 'a');
  MX.forEach((x, j) => {
    out.push(`<rect x="0" y="${y - 3.5}" width="7" height="7" class="f" visibility="hidden"/>`);
    gauge(x, y, o.m[j], 'm');
    done[j]++; if (o.m[j] === o.c) hit[j]++; lean[j] += o.m[j] - o.c;
  });
  out.push('</g>');
});
MX.forEach((_, j) => {
  const y = 190 + j * 28, v = ax(hit[j] / done[j]);
  out.push('<g class="run">'); T('Run ' + (j + 1), 716, y + 5, 'e');
  out.push('<g class="res" visibility="visible">');
  L(AX0, y, v, y, 'o35');
  out.push(`<circle cx="${n(v)}" cy="${y}" r="6" class="rd"/>`);
  out.push(`<circle cx="${n(920 + (lean[j] / done[j]) * 260)}" cy="340" r="5" class="ld"/>`);
  out.push('</g></g>');
});
out.push('</g>');
out.push('</svg>');
fs.writeFileSync(require('path').join(__dirname, '..', '..') + '/charts/evals.svg', out.join('\n') + '\n');
console.log({ HUMAN, hit, lean, done, rows: rows.map(o => o.h.join('') + '|' + o.c + '|' + o.m.join('')) });
