/* The living map of Turners Falls, as one figure.
   The base map is the inline SVG. This file draws what is happening there now
   on two canvases above it: cloud shadows (multiplied) and the live ink.

   Real readings: Open-Meteo (weather) and USGS gauge 01170500 (river flow).
   Calendar: the eagle (all year) and the shad (May and June).
   Left out on purpose: the air traffic and the geese of the first-screen version.

   ?frozen=1   use the embedded 9 Dec 2026 samples instead of fetching
   ?preview=cloud|rain|snow|fog|may   show a weather or season state for design review;
               the readout says it is a preview, not a reading
*/
(function () {
  'use strict';

  var D = window.TF_MAP;
  if (!D || !document.querySelector('#map')) return;

  var root = document.documentElement;
  var q = new URLSearchParams(location.search);
  var FROZEN = q.get('frozen') === '1';
  var HELD = q.has('t');
  var PREVIEW = { cloud: 1, rain: 1, snow: 1, fog: 1, may: 1 }[q.get('preview')] ? q.get('preview') : null;
  var mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var mqDark = window.matchMedia('(prefers-color-scheme: dark)');
  var UNIT = D.unitsPerMetre;
  var TAU = Math.PI * 2;
  var SAMPLE_DAY = '9 Dec 2026';

  /* ---------- readings ---------- */

  var wx = null;      // { time, tempC, windKmh, windFrom, precip, cloud, code }
  var river = null;   // { cfs, time }
  var state = { wx: 'loading', river: 'loading' };

  function readWeather(json) {
    var c = json && json.current;
    if (!c || typeof c.wind_speed_10m !== 'number' || typeof c.temperature_2m !== 'number') return null;
    return {
      time: Date.parse(c.time + (/[zZ]|[+-]\d\d:?\d\d$/.test(c.time) ? '' : 'Z')),
      tempC: c.temperature_2m,
      windKmh: c.wind_speed_10m,
      windFrom: c.wind_direction_10m,
      precip: c.precipitation || 0,
      cloud: c.cloud_cover || 0,
      code: c.weather_code
    };
  }

  function readRiver(json) {
    try {
      var series = json.value.timeSeries;
      for (var i = 0; i < series.length; i++) {
        if (series[i].variable.variableCode[0].value === '00060') {
          var v = series[i].values[0].value[0];
          var cfs = parseFloat(v.value);
          if (!isFinite(cfs) || cfs < 0) return null;
          return { cfs: cfs, time: Date.parse(v.dateTime) };
        }
      }
    } catch (e) { /* fall through */ }
    return null;
  }

  function getJSON(url) {
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, 9000);
    return fetch(url, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .finally(function () { clearTimeout(timer); });
  }

  function loadReadings() {
    if (FROZEN) {
      wx = readWeather(D.samples.weather);
      river = D.samples.river ? { cfs: D.samples.river.cfs, time: Date.parse(D.samples.river.time) } : null;
      state.wx = wx ? 'sample' : 'unavailable';
      state.river = river ? 'sample' : 'unavailable';
      onReadings();
      return;
    }
    getJSON('https://api.open-meteo.com/v1/forecast?latitude=42.6&longitude=-72.55&current=temperature_2m,wind_speed_10m,wind_direction_10m,precipitation,cloud_cover,weather_code')
      .then(function (j) { wx = readWeather(j); state.wx = wx ? 'live' : 'unavailable'; })
      .catch(function () { wx = null; state.wx = 'unavailable'; })
      .then(onReadings);
    getJSON('https://waterservices.usgs.gov/nwis/iv/?format=json&sites=01170500&parameterCd=00060&siteStatus=all')
      .then(function (j) { river = readRiver(j); state.river = river ? 'live' : 'unavailable'; })
      .catch(function () { river = null; state.river = 'unavailable'; })
      .then(onReadings);
  }

  /* what the drawing uses; a preview only changes the picture, never the readout values */
  function cond() {
    var c = {
      wind: wx ? wx.windKmh : 0,
      from: wx ? wx.windFrom : 270,
      cloud: wx ? wx.cloud : 0,
      precip: wx ? wx.precip : 0,
      code: wx ? wx.code : 0,
      cfs: river ? river.cfs : null
    };
    if (PREVIEW === 'cloud') { c.cloud = 70; c.wind = Math.max(c.wind, 14); }
    if (PREVIEW === 'rain') { c.cloud = 90; c.precip = 1.2; c.code = 63; c.wind = Math.max(c.wind, 18); }
    if (PREVIEW === 'snow') { c.cloud = 90; c.precip = 0.6; c.code = 73; c.wind = Math.max(c.wind, 8); }
    if (PREVIEW === 'fog') { c.cloud = 100; c.code = 45; c.wind = Math.min(c.wind, 3); }
    c.rain = (c.code >= 51 && c.code <= 67) || (c.code >= 80 && c.code <= 82) || c.code >= 95 || (c.precip > 0 && !(c.code >= 71 && c.code <= 77) && c.code !== 85 && c.code !== 86);
    c.snow = (c.code >= 71 && c.code <= 77) || c.code === 85 || c.code === 86;
    c.fog = c.code === 45 || c.code === 48;
    return c;
  }

  var SKY = [
    [0, 'clear sky'], [1, 'mainly clear'], [2, 'partly cloudy'], [3, 'overcast'],
    [45, 'fog'], [48, 'freezing fog'], [51, 'light drizzle'], [53, 'drizzle'], [55, 'heavy drizzle'],
    [56, 'freezing drizzle'], [57, 'freezing drizzle'], [61, 'light rain'], [63, 'rain'], [65, 'heavy rain'],
    [66, 'freezing rain'], [67, 'freezing rain'], [71, 'light snow'], [73, 'snow'], [75, 'heavy snow'],
    [77, 'snow grains'], [80, 'rain showers'], [81, 'rain showers'], [82, 'heavy rain showers'],
    [85, 'snow showers'], [86, 'heavy snow showers'], [95, 'thunderstorm'], [96, 'thunderstorm with hail'],
    [99, 'thunderstorm with hail']
  ];
  function skyWord(code) {
    for (var i = 0; i < SKY.length; i++) if (SKY[i][0] === code) return SKY[i][1];
    return '';
  }
  var COMPASS = ['north', 'north-northeast', 'northeast', 'east-northeast', 'east', 'east-southeast', 'southeast', 'south-southeast',
    'south', 'south-southwest', 'southwest', 'west-southwest', 'west', 'west-northwest', 'northwest', 'north-northwest'];
  function compass(deg) { return COMPASS[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16]; }

  var fmtTime, fmtDay;
  try {
    fmtTime = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
    fmtDay = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', day: 'numeric', month: 'short', year: 'numeric' });
  } catch (e) { fmtTime = fmtDay = null; }
  function clock(ms) { return fmtTime ? fmtTime.format(new Date(ms)).toLowerCase() : new Date(ms).toISOString().slice(11, 16) + ' UTC'; }

  function monthInTurnersFalls() {
    if (PREVIEW === 'may') return 5;
    var when = FROZEN && wx ? new Date(wx.time) : new Date();
    try {
      return parseInt(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'numeric' }).format(when), 10);
    } catch (e) { return when.getMonth() + 1; }
  }

  function setText(key, text) {
    var el = document.querySelector('[data-r="' + key + '"]');
    if (el) el.textContent = text;
  }

  function writeReadout() {
    var waitW = state.wx === 'loading', waitR = state.river === 'loading';
    if (wx) {
      var mph = wx.windKmh * 0.621371;
      setText('wind', mph < 1 ? 'Calm' : 'From the ' + compass(wx.windFrom) + ', ' + Math.round(mph) + ' mph');
      var sky = skyWord(wx.code);
      setText('air', Math.round(wx.tempC * 9 / 5 + 32) + ' °F' + (sky ? ', ' + sky : ''));
    } else {
      setText('wind', waitW ? 'Reading…' : 'Unavailable');
      setText('air', waitW ? 'Reading…' : 'Unavailable');
    }
    if (river) {
      setText('river', Math.round(river.cfs).toLocaleString('en-US') + ' ft³/s');
    } else {
      setText('river', waitR ? 'Reading…' : 'Unavailable');
    }

    var when = '';
    if (FROZEN) {
      when = 'Every reading here is a sample from ' + SAMPLE_DAY + (river ? ', ' + clock(river.time) + ' Eastern.' : '.');
    } else if (!waitW && !waitR) {
      if (wx && river) when = 'Weather read at ' + clock(wx.time) + ', river at ' + clock(river.time) + ' Eastern.';
      else if (wx) when = 'Weather read at ' + clock(wx.time) + ' Eastern. The river gauge is unavailable.';
      else if (river) when = 'River read at ' + clock(river.time) + ' Eastern. Weather data is unavailable.';
      else when = 'Live data is unavailable, so the map is still.';
    }
    if (PREVIEW) when = 'Preview of ' + (PREVIEW === 'may' ? 'the May shad run' : PREVIEW) + ' for design review. The picture is not a reading. ' + when;
    setText('when', when);
  }

  /* ---------- small helpers ---------- */

  function rng(seed) {            // mulberry32
    var a = seed >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function frac(x) { return x - Math.floor(x); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function mod(x, m) { return ((x % m) + m) % m; }

  function css(name) { return getComputedStyle(root).getPropertyValue(name).trim(); }

  /* direction of travel on a south-up page, for a compass bearing of travel */
  function screenDir(bearingDeg) {
    var th = bearingDeg * Math.PI / 180;
    return { x: -Math.sin(th), y: Math.cos(th) };
  }

  function polyLength(p) {
    var L = 0;
    for (var i = 2; i < p.length; i += 2) L += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    return L;
  }
  function pointAt(p, d) {
    for (var i = 2; i < p.length; i += 2) {
      var dx = p[i] - p[i - 2], dy = p[i + 1] - p[i - 1];
      var s = Math.hypot(dx, dy);
      if (d <= s || i === p.length - 2) {
        var f = s ? clamp(d / s, 0, 1) : 0;
        return { x: p[i - 2] + dx * f, y: p[i - 1] + dy * f, dx: s ? dx / s : 1, dy: s ? dy / s : 0 };
      }
      d -= s;
    }
    return { x: p[0], y: p[1], dx: 1, dy: 0 };
  }
  function offsetPoly(p, off) {
    var out = new Array(p.length);
    var n = p.length / 2;
    for (var i = 0; i < n; i++) {
      var a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      var dx = p[b * 2] - p[a * 2], dy = p[b * 2 + 1] - p[a * 2 + 1];
      var s = Math.hypot(dx, dy) || 1;
      out[i * 2] = p[i * 2] - dy / s * off;
      out[i * 2 + 1] = p[i * 2 + 1] + dx / s * off;
    }
    return out;
  }
  function strokePoly(ctx, p) {
    ctx.moveTo(p[0], p[1]);
    for (var i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  }

  /* the water ink, straight from the SVG: used to keep river marks on the water */
  var waterEl = document.querySelector('#map .m-water');
  var waterPath = null;
  try { waterPath = new Path2D(waterEl.getAttribute('d')); } catch (e) { waterPath = null; }
  function inWater(mx, my) {
    try { return waterEl.isPointInFill(new DOMPoint(mx, my)); } catch (e) { return true; }
  }

  /* ---------- a scene: one map on the page and its two canvases ---------- */

  function Scene(wrap, opts) {
    this.wrap = wrap;
    this.svg = wrap.querySelector('svg.map');
    this.shadeCv = wrap.querySelector('canvas.shade');
    this.liveCv = wrap.querySelector('canvas.live');
    this.shade = this.shadeCv.getContext('2d');
    this.live = this.liveCv.getContext('2d');
    this.opts = opts;
    this.visible = true;
    this.frame = 0;
    this.resize();
  }

  Scene.prototype.resize = function () {
    var wr = this.wrap.getBoundingClientRect();
    var m = this.svg.getScreenCTM();
    if (!m || !wr.width) return;
    this.W = wr.width; this.H = wr.height;
    this.viewH = this.opts.hero ? Math.min(this.H, window.innerHeight) : this.H;
    this.k = m.a;                               // px per map unit
    this.ox = m.e - wr.left; this.oy = m.f - wr.top;
    this.ppm = this.k * UNIT;                   // px per metre
    this.z = this.ppm / 0.214;                  // size relative to the first screen at 1440 wide
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.liveCv.width = Math.round(this.W * dpr); this.liveCv.height = Math.round(this.H * dpr);
    this.shadeCv.width = Math.round(this.W); this.shadeCv.height = Math.round(this.H);

    var self = this;
    function px(flat) {
      var out = new Array(flat.length);
      for (var i = 0; i < flat.length; i += 2) {
        out[i] = flat[i] * self.k + self.ox;
        out[i + 1] = flat[i + 1] * self.k + self.oy;
      }
      return out;
    }
    function onScreen(p) {
      for (var i = 0; i < p.length; i += 2) {
        if (p[i] > -80 && p[i] < self.W + 80 && p[i + 1] > -80 && p[i + 1] < self.H + 80) return true;
      }
      return false;
    }
    var lane = clamp(9 * this.z, 6, 26);
    this.flowLines = [];
    D.rivers.forEach(function (r) {
      if (polyLength(r) < 150 * UNIT) return;      // short connecting pieces only add clutter
      var p = px(r);
      if (!onScreen(p)) return;
      var long = polyLength(p) > 120 * self.z;
      self.flowLines.push({ p: p, w: 1 });
      if (long) {
        self.flowLines.push({ p: offsetPoly(p, lane), w: 1 });
        self.flowLines.push({ p: offsetPoly(p, -lane), w: 1 });
      }
    });
    D.canals.forEach(function (r) {
      var p = px(r);
      if (onScreen(p)) self.flowLines.push({ p: p, w: 0.8, canal: true });
    });
    this.corridor = D.rivers.map(px).filter(onScreen);
    this.dam = px(D.dam);
    this.damLen = polyLength(this.dam);
    this.fishways = D.fishways.map(px);
    this.eagle = D.eagle ? { x: D.eagle[0] * this.k + this.ox, y: D.eagle[1] * this.k + this.oy, r: Math.min(D.eagle[2] * 0.62, 250 * UNIT) * this.k } : null;

    // downstream side of the dam: away from the cove
    if (this.dam.length >= 4 && this.eagle) {
      var a = pointAt(this.dam, this.damLen / 2);
      var nx = -a.dy, ny = a.dx;
      if ((this.eagle.x - a.x) * nx + (this.eagle.y - a.y) * ny > 0) { nx = -nx; ny = -ny; }
      this.damN = { x: nx, y: ny };
    }

    // keep the live ink out from under the words
    this.avoid = [];
    if (this.opts.hero && window.innerWidth > 900) {
      ['.hero-text', '.readout', '.credit'].forEach(function (sel) {
        var el = document.querySelector(sel);
        if (!el) return;
        var r = el.getBoundingClientRect();
        var padTop = sel === '.hero-text' ? parseFloat(getComputedStyle(el).paddingTop) || 0 : 0;
        self.avoid.push({ x: r.left - wr.left - 14, y: r.top - wr.top + padTop - 12, w: r.width + 28, h: r.height - padTop + 24 });
      });
    }

    this.ink = { live: css('--live'), flow: css('--flow'), spill: css('--spill'), land: css('--land'), shade: css('--shade'), water: css('--water'), onWater: css('--on-water') };
    this.school = null;
    this.fogLayer = null;
    this.makeClouds();
  };

  Scene.prototype.makeClouds = function () {
    var r = rng(this.opts.hero ? 7 : 19);
    this.clouds = [];
    for (var i = 0; i < 9; i++) {
      var lumps = [];
      var n = 5 + Math.floor(r() * 4);
      var wide = 70 + r() * 80;
      for (var j = 0; j < n; j++) {
        lumps.push({ x: (j / (n - 1) - 0.5) * wide * 2.2 + (r() - 0.5) * 18, y: (r() - 0.5) * wide * 0.6, r: wide * (0.34 + r() * 0.3) });
      }
      this.clouds.push({ u: r(), v: r(), lumps: lumps });
    }
  };

  /* clip so nothing in the live ink is drawn behind the text blocks */
  Scene.prototype.clipAwayFromText = function (ctx) {
    if (!this.avoid.length) return;
    ctx.beginPath();
    ctx.rect(0, 0, this.W, this.H);
    this.avoid.forEach(function (a) { ctx.rect(a.x, a.y, a.w, a.h); });
    ctx.clip('evenodd');
  };

  Scene.prototype.drawShade = function (t, c) {
    var ctx = this.shade;
    var n = Math.round(clamp(c.cloud, 0, 100) / 100 * this.clouds.length);
    if (!n) {                       // clear sky: take the blended layer away altogether
      if (this.shadeCv.style.display !== 'none') this.shadeCv.style.display = 'none';
      return;
    }
    if (this.shadeCv.style.display === 'none') this.shadeCv.style.display = '';
    ctx.clearRect(0, 0, this.W, this.H);
    var dir = screenDir(c.from + 180);
    var perp = { x: -dir.y, y: dir.x };
    var speed = c.wind / 3.6 * this.ppm * 4;        // four times real, so the drift can be seen
    var M = 260 * this.z;
    var cx = this.W / 2, cy = this.H / 2;
    var along = Math.abs(dir.x) * this.W + Math.abs(dir.y) * this.H + 2 * M;
    var across = Math.abs(perp.x) * this.W + Math.abs(perp.y) * this.H;
    // Each shadow travels along one lane, downwind. Lanes that would carry a shadow
    // under the name and intro are left out when enough of the sky is left.
    var lanes = [[-across / 2, across / 2]];
    var block = this.avoid[0];
    if (block) {
      var lo = Infinity, hi = -Infinity;
      [[block.x, block.y], [block.x + block.w, block.y], [block.x, block.y + block.h], [block.x + block.w, block.y + block.h]].forEach(function (p) {
        var v = (p[0] - cx) * perp.x + (p[1] - cy) * perp.y;
        lo = Math.min(lo, v); hi = Math.max(hi, v);
      });
      lo -= 105 * this.z; hi += 105 * this.z;
      var open = [];
      if (lo > -across / 2) open.push([-across / 2, Math.min(lo, across / 2)]);
      if (hi < across / 2) open.push([Math.max(hi, -across / 2), across / 2]);
      var room = open.reduce(function (sum, l) { return sum + l[1] - l[0]; }, 0);
      if (room > across * 0.25) lanes = open;
    }
    var total = lanes.reduce(function (sum, l) { return sum + l[1] - l[0]; }, 0);
    ctx.fillStyle = this.ink.shade;
    for (var i = 0; i < n; i++) {
      var cl = this.clouds[i];
      var want = cl.v * total, v = lanes[0][0];
      for (var j = 0; j < lanes.length; j++) {
        var span = lanes[j][1] - lanes[j][0];
        if (want <= span) { v = lanes[j][0] + want; break; }
        want -= span;
      }
      var a = mod(cl.u * along + speed * t, along) - along / 2;
      var x = cx + dir.x * a + perp.x * v, y = cy + dir.y * a + perp.y * v;
      ctx.beginPath();
      for (var k = 0; k < cl.lumps.length; k++) {
        var l = cl.lumps[k];
        ctx.moveTo(x + (l.x + l.r) * this.z, y + l.y * this.z);
        ctx.arc(x + l.x * this.z, y + l.y * this.z, l.r * this.z, 0, TAU);
      }
      ctx.fill();
    }
  };

  Scene.prototype.drawFlow = function (ctx, t, c) {
    if (c.cfs == null) return;
    var v = clamp(5 + c.cfs / 1100, 5, 70) * Math.sqrt(this.z);
    var dash = 11 * Math.sqrt(this.z), gap = 31 * Math.sqrt(this.z);
    ctx.save();
    ctx.strokeStyle = this.ink.flow;
    ctx.lineCap = 'butt';
    for (var i = 0; i < this.flowLines.length; i++) {
      var f = this.flowLines[i];
      ctx.lineWidth = 1.15 * f.w * Math.sqrt(this.z);
      ctx.setLineDash([dash, gap]);
      ctx.lineDashOffset = -(v * (f.canal ? 0.7 : 1) * t) + i * 11;
      ctx.beginPath();
      strokePoly(ctx, f.p);
      ctx.stroke();
    }
    ctx.restore();
  };

  /* the spill: a comb of fine lines off the downstream face of the dam.
     More water in the river, more lines and longer ones. */
  Scene.prototype.drawSpill = function (ctx, t, c) {
    if (c.cfs == null || !this.damN || this.dam.length < 4) return;
    var hard = clamp((c.cfs - 2000) / 60000, 0.04, 1);      // how hard the dam spills
    var zz = Math.sqrt(this.z);
    var gap = clamp(7 - 4.5 * hard, 2.5, 7) * zz;
    var n = Math.floor(this.damLen / gap);
    var reach = (22 + 150 * hard) * this.ppm;
    var r = rng(41);
    ctx.save();
    ctx.strokeStyle = this.ink.spill;
    ctx.lineWidth = Math.max(1, 0.95 * zz);
    ctx.lineCap = 'butt';
    ctx.setLineDash([5 * zz, 3 * zz]);
    for (var i = 0; i < n; i++) {
      var ph = r();
      var a = pointAt(this.dam, (i + 0.5) * gap);
      var len = reach * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * (1.1 + ph) + ph * 40)));
      ctx.lineDashOffset = -(t * (12 + 34 * hard) * zz) + ph * 20;
      ctx.beginPath();
      ctx.moveTo(a.x + this.damN.x * 1.5, a.y + this.damN.y * 1.5);
      ctx.lineTo(a.x + this.damN.x * len, a.y + this.damN.y * len);
      ctx.stroke();
    }
    ctx.restore();
  };

  Scene.prototype.drawWind = function (ctx, t, c) {
    if (c.wind < 1.5) return;
    var dir = screenDir(c.from + 180);
    var perp = { x: -dir.y, y: dir.x };
    var z = Math.sqrt(this.z);
    var speed = (9 + c.wind * 1.1) * z;
    var len = clamp(10 + c.wind * 0.9, 12, 46) * z;
    var n = Math.round(clamp(8 + c.wind * 1.2, 8, 44) * (this.opts.hero ? 1 : 0.5));
    var M = 60, Wd = this.W + 2 * M, Hd = this.H + 2 * M;
    var r = rng(this.opts.hero ? 3 : 5);
    ctx.save();
    ctx.strokeStyle = this.ink.live;
    ctx.fillStyle = this.ink.live;
    ctx.lineWidth = 1.25;
    ctx.lineCap = 'round';
    // wind marks: short strokes with a chevron, drifting downwind, each one coming and going
    for (var i = 0; i < n; i++) {
      var u = r(), v = r(), ph = r(), life = 5 + r() * 4;
      var x = mod(u * Wd + dir.x * speed * t, Wd) - M;
      var y = mod(v * Hd + dir.y * speed * t, Hd) - M;
      var a = Math.sin(Math.PI * frac(t / life + ph));
      ctx.globalAlpha = a * a * 0.9;
      ctx.beginPath();
      ctx.moveTo(x - dir.x * len, y - dir.y * len);
      ctx.lineTo(x, y);
      ctx.moveTo(x - dir.x * 5 + perp.x * 3.2, y - dir.y * 5 + perp.y * 3.2);
      ctx.lineTo(x, y);
      ctx.lineTo(x - dir.x * 5 - perp.x * 3.2, y - dir.y * 5 - perp.y * 3.2);
      ctx.stroke();
    }
    // the wind line: a long arc square to the wind, barbed on its lee side, crossing at the wind's pace
    if (this.opts.hero) {
      var period = clamp(2400 / (9 + c.wind), 60, 180);
      var s = frac(t / period + 0.44);
      var cx = this.W * 0.5, cy = this.viewH * 0.27;
      var span = Math.abs(dir.x) * this.W + Math.abs(dir.y) * this.viewH + 300;
      var ax = cx + dir.x * (s - 0.5) * span, ay = cy + dir.y * (s - 0.5) * span;
      var R = this.viewH * 0.82;
      var edge = Math.min(1, Math.min(s, 1 - s) * 9);
      for (var kArc = 0; kArc < 3; kArc++) {
        var back = kArc * 24 * z;
        var half = (kArc === 0 ? 0.3 : 0.26 - kArc * 0.05);
        var ccx = ax - dir.x * (R + back), ccy = ay - dir.y * (R + back);
        ctx.globalAlpha = edge * (kArc === 0 ? 1 : 0.8);
        ctx.lineWidth = kArc === 0 ? 1.7 : 1;
        ctx.beginPath();
        for (var j = 0; j <= 40; j++) {
          var ang = -half + (2 * half) * j / 40;
          var qx = ccx + R * (Math.cos(ang) * dir.x + Math.sin(ang) * perp.x);
          var qy = ccy + R * (Math.cos(ang) * dir.y + Math.sin(ang) * perp.y);
          if (j === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy);
        }
        ctx.stroke();
        if (kArc === 0) {
          var teeth = 9;
          for (var m = 0; m < teeth; m++) {
            var an = -half + (2 * half) * (m + 0.5) / teeth;
            var rx = Math.cos(an) * dir.x + Math.sin(an) * perp.x, ry = Math.cos(an) * dir.y + Math.sin(an) * perp.y;
            var tx = -Math.sin(an) * dir.x + Math.cos(an) * perp.x, ty = -Math.sin(an) * dir.y + Math.cos(an) * perp.y;
            var bx = ccx + R * rx, by = ccy + R * ry;
            ctx.beginPath();
            ctx.moveTo(bx - tx * 6.5, by - ty * 6.5);
            ctx.lineTo(bx + rx * 9.5, by + ry * 9.5);
            ctx.lineTo(bx + tx * 6.5, by + ty * 6.5);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }
    ctx.restore();
  };

  Scene.prototype.drawRain = function (ctx, t, c) {
    if (!c.rain && !c.snow) return;
    var wdir = screenDir(c.from + 180);
    var r = rng(77);
    var M = 40, Wd = this.W + 2 * M, Hd = this.H + 2 * M;
    ctx.save();
    ctx.strokeStyle = this.ink.live;
    ctx.fillStyle = this.ink.live;
    ctx.lineCap = 'butt';
    if (c.rain) {
      // rain: slanted hatching, leaning with the wind
      var lean = clamp(c.wind / 40, 0, 0.7) * wdir.x + 0.18;
      var dx = lean, dy = 1, s = Math.hypot(dx, dy); dx /= s; dy /= s;
      var n = Math.round(clamp(110 + c.precip * 130, 110, 420) * this.W * this.H / (1440 * 1000));
      var fall = 95;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      for (var i = 0; i < n; i++) {
        var u = r(), v = r(), L = 12 + r() * 12;
        var x = mod(u * Wd + dx * fall * t, Wd) - M, y = mod(v * Hd + dy * fall * t, Hd) - M;
        ctx.moveTo(x, y);
        ctx.lineTo(x - dx * L, y - dy * L);
      }
      ctx.stroke();
    } else {
      // snow: dots, slow
      var ns = Math.round(clamp(140 + c.precip * 200, 140, 420) * this.W * this.H / (1440 * 1000));
      ctx.globalAlpha = 0.75;
      for (var k2 = 0; k2 < ns; k2++) {
        var u2 = r(), v2 = r(), ph = r();
        var x2 = mod(u2 * Wd + (wdir.x * c.wind * 0.6 + Math.sin(t * 0.7 + ph * 9) * 5) * t * 0.2 + Math.sin(t * 0.6 + ph * TAU) * 7, Wd) - M;
        var y2 = mod(v2 * Hd + 16 * t * (0.7 + ph * 0.6), Hd) - M;
        ctx.beginPath();
        ctx.arc(x2, y2, 1.15, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  };

  /* fog: fine horizontal hatching that keeps to the river */
  Scene.prototype.drawFog = function (ctx, t, c) {
    if (!c.fog || !this.corridor.length) return;
    if (!this.fogLayer) {
      var cv = document.createElement('canvas');
      cv.width = Math.round(this.W); cv.height = Math.round(this.H);
      var g = cv.getContext('2d');
      g.strokeStyle = this.ink.live;
      g.lineWidth = 1;
      g.beginPath();
      for (var y = 2.5; y < this.H; y += 5) { g.moveTo(0, y); g.lineTo(this.W, y); }
      g.stroke();
      g.globalCompositeOperation = 'destination-in';
      g.lineWidth = 95 * this.z; g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = '#000';
      g.beginPath();
      this.corridor.forEach(function (p) { strokePoly(g, p); });
      g.stroke();
      this.fogLayer = cv;
    }
    ctx.save();
    ctx.globalAlpha = 0.5 + 0.12 * Math.sin(t * 0.4);
    ctx.drawImage(this.fogLayer, 0, 0, this.W, this.H);
    ctx.restore();
  };

  function label(ctx, sc, text, x, y, italic, halo) {
    ctx.save();
    ctx.font = (italic ? 'italic 500 ' : '600 ') + '14px Literata, "Iowan Old Style", Palatino, Georgia, serif';
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'round';
    // both live labels sit on water: light ink with a water halo, as the map's own water names
    ctx.strokeStyle = sc.ink.water;
    ctx.fillStyle = sc.ink.onWater;
    ctx.globalAlpha = 1;
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  Scene.prototype.drawEagle = function (ctx, t) {
    var e = this.eagle;
    if (!e || e.x < -60 || e.x > this.W + 60 || e.y < -60 || e.y > this.H + 60) return;
    var a = t * TAU / 27;
    ctx.save();
    ctx.strokeStyle = this.ink.live;
    ctx.fillStyle = this.ink.live;
    ctx.lineWidth = 1.1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    var x = e.x + Math.cos(a) * e.r, y = e.y + Math.sin(a) * e.r;
    ctx.translate(x, y);
    ctx.rotate(a + Math.PI / 2);                 // facing along the circle
    var s = clamp(Math.sqrt(this.z), 1, 1.8);
    ctx.scale(s, s);
    // a soaring bird seen from above: broad wings, short tail
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.quadraticCurveTo(2, -2.5, 0.5, -10);
    ctx.quadraticCurveTo(-2.5, -4, -2.2, -1.2);
    ctx.lineTo(-6, -1.6); ctx.lineTo(-6, 1.6); ctx.lineTo(-2.2, 1.2);
    ctx.quadraticCurveTo(-2.5, 4, 0.5, 10);
    ctx.quadraticCurveTo(2, 2.5, 5, 0);
    ctx.fill();
    ctx.restore();
    label(ctx, this, 'bald eagle', e.x + e.r + 9, e.y + 4, true);
  };

  function fish(ctx, x, y, ang, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.2, 1.7, 0, 0, TAU);
    ctx.moveTo(-3.6, 0); ctx.lineTo(-6.6, -2.1); ctx.lineTo(-6.6, 2.1); ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* shad: in May and June only */
  Scene.prototype.drawShad = function (ctx, t) {
    var mth = monthInTurnersFalls();
    if (mth !== 5 && mth !== 6) return;
    if (!this.damN || this.dam.length < 4) return;
    var s = clamp(Math.sqrt(this.z) * 0.85, 0.8, 1.9);
    var self = this;
    if (!this.school) {
      // places in the water below the dam for the school to hold
      var r = rng(23);
      this.school = [];
      for (var tries = 0; tries < 300 && this.school.length < 18; tries++) {
        var a = pointAt(this.dam, (0.05 + 0.9 * r()) * this.damLen);
        var d = (16 + r() * 150) * this.ppm;
        var x = a.x + this.damN.x * d, y = a.y + this.damN.y * d;
        if (inWater((x - this.ox) / this.k, (y - this.oy) / this.k)) this.school.push({ x: x, y: y, ph: r() });
      }
    }
    ctx.save();
    ctx.fillStyle = this.ink.live;
    var up = Math.atan2(-this.damN.y, -this.damN.x);      // nosing upstream
    var cx = 0, cy = 0;
    this.school.forEach(function (f) {
      var w = Math.sin(t * 1.3 + f.ph * 9);
      fish(ctx, f.x + self.damN.y * w * 2.5 * s + self.damN.x * Math.sin(t * 0.8 + f.ph * TAU) * 3 * s,
        f.y - self.damN.x * w * 2.5 * s + self.damN.y * Math.sin(t * 0.8 + f.ph * TAU) * 3 * s, up + w * 0.25, s);
      cx += f.x; cy += f.y;
    });
    // and climbing the ladders
    for (var i = 0; i < this.fishways.length; i++) {
      var p = this.fishways[i];
      var L = polyLength(p);
      if (L < 6) continue;
      var k = Math.max(1, Math.round(L / (18 * s)));
      for (var j = 0; j < k; j++) {
        var along = frac(t * 0.05 + j / k + i * 0.31);
        var q2 = pointAt(p, (1 - along) * L);
        fish(ctx, q2.x, q2.y, Math.atan2(-q2.dy, -q2.dx), s * 0.85);
      }
    }
    ctx.restore();
    if (this.school.length) {
      label(ctx, this, 'shad', cx / this.school.length + this.damN.x * 95 * this.ppm - 10, cy / this.school.length + this.damN.y * 95 * this.ppm + 6 * s, true);
    }
  };

  Scene.prototype.draw = function (t, still) {
    var c = cond();
    var ctx = this.live;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.W, this.H);
    if (still || this.frame % 3 === 0) this.drawShade(t, c);
    this.frame++;
    ctx.save();
    if (waterPath) {            // flow lines and the spill stay on the water
      ctx.setTransform(this.dpr * this.k, 0, 0, this.dpr * this.k, this.dpr * this.ox, this.dpr * this.oy);
      ctx.clip(waterPath);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
    this.drawFlow(ctx, t, c);
    this.drawSpill(ctx, t, c);
    ctx.restore();
    ctx.save();
    this.clipAwayFromText(ctx);
    this.drawFog(ctx, t, c);
    this.drawWind(ctx, t, c);
    this.drawRain(ctx, t, c);
    this.drawEagle(ctx, t);
    this.drawShad(ctx, t);
    ctx.restore();
  };

  /* ---------- run ---------- */

  var scenes = [];
  var wrap = document.getElementById('tf-map');
  if (wrap) scenes.push(new Scene(wrap, { hero: false }));

  var sim = FROZEN ? 15.5 : 20 + (Date.now() / 1000) % 600;   // frozen: a fixed moment, so screenshots repeat
  var last = null, raf = 0;

  function still() { return mqReduce.matches; }

  function drawAll(isStill) {
    for (var i = 0; i < scenes.length; i++) {
      if (isStill || scenes[i].visible) scenes[i].draw(sim, isStill);
    }
  }

  function tick(now) {
    raf = 0;
    if (document.hidden || still()) { last = null; return; }
    if (last != null) sim += Math.min(0.1, (now - last) / 1000);
    last = now;
    drawAll(false);
    raf = requestAnimationFrame(tick);
  }
  function start() {
    if (still()) { drawAll(true); return; }
    if (!raf && !document.hidden) { last = null; raf = requestAnimationFrame(tick); }
  }
  function onReadings() { writeReadout(); if (still()) drawAll(true); }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; last = null; } else start();
  });
  if (mqReduce.addEventListener) mqReduce.addEventListener('change', start);
  if (mqDark.addEventListener) mqDark.addEventListener('change', function () { scenes.forEach(function (s) { s.resize(); }); drawAll(true); });
  document.addEventListener('themechange', function () { scenes.forEach(function (s) { s.resize(); }); drawAll(true); });

  /* Lay out again in the same frame as the change, never later: the canvases are placed
     from the SVG's position, so a late relayout would show the live layer off the map. */
  function relayout() {
    scenes.forEach(function (s) { s.resize(); });
    drawAll(true);
  }
  window.addEventListener('resize', relayout);
  window.addEventListener('load', relayout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);
  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(relayout);
    scenes.forEach(function (s) { ro.observe(s.wrap); });
  }

  if ('IntersectionObserver' in window && !HELD) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        scenes.forEach(function (s) { if (s.wrap === e.target) s.visible = e.isIntersecting; });
      });
    }, { rootMargin: '80px' });
    scenes.forEach(function (s) { io.observe(s.wrap); });
  }

  writeReadout();
  loadReadings();
  drawAll(true);
  root.classList.add('map-ready');
  start();

})();
