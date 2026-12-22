/* Własny wykres świecowy na <canvas> (zamiennik TradingView Lightweight Charts — brak możliwości instalacji pakietów).
   Cena + nakładki (SMA/EMA/VWAP, Bollinger, Keltner, Donchian, Ichimoku, SAR, Supertrend, pivoty, Auto-Fibonacci),
   panele (wolumen, RSI, MACD, Stochastic, Williams %R, CCI, OBV, MFI, Aroon, ADX, ATR) oraz INTERAKTYWNE narzędzia rysowania:
   linia trendu, pozioma/pionowa, kanał, prostokąt, Fibonacci (zniesienia, rozszerzenie, strefy czasowe, wachlarz), pomiar.
   Rysunki są zapisywane w przeglądarce per instrument (czas + cena, więc działają przy zmianie interwału). */
(function () {
  'use strict';
  var C = { bg: '#111a2c', grid: '#1f2d4a', tx: '#8fa3c4', up: '#34d399', dn: '#f87171', sma20: '#fbbf24', sma50: '#60a5fa', sma200: '#c084fc', bb: '#64748b', acc: '#2dd4bf', pink: '#f472b6', ora: '#fb923c' };
  var FIBC = { 0: '#94a3b8', 0.236: '#f87171', 0.382: '#fbbf24', 0.5: '#34d399', 0.618: '#2dd4bf', 0.786: '#60a5fa', 1: '#94a3b8', 1.272: '#c084fc', 1.618: '#f472b6', 2: '#fb923c', 2.618: '#f87171', 3.618: '#c084fc', 4.236: '#f472b6' };
  var FIB_R = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1], FIB_X = [0.618, 1, 1.272, 1.618, 2, 2.618], FIB_FAN = [0.382, 0.5, 0.618], FIB_SEQ = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89];
  var NEED = { trend: 2, hline: 1, vline: 1, channel: 3, rect: 2, fib: 2, fibext: 3, fibtime: 2, fibfan: 2, measure: 2 };
  var HINT = { trend: 'Kliknij 2 punkty (początek i koniec)', hline: 'Kliknij poziom ceny', vline: 'Kliknij moment w czasie', channel: 'Kliknij 2 punkty linii, potem 3. punkt wyznacza równoległą', rect: 'Kliknij 2 przeciwległe rogi', fib: 'Kliknij start ruchu, potem jego koniec (0 = koniec, 1 = start)', fibext: 'Kliknij A, B (ruch) i C (koniec korekty) — cele liczone od C', fibtime: 'Kliknij 2 punkty: ich odstęp to jednostka ciągu 1, 2, 3, 5, 8, 13…', fibfan: 'Kliknij punkt startu i punkt końca ruchu', measure: 'Kliknij 2 punkty, aby zmierzyć zmianę ceny i czasu' };
  var PANELS = {
    rsi: { label: 'RSI(14)', series: [['rsi', C.acc]], levels: [30, 50, 70], min: 0, max: 100, h: 0.3 },
    stoch: { label: 'Stochastic(14,3,3)', series: [['stochK', C.acc], ['stochD', C.sma20]], levels: [20, 50, 80], min: 0, max: 100, h: 0.3 },
    willr: { label: 'Williams %R(14)', series: [['willR', C.acc]], levels: [-80, -50, -20], min: -100, max: 0, h: 0.3 },
    cci: { label: 'CCI(20)', series: [['cci', C.acc]], levels: [-100, 0, 100], sym: true, h: 0.3 },
    mfi: { label: 'MFI(14)', series: [['mfi', C.acc]], levels: [20, 50, 80], min: 0, max: 100, h: 0.3 },
    aroon: { label: 'Aroon(25)', series: [['aroonUp', C.up], ['aroonDown', C.dn]], levels: [30, 70], min: 0, max: 100, h: 0.3 },
    adx: { label: 'ADX(14) +DI −DI', series: [['adx', C.tx], ['plusDI', C.up], ['minusDI', C.dn]], levels: [20, 25], min: 0, h: 0.3 },
    atr: { label: 'ATR(14)', series: [['atr', C.ora]], min: 0, h: 0.25 },
    obv: { label: 'OBV', series: [['obv', C.acc]], h: 0.3 }
  };

  function fmt(n, d) { return n == null || !isFinite(n) ? '—' : Number(n).toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function dec(p) { return p >= 1000 ? 0 : p >= 100 ? 1 : p >= 1 ? 2 : 4; }
  function dist(px, py, s) { var dx = s[2] - s[0], dy = s[3] - s[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((px - s[0]) * dx + (py - s[1]) * dy) / l2)) : 0; return Math.hypot(px - (s[0] + t * dx), py - (s[1] + t * dy)); }

  function CandleChart(host, opts) {
    this.host = host; this.opts = opts || {};
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('role', 'img'); this.canvas.style.touchAction = 'pan-y'; this.base = document.createElement('canvas'); this._dirty = true; this._raf = 0; this._anim = 0;
    host.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.data = null; this.view = { from: 0, to: 0 }; this.cross = null;
    this.show = { sma20: true, sma50: true, sma200: false, ema12: false, ema26: false, vwap: false, bb: false, kc: false, dc: false, ich: false, sar: false, st: false, levels: true, pivots: false, autofib: false,
      vol: true, rsi: true, macd: false, stoch: false, willr: false, cci: false, mfi: false, aroon: false, adx: false, atr: false, obv: false };
    this.tool = 'cursor'; this.magnet = true; this.drawings = []; this.draft = null; this.sel = null; this.hover = null; this.onchange = null;
    var self = this;
    this.ro = new ResizeObserver(function () { self.draw(); });
    this.ro.observe(host);
    this._bind();
  }

  CandleChart.prototype.set = function (a) {
    this.data = a; var n = a.candles.length; var w = this.opts.bars || 120;
    this.view = { from: Math.max(0, n - w), to: n };
    this.canvas.setAttribute('aria-label', (a.closeOnly ? 'Wykres liniowy ' : 'Wykres świecowy ') + a.name + ', interwał ' + a.interval + (a.mode === 'demo' ? ' (dane DEMO)' : ''));
    if (this.opts.key !== this._loadedKey) { this._loadedKey = this.opts.key; this._load(); this.draft = null; this.sel = null; }
    if (this.opts.days) this.setRangeDays(this.opts.days);
    this.draw();
  };
  CandleChart.prototype.toggle = function (k, v) { this.show[k] = v; this.draw(); };
  CandleChart.prototype.destroy = function () { this.ro.disconnect(); };
  /* Zakres czasu w dniach kalendarzowych (0 = całość), min. 20 świec. */
  CandleChart.prototype.setRangeDays = function (days) {
    var cs = this.data.candles, n = cs.length;
    if (!days) { this._animateTo({ from: 0, to: n }); return; }
    var t0 = cs[n - 1][0] - days * 864e5, i = 0; while (i < n && cs[i][0] < t0) i++;
    var from = Math.max(0, Math.min(i, n - 20)); this._animateTo({ from: from, to: n });
  };

  /* --- mapowanie czas <-> indeks (ułamkowy; poza danymi ekstrapolacja średnim krokiem) --- */
  CandleChart.prototype._avgDt = function () { var cs = this.data.candles, n = cs.length; return n > 1 ? (cs[n - 1][0] - cs[0][0]) / (n - 1) : 864e5; };
  CandleChart.prototype._tToI = function (t) {
    var cs = this.data.candles, n = cs.length, dt = this._avgDt();
    if (t <= cs[0][0]) return (t - cs[0][0]) / dt;
    if (t >= cs[n - 1][0]) return n - 1 + (t - cs[n - 1][0]) / dt;
    var lo = 0, hi = n - 1; while (hi - lo > 1) { var m = (lo + hi) >> 1; if (cs[m][0] <= t) lo = m; else hi = m; }
    return lo + (t - cs[lo][0]) / ((cs[hi][0] - cs[lo][0]) || 1);
  };
  CandleChart.prototype._iToT = function (i) {
    var cs = this.data.candles, n = cs.length, dt = this._avgDt();
    if (i <= 0) return cs[0][0] + i * dt; if (i >= n - 1) return cs[n - 1][0] + (i - (n - 1)) * dt;
    var lo = Math.floor(i); return cs[lo][0] + (i - lo) * (cs[lo + 1][0] - cs[lo][0]);
  };
  CandleChart.prototype._idx = function (x) {
    var L = this.layout; if (!L) return 0;
    var i = Math.floor((x - L.x0) / L.step + this.view.from);
    return Math.max(0, Math.min(this.data.candles.length - 1, i));
  };
  CandleChart.prototype._pt = function (x, y) { /* ekran -> {t,p} z opcjonalnym magnesem do OHLC */
    var L = this.layout, pm = this.pm, v = this.view, step = L.step;
    var fi = (x - L.x0) / step - 0.5 + v.from, p = pm.lo + (1 - (y - pm.y0) / pm.hh) * (pm.hi - pm.lo), t;
    if (this.magnet && !this.data.closeOnly) {
      var ri = Math.max(0, Math.min(this.data.candles.length - 1, Math.round(fi))), r = this.data.candles[ri], best = null, bd = 14;
      [1, 2, 3, 4].forEach(function (k) { var yy = pm.y0 + (1 - (r[k] - pm.lo) / (pm.hi - pm.lo)) * pm.hh; if (Math.abs(yy - y) < bd) { bd = Math.abs(yy - y); best = r[k]; } });
      if (best != null) p = best;
      if (Math.abs(fi - ri) < 0.6) { t = r[0]; fi = ri; }
    }
    if (t == null) t = this._iToT(fi);
    return { t: t, p: p };
  };

  /* --- rysunki: zapis / odczyt --- */
  CandleChart.prototype._store = function () { return 'il_draw:' + (this.opts.key || 'x'); };
  CandleChart.prototype._load = function () { try { var raw = localStorage.getItem(this._store()); this.drawings = raw ? JSON.parse(raw) : []; if (!Array.isArray(this.drawings)) this.drawings = []; } catch (e) { this.drawings = []; } };
  CandleChart.prototype._save = function () { try { if (this.drawings.length) localStorage.setItem(this._store(), JSON.stringify(this.drawings)); else localStorage.removeItem(this._store()); } catch (e) { /* tryb prywatny / brak miejsca: rysunki żyją do odświeżenia */ } if (this.onchange) this.onchange(); };
  CandleChart.prototype.setTool = function (k) {
    this.tool = k; this.draft = null; if (k !== 'cursor') this.sel = null;
    this.canvas.style.touchAction = (k !== 'cursor' || this.sel != null) ? 'none' : 'pan-y'; this.canvas.style.cursor = k === 'cursor' ? '' : 'crosshair';
    this._hint(); this.draw(); if (this.onchange) this.onchange();
  };
  CandleChart.prototype.undo = function () { if (this.draft && this.draft.pts.length) { this.draft.pts.pop(); if (!this.draft.pts.length) this.draft = null; } else { this.drawings.pop(); this.sel = null; this._save(); } this._hint(); this.draw(); };
  CandleChart.prototype.removeSelected = function () { if (this.sel == null) return; this.drawings = this.drawings.filter(function (d) { return d.id !== this.sel; }, this); this.sel = null; this.canvas.style.touchAction = this.tool === 'cursor' ? 'pan-y' : 'none'; this._save(); this.draw(); };
  CandleChart.prototype.clearAll = function () { this.drawings = []; this.sel = null; this.draft = null; this._save(); this._hint(); this.draw(); };
  CandleChart.prototype._hint = function () {
    if (!this.hintEl) return; var t = this.tool, d = this.draft;
    this.hintEl.textContent = t === 'cursor' ? (this.sel != null ? 'Zaznaczono rysunek: przeciągnij uchwyt, aby poprawić; Usuń kasuje.' : this.drawings.length ? 'Kliknij rysunek, aby go zaznaczyć. Wybierz narzędzie, aby narysować kolejny.' : 'Wybierz narzędzie, aby rysować na wykresie.') : HINT[t] + (d ? ' (' + d.pts.length + '/' + NEED[t] + ')' : '') + '. Esc anuluje.';
  };
  /* Pasek narzędzi: rysowanie + Fibonacci. Zwraca element do wstawienia nad wykresem. */
  CandleChart.prototype.toolbar = function () {
    var self = this, wrap = document.createElement('div'); wrap.className = 'tools';
    var defs = [['cursor', '↖', 'Kursor'], ['trend', '╱', 'Linia trendu'], ['hline', '─', 'Linia pozioma'], ['vline', '│', 'Linia pionowa'], ['channel', '⫽', 'Kanał równoległy'], ['rect', '▭', 'Prostokąt'], ['fib', 'Fib', 'Fibonacci: zniesienia'], ['fibext', 'Fib+', 'Fibonacci: rozszerzenia (cele)'], ['fibfan', 'Wachl.', 'Fibonacci: wachlarz'], ['fibtime', 'Czas', 'Fibonacci: strefy czasowe (1,2,3,5,8,13…)'], ['measure', '⇔', 'Pomiar ceny i czasu']];
    var btns = {};
    defs.forEach(function (d) { var b = document.createElement('button'); b.type = 'button'; b.className = 'tool'; b.textContent = d[1]; b.title = d[2]; b.setAttribute('aria-label', d[2]); b.addEventListener('click', function () { self.setTool(self.tool === d[0] && d[0] !== 'cursor' ? 'cursor' : d[0]); }); wrap.appendChild(b); btns[d[0]] = b; });
    function act(txt, title, fn) { var b = document.createElement('button'); b.type = 'button'; b.className = 'tool act'; b.textContent = txt; b.title = title; b.setAttribute('aria-label', title); b.addEventListener('click', fn); wrap.appendChild(b); return b; }
    var mag = act('🧲', 'Magnes: przyciągaj do cen O/H/L/C', function () { self.magnet = !self.magnet; self.onchange(); });
    act('↶', 'Cofnij ostatni punkt / rysunek', function () { self.undo(); });
    var del = act('🗑', 'Usuń zaznaczony rysunek', function () { self.removeSelected(); });
    act('✕', 'Wyczyść wszystkie rysunki', function () { if (!self.drawings.length || confirm('Usunąć wszystkie rysunki z tego instrumentu?')) self.clearAll(); });
    var hint = document.createElement('div'); hint.className = 'muted tool-hint'; this.hintEl = hint;
    this.onchange = function () { Object.keys(btns).forEach(function (k) { btns[k].classList.toggle('on', self.tool === k); btns[k].setAttribute('aria-pressed', String(self.tool === k)); }); mag.classList.toggle('on', self.magnet); mag.setAttribute('aria-pressed', String(self.magnet)); del.disabled = self.sel == null; self._hint(); };
    var box = document.createElement('div'); box.appendChild(wrap); box.appendChild(hint); this.onchange(); return box;
  };

  CandleChart.prototype._click = function (x, y) {
    var L = this.layout, pm = this.pm; if (!L || !pm) return;
    var inPrice = x >= L.x0 && x <= L.x1 && y >= pm.y0 && y <= pm.y0 + pm.hh;
    if (this.tool !== 'cursor') {
      if (!inPrice) return;
      if (!this.draft) this.draft = { type: this.tool, pts: [] };
      this.draft.pts.push(this._pt(x, y));
      if (this.draft.pts.length >= NEED[this.draft.type]) {
        var d = { id: Date.now() + Math.floor(Math.random() * 1000), type: this.draft.type, pts: this.draft.pts }; this.drawings.push(d); this.draft = null; this.sel = d.id; this.tool = 'cursor'; this.canvas.style.cursor = ''; this.canvas.style.touchAction = 'none'; this._save();
      }
      this._hint(); this.draw(); if (this.onchange) this.onchange(); return;
    }
    var best = null, bd = 9; (this._hits || []).forEach(function (h) { h.segs.forEach(function (s) { var dd = dist(x, y, s); if (dd < bd) { bd = dd; best = h.id; } }); });
    this.sel = best; this.canvas.style.touchAction = best != null ? 'none' : 'pan-y'; this._hint(); this.draw(); if (this.onchange) this.onchange();
  };

  CandleChart.prototype._bind = function () {
    var self = this, cv = this.canvas, down = null, pinch = null, hp = null;
    function pos(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function handleAt(x, y) { /* uchwyt zaznaczonego rysunku */
      if (self.sel == null || !self._handles) return null; var best = null, bd = 12;
      self._handles.forEach(function (h) { var dd = Math.hypot(h.x - x, h.y - y); if (dd < bd) { bd = dd; best = h; } }); return best;
    }
    cv.addEventListener('pointerdown', function (e) {
      var p = pos(e); down = { x: p.x, y: p.y, from: self.view.from, moved: false };
      var h2 = self.tool === 'cursor' ? handleAt(p.x, p.y) : null; if (h2) hp = h2; self._stopAnim();
      if (e.pointerType === 'mouse') cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', function (e) {
      var p = pos(e), x = p.x, y = p.y;
      if (down && Math.hypot(x - down.x, y - down.y) > 5) down.moved = true;
      if (hp && down && down.moved) { var d = self.drawings.filter(function (q) { return q.id === self.sel; })[0]; if (d && self.pm) { var pt = self._pt(x, y); d.pts[hp.i] = pt; } }
      else if (down && down.moved && !hp && (e.pointerType === 'mouse' || (self.tool === 'cursor' && self.sel == null))) { self._stopAnim();
        var n = self.view.to - self.view.from, dx = Math.round(((x - down.x) / (self.layout.x1 - self.layout.x0)) * n);
        var from = Math.max(0, Math.min(self.data.candles.length - n, down.from - dx)); self.view = { from: from, to: from + n };
      }
      self.cross = { x: x, y: y }; self.hover = (self.draft && self.pm && self.layout) ? self._pt(x, y) : null;
      var ci = (self.layout && x >= self.layout.x0 && x <= self.layout.x1) ? self._idx(x) : -1, moved = (hp && down && down.moved) || (down && down.moved && !hp) || self.draft;
      if (moved || (ci !== self._lastCi && (self.show.rsi || self.show.stoch || self.show.willr || self.show.cci || self.show.mfi || self.show.aroon || self.show.adx || self.show.atr || self.show.obv))) { self._lastCi = ci; self.draw(); } else { self._lastCi = ci; self._schedule(); }
      if (down && down.moved && !hp) { var tn = performance.now(); self._vel = { x: x, t: tn, v: (x - (self._lastX == null ? x : self._lastX)) / Math.max(1, tn - (self._lastT || tn)) }; self._lastX = x; self._lastT = tn; }
    });
    cv.addEventListener('pointerup', function (e) {
      var p = pos(e);
      if (hp && down && down.moved) { self._save(); }
      else if (down && !down.moved) self._click(p.x, p.y);
      var vel = self._vel && performance.now() - self._vel.t < 80 ? self._vel.v : 0; self._vel = null; self._lastX = null; self._lastT = null;
      if (down && down.moved && !hp && Math.abs(vel) > 0.15) self._kinetic(vel);
      down = null; hp = null;
    });
    cv.addEventListener('pointercancel', function () { down = null; hp = null; });
    cv.addEventListener('pointerleave', function () { self.cross = null; self.hover = null; down = null; hp = null; self._lastCi = -1; self.draw(); });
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
      if (e.key === 'Escape') { self.draft = null; self.sel = null; self.setTool('cursor'); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { self.removeSelected(); e.preventDefault(); return; }
      if (e.key === 'ArrowLeft') { var f = Math.max(0, self.view.from - s); self.view = { from: f, to: f + n }; }
      else if (e.key === 'ArrowRight') { var f2 = Math.min(tot - n, self.view.from + s); self.view = { from: f2, to: f2 + n }; }
      else if (e.key === '+') self.zoom(1 / 1.2, self.view.to - 1); else if (e.key === '-') self.zoom(1.2, self.view.to - 1); else return;
      e.preventDefault(); self.draw();
    });
  };


  /* --- animacje widoku: płynny zoom/zakres i bezwładność przesuwania --- */
  CandleChart.prototype._stopAnim = function () { if (this._anim) { cancelAnimationFrame(this._anim); this._anim = 0; } };
  CandleChart.prototype._animateTo = function (to) {
    var self = this, from = { from: this.view.from, to: this.view.to }, t0 = performance.now(), dur = 220, tot = this.data.candles.length;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { this.view = to; this.draw(); return; }
    this._stopAnim();
    (function step(now) {
      var k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3), f = from.from + (to.from - from.from) * e, tt = from.to + (to.to - from.to) * e;
      var n = tt - f; f = Math.max(0, Math.min(tot - n, f)); self.view = { from: f, to: f + n }; self.draw();
      if (k < 1) self._anim = requestAnimationFrame(step); else { self._anim = 0; self.view = { from: Math.round(self.view.from), to: Math.round(self.view.to) }; self.draw(); }
    })(t0);
  };
  CandleChart.prototype._kinetic = function (vel) {
    var self = this, tot = this.data.candles.length, last = performance.now(), v = vel; /* px/ms */
    this._stopAnim();
    (function step(now) {
      var dt = now - last; last = now; var n = self.view.to - self.view.from, per = (self.layout.x1 - self.layout.x0) / n;
      var f = self.view.from - (v * dt) / per; f = Math.max(0, Math.min(tot - n, f)); var hit = f === 0 || f === tot - n; self.view = { from: f, to: f + n }; v *= Math.pow(0.0025, dt / 1000); self.draw();
      if (Math.abs(v) > 0.02 && !hit) self._anim = requestAnimationFrame(step); else { self._anim = 0; self.view = { from: Math.round(self.view.from), to: Math.round(self.view.to) }; self.draw(); }
    })(last);
  };

  CandleChart.prototype.zoom = function (f, center) {
    var tot = this.data.candles.length, n = this.view.to - this.view.from, nn = Math.max(20, Math.min(tot, Math.round(n * f)));
    var rel = (center - this.view.from) / n, from = Math.round(center - rel * nn);
    from = Math.max(0, Math.min(tot - nn, from)); this._animateTo({ from: from, to: from + nn });
  };

  /* Rysowanie jest łączone w jedną klatkę na odświeżenie ekranu; statyczna warstwa jest cache'owana,
     a ruch kursora przerysowuje tylko cienką nakładkę (crosshair). */
  CandleChart.prototype.draw = function () { this._dirty = true; this._schedule(); };
  CandleChart.prototype._schedule = function () { var self = this; if (this._raf) return; this._raf = requestAnimationFrame(function () { self._raf = 0; self._frame(); }); };
  CandleChart.prototype._frame = function () {
    if (!this.data) return;
    if (this._dirty) { this._renderBase(); this._dirty = false; }
    var cv = this.canvas, g = this.ctx; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(this.base, 0, 0);
    g.setTransform(this._geo.dpr, 0, 0, this._geo.dpr, 0, 0); this._overlay(g);
  };
  CandleChart.prototype._renderBase = function () {
    var a = this.data, host = this.host; if (!a) return;
    var dpr = window.devicePixelRatio || 1, W = Math.max(280, host.clientWidth), S = this.show, self = this;
    var panels = [{ id: 'price', h: 1 }];
    if (S.vol && !a.closeOnly) panels.push({ id: 'vol', h: 0.22 });
    ['rsi', 'stoch', 'willr', 'cci', 'mfi', 'aroon', 'adx', 'atr', 'obv'].forEach(function (k) { if (S[k]) panels.push({ id: k, h: PANELS[k].h }); });
    if (S.macd) panels.push({ id: 'macd', h: 0.3 });
    var H = Math.round(Math.max(300, Math.min(620, W * (W < 600 ? 0.95 : 0.52))) + (panels.length - 1) * (W < 600 ? 50 : 70));
    var cv = this.canvas, bw = Math.round(W * dpr), bh = Math.round(H * dpr);
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; cv.style.height = H + 'px'; }
    if (this.base.width !== bw || this.base.height !== bh) { this.base.width = bw; this.base.height = bh; }
    var g = this.base.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
    g.font = '11px system-ui,sans-serif'; g.textBaseline = 'middle';
    var padL = 6, padR = 58, padT = 8, padB = 18, x0 = padL, x1 = W - padR;
    var totalH = H - padT - padB, sumW = panels.reduce(function (s, p) { return s + p.h; }, 0), y = padT, gap = 6;
    panels.forEach(function (p) { p.y0 = y; p.hh = (totalH - gap * (panels.length - 1)) * (p.h / sumW); y += p.hh + gap; });
    var cs = a.candles, vf = this.view.from, vt = this.view.to; /* widok bywa ułamkowy podczas animacji */
    var v = { from: Math.max(0, Math.floor(vf)), to: Math.min(cs.length, Math.ceil(vt)) }, n = vt - vf, step = (x1 - x0) / n, cw = Math.max(1, Math.min(14, step * 0.7));
    this.layout = { x0: x0, x1: x1, step: step };
    var X = function (i) { return x0 + (i - vf + 0.5) * step; };
    var lastPx = cs[cs.length - 1][4], d = dec(a.last.price || lastPx), se = a.series;

    // --- cena: zakres osi ---
    var P = panels[0], lo = Infinity, hi = -Infinity;
    for (var i = v.from; i < v.to; i++) { lo = Math.min(lo, cs[i][3]); hi = Math.max(hi, cs[i][2]); }
    function widen(arr) { if (arr) for (var j = v.from; j < v.to; j++) { var u = arr[j]; if (u != null) { hi = Math.max(hi, u); lo = Math.min(lo, u); } } }
    if (S.bb) { widen(se.bbUpper); widen(se.bbLower); } if (S.kc) { widen(se.kcUpper); widen(se.kcLower); } if (S.dc) { widen(se.dcUpper); widen(se.dcLower); }
    var m = (hi - lo) * 0.06 || 1; lo -= m; hi += m;
    var PY = function (p) { return P.y0 + (1 - (p - lo) / (hi - lo)) * P.hh; };
    this.pm = { y0: P.y0, hh: P.hh, lo: lo, hi: hi };
    g.strokeStyle = C.grid; g.fillStyle = C.tx; g.lineWidth = 1; g.textAlign = 'left';
    for (var t = 0; t <= 4; t++) { var pv = lo + ((hi - lo) * t) / 4, yy = Math.round(PY(pv)) + 0.5; g.beginPath(); g.moveTo(x0, yy); g.lineTo(x1, yy); g.stroke(); g.fillText(fmt(pv, d), x1 + 4, yy); }
    var tl = Math.max(1, Math.floor(n / (W < 600 ? 3 : 6))), intra = a.interval === '1h' || a.interval === '15min';
    g.textAlign = 'center';
    for (var k = v.from; k < v.to; k += tl) { var dt = new Date(cs[k][0]); g.fillText(intra ? dt.toISOString().slice(5, 16).replace('T', ' ') : dt.toISOString().slice(0, 10), Math.min(X(k), x1 - 30), H - 8); }

    function line(arr, color, w, dash) {
      g.beginPath(); var st = false; g.strokeStyle = color; g.lineWidth = w || 1.2; g.setLineDash(dash || []);
      for (var q = v.from; q < v.to; q++) { var val = arr[q]; if (val == null) { st = false; continue; } var px = X(q), py = PY(val); if (!st) { g.moveTo(px, py); st = true; } else g.lineTo(px, py); }
      g.stroke(); g.setLineDash([]);
    }
    var legend = [];
    g.save(); g.beginPath(); g.rect(x0, P.y0, x1 - x0, P.hh); g.clip();
    // chmura Ichimoku (pod świecami)
    if (S.ich && se.ichA) {
      for (var q0 = v.from; q0 < v.to - 1; q0++) { var A0 = se.ichA[q0], B0 = se.ichB[q0], A1 = se.ichA[q0 + 1], B1 = se.ichB[q0 + 1]; if (A0 == null || B0 == null || A1 == null || B1 == null) continue; g.fillStyle = A0 >= B0 ? 'rgba(52,211,153,.13)' : 'rgba(248,113,113,.13)'; g.beginPath(); g.moveTo(X(q0), PY(A0)); g.lineTo(X(q0 + 1), PY(A1)); g.lineTo(X(q0 + 1), PY(B1)); g.lineTo(X(q0), PY(B0)); g.closePath(); g.fill(); }
      line(se.ichA, 'rgba(52,211,153,.7)', 1); line(se.ichB, 'rgba(248,113,113,.7)', 1); line(se.ichTenkan, '#60a5fa', 1.1); line(se.ichKijun, '#f472b6', 1.1); line(se.ichChikou, 'rgba(148,163,184,.8)', 1, [2, 3]);
      legend.push(['Ichimoku', '#60a5fa']);
    }
    if (S.bb) { line(se.bbUpper, C.bb, 1); line(se.bbLower, C.bb, 1); legend.push(['Bollinger', C.bb]); }
    if (S.kc) { line(se.kcUpper, C.ora, 1, [4, 3]); line(se.kcMid, C.ora, 1, [1, 3]); line(se.kcLower, C.ora, 1, [4, 3]); legend.push(['Keltner', C.ora]); }
    if (S.dc) { line(se.dcUpper, C.pink, 1, [6, 3]); line(se.dcLower, C.pink, 1, [6, 3]); line(se.dcMid, C.pink, 1, [1, 3]); legend.push(['Donchian', C.pink]); }
    // pivoty dnia/sesji poprzedniej (klasyczne)
    if (S.pivots && a.pivots) {
      var pc = a.pivots.classic; Object.keys(pc).forEach(function (kk) { var py = PY(pc[kk]); if (py < P.y0 || py > P.y0 + P.hh) return; var col = kk === 'P' ? '#e6edf7' : kk[0] === 'R' ? C.dn : C.up; g.setLineDash([2, 4]); g.strokeStyle = col; g.globalAlpha = 0.6; g.beginPath(); g.moveTo(x0, Math.round(py) + 0.5); g.lineTo(x1, Math.round(py) + 0.5); g.stroke(); g.globalAlpha = 1; g.setLineDash([]); g.fillStyle = col; g.textAlign = 'right'; g.fillText(kk + ' ' + fmt(pc[kk], d), x1 - 4, py - 6); });
      legend.push(['Pivoty (poprz. świeca)', '#e6edf7']);
    }
    // auto-Fibonacci z ostatniego ruchu
    if (S.autofib && a.autoFib) {
      var af = a.autoFib, fx = Math.max(x0, X(af.fromIndex)); legend.push(['Auto-Fib ' + (af.direction === 'up' ? '▲' : '▼'), C.pink]);
      af.levels.forEach(function (lv) { var ly = PY(lv.price); if (ly < P.y0 - 4 || ly > P.y0 + P.hh + 4) return; var col = FIBC[lv.ratio] || C.tx; g.strokeStyle = col; g.globalAlpha = 0.75; g.lineWidth = 1; g.beginPath(); g.moveTo(fx, Math.round(ly) + 0.5); g.lineTo(x1, Math.round(ly) + 0.5); g.stroke(); g.globalAlpha = 1; g.fillStyle = col; g.textAlign = 'left'; g.fillText(lv.ratio + ' · ' + fmt(lv.price, d), fx + 4, ly - 6); });
      g.setLineDash([5, 4]); g.strokeStyle = 'rgba(148,163,184,.7)'; g.beginPath(); g.moveTo(X(af.fromIndex), PY(af.from)); g.lineTo(X(af.toIndex), PY(af.to)); g.stroke(); g.setLineDash([]);
    }
    // poziomy wsparcia/oporu
    var near = a.levels.slice().sort(function (p, q) { return Math.abs(p.price - lastPx) - Math.abs(q.price - lastPx); }).slice(0, 4);
    if (S.levels) near.forEach(function (lv) { if (lv.price < lo || lv.price > hi) return; var ly = Math.round(PY(lv.price)) + 0.5; g.setLineDash([5, 4]); g.strokeStyle = lv.kind === 'support' ? C.up : C.dn; g.globalAlpha = 0.7; g.beginPath(); g.moveTo(x0, ly); g.lineTo(x1, ly); g.stroke(); g.globalAlpha = 1; g.setLineDash([]); g.fillStyle = lv.kind === 'support' ? C.up : C.dn; g.textAlign = 'left'; g.fillText((lv.kind === 'support' ? 'W ' : 'O ') + fmt(lv.price, d), x0 + 4, ly - 7); });
    // świece / linia
    if (a.closeOnly) line(cs.map(function (r) { return r[4]; }), '#e6edf7', 1.8);
    else for (var c = v.from; c < v.to; c++) {
      var o = cs[c][1], h = cs[c][2], l2 = cs[c][3], cl = cs[c][4], up = cl >= o, col2 = up ? C.up : C.dn, cx = X(c);
      g.strokeStyle = col2; g.fillStyle = col2; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.round(cx) + 0.5, PY(h)); g.lineTo(Math.round(cx) + 0.5, PY(l2)); g.stroke();
      var top = PY(Math.max(o, cl)), bh = Math.max(1, Math.abs(PY(o) - PY(cl)));
      if (up) { g.fillStyle = C.bg; g.fillRect(cx - cw / 2, top, cw, bh); g.strokeRect(cx - cw / 2 + 0.5, top + 0.5, Math.max(1, cw - 1), Math.max(1, bh - 1)); } else g.fillRect(cx - cw / 2, top, cw, bh);
    }
    [['sma20', 'SMA20', C.sma20], ['sma50', 'SMA50', C.sma50], ['sma200', 'SMA200', C.sma200], ['ema12', 'EMA12', '#38bdf8'], ['ema26', 'EMA26', '#a3e635'], ['vwap', 'VWAP', '#e879f9']].forEach(function (L) { if (S[L[0]] && se[L[0]]) { line(se[L[0]], L[2]); legend.push([L[1], L[2]]); } });
    if (S.st && se.stLine) { // Supertrend: zielony przy trendzie wzrostowym, czerwony przy spadkowym
      for (var q1 = v.from + 1; q1 < v.to; q1++) { var s0 = se.stLine[q1 - 1], s1 = se.stLine[q1]; if (s0 == null || s1 == null) continue; g.strokeStyle = se.stDir[q1] === 1 ? C.up : C.dn; g.lineWidth = 1.6; g.beginPath(); g.moveTo(X(q1 - 1), PY(s0)); g.lineTo(X(q1), PY(s1)); g.stroke(); }
      legend.push(['Supertrend', C.up]);
    }
    if (S.sar && se.sar) { g.fillStyle = '#facc15'; for (var q2 = v.from; q2 < v.to; q2++) { var sv = se.sar[q2]; if (sv == null) continue; g.beginPath(); g.arc(X(q2), PY(sv), 1.8, 0, 6.3); g.fill(); } legend.push(['SAR', '#facc15']); }
    g.textAlign = 'center';
    a.breakouts.forEach(function (b) { var idx = cs.findIndex(function (r) { return r[0] === b.t; }); if (idx < v.from || idx >= v.to) return; g.fillStyle = b.status === 'fałszywe' ? C.dn : C.acc; g.fillText(b.status === 'fałszywe' ? '✕' : b.dir === 'up' ? '▲' : '▼', X(idx), b.dir === 'up' ? PY(cs[idx][3]) + 12 : PY(cs[idx][2]) - 12); });

    // --- rysunki użytkownika ---
    this._hits = []; this._handles = [];
    var list = this.drawings.map(function (dr) { return { dr: dr, draft: false }; });
    if (this.draft && this.draft.pts.length) { var need = NEED[this.draft.type], pts = this.draft.pts.slice(), hv = this.hover || pts[pts.length - 1]; while (pts.length < need) pts.push(hv); list.push({ dr: { type: this.draft.type, pts: pts }, draft: true }); }
    list.forEach(function (it) { self._drawing(g, it.dr, it.draft, X, PY, x0, x1, P, d, cw, step); });
    g.restore();

    // ostatnia cena
    var lastC = cs[cs.length - 1][4], ly2 = PY(lastC);
    if (ly2 > P.y0 && ly2 < P.y0 + P.hh) { g.fillStyle = lastC >= cs[cs.length - 1][1] ? C.up : C.dn; g.fillRect(x1, ly2 - 8, padR - 2, 16); g.fillStyle = '#04120e'; g.textAlign = 'left'; g.fillText(fmt(lastC, d), x1 + 4, ly2); }
    // legenda nakładek
    g.textAlign = 'left'; var lx = x0 + 4, lyy = P.y0 + 10 + (S.levels ? 12 : 0);
    legend.forEach(function (L) { var tw = g.measureText('● ' + L[0]).width + 10; if (lx + tw > x1) { lx = x0 + 4; lyy += 12; } g.fillStyle = L[1]; g.fillText('● ' + L[0], lx, lyy); lx += tw; });

    // --- wolumen ---
    var Vp = panels.filter(function (p) { return p.id === 'vol'; })[0];
    if (Vp) {
      var mv = 0; for (var q3 = v.from; q3 < v.to; q3++) mv = Math.max(mv, cs[q3][5] || 0);
      for (var q4 = v.from; q4 < v.to; q4++) { var vh = mv ? ((cs[q4][5] || 0) / mv) * Vp.hh : 0; g.fillStyle = cs[q4][4] >= cs[q4][1] ? 'rgba(52,211,153,.45)' : 'rgba(248,113,113,.45)'; g.fillRect(X(q4) - cw / 2, Vp.y0 + Vp.hh - vh, cw, vh); }
      g.fillStyle = C.tx; g.textAlign = 'left'; g.fillText('Wolumen', x0 + 4, Vp.y0 + 8);
    }
    // --- panele wskaźników (generyczne) ---
    var ci0 = this.cross && this.cross.x >= x0 && this.cross.x <= x1 ? this._idx(this.cross.x) : v.to - 1;
    panels.forEach(function (Pn) {
      var cfg = PANELS[Pn.id]; if (!cfg) return;
      var mn = cfg.min, mx = cfg.max;
      if (mn == null || mx == null || cfg.sym) {
        var lo2 = Infinity, hi2 = -Infinity; cfg.series.forEach(function (sn) { var arr = se[sn[0]]; if (arr) for (var q = v.from; q < v.to; q++) { var z = arr[q]; if (z != null) { lo2 = Math.min(lo2, z); hi2 = Math.max(hi2, z); } } });
        if (!isFinite(lo2)) { lo2 = 0; hi2 = 1; } if (cfg.sym) { var ab = Math.max(Math.abs(lo2), Math.abs(hi2), 100); lo2 = -ab; hi2 = ab; }
        var pad = (hi2 - lo2) * 0.08 || 1; if (mn == null) mn = lo2 - (cfg.sym ? 0 : pad); if (mx == null) mx = hi2 + (cfg.sym ? 0 : pad);
      }
      var Y = function (val) { return Pn.y0 + (1 - (val - mn) / ((mx - mn) || 1)) * Pn.hh; };
      g.save(); g.beginPath(); g.rect(x0, Pn.y0, x1 - x0, Pn.hh); g.clip();
      g.strokeStyle = C.grid; g.lineWidth = 1; (cfg.levels || []).forEach(function (lv) { g.beginPath(); g.moveTo(x0, Math.round(Y(lv)) + 0.5); g.lineTo(x1, Math.round(Y(lv)) + 0.5); g.stroke(); });
      cfg.series.forEach(function (sn) { var arr = se[sn[0]]; if (!arr) return; g.beginPath(); var st2 = false; g.strokeStyle = sn[1]; g.lineWidth = 1.3; for (var q = v.from; q < v.to; q++) { var z = arr[q]; if (z == null) { st2 = false; continue; } if (!st2) { g.moveTo(X(q), Y(z)); st2 = true; } else g.lineTo(X(q), Y(z)); } g.stroke(); });
      g.restore();
      g.fillStyle = C.tx; g.textAlign = 'left'; (cfg.levels || []).forEach(function (lv) { g.fillText(String(lv), x1 + 4, Y(lv)); });
      var vals = cfg.series.map(function (sn) { var z = se[sn[0]] && se[sn[0]][ci0]; return z == null ? '—' : (Math.abs(z) >= 1e6 ? (z / 1e6).toFixed(2) + ' mln' : Math.abs(z) >= 1e4 ? Math.round(z).toLocaleString('pl-PL') : fmt(z, 2)); });
      g.fillStyle = C.tx; g.fillText(cfg.label + '   ' + vals.join(' / '), x0 + 4, Pn.y0 + 8);
    });
    // --- MACD ---
    var Mp = panels.filter(function (p) { return p.id === 'macd'; })[0];
    if (Mp) {
      var mm = 0; for (var q5 = v.from; q5 < v.to; q5++) { ['macd', 'macdSignal', 'macdHist'].forEach(function (s) { var z = se[s][q5]; if (z != null) mm = Math.max(mm, Math.abs(z)); }); } mm = mm || 1;
      var MY = function (val) { return Mp.y0 + (0.5 - val / (2 * mm)) * Mp.hh; };
      g.strokeStyle = C.grid; g.beginPath(); g.moveTo(x0, MY(0)); g.lineTo(x1, MY(0)); g.stroke();
      for (var q6 = v.from; q6 < v.to; q6++) { var hv2 = se.macdHist[q6]; if (hv2 == null) continue; g.fillStyle = hv2 >= 0 ? 'rgba(52,211,153,.5)' : 'rgba(248,113,113,.5)'; g.fillRect(X(q6) - cw / 2, Math.min(MY(0), MY(hv2)), cw, Math.abs(MY(hv2) - MY(0))); }
      var ln = function (arr, color) { g.beginPath(); var s3 = false; g.strokeStyle = color; g.lineWidth = 1.2; for (var q7 = v.from; q7 < v.to; q7++) { var z = arr[q7]; if (z == null) { s3 = false; continue; } if (!s3) { g.moveTo(X(q7), MY(z)); s3 = true; } else g.lineTo(X(q7), MY(z)); } g.stroke(); };
      ln(se.macd, C.sma50); ln(se.macdSignal, C.sma20); g.fillStyle = C.tx; g.textAlign = 'left'; g.fillText('MACD(12,26,9)', x0 + 4, Mp.y0 + 8);
    }
    this._geo = { dpr: dpr, W: W, H: H, x0: x0, x1: x1, padT: padT, padB: padB, padR: padR, P: P, lo: lo, hi: hi, d: d, X: X, cs: cs, ci0: ci0 };
  };

  CandleChart.prototype._overlay = function (g) {
    var G = this._geo, a = this.data, W = G.W, H = G.H, x0 = G.x0, x1 = G.x1, padT = G.padT, padB = G.padB, padR = G.padR, P = G.P, lo = G.lo, hi = G.hi, d = G.d, X = G.X, cs = G.cs;
    g.font = '11px system-ui,sans-serif'; g.textBaseline = 'middle';
    if (this.cross && this.cross.x >= x0 && this.cross.x <= x1) {
      var ci = this._idx(this.cross.x), cx2 = X(ci), cr = cs[ci];
      g.strokeStyle = 'rgba(143,163,196,.6)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(cx2, padT); g.lineTo(cx2, H - padB); g.stroke(); g.setLineDash([]);
      if (this.cross.y >= P.y0 && this.cross.y <= P.y0 + P.hh) { var cp = lo + (1 - (this.cross.y - P.y0) / P.hh) * (hi - lo); g.strokeStyle = 'rgba(143,163,196,.35)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(x0, this.cross.y); g.lineTo(x1, this.cross.y); g.stroke(); g.setLineDash([]); g.fillStyle = '#2a3b5f'; g.fillRect(x1, this.cross.y - 8, padR - 2, 16); g.fillStyle = '#e6edf7'; g.textAlign = 'left'; g.fillText(fmt(cp, d), x1 + 4, this.cross.y); }
      var txt = a.closeOnly ? new Date(cr[0]).toISOString().slice(0, 10) + '  ' + fmt(cr[4], d) : new Date(cr[0]).toISOString().slice(0, 10) + '  O ' + fmt(cr[1], d) + '  H ' + fmt(cr[2], d) + '  L ' + fmt(cr[3], d) + '  C ' + fmt(cr[4], d) + (cr[5] ? '  Wol ' + Math.round(cr[5]).toLocaleString('pl-PL') : '');
      g.font = '11px system-ui,sans-serif'; var tw2 = g.measureText(txt).width + 12; g.fillStyle = 'rgba(11,18,32,.92)'; g.fillRect(x0, padT, Math.min(tw2, W - 8), 18); g.fillStyle = '#e6edf7'; g.textAlign = 'left'; g.fillText(txt, x0 + 6, padT + 9);
    }
  };

  /* Rysowanie jednego rysunku użytkownika (w obszarze panelu ceny, już przyciętym). */
  CandleChart.prototype._drawing = function (g, dr, isDraft, X, PY, x0, x1, P, d, cw, step) {
    var self = this, sel = dr.id != null && dr.id === this.sel, col = isDraft ? '#cbd5e1' : (dr.type.indexOf('fib') === 0 ? '#2dd4bf' : dr.type === 'measure' ? '#60a5fa' : '#fbbf24');
    var s = dr.pts.map(function (p) { return [X(self._tToI(p.t)), PY(p.p)]; }), segs = [];
    g.lineWidth = sel ? 2.2 : 1.4; g.strokeStyle = col; g.fillStyle = col; g.textAlign = 'left'; g.setLineDash(isDraft ? [4, 3] : []);
    function seg(ax, ay, bx, by) { g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); segs.push([ax, ay, bx, by]); }
    function tag(txt, x, y, c) { g.fillStyle = c || col; g.fillText(txt, x, y); }
    function ext(ax, ay, bx, by) { /* przedłużenie linii w prawo do krawędzi */ if (Math.abs(bx - ax) < 0.5) return [bx, by]; var sl = (by - ay) / (bx - ax); return [x1, ay + sl * (x1 - ax)]; }
    var t = dr.type, p0 = s[0], p1 = s[1], p2 = s[2];
    if (t === 'trend') { seg(p0[0], p0[1], p1[0], p1[1]); g.setLineDash([2, 4]); g.globalAlpha = 0.6; var e = ext(p0[0], p0[1], p1[0], p1[1]); g.beginPath(); g.moveTo(p1[0], p1[1]); g.lineTo(e[0], e[1]); g.stroke(); g.globalAlpha = 1; g.setLineDash([]); var pc = (dr.pts[1].p / dr.pts[0].p - 1) * 100; tag((pc >= 0 ? '+' : '') + fmt(pc, 2) + '%', p1[0] + 5, p1[1] - 8); }
    else if (t === 'hline') { seg(x0, p0[1], x1, p0[1]); tag(fmt(dr.pts[0].p, d), x0 + 4, p0[1] - 7); }
    else if (t === 'vline') { seg(p0[0], P.y0, p0[0], P.y0 + P.hh); tag(new Date(dr.pts[0].t).toISOString().slice(0, 10), Math.min(p0[0] + 4, x1 - 62), P.y0 + 10); }
    else if (t === 'rect') { g.fillStyle = 'rgba(251,191,36,.09)'; g.fillRect(Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.abs(p1[0] - p0[0]), Math.abs(p1[1] - p0[1])); g.strokeRect(Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.abs(p1[0] - p0[0]), Math.abs(p1[1] - p0[1])); var rl = Math.min(p0[0], p1[0]), rt = Math.min(p0[1], p1[1]), rr = Math.max(p0[0], p1[0]), rb = Math.max(p0[1], p1[1]); segs.push([rl, rt, rr, rt], [rr, rt, rr, rb], [rr, rb, rl, rb], [rl, rb, rl, rt]); tag(fmt(Math.abs(dr.pts[1].p - dr.pts[0].p), d) + ' (' + fmt((Math.abs(dr.pts[1].p / dr.pts[0].p - 1)) * 100, 2) + '%)', rl + 4, rt + 10, col); }
    else if (t === 'channel') {
      var dy = p2[1] - (p0[1] + (p1[1] - p0[1]) * ((p2[0] - p0[0]) / ((p1[0] - p0[0]) || 1)));
      var ea = ext(p0[0], p0[1], p1[0], p1[1]); g.fillStyle = 'rgba(251,191,36,.08)'; g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(ea[0], ea[1]); g.lineTo(ea[0], ea[1] + dy); g.lineTo(p0[0], p0[1] + dy); g.closePath(); g.fill();
      seg(p0[0], p0[1], ea[0], ea[1]); seg(p0[0], p0[1] + dy, ea[0], ea[1] + dy); g.setLineDash([2, 4]); g.globalAlpha = 0.6; seg(p0[0], p0[1] + dy / 2, ea[0], ea[1] + dy / 2); g.globalAlpha = 1; g.setLineDash([]);
    }
    else if (t === 'fib') {
      var xs = Math.min(p0[0], p1[0]), dp = dr.pts[0].p - dr.pts[1].p, prev = null;
      FIB_R.forEach(function (r) { var price = dr.pts[1].p + dp * r, ly = PY(price), c2 = FIBC[r] || col; if (prev != null) { g.fillStyle = c2; g.globalAlpha = 0.07; g.fillRect(xs, Math.min(prev, ly), x1 - xs, Math.abs(ly - prev)); g.globalAlpha = 1; } prev = ly; g.strokeStyle = c2; g.lineWidth = sel ? 1.8 : 1.2; g.beginPath(); g.moveTo(xs, Math.round(ly) + 0.5); g.lineTo(x1, Math.round(ly) + 0.5); g.stroke(); segs.push([xs, ly, x1, ly]); g.fillStyle = c2; g.fillText(r + '  ' + fmt(price, d), xs + 4, ly - 7); });
      g.strokeStyle = 'rgba(148,163,184,.8)'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.stroke(); g.setLineDash([]);
    }
    else if (t === 'fibext') {
      var base = dr.pts[2].p, move = dr.pts[1].p - dr.pts[0].p, xc = p2[0];
      g.strokeStyle = 'rgba(148,163,184,.8)'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.stroke(); g.setLineDash([]);
      [0, 0.618, 1, 1.272, 1.618, 2, 2.618].forEach(function (r) { var price = base + move * r, ly = PY(price), c2 = FIBC[r] || col; g.strokeStyle = c2; g.lineWidth = sel ? 1.8 : 1.2; g.beginPath(); g.moveTo(xc, Math.round(ly) + 0.5); g.lineTo(x1, Math.round(ly) + 0.5); g.stroke(); segs.push([xc, ly, x1, ly]); g.fillStyle = c2; g.fillText(r + '  ' + fmt(price, d), xc + 4, ly - 7); });
    }
    else if (t === 'fibfan') {
      var xa = p0[0], dx = p1[0] - xa; if (Math.abs(dx) < 1) dx = 1;
      [0.382, 0.5, 0.618, 1].forEach(function (r) { var ty = p0[1] + (p1[1] - p0[1]) * r, sl = (ty - p0[1]) / dx, c2 = FIBC[r] || col; g.strokeStyle = c2; g.lineWidth = sel ? 1.8 : 1.2; seg(xa, p0[1], x1, p0[1] + sl * (x1 - xa)); g.fillStyle = c2; g.fillText(String(r), Math.min(x1 - 30, Math.max(xa + 10, p1[0] + 6)), p0[1] + sl * (Math.min(x1 - 30, Math.max(xa + 10, p1[0] + 6)) - xa) - 6); });
    }
    else if (t === 'fibtime') {
      var i1 = this._tToI(dr.pts[0].t), i2 = this._tToI(dr.pts[1].t), u = i2 - i1; if (Math.abs(u) < 0.5) u = 1;
      [0].concat(FIB_SEQ).forEach(function (kf) { var xx = X(i1 + u * kf); if (xx < x0 - 1 || xx > x1 + 1) return; g.strokeStyle = kf === 0 ? col : 'rgba(45,212,191,.55)'; g.lineWidth = sel ? 1.8 : 1; seg(xx, P.y0, xx, P.y0 + P.hh); g.fillStyle = col; g.textAlign = 'center'; g.fillText(String(kf), xx, P.y0 + P.hh - 8); g.textAlign = 'left'; });
    }
    else if (t === 'measure') {
      var dpv = dr.pts[1].p - dr.pts[0].p, pc2 = (dr.pts[1].p / dr.pts[0].p - 1) * 100, bars = this._tToI(dr.pts[1].t) - this._tToI(dr.pts[0].t), days = (dr.pts[1].t - dr.pts[0].t) / 864e5, c3 = dpv >= 0 ? C.up : C.dn;
      g.fillStyle = dpv >= 0 ? 'rgba(52,211,153,.12)' : 'rgba(248,113,113,.12)'; g.fillRect(Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.abs(p1[0] - p0[0]), Math.abs(p1[1] - p0[1]));
      g.strokeStyle = c3; seg(p0[0], p0[1], p1[0], p1[1]);
      var txt = (dpv >= 0 ? '+' : '') + fmt(dpv, d) + '  (' + (pc2 >= 0 ? '+' : '') + fmt(pc2, 2) + '%)  ·  ' + Math.round(Math.abs(bars)) + ' św. · ' + fmt(Math.abs(days), Math.abs(days) < 10 ? 1 : 0) + ' dni';
      var tw = g.measureText(txt).width + 10, bx = Math.max(x0, Math.min(x1 - tw, (p0[0] + p1[0]) / 2 - tw / 2)), by = Math.max(P.y0 + 2, Math.min(P.y0 + P.hh - 20, p1[1] + (dpv >= 0 ? -24 : 8)));
      g.fillStyle = 'rgba(11,18,32,.92)'; g.fillRect(bx, by, tw, 17); g.fillStyle = c3; g.fillText(txt, bx + 5, by + 9);
    }
    g.setLineDash([]); g.lineWidth = 1;
    if (!isDraft) this._hits.push({ id: dr.id, segs: segs });
    if (sel) s.forEach(function (pt, i) { g.fillStyle = C.bg; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(pt[0], pt[1], 4.5, 0, 6.3); g.fill(); g.stroke(); self._handles.push({ x: pt[0], y: pt[1], i: i }); });
    else if (isDraft) s.forEach(function (pt, i) { if (i < (self.draft ? self.draft.pts.length : 0)) { g.fillStyle = '#fff'; g.beginPath(); g.arc(pt[0], pt[1], 3, 0, 6.3); g.fill(); } });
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
