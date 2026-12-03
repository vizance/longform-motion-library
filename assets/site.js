/* 朱騏的長片動畫庫：首頁（分類、搜尋、複製、進到畫面才播放）與播放頁（暫停、拖時間） */
(function () {
  'use strict';
  var DATA = window.MK_DATA || { items: [], bodies: {} };
  var BY = {}; DATA.items.forEach(function (e) { BY[e.id] = e; });
  var MAX_PLAY = 12;

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function send(frame, msg) { try { if (frame && frame.contentWindow) frame.contentWindow.postMessage(msg, '*'); } catch (e) { } }

  // 1920×1080 的舞台等比縮小塞進框裡
  function fit(box) { var f = box.querySelector('iframe'); if (f) box.style.setProperty('--s', (box.clientWidth / 1920).toFixed(5)); }
  var ro = window.ResizeObserver ? new ResizeObserver(function (es) { es.forEach(function (e) { fit(e.target); }); }) : null;
  function watchFit(box) { fit(box); if (ro) ro.observe(box); else window.addEventListener('resize', function () { fit(box); }); }

  // 複製
  function copyText(txt, btn) {
    function done() {
      var old = btn.dataset.label || btn.textContent; btn.dataset.label = old;
      btn.textContent = '已複製'; btn.classList.add('done');
      clearTimeout(btn.__t); btn.__t = setTimeout(function () { btn.textContent = old; btn.classList.remove('done'); }, 2000);
    }
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { }
      document.body.removeChild(ta);
      if (ok) done(); else alert('這個瀏覽器不讓網頁直接複製，請改用播放頁下方的文字自己選取複製。');
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(done, fallback);
    else fallback();
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-copy]');
    if (!b) return;
    var body = DATA.bodies[b.getAttribute('data-copy')];
    if (body) copyText(body, b);
  });

  // ---------------- 首頁 ----------------
  var grid = $('#grid');
  if (grid) {
    var cards = $$('.card', grid), state = { g: '', f: '', q: '' };
    var famBox = $('#fams'), cnt = $('#cnt'), empty = $('#empty');
    function renderFams() {
      var list = (window.MK_FAMS || {})[state.g] || [];
      if (!state.g || !list.length) { famBox.hidden = true; famBox.innerHTML = ''; return; }
      famBox.hidden = false;
      famBox.innerHTML = ['<button type="button" class="chip" data-fam="" aria-pressed="' + (state.f ? 'false' : 'true') + '">全部</button>']
        .concat(list.map(function (f) { return '<button type="button" class="chip" data-fam="' + f + '" aria-pressed="' + (state.f === f) + '">' + f + '</button>'; })).join('');
    }
    function apply() {
      var words = state.q.toLowerCase().split(/\s+/).filter(Boolean), n = 0;
      cards.forEach(function (c) {
        var ok = (!state.g || c.dataset.group === state.g) && (!state.f || c.dataset.family === state.f) &&
          words.every(function (w) { return c.dataset.search.indexOf(w) >= 0; });
        c.hidden = !ok; if (ok) n++;
      });
      cnt.textContent = n; empty.hidden = n > 0;
      schedule();
    }
    $$('.tab').forEach(function (t) {
      t.addEventListener('click', function () {
        $$('.tab').forEach(function (x) { x.setAttribute('aria-selected', x === t ? 'true' : 'false'); });
        state.g = t.dataset.group; state.f = ''; renderFams(); apply();
      });
      t.addEventListener('keydown', function (e) {   // 左右鍵切分頁
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var ts = $$('.tab'), i = ts.indexOf(t) + (e.key === 'ArrowRight' ? 1 : -1);
        var nx = ts[(i + ts.length) % ts.length]; nx.focus(); nx.click();
      });
    });
    famBox.addEventListener('click', function (e) {
      var b = e.target.closest('[data-fam]'); if (!b) return;
      state.f = b.dataset.fam; renderFams(); apply();
    });
    var qi = $('#q');
    qi.addEventListener('input', function () { state.q = qi.value.trim(); apply(); });

    // 預覽：靠近畫面才載入、離很遠就卸下；看得到的依順序最多同時播 12 支，其餘暫停
    var visible = new Set();
    function frameOf(c) { return c.querySelector('iframe'); }
    function schedule() {
      var vis = cards.filter(function (c) { return visible.has(c) && !c.hidden; });
      cards.forEach(function (c) {
        var f = frameOf(c), want = vis.indexOf(c) > -1 && vis.indexOf(c) < MAX_PLAY;
        c.__want = want;
        if (f.__ready) send(f, { mk: want ? 'play' : 'pause' });
      });
      window.MK_PLAYING = vis.slice(0, MAX_PLAY).length;
    }
    cards.forEach(function (c) {
      var f = frameOf(c); watchFit(c.querySelector('.pvbox'));
      f.addEventListener('load', function () { if (f.getAttribute('src') && f.getAttribute('src') !== 'about:blank') { f.__ready = true; send(f, { mk: c.__want ? 'play' : 'pause' }); } });
    });
    if ('IntersectionObserver' in window) {
      var near = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          var f = frameOf(e.target);
          if (e.isIntersecting) { if (!f.getAttribute('src') || f.getAttribute('src') === 'about:blank') { f.__ready = false; f.src = f.dataset.src; } }
          else if (f.getAttribute('src') && f.getAttribute('src') !== 'about:blank') { f.__ready = false; f.src = 'about:blank'; }
        });
      }, { rootMargin: '1200px 0px' });
      var see = new IntersectionObserver(function (es) {
        es.forEach(function (e) { var c = e.target.closest('.card'); if (e.isIntersecting) visible.add(c); else visible.delete(c); });
        schedule();
      }, { threshold: 0.2 });
      cards.forEach(function (c) { near.observe(c); see.observe(c.querySelector('.pv')); });
    } else {
      cards.slice(0, MAX_PLAY).forEach(function (c) { var f = frameOf(c); f.src = f.dataset.src; visible.add(c); });
    }
    document.addEventListener('visibilitychange', function () { if (document.hidden) cards.forEach(function (c) { send(frameOf(c), { mk: 'pause' }); }); else schedule(); });
    renderFams(); apply();
  }

  // ---------------- 播放頁 ----------------
  var pf = $('#pframe');
  if (pf) {
    var id = new URLSearchParams(location.search).get('id') || '', e = BY[id];
    if (!e) { $('#pname').textContent = '找不到這支動畫'; $('.stage').hidden = true; $('.ctrl').hidden = true; $('.pinfo').hidden = true; return; }
    document.title = e.name + '｜朱騏的長片動畫庫';
    $('#pno').textContent = e.id; $('#pname').textContent = e.name;
    $('#ptag').textContent = (DATA.groups[e.group] || '') + ' · ' + e.family + ' · ' + (DATA.layouts[e.layout] || '');
    var D = +e.duration, rng = $('#pr'), btn = $('#pbtn'), tm = $('#ptime'), playing = true, drag = false;
    rng.max = D;
    watchFit($('#pbox'));
    pf.src = 'stage/' + encodeURIComponent(e.id) + '.html?autoplay=1';
    var marks = $('#pmarks');
    (e.binds || []).forEach(function (b) {
      var m = document.createElement('span'); m.className = 'mark'; m.textContent = b.key; m.title = '「' + b.say + '」' + b.t + ' 秒';
      m.style.left = (b.t / D * 100) + '%';
      m.addEventListener('click', function () { seek(b.t); });
      marks.appendChild(m);
    });
    function setBtn() { btn.textContent = playing ? '暫停' : '播放'; btn.setAttribute('aria-label', playing ? '暫停' : '播放'); }
    function show(t) { tm.textContent = t.toFixed(1) + ' / ' + D.toFixed(1) + ' 秒'; }
    function seek(t) { playing = false; setBtn(); send(pf, { mk: 'seek', t: t }); rng.value = t; show(t); }
    btn.addEventListener('click', function () { playing = !playing; setBtn(); send(pf, { mk: playing ? 'play' : 'pause' }); });
    rng.addEventListener('input', function () { drag = true; seek(+rng.value); });
    rng.addEventListener('change', function () { drag = false; });
    document.addEventListener('keydown', function (ev) { if (ev.key === ' ' && ev.target === document.body) { ev.preventDefault(); btn.click(); } });
    window.addEventListener('message', function (ev) {
      var m = ev.data || {}; if (m.mk !== 'time' || m.id !== e.id) return;
      if (!drag) { rng.value = Math.min(D, m.t); show(Math.min(D, m.t)); }
    });
    var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var lim = e.slot_limits || {};
    var slots = Object.keys(e.slots || {}).map(function (k) { return '<li><b>' + esc(k) + '</b>：' + esc(e.slots[k]) + (lim[k] ? '<span class="ts">（最多 ' + lim[k] + ' 字）</span>' : '') + '</li>'; }).join('');
    var rows = [
      ['什麼時候用', esc(e.when)], ['不要用在', esc(e.avoid)],
      ['字數上限', '<ul class="lim">' + (e.limits || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'],
      ['對到哪句話', '<ul class="binds">' + (e.binds || []).map(function (b) { return '<li><span class="k">' + esc(b.key) + '</span><span class="say">「' + esc(b.say) + '」</span><span class="ts">' + b.t + ' 秒</span></li>'; }).join('') + '</ul>'],
      ['可以換的文字', '<ul class="binds">' + slots + '</ul>']
    ];
    if (e.needs) rows.push(['另外要準備', esc(e.needs)]);
    if (e.sfx) rows.push(['建議音效', esc(e.sfx)]);
    $('#pdl').innerHTML = rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('');
    $('#pcopy').setAttribute('data-copy', e.id);
    setBtn(); show(0);
  }
})();
