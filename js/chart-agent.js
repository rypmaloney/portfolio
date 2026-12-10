/* AI research agent chart: stage 1, data goes in; stage 2, a question goes round the loop.
   A port of the canvas piece (design/pieces/agent-chart/agent.html). It keeps the piece's
   schedule (QS, SEGS and the timings), so frame(t) shows what the piece shows at t.
   The markup holds the drawing at t = 10.3; this script only moves and shows things. */
Charts.define('agent', function (svg, api) {
  'use strict';
  var set = api.set;
  var DX = 130, DY = 310, NCOL = 27, NROW = 6, SRC = [70, 98, 126, 154];

  function cellXY(c, r) { return [DX + c * 10 + 4, DY + r * 10 + 4]; }
  function along(pts, dist) {
    if (dist < 0) return null;
    for (var i = 1; i < pts.length; i++) {
      var dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.sqrt(dx * dx + dy * dy);
      if (l === 0) continue;
      if (dist <= l) return [pts[i - 1][0] + dx * dist / l, pts[i - 1][1] + dy * dist / l];
      dist -= l;
    }
    return null;
  }
  function plen(pts) {
    var s = 0;
    for (var i = 1; i < pts.length; i++) s += Math.sqrt(Math.pow(pts[i][0] - pts[i - 1][0], 2) + Math.pow(pts[i][1] - pts[i - 1][1], 2));
    return s;
  }
  function arc(cx, cy, a0, a1) {
    var o = [];
    for (var i = 1; i <= 14; i++) { var a = (a0 + (a1 - a0) * i / 14) * Math.PI / 180; o.push([cx + 60 * Math.cos(a), cy + 60 * Math.sin(a)]); }
    return o;
  }

  // the loop: a rounded track, travelled anticlockwise from the entry at the top
  var TRACK = [[720, 110], [620, 110]].concat(arc(620, 170, -90, -180), [[560, 290]], arc(620, 290, 180, 90),
    [[820, 350]], arc(820, 290, 90, 0), [[880, 170]], arc(820, 170, 0, -90), [[720, 110]]);
  var TL = plen(TRACK), ST = { plan: 70, search: 254.25, read: 508.5, enough: 762.75 }, VT = 420, VS = 520, SD = 2.5;
  function trackAt(s) { return along(TRACK, ((s % TL) + TL) % TL) || TRACK[0]; }

  // the schedule: a fixed run of sample questions (the piece's, unchanged)
  var QS = [3, 1, 5, 2], SEGS = [], TOTAL = 0;
  (function () {
    var t = 0, r = api.rnd(41);
    function push(o, d) { o.t0 = t; o.t1 = t + d; SEGS.push(o); t += d; }
    QS.forEach(function (R, qi) {
      var s = 0, ev = 0;
      function mv(to, rd) { var d = ((to - s) % TL + TL) % TL; push({ k: 'move', qi: qi, round: rd, ev: ev, s0: s, s1: s + d }, d / VT); s = to; }
      push({ k: 'enter', qi: qi, round: 1, ev: ev }, 0.4);
      for (var rd = 1; rd <= R; rd++) {
        mv(ST.plan, rd); push({ k: 'plan', qi: qi, round: rd, ev: ev }, 0.4);
        mv(ST.search, rd);
        var n = 2 + Math.floor(r() * 7), pips = [];
        for (var i = 0; i < n; i++) pips.push([Math.floor(r() * NCOL), Math.floor(r() * NROW)]);
        push({ k: 'search', qi: qi, round: rd, ev: ev, pips: pips }, SD);
        mv(ST.read, rd); ev += n; push({ k: 'read', qi: qi, round: rd, ev: ev }, 0.5);
        mv(ST.enough, rd); push({ k: 'enough', qi: qi, round: rd, ev: ev, last: rd === R }, 0.4);
      }
      push({ k: 'exit', qi: qi, round: R, ev: ev }, 0.3); push({ k: 'answer', qi: qi, round: R, ev: ev }, 1.0);
      push({ k: 'hold', qi: qi, round: R, ev: ev }, 1.6); push({ k: 'gap', qi: qi, round: R, ev: ev }, 0.7);
    });
    TOTAL = t;
  })();
  function segAt(t) {
    var lo = 0, hi = SEGS.length - 1;
    while (lo < hi) { var m = (lo + hi + 1) >> 1; if (SEGS[m].t0 <= t) lo = m; else hi = m - 1; }
    return t < SEGS[lo].t1 ? SEGS[lo] : SEGS[0];
  }

  function q(sel) { return svg.querySelector(sel); }
  function qa(sel) { return svg.querySelectorAll(sel); }
  function show(n, on) { set(n, 'visibility', on ? 'visible' : 'hidden'); }

  // every search's passages in the database, one cell each (made once, then kept in the markup)
  var cellsG = q('.cells'), cellEls = cellsG.querySelectorAll('rect'), PIPS = [];
  SEGS.forEach(function (s) {
    if (s.k !== 'search') return;
    s.pips.forEach(function (cr, i) {
      var xy = cellXY(cr[0], cr[1]), path = [[546, 230], [470, 230], [470, 340], [xy[0], 340], xy];
      var el = cellEls[PIPS.length] || api.el('rect', { 'class': 'cell', width: 8, height: 8, x: xy[0] - 4, y: xy[1] - 4, visibility: 'hidden' }, cellsG);
      PIPS.push({ s: s, i: i, path: path, back: path.slice().reverse(), L: plen(path), el: el });
    });
  });
  var pipEls = qa('.pips rect');

  // stations sit on the track
  var stEls = qa('.stns circle'), STN = ['plan', 'search', 'read', 'enough'];
  STN.forEach(function (k, i) { var p = trackAt(ST[k]); set(stEls[i], 'cx', +p[0].toFixed(2)); set(stEls[i], 'cy', +p[1].toFixed(2)); });

  var lp = q('.lp'), rnd = q('.rnd'), evn = q('.evn'), evEls = qa('.evs rect'), qd = q('.q');
  var ansG = q('.ans-g'), alEls = qa('.ans-g line'), rsEls = qa('.ans-g .rs');
  var rndText = rnd.textContent, evText = evn.textContent;

  // stage 1: a document every 2.2 s, from each source in turn, split into three passages
  var EVERY = 2.2, LAST = Math.floor((TOTAL - 1e-9) / EVERY);
  var DOCP = SRC.map(function (y) { return [[172, y], [207, 112], [222, 112]]; });
  var PASS = [];
  for (var kk = 0; kk <= LAST; kk++) {
    var r = api.rnd(kk * 31 + 3), ps = [];
    for (var i = 0; i < 3; i++) {
      var xy = cellXY(Math.floor(r() * NCOL), Math.floor(r() * NROW)), path = [[302, 112], [340, 112], [340, DY - 8], [xy[0], DY - 8], xy];
      ps.push({ path: path, L: plen(path), x: xy[0] - 4, y: xy[1] - 4 });
    }
    PASS.push(ps);
  }
  var SLOTS = Array.prototype.map.call(qa('.s1 > g'), function (g) {
    var rects = g.querySelectorAll('rect');
    return { disc: g.querySelector('circle'), mv: [rects[0], rects[2], rects[4]], fd: [rects[1], rects[3], rects[5]] };
  });
  var live = [];

  function stage1(t) {
    // documents with 0 <= age < 4.4 s, as the piece draws (k - 1 and k); near t = 0 the last
    // documents of the previous loop finish, so the loop has no seam
    live.length = 0;
    var k = Math.floor(t / EVERY);
    for (var kk = LAST - 1; kk <= LAST; kk++) { var a = t + TOTAL - kk * EVERY; if (a < 2 * EVERY) live.push(kk, a); }
    for (kk = k - 1; kk <= k; kk++) if (kk >= 0) live.push(kk, t - kk * EVERY);
    for (var n = 0; n < SLOTS.length; n++) {
      var sl = SLOTS[n], used = n * 2 < live.length;
      var id = used ? live[n * 2] : 0, tt = used ? live[n * 2 + 1] : -1;
      var p = used ? along(DOCP[id % 4], tt * 220) : null;
      show(sl.disc, p);
      if (p) { set(sl.disc, 'cx', +p[0].toFixed(2)); set(sl.disc, 'cy', +p[1].toFixed(2)); }
      for (var i = 0; i < 3; i++) {
        var P = used ? PASS[id][i] : null, d = (tt - 0.5 - i * 0.18) * 300, pp = P ? along(P.path, d) : null;
        show(sl.mv[i], pp);
        if (pp) { set(sl.mv[i], 'x', +(pp[0] - 4).toFixed(2)); set(sl.mv[i], 'y', +(pp[1] - 4).toFixed(2)); }
        var fading = P && !pp && d > P.L && d < P.L + 240;
        show(sl.fd[i], fading);
        if (fading) { set(sl.fd[i], 'x', P.x); set(sl.fd[i], 'y', P.y); set(sl.fd[i], 'opacity', +(1 - (d - P.L) / 240).toFixed(3)); }
      }
    }
  }

  function loop(t) {
    var seg = segAt(t), qi = seg.qi, i, j;
    var fade = seg.k === 'gap' ? 1 - (t - seg.t0) / 0.7 : 1;
    // the piece fades each shape on its own (globalAlpha), not the layer as one
    set(lp, 'style', fade < 1 ? '--f:' + fade.toFixed(3) : '');
    // database cells this question has reached, and the searches in flight
    var m = 0;
    for (i = 0; i < PIPS.length; i++) {
      var P = PIPS[i], s = P.s, on = false;
      if (s.qi === qi && s.t0 <= t) {
        var d = (t - s.t0 - P.i * 0.07) * VS;
        on = d >= P.L;
        if (s === seg && d > 0 && d < 2 * P.L && m < pipEls.length) {
          var p = d < P.L ? along(P.path, d) : along(P.back, d - P.L);
          if (p) { var e = pipEls[m++]; show(e, true); set(e, 'x', +(p[0] - 3.5).toFixed(2)); set(e, 'y', +(p[1] - 3.5).toFixed(2)); }
        }
      }
      show(P.el, on);
    }
    for (; m < pipEls.length; m++) show(pipEls[m], false);
    // stations
    for (i = 0; i < 4; i++) set(stEls[i], 'class', seg.k === STN[i] ? 'st on' : 'st');
    // round counter and what has been found so far
    show(rnd, seg.k !== 'gap');
    var rt = 'Round ' + seg.round + ' of up to 6';
    if (rt !== rndText) { rnd.textContent = rt; rndText = rt; }
    show(evn, seg.ev);
    if (seg.ev) { var et = seg.ev + ' passages found'; if (et !== evText) { evn.textContent = et; evText = et; } }
    var ev = Math.min(24, seg.ev);
    for (i = 0; i < evEls.length; i++) show(evEls[i], i < ev);
    // the question itself
    var qp = null;
    if (seg.k === 'enter') qp = [720, 76 + 34 * (t - seg.t0) / 0.4];
    else if (seg.k === 'move') qp = trackAt(seg.s0 + (seg.s1 - seg.s0) * (t - seg.t0) / (seg.t1 - seg.t0));
    else if (ST[seg.k] != null) qp = trackAt(ST[seg.k]);
    else if (seg.k === 'exit') qp = [880 + 82 * (t - seg.t0) / 0.3, 230];
    show(qd, qp);
    if (qp) { set(qd, 'cx', +qp[0].toFixed(2)); set(qd, 'cy', +qp[1].toFixed(2)); }
    // the answer, written line by line, with a source mark per line
    var ans = seg.k === 'answer' || seg.k === 'hold' || seg.k === 'gap';
    show(ansG, ans);
    if (ans) {
      var prog = seg.k === 'answer' ? (t - seg.t0) / 1.0 : 1;
      for (j = 0; j < 4; j++) {
        var l = Math.min(1, Math.max(0, prog * 4 - j));
        show(alEls[j], l > 0);
        set(alEls[j], 'x2', +(973 + 17 * l).toFixed(2));
        show(rsEls[j], j < Math.min(4, seg.ev) && prog * 4 > j + 0.8);
      }
    }
  }

  return {
    period: TOTAL,
    start: 10.3,
    still: 10.3,
    frame: function (t) { stage1(t); loop(t); }
  };
});
