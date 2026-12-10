/* Chart runner, shared by the three case-study charts.

   Each chart is an inline <svg class="ch"> inside <figure class="chart" data-chart="name">.
   The markup holds the chart's finished drawing, so the chart reads with scripts off,
   under reduced motion and in print. Script only moves things.

   A chart module registers itself:

     Charts.define('student', function (svg, api) {
       // find or build the elements that move
       return {
         period: 19,              // seconds in one loop
         start: 0,                // where in the loop the first play begins
         still: 12,               // the moment the markup shows; drawn for print
         frame: function (t) {}   // draw the moment t seconds into the loop (0 <= t < period)
       };
     });

   frame(t) must be stateless: it depends on t alone, so any frame can be frozen.
   The runner:
   - shows frame(start) at once, then plays when 20% of the chart is on screen;
   - stops when the chart leaves the screen or the tab is hidden;
   - adds one Pause/Play button per chart (WCAG 2.2.2);
   - starts paused, on the finished markup, under prefers-reduced-motion;
   - ?ct=<seconds> freezes every chart at that moment (for screenshots);
   - ?fps=1 shows the page's frame rate. */
(function () {
  'use strict';
  var qs = new URLSearchParams(location.search);
  // ?ct=<seconds> freezes the charts. On the full page ?t is the ribbon's scroll
  // fraction, so ?t freezes the charts only on a chart preview, where there is no ribbon.
  var FREEZE = qs.has('ct') ? parseFloat(qs.get('ct'))
    : (qs.has('t') && !document.getElementById('ribbon')) ? parseFloat(qs.get('t')) : null;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var defs = {};
  var running = [];
  var raf = 0;
  var last = 0;

  var NS = 'http://www.w3.org/2000/svg';
  var api = {
    /* seeded random numbers (mulberry32), so every load draws the same sample */
    rnd: function (seed) {
      var a = seed >>> 0;
      return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        var t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    /* 0 before a, 1 after b, linear between */
    ramp: function (t, a, b) { return t <= a ? 0 : t >= b ? 1 : (t - a) / (b - a); },
    ease: function (x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; },
    /* create an SVG element with attributes, optionally appended to parent */
    el: function (tag, attrs, parent) {
      var n = document.createElementNS(NS, tag);
      if (attrs) for (var k in attrs) n.setAttribute(k, attrs[k]);
      if (parent) parent.appendChild(n);
      return n;
    },
    /* set an attribute only when it changes (keeps style recalculation down) */
    set: function (node, name, value) {
      var key = '_' + name;
      if (node[key] !== value) { node[key] = value; node.setAttribute(name, value); }
    }
  };

  function Chart(fig, def) {
    this.fig = fig;
    this.svg = fig.querySelector('svg.ch');
    this.mod = def(this.svg, api);
    this.t = this.mod.start || 0;
    this.visible = false;
    this.userPaused = reduce.matches;
    this.started = false;
    this.button();
    if (FREEZE !== null) {
      this.userPaused = true;
      this.mod.frame(((FREEZE % this.mod.period) + this.mod.period) % this.mod.period);
      this.label();
      return;
    }
    // Under reduced motion the finished markup stays until the reader presses Play.
    if (!this.userPaused) { this.mod.frame(this.t); this.started = true; }
    var self = this;
    new IntersectionObserver(function (es) {
      self.visible = es[0].isIntersecting;
      self.update();
    }, { threshold: 0.2 }).observe(this.svg);
  }
  Chart.prototype.button = function () {
    var foot = this.fig.querySelector('.chart-foot');
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'chart-play';
    var name = this.fig.querySelector('.scroll').getAttribute('aria-label').split(',')[0];
    this.name = name;
    this.b = b;
    var self = this;
    b.addEventListener('click', function () {
      self.userPaused = !self.userPaused;
      if (!self.userPaused && !self.started) { self.t = self.mod.start || 0; self.started = true; }
      self.label();
      self.update();
    });
    foot.insertBefore(b, foot.firstChild);
    this.label();
  };
  Chart.prototype.label = function () {
    var word = this.userPaused ? 'Play' : 'Pause';
    this.b.textContent = word;
    this.b.setAttribute('aria-label', word + ' the animation: ' + this.name);
  };
  Chart.prototype.update = function () {
    var on = this.visible && !this.userPaused && !document.hidden && FREEZE === null;
    var i = running.indexOf(this);
    if (on && i < 0) running.push(this);
    if (!on && i >= 0) running.splice(i, 1);
    if (running.length && !raf) { last = 0; raf = requestAnimationFrame(tick); }
  };

  function tick(now) {
    var dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    for (var i = 0; i < running.length; i++) {
      var c = running[i];
      c.t = (c.t + dt) % c.mod.period;
      c.mod.frame(c.t);
    }
    raf = running.length ? requestAnimationFrame(tick) : 0;
  }

  var charts = [];
  function boot() {
    var figs = document.querySelectorAll('figure.chart[data-chart]');
    for (var i = 0; i < figs.length; i++) {
      var def = defs[figs[i].getAttribute('data-chart')];
      if (def && figs[i].querySelector('svg.ch')) charts.push(new Chart(figs[i], def));
    }
    document.addEventListener('visibilitychange', function () {
      for (var j = 0; j < charts.length; j++) charts[j].update();
    });
    // print the finished drawing, whatever frame is on screen, then put it back
    window.addEventListener('beforeprint', function () {
      for (var j = 0; j < charts.length; j++) if (charts[j].mod.still != null) charts[j].mod.frame(charts[j].mod.still);
    });
    window.addEventListener('afterprint', function () {
      for (var j = 0; j < charts.length; j++) if (charts[j].started) charts[j].mod.frame(charts[j].t);
    });
    if (qs.has('fps')) fpsMeter();
  }

  function fpsMeter() {
    var d = document.createElement('pre');
    d.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:9;margin:0;padding:4px 8px;background:#fff;color:#000;font:12px monospace';
    document.body.appendChild(d);
    var n = 0, t0 = performance.now(), worst = 0, prev = t0;
    (function loop(now) {
      n++; worst = Math.max(worst, now - prev); prev = now;
      if (now - t0 >= 1000) {
        d.textContent = Math.round(n * 1000 / (now - t0)) + ' fps, worst frame ' + Math.round(worst) + ' ms';
        n = 0; t0 = now; worst = 0;
      }
      requestAnimationFrame(loop);
    })(t0);
  }

  window.Charts = {
    define: function (name, def) { defs[name] = def; }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
