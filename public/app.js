/* Invest Lab — frontend (vanilla JS, bez zależności). Wszystkie teksty z API wstawiane przez textContent (brak XSS). */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var main = $('#main');

  // ---------- pomocnicze ----------
  function h(tag, attrs) {
    var el = document.createElement(tag), a = attrs || {};
    Object.keys(a).forEach(function (k) {
      var v = a[k]; if (v == null || v === false) return;
      if (k === 'class') el.className = v; else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v); else if (k === 'text') el.textContent = v; else if (k === 'html') el.innerHTML = v; else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) { if (c == null || c === false) return; if (Array.isArray(c)) c.forEach(function (x) { add(el, x); }); else el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); }
  var nf = function (n, d) { return n == null || !isFinite(n) ? '—' : Number(n).toLocaleString('pl-PL', { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }); };
  var pf = function (n, d) { return n == null || !isFinite(n) ? '—' : (n > 0 ? '+' : '') + nf(n, d == null ? 2 : d) + '%'; };
  var cls = function (n) { return n > 0 ? 'up' : n < 0 ? 'dn' : 'flat'; };
  var arrow = function (n) { return n > 0 ? '▲ ' : n < 0 ? '▼ ' : '● '; };
  function api(path, opts) {
    opts = opts || {};
    return fetch('/api' + path, { method: opts.body ? 'POST' : 'GET', headers: opts.body ? { 'Content-Type': 'application/json' } : undefined, body: opts.body ? JSON.stringify(opts.body) : undefined })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error((j.error && j.error.message) || 'Błąd ' + r.status); e.code = j.error && j.error.code; throw e; } return j; }); });
  }
  function modeBadge(mode) { return h('span', { class: 'badge ' + (mode === 'demo' ? 'demo' : 'live'), text: mode === 'demo' ? 'DEMO — dane syntetyczne' : 'LIVE' }); }
  function banner(msg, err) { var b = $('#banner'); b.textContent = msg || ''; b.className = err ? 'err' : ''; }
  function loading(t) { return h('div', { class: 'empty', role: 'status', text: t || 'Ładowanie…' }); }
  function errBox(e) { return h('div', { class: 'empty err', role: 'alert', text: 'Nie udało się pobrać danych: ' + (e && e.message || e) }); }
  function store(k, v) { try { if (v === undefined) { var x = localStorage.getItem('il_' + k); return x ? JSON.parse(x) : null; } localStorage.setItem('il_' + k, JSON.stringify(v)); } catch (e) { return null; } }

  var S = { cat: null, health: null, sym: store('sym') || 'NVDA', interval: store('interval') || '1d', watch: store('watch') || null, pf: store('pf'), charts: [] };
  function byId(id) { return (S.cat.instruments.filter(function (i) { return i.id === id; })[0]) || null; }
  function disposeCharts() { S.charts.forEach(function (c) { c.destroy(); }); S.charts = []; }

  // ---------- nawigacja ----------
  var VIEWS = [
    ['overview', 'Przegląd', '◧'], ['market', 'Dane rynkowe', '▤'], ['radar', 'Radar rynku', '◉'], ['opps', 'Okazje', '✦', 'S2'], ['links', 'Powiązania', '⋈', 'S2'], ['analysis', 'Analiza spółki', '▤'],
    ['smart', 'Smart Money', '◈'], ['portfolio', 'Portfel Lab', '◩'], ['strategy', 'Strategy Lab', '⚗', 'S3'], ['analyst', 'AI Analyst', '✎'], ['academy', 'Akademia', '▣'], ['features', 'Możliwości', '☰'], ['settings', 'Ustawienia', '⚙']
  ];
  function buildNav() {
    var nav = $('#nav'); nav.textContent = '';
    VIEWS.forEach(function (v) { nav.appendChild(h('a', { href: '#/' + v[0], 'data-v': v[0] }, h('span', { class: 'ico', 'aria-hidden': 'true', text: v[2] }), h('span', { text: v[1] }), v[3] ? h('span', { class: 'soon', text: v[3] }) : null)); });
  }
  function route() {
    var v = (location.hash.replace('#/', '') || 'overview').split('?')[0];
    if (!VIEWS.some(function (x) { return x[0] === v; })) v = 'overview';
    document.querySelectorAll('#nav a').forEach(function (a) { if (a.dataset.v === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    disposeCharts(); banner('');
    main.textContent = ''; main.appendChild(loading());
    (R[v] || R.overview)().catch(function (e) { main.textContent = ''; main.appendChild(errBox(e)); });
    window.scrollTo(0, 0);
  }
  function openSym(id, view) { S.sym = id; store('sym', id); location.hash = '#/' + (view || 'analysis'); if (location.hash === '#/' + (view || 'analysis')) route(); }

  function demoNotice(modes) { if (modes.indexOf('demo') >= 0) banner('TRYB DEMO: dane są syntetyczne (wygenerowane), NIE są notowaniami rynkowymi. Usuń DATA_MODE=demo z konfiguracji serwera, aby zobaczyć dane rzeczywiste.'); }
  function asOfText(q) { var d = new Date(q.asOf); return q.delayed ? d.toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', timeZone: 'UTC' }) : d.toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  function sessLabel(s) { return s.status === 'otwarta' ? '● otwarta' : s.status === 'przerwa' ? '◐ przerwa' : '○ zamknięta'; }
  function keyHint(items) { return items.some(function (i) { return i.error && i.error.code === 'no_key'; }); }
  function keyNote(what) { return h('p', { class: 'muted' }, what + ' Darmowy klucz dodasz w ustawieniach serwera — instrukcja jest w zakładce ', h('a', { href: '#/settings', text: 'Ustawienia' }), '.'); }

  // ---------- kafelki ----------
  function tile(it) {
    if (it.error) return h('button', { class: 'tile', onclick: function () { openSym(it.id); } }, h('span', { class: 'nm', text: it.name || it.id }), h('span', { class: 'px muted', text: 'brak danych' }), h('span', { class: 'small muted', text: it.error.message }));
    var q = it.quote, d = it.kind === 'fx' ? 4 : it.price > 1000 ? 0 : 2;
    var t = h('button', { class: 'tile', onclick: function () { openSym(it.id); }, 'aria-label': it.name + ' ' + nf(q.price, d) + ', zmiana ' + pf(q.changePct) },
      h('span', { class: 'nm', text: it.name }), h('span', { class: 'px', text: nf(q.price, q.price > 1000 ? 0 : q.price < 10 ? 4 : 2) }),
      h('span', { class: 'chg ' + cls(q.changePct), text: q.changePct == null ? 'zmiana: —' : arrow(q.changePct) + pf(q.changePct) }));
    if (it.notice) t.title = it.notice;
    if (it.spark) { var w = h('span', { class: 'spark-w', html: window.sparkSVG(it.spark, q.changePct >= 0) }); t.appendChild(w); }
    t.appendChild(h('span', { class: 'src', text: (it.sourceLabel || it.source) + ' · ' + asOfText(q) }));
    return t;
  }

  var R = {};

  // ---------- PRZEGLĄD ----------
  R.overview = function () {
    var ids = S.cat.dashboardIds, sect = S.cat.sectorIds;
    return Promise.all([
      api('/quotes?spark=1&ids=' + encodeURIComponent(ids.join(','))), api('/quotes?ids=' + encodeURIComponent(sect.join(','))),
      api('/risk').catch(function (e) { return { error: e }; }), api('/news').catch(function (e) { return { error: e }; }),
      api('/quotes?ids=' + encodeURIComponent(S.watch.join(',')))
    ]).then(function (r) {
      var mk = r[0], sc = r[1], risk = r[2], news = r[3], wl = r[4];
      demoNotice([mk.items[0] && mk.items[0].mode, risk.mode]);
      var okItems = mk.items.filter(function (i) { return !i.error; }), failed = mk.items.length - okItems.length;
      main.textContent = '';
      main.appendChild(h('div', {}, h('h1', { text: 'Market Command Center' }), h('p', { class: 'lead', text: 'Stan rynku w jednym miejscu. Wszystko, co widzisz, ma oznaczone źródło i tryb danych.' })));
      if (failed) main.appendChild(h('div', { class: 'card warn', style: 'margin-bottom:14px', role: 'status', text: failed + ' z ' + mk.items.length + ' instrumentów nie ma teraz danych. Powód jest podany na kafelku.' }));
      main.appendChild(h('div', { class: 'tiles' }, mk.items.map(tile)));
      // ryzyko + sektory
      var rc = h('div', { class: 'card' }, h('h3', { text: 'Wskaźnik ryzyka rynku' }));
      if (risk.error || !risk.gauge) rc.appendChild(h('p', { class: 'muted', text: 'Brak danych do obliczenia (' + (risk.error ? risk.error.message : 'VIX/S&P 500 niedostępne') + ').' }));
      else {
        rc.appendChild(h('div', { style: 'font-size:26px;font-weight:700', text: nf(risk.gauge.score, 0) + '/100 · ' + risk.gauge.label }));
        rc.appendChild(h('div', { class: 'gauge', role: 'img', 'aria-label': 'Wskaźnik ryzyka ' + nf(risk.gauge.score, 0) + ' na 100' }, h('i', { style: 'left:' + risk.gauge.score + '%' })));
        risk.gauge.parts.forEach(function (p) { rc.appendChild(h('div', { class: 'small muted', text: p.label + ': ' + p.value + ' (waga ' + Math.round(p.weight * 100) + '%)' })); });
        rc.appendChild(h('p', { class: 'small muted', text: 'Heurystyka edukacyjna, nie prognoza. Nie jest limitem ryzyka Twojego portfela.' }));
      }
      var sm = h('div', { class: 'card' }, h('h3', { text: 'Mapa sektorów (ETF-y SPDR, USA)' }), sc.items.every(function (i) { return i.error; }) && keyHint(sc.items) ? keyNote('Notowania ETF-ów wymagają darmowego klucza Finnhub.') : h('div', { class: 'tiles', style: 'grid-template-columns:repeat(auto-fill,minmax(120px,1fr))' }, sc.items.map(function (i) {
        return i.error ? h('div', { class: 'tile' }, h('span', { class: 'nm', text: i.name || i.id }), h('span', { class: 'small muted', text: 'brak danych' })) : h('button', { class: 'tile', onclick: function () { openSym(i.id); } }, h('span', { class: 'nm', text: i.name.replace(/^Sektor:\s*/, '') }), h('span', { class: 'chg ' + cls(i.quote.changePct), text: arrow(i.quote.changePct) + pf(i.quote.changePct) }));
      })));
      main.appendChild(h('div', { class: 'grid g2', style: 'margin-top:14px' }, rc, sm));
      // watchlista + wiadomości
      var wc = h('div', { class: 'card' }, h('h3', { text: 'Lista obserwowanych (największe ruchy)' }));
      var wl2 = wl.items.filter(function (i) { return !i.error; }).sort(function (a, b) { return Math.abs(b.quote.changePct) - Math.abs(a.quote.changePct); });
      var wlMiss = wl.items.filter(function (i) { return i.error; });
      if (!wl2.length) wc.appendChild(keyHint(wl.items) ? keyNote('Kursy akcji wymagają darmowych kluczy: Finnhub (USA) i EODHD (Polska, Niemcy, Hongkong, Korea).') : h('p', { class: 'muted', text: 'Brak danych dla listy obserwowanych.' }));
      else wc.appendChild(h('div', { class: 'scroll-x' }, h('table', {}, h('tbody', {}, wl2.map(function (i) { return h('tr', { style: 'cursor:pointer', onclick: function () { openSym(i.id); } }, h('td', { text: i.id }), h('td', { class: 'muted', text: i.name }), h('td', { class: 'r', text: nf(i.quote.price) + ' ' + i.currency }), h('td', { class: 'r chg ' + cls(i.quote.changePct), text: pf(i.quote.changePct) })); })))));
      if (wl2.length && wlMiss.length) wc.appendChild(h('p', { class: 'small muted', text: 'Bez danych: ' + wlMiss.map(function (i) { return i.id; }).join(', ') + '.' }));
      var nc = h('div', { class: 'card' }, h('h3', { text: 'Wiadomości' }, ' ', modeBadge(news.mode || 'demo')));
      if (news.error) nc.appendChild(h('p', { class: 'muted', text: news.error.message })); else { var ni = news.items || [], imp = ni.filter(function (n) { return n.interpretation.importance >= 3; }); nc.appendChild(newsList(imp.concat(ni.filter(function (n) { return n.interpretation.importance < 3; })).slice(0, 5))); }
      main.appendChild(h('div', { class: 'grid g2', style: 'margin-top:14px' }, wc, nc));
      var pc = portfolioMini();
      main.appendChild(h('div', { class: 'grid g2', style: 'margin-top:14px' }, pc, h('div', { class: 'card' }, h('h3', { text: 'Kalendarz makro i wyników' }), h('p', { class: 'muted', text: 'Planowane w Etapie 2 (źródła: FRED, kalendarze banków centralnych, raporty spółek). Obecnie brak kalendarza — nie zgaduję dat zdarzeń.' }))));
    });
  };

  function portfolioMini() {
    var c = h('div', { class: 'card' }, h('h3', { text: 'Wirtualny portfel' }));
    var st = S.pf; if (!st) { c.appendChild(h('p', { class: 'muted', text: 'Portfel zostanie utworzony przy pierwszym wejściu w „Portfel Lab".' })); return c; }
    c.appendChild(h('div', { style: 'font-size:22px;font-weight:700', text: nf(st.cashPLN) + ' PLN gotówki' }));
    c.appendChild(h('p', { class: 'muted small', text: st.positions.length + ' pozycji · ' + st.trades.length + ' transakcji · kapitał startowy ' + nf(st.settings.startingCapitalPLN, 0) + ' PLN' }));
    c.appendChild(h('a', { href: '#/portfolio', class: 'btn ghost', style: 'display:inline-block;text-decoration:none', text: 'Otwórz portfel' }));
    return c;
  }

  function newsList(items) {
    if (!items.length) return h('div', { class: 'empty', text: 'Brak wiadomości z monitorowanych źródeł.' });
    return h('div', { class: 'news' }, items.map(function (n) {
      var t = h('div', { class: 'it' });
      var title = n.url && /^https?:\/\//.test(n.url) ? h('a', { href: n.url, target: '_blank', rel: 'noopener noreferrer', text: n.title }) : h('b', { text: n.title });
      t.appendChild(title);
      t.appendChild(h('div', { class: 'small muted' }, n.source + ' · ' + new Date(n.publishedAt).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' }) + ' · wykryto po ' + (n.latencySec != null ? Math.round(n.latencySec / 60) + ' min' : '—')));
      var tags = h('div', { style: 'margin-top:3px' });
      tags.appendChild(h('span', { class: 'tag', text: 'znaczenie ' + n.interpretation.importance + '/5' })); tags.appendChild(h('span', { class: 'tag', text: 'niepewność: ' + n.interpretation.uncertainty }));
      tags.appendChild(h('span', { class: 'tag', text: 'kierunek: ' + (n.interpretation.direction === 'unknown' ? 'nieustalony' : n.interpretation.direction) }));
      (n.relatedSymbols || []).slice(0, 4).forEach(function (s) { tags.appendChild(h('span', { class: 'tag', text: s })); });
      if (n.groupSize > 1) tags.appendChild(h('span', { class: 'tag', text: '+' + (n.groupSize - 1) + ' podobnych' }));
      t.appendChild(tags);
      if (n.interpretation.mechanism) t.appendChild(h('div', { class: 'small muted', text: 'Interpretacja (reguły, hipoteza): ' + n.interpretation.mechanism }));
      if (n.marketReaction) t.appendChild(h('div', { class: 'small', text: 'Reakcja rynku (' + n.marketReaction.symbol + '): ' + (n.marketReaction.changePctAfter != null ? pf(n.marketReaction.changePctAfter) + '. ' : '') + n.marketReaction.note }));
      return t;
    }));
  }

  // ---------- RADAR ----------
  R.radar = function () {
    return Promise.all([api('/sessions'), api('/news'), api('/risk').catch(function () { return null; })]).then(function (r) {
      var se = r[0], news = r[1]; demoNotice([news.mode]);
      main.textContent = '';
      main.appendChild(h('h1', { text: 'Radar rynku' })); main.appendChild(h('p', { class: 'lead', text: 'Sesje giełdowe, wiadomości z oficjalnych źródeł RSS i opóźnienie wykrycia. Alerty push/e-mail: Etap 2 (wymagają serwera z cyklicznym zadaniem).' }));
      var sc = h('div', { class: 'card' }, h('h3', { text: 'Sesje' }), h('div', { class: 'scroll-x' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', { text: 'Giełda' }), h('th', { text: 'Status' }), h('th', { text: 'Czas lokalny' }))), h('tbody', {}, se.sessions.map(function (s) { return h('tr', {}, h('td', { text: s.name }), h('td', { class: s.status === 'otwarta' ? 'chg up' : 'muted', text: sessLabel(s) + (s.note ? ' (' + s.note + ')' : '') }), h('td', { class: 'muted', text: s.localTime })); })))), h('p', { class: 'small muted', text: se.note }));
      var lat = news.latency || {};
      var nc = h('div', { class: 'card' }, h('h3', { text: 'Wiadomości' }, ' ', modeBadge(news.mode)), news.notice ? h('p', { class: 'warn small', text: news.notice }) : null,
        h('p', { class: 'small muted', text: 'Mediana opóźnienia wykrycia (od publikacji do pobrania): ' + (lat.medianSec != null ? Math.round(lat.medianSec / 60) + ' min' : 'brak danych') + '. Dane odświeżane co ~10 min — to NIE jest strumień czasu rzeczywistego.' }), newsList(news.items));
      var fs = h('div', { class: 'card' }, h('h3', { text: 'Status źródeł wiadomości' }), news.feedStatus && news.feedStatus.length ? h('table', {}, h('tbody', {}, news.feedStatus.map(function (f) { return h('tr', {}, h('td', { text: f.source }), h('td', { class: f.ok ? 'chg up' : 'chg dn', text: f.ok ? 'OK (' + f.items + ')' : 'błąd' }), h('td', { class: 'small muted', text: f.ok ? 'odpowiada' : f.error })); }))) : h('p', { class: 'muted', text: 'W trybie DEMO źródła nie są odpytywane.' }));
      main.appendChild(h('div', { class: 'grid g2' }, sc, fs)); main.appendChild(h('div', { style: 'margin-top:14px' }, nc));
    });
  };

  // ---------- DANE RYNKOWE ----------
  function ago(ms) {
    var s = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (s < 60) return 'przed chwilą'; var m = Math.round(s / 60); if (m < 60) return m + ' min temu';
    var hh = Math.round(m / 60); if (hh < 24) return hh + ' godz. temu'; var d = Math.round(hh / 24); return d + (d === 1 ? ' dzień temu' : ' dni temu');
  }
  function dots(n) { var o = ''; for (var i = 1; i <= 5; i++) o += i <= n ? '●' : '○'; return o; }
  R.market = function () {
    var st = S.mk = S.mk || { tab: 'us', sort: 'rank', dir: 1, news: 'new', onlyTab: false, shown: 20 };
    var tabs = S.cat.marketTabs || [];
    main.textContent = '';
    main.appendChild(h('h1', { text: 'Dane rynkowe' }));
    main.appendChild(h('p', { class: 'lead', text: 'Indeksy, waluty, kryptowaluty, stopy i surowce w jednym miejscu. Kliknij nagłówek kolumny, aby sortować; kliknij nazwę, aby przejść do analizy. Kolejność domyślna to ranking ważności (redakcyjny, nie rekomendacja).' }));
    var tabBar = segment(tabs.map(function (t) { return [t.id, t.label]; }), st.tab, function (v) { st.tab = v; st.sort = 'rank'; st.dir = 1; renderBody(); }, 'Rynek');
    var body = h('div', {}); main.appendChild(tabBar); main.appendChild(body);
    var newsBox = h('div', { style: 'margin-top:18px' }); main.appendChild(newsBox);
    var newsData = null;
    function tabDef() { return tabs.filter(function (t) { return t.id === st.tab; })[0] || tabs[0]; }
    function renderBody() {
      var td = tabDef(); body.textContent = ''; body.appendChild(loading('Pobieranie notowań…'));
      return api('/quotes?spark=1&ids=' + encodeURIComponent(td.ids.join(','))).then(function (res) {
        var rows = res.items.map(function (it, i) { return { it: it, rank: i + 1, price: it.quote ? it.quote.price : null, chg: it.quote ? it.quote.change : null, pct: it.quote ? it.quote.changePct : null, name: it.name || it.id }; });
        function paint() {
          body.textContent = ''; demoNotice([res.items[0] && res.items[0].mode]);
          body.appendChild(h('p', { class: 'muted small', text: td.desc + ' · odświeżono ' + new Date(res.fetchedAt).toLocaleTimeString('pl-PL') }));
          var sorted = rows.slice().sort(function (a, b) {
            var k = st.sort, av = a[k], bv = b[k];
            if (k === 'name') return st.dir * String(av).localeCompare(String(bv), 'pl');
            if (av == null && bv == null) return a.rank - b.rank; if (av == null) return 1; if (bv == null) return -1; /* brak danych zawsze na końcu */
            return av === bv ? a.rank - b.rank : st.dir * (av - bv);
          });
          function th(key, label, right) {
            var on = st.sort === key;
            return h('th', { class: right ? 'r' : '', 'aria-sort': on ? (st.dir > 0 ? 'ascending' : 'descending') : 'none' },
              h('button', { class: 'thb', onclick: function () { if (st.sort === key) st.dir = -st.dir; else { st.sort = key; st.dir = (key === 'rank' || key === 'name') ? 1 : -1; } paint(); } }, label + (on ? (st.dir > 0 ? ' ▲' : ' ▼') : '')));
          }
          var tb = h('tbody', {}, sorted.map(function (r) {
            var it = r.it;
            if (it.error) return h('tr', { class: 'fade-in' }, h('td', { class: 'r', text: String(r.rank) }), h('td', {}, h('button', { class: 'linkbtn', onclick: function () { openSym(it.id); }, text: r.name })), h('td', { colspan: 5, class: 'muted small', text: 'Brak danych: ' + it.error.message }));
            var q = it.quote, d = it.kind === 'fx' ? (q.price > 100 ? 2 : 4) : it.kind === 'yield' ? 3 : q.price < 10 ? 4 : q.price > 1000 ? 0 : 2, c = cls(q.changePct);
            return h('tr', { class: 'fade-in' }, h('td', { class: 'r muted', text: String(r.rank) }),
              h('td', {}, h('button', { class: 'linkbtn', onclick: function () { openSym(it.id); }, text: r.name }), h('div', { class: 'small muted', text: it.id + ' · ' + it.currency })),
              h('td', { class: 'r', text: nf(q.price, d) }), h('td', { class: 'r ' + c, text: q.change == null ? '—' : (q.change > 0 ? '+' : '') + nf(q.change, d) }),
              h('td', { class: 'r chg ' + c, text: q.changePct == null ? '—' : arrow(q.changePct) + pf(q.changePct) }),
              h('td', { html: it.spark ? window.sparkSVG(it.spark, (q.changePct || 0) >= 0) : '' }), h('td', { class: 'small' }, modeBadge(it.mode), h('div', { class: 'muted', text: it.sourceLabel || it.source || '' })));
          }));
          body.appendChild(h('div', { class: 'scroll-x' }, h('table', { class: 'mkt' }, h('thead', {}, h('tr', {}, th('rank', '#', true), th('name', 'Instrument'), th('price', 'Cena', true), th('chg', 'Zmiana', true), th('pct', 'Zmiana %', true), h('th', { text: '40 dni' }), h('th', { text: 'Źródło' }))), tb)));
          if (rows.some(function (r) { return r.it.error; })) body.appendChild(h('p', { class: 'small muted', text: 'Wiersze bez danych: źródło nie zwróciło notowania (symbol może wymagać korekty — patrz docs/DATA_PROVIDERS.md). Brak danych nigdy nie jest liczony jako wartość.' }));
          renderNews();
        }
        paint();
      });
    }
    function renderNews() {
      newsBox.textContent = ''; if (!newsData) { newsBox.appendChild(loading('Pobieranie wiadomości…')); return; }
      if (newsData.error) { newsBox.appendChild(h('p', { class: 'muted', text: 'Wiadomości chwilowo niedostępne: ' + newsData.error.message })); return; }
      var td = tabDef(), items = newsData.items.slice();
      if (st.onlyTab) items = items.filter(function (n) { return (n.relatedSymbols || []).some(function (s) { return td.ids.indexOf(s) >= 0; }); });
      items.sort(function (a, b) { return st.news === 'imp' ? (b.interpretation.importance - a.interpretation.importance) || (b.publishedAt - a.publishedAt) : b.publishedAt - a.publishedAt; });
      var cb = h('input', { type: 'checkbox', id: 'onlytab', style: 'min-height:auto' }); cb.checked = st.onlyTab; cb.addEventListener('change', function () { st.onlyTab = cb.checked; st.shown = 20; renderNews(); });
      newsBox.appendChild(h('div', { class: 'row', style: 'align-items:center;margin-bottom:8px' }, h('h2', { text: 'Wiadomości', style: 'margin:0' }), modeBadge(newsData.mode),
        segment([['new', 'Najnowsze'], ['imp', 'Najważniejsze']], st.news, function (v) { st.news = v; renderNews(); }, 'Sortowanie wiadomości'),
        h('label', { for: 'onlytab', style: 'flex-direction:row;align-items:center;gap:6px' }, cb, 'Tylko powiązane z tą zakładką')));
      newsBox.appendChild(h('p', { class: 'small muted', text: st.news === 'imp' ? 'Ranking ważności to ocena regułowa (1–5), nie prognoza i nie fakt; przy równej ważności wyżej są nowsze.' : 'Od najnowszych do najstarszych (wg czasu publikacji przez źródło).' }));
      if (!items.length) { newsBox.appendChild(h('p', { class: 'muted', text: st.onlyTab ? 'Brak wiadomości powiązanych z tą zakładką. Odznacz filtr, aby zobaczyć wszystkie.' : 'Brak wiadomości.' })); return; }
      items.slice(0, st.shown).forEach(function (n) {
        var t = n.url ? h('a', { href: n.url, target: '_blank', rel: 'noopener noreferrer', text: n.title }) : h('span', { text: n.title });
        newsBox.appendChild(h('article', { class: 'card fade-in', style: 'margin-bottom:8px;padding:10px 14px' }, h('div', { style: 'font-weight:600' }, t),
          h('div', { class: 'small muted' }, n.source + ' · ' + ago(n.publishedAt) + ' · ', h('span', { 'aria-label': 'Ważność ' + n.interpretation.importance + ' z 5', title: 'Ważność (reguły): ' + n.interpretation.importance + '/5', text: dots(n.interpretation.importance) }), (n.relatedSymbols || []).length ? ' · ' + n.relatedSymbols.slice(0, 4).join(', ') : '')));
      });
      if (items.length > st.shown) newsBox.appendChild(h('button', { class: 'btn', onclick: function () { st.shown += 20; renderNews(); }, text: 'Pokaż więcej (' + (items.length - st.shown) + ')' }));
    }
    api('/news').then(function (n) { newsData = n; renderNews(); }).catch(function (e) { newsData = { error: e }; renderNews(); });
    return renderBody();
  };

  // ---------- PLANOWANE ----------
  function planned(title, stage, desc, items) {
    return function () {
      main.textContent = '';
      main.appendChild(h('h1', { text: title })); main.appendChild(h('p', { class: 'lead' }, h('span', { class: 'badge', text: 'Planowane — ' + stage }), ' ' + desc));
      main.appendChild(h('div', { class: 'card planned' }, h('b', { text: 'Zakres modułu (jeszcze nie zaimplementowany):' }), h('ul', {}, items.map(function (i) { return h('li', { text: i }); })), h('p', { class: 'muted small', text: 'Zgodnie z założeniem „najpierw działający MVP" ten moduł nie udaje funkcjonalności — nie pokazuje danych, których system jeszcze nie pobiera.' })));
      return Promise.resolve();
    };
  }
  R.links = planned('Powiązania rynkowe', 'Etap 2', 'Interaktywna mapa zależności między aktywami.', ['Graf (węzły: spółki, sektory, surowce, waluty, stopy) z rozróżnieniem korelacji i udokumentowanej przyczynowości', 'Macierz korelacji kroczących i wykrywanie zmian reżimu', 'Łańcuchy dostaw i powiązania własnościowe (źródła: SEC, raporty spółek)', 'Dziś: korelacje pozycji portfela dostępne w „Portfel Lab" (obliczane z cen zamknięcia).']);
  // ---------- MOŻLIWOŚCI ----------
  R.features = function () {
    main.textContent = '';
    main.appendChild(h('h1', { text: 'Możliwości platformy' }));
    main.appendChild(h('p', { class: 'lead', text: 'Co Invest Lab potrafi dziś, co wymaga klucza lub konfiguracji, a co jest dopiero planowane. Status jest prawdziwy: nic nie udaje funkcji, której kod jeszcze nie ma.' }));
    var body = h('div', {}, loading()); main.appendChild(body);
    return api('/features').then(function (r) {
      body.textContent = '';
      var groups = []; r.features.forEach(function (f) { if (groups.indexOf(f.group) < 0) groups.push(f.group); });
      var counts = {}; r.features.forEach(function (f) { counts[f.status] = (counts[f.status] || 0) + 1; });
      body.appendChild(h('p', { class: 'small', text: Object.keys(r.statusLabels).map(function (k) { return r.statusLabels[k] + ': ' + (counts[k] || 0); }).join(' · ') }));
      groups.forEach(function (g) {
        body.appendChild(h('h2', { style: 'margin-top:18px', text: g }));
        var grid = h('div', { class: 'grid g2' });
        r.features.filter(function (f) { return f.group === g; }).forEach(function (f) {
          grid.appendChild(h('div', { class: 'card' },
            h('div', { class: 'row', style: 'align-items:center;gap:8px' }, h('b', { text: f.name }), h('span', { class: 'badge ' + (f.status === 'dziala' ? 'live' : f.status === 'planowane' ? '' : 'demo'), text: r.statusLabels[f.status] }), f.liveTested === false ? h('span', { class: 'badge', title: 'Adapter napisany i przetestowany na przykładowych danych; nie uruchomiony jeszcze na żywym źródle', text: 'niesprawdzone na żywo' }) : null),
            h('p', { class: 'small', text: f.what }), h('p', { class: 'small muted', text: 'Jak działa: ' + f.how }), h('p', { class: 'small muted', text: 'Ograniczenia: ' + f.limits }), f.needs ? h('p', { class: 'small', text: 'Wymaga: ' + f.needs }) : null));
        });
        body.appendChild(grid);
      });
    }).catch(function (e) { body.textContent = ''; body.appendChild(errBox(e)); });
  };

  // ---------- SMART MONEY (SEC EDGAR: 13F, Form 4) ----------
  var usd = function (n) { return n == null ? '—' : n >= 1e9 ? nf(n / 1e9, 1) + ' mld $' : n >= 1e6 ? nf(n / 1e6, 0) + ' mln $' : nf(n, 0) + ' $'; };
  var KIND_CLS = { 'nowa': 'up', 'zwiększona': 'up', 'zmniejszona': 'dn', 'zlikwidowana': 'dn', 'bez zmian': 'flat' };
  function table(heads, rows, rightFrom) {
    return h('div', { class: 'scroll-x' }, h('table', {}, h('thead', {}, h('tr', {}, heads.map(function (t, i) { return h('th', { class: rightFrom != null && i >= rightFrom ? 'r' : '', text: t }); }))), h('tbody', {}, rows)));
  }
  var smartTab = store('smartTab') || 'funds';
  S.fundData = S.fundData || {};
  R.smart = function () {
    main.textContent = '';
    main.appendChild(h('h1', { text: 'Smart Money' }));
    main.appendChild(h('p', { class: 'lead' }, h('span', { class: 'badge live', text: 'SEC EDGAR — dane publiczne, bez klucza' }), ' Co robią duże fundusze i insiderzy spółek. Dane są opóźnione (13F do 45 dni, Form 4 do 2 dni roboczych) — to historia, nie sygnał do kopiowania transakcji.'));
    var body = h('div', {});
    main.appendChild(segment([['funds', 'Fundusze (13F)'], ['consensus', 'Konsensus'], ['insiders', 'Insiderzy + Invest Score']], smartTab, function (v) { smartTab = v; store('smartTab', v); drawSmart(body); }, 'Sekcja'));
    main.appendChild(h('div', { style: 'margin-top:14px' }, body));
    drawSmart(body);
    return Promise.resolve();
  };
  function drawSmart(body) {
    body.textContent = '';
    if (smartTab === 'funds') return fundsTab(body);
    if (smartTab === 'consensus') return consensusTab(body);
    return insidersTab(body);
  }
  function customFunds() { return store('customFunds') || []; }
  function fundsTab(body) {
    var detail = h('div', { style: 'margin-top:14px' });
    var list = h('div', { class: 'card' }, loading('Ładowanie listy…'));
    body.appendChild(list); body.appendChild(detail);
    api('/smartmoney/funds').then(function (r) {
      list.textContent = '';
      list.appendChild(h('h3', { text: 'Śledzeni zarządzający' }));
      list.appendChild(h('p', { class: 'small muted', text: r.notice }));
      var all = r.funds.concat(customFunds().map(function (c) { return { cik: c, label: 'CIK ' + c + ' (własny)', style: '' }; }));
      var row = h('div', { class: 'row', style: 'flex-wrap:wrap;gap:8px' });
      all.forEach(function (f) { row.appendChild(h('button', { class: 'btn ghost', title: f.style, text: f.label, onclick: function () { loadFund(f.cik, detail); } })); });
      list.appendChild(row);
      var inp = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'Numer CIK, np. 1067983', 'aria-label': 'Numer CIK funduszu', style: 'max-width:220px' });
      list.appendChild(h('div', { class: 'row', style: 'margin-top:10px' }, inp, h('button', { class: 'btn', text: 'Dodaj fundusz', onclick: function () {
        var v = inp.value.trim(); if (!/^\d{1,10}$/.test(v)) { banner('CIK to 1–10 cyfr (znajdziesz go na sec.gov/edgar/search).', true); return; }
        banner(''); var c = customFunds(); if (c.indexOf(v) < 0) c.push(v); store('customFunds', c); loadFund(v, detail); drawSmart(body);
      } })));
    }).catch(function (e) { list.textContent = ''; list.appendChild(errBox(e)); });
  }
  function loadFund(cik, into) {
    into.textContent = ''; into.appendChild(loading('Pobieranie raportów 13F z SEC (kilka zapytań, może potrwać do kilkunastu sekund)…'));
    return api('/smartmoney/fund?cik=' + encodeURIComponent(cik)).then(function (f) { S.fundData[cik] = f; into.textContent = ''; into.appendChild(fundCard(f)); return f; })
      .catch(function (e) { into.textContent = ''; into.appendChild(errBox(e)); });
  }
  function fundCard(f) {
    var kinds = ['wszystkie', 'nowa', 'zwiększona', 'zmniejszona', 'zlikwidowana', 'bez zmian'];
    var tb = h('div', {});
    var draw = function (k) {
      tb.textContent = '';
      var rows = f.changes.filter(function (c) { return k === 'wszystkie' || c.kind === k; }).map(function (c) {
        return h('tr', {}, h('td', { text: c.issuer + (c.ticker ? ' (' + c.ticker + ')' : '') }), h('td', { class: KIND_CLS[c.kind], text: c.kind }),
          h('td', { class: 'r', text: nf(c.weightNowPct, 1) + '%' }), h('td', { class: 'r', text: nf(c.weightPrevPct, 1) + '%' }),
          h('td', { class: 'r ' + cls(c.sharesChangePct), text: c.sharesChangePct == null ? 'nowa' : pf(c.sharesChangePct, 0) }), h('td', { class: 'r', text: usd(c.valueNowUsd) }));
      });
      tb.appendChild(rows.length ? table(['Spółka', 'Zmiana', 'Waga teraz', 'Waga poprz.', 'Δ akcji', 'Wartość'], rows, 2) : h('p', { class: 'muted', text: 'Brak pozycji w tej kategorii wśród 60 największych.' }));
    };
    var st = f.stats;
    var tile = function (l, v) { return h('div', { class: 'card' }, h('div', { class: 'small muted', text: l }), h('b', { text: v })); };
    var card = h('div', { class: 'card' },
      h('h3', { text: f.label }),
      h('p', { class: 'small muted', text: 'Raport za ' + f.reportDate + ', złożony ' + f.filingDate + ' (opóźnienie ' + f.delayDays + ' dni)' + (f.prevReportDate ? ' · porównanie z ' + f.prevReportDate : ' · brak poprzedniego raportu do porównania') + ' · nazwa w SEC: ' + f.entityName }),
      f.nameMatch === false ? h('p', { class: 'err small', role: 'alert', text: 'Uwaga: nazwa w SEC nie zgadza się z oczekiwaną dla tej pozycji listy — sprawdź numer CIK.' }) : null,
      h('div', { class: 'card', style: 'background:var(--card2);margin-bottom:10px' }, h('b', { text: 'Streszczenie (wyliczone regułowo z raportu)' }), f.digest.map(function (d) { return h('p', { class: 'small', text: '• ' + d }); })),
      f.style ? h('p', { class: 'small', text: 'Styl (opis redakcyjny, nie z raportu): ' + f.style }) : null,
      h('div', { class: 'grid g4' }, tile('Wartość portfela 13F', usd(st.totalUsd)), tile('Pozycji', String(st.positions)), tile('Top 1 / 5 / 10', nf(st.top1Pct, 0) + '% / ' + nf(st.top5Pct, 0) + '% / ' + nf(st.top10Pct, 0) + '%'), tile('Obrót (przybl.)', f.turnoverPct == null ? '—' : nf(f.turnoverPct, 0) + '%')),
      h('p', { class: 'small', text: 'Nowe: ' + (f.counts['nowa'] || 0) + ' · zwiększone: ' + (f.counts['zwiększona'] || 0) + ' · zmniejszone: ' + (f.counts['zmniejszona'] || 0) + ' · zlikwidowane: ' + (f.counts['zlikwidowana'] || 0) + ' · opcje: ' + nf(st.optionsPct, 1) + '% wartości · indeks HHI: ' + st.hhi }),
      segment(kinds.map(function (k) { return [k, k]; }), 'wszystkie', draw, 'Filtr zmian'), tb,
      f.notices.map(function (n) { return h('p', { class: 'small muted', text: '• ' + n }); }),
      h('p', { class: 'small' }, h('a', { href: f.source, target: '_blank', rel: 'noopener noreferrer', text: 'Zgłoszenia tego podmiotu w SEC EDGAR ↗' })));
    draw('wszystkie');
    return card;
  }
  function consensusTab(body) {
    var out = h('div', { style: 'margin-top:14px' });
    var btn = h('button', { class: 'btn', text: 'Wczytaj wszystkie fundusze z listy i policz konsensus' });
    body.appendChild(h('div', { class: 'card' }, h('p', { class: 'muted', text: 'Które spółki trzyma lub zwiększa wiele funduszy naraz. Każdy fundusz to kilka zapytań do SEC (limit SEC to ok. 10/s; wyniki są cache’owane), więc wczytywanie trwa. Raport 13F nie pokazuje shortów ani rynków spoza USA.' }), btn)); body.appendChild(out);
    btn.addEventListener('click', function () {
      btn.disabled = true; out.textContent = '';
      api('/smartmoney/funds').then(function (r) {
        var ciks = r.funds.map(function (f) { return f.cik; }).concat(customFunds()), done = 0, fail = [];
        var prog = h('p', { class: 'small muted', role: 'status', text: 'Wczytano 0 / ' + ciks.length }); out.appendChild(prog);
        var next = function (i) {
          if (i >= ciks.length) return Promise.resolve();
          var p = S.fundData[ciks[i]] ? Promise.resolve(S.fundData[ciks[i]]) : api('/smartmoney/fund?cik=' + ciks[i]).then(function (f) { S.fundData[ciks[i]] = f; return f; }).catch(function (e) { fail.push(ciks[i] + ': ' + e.message); });
          return p.then(function () { done++; prog.textContent = 'Wczytano ' + done + ' / ' + ciks.length; return next(i + 1); });
        };
        return next(0).then(function () {
          var funds = ciks.map(function (c) { return S.fundData[c]; }).filter(Boolean).map(function (f) { return { id: f.cik, name: f.label, reportDate: f.reportDate, changes: f.changes }; });
          if (!funds.length) throw new Error('Nie wczytano żadnego funduszu. ' + fail.join('; '));
          return api('/smartmoney/consensus', { body: { funds: funds } }).then(function (c) {
            btn.disabled = false; out.textContent = '';
            out.appendChild(h('div', { class: 'card' }, h('h3', { text: 'Konsensus (' + c.funds + ' funduszy)' }),
              table(['Spółka', 'Trzyma', 'Zwiększa', 'Nowa', 'Zmniejsza', 'Zamknęło', 'Śr. waga'], c.rows.map(function (x) {
                return h('tr', { title: x.holders.map(function (z) { return z.fund + ': ' + nf(z.weightPct, 1) + '% (' + z.kind + ')'; }).join('\n') }, h('td', { text: x.issuer }), h('td', { class: 'r', text: x.funds }), h('td', { class: 'r chg up', text: x.adding }), h('td', { class: 'r chg up', text: x.opened }), h('td', { class: 'r chg dn', text: x.reducing }), h('td', { class: 'r chg dn', text: x.closed }), h('td', { class: 'r', text: nf(x.avgWeightPct, 1) + '%' }));
              }), 1),
              h('p', { class: 'small muted', text: c.notice }), fail.length ? h('p', { class: 'small err', text: 'Nie wczytano: ' + fail.join('; ') }) : null,
              h('p', { class: 'small muted', text: 'Wielu funduszy w jednej spółce to nie dowód, że warto ją kupować: duże fundusze często trzymają te same, ogromne spółki (efekt tłumu), a dane są sprzed kilku tygodni.' })));
          });
        });
      }).catch(function (e) { btn.disabled = false; out.textContent = ''; out.appendChild(errBox(e)); });
    });
  }
  function insidersTab(body) {
    var out = h('div', { style: 'margin-top:14px' });
    var inp = h('input', { type: 'text', value: S.sym && /^[A-Z.]{1,6}$/.test(S.sym) ? S.sym : 'NVDA', 'aria-label': 'Symbol giełdowy spółki z USA', style: 'max-width:160px;text-transform:uppercase' });
    var go = function () {
      var sym = inp.value.trim().toUpperCase(); out.textContent = '';
      if (!/^[A-Z.\-]{1,10}$/.test(sym)) { banner('Podaj symbol, np. NVDA.', true); return; } banner('');
      out.appendChild(loading('Pobieranie Form 4 z SEC…'));
      Promise.all([api('/smartmoney/insiders?symbol=' + sym).then(function (x) { return { ok: x }; }, function (e) { return { err: e }; }), (byId(sym) ? api('/score?symbol=' + sym) : Promise.reject(new Error('Symbol spoza katalogu Invest Lab — Invest Score niedostępny.'))).then(function (x) { return { ok: x }; }, function (e) { return { err: e }; })]).then(function (r) {
        out.textContent = '';
        if (r[1].ok) out.appendChild(scoreCard(r[1].ok)); else out.appendChild(h('div', { class: 'card' }, h('h3', { text: 'Invest Score' }), h('p', { class: 'muted', text: 'Brak danych: ' + r[1].err.message })));
        if (r[0].err) { out.appendChild(h('div', { style: 'margin-top:14px' }, errBox(r[0].err))); return; }
        var i = r[0].ok, s = i.summary;
        out.appendChild(h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', { text: 'Insiderzy: ' + i.issuer }),
          h('p', { text: 'Okno ' + s.windowDays + ' dni, rynek jawny: zakupy ' + s.openMarketBuys + ' (' + s.distinctBuyers + ' os., ' + usd(s.buyValueUsd) + '), sprzedaże ' + s.openMarketSells + ' (' + s.distinctSellers + ' os., ' + usd(s.sellValueUsd) + ')' + (s.cluster ? ' — KLASTER ZAKUPÓW' : '') }),
          h('p', { class: 'small muted', text: s.note }),
          i.transactions.length ? table(['Data', 'Osoba', 'Rola', 'Kod', 'Akcje', 'Cena'], i.transactions.map(function (t) { return h('tr', {}, h('td', { text: t.date }), h('td', { text: t.owner }), h('td', { class: 'small', text: t.role }), h('td', { class: t.code === 'P' ? 'up' : t.code === 'S' ? 'dn' : '', text: t.code + (t.acquired ? ' (nabycie)' : ' (zbycie)') }), h('td', { class: 'r', text: nf(t.shares, 0) }), h('td', { class: 'r', text: t.price == null ? '—' : nf(t.price, 2) })); }), 4) : h('p', { class: 'muted', text: 'Brak transakcji w odczytanych zgłoszeniach.' }),
          h('p', { class: 'small muted', text: i.notice + ' Kody: P zakup, S sprzedaż, A przyznanie, M wykonanie opcji, F podatek, G darowizna.' })));
      });
    };
    body.appendChild(h('div', { class: 'card' }, h('div', { class: 'row' }, h('label', { text: 'Spółka z USA: ' }), inp, h('button', { class: 'btn', text: 'Sprawdź insiderów i Invest Score', onclick: go }))));
    body.appendChild(out);
  }
  function scoreCard(sc) {
    var big = sc.score == null ? 'brak wyniku' : sc.score + ' / 100';
    return h('div', { class: 'card' }, h('h3', { text: 'Invest Score — ' + sc.name }, ' ', modeBadge(sc.mode)),
      h('p', {}, h('b', { text: big }), ' · ', sc.label),
      h('div', { class: 'scroll-x' }, h('table', {}, h('tbody', {}, sc.components.map(function (c) {
        return h('tr', {}, h('td', { text: c.label + ' (waga ' + c.weight + ')' }), h('td', { class: 'r', text: c.score == null ? 'brak danych' : String(c.score) }), h('td', { class: 'small muted', text: c.score == null ? c.missing : c.reasons.join('; ') }));
      })))),
      sc.caveats.map(function (n) { return h('p', { class: 'small muted', text: '• ' + n }); }));
  }
  R.strategy = planned('Strategy Lab', 'Etap 3', 'Backtesting strategii.', ['Koszty, poślizg, walk-forward, ochrona przed look-ahead i survivorship bias', 'Wskaźniki są już liczone deterministycznie (src/lib/indicators.ts) — silnik backtestu jest kolejnym krokiem', 'Wyniki historyczne nigdy nie będą prezentowane jako prognoza']);

  // ---------- OKAZJE (wstępny skaner techniczny) ----------
  R.opps = function () {
    main.textContent = '';
    main.appendChild(h('h1', { text: 'Okazje' })); main.appendChild(h('p', { class: 'lead' }, h('span', { class: 'badge', text: 'Wstępny skaner — Etap 2 w toku' }), ' Pełny Invest Score (0–100) wymaga fundamentów, katalizatorów i Smart Money — tych danych jeszcze nie ma, więc go nie wyliczam.'));
    var out = h('div', { style: 'margin-top:14px' });
    var btn = h('button', { class: 'btn', text: 'Uruchom skaner techniczny dla ' + S.watch.length + ' obserwowanych (' + S.watch.length + ' zapytań do dostawcy)' });
    main.appendChild(h('div', { class: 'card' }, h('p', { class: 'muted', text: 'Skaner pobiera dzienne świece każdego instrumentu i wylicza trend oraz sygnały techniczne. Przy darmowych limitach dostawców może zużyć część dziennego limitu — dlatego uruchamia się ręcznie.' }), btn));
    main.appendChild(out);
    btn.addEventListener('click', function () {
      btn.disabled = true; out.textContent = ''; out.appendChild(loading('Skanowanie…'));
      Promise.all(S.watch.map(function (id) { return api('/analysis?symbol=' + encodeURIComponent(id)).then(function (a) { return { id: id, a: a }; }).catch(function (e) { return { id: id, err: e }; }); })).then(function (rs) {
        out.textContent = ''; btn.disabled = false;
        var rows = rs.map(function (x) {
          if (x.err) return { id: x.id, err: x.err.message };
          var a = x.a, bull = a.signals.filter(function (s) { return s.bias === 'bullish'; }).length, bear = a.signals.filter(function (s) { return s.bias === 'bearish'; }).length;
          return { id: x.id, name: a.name, trend: a.trend.direction, bull: bull, bear: bear, rsi: a.last.rsi, conflict: a.conflict.hasConflict, mode: a.mode, net: bull - bear };
        }).sort(function (p, q) { return (q.net || -99) - (p.net || -99); });
        out.appendChild(h('div', { class: 'card scroll-x' }, h('table', {}, h('thead', {}, h('tr', {}, ['Symbol', 'Trend', 'Sygnały ▲', 'Sygnały ▼', 'RSI', 'Uwagi'].map(function (t, i) { return h('th', { class: i > 1 && i < 5 ? 'r' : '', text: t }); }))),
          h('tbody', {}, rows.map(function (r) { return r.err ? h('tr', {}, h('td', { text: r.id }), h('td', { colspan: '5', class: 'err small', text: 'brak danych: ' + r.err })) : h('tr', { style: 'cursor:pointer', onclick: function () { openSym(r.id); } }, h('td', { text: r.id + ' · ' + r.name }), h('td', { text: r.trend }), h('td', { class: 'r chg up', text: r.bull }), h('td', { class: 'r chg dn', text: r.bear }), h('td', { class: 'r', text: nf(r.rsi, 0) }), h('td', { class: 'small muted', text: (r.conflict ? 'sprzeczne sygnały · ' : '') + (r.mode === 'demo' ? 'DEMO' : '') })); }))),
          h('p', { class: 'small muted', text: 'Liczba sygnałów to nie ocena inwestycyjna. Sortowanie według bilansu sygnałów technicznych; brak danych fundamentalnych nie jest wliczany jako plus.' })));
      });
    });
    return Promise.resolve();
  };

  // ---------- ANALIZA ----------
  function symbolPicker(onchange, kinds) {
    var sel = h('select', { 'aria-label': 'Instrument' });
    S.cat.instruments.forEach(function (i) {
      if (kinds && kinds.indexOf(i.kind) < 0) return; sel.appendChild(h('option', { value: i.id, text: i.id + ' — ' + i.name })); });
    if (!kinds || kinds.indexOf((byId(S.sym) || {}).kind) >= 0) sel.value = S.sym; sel.addEventListener('change', function () { S.sym = sel.value; store('sym', S.sym); onchange(); });
    return sel;
  }
  function segment(opts, cur, cb, label) {
    var seg = h('div', { class: 'seg', role: 'group', 'aria-label': label });
    opts.forEach(function (o) { var b = h('button', { 'aria-pressed': String(o[0] === cur), text: o[1], onclick: function () { seg.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); }); b.setAttribute('aria-pressed', 'true'); cb(o[0]); } }); seg.appendChild(b); });
    return seg;
  }
  /* Zakresy w stylu Revoluta: [etykieta, interwał świec, dni widoku (0 = cała historia)] */
  var RANGES = [['1D', '15min', 1], ['1T', '1h', 7], ['1M', '1d', 30], ['3M', '1d', 91], ['1R', '1d', 365], ['Max', '1w', 0]];
  R.analysis = function () {
    main.textContent = '';
    var body = h('div', {});
    var head = h('div', { class: 'row', style: 'margin-bottom:12px' }, h('div', {}, h('h1', { text: 'Analiza spółki' })));
    var load = function () { loadAnalysis(body); };
    var ctl = h('div', { class: 'row', style: 'margin-bottom:12px' }, symbolPicker(load),
      segment(RANGES.map(function (r) { return [r[0], r[0]]; }), S.rangeKey || '', function (v) { var r = RANGES.filter(function (q) { return q[0] === v; })[0]; S.rangeKey = v; S.days = r[2]; S.interval = r[1]; store('interval', r[1]); load(); }, 'Zakres'),
      segment([['15min', '15m'], ['1h', '1G'], ['1d', '1D'], ['1w', '1T'], ['1mo', '1M']], S.interval, function (v) { S.interval = v; S.days = 0; S.rangeKey = ''; store('interval', v); load(); }, 'Interwał świec'));
    main.appendChild(head); main.appendChild(ctl); main.appendChild(body);
    load(); return Promise.resolve();
  };
  function loadAnalysis(body) {
    disposeCharts(); body.textContent = ''; body.appendChild(loading('Pobieranie świec i liczenie wskaźników…'));
    return api('/analysis?symbol=' + encodeURIComponent(S.sym) + '&interval=' + S.interval + '&bench=%5EGSPC').then(function (a) {
      body.textContent = ''; demoNotice([a.mode]);
      var last = a.candles[a.candles.length - 1], prev = a.candles[a.candles.length - 2], chg = prev ? ((last[4] - prev[4]) / prev[4]) * 100 : 0;
      body.appendChild(h('div', { class: 'row', style: 'margin-bottom:10px;align-items:center' }, h('div', { style: 'font-size:24px;font-weight:700', text: nf(last[4], last[4] < 10 ? 4 : 2) + ' ' + a.currency }), h('span', { class: 'chg ' + cls(chg), text: arrow(chg) + pf(chg) }), modeBadge(a.mode), h('span', { class: 'muted small', text: a.name + ' · ' + (a.sourceLabel || a.source) + ' · ostatnie dane ' + new Date(last[0]).toISOString().slice(0, 10) })));
      if (a.notice) body.appendChild(h('p', { class: 'small warn', text: a.notice }));
      var box = h('div', { class: 'chartbox' }); body.appendChild(box);
      var chart = new window.CandleChart(box, { bars: S.interval === '1d' ? 120 : 100, key: S.sym, days: S.rangeKey ? S.days : 0 }); S.charts.push(chart); chart.set(a);
      body.insertBefore(chart.toolbar(), box);
      var tg = h('div', { style: 'margin:10px 0' });
      var GROUPS = [['Nakładki', [['sma20', 'SMA20'], ['sma50', 'SMA50'], ['sma200', 'SMA200'], ['ema12', 'EMA12'], ['ema26', 'EMA26'], ['vwap', 'VWAP'], ['bb', 'Bollinger'], ['kc', 'Keltner'], ['dc', 'Donchian'], ['ich', 'Ichimoku'], ['sar', 'Parabolic SAR'], ['st', 'Supertrend'], ['levels', 'Wsparcia/opory'], ['pivots', 'Pivoty'], ['autofib', 'Auto-Fibonacci']]],
        ['Panele', [['vol', 'Wolumen'], ['rsi', 'RSI'], ['macd', 'MACD'], ['stoch', 'Stochastic'], ['willr', 'Williams %R'], ['cci', 'CCI'], ['mfi', 'MFI'], ['aroon', 'Aroon'], ['adx', 'ADX/DI'], ['atr', 'ATR'], ['obv', 'OBV']]]];
      GROUPS.forEach(function (gr) {
        var det = h('details', { class: 'card', style: 'padding:8px 12px;margin:8px 0' }, h('summary', { text: gr[0] + ' (' + gr[1].length + ')', style: 'cursor:pointer;font-weight:600' }));
        var row = h('div', { class: 'row', style: 'margin-top:8px' });
        gr[1].forEach(function (t) {
          var cb = h('input', { type: 'checkbox', id: 'tg_' + t[0], style: 'min-height:auto' }); cb.checked = !!chart.show[t[0]]; cb.addEventListener('change', function () { chart.toggle(t[0], cb.checked); });
          row.appendChild(h('label', { for: 'tg_' + t[0], style: 'flex-direction:row;align-items:center;gap:6px;min-height:36px' }, cb, t[1]));
        });
        det.appendChild(row); tg.appendChild(det); if (gr[0] === 'Nakładki') det.open = true;
      });
      body.appendChild(tg);
      body.appendChild(h('p', { class: 'small muted', text: 'Wykres: przeciągnij, aby przesuwać; kółko myszy lub szczypnięcie, aby przybliżyć; strzałki i +/− na klawiaturze. ▲▼ — wybicia, ✕ — fałszywe wybicie. Rysunki (linie, Fibonacci, pomiar) zapisują się w tej przeglądarce osobno dla każdego instrumentu.' }));
      if (a.autoFib) {
        var af = a.autoFib, fc = h('div', { class: 'card', style: 'margin-bottom:14px' }, h('h3', { text: 'Fibonacci z ostatniego ruchu (wykryty automatycznie)' }),
          h('p', { class: 'small', text: 'Ruch ' + (af.direction === 'up' ? 'wzrostowy' : 'spadkowy') + ' z ' + nf(af.from) + ' do ' + nf(af.to) + '. Najbliższy poziom do bieżącej ceny: ' + (af.nearest ? af.nearest.ratio + ' (' + nf(af.nearest.price) + ')' : '—') + '.' }));
        var ft = h('div', { class: 'scroll-x' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, h('th', { text: 'Zniesienie' }), h('th', { text: 'Cena' }), h('th', { text: 'Rozszerzenie' }), h('th', { text: 'Cena' }))),
          h('tbody', {}, af.levels.map(function (l, i) { var e = af.extensions[i]; return h('tr', {}, h('td', { text: String(l.ratio) }), h('td', { text: nf(l.price) }), h('td', { text: e ? String(e.ratio) : '' }), h('td', { text: e ? nf(e.price) : '' })); }))));
        fc.appendChild(ft); fc.appendChild(h('p', { class: 'small muted', text: af.note + ' Włącz „Auto-Fibonacci” w nakładkach, aby zobaczyć poziomy na wykresie.' })); body.appendChild(fc);
      }
      // wskaźniki
      var L = a.last;
      body.appendChild(h('div', { class: 'grid g4', style: 'margin-bottom:14px' }, [['RSI(14)', nf(L.rsi, 1)], ['MACD hist.', nf(L.macdHist, 3)], ['ATR(14)', nf(L.atr, 3)], ['ADX(14)', nf(L.adx, 1)], ['SMA50', nf(L.sma50)], ['SMA200', nf(L.sma200)], ['Zmienność roczna', L.volatility != null ? nf(L.volatility, 1) + '%' : '—'], ['Siła względna vs S&P 500', L.relStrength != null ? nf(L.relStrength, 2) : '—']].map(function (m) { return h('div', { class: 'card' }, h('div', { class: 'small muted', text: m[0] }), h('div', { style: 'font-size:18px;font-weight:650', text: m[1] })); })));
      var sig = h('div', { class: 'card' }, h('h3', { text: 'Sygnały techniczne (reguły, nie rekomendacja)' }), h('p', { class: a.conflict.hasConflict ? 'warn' : 'muted', text: a.conflict.text }));
      a.signals.forEach(function (s) { sig.appendChild(h('div', { class: 'sig' }, h('span', { class: 'b ' + (s.bias === 'bullish' ? 'bull' : s.bias === 'bearish' ? 'bear' : 'neu'), text: s.bias === 'bullish' ? '▲' : s.bias === 'bearish' ? '▼' : '●' }), h('div', {}, h('b', { text: s.label + (s.value ? ' · ' + s.value : '') }), h('div', { class: 'small muted', text: s.explanation })))); });
      var lv = h('div', { class: 'card' }, h('h3', { text: 'Trend, poziomy, formacje' }), h('p', { text: 'Trend: ' + a.trend.direction + ' (' + a.trend.strength + '). ' + a.trend.reasons.join('; ') + '.' }));
      a.levels.forEach(function (l) { lv.appendChild(h('div', { class: 'small', text: (l.kind === 'support' ? 'Wsparcie ' : 'Opór ') + nf(l.price) + ' · ' + l.touches + ' dotknięć · ' + pf(l.distancePct, 1) + ' od ceny' })); });
      if (a.patterns.length) lv.appendChild(h('p', { class: 'small', text: 'Formacje świecowe (ostatnie): ' + a.patterns.slice(-4).map(function (p) { return p.name + ' ' + new Date(p.t).toISOString().slice(0, 10); }).join('; ') }));
      if (a.gaps.length) lv.appendChild(h('p', { class: 'small', text: 'Luki cenowe: ' + a.gaps.slice(-3).map(function (g) { return (g.type === 'up' ? '↑' : '↓') + nf(g.sizePct, 1) + '% ' + new Date(g.t).toISOString().slice(0, 10); }).join('; ') }));
      a.notes.forEach(function (n) { lv.appendChild(h('p', { class: 'small muted', text: n })); });
      body.appendChild(h('div', { class: 'grid g2' }, sig, lv));
      body.appendChild(h('div', { class: 'row', style: 'margin-top:14px' }, h('a', { class: 'btn', style: 'text-decoration:none', href: '#/analyst', text: 'Raport AI Analyst (14 sekcji)' }), h('a', { class: 'btn ghost', style: 'text-decoration:none', href: '#/portfolio', text: 'Przejdź do portfela' })));
      var profOut = h('details', { class: 'card', style: 'margin-top:14px', open: '' }, h('summary', { style: 'cursor:pointer;font-weight:600', text: 'Czym jest ten instrument? Geneza i cel' }), loading());
      body.appendChild(profOut);
      api('/profile?symbol=' + encodeURIComponent(S.sym)).then(function (r) {
        var pr = r.profile, list = function (t, a) { return a && a.length ? h('div', {}, h('b', { class: 'small', text: t }), h('ul', { class: 'small' }, a.map(function (x) { return h('li', { text: x }); }))) : null; };
        while (profOut.children.length > 1) profOut.removeChild(profOut.lastChild);
        profOut.appendChild(h('p', {}, h('b', { text: pr.oneLiner })));
        if (!r.specific) profOut.appendChild(h('p', { class: 'small muted', text: 'Brak szczegółowej karty dla tego instrumentu — poniżej opis ogólny dla rodzaju instrumentu.' }));
        [['Skąd się wziął', pr.genesis], ['Po co istnieje / jaki problem rozwiązuje', pr.purpose], ['Jak działa i na czym zarabia', pr.model]].forEach(function (x) { profOut.appendChild(h('p', { class: 'small' }, h('b', { text: x[0] + ': ' }), x[1])); });
        [list('Co porusza ceną', pr.drivers), list('Główne ryzyka', pr.risks), list('Częste nieporozumienia', pr.myths)].forEach(function (n) { if (n) profOut.appendChild(n); });
        (pr.sources || []).forEach(function (so) { profOut.appendChild(h('p', { class: 'small' }, h('a', { href: so.url, target: '_blank', rel: 'noopener noreferrer', text: so.label + ' ↗' }))); });
        profOut.appendChild(h('p', { class: 'small muted', text: r.notice + ' (stan wiedzy: ' + r.knowledgeAsOf + ')' }));
      }).catch(function (e) { profOut.removeChild(profOut.lastChild); profOut.appendChild(errBox(e)); });
      var inst = byId(S.sym);
      if (inst && (inst.kind === 'stock' || inst.kind === 'etf')) { var scOut = h('div', {}); body.appendChild(h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', { text: 'Invest Score (częściowy)' }), h('p', { class: 'small muted', text: 'Łączy trend, momentum, zmienność i (dla spółek z USA) transakcje insiderów. Składniki bez danych są pomijane i jawnie wymienione; fundamenty nie są jeszcze podłączone.' }), h('button', { class: 'btn', text: 'Policz Invest Score', onclick: function (ev) { ev.target.disabled = true; scOut.textContent = ''; scOut.appendChild(loading('Liczenie…')); api('/score?symbol=' + encodeURIComponent(S.sym)).then(function (x) { scOut.textContent = ''; scOut.appendChild(scoreCard(x)); ev.target.disabled = false; }).catch(function (e) { scOut.textContent = ''; scOut.appendChild(errBox(e)); ev.target.disabled = false; }); } }), scOut)); }
      if (inst && inst.kind === 'stock') body.appendChild(h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', { text: 'Fundamenty' }), h('p', { class: 'muted', text: 'Brak danych: moduł fundamentalny (przychody, EPS, P/E, FCF, marże) nie jest jeszcze podłączony (Etap 2, Financial Modeling Prep). Brak danych ≠ dobre fundamenty.' })));
      api('/news?symbol=' + encodeURIComponent(S.sym)).then(function (n) { body.appendChild(h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', { text: 'Wiadomości powiązane' }, ' ', modeBadge(n.mode)), newsList(n.items.slice(0, 6)))); }).catch(function () { });
    }).catch(function (e) { body.textContent = ''; body.appendChild(errBox(e)); });
  }

  // ---------- AI ANALYST ----------
  R.analyst = function () {
    main.textContent = '';
    main.appendChild(h('h1', { text: 'AI Analyst' })); main.appendChild(h('p', { class: 'lead', text: 'Raport 14 sekcji liczony deterministycznie z danych backendu. Każda sekcja jest oznaczona: fakt / wyliczenie / interpretacja / brak danych. Model językowy (opcjonalny) dodaje tylko komentarz oznaczony jako interpretacja.' }));
    var out = h('div', { style: 'margin-top:14px' }), aiChk = h('input', { type: 'checkbox', id: 'aiChk', style: 'min-height:auto' });
    var run = function () {
      out.textContent = ''; out.appendChild(loading('Generowanie raportu…'));
      api('/analyst/report', { body: { symbol: S.sym, interval: S.interval === '15min' || S.interval === '1h' ? '1d' : S.interval, ai: aiChk.checked, maxLossPct: S.pf ? S.pf.settings.maxLossPct : 20 } }).then(function (r) { renderReport(out, r); }).catch(function (e) { out.textContent = ''; out.appendChild(errBox(e)); });
    };
    main.appendChild(h('div', { class: 'row' }, symbolPicker(function () { }), h('label', { for: 'aiChk', style: 'flex-direction:row;align-items:center;gap:6px' }, aiChk, 'Dodaj komentarz AI (wymaga klucza, kosztuje tokeny)'), h('button', { class: 'btn', text: 'Generuj raport', onclick: run })));
    main.appendChild(out);
    // pytania
    var q = h('textarea', { placeholder: 'Zadaj pytanie po polsku, np. „Dlaczego ta spółka rosła w ostatnim miesiącu?"', maxlength: '1000', 'aria-label': 'Pytanie do AI Analyst' }), ans = h('div', { style: 'margin-top:8px' });
    main.appendChild(h('div', { class: 'card', style: 'margin-top:18px' }, h('h2', { text: 'Zapytaj AI Analyst' }), q, h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'btn', text: 'Zapytaj', onclick: function () {
      ans.textContent = ''; ans.appendChild(loading('Myślę…'));
      api('/analyst/ask', { body: { question: q.value, symbol: S.sym } }).then(function (r) { ans.textContent = ''; ans.appendChild(h('div', { class: 'card', style: 'background:var(--card2)' }, h('span', { class: 'tag', text: r.label }), h('p', { text: r.answer }), h('p', { class: 'small muted', text: 'Model: ' + r.model + (r.cached ? ' (z cache)' : ' · koszt ≈ $' + nf(r.costUsd, 4)) }))); }).catch(function (e) { ans.textContent = ''; ans.appendChild(h('div', { class: 'empty', text: e.message })); });
    } })), ans));
    var presets = [['thesis', 'Teza i antyteza (adwokat diabła)'], ['premortem', 'Pre-mortem: co może pójść źle'], ['explain', 'Wyjaśnij jak początkującemu']];
    main.appendChild(h('div', { class: 'row', style: 'margin-top:8px;flex-wrap:wrap;gap:8px' }, presets.map(function (p) { return h('button', { class: 'btn ghost', text: p[1] + ' — ' + S.sym, onclick: function () {
      ans.textContent = ''; ans.appendChild(loading('Myślę…'));
      api('/analyst/ask', { body: { preset: p[0], symbol: S.sym } }).then(function (r) { ans.textContent = ''; ans.appendChild(h('div', { class: 'card', style: 'background:var(--card2)' }, h('span', { class: 'tag', text: r.label }), h('p', { text: r.answer }))); }).catch(function (e) { ans.textContent = ''; ans.appendChild(errBox(e)); });
    } }); })));
    run(); return Promise.resolve();
  };
  function renderReport(out, r) {
    out.textContent = ''; var rp = r.report; demoNotice([rp.mode]);
    out.appendChild(h('div', { class: 'row', style: 'align-items:center;margin-bottom:10px' }, h('h2', { style: 'margin:0', text: rp.name + ' (' + rp.symbol + ')' }), modeBadge(rp.mode), h('span', { class: 'small muted', text: 'wygenerowano ' + new Date(rp.generatedAt).toLocaleString('pl-PL') })));
    if (r.ai) { out.appendChild(r.ai.error ? h('div', { class: 'card warn', style: 'margin-bottom:10px', text: 'Komentarz AI niedostępny: ' + r.ai.error.message }) : h('div', { class: 'card', style: 'margin-bottom:10px;border-color:var(--warn)' }, h('span', { class: 'tag', text: r.ai.label }), h('p', { text: r.ai.text }), h('p', { class: 'small muted', text: r.ai.model + (r.ai.cached ? ' · cache' : ' · ≈ $' + nf(r.ai.costUsd, 4)) }))); }
    var kindName = { 'fakt': 'FAKT', 'wyliczenie': 'WYLICZENIE', 'interpretacja': 'INTERPRETACJA', 'brak danych': 'BRAK DANYCH' };
    rp.sections.forEach(function (s, i) {
      var d = h('details', { class: 'sec' }); if (i < 3 || s.id === 'plan') d.open = true;
      d.appendChild(h('summary', {}, h('span', { text: s.n + '. ' + s.title }), h('span', { class: 'kind k-' + s.kind.split(' ')[0], text: kindName[s.kind] })));
      d.appendChild(h('div', { class: 'body' }, s.lines.map(function (l) { return h('p', { text: l }); })));
      out.appendChild(d);
    });
    out.appendChild(h('p', { class: 'small muted', text: rp.disclaimer }));
  }

  // ---------- PORTFEL ----------
  function persist(st) { S.pf = st; store('pf', st); }
  function ensurePortfolio() { if (S.pf) return Promise.resolve(S.pf); return api('/portfolio/new', { body: {} }).then(function (r) { persist(r.state); return r.state; }); }
  R.portfolio = function () {
    return ensurePortfolio().then(function () { return renderPortfolio(); });
  };
  function renderPortfolio() {
    return api('/portfolio/value', { body: { state: S.pf, correlations: true } }).then(function (r) {
      persist(r.state); var v = r.valuation, st = r.state, s = st.settings;
      main.textContent = '';
      var modes = Object.keys(v.positions || {}).length ? [] : []; if (v.warnings.some(function (w) { return /DEMO/.test(w); })) banner(S.health.dataMode === 'demo' ? 'DANE DEMO: wyceny i transakcje oparte na syntetycznych cenach — wynik nie jest realny.' : 'W portfelu są stare transakcje zawarte po cenach DEMO, więc wynik jest nieprawdziwy. Aby zacząć na prawdziwych cenach, zresetuj wirtualny portfel w Ustawieniach.');
      main.appendChild(h('h1', { text: 'Portfel Lab' })); main.appendChild(h('p', { class: 'lead', text: 'Wirtualny portfel (' + s.platform + ', rozliczenie w PLN). Invest Lab nie składa żadnych zleceń. Koszty i spread walutowy to ustawienia do zweryfikowania u brokera.' }));
      var pl = v.equityPLN - s.startingCapitalPLN, plp = (pl / s.startingCapitalPLN) * 100;
      main.appendChild(h('div', { class: 'grid g4' },
        h('div', { class: 'card' }, h('div', { class: 'small muted', text: 'Wartość portfela' }), h('div', { style: 'font-size:24px;font-weight:700', text: nf(v.equityPLN) + ' PLN' })),
        h('div', { class: 'card' }, h('div', { class: 'small muted', text: 'Wynik vs kapitał startowy' }), h('div', { class: 'chg ' + cls(pl), style: 'font-size:20px', text: arrow(pl) + nf(pl) + ' PLN (' + pf(plp) + ')' })),
        h('div', { class: 'card' }, h('div', { class: 'small muted', text: 'Gotówka' }), h('div', { style: 'font-size:20px;font-weight:650', text: nf(st.cashPLN) + ' PLN' })),
        h('div', { class: 'card' }, h('div', { class: 'small muted', text: 'Limit straty ' + s.maxLossPct + '% (Twoja akceptacja, nie gwarancja)' }), h('div', { style: 'font-size:20px;font-weight:650', text: 'Próg: ' + nf(s.startingCapitalPLN * (1 - s.maxLossPct / 100)) + ' PLN' }), h('div', { class: 'small', text: v.riskLimit ? v.riskLimit.message : '' }))));
      v.warnings.forEach(function (w) { main.appendChild(h('div', { class: 'card warn', style: 'margin-top:10px', role: 'status', text: '⚠ ' + w })); });
      Object.keys(r.markErrors || {}).forEach(function (k) { main.appendChild(h('div', { class: 'card err', style: 'margin-top:10px', text: 'Brak wyceny ' + k + ': ' + r.markErrors[k].message })); });
      // pozycje
      var pc = h('div', { class: 'card scroll-x', style: 'margin-top:14px' }, h('h3', { text: 'Pozycje' }));
      if (!v.positions.length) pc.appendChild(h('p', { class: 'muted', text: 'Brak otwartych pozycji. Użyj formularza poniżej, aby dokonać wirtualnego zakupu.' }));
      else pc.appendChild(h('table', {}, h('thead', {}, h('tr', {}, ['Symbol', 'Ilość', 'Cena', 'Wartość PLN', 'Wynik PLN', 'Udział', ''].map(function (t, i) { return h('th', { class: i > 0 && i < 6 ? 'r' : '', text: t }); }))), h('tbody', {}, v.positions.map(function (p) {
        return h('tr', {}, h('td', { text: p.symbol + (p.stale ? ' ⚠' : '') }), h('td', { class: 'r', text: nf(p.qty, 4) }), h('td', { class: 'r', text: p.priceLocal != null ? nf(p.priceLocal) + ' ' + p.currency : 'brak' }), h('td', { class: 'r', text: nf(p.valuePLN) }), h('td', { class: 'r chg ' + cls(p.pnlPLN), text: nf(p.pnlPLN) + ' (' + pf(p.pnlPct, 1) + ')' }), h('td', { class: 'r', text: nf(p.weightPct, 1) + '%' }), h('td', {}, h('button', { class: 'btn ghost', text: 'Sprzedaj całość', onclick: function () { doTrade(p.symbol, 'sell', 'all'); } })));
      }))));
      main.appendChild(pc);
      // formularz
      var sym = symbolPicker(function () { }, ['stock', 'etf']), amt = h('input', { type: 'number', min: '1', step: '1', value: '250', 'aria-label': 'Kwota w PLN', style: 'width:130px' }), why = h('input', { type: 'text', maxlength: '300', placeholder: 'Uzasadnienie (opcjonalnie, do dziennika)', style: 'flex:1;min-width:200px' }), msg = h('div', { class: 'small', role: 'status' });
      var doTrade = function (symbol, side, qty) {
        msg.textContent = 'Wysyłanie…';
        var body = { state: S.pf, symbol: symbol, side: side, rationale: why.value };
        if (qty) body.qty = qty; else body.amountPLN = Number(amt.value);
        api('/portfolio/trade', { body: body }).then(function (res) { persist(res.state); renderPortfolio(); }).catch(function (e) { msg.className = 'small err'; msg.textContent = e.message; });
      };
      main.appendChild(h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', { text: 'Wirtualna transakcja (akcje i ETF, ułamki dozwolone)' }), h('div', { class: 'row' }, h('label', {}, 'Instrument', sym), h('label', {}, 'Kwota (PLN)', amt), why, h('button', { class: 'btn', text: 'Kup za kwotę', onclick: function () { doTrade(sym.value, 'buy'); } })), msg));
      // kalkulator wielkości pozycji
      var ent = h('input', { type: 'number', step: 'any', placeholder: 'cena wejścia (puste = bieżąca)', style: 'width:200px' }), stp = h('input', { type: 'number', step: 'any', placeholder: 'poziom stop (wymagany)', style: 'width:180px' }), rk = h('input', { type: 'number', step: 'any', value: '2', style: 'width:90px', 'aria-label': 'Ryzyko %' }), szOut = h('div', { class: 'small', style: 'margin-top:8px' });
      main.appendChild(h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', { text: 'Kalkulator wielkości pozycji' }), h('div', { class: 'row' }, h('label', {}, 'Instrument', symbolPicker(function () { })), h('label', {}, 'Wejście', ent), h('label', {}, 'Stop', stp), h('label', {}, 'Ryzyko % kapitału', rk), h('button', { class: 'btn ghost', text: 'Oblicz', onclick: function () {
        szOut.textContent = '…'; api('/portfolio/size', { body: { symbol: S.sym, entry: ent.value || undefined, stop: stp.value, riskPct: rk.value, state: S.pf, equityPLN: v.equityPLN, cashPLN: st.cashPLN } }).then(function (z) { szOut.className = 'small'; szOut.textContent = 'Wielkość pozycji: ' + nf(z.qty, 4) + ' szt. ≈ ' + nf(z.positionPLN) + ' PLN (' + nf(z.positionPctOfEquity, 1) + '% kapitału); strata przy stopie ≈ ' + nf(z.lossIfStopPLN) + ' PLN (' + nf(z.lossPctOfEquity, 2) + '% kapitału).'; if (z.warnings && z.warnings.length) szOut.textContent += ' ⚠ ' + z.warnings.join(' '); }).catch(function (e) { szOut.className = 'small err'; szOut.textContent = e.message; });
      } })), szOut));
      // korelacje + benchmark + scenariusz
      if (r.correlations && r.correlations.ids && r.correlations.ids.length >= 2) main.appendChild(h('div', { class: 'card scroll-x', style: 'margin-top:14px' }, h('h3', { text: 'Korelacje dzienne zwrotów (120 sesji)' }), h('table', {}, h('thead', {}, h('tr', {}, [''].concat(r.correlations.ids).map(function (t) { return h('th', { text: t }); }))), h('tbody', {}, r.correlations.matrix.map(function (row, i) { return h('tr', {}, [h('td', { text: r.correlations.ids[i] })].concat(row.map(function (x) { return h('td', { text: x == null ? '—' : nf(x, 2) }); }))); }))), h('p', { class: 'small muted', text: 'Korelacja nie dowodzi przyczynowości i zmienia się w czasie.' })));
      main.appendChild(h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', { text: 'Benchmark (S&P 500)' }), r.benchmark ? h('p', { text: 'Portfel: ' + pf(r.benchmark.portfolioReturnPct) + ' · S&P 500: ' + pf(r.benchmark.benchmarkReturnPct) + ' · różnica: ' + pf(r.benchmark.excessPct) }) : h('p', { class: 'muted', text: r.benchmarkNote || 'Brak danych.' })));
      if (st.positions.length) {
        var shock = h('input', { type: 'number', value: '-10', step: '1', style: 'width:90px', 'aria-label': 'Szok cen %' }), sco = h('div', { class: 'small', style: 'margin-top:8px' });
        main.appendChild(h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', { text: 'Scenariusz „co jeśli"' }), h('div', { class: 'row' }, h('label', {}, 'Zmiana cen wszystkich pozycji (%)', shock), h('button', { class: 'btn ghost', text: 'Symuluj', onclick: function () {
          var shocks = {}; st.positions.forEach(function (p) { shocks[p.symbol] = Number(shock.value); });
          api('/portfolio/scenario', { body: { state: S.pf, shocks: shocks } }).then(function (z) { var sc = z.scenario; sco.textContent = 'Wartość po scenariuszu: ' + nf(sc.equityAfter) + ' PLN (' + pf(sc.deltaPct) + ' wobec obecnej); ' + (sc.breachesLimit ? '⚠ przekroczyłby Twój próg akceptowanej straty.' : 'nie przekracza progu akceptowanej straty.'); }).catch(function (e) { sco.textContent = e.message; });
        } })), sco));
      }
      // historia i dziennik
      main.appendChild(h('div', { class: 'card scroll-x', style: 'margin-top:14px' }, h('h3', { text: 'Historia transakcji' }), st.trades.length ? h('table', {}, h('thead', {}, h('tr', {}, ['Data', 'Symbol', 'Typ', 'Ilość', 'Cena', 'Kwota PLN', 'Prowizja', 'Dane'].map(function (t) { return h('th', { text: t }); }))), h('tbody', {}, st.trades.slice().reverse().slice(0, 30).map(function (t) { return h('tr', {}, h('td', { text: new Date(t.ts).toLocaleString('pl-PL') }), h('td', { text: t.symbol }), h('td', { text: t.side === 'buy' ? 'Kupno' : 'Sprzedaż' }), h('td', { text: nf(t.qty, 4) }), h('td', { text: nf(t.priceLocal) + ' ' + t.currency }), h('td', { text: nf(t.totalPLN) }), h('td', { text: nf(t.feeLocal) + ' ' + t.currency }), h('td', { text: t.dataMode === 'demo' ? 'DEMO' : 'live' })); }))) : h('p', { class: 'muted', text: 'Brak transakcji.' })));
      var jt = h('textarea', { placeholder: 'Notatka do dziennika inwestycyjnego (decyzja, powód, emocje)…', maxlength: '2000', 'aria-label': 'Notatka' });
      main.appendChild(h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', { text: 'Dziennik inwestycyjny' }), jt, h('button', { class: 'btn ghost', style: 'margin-top:8px', text: 'Zapisz notatkę', onclick: function () { if (!jt.value.trim()) return; api('/portfolio/journal', { body: { state: S.pf, text: jt.value } }).then(function (z) { persist(z.state); renderPortfolio(); }).catch(function (e) { banner(e.message, true); }); } }), h('div', { style: 'margin-top:10px' }, st.journal.slice(0, 8).map(function (j) { return h('div', { class: 'small', style: 'padding:4px 0;border-top:1px solid var(--line)' }, h('span', { class: 'muted', text: new Date(j.ts).toLocaleString('pl-PL') + ' — ' }), j.text); }))));
      // eksperyment
      var ex = (st.experiments || []).filter(function (e) { return !e.closedAt; })[0];
      main.appendChild(h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', { text: 'Tryb eksperymentu: ' + s.experiment.start + ' → ' + s.experiment.end }), h('p', { class: 'small muted', text: 'Cel: wybór ' + s.experiment.targetPicks + ' spółek. Eksperyment startował przed dzisiejszą datą — transakcje DEMO nie wchodzą do oceny. Wirtualne wyniki ≠ realne (brak poślizgu, uproszczone koszty).' }), ex ? h('p', { text: 'Aktywny: ' + ex.name + ' — ' + ex.hypothesis }) : h('p', { class: 'muted', text: 'Brak aktywnego eksperymentu.' })));
    });
  }

  // ---------- AKADEMIA ----------
  var LESSONS = [
    ['Dlaczego cena się porusza?', 'Cena to wynik zleceń kupujących i sprzedających. Wiadomości, wyniki spółek, stopy procentowe i nastroje zmieniają oczekiwania. Zbieżność w czasie wiadomości i ruchu ceny nie dowodzi przyczyny — Invest Lab oznacza takie powiązania jako hipotezy.'],
    ['RSI, MACD, średnie kroczące', 'To wskaźniki liczone z historii cen. RSI mierzy tempo zmian (powyżej 70 „wykupienie", poniżej 30 „wyprzedanie" — w silnym trendzie może trwać długo). MACD porównuje dwie średnie. SMA50/200 pokazują trend średnio- i długoterminowy. Żaden wskaźnik nie przewiduje przyszłości.'],
    ['Ryzyko i wielkość pozycji', 'Najpierw ustal, ile możesz stracić, potem wielkość pozycji: ryzyko = (cena wejścia − stop) × ilość. Stop nie gwarantuje wyjścia po zadanej cenie — luki cenowe po wynikach potrafią go ominąć. Limit straty 20% to Twoja akceptacja, nie ochrona.'],
    ['Waluty i koszty', 'Inwestując w akcje w USD/JPY/EUR z kontem w PLN ponosisz ryzyko kursowe oraz koszt przewalutowania (spread). Zweryfikuj prowizje i spread u brokera — wartości w Invest Lab to ustawienia domyślne do zmiany.'],
    ['Smart Money i opóźnienia', 'Raporty 13F ujawniają pozycje instytucji z opóźnieniem do 45 dni. To historia, nie sygnał do kopiowania transakcji.'],
    ['Backtesting — pułapki', 'Wyniki historyczne zawyżają: look-ahead bias (użycie danych z przyszłości), survivorship bias (pomijanie upadłych spółek), pomijanie kosztów i poślizgu. Dobra praktyka: walk-forward i test na danych, których nie użyto do dopasowania.'],
    ['Dlaczego diversyfikacja ma granice', 'Przy 1000 PLN i 2 spółkach portfel jest silnie skoncentrowany; ryzyko jednej spółki to ryzyko całego portfela. Korelacje rosną w kryzysach.']
  ];
  R.academy = function () {
    main.textContent = '';
    main.appendChild(h('h1', { text: 'Akademia inwestora' })); main.appendChild(h('p', { class: 'lead', text: 'Krótkie lekcje edukacyjne. Quizy i ścieżki nauki: planowane.' }));
    LESSONS.forEach(function (l, i) { var d = h('details', { class: 'sec' }); if (!i) d.open = true; d.appendChild(h('summary', { text: (i + 1) + '. ' + l[0] })); d.appendChild(h('div', { class: 'body' }, h('p', { text: l[1] }))); main.appendChild(d); });
    return Promise.resolve();
  };

  // ---------- USTAWIENIA ----------
  R.settings = function () {
    return ensurePortfolio().then(function (st) {
      var hl = S.health, s = st.settings; main.textContent = '';
      main.appendChild(h('h1', { text: 'Ustawienia' }));
      var fld = function (id, label, val, type, extra) { var i = h('input', Object.assign({ id: id, type: type || 'number', value: val, step: 'any' }, extra || {})); return h('label', { for: id }, label, i); };
      var f1 = fld('s_cap', 'Kapitał początkowy (PLN)', s.startingCapitalPLN), f2 = fld('s_loss', 'Maksymalna akceptowana strata (%) — nie jest gwarancją', s.maxLossPct), f3 = fld('s_com', 'Prowizja (%) — zweryfikuj u brokera', s.commissionPct), f4 = fld('s_fx', 'Spread walutowy (%) — zweryfikuj u brokera', s.fxSpreadPct), msg = h('div', { class: 'small', role: 'status' });
      var saveBtn = h('button', { class: 'btn', text: 'Zapisz', onclick: function () { api('/portfolio/settings', { body: { state: S.pf, settings: { startingCapitalPLN: Number($('#s_cap').value), maxLossPct: Number($('#s_loss').value), commissionPct: Number($('#s_com').value), fxSpreadPct: Number($('#s_fx').value) } } }).then(function (r) { persist(r.state); msg.className = 'small chg up'; msg.textContent = 'Zapisano.'; }).catch(function (e) { msg.className = 'small err'; msg.textContent = e.message; }); } });
      main.appendChild(h('div', { class: 'card' }, h('h3', { text: 'Portfel i koszty' }), h('div', { class: 'row' }, f1, f2, f3, f4, saveBtn), msg, h('p', { class: 'small muted', text: 'Platforma: ' + s.platform + ' · rynki: ' + s.markets.join(', ') + ' · waluta rozliczeń: ' + s.baseCurrency + '. Zmiana kapitału możliwa tylko przed pierwszą transakcją.' })));
      var wl = h('input', { id: 'wl', type: 'text', value: S.watch.join(', '), style: 'width:100%' });
      main.appendChild(h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', { text: 'Lista obserwowanych' }), h('label', { for: 'wl' }, 'Symbole oddzielone przecinkami', wl), h('button', { class: 'btn ghost', style: 'margin-top:8px', text: 'Zapisz listę', onclick: function () { var ids = wl.value.split(',').map(function (x) { return x.trim(); }).filter(function (x) { return byId(x); }); if (ids.length) { S.watch = ids.slice(0, 20); store('watch', S.watch); banner('Zapisano ' + S.watch.length + ' symboli (nieznane pominięto).'); } } }), h('p', { class: 'small muted', text: 'Dostępne: ' + S.cat.instruments.map(function (i) { return i.id; }).join(', ') })));
      var ds = h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', { text: 'Status danych i integracji (klucze nigdy nie trafiają do przeglądarki)' }));
      ds.appendChild(h('table', {}, h('tbody', {}, [['Tryb danych', hl.dataMode === 'demo' ? 'DEMO (syntetyczne)' : 'dane rzeczywiste'], ['Aktywne źródła notowań', hl.liveProviders.map(function (p) { return p.label; }).join(', ') || 'brak'], ['EODHD', hl.providers.eodhd ? 'klucz ustawiony' : 'brak klucza'], ['Stooq', hl.providers.stooq ? 'klucz ustawiony' : 'brak klucza'], ['Twelve Data', hl.providers.twelvedata ? 'klucz ustawiony' : 'brak klucza'], ['Finnhub', hl.providers.finnhub ? 'klucz ustawiony' : 'brak klucza'], ['Massive (Polygon)', hl.providers.massive ? 'klucz ustawiony' : 'brak klucza'], ['FMP (fundamenty)', hl.providers.fmp ? 'klucz ustawiony (adapter: Etap 2)' : 'brak klucza'], ['FRED', hl.providers.fred ? 'klucz ustawiony' : 'brak klucza'], ['Model AI', hl.ai.configured ? hl.ai.provider + ' — skonfigurowany' : 'nieskonfigurowany (raporty regułowe działają)'], ['Wydatki AI w tym miesiącu', '$' + nf(hl.aiSpend.usd, 4)], ['Supabase', hl.supabase ? 'skonfigurowany' : 'nie — stan portfela w localStorage przeglądarki']].map(function (r) { return h('tr', {}, h('td', { text: r[0] }), h('td', { class: 'muted', text: r[1] })); }))));
      ds.appendChild(h('h3', { style: 'margin-top:14px', text: 'Darmowe klucze do notowań akcji' }));
      ds.appendChild(h('table', {}, h('tbody', {}, [
        ['FINNHUB_API_KEY', 'https://finnhub.io/register', 'finnhub.io', 'bieżące kursy akcji i ETF-ów z USA, wiadomości o spółkach'],
        ['TWELVEDATA_API_KEY', 'https://twelvedata.com/register', 'twelvedata.com', 'świece i wykresy akcji z USA, także 15 min i 1 godz.'],
        ['FRED_API_KEY', 'https://fredaccount.stlouisfed.org/apikeys', 'fred.stlouisfed.org', 'Nasdaq, Dow Jones, Nikkei 225 i ropa WTI (zamknięcia dzienne)'],
        ['EODHD_API_KEY', 'https://eodhd.com/register', 'eodhd.com', 'GPW i WIG20, a także DAX, SAP, Tencent i Samsung (raz dziennie po sesji)']
      ].map(function (k) { return h('tr', {}, h('td', {}, h('code', { text: k[0] })), h('td', {}, h('a', { href: k[1], target: '_blank', rel: 'noopener noreferrer', text: k[2] })), h('td', { class: 'muted', text: k[3] })); }))));
      ds.appendChild(h('p', { class: 'small muted', text: 'Klucze wpisz w Vercel → projekt → Settings → Environment Variables, a potem uruchom Redeploy. Nie podawaj ich w tej aplikacji ani na czacie.' }));
      main.appendChild(ds);
      main.appendChild(h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', { text: 'Dane lokalne' }), h('div', { class: 'row' }, h('button', { class: 'btn ghost', text: 'Eksportuj portfel (JSON)', onclick: function () { var a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(S.pf, null, 2)], { type: 'application/json' })), download: 'invest-lab-portfel.json' }); a.click(); } }), h('button', { class: 'btn sell', text: 'Zresetuj wirtualny portfel', onclick: function () { if (confirm('Usunąć wirtualny portfel, transakcje i dziennik z tej przeglądarki? Tej operacji nie można cofnąć.')) { S.pf = null; store('pf', null); try { localStorage.removeItem('il_pf'); } catch (e) { } route(); } } }))));
    });
  };

  // ---------- start ----------
  function tick() { $('#clock').textContent = new Date().toLocaleString('pl-PL', { dateStyle: 'medium', timeStyle: 'short' }); }
  function sessionsBar() {
    api('/sessions').then(function (r) { var b = $('#sessions'); b.textContent = ''; r.sessions.forEach(function (s) { b.appendChild(h('span', { class: 'sess ' + (s.status === 'otwarta' ? 'open' : ''), title: sessLabel(s).slice(2), text: sessLabel(s).slice(0, 2) + s.name })); }); }).catch(function () { });
  }
  function init() {
    buildNav(); tick(); setInterval(tick, 30000);
    $('#refreshBtn').addEventListener('click', function () { route(); sessionsBar(); });
    Promise.all([api('/catalog'), api('/health')]).then(function (r) {
      S.cat = r[0]; S.health = r[1]; if (!S.watch) S.watch = S.cat.watchlist.slice();
      var mb = $('#modeBadge'); mb.textContent = S.health.dataMode === 'demo' ? 'DEMO' : 'DANE RZECZYWISTE · źródła: ' + S.health.liveProviders.length; mb.className = 'badge ' + (S.health.liveProviders.length && S.health.dataMode !== 'demo' ? 'live' : 'demo');
      sessionsBar(); window.addEventListener('hashchange', route); route();
    }).catch(function (e) { main.textContent = ''; main.appendChild(errBox(e)); });
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('/sw.js').catch(function () { });
  }
  init();
})();
