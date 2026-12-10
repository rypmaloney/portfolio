/* AI scoring evals: a set of sample responses, scored by three people and by the
   model in three runs, then judged against how often two people agree.
   Ported from the canvas piece (design/pieces/evals-chart/evals.html); the markup in
   charts/evals.svg is its finished state (t = 17). All scores are sample values. */
Charts.define('evals', function (svg, api) {
  'use strict';
  var R = 12, MX = [500, 560, 620], AX0 = 730, AX1 = 1080, D = 0.8;
  var ax = function (v) { return AX0 + v * (AX1 - AX0); };

  // the sample grid, drawn in the same order as the piece so seed 11 gives the same values
  var r0 = api.rnd(11), clamp = function (v) { return Math.max(0, Math.min(2, v)); };
  var rows = [];
  for (var i = 0; i < R; i++) {
    var L = Math.floor(r0() * 3);
    var h = [0, 1, 2].map(function () { return r0() < 0.78 ? L : clamp(L + (r0() < 0.5 ? -1 : 1)); });
    var c = h.slice().sort()[1];
    var m = [0, 1, 2].map(function () { return r0() < 0.68 ? c : clamp(c + (r0() < 0.68 ? -1 : 1)); });
    rows.push({ h: h, c: c, m: m, w: [0.5 + r0() * 0.5, 0.3 + r0() * 0.6] });
  }

  // the elements that change, all in the markup
  var dyn = svg.querySelector('.dyn');
  var rowEls = svg.querySelectorAll('.dyn .r');
  var els = [];
  for (var r = 0; r < R; r++) {
    var g = rowEls[r];
    els.push({ h: g.querySelectorAll('.h'), a: g.querySelector('.a'), m: g.querySelectorAll('.m'), f: g.querySelectorAll('.f') });
  }
  var runEls = svg.querySelectorAll('.dyn .run');
  var runs = [];
  for (var j = 0; j < 3; j++) {
    var e = runEls[j];
    runs.push({ g: e.querySelector('.res'), line: e.querySelector('line'), dot: e.querySelector('.rd'), lean: e.querySelector('.ld') });
  }

  function show(node, on) { api.set(node, 'visibility', on ? 'visible' : 'hidden'); }

  function frame(t) {
    // The piece meant to fade its whole moving layer from 17.6 s; its canvas code resets the
    // alpha after the first gauge, so only row 1's box faded there. This fades the layer.
    var fade = t > 17.6 ? Math.max(0, 1 - (t - 17.6) / 0.9) : 1;
    api.set(dyn, 'opacity', fade === 1 ? '1' : fade.toFixed(3));
    var done = [0, 0, 0], hit = [0, 0, 0], lean = [0, 0, 0];
    for (var r = 0; r < R; r++) {
      var o = rows[r], el = els[r];
      for (var j = 0; j < 3; j++) api.set(el.h[j], 'class', t > 0.1 + j * 0.1 + r * 0.04 ? 'q h on' : 'q h');
      api.set(el.a, 'class', t > 0.9 + r * 0.03 ? 'q a on' : 'q a');
      for (j = 0; j < 3; j++) {
        var dt = t - (1.6 + j * 3.4 + r * 0.24), fly = dt > 0 && dt < D;
        if (fly) api.set(el.f[j], 'x', (58 + (MX[j] - 19 - 58) * dt / D - 3.5).toFixed(2));
        show(el.f[j], fly);
        var ok = dt >= D;
        api.set(el.m[j], 'class', ok ? 'q m on' : 'q m');
        if (ok) { done[j]++; if (o.m[j] === o.c) hit[j]++; lean[j] += o.m[j] - o.c; }
      }
    }
    for (j = 0; j < 3; j++) {
      var u = runs[j];
      show(u.g, done[j] > 0);
      if (!done[j]) continue;
      var x = ax(hit[j] / done[j]).toFixed(2);
      api.set(u.line, 'x2', x);
      api.set(u.dot, 'cx', x);
      api.set(u.lean, 'cx', (920 + (lean[j] / done[j]) * 260).toFixed(2));
    }
  }

  return { period: 19, start: 1.3, still: 17, frame: frame };
});
