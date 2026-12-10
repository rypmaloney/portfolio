/* The ribbon: one paper band, drawn from a centreline, that carries the intro
   text through the page frames. Decorative; the page reads without it. */
(function () {
  'use strict';

  var docEl = document.documentElement;
  var canvas = document.getElementById('ribbon');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  docEl.classList.add('js');

  var qs = new URLSearchParams(location.search);
  var T_PARAM = qs.has('t') ? Math.min(1, Math.max(0, parseFloat(qs.get('t')) || 0)) : null;
  var STILL = qs.has('still');
  // ?intro=<seconds> freezes the load animation that many seconds in, for stills
  var FROZEN = qs.has('intro');
  var DEBUG = qs.has('debug');
  // soft shadow: 0 none, 1 only where the band crosses over itself, 2 also under
  // the band on the page. Off by default: measured on the first screen it added
  // about 4 ms a frame at level 1 and 12 ms at level 2 (f costs about 22 ms on the
  // same machine), so it is not free. ?shadow=1 or ?shadow=2 to compare.
  var SHADOW = qs.has('shadow') ? (parseInt(qs.get('shadow'), 10) || 0) : 0;
  var mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var mqDark = window.matchMedia('(prefers-color-scheme: dark)');

  var heroEl = document.getElementById('hero');
  var textEl = document.getElementById('hero-text');
  var artEl = document.getElementById('hero-art');
  var introEl = document.getElementById('intro');

  var DS = 3;          // centreline sample spacing, px
  var OS = 240;        // canvas overscan above and below the viewport
  var T_FACE = 0.6;    // |cos| under which a face reads as a turning facet
  var FOLD = 0.86;      // how far toward one edge a twist pinches (0 = centre)
  var SPEED = 20;      // text travel, px per second (direction is set per face in glyphsPiece)

  /* ---- the knots, in their own design space -------------------------- */
  /* point: [x, y] or [x, y, twistLength] (a half twist centred there)     */
  var KNOT_WIDE = {
    w: 900, h: 900, band: 62, lanes: 3, gap: 42, lw: 2.8, fw: 3.8, parity: 0,
    frame: [340, 140, 750, 680],
    pts: [
      [-70, 760], [62, 730],
      [200, 628], [285, 460], [236, 308, 190], [106, 278], [18, 390], [30, 548], [118, 640], [226, 650],
      [318, 569], [428, 502], [538, 434], [648, 367], [746, 307],
      [836, 250], [858, 146], [796, 60, 180], [672, 38], [540, 54], [467, 138],
      [467, 250], [467, 372, 160], [467, 520], [467, 660],
      [416, 760], [452, 846], [574, 854, 170], [628, 762], [576, 662],
      [572, 540], [572, 414], [576, 312], [626, 240, 150], [740, 212], [860, 204], [1020, 190]
    ]
  };
  var KNOT_SMALL = {
    w: 390, h: 368, band: 40, lanes: 2, gap: 18, lw: 2.2, fw: 2.6, parity: 0,
    frame: [170, 44, 326, 290],
    pts: [
      [-70, 270], [36, 264, 100], [120, 240],
      [188, 212], [250, 176], [312, 140], [366, 96], [354, 22, 110], [270, 2], [246, 70],
      [246, 180], [248, 290], [262, 346], [330, 350, 100], [400, 338], [480, 330]
    ]
  };

  var G = null;        // geometry for the current layout
  var colors = {};
  var dpr = 1;
  var cvH = 0;
  var tau = 0;         // text travel offset
  var clock = 0;       // seconds of animation, for the slow breathing
  var reduced = false;
  var head = 0;        // how far the band has unspooled, in px of arc
  var frameProg = 1;   // hero frame draw-in, 0..1
  var lastNow = 0;
  var introDone = false;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // ?t=0..1 holds the page at that fraction of its scroll. Headless screenshots
  // ignore real scrolling, so the page is shifted instead of scrolled.
  var pageEl = document.querySelector('.page');
  var vScroll = null;
  function getScroll() { return vScroll !== null ? vScroll : window.pageYOffset; }
  function pageH() { return pageEl.offsetHeight; }
  function holdAtT() {
    var vh = window.innerHeight;
    docEl.style.overflow = 'hidden';
    document.body.style.height = vh + 'px';
    document.body.style.overflow = 'hidden';
    vScroll = Math.round(Math.max(0, pageH() - vh) * T_PARAM);
    pageEl.style.transform = 'translateY(' + (-vScroll) + 'px)';
  }

  function readColors() {
    var cs = getComputedStyle(docEl);
    function v(n) { return cs.getPropertyValue(n).trim(); }
    colors = {
      front: v('--band'), back: v('--band-back'), shade: v('--band-shade'),
      dark: v('--band-dark'), ink: v('--band-ink'), line: v('--band-line'), rule: v('--rule'), shadow: v('--band-shadow')
    };
  }

  /* ---- build the centreline from the page layout ---------------------- */
  function build() {
    var W = docEl.clientWidth;
    var sy = getScroll();
    function R(el) {
      var r = el.getBoundingClientRect();
      return { l: r.left, t: r.top + sy, r: r.right, b: r.bottom + sy, w: r.width, h: r.height };
    }
    var art = R(artEl), txt = R(textEl.lastElementChild || textEl), hero = R(heroEl);
    var K = art.w >= 600 ? KNOT_WIDE : KNOT_SMALL;
    var sc = Math.min(art.w / K.w, art.h / K.h, 1.2);
    var ox = art.r - K.w * sc, oy = art.t + (art.h - K.h * sc) / 2;
    var band = K.band * sc;
    var P = [], TW = [];
    function add(x, y, tw) {
      P.push({ x: x, y: y });
      if (tw) TW.push({ u0: P.length - 1, u1: P.length - 1, len: tw });
    }

    // tail: arrives from the left edge, under the intro text
    var jx = ox + K.pts[0][0] * sc, jy = oy + K.pts[0][1] * sc;
    var beside = art.l > 240;
    var yT = jy + 22 * sc;
    if (beside) yT = Math.max(yT, txt.b + 44 + band / 2);
    add(-620, yT + 4); add(-460, yT + 4); add(-300, yT + 4); add(-140, yT);
    if (jx > 380) {
      add(jx * 0.08, yT + 4); add(jx * 0.34, yT + 30); add(jx * 0.6, yT + 26, 190 * sc); add(jx * 0.84, yT + 2);
    }
    var knot0 = P.length;
    for (var i = 0; i < K.pts.length; i++) {
      var q = K.pts[i];
      add(ox + q[0] * sc, oy + q[1] * sc, q[2] ? q[2] * sc : 0);
    }
    var knotEnd = P.length - 1;

    // frames
    var rects = [];   // {l,t,r,b,lw,hero}
    var f = K.frame, g = K.gap * sc;
    var fr = { l: Math.round(ox + f[0] * sc), t: Math.round(oy + f[1] * sc), r: Math.round(ox + f[2] * sc), b: Math.round(oy + f[3] * sc) };
    var lwHero = Math.max(2, Math.round(K.fw * sc));
    rects.push({ l: fr.l, t: fr.t, r: fr.r, b: fr.b, lw: lwHero, hero: 1 });
    rects.push({ l: fr.l + Math.round(g), t: fr.t + Math.round(g), r: fr.r - Math.round(g), b: fr.b - Math.round(g), lw: lwHero, hero: 1 });

    // below the first screen there are no frames: the band runs down one margin
    // beside the sections and changes sides only in the lanes, the empty bands
    // of space left under a group of sections. Same move at every lane.
    var colEl = document.querySelector('.col');
    var lanes = [].map.call(document.querySelectorAll('.lane'), R);

    // leave by the right edge, come back down the right margin
    var last = P[P.length - 1];
    last.x = Math.max(last.x, W + 170);
    var ey = last.y;
    var S = colEl ? R(colEl) : null;
    if (S && lanes.length) {
      var mR = W - S.r, mL = S.l, sw = S.r - S.l;
      var inMargin = Math.min(mR, mL) >= band + 46;
      var xR = inMargin ? W - mR / 2 : W + band + 46;
      var xL = inMargin ? mL / 2 : -(band + 46);
      add(W + 260, ey + 120); add(W + 270, ey + 340);
      var y = Math.max(hero.b + 20, ey + 540);
      add(Math.max(xR + 100, W + 130), y - 130);
      add(xR, y + 50);
      var curY = y + 50, side = 1; // 1 = on the right, -1 = on the left
      var wobble = 7;
      var vrun = function (x, ya, yb) {
        var span = yb - ya;
        if (span < 60) return;
        var n = Math.max(1, Math.round(span / 190));
        for (var k = 1; k <= n; k++) {
          var yy = ya + span * k / n;
          var tw = (n >= 3 && k === Math.round(n / 2)) ? 180 * Math.min(1, sc + 0.2) : 0;
          add(x + (k < n ? (k % 2 ? wobble : -wobble) * (inMargin ? 1 : 0) : 0), yy, tw);
        }
      };
      lanes.forEach(function (ln, li) {
        var ly = (ln.t + ln.b) / 2;
        var from = side > 0 ? xR : xL, to = side > 0 ? xL : xR;
        var edge = side > 0 ? S.r : S.l, dir = -side;
        vrun(from, curY, ly - 150);
        add(from, ly);
        var fx = [0.14, 0.32, 0.5, 0.68, 0.86], wy = [-5, 7, 0, -7, 5];
        var ia = 0, ib = 0;
        for (var j = 0; j < fx.length; j++) {
          add(edge + dir * sw * fx[j], ly + wy[j] * (li % 2 ? -1 : 1));
          if (j === 1) ia = P.length - 1;
          if (j === 3) ib = P.length - 1;
        }
        var tl = Math.min(200, sw * 0.3);
        TW.push({ u0: ia, u1: ib, len: tl, y: ly });
        if (li < lanes.length - 1) {
          add(to, ly);
          curY = ly + 150;
          add(to, curY);
          side = -side;
        } else {
          // the last lane: carry straight on and out by the far edge
          var ox2 = dir < 0 ? -1 : 1, base2 = dir < 0 ? 0 : W;
          add(base2 + ox2 * 160, ly); add(base2 + ox2 * 320, ly); add(base2 + ox2 * 480, ly); add(base2 + ox2 * 640, ly);
        }
      });
    }

    /* ---- sample the uniform cubic B-spline, then resample by arc length */
    var n = P.length;
    var Q = [P[0], P[0]].concat(P, [P[n - 1], P[n - 1]]);
    var rx = [], ry2 = [], ru = [];
    for (var k = 0; k + 3 < Q.length; k++) {
      var p0 = Q[k], p1 = Q[k + 1], p2 = Q[k + 2], p3 = Q[k + 3];
      var m = Math.max(6, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / 2));
      for (var j2 = 0; j2 < m; j2++) {
        var t = j2 / m, t2 = t * t, t3 = t2 * t;
        var b0 = (1 - 3 * t + 3 * t2 - t3) / 6, b1 = (4 - 6 * t2 + 3 * t3) / 6,
            b2 = (1 + 3 * t + 3 * t2 - 3 * t3) / 6, b3 = t3 / 6;
        rx.push(b0 * p0.x + b1 * p1.x + b2 * p2.x + b3 * p3.x);
        ry2.push(b0 * p0.y + b1 * p1.y + b2 * p2.y + b3 * p3.y);
        ru.push(k - 1 + t);
      }
    }
    var rs = [0];
    for (i = 1; i < rx.length; i++) rs.push(rs[i - 1] + Math.hypot(rx[i] - rx[i - 1], ry2[i] - ry2[i - 1]));
    var total = rs[rs.length - 1];
    var N = Math.floor(total / DS) + 1;
    var X = new Float32Array(N), Y = new Float32Array(N), TX = new Float32Array(N), TY = new Float32Array(N);
    var c = 0;
    for (i = 0; i < N; i++) {
      var s = i * DS;
      while (c < rs.length - 2 && rs[c + 1] < s) c++;
      var d = rs[c + 1] - rs[c], a = d > 0 ? (s - rs[c]) / d : 0;
      X[i] = rx[c] + (rx[c + 1] - rx[c]) * a;
      Y[i] = ry2[c] + (ry2[c + 1] - ry2[c]) * a;
    }
    for (i = 0; i < N; i++) {
      var ia2 = i > 0 ? i - 1 : 0, ib2 = i < N - 1 ? i + 1 : N - 1;
      var dx = X[ib2] - X[ia2], dy2 = Y[ib2] - Y[ia2], l = Math.hypot(dx, dy2) || 1;
      TX[i] = dx / l; TY[i] = dy2 / l;
    }
    function sOfU(u) {
      var lo = 0, hi = ru.length - 1;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (ru[mid] < u) lo = mid + 1; else hi = mid; }
      return rs[lo];
    }
    var twists = TW.map(function (tw) {
      return { s0: sOfU(tw.u0), s1: sOfU(tw.u1), len: tw.len, y: tw.y || 0, c: 0, q: 0 };
    });
    // each half twist folds about one edge of the band: the inside of the bend
    twists.forEach(function (tw, k) {
      var i = clamp(Math.round((tw.s0 + tw.s1) / 2 / DS), 12, N - 13);
      var cr = TX[i - 12] * TY[i + 12] - TY[i - 12] * TX[i + 12];
      tw.q = FOLD * (Math.abs(cr) > 0.04 ? (cr > 0 ? 1 : -1) : (k % 2 ? 1 : -1));
    });

    /* ---- crossings: with itself and with every rule -------------------- */
    var visits = [];
    var cell = 60, grid = {};
    for (i = 0; i < N - 1; i++) {
      var key = Math.floor(X[i] / cell) + ':' + Math.floor(Y[i] / cell);
      (grid[key] || (grid[key] = [])).push(i);
    }
    var selfN = 0;
    for (i = 0; i < N - 1; i++) {
      var gx = Math.floor(X[i] / cell), gy = Math.floor(Y[i] / cell);
      for (var ax = -1; ax <= 1; ax++) for (var ay = -1; ay <= 1; ay++) {
        var arr = grid[(gx + ax) + ':' + (gy + ay)];
        if (!arr) continue;
        for (var q2 = 0; q2 < arr.length; q2++) {
          var j3 = arr[q2];
          if (j3 < i + 30) continue;
          var x1 = X[i], y1 = Y[i], x2 = X[i + 1], y2 = Y[i + 1], x3 = X[j3], y3 = Y[j3], x4 = X[j3 + 1], y4 = Y[j3 + 1];
          var den = (x2 - x1) * (y4 - y3) - (y2 - y1) * (x4 - x3);
          if (Math.abs(den) < 1e-9) continue;
          var ua = ((x3 - x1) * (y4 - y3) - (y3 - y1) * (x4 - x3)) / den;
          var ub = ((x3 - x1) * (y2 - y1) - (y3 - y1) * (x2 - x1)) / den;
          if (ua >= 0 && ua < 1 && ub >= 0 && ub < 1) {
            var id = selfN++;
            visits.push({ s: (i + ua) * DS, self: id, x: x1 + (x2 - x1) * ua, y: y1 + (y2 - y1) * ua });
            visits.push({ s: (j3 + ub) * DS, self: id, x: x1 + (x2 - x1) * ua, y: y1 + (y2 - y1) * ua });
          }
        }
      }
    }
    rects.forEach(function (r) {
      for (var i = 0; i < N - 1; i++) {
        var x1 = X[i], y1 = Y[i], x2 = X[i + 1], y2 = Y[i + 1];
        var sides = [[r.l, 0], [r.r, 0], [r.t, 1], [r.b, 1]];
        for (var e = 0; e < 4; e++) {
          var v = sides[e][0], hz = sides[e][1];
          var a1 = hz ? y1 : x1, a2 = hz ? y2 : x2;
          if ((a1 < v) === (a2 < v)) continue;
          var tt = (v - a1) / (a2 - a1);
          var o = hz ? x1 + (x2 - x1) * tt : y1 + (y2 - y1) * tt;
          if (hz ? (o < r.l || o > r.r) : (o < r.t || o > r.b)) continue;
          visits.push({ s: (i + tt) * DS, self: -1, x: hz ? o : v, y: hz ? v : o });
        }
      }
    });
    visits.sort(function (a, b) { return a.s - b.s; });
    var seen = {}, warn = [];
    visits.forEach(function (v, k) {
      v.over = (k + K.parity) % 2 === 0;
      if (v.self >= 0) {
        if (seen[v.self] !== undefined && seen[v.self] === v.over) { v.over = !v.over; warn.push('weave parity forced at s=' + Math.round(v.s)); }
        seen[v.self] = v.over;
      }
      if (k > 0 && (v.self >= 0 || visits[k - 1].self >= 0) && v.s - visits[k - 1].s < band * 1.35) {
        warn.push('close crossings at s=' + Math.round(visits[k - 1].s) + ' and ' + Math.round(v.s) + ' (' + Math.round(v.x) + ',' + Math.round(v.y) + ')');
      }
    });

    /* ---- pieces: one crossing each, drawn in weave order ---------------- */
    var pieces = [];
    function pushPiece(sa, sb, key) {
      var i0 = Math.round(sa / DS), i1 = Math.min(N - 1, Math.round(sb / DS));
      var CH = 110; // samples per chunk
      for (var a = i0; a < i1; a += CH) {
        var b = Math.min(i1, a + CH), y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9;
        for (var i = a; i <= b; i++) { if (Y[i] < y0) y0 = Y[i]; if (Y[i] > y1) y1 = Y[i]; if (X[i] < x0) x0 = X[i]; if (X[i] > x1) x1 = X[i]; }
        pieces.push({ i0: a, i1: b, key: key, y0: y0 - band, y1: y1 + band, x0: x0 - band, x1: x1 + band });
      }
    }
    if (!visits.length) pushPiece(0, total, 2);
    for (var vI = 0; vI < visits.length; vI++) {
      var vv = visits[vI];
      var sa = vI === 0 ? 0 : (visits[vI - 1].s + vv.s) / 2;
      var sb = vI === visits.length - 1 ? total : (vv.s + visits[vI + 1].s) / 2;
      var key2 = vv.self >= 0 ? (vv.over ? 3 : 2) : (vv.over ? 2 : 0);
      pushPiece(sa, sb, key2);
    }
    var layers = { 0: [], 2: [], 3: [] };
    pieces.forEach(function (p) { layers[p.key].push(p); });

    /* ---- reveal map: how far the band has come for a given page depth --- */
    var maxY = new Float32Array(N), mm = -1e9;
    for (i = 0; i < N; i++) { if (Y[i] > mm) mm = Y[i]; maxY[i] = mm; }
    var enterS = 0;
    for (i = 0; i < N; i++) { if (X[i] > -band) { enterS = i * DS; break; } }

    // tight curves fold the band on itself; report them while designing
    if (DEBUG) {
      for (i = 2; i < N - 2; i += 2) {
        var kx = (TX[i + 2] - TX[i - 2]) / (4 * DS), ky = (TY[i + 2] - TY[i - 2]) / (4 * DS);
        var rad = 1 / (Math.hypot(kx, ky) || 1e-9);
        if (rad < band / 2 + 8 && X[i] > -50 && X[i] < W + 50) { warn.push('tight r=' + Math.round(rad) + ' at (' + Math.round(X[i]) + ',' + Math.round(Y[i]) + ')'); i += 30; }
      }
    }

    G = {
      W: W, N: N, total: total, X: X, Y: Y, TX: TX, TY: TY,
      C: new Float32Array(N), O: new Float32Array(N), AX: new Float32Array(N), AY: new Float32Array(N), BX: new Float32Array(N), BY: new Float32Array(N),
      mainTop: R(document.getElementById('main')).t, band: band, sc: sc, ox: ox, oy: oy, K: K, P: P, knot0: knot0, knotEnd: knotEnd,
      rects: rects, visits: visits, layers: layers, twists: twists, maxY: maxY, enterS: enterS,
      heroEndS: sOfU(knotEnd), heroRevealS: sOfU(Math.min(P.length - 1, knotEnd + 2)), lineW: Math.max(1.8, K.lw * sc), warn: warn, docH: pageH()
    };
    layoutText();
  }

  /* ---- the words on the band ------------------------------------------ */
  var TXT = null;
  function layoutText() {
    // the band carries the intro's words, without its reference marks
    var str = [].map.call(introEl.querySelectorAll('p'), function (p) {
      var c = p.cloneNode(true);
      [].forEach.call(c.querySelectorAll('.fm'), function (m) { m.remove(); });
      return c.textContent.replace(/\s+/g, ' ').trim();
    }).join(' ') + '   ';
    var lanes = G.K.lanes;
    var fs = G.band * (lanes === 3 ? 0.188 : 0.262);
    var font = '500 ' + fs.toFixed(2) + 'px Literata, "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.font = font;
    var pos = new Float32Array(str.length + 1), adv = new Float32Array(str.length), cache = {};
    var track = fs * 0.02;
    for (var i = 0; i < str.length; i++) {
      var ch = str[i];
      if (cache[ch] === undefined) cache[ch] = ctx.measureText(ch).width;
      adv[i] = cache[ch] + track;
      pos[i + 1] = pos[i] + adv[i];
    }
    var pitch = G.band / lanes * 0.9;
    var ys = [];
    for (var k = 0; k < lanes; k++) ys.push((k - (lanes - 1) / 2) * pitch + fs * 0.31);
    TXT = { str: str, pos: pos, adv: adv, L: pos[str.length], fs: fs, font: font, ys: ys, n: str.length };
  }

  /* ---- per frame: twist state and band edges --------------------------- */
  function computeEdges(scrollY, vh) {
    var N = G.N, C = G.C, O = G.O, tw = G.twists, h = G.band / 2;
    var still = STILL || reduced;
    for (var k = 0; k < tw.length; k++) {
      var t = tw[k];
      if (t.s0 === t.s1) {
        // knot twists breathe: each fold drifts a few pixels along the band and back
        t.c = t.s0 + (still ? 0 : Math.sin(clock * 0.78 + k * 2.1) * 9 * G.sc);
        continue;
      }
      // a lane twist slides along its lane as the lane crosses the viewport
      var p = still ? 0.5 : clamp((scrollY + vh - t.y + 40) / (vh + 80), 0, 1);
      t.c = t.s0 + (t.s1 - t.s0) * p;
    }
    var order = tw.slice().sort(function (a, b) { return a.c - b.c; });
    var sign = 1, i = 0;
    for (k = 0; k < order.length; k++) {
      var a = order[k].c - order[k].len / 2, len = order[k].len, q = order[k].q;
      var ia = Math.ceil(a / DS), ib = Math.floor((a + len) / DS);
      for (; i < ia && i < N; i++) { C[i] = sign; O[i] = 0; }
      for (; i <= ib && i < N; i++) {
        var cc = Math.cos(Math.PI * (i * DS - a) / len);
        C[i] = sign * cc; O[i] = h * q * (1 - Math.abs(cc));
      }
      sign = -sign;
    }
    for (; i < N; i++) { C[i] = sign; O[i] = 0; }
    var X = G.X, Y = G.Y, TX = G.TX, TY = G.TY, AX = G.AX, AY = G.AY, BX = G.BX, BY = G.BY;
    for (i = 0; i < N; i++) {
      var w = h * C[i], o = O[i], nx = -TY[i], ny = TX[i];
      AX[i] = X[i] + nx * (o - w); AY[i] = Y[i] + ny * (o - w); BX[i] = X[i] + nx * (o + w); BY[i] = Y[i] + ny * (o + w);
    }
  }
  function faceOf(i) {
    var c = (G.C[i] + G.C[i + 1 < G.N ? i + 1 : i]) / 2;
    return c >= T_FACE ? 'front' : c >= 0 ? 'shade' : c > -T_FACE ? 'dark' : 'back';
  }

  /* ---- drawing, against a small surface so canvas and SVG share it ----- */
  var buf = [];
  // the leading end, while the band is still unspooling, is cut to a swallowtail
  function notch(i1) {
    var k = Math.max(0, i1 - Math.round(G.band * 0.42 / DS));
    buf.push(G.X[k] - G.TY[k] * G.O[k], G.Y[k] + G.TX[k] * G.O[k]);
  }
  function fillPiece(sf, i0, i1, cap) {
    var AX = G.AX, AY = G.AY, BX = G.BX, BY = G.BY, TX = G.TX, TY = G.TY, e = 0.8;
    var i = i0;
    while (i < i1) {
      var face = faceOf(i), j = i + 1;
      while (j < i1 && faceOf(j) === face) j++;
      buf.length = 0;
      for (var k = i; k <= j; k++) {
        var ex = k === i ? -e : k === j ? e : 0;
        buf.push(AX[k] + TX[k] * ex, AY[k] + TY[k] * ex);
      }
      if (cap && j === i1) notch(i1);
      for (k = j; k >= i; k--) {
        var ex2 = k === i ? -e : k === j ? e : 0;
        buf.push(BX[k] + TX[k] * ex2, BY[k] + TY[k] * ex2);
      }
      sf.poly(buf, face);
      i = j;
    }
  }
  function strokePiece(sf, i0, i1, cap) {
    var AX = G.AX, AY = G.AY, BX = G.BX, BY = G.BY, TX = G.TX, TY = G.TY, e = 0.8;
    buf.length = 0;
    for (var k = i0; k <= i1; k++) { var ex = k === i0 ? -e : k === i1 && !cap ? e : 0; buf.push(AX[k] + TX[k] * ex, AY[k] + TY[k] * ex); }
    if (cap) {
      notch(i1);
      for (k = i1; k >= i0; k--) { var ex2 = k === i0 ? -e : 0; buf.push(BX[k] + TX[k] * ex2, BY[k] + TY[k] * ex2); }
      sf.line(buf, 'line', G.lineW);
      return;
    }
    sf.line(buf, 'line', G.lineW);
    buf.length = 0;
    for (k = i0; k <= i1; k++) { var ex3 = k === i0 ? -e : k === i1 ? e : 0; buf.push(BX[k] + TX[k] * ex3, BY[k] + TY[k] * ex3); }
    sf.line(buf, 'line', G.lineW);
  }
  function lowerBound(pos, n, v) {
    var lo = 0, hi = n;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (pos[mid] < v) lo = mid + 1; else hi = mid; }
    return lo;
  }
  function glyphsPiece(sf, i0, i1) {
    var T = TXT, L = T.L, pos = T.pos, adv = T.adv, n = T.n, str = T.str;
    var sa = i0 * DS, sb = i1 * DS;
    var X = G.X, Y = G.Y, TX = G.TX, TY = G.TY, C = G.C, N = G.N;
    for (var face = 0; face < 2; face++) {
      for (var ln = 0; ln < T.ys.length; ln++) {
        // front text runs with the band; back text is printed the other way up.
        // Each face travels against its own reading direction, so wherever type
        // comes into view (a screen edge, out of a fold) it arrives first letter
        // first. The front reads toward +s, so it travels toward -s; the back
        // reads toward -s, so it travels toward +s.
        var off = (face === 0 ? -tau : tau) + ln * L * 0.37 + face * L * 0.19;
        var ua = face === 0 ? sa - off : off - sb;
        var ub = face === 0 ? sb - off : off - sa;
        var base = Math.floor(ua / L) * L;
        var i = lowerBound(pos, n, ua - base) - 1;
        if (i < 0) { i = n - 1; base -= L; }
        for (;;) {
          if (i >= n) { i = 0; base += L; }
          var u0 = base + pos[i], u = u0 + adv[i] / 2;
          if (u0 >= ub) break;
          var ch = str[i];
          i++;
          // a glyph that straddles a seam is drawn by both pieces, so neither clips it
          if (ch === ' ' || u0 + adv[i - 1] <= ua) continue;
          var s = face === 0 ? u + off : off - u;
          var fi = s / DS, i0s = Math.floor(fi);
          if (i0s < 0 || i0s >= N - 1) continue;
          var c = C[i0s];
          var ac = c < 0 ? -c : c;
          if (ac < T_FACE || (c > 0) !== (face === 0)) continue;
          var fr = fi - i0s;
          var px = X[i0s] + (X[i0s + 1] - X[i0s]) * fr, py = Y[i0s] + (Y[i0s + 1] - Y[i0s]) * fr;
          var tx = TX[i0s], ty = TY[i0s], sg = c > 0 ? 1 : -1, o = G.O[i0s];
          px -= ty * o; py += tx * o;
          var al = (ac - T_FACE) / 0.14; if (al > 1) al = 1;
          sf.glyph(ch, tx * sg, ty * sg, -ty * c, tx * c, px, py, T.ys[ln], al, adv[i - 1]);
        }
      }
    }
  }
  function drawRules(sf, prog) {
    for (var i = 0; i < G.rects.length; i++) {
      var r = G.rects[i];
      sf.rect(r, r.hero ? prog : 1);
    }
  }
  function render(sf, yTop, yBot, headS, mode) {
    var headI = Math.floor(headS / DS);
    var keys = [0, 2, 3];
    for (var ki = 0; ki < 3; ki++) {
      var list = G.layers[keys[ki]], vis = [];
      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        if (p.y1 < yTop || p.y0 > yBot || p.i0 >= headI || p.x1 < 0 || p.x0 > G.W) continue;
        if (mode === 'hero' && p.i0 * DS > G.heroEndS) continue;
        if (mode === 'main' && p.i1 * DS < G.heroEndS) continue;
        vis.push(p);
      }
      if (sf.shadow && (SHADOW === 2 || (SHADOW === 1 && keys[ki] === 3))) sf.shadow(vis, headI);
      for (i = 0; i < vis.length; i++) fillPiece(sf, vis[i].i0, Math.min(vis[i].i1, headI), vis[i].i1 > headI && headI < G.N - 2);
      sf.beginType();
      for (i = 0; i < vis.length; i++) glyphsPiece(sf, vis[i].i0, Math.min(vis[i].i1, headI));
      sf.endType();
      for (i = 0; i < vis.length; i++) strokePiece(sf, vis[i].i0, Math.min(vis[i].i1, headI), vis[i].i1 > headI && headI < G.N - 2);
      if (ki === 0) drawRules(sf, frameProg);
    }
  }

  /* ---- canvas surface --------------------------------------------------- */
  var y0cv = 0;
  var CV = {
    poly: function (b, face) {
      ctx.fillStyle = colors[face];
      ctx.beginPath(); ctx.moveTo(b[0], b[1]);
      for (var i = 2; i < b.length; i += 2) ctx.lineTo(b[i], b[i + 1]);
      ctx.closePath(); ctx.fill();
    },
    line: function (b, col, w) {
      ctx.strokeStyle = colors[col]; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(b[0], b[1]);
      for (var i = 2; i < b.length; i += 2) ctx.lineTo(b[i], b[i + 1]);
      ctx.stroke();
    },
    beginType: function () { ctx.font = TXT.font; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = colors.ink; },
    glyph: function (ch, a, b, c, d, x, y, ly, al) {
      ctx.setTransform(a * dpr, b * dpr, c * dpr, d * dpr, x * dpr, (y - y0cv) * dpr);
      if (al < 1) { ctx.globalAlpha = al; ctx.fillText(ch, 0, ly); ctx.globalAlpha = 1; }
      else ctx.fillText(ch, 0, ly);
    },
    endType: function () { ctx.setTransform(dpr, 0, 0, dpr, 0, -y0cv * dpr); },
    // one blurred fill per layer, under that layer's band: it falls on the page
    // and on any band that layer crosses over
    shadow: function (vis, headI) {
      if (!vis.length || !colors.shadow) return;
      var AX = G.AX, AY = G.AY, BX = G.BX, BY = G.BY;
      ctx.save();
      ctx.shadowColor = colors.shadow;
      ctx.shadowBlur = 9 * dpr; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 4 * dpr;
      ctx.fillStyle = colors.line;
      ctx.beginPath();
      for (var v = 0; v < vis.length; v++) {
        var i0 = vis[v].i0, i1 = Math.min(vis[v].i1, headI), cap = vis[v].i1 > headI && headI < G.N - 2;
        if (i1 <= i0) continue;
        ctx.moveTo(AX[i0], AY[i0]);
        for (var k = i0 + 1; k <= i1; k++) ctx.lineTo(AX[k], AY[k]);
        if (cap) { var c = Math.max(0, i1 - Math.round(G.band * 0.42 / DS)); ctx.lineTo(G.X[c] - G.TY[c] * G.O[c], G.Y[c] + G.TX[c] * G.O[c]); }
        for (k = i1; k >= i0; k--) ctx.lineTo(BX[k], BY[k]);
        ctx.closePath();
      }
      ctx.fill();
      ctx.restore();
    },
    rect: function (r, prog) {
      if (prog <= 0) return;
      ctx.strokeStyle = colors.rule; ctx.lineWidth = r.lw; ctx.lineJoin = 'miter';
      var w = r.r - r.l, h = r.b - r.t;
      if (prog < 1) { var per = 2 * (w + h); ctx.setLineDash([per * prog, per]); }
      ctx.strokeRect(r.l, r.t, w, h);
      if (prog < 1) ctx.setLineDash([]);
    }
  };

  /* ---- SVG surface: the still drawing shown when scripts are off ------- */
  // hero: in the knot's own design space, scaled into the hero art box.
  // main: in page pixels for a 1440px-wide page, from the top of <main>; the
  // column is a fixed width from 1320px up, so it lines up there and is hidden
  // below that.
  function makeSVG(mode) {
    var out = [], ox, oy, k;
    if (mode === 'hero') { ox = G.ox; oy = G.oy; k = 1 / G.sc; }
    else { ox = G.W / 2 - 720; oy = G.mainTop; k = 1; }
    function fx(v) { return ((v - ox) * k).toFixed(1); }
    function fy(v) { return ((v - oy) * k).toFixed(1); }
    // the still does not need a vertex every 3px: thin them, but keep the ends
    // of each edge run so seams still meet
    function pts(b) {
      var s = '', n = b.length, lx = 0, ly = 0;
      for (var i = 0; i < n; i += 2) {
        var jumpIn = i > 0 && Math.hypot(b[i] - b[i - 2], b[i + 1] - b[i - 1]) > 12;
        var jumpOut = i < n - 2 && Math.hypot(b[i + 2] - b[i], b[i + 3] - b[i + 1]) > 12;
        if (i > 0 && i < n - 2 && !jumpIn && !jumpOut && Math.hypot(b[i] - lx, b[i + 1] - ly) < 7) continue;
        lx = b[i]; ly = b[i + 1];
        s += (s ? ' ' : '') + fx(lx) + ',' + fy(ly);
      }
      return s;
    }
    var cls = { front: 'rf', back: 'rb', shade: 'rs', dark: 'rd' };
    var gx, gy, gr, gc;
    var sf = {
      poly: function (b, face) { out.push('<polygon class="' + cls[face] + '" points="' + pts(b) + '"/>'); },
      line: function (b) { out.push('<polyline class="rl" points="' + pts(b) + '"/>'); },
      // one <text> per layer: every glyph gets its own x, y and rotation
      beginType: function () { gx = []; gy = []; gr = []; gc = ''; },
      glyph: function (ch, a, b, c, d, x, y, ly, al, adv) {
        if (al < 0.5) return;
        gx.push(fx(x - a * adv / 2 + c * ly)); gy.push(fy(y - b * adv / 2 + d * ly));
        gr.push((Math.atan2(b, a) * 180 / Math.PI).toFixed(0));
        gc += ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch;
      },
      endType: function () {
        if (gc) out.push('<text class="rt" font-size="' + (TXT.fs * k).toFixed(2) + '" x="' + gx.join(' ') + '" y="' + gy.join(' ') + '" rotate="' + gr.join(' ') + '">' + gc + '</text>');
      },
      rect: function (r) {
        if (!r.hero || mode !== 'hero') return;
        out.push('<rect class="rr" x="' + fx(r.l) + '" y="' + fy(r.t) + '" width="' + ((r.r - r.l) * k).toFixed(1) + '" height="' + ((r.b - r.t) * k).toFixed(1) + '"/>');
      }
    };
    var lw = mode === 'hero' ? G.K.lw : G.lineW;
    var css = '.still .rf{fill:var(--band)}.still .rb{fill:var(--band-back)}.still .rs{fill:var(--band-shade)}.still .rd{fill:var(--band-dark)}' +
      '.still .rl{fill:none;stroke:var(--band-line);stroke-width:' + lw.toFixed(2) + ';stroke-linejoin:round}' +
      '.still .rr{fill:none;stroke:var(--rule);stroke-width:' + G.K.fw + '}' +
      '.still .rt{font-family:var(--serif);font-weight:500;fill:var(--band-ink)}';
    var saveTau = tau; tau = 0; frameProg = 1;
    computeEdges(0, window.innerHeight);
    render(sf, -1e9, 1e9, mode === 'hero' ? G.heroEndS + 400 : G.total, mode);
    tau = saveTau;
    if (mode === 'hero') {
      return '<svg class="still" viewBox="0 0 ' + G.K.w + ' ' + G.K.h + '" preserveAspectRatio="xMaxYMid meet" aria-hidden="true" focusable="false"><style>' + css + '</style>' + out.join('') + '</svg>';
    }
    var h = Math.ceil(G.docH - G.mainTop);
    return '<svg class="still still-main" viewBox="0 0 1440 ' + h + '" height="' + h + '" aria-hidden="true" focusable="false"><style>' + css + '</style>' + out.join('') + '</svg>';
  }

  /* ---- frame loop -------------------------------------------------------- */
  function revealTarget(scrollY, vh) {
    var maxScroll = pageH() - vh;
    if (scrollY >= maxScroll - 2) return G.total;
    var lim = scrollY + vh * 0.94, mY = G.maxY, lo = 0, hi = G.N - 1;
    while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (mY[mid] <= lim) lo = mid; else hi = mid - 1; }
    return Math.max(lo * DS, G.heroRevealS);
  }
  function sizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cvH = window.innerHeight + OS * 2;
    canvas.width = Math.round(G.W * dpr);
    canvas.height = Math.round(cvH * dpr);
    canvas.style.width = G.W + 'px';
    canvas.style.height = cvH + 'px';
  }
  function paint(scrollY, vh) {
    y0cv = Math.round(clamp(scrollY - OS, 0, Math.max(0, G.docH - cvH)));
    canvas.style.transform = 'translate3d(0,' + y0cv + 'px,0)';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, -y0cv * dpr);
    computeEdges(scrollY, vh);
    render(CV, y0cv, y0cv + cvH, head, false);
    if (DEBUG) debugDraw();
  }
  function debugDraw() {
    ctx.font = '11px monospace'; ctx.textAlign = 'left';
    ctx.strokeStyle = 'rgba(0,120,255,.5)'; ctx.lineWidth = 1; ctx.beginPath();
    G.P.forEach(function (p, i) { if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
    ctx.stroke();
    G.P.forEach(function (p, i) { ctx.fillStyle = '#06f'; ctx.fillRect(p.x - 2, p.y - 2, 4, 4); ctx.fillText(String(i - G.knot0), p.x + 4, p.y - 4); });
    G.visits.forEach(function (v) { ctx.fillStyle = v.over ? '#0a0' : '#c0c'; ctx.beginPath(); ctx.arc(v.x, v.y, 4, 0, 7); ctx.fill(); });
    var d = document.getElementById('dbg');
    if (!d) { d = document.createElement('pre'); d.id = 'dbg'; document.body.appendChild(d); }
    d.textContent = 'buildMs=' + buildMs.toFixed(1) + ' pageH=' + pageH() + ' layers=' + G.layers[0].length + '/' + G.layers[2].length + '/' + G.layers[3].length + ' v=' + G.visits.slice(0, 16).map(function (v) { return Math.round(v.s) + (v.self >= 0 ? 's' : 'r') + (v.over ? 'O' : 'U'); }).join(' ') + ' vh=' + window.innerHeight + ' W=' + G.W + ' docH=' + G.docH + ' N=' + G.N + ' visits=' + G.visits.length + ' ms/frame=' + (window.__ms || 0).toFixed(2) + '\n' + G.warn.join('\n') ;
  }
  // move the animation state on by dt seconds
  function advance(dt, scrollY, vh) {
    var target = revealTarget(scrollY, vh);
    if (reduced) { head = G.total; frameProg = 1; return; }
    tau += SPEED * dt;
    clock += dt;
    if (!introDone) {
      // on load: the frame rules draw first, then the band unspools through them
      frameProg = Math.min(1, frameProg + dt / 0.9);
      if (frameProg > 0.35) {
        var step = (target - head) * (1 - Math.exp(-dt * 1.3)) + 220 * dt;
        head = Math.min(target, head + Math.min(step, 2600 * dt));
        if (head >= target - 1) introDone = true;
      }
    } else if (head < target) {
      // on scroll: the band keeps unspooling just ahead of the reader
      var st = (target - head) * (1 - Math.exp(-dt * 3.2)) + 320 * dt;
      head = Math.min(target, head + Math.min(st, 6000 * dt));
    }
  }
  function tick(now) {
    var dt = clamp((now - lastNow) / 1000, 0, 0.05) || 0;
    lastNow = now;
    var scrollY = getScroll(), vh = window.innerHeight;
    if (!FROZEN) advance(dt, scrollY, vh);
    var t0 = performance.now();
    paint(scrollY, vh);
    if (DEBUG && qs.has('flush')) ctx.getImageData(0, 0, 1, 1);
    if (DEBUG) { window.__n = (window.__n || 0) + 1; window.__sum = (window.__sum || 0) + performance.now() - t0; window.__ms = window.__sum / window.__n; }
    // the loop runs only while animating and while the tab is visible
    looping = !reduced && !document.hidden;
    if (looping) requestAnimationFrame(tick);
  }
  var looping = false;
  function resume() {
    if (looping || reduced || document.hidden) return;
    looping = true; lastNow = performance.now(); requestAnimationFrame(tick);
  }
  function requestStill() { if (reduced) requestAnimationFrame(tick); }
  var buildMs = 0;

  function relayout(first) {
    if (T_PARAM !== null) holdAtT();
    var tb = performance.now();
    build();
    buildMs = performance.now() - tb;
    sizeCanvas();
    readColors();
    if (T_PARAM !== null) {
      head = Math.max(head, revealTarget(getScroll(), window.innerHeight));
      frameProg = 1; introDone = true;
    } else if (first) {
      head = G.enterS; frameProg = 0; introDone = false;
    } else {
      head = Math.max(G.enterS, Math.min(head, G.total));
    }
    if (STILL) {
      document.getElementById('still-out').textContent = '[[STILL]]' + makeSVG('hero') + '[[/STILL]][[STILLMAIN]]' + makeSVG('main') + '[[/STILLMAIN]]';
      frameProg = 1;
    }
  }

  function start() {
    reduced = mqReduce.matches;
    relayout(true);
    if (FROZEN) {
      for (var f = Math.round((parseFloat(qs.get('intro')) || 0) * 60); f > 0; f--) advance(1 / 60, getScroll(), window.innerHeight);
    }
    lastNow = performance.now();
    looping = true;
    requestAnimationFrame(tick);

    // rebuild and repaint in the same frame as the layout change, so the band
    // never sits on a stale layout (headless captures resize the viewport late)
    function onResize() { relayout(false); paint(getScroll(), window.innerHeight); }
    window.addEventListener('resize', onResize);
    if (window.ResizeObserver) new ResizeObserver(function () {
      if (G && Math.abs(pageH() - G.docH) > 2) onResize();
    }).observe(pageEl);
    window.addEventListener('scroll', requestStill, { passive: true });
    document.addEventListener('visibilitychange', resume);
    function onMode() {
      var was = reduced; reduced = mqReduce.matches; readColors();
      if (was && !reduced) resume(); else requestStill();
    }
    if (mqReduce.addEventListener) { mqReduce.addEventListener('change', onMode); mqDark.addEventListener('change', onMode); }
    document.addEventListener('themechange', onMode);
    if (document.fonts && document.fonts.ready) {
      document.fonts.load('500 12px Literata').then(function () { return document.fonts.ready; }).then(onResize, function () {});
    }
  }

  start();
})();
