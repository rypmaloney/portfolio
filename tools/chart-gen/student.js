// Writes <repo>/charts/student.svg: the static drawing of the canvas piece,
// plus every moving element, set to the frame the module draws at t = T.
const fs = require('fs'), vm = require('vm');
const T = +(process.argv[2] || 8.2);
const OUTFILE = process.argv[3] || require('path').join(__dirname, '..', '..') + '/charts/student.svg';
const LABEL = 'Four classes at different stages at once. Curriculum and rosters come in on the left. Each lesson task is copied per class, then per student. Students write, their work is saved and mirrored to the teacher live, background jobs carry work to a model for scoring and grades out to Google Classroom and Canvas.';

const ROWS = [150, 230, 310, 390], NK = 8, TRACK = 502, CH = 900;
const SRC = [258, 286, 314, 342], OUT = { llm: 150, gc: 330, cv: 380 };
const f = v => String(Math.round(v * 100) / 100);
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const L = [];

function attrs(a) { return Object.entries(a).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => ` ${k}="${esc(String(v))}"`).join(''); }
function text(s, x, y, cls, anchor) { L.push(`<text class="${cls}" x="${f(x)}" y="${f(y)}"${anchor ? ` text-anchor="${anchor}"` : ''}>${esc(s)}</text>`); }
function rail(pts, a) {
  const cls = { 0.45: 'rl r45', 0.5: 'rl r50', 0.12: 'rl r12' }[a] || 'rl';
  if (pts.length === 2) L.push(`<line class="${cls}" x1="${f(pts[0][0])}" y1="${f(pts[0][1])}" x2="${f(pts[1][0])}" y2="${f(pts[1][1])}"/>`);
  else L.push(`<polyline class="${cls}" points="${pts.map(p => f(p[0]) + ',' + f(p[1])).join(' ')}"/>`);
}
function sq(x, y, s, cls) { L.push(`<rect class="${cls}" x="${f(x)}" y="${f(y)}" width="${f(s)}" height="${f(s)}"/>`); }
function disc(x, y, r, cls) { L.push(`<circle class="${cls}" cx="${f(x)}" cy="${f(y)}" r="${f(r)}"/>`); }

// ---- statics, in the piece's drawing order
L.push('<g class="st">');
[['In', 20, 200], ['Build', 250, 400], ['Class in session', 440, 860], ['Out', 900, 1100]].forEach(([s, a, z]) => {
  text(s, a, 26, 'hd'); L.push(`<line class="hr" x1="${a}" y1="36" x2="${z}" y2="36"/>`);
});
text('Fishtank curriculum', 20, 58, 'tx');
const lv = [[24, 1, 12], [58, 2, 10], [96, 4, 8], [138, 8, 6]];
lv.forEach(([x, n, sz], d) => {
  for (let j = 0; j < n; j++) {
    const y = 96 + (j - (n - 1) / 2) * (56 / n) * (n > 1 ? 1 : 0);
    sq(x, y - sz / 2, sz, d % 2 ? 'qo' : 'qk');
    if (d < 3) { const [x2, n2] = lv[d + 1]; for (const c of [2 * j, 2 * j + 1]) rail([[x + sz, y], [x2, 96 + (c - (n2 - 1) / 2) * (56 / n2)]], 0.45); }
  }
});
text('subject, course, unit, lesson', 20, 150, 'tx');
rail([[150, 96], [262, 96]]);
text('Lesson task, built from 16 question types', 250, 76, 'tx'); sq(262, 88, 16, 'qr');
for (let k = 0; k < 16; k++) sq(288 + (k % 8) * 9, 88 + Math.floor(k / 8) * 9, 6, k % 3 ? 'qo' : 'qk');
text('copied per class', 284, 130, 'tx');
text('Rosters and sign-on', 20, 234, 'tx');
['Google Classroom', 'Clever', 'Canvas', 'District sign-on'].forEach((s, j) => { disc(28, SRC[j], 5, 'db'); text(s, 42, SRC[j] + 5, 'tx'); rail([[172, SRC[j]], [207, 300]]); });
disc(215, 300, 8, 'dp'); text('one user', 215, 328, 'tx', 'middle');
ROWS.forEach((y, i) => {
  rail([[270, 104], [270, y], [303, y]]); rail([[223, 300], [245, 300], [245, y], [303, y]]);
  text('Class ' + 'ABCD'[i], 324, y + 5, 'tx');
  rail([[440, y - 27], [829, y - 27]]); rail([[290, y], [290, TRACK]], 0.12);
  disc(840, y, 11, 'dp');
});
text('Students writing, autosaved', 440, 112, 'tx'); text('Teacher, live', 840, 112, 'tx', 'middle');
rail([[250, TRACK], [CH, TRACK]], 0.5);
for (let k = 0; k < 30; k++) { const x = 262 + k * 19; rail([[x, TRACK - 4], [x, TRACK + 4]], 0.5); }
text('Background jobs, 30 kinds', 250, 532, 'tx'); text('Sample: 4 classes of 8 students', CH - 10, 532, 'tx', 'end');
rail([[CH, OUT.llm], [CH, TRACK]]);
[['llm', 'Model scores it'], ['gc', 'Google Classroom'], ['cv', 'Canvas']].forEach(([k, s]) => { rail([[CH, OUT[k]], [948, OUT[k]]]); disc(960, OUT[k], 10, 'dp'); text(s, 978, OUT[k] + 5, 'tx'); });
L.push('</g>');
// hard-problem marks; the notes below the chart carry the same numbers
L.push('<g class="mk">');
[[270, 128], [245, 266], [290, TRACK], [CH, 205]].forEach(([x, y], n) => { disc(x, y, 10.5, 'dk'); text(String(n + 1), x, y + 4.5, 'nm', 'middle'); });
L.push('</g>');

// ---- moving elements: one group per class row, skeleton nodes in drawing order
function node(tag, a) { return { tag, s: a, a: Object.assign({}, a), children: [] }; }
const groups = ROWS.map((y) => {
  const g = node('g', { class: 'cl' }), ch = g.children;
  ch.push(node('circle', { class: 'dk', r: 4 }), node('circle', { class: 'dk', r: 4 }), node('circle', { class: 'db', r: 3 }));
  ch.push(node('rect', { class: 'qr', x: 303, y: y - 7, width: 14, height: 14 }));
  for (let j = 0; j < 3; j++) ch.push(node('rect', { class: 'jb', width: 7, height: 7 }));
  for (let k = 0; k < NK; k++) {
    const x = 440 + k * 44;
    ch.push(node('rect', { class: 'cp', x, y: y - 20, width: 34, height: 40 }));
    ch.push(node('path', { class: 'lk' }));
    ch.push(node('rect', { class: 'jb', x: x + 25, y: y + 11, width: 6, height: 6 }));
    for (let n = 0; n < 4; n++) ch.push(node('circle', { class: 'dk', cy: y - 27, r: 1.8 }));
    ch.push(node('rect', { class: 'jb', width: 7, height: 7 }), node('rect', { class: 'jb', width: 7, height: 7 }));
  }
  ch.push(node('circle', { class: 'dk', cx: 840, cy: y, r: 5 }));
  return g;
});

// run the module against the skeleton
let def;
const api = {
  rnd(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; },
  clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
  set(n, k, v) { n.a[k] = v; }
};
vm.runInNewContext(fs.readFileSync(require('path').join(__dirname, '..', '..') + '/js/chart-student.js', 'utf8'), { Charts: { define(n, d) { def = d; } }, Math });
const mod = def({ querySelectorAll: () => groups }, api);
mod.frame(((T % mod.period) + mod.period) % mod.period);

function ser(n) {
  // hidden elements keep their skeleton attributes only
  const a = n.a.visibility === 'hidden' ? Object.assign({}, n.s, { visibility: 'hidden' }) : Object.assign({}, n.a);
  if (a.visibility === 'visible') delete a.visibility;
  for (const k of ['fill-opacity', 'stroke-opacity']) if (a[k] === 1) delete a[k];
  if (n.tag === 'path' && a.d === undefined) a.d = '';
  if (!n.children.length) return `<${n.tag}${attrs(a)}/>`;
  return `<${n.tag}${attrs(a)}>\n${n.children.map(ser).join('\n')}\n</${n.tag}>`;
}
groups.forEach(g => L.push(ser(g)));

const style = `<style>
#ch-student .tx{font:400 15px var(--serif);fill:var(--ink)}
#ch-student .hd{font:700 16px var(--slab);fill:var(--ink)}
#ch-student .nm{font:700 13px var(--slab);fill:var(--paper)}
#ch-student .hr{stroke:var(--ink);stroke-width:1.5}
#ch-student .rl{fill:none;stroke:var(--ink);stroke-width:1;stroke-opacity:.22}
#ch-student .r45{stroke-opacity:.45}
#ch-student .r50{stroke-opacity:.5}
#ch-student .r12{stroke-opacity:.12}
#ch-student .qk,#ch-student .qo,#ch-student .qr,#ch-student .cp,#ch-student .cb,#ch-student .ci{stroke:var(--ink);stroke-width:1.2}
#ch-student .qk,#ch-student .dk,#ch-student .ci{fill:var(--ink)}
#ch-student .qo{fill:none}
#ch-student .qr,#ch-student .jb,#ch-student .dr{fill:var(--c-red)}
#ch-student .db,#ch-student .dp{stroke:var(--ink);stroke-width:1.5}
#ch-student .db,#ch-student .cb{fill:var(--c-blue)}
#ch-student .dp,#ch-student .cp{fill:var(--paper)}
#ch-student .lk,#ch-student .lp{fill:none;stroke-width:1.6}
#ch-student .lk{stroke:var(--ink)}
#ch-student .lp{stroke:var(--paper)}
</style>`;

const svg = `<svg class="ch" id="ch-student" viewBox="0 0 1110 550" role="img" aria-labelledby="ch-student-t ch-student-d" xmlns="http://www.w3.org/2000/svg">
<title id="ch-student-t">Fishtank Student, the system at one moment</title>
<desc id="ch-student-d">${esc(LABEL)}</desc>
${style}
${L.join('\n')}
</svg>
`;
fs.writeFileSync(OUTFILE, svg);
console.log('wrote', OUTFILE, svg.length, 'bytes, t =', T);
