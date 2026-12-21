/* Własny wykres świecowy na <canvas> (zamiennik TradingView Lightweight Charts — brak możliwości instalacji pakietów).
   Panele: cena (świece + SMA20/50/200 + Bollinger + poziomy), wolumen, RSI, MACD. Crosshair, przesuwanie i przybliżanie (wheel / pinch). */
(function () {
  'use strict';
  var C = { bg: '#111a2c', grid: '#1f2d4a', tx: '#8fa3c4', up: '#34d399', dn: '#f87171', sma20: '#fbbf24', sma50: '#60a5fa', sma200: '#c084fc', bb: '#64748b', acc: '#2dd4bf' };

  function fmt(n, d) { return n == null || !isFinite(n) ? '—' : Number(n).toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function dec(p) { return p >= 1000 ? 0 : p >= 100 ? 1 : p >= 1 ? 2 : 4; }

  function CandleChart(host, opts) {
    this.host = host; this.opts = opts || {};
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('role', 'img');
    host.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.data = null; this.view = { from: 0, to: 0 }; this.cross = null;
    this.show = { sma20: true, sma50: true, sma200: false, bb: false, levels: true, vol: true, rsi: true, macd: false };
    var self = this;
    this.ro = new ResizeObserver(function () { self.draw(); });
    this.ro.observe(host);
    this._bind();
  }

  CandleChart.prototype.set = function (a) {
    this.data = a; var n = a.candles.length; var w = this.opts.bars || 120;
    this.view = { from: Math.max(0, n - w), to: n };
    this.canvas.setAttribute('aria-label', (a.closeOnly ? 'Wykres liniowy ' : 'Wykres świecowy ') + a.name + ', interwał ' + a.interval + (a.mode === 'demo' ? ' (dane DEMO)' : ''));
    this.draw();
  };
  CandleChart.prototype.toggle = function (k, v) { this.show[k] = v; this.draw(); };
  CandleChart.prototype.destroy = function () { this.ro.disconnect(); };

  CandleChart.prototype._idx = function (x) {
    var L = this.layout; if (!L) return 0;
    var n = this.view.to - this.view.from;
    var i = Math.floor(((x - L.x0) / (L.x1 - L.x0)) * n) + this.view.from;
    return Math.max(this.view.from, Math.min(this.view.to - 1, i));
  };

  CandleChart.prototype._bind = function () {
    var self = this, cv = this.canvas, drag = null, pinch = null;
    cv.addEventListener('pointermove', function (e) {
      var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (drag && e.pointerType === 'mouse') {
        var n = self.view.to - self.view.from, dx = Math.round(((x - drag.x) / (self.layout.x1 - self.layout.x0)) * n);
        var from = Math.max(0, Math.min(self.data.candles.length - n, drag.from - dx)); self.view = { from: from, to: from + n };
      }
      self.cross = { x: x, y: y }; self.draw();
    });
    cv.addEventListener('pointerdown', function (e) { var r = cv.getBoundingClientRect(); drag = { x: e.clientX - r.left, from: self.view.from }; if (e.pointerType === 'mouse') cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointerup', function () { drag = null; });
    cv.addEventListener('pointerleave', function () { self.cross = null; drag = null; self.draw(); });
    cv.addEventListener('wheel', function (e) {
      if (!self.data) return; e.preventDefault();
      self.zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, self._idx(e.clientX - cv.getBoundingClientRect().left));
    }, { passive: false });
    cv.addEventListener('touchstart', function (e) { if (e.touches.length === 2) pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); });
    cv.addEventListener('touchmove', function (e) {
      if (e.touches.length === 2 && pinch) { e.preventDefault(); var d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); self.zoom(pinch / d, Math.floor((self.view.from + self.view.to) / 2)); pinch = d; }
    }, { passive: false });
    cv.addEventListener('touchend', function () { pinch = null; });
    cv.tabIndex = 0;
    cv.addEventListener('keydown', function (e) {
      if (!self.data) return; var n = self.view.to - self.view.from, tot = self.data.candles.length, s = Math.max(1, Math.round(n / 10));
      if (e.key === 'ArrowLeft') { var f = Math.max(0, self.view.from - s); self.view = { from: f, to: f + n }; }
      else if (e.key === 'ArrowRight') { var f2 = Math.min(tot - n, self.view.from + s); self.view = { from: f2, to: f2 + n }; }
      else if (e.key === '+') self.zoom(1 / 1.2, self.view.to - 1); else if (e.key === '-') self.zoom(1.2, self.view.to - 1); else return;
      e.preventDefault(); self.draw();
    });
  };

  CandleChart.prototype.zoom = function (f, center) {
    var tot = this.data.candles.length, n = this.view.to - this.view.from, nn = Math.max(20, Math.min(tot, Math.round(n * f)));
    var rel = (center - this.view.from) / n, from = Math.round(center - rel * nn);
    from = Math.max(0, Math.min(tot - nn, from)); this.view = { from: from, to: from + nn }; this.draw();
  };

  CandleChart.prototype.draw = function () {
    var a = this.data, host = this.host; if (!a) return;
    var dpr = window.devicePixelRatio || 1, W = Math.max(280, host.clientWidth);
    var panels = [{ id: 'price', h: 1 }];
    if (this.show.vol && !(this.data && this.data.closeOnly)) panels.push({ id: 'vol', h: 0.22 });
    if (this.show.rsi) panels.push({ id: 'rsi', h: 0.3 });
    if (this.show.macd) panels.push({ id: 'macd', h: 0.3 });
    var H = Math.round(Math.max(300, Math.min(620, W * (W < 600 ? 0.95 : 0.52))) * (1 + (panels.length - 1) * 0.0) + (panels.length - 1) * (W < 600 ? 50 : 70));
    var cv = this.canvas; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.height = H + 'px';
    var g = this.ctx; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
    g.font = '11px system-ui,sans-serif'; g.textBaseline = 'middle';
    var padL = 6, padR = 58, padT = 8, padB = 18, x0 = padL, x1 = W - padR;
    var totalH = H - padT - padB, sumW = panels.reduce(function (s, p) { return s + p.h; }, 0), y = padT, gap = 6;
    panels.forEach(function (p) { p.y0 = y; p.hh = (totalH - gap * (panels.length - 1)) * (p.h / sumW); y += p.hh + gap; });
    this.layout = { x0: x0, x1: x1 };
    var v = this.view, n = v.to - v.from, step = (x1 - x0) / n, cw = Math.max(1, Math.min(14, step * 0.7));
    var X = function (i) { return x0 + (i - v.from + 0.5) * step; };
    var cs = a.candles, lastPx = a.candles[a.candles.length - 1][4], d = dec(a.last.price || cs[cs.length - 1][4]);
    var self = this;

    // --- cena ---
    var P = panels[0], lo = Infinity, hi = -Infinity;
    for (var i = v.from; i < v.to; i++) { lo = Math.min(lo, cs[i][3]); hi = Math.max(hi, cs[i][2]); }
    if (this.show.bb) for (var j = v.from; j < v.to; j++) { var u = a.series.bbUpper[j], l = a.series.bbLower[j]; if (u != null) hi = Math.max(hi, u); if (l != null) lo = Math.min(lo, l); }
    var m = (hi - lo) * 0.06 || 1; lo -= m; hi += m;
    var PY = function (p) { return P.y0 + (1 - (p - lo) / (hi - lo)) * P.hh; };
    g.strokeStyle = C.grid; g.fillStyle = C.tx; g.lineWidth = 1; g.textAlign = 'left';
    for (var t = 0; t <= 4; t++) { var pv = lo + ((hi - lo) * t) / 4, yy = Math.round(PY(pv)) + 0.5; g.beginPath(); g.moveTo(x0, yy); g.lineTo(x1, yy); g.stroke(); g.fillText(fmt(pv, d), x1 + 4, yy); }
    // oś czasu
    var tl = Math.max(1, Math.floor(n / (W < 600 ? 3 : 6)));
    g.textAlign = 'center';
    for (var k = v.from; k < v.to; k += tl) { var dt = new Date(cs[k][0]); g.fillText(a.interval === '1h' || a.interval === '15min' ? dt.toISOString().slice(5, 16).replace('T', ' ') : dt.toISOString().slice(0, 10), Math.min(X(k), x1 - 30), H - 8); }
    // Bollinger
    function line(arr, color, w) {
      g.beginPath(); var st = false; g.strokeStyle = color; g.lineWidth = w || 1.2;
      for (var q = v.from; q < v.to; q++) { var val = arr[q]; if (val == null) { st = false; continue; } var px = X(q), py = PY(val); if (!st) { g.moveTo(px, py); st = true; } else g.lineTo(px, py); }
      g.stroke();
    }
    if (this.show.bb) { line(a.series.bbUpper, C.bb, 1); line(a.series.bbLower, C.bb, 1); }
    // poziomy
    var near = a.levels.slice().sort(function (p, q) { return Math.abs(p.price - lastPx) - Math.abs(q.price - lastPx); }).slice(0, 4);
    if (this.show.levels) near.forEach(function (lv) { if (lv.price < lo || lv.price > hi) return; var ly = Math.round(PY(lv.price)) + 0.5; g.setLineDash([5, 4]); g.strokeStyle = lv.kind === 'support' ? C.up : C.dn; g.globalAlpha = 0.7; g.beginPath(); g.moveTo(x0, ly); g.lineTo(x1, ly); g.stroke(); g.globalAlpha = 1; g.setLineDash([]); g.fillStyle = lv.kind === 'support' ? C.up : C.dn; g.textAlign = 'left'; g.fillText((lv.kind === 'support' ? 'W ' : 'O ') + fmt(lv.price, d), x0 + 4, ly - 7); });
    // świece (albo linia, gdy źródło podaje tylko kursy zamknięcia)
    if (a.closeOnly) line(cs.map(function (r) { return r[4]; }), '#e6edf7', 1.8);
    else for (var c = v.from; c < v.to; c++) {
      var o = cs[c][1], h = cs[c][2], l2 = cs[c][3], cl = cs[c][4], up = cl >= o, col = up ? C.up : C.dn, cx = X(c);
      g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 1;
      g.beginPath(); g.moveTo(Math.round(cx) + 0.5, PY(h)); g.lineTo(Math.round(cx) + 0.5, PY(l2)); g.stroke();
      var top = PY(Math.max(o, cl)), bh = Math.max(1, Math.abs(PY(o) - PY(cl)));
      if (up) { g.fillStyle = C.bg; g.fillRect(cx - cw / 2, top, cw, bh); g.strokeRect(cx - cw / 2 + 0.5, top + 0.5, Math.max(1, cw - 1), Math.max(1, bh - 1)); } else g.fillRect(cx - cw / 2, top, cw, bh);
    }
    if (this.show.sma20) line(a.series.sma20, C.sma20); if (this.show.sma50) line(a.series.sma50, C.sma50); if (this.show.sma200) line(a.series.sma200, C.sma200);
    // znaczniki luk i wybić
    g.textAlign = 'center';
    a.breakouts.forEach(function (b) { var idx = cs.findIndex(function (r) { return r[0] === b.t; }); if (idx < v.from || idx >= v.to) return; g.fillStyle = b.status === 'fałszywe' ? C.dn : C.acc; g.fillText(b.status === 'fałszywe' ? '✕' : b.dir === 'up' ? '▲' : '▼', X(idx), b.dir === 'up' ? PY(cs[idx][3]) + 12 : PY(cs[idx][2]) - 12); });
    // ostatnia cena
    var lastC = cs[cs.length - 1][4], ly2 = PY(lastC);
    if (ly2 > P.y0 && ly2 < P.y0 + P.hh) { g.fillStyle = lastC >= cs[cs.length - 1][1] ? C.up : C.dn; g.fillRect(x1, ly2 - 8, padR - 2, 16); g.fillStyle = '#04120e'; g.textAlign = 'left'; g.fillText(fmt(lastC, d), x1 + 4, ly2); }
    // legenda
    g.textAlign = 'left'; var lx = x0 + 4, ly0 = P.y0 + 10;
    [['SMA20', C.sma20, 'sma20'], ['SMA50', C.sma50, 'sma50'], ['SMA200', C.sma200, 'sma200']].forEach(function (L) { if (self.show[L[2]]) { g.fillStyle = L[1]; g.fillText('● ' + L[0], lx, ly0 + (self.show.levels ? 12 : 0)); lx += 62; } });

    // --- wolumen ---
    var pi = 1, Vp = panels.find(function (p) { return p.id === 'vol'; });
    if (Vp) {
      var mv = 0; for (var q1 = v.from; q1 < v.to; q1++) mv = Math.max(mv, cs[q1][5] || 0);
      for (var q2 = v.from; q2 < v.to; q2++) { var vh = mv ? ((cs[q2][5] || 0) / mv) * Vp.hh : 0; g.fillStyle = cs[q2][4] >= cs[q2][1] ? 'rgba(52,211,153,.45)' : 'rgba(248,113,113,.45)'; g.fillRect(X(q2) - cw / 2, Vp.y0 + Vp.hh - vh, cw, vh); }
      g.fillStyle = C.tx; g.textAlign = 'left'; g.fillText('Wolumen', x0 + 4, Vp.y0 + 8);
    }
    // --- RSI ---
    var Rp = panels.find(function (p) { return p.id === 'rsi'; });
    if (Rp) {
      var RY = function (val) { return Rp.y0 + (1 - val / 100) * Rp.hh; };
      g.strokeStyle = C.grid; [30, 50, 70].forEach(function (lv) { g.beginPath(); g.moveTo(x0, RY(lv)); g.lineTo(x1, RY(lv)); g.stroke(); g.fillStyle = C.tx; g.textAlign = 'left'; g.fillText(String(lv), x1 + 4, RY(lv)); });
      g.beginPath(); var s2 = false; g.strokeStyle = C.acc; g.lineWidth = 1.4; for (var q3 = v.from; q3 < v.to; q3++) { var rv = a.series.rsi[q3]; if (rv == null) { s2 = false; continue; } if (!s2) { g.moveTo(X(q3), RY(rv)); s2 = true; } else g.lineTo(X(q3), RY(rv)); } g.stroke();
      g.fillStyle = C.tx; g.fillText('RSI(14)', x0 + 4, Rp.y0 + 8);
    }
    // --- MACD ---
    var Mp = panels.find(function (p) { return p.id === 'macd'; });
    if (Mp) {
      var mm = 0; for (var q4 = v.from; q4 < v.to; q4++) { ['macd', 'macdSignal', 'macdHist'].forEach(function (s) { var z = a.series[s][q4]; if (z != null) mm = Math.max(mm, Math.abs(z)); }); } mm = mm || 1;
      var MY = function (val) { return Mp.y0 + (0.5 - val / (2 * mm)) * Mp.hh; };
      g.strokeStyle = C.grid; g.beginPath(); g.moveTo(x0, MY(0)); g.lineTo(x1, MY(0)); g.stroke();
      for (var q5 = v.from; q5 < v.to; q5++) { var hv = a.series.macdHist[q5]; if (hv == null) continue; g.fillStyle = hv >= 0 ? 'rgba(52,211,153,.5)' : 'rgba(248,113,113,.5)'; g.fillRect(X(q5) - cw / 2, Math.min(MY(0), MY(hv)), cw, Math.abs(MY(hv) - MY(0))); }
      var ln = function (arr, color) { g.beginPath(); var s3 = false; g.strokeStyle = color; g.lineWidth = 1.2; for (var q6 = v.from; q6 < v.to; q6++) { var z = arr[q6]; if (z == null) { s3 = false; continue; } if (!s3) { g.moveTo(X(q6), MY(z)); s3 = true; } else g.lineTo(X(q6), MY(z)); } g.stroke(); };
      ln(a.series.macd, C.sma50); ln(a.series.macdSignal, C.sma20); g.fillStyle = C.tx; g.textAlign = 'left'; g.fillText('MACD', x0 + 4, Mp.y0 + 8);
    }
    // --- crosshair ---
    if (this.cross && this.cross.x >= x0 && this.cross.x <= x1) {
      var ci = this._idx(this.cross.x), cx2 = X(ci), cr = cs[ci];
      g.strokeStyle = 'rgba(143,163,196,.6)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(cx2, padT); g.lineTo(cx2, H - padB); g.stroke(); g.setLineDash([]);
      var txt = a.closeOnly ? new Date(cr[0]).toISOString().slice(0, 10) + '  ' + fmt(cr[4], d) : new Date(cr[0]).toISOString().slice(0, 10) + '  O ' + fmt(cr[1], d) + '  H ' + fmt(cr[2], d) + '  L ' + fmt(cr[3], d) + '  C ' + fmt(cr[4], d) + (cr[5] ? '  Wol ' + Math.round(cr[5]).toLocaleString('pl-PL') : '');
      g.font = '11px system-ui,sans-serif'; var tw = g.measureText(txt).width + 12; g.fillStyle = 'rgba(11,18,32,.92)'; g.fillRect(x0, padT, Math.min(tw, W - 8), 18); g.fillStyle = '#e6edf7'; g.textAlign = 'left'; g.fillText(txt, x0 + 6, padT + 9);
    }
  };

  window.CandleChart = CandleChart;

  /* Sparkline (SVG) do kafelków */
  window.sparkSVG = function (vals, up) {
    if (!vals || vals.length < 2) return '';
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), w = 100, h = 26, r = mx - mn || 1;
    var pts = vals.map(function (v, i) { return (i / (vals.length - 1)) * w + ',' + (h - 2 - ((v - mn) / r) * (h - 4)); }).join(' ');
    return '<svg class="spark" viewBox="0 0 100 26" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="' + (up ? '#34d399' : '#f87171') + '" stroke-width="1.6" points="' + pts + '"/></svg>';
  };
})();
