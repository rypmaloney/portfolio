/* Fishtank Student, the system at one moment.
   Port of the canvas piece (design/pieces/student-chart/system.html), same geometry and timing.
   The markup in charts/student.svg holds the frame at t = 8.2 and every element that moves.
   Each class row is a <g class="cl"> whose children are, in order:
     curriculum token, task token, roster token, task copy, 3 assign jobs,
     8 × (card, writing lines, score mark, 4 live dots, scoring job, grade job),
     teacher dot. */
Charts.define('student', function (svg, api) {
  'use strict';
  var P = 14, ROWS = [150, 230, 310, 390], NK = 8, TRACK = 502, CH = 900;
  var SRC = [258, 286, 314, 342], OUT = { llm: 150, gc: 330, cv: 380 };
  var V = 440, V2 = 560;

  function plen(pts) {
    var s = 0;
    for (var i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return s;
  }
  function along(pts, dist) {
    for (var i = 1; i < pts.length; i++) {
      var dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dy);
      if (dist <= l) return [pts[i - 1][0] + dx * dist / l, pts[i - 1][1] + dy * dist / l];
      dist -= l;
    }
    return null;
  }
  function r2(v) { return Math.round(v * 100) / 100; }

  var set = api.set;
  function show(n, on) { set(n, 'visibility', on ? 'visible' : 'hidden'); return on; }
  // a disc (circle) or a job (7 × 7 square centred on the point); p may be null
  function disc(n, p) { if (show(n, !!p)) { set(n, 'cx', r2(p[0])); set(n, 'cy', r2(p[1])); } }
  function job(n, p) { if (show(n, !!p)) { set(n, 'x', r2(p[0] - 3.5)); set(n, 'y', r2(p[1] - 3.5)); } }
  function alpha(n, a, fill, stroke) {
    if (fill) set(n, 'fill-opacity', a);
    if (stroke) set(n, 'stroke-opacity', a);
  }

  var groups = svg.querySelectorAll('.cl');
  var rows = [];
  for (var i = 0; i < ROWS.length; i++) {
    var y = ROWS[i], ch = groups[i].children, r = api.rnd(7 + i * 31), c = 7;
    var jA = [[303, y], [290, y], [290, TRACK], [420, TRACK], [420, y], [436, y]];
    var row = {
      y: y,
      tokC: ch[0], tokT: ch[1], tokR: ch[2], task: ch[3], jobs: [ch[4], ch[5], ch[6]],
      pC: [[150, 96], [262, 96]],
      pT: [[270, 104], [270, y], [303, y]],
      pR: [[172, SRC[i]], [207, 300], [245, 300], [245, y], [303, y]],
      pJ: [jA,
        [[303, y], [290, y], [290, TRACK], [CH, TRACK], [CH, OUT.gc], [948, OUT.gc]],
        [[303, y], [290, y], [290, TRACK], [CH, TRACK], [CH, OUT.cv], [948, OUT.cv]]],
      tA: 1.6 + plen(jA) / V,
      cells: []
    };
    var out = i === 1 ? OUT.cv : OUT.gc;
    for (var k = 0; k < NK; k++) {
      var x = 440 + k * 44;
      var d = r() * 1.2, dur = 2.5 + r() * 1.3, ph = r() * 0.35, w = [0.9, 0.6 + r() * 0.35, 0.8, 0.3 + r() * 0.5];
      var born = row.tA + k * 0.08, tw = Math.max(3.0, born) + d, ts = tw + dur + 0.3;
      var ai = [[x + 17, y + 20], [x + 17, TRACK], [CH, TRACK], [CH, OUT.llm], [948, OUT.llm]], aiLen = plen(ai);
      row.cells.push({
        x: x, w: w, born: born, tw: tw, dur: dur, ph: ph, ts: ts,
        ai: ai, aiBack: ai.slice().reverse(), aiLen: aiLen, scoredAt: ts + 2 * aiLen / V2,
        tg: 10.4 + k * 0.12,
        gp: [[840, y], [840, TRACK], [CH, TRACK], [CH, out], [948, out]],
        card: ch[c], lines: ch[c + 1], sc: ch[c + 2], dots: [ch[c + 3], ch[c + 4], ch[c + 5], ch[c + 6]],
        jAi: ch[c + 7], jGr: ch[c + 8]
      });
      c += 9;
    }
    row.teach = ch[c];
    rows.push(row);
  }

  function classAt(row, t) {
    var y = row.y, fade = t > 12.6 ? Math.max(0, 1 - (t - 12.6) / 0.8) : 1;
    disc(row.tokC, along(row.pC, t * 150));
    disc(row.tokT, t > 0.8 ? along(row.pT, (t - 0.8) * 420) : null);
    disc(row.tokR, t > 0.2 ? along(row.pR, (t - 0.2) * 260) : null);
    if (show(row.task, t > 1.5 && fade > 0)) alpha(row.task, fade, 1, 1);
    for (var j = 0; j < 3; j++) {
      var t0 = 1.6 + j * 0.12;
      job(row.jobs[j], t > t0 ? along(row.pJ[j], (t - t0) * V) : null);
    }
    for (var k = 0; k < NK; k++) {
      var c = row.cells[k], on = t >= c.born && fade > 0;
      if (!show(c.card, on)) {
        show(c.lines, false); show(c.sc, false); show(c.jAi, false); show(c.jGr, false);
        for (var n = 0; n < 4; n++) show(c.dots[n], false);
        continue;
      }
      var x = c.x, prog = api.clamp((t - c.tw) / c.dur, 0, 1);
      var graded = t > c.tg, scored = t > c.scoredAt;
      set(c.card, 'class', graded ? 'ci' : t > c.ts ? 'cb' : 'cp');
      alpha(c.card, fade, 1, 1);
      var dd = '';
      for (var l = 0; l < 4; l++) {
        var lp = api.clamp(prog * 4 - l, 0, 1);
        if (lp > 0) dd += 'M' + (x + 5) + ' ' + (y - 11 + l * 7.5) + 'H' + r2(x + 5 + 24 * c.w[l] * lp);
      }
      if (show(c.lines, dd !== '')) {
        set(c.lines, 'd', dd);
        set(c.lines, 'class', graded ? 'lp' : 'lk');
        alpha(c.lines, fade, 0, 1);
      }
      if (show(c.sc, scored && !graded)) alpha(c.sc, fade, 1, 0);
      var writing = prog > 0 && prog < 1;
      for (n = 0; n < 4; n++) {
        var lx = writing ? x + 17 + ((t - c.tw + c.ph + n * 0.34) % 1.36) * 330 : 1e9;
        disc(c.dots[n], lx < 829 ? [lx, y - 27] : null);
      }
      var dist = (t - c.ts) * V2;
      job(c.jAi, t > c.ts ? (dist < c.aiLen ? along(c.ai, dist) : along(c.aiBack, dist - c.aiLen)) : null);
      job(c.jGr, graded ? along(c.gp, (t - c.tg) * V) : null);
    }
    if (show(row.teach, (t > 3 && t < 9) || (t > 10.2 && t < 11.6))) set(row.teach, 'class', t > 10 ? 'dr' : 'dk');
  }

  return {
    period: P,
    // the piece's own resting frame, which the markup also shows
    start: 8.2,
    still: 8.2,
    frame: function (t) {
      for (var i = 0; i < rows.length; i++) classAt(rows[i], (t + i * P / rows.length) % P);
    }
  };
});
