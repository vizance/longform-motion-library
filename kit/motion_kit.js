/*MK-KIT-JS*/
/* v5 動畫庫：共用動作庫（motion kit）
   掛在 engine.html 既有的逐格入口 window.FX 上：engine 每一格呼叫 seek(t)，seek 先設好 data-in／data-out 元素的透明度與 transform，
   再依序呼叫 FX 裡的函式。這裡的每個動作都只由 t 決定（不用 Date、Math.random、CSS animation／transition、也不累加狀態），
   所以 seek 到同一個時間，畫面一定一樣。
   用法（寫在片段的 <script> 裡）：
     MK.scene(function (T, root) {         // T＝綁句秒數表（T.T0 片段開頭、T.T1…、T.END 片段結尾），root＝這支片段的 .mk-item
       MK.type(root.querySelector('.cmd'), T.T1 + 0.2);
       MK.count('.sum', T.T3 + 0.2, {to: 250});   // 字串＝在這支片段裡找元素
     });
   各函式的參數見 gallery/片段撰寫指南.md。 */
(function () {
  'use strict';
  if (window.MK) return;
  window.FX = window.FX || [];

  // ---------------- 基本數學 ----------------
  function C(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  var ease = {
    linear: function (x) { return C(x); },
    in2: function (x) { x = C(x); return x * x; },
    out2: function (x) { x = C(x); return 1 - (1 - x) * (1 - x); },
    inOut2: function (x) { x = C(x); return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; },
    out3: function (x) { x = C(x); return 1 - Math.pow(1 - x, 3); },
    inOut3: function (x) { x = C(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; },
    in4: function (x) { x = C(x); return x * x * x * x; },
    out4: function (x) { x = C(x); return 1 - Math.pow(1 - x, 4); },
    out5: function (x) { x = C(x); return 1 - Math.pow(1 - x, 5); },
    back: function (x) { x = C(x); var c1 = 1.7, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
    smooth: function (x) { x = C(x); return x * x * (3 - 2 * x); }
  };
  function E(o, def) { var e = o && o.ease; if (typeof e === 'function') return e; return ease[e || def] || ease[def]; }
  function prog(t, t0, d) { return d > 0 ? C((t - t0) / d) : (t >= t0 ? 1 : 0); }
  function lerp(a, b, k) { return a + (b - a) * k; }

  // ---------------- 每一格的 transform 合成 ----------------
  // engine 每一格會重設有 data-in／data-out 的元素的 transform；沒有的元素由我們自己在每一格從頭組。
  // 同一格裡同一個元素被好幾個動作改 transform 時，依呼叫順序串起來，不會互相蓋掉，也不會一格一格累加。
  var FRAME = 0;
  window.FX.push(function () { FRAME++; });
  function engineOwned(el) { return el.hasAttribute('data-in') || el.hasAttribute('data-out'); }
  function addTf(el, tf) {
    if (el.__mkF !== FRAME) { el.__mkF = FRAME; el.__mkBase = engineOwned(el) ? (el.style.transform || '') : (el.__mkRest || ''); el.__mkAcc = ''; }
    el.__mkAcc += ' ' + tf;
    el.style.transform = (el.__mkBase + el.__mkAcc).trim();
  }
  function restTf(el) { if (el.__mkRest === undefined) el.__mkRest = engineOwned(el) ? '' : (el.style.transform || ''); }

  // ---------------- 找元素 ----------------
  var CUR = null;   // 目前正在設定的片段外層（MK.scene 執行期間）
  function els(sel) {
    if (!sel) return [];
    if (typeof sel === 'string') { var r = CUR || document; return Array.prototype.slice.call(r.querySelectorAll(sel)); }
    if (sel.nodeType === 1) return [sel];
    return Array.prototype.slice.call(sel);
  }
  function each(sel, fn) { var a = els(sel); if (!a.length && typeof sel === 'string') console.warn('MK：找不到元素', sel); a.forEach(fn); return a; }
  function frame(fn) { window.FX.push(fn); }

  var MK = {};
  MK.ease = ease;
  MK.prog = prog;
  MK.lerp = lerp;
  MK.clamp = C;

  /** MK.scene(fn)：fn(T, root)。T 從外層 .mk-item 的 data-mk-t 讀（套用工具 use_item.py 寫入的實際秒數） */
  MK.scene = function (fn) {
    var s = document.currentScript, root = s && s.closest ? s.closest('.mk-item') : null;
    if (!root) { var all = document.querySelectorAll('.mk-item'); root = all[all.length - 1] || document.body; }
    var T = null;
    try { T = JSON.parse(root.getAttribute('data-mk-t') || 'null'); } catch (e) { T = null; }
    if (!T) { console.warn('MK：這支片段沒有經過套用工具（use_item.py），綁句秒數一律當 0'); T = { T0: 0, END: 0 }; }
    var prev = CUR; CUR = root;
    try { fn.call(root, T, root); } finally { CUR = prev; }
    return T;
  };

  /** MK.frame(fn)：自己寫逐格函式 fn(t)，跟 window.FX.push 一樣，只是在 MK.scene 裡寫比較整齊 */
  MK.frame = function (fn) { frame(fn); };

  /** MK.q(sel)：在目前片段裡找一個元素 */
  MK.q = function (sel) { return els(sel)[0] || null; };

  // ---------------- 文字 ----------------
  function splitChars(el, cls) {
    if (el.__mkChars) return el.__mkChars;
    var out = [];
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (c) {
        if (c.nodeType === 3) {
          var frag = document.createDocumentFragment(), txt = c.textContent, i = 0;
          var parts = txt.match(/[A-Za-z0-9.,%$+\-:]+|\s+|[\s\S]/g) || [];
          parts.forEach(function (p) {
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            var sp = document.createElement('span'); sp.className = cls; sp.textContent = p; frag.appendChild(sp); out.push(sp); i++;
          });
          node.replaceChild(frag, c);
        } else if (c.nodeType === 1 && c.tagName !== 'BR' && c.tagName !== 'svg' && c.tagName !== 'SVG') walk(c);
      });
    })(el);
    el.__mkChars = out;
    return out;
  }

  /** MK.type(el, t0, {cps=8.5, dur, caret=true})：逐字打出來。沒打到的字先佔位（版面一開始就是打完的樣子） */
  MK.type = function (sel, t0, o) {
    o = o || {};
    each(sel, function (el) {
      var ch = splitChars(el, 'mk-ch mk-tp'), n = ch.length;
      var dur = o.dur !== undefined ? o.dur : n / (o.cps || 8.5), caret = o.caret !== false;
      frame(function (t) {
        var k = t < t0 ? 0 : Math.min(n, Math.floor(n * prog(t, t0, dur) + 1e-6) + (t >= t0 ? 1 : 0));
        if (t >= t0 + dur) k = n;
        for (var i = 0; i < n; i++) { ch[i].style.visibility = i < k ? 'visible' : 'hidden'; ch[i].classList.toggle('mk-cur', caret && i === k - 1 && k < n); }
      });
    });
  };

  /** MK.chars(el, t0, {mode='rise'|'drop'|'pop', stagger=0.04, dur=0.45})：逐字錯開進場 */
  MK.chars = function (sel, t0, o) {
    o = o || {}; var mode = o.mode || 'rise', st = o.stagger !== undefined ? o.stagger : 0.04, d = o.dur || 0.45;
    each(sel, function (el) {
      var ch = splitChars(el, 'mk-ch');
      frame(function (t) {
        for (var i = 0; i < ch.length; i++) {
          var p = prog(t, t0 + i * st, d), q;
          if (mode === 'drop') { q = ease.back(p); ch[i].style.transform = 'translateY(' + ((1 - q) * -0.6).toFixed(4) + 'em)'; }
          else if (mode === 'pop') { q = ease.back(p); ch[i].style.transform = 'scale(' + (0.4 + 0.6 * q).toFixed(4) + ')'; }
          else { q = ease.out3(p); ch[i].style.transform = 'translateY(' + ((1 - q) * 0.5).toFixed(4) + 'em)'; }
          ch[i].style.opacity = C(p * 2.2).toFixed(4);
        }
      });
    });
  };

  function fmtNum(v, o) {
    var dec = o.decimals || 0, s = Math.abs(v).toFixed(dec);
    if (o.comma) { var p = s.split('.'); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); s = p.join('.'); }
    return (v < 0 ? '-' : '') + (o.prefix || '') + s + (o.suffix || '');
  }
  /** MK.count(el, t0, {from=0, to, dur=1.0, decimals=0, comma=false, prefix, suffix, ease='out3'})：數字從 from 數到 to。
      沒給 to 時，用元素原本寫的數字（示範文字或套用時換上的文字）。 */
  MK.count = function (sel, t0, o) {
    o = o || {};
    each(sel, function (el) {
      var to = o.to !== undefined ? o.to : parseFloat((el.textContent || '0').replace(/[^0-9.\-]/g, '')) || 0;
      var from = o.from || 0, d = o.dur !== undefined ? o.dur : 1.0, fe = E(o, 'out3');
      var dec = o.decimals !== undefined ? o.decimals : ((String(to).split('.')[1] || '').length);
      var oo = { decimals: dec, comma: o.comma, prefix: o.prefix, suffix: o.suffix };
      el.classList.add('mk-num');
      frame(function (t) {
        var p = prog(t, t0, d), v = lerp(from, to, fe(p));
        if (p >= 1) v = to;
        var f = Math.pow(10, dec); v = Math.round(v * f) / f;
        el.textContent = fmtNum(v, oo);
      });
    });
  };

  // ---------------- 線條 ----------------
  var SHAPES = 'path,line,polyline,polygon,circle,rect,ellipse';
  /** MK.draw(el, t0, {dur=0.7, stagger=0, from=0, to=1, ease='inOut2', out, outDur=0.3})：描線。
      el＝<svg>、<g> 或單一形狀；裡面每一條線依序描出來（stagger 秒錯開）。to＜1 可以只描到一部分（圓環百分比）。
      out＝那一秒開始反向擦掉。只對直接寫在頁面上的形狀有效，<use> 引用的圖示描不了。 */
  MK.draw = function (sel, t0, o) {
    o = o || {}; var d = o.dur !== undefined ? o.dur : 0.7, st = o.stagger || 0, fe = E(o, 'inOut2');
    var from = o.from || 0, to = o.to !== undefined ? o.to : 1;
    each(sel, function (root) {
      var list = root.matches && root.matches(SHAPES) ? [root] : Array.prototype.slice.call(root.querySelectorAll(SHAPES));
      list.forEach(function (sh, i) {
        sh.setAttribute('pathLength', '1');
        var a = t0 + i * st;
        frame(function (t) {
          var k = lerp(from, to, fe(prog(t, a, d)));
          if (o.out !== undefined) k *= 1 - ease.in2(prog(t, o.out, o.outDur || 0.3));
          if (k <= 0.0005) { sh.style.visibility = 'hidden'; return; }
          sh.style.visibility = 'visible';
          if (k >= 0.9995) { sh.style.strokeDasharray = 'none'; sh.style.strokeDashoffset = '0'; return; }
          sh.style.strokeDasharray = k.toFixed(5) + ' 2';
          sh.style.strokeDashoffset = '0';
        });
      });
    });
  };

  /** MK.along(el, path, t0, {dur=1.0, from=0, to=1, ease='inOut3', rotate=false})：元素中心沿著 SVG 線移動。
      el 跟 path 的 <svg> 都要已經排版好（不能 display:none）；位置在片段載入時量一次，之後只用 t 算。
      要走下一段就再呼叫一次（可以換一條路徑、換緩動），from 寫上一段的 to。
      同一個元素只掛一個逐格函式：每一格挑「已經開始的最後一段」，還沒開始前停在第一段的起點。 */
  MK.along = function (sel, path, t0, o) {
    o = o || {};
    var p = els(path)[0]; if (!p) { console.warn('MK.along：找不到路徑', path); return; }
    var svg = p.ownerSVGElement, sr = svg.getBoundingClientRect();
    var vb = svg.viewBox && svg.viewBox.baseVal && svg.viewBox.baseVal.width ? svg.viewBox.baseVal : { x: 0, y: 0, width: sr.width, height: sr.height };
    var seg = { a: t0, d: o.dur !== undefined ? o.dur : 1.0, from: o.from || 0, to: o.to !== undefined ? o.to : 1, fe: E(o, 'inOut3'), rotate: !!o.rotate,
      p: p, len: p.getTotalLength(), sr: sr, vb: vb, sx: sr.width / vb.width, sy: sr.height / vb.height };
    each(sel, function (el) {
      restTf(el);
      if (!el.__mkAlong) {
        var er = el.getBoundingClientRect();
        el.__mkAlong = { cx: er.left + er.width / 2, cy: er.top + er.height / 2, segs: [] };
        var st = el.__mkAlong;
        frame(function (t) {
          var cur = null;
          for (var i = 0; i < st.segs.length; i++) { var s = st.segs[i]; if (t >= s.a && (!cur || s.a >= cur.a)) cur = s; }
          if (!cur) { cur = st.segs[0]; for (var j = 1; j < st.segs.length; j++) if (st.segs[j].a < cur.a) cur = st.segs[j]; }
          var u = C(lerp(cur.from, cur.to, cur.fe(prog(t, cur.a, cur.d)))), L = cur.len;
          var pt = cur.p.getPointAtLength(L * u);
          var x = cur.sr.left + (pt.x - cur.vb.x) * cur.sx - st.cx, y = cur.sr.top + (pt.y - cur.vb.y) * cur.sy - st.cy;
          var tf = 'translate(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px)';
          if (cur.rotate) { var p2 = cur.p.getPointAtLength(Math.min(L, L * u + 1)), p1 = cur.p.getPointAtLength(Math.max(0, L * u - 1)); tf += ' rotate(' + (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180 / Math.PI).toFixed(2) + 'deg)'; }
          addTf(el, tf);
        });
      }
      el.__mkAlong.segs.push(seg);
    });
  };

  // ---------------- 形狀與強調 ----------------
  /** MK.flip(el, t0, {dur=0.6, axis='y', from=0, to=180, persp=1400})：翻面。
      el 用 .mk-flip 結構（裡面 .mk-face 正面＋.mk-face.mk-back 背面），呼叫時傳 .mk-flip-in 那一層。 */
  MK.flip = function (sel, t0, o) {
    o = o || {}; var d = o.dur !== undefined ? o.dur : 0.6, fe = E(o, 'inOut3'), ax = (o.axis || 'y').toUpperCase();
    var a0 = o.from || 0, a1 = o.to !== undefined ? o.to : 180, ps = o.persp || 1400;
    each(sel, function (el) {
      restTf(el);
      frame(function (t) { addTf(el, 'perspective(' + ps + 'px) rotate' + ax + '(' + lerp(a0, a1, fe(prog(t, t0, d))).toFixed(3) + 'deg)'); });
    });
  };

  /** MK.grow(el, t0, {dur=0.8, from=0, to=1, axis='x', ease='out3'})：長條伸長（x 從左邊長、y 從下面長）。to 可以大於 1（撐破） */
  MK.grow = function (sel, t0, o) {
    o = o || {}; var d = o.dur !== undefined ? o.dur : 0.8, fe = E(o, 'out3'), ax = o.axis || 'x';
    var a = o.from || 0, b = o.to !== undefined ? o.to : 1;
    each(sel, function (el) {
      restTf(el);
      el.style.transformOrigin = ax === 'x' ? 'left center' : 'center bottom';
      frame(function (t) { var k = lerp(a, b, fe(prog(t, t0, d))); addTf(el, (ax === 'x' ? 'scaleX(' : 'scaleY(') + k.toFixed(5) + ')'); });
    });
  };

  /** MK.mark(el, t0, {dur=0.45, tone='blue'|'paper'|'pink'})：螢光筆從左掃過字的下半部。
      tone：深色底用 blue（預設），白紙上用 paper（淺藍），被否定、有問題的才用 pink */
  MK.mark = function (sel, t0, o) {
    o = o || {}; var d = o.dur !== undefined ? o.dur : 0.45;
    each(sel, function (el) {
      var b = el.querySelector(':scope > .mk-hl');
      if (!b) { b = document.createElement('span'); b.className = 'mk-hl' + (o.tone && o.tone !== 'blue' ? ' mk-hl-' + o.tone : ''); el.insertBefore(b, el.firstChild); }
      el.classList.add('mk-hl-host');
      frame(function (t) { b.style.transform = 'scaleX(' + ease.out3(prog(t, t0, d)).toFixed(5) + ')'; });
    });
  };

  /** MK.beat(el, t0, {scale=1.08, up=0.12, dur=0.45})：重拍。瞬間放大到 scale，再回彈到原大小 */
  MK.beat = function (sel, t0, o) {
    if (typeof sel === 'number') { o = { dur: t0 }; t0 = sel; sel = CUR; }   // MK.beat(秒, 回彈秒數)＝整支片段一起重拍
    o = o || {}; var k = o.scale || 1.08, up = o.up || 0.12, d = o.dur || 0.45;
    each(sel, function (el) {
      restTf(el);
      frame(function (t) {
        if (t < t0 || t > t0 + up + d) { addTf(el, ''); return; }
        var s = t < t0 + up ? lerp(1, k, ease.out2(prog(t, t0, up))) : lerp(k, 1, ease.out3(prog(t, t0 + up, d)));
        addTf(el, 'scale(' + s.toFixed(5) + ')');
      });
    });
  };

  /** MK.wipe(el, t0, {dir='down', dur=0.4, out, outDur=0.3})：從一側擦開（clip-path），出單、印出、揭開用 */
  MK.wipe = function (sel, t0, o) {
    o = o || {}; var d = o.dur !== undefined ? o.dur : 0.4, dir = o.dir || 'down', fe = E(o, 'out3');
    each(sel, function (el) {
      frame(function (t) {
        var k = fe(prog(t, t0, d));
        if (o.out !== undefined) k *= 1 - ease.in2(prog(t, o.out, o.outDur || 0.3));
        var h = ((1 - k) * 100).toFixed(3) + '%', m = '-20%';
        // inset 順序：上 右 下 左。down＝由上往下印出（藏住下面），up＝由下往上，right＝由左往右，left＝由右往左
        var ins = dir === 'down' ? [m, m, h, m] : dir === 'up' ? [h, m, m, m] : dir === 'right' ? [m, h, m, m] : [m, m, m, h];
        el.style.clipPath = k >= 0.9999 ? 'none' : 'inset(' + ins.join(' ') + ')';
        el.style.visibility = k <= 0.0001 ? 'hidden' : 'visible';
      });
    });
  };

  /** MK.press(el, t0, {from=2.2, dur=0.22, rot=-6})：蓋章。從放大砸下來，落地壓扁一下再回正（印章、貼紙用） */
  MK.press = function (sel, t0, o) {
    o = o || {}; var k0 = o.from || 2.2, d = o.dur || 0.22, r = o.rot !== undefined ? o.rot : -6;
    each(sel, function (el) {
      restTf(el);
      frame(function (t) {
        var s, op;
        if (t < t0) { s = k0; op = 0; }
        else if (t < t0 + d) { var p = ease.in4(prog(t, t0, d)); s = lerp(k0, 1, p); op = C((t - t0) / 0.08); }
        else { var q = t - t0 - d; s = q < 0.06 ? lerp(1, 0.94, q / 0.06) : lerp(0.94, 1, ease.out2(prog(q, 0.06, 0.12))); op = 1; }
        el.style.opacity = op.toFixed(4);
        addTf(el, 'rotate(' + r + 'deg) scale(' + s.toFixed(5) + ')');
      });
    });
  };

  /** MK.dim(el, t0, {to=0.45, dur=0.35, back})：退焦（變淡），back＝那一秒再亮回來 */
  MK.dim = function (sel, t0, o) {
    o = o || {}; var lo = o.to !== undefined ? o.to : 0.45, d = o.dur || 0.35;
    each(sel, function (el) {
      frame(function (t) {
        var k = lerp(1, lo, ease.inOut2(prog(t, t0, d)));
        if (o.back !== undefined) k = lerp(k, 1, ease.inOut2(prog(t, o.back, d)));
        el.style.filter = k >= 0.999 ? '' : 'opacity(' + k.toFixed(4) + ')';
      });
    });
  };

  /** MK.burst(el, t0, {n=14, rx=90, ry=rx, spread=24, size=10, dur=0.3, fade=0.6, seed=1, tone})：在元素中心周圍一圈（橢圓 rx×ry）迸出小點，
      再往外飄 spread px、淡掉（蓋章、落定時的墨點）。點的位置用固定種子算，每次都一樣；el 通常是 .mk-anchor（0×0 的定位點） */
  MK.burst = function (sel, t0, o) {
    o = o || {}; var n = o.n || 14, rx = o.rx || o.r || 90, ry = o.ry || rx, sp = o.spread !== undefined ? o.spread : 24;
    var sz = o.size || 10, d = o.dur || 0.3, fd = o.fade || 0.6, seed = o.seed || 1;
    function rnd(i) { var x = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453; return x - Math.floor(x); }
    each(sel, function (el) {
      var dots = [];
      for (var i = 0; i < n; i++) {
        var a = (i + 0.6 * rnd(i)) / n * Math.PI * 2, k = 1 + 0.15 * rnd(i + 50), s = sz * (0.6 + 0.8 * rnd(i + 99)), dd = sp * (0.6 + 0.8 * rnd(i + 7));
        var dt = document.createElement('i'); dt.className = 'mk-dot' + (o.tone === 'pink' ? ' mk-dot-r' : '');
        dt.style.width = dt.style.height = s.toFixed(1) + 'px'; dt.style.marginLeft = dt.style.marginTop = (-s / 2).toFixed(1) + 'px';
        el.appendChild(dt); dots.push({ e: dt, x: Math.cos(a) * rx * k, y: Math.sin(a) * ry * k, dx: Math.cos(a) * dd, dy: Math.sin(a) * dd });
      }
      frame(function (t) {
        var p = prog(t, t0, d), q = ease.out3(p), f = 1 - C((t - t0 - d) / fd);
        dots.forEach(function (o2) {
          o2.e.style.transform = 'translate(' + (o2.x + o2.dx * q).toFixed(2) + 'px,' + (o2.y + o2.dy * q).toFixed(2) + 'px) scale(' + (0.3 + 0.7 * q).toFixed(3) + ')';
          o2.e.style.opacity = t < t0 ? '0' : (0.9 * Math.min(C(p * 3), f)).toFixed(4);
        });
      });
    });
  };

  /** MK.ripple(el, t0, {dur=0.7, scale=0.35, op=0.9})：漣漪。el 往外擴散 scale 倍並淡掉；開始前與結束後都看不見。
      el 通常是疊在按鈕、圖示、節點上的一個外框（自己寫好位置與框線） */
  MK.ripple = function (sel, t0, o) {
    o = o || {}; var d = o.dur !== undefined ? o.dur : 0.7, k = o.scale !== undefined ? o.scale : 0.35, op = o.op !== undefined ? o.op : 0.9;
    each(sel, function (el) {
      restTf(el);
      frame(function (t) {
        var p = prog(t, t0, d);
        el.style.opacity = (t < t0 || p >= 1) ? '0' : (op * (1 - p)).toFixed(3);
        addTf(el, 'scale(' + (1 + k * ease.out3(p)).toFixed(4) + ')');
      });
    });
  };

  /** MK.rng(seed)：固定種子的亂數產生器，回傳一個函式，每呼叫一次給下一個 0–1 的數。同一個 seed 每次結果都一樣。
      只在 MK.scene 裡（排版、建元素時）呼叫，不要在逐格函式裡呼叫（那樣每一格會拿到不同的數） */
  MK.rng = function (seed) {
    var s = (seed === undefined ? 1 : seed) >>> 0;
    return function () { s = (s + 0x6D2B79F5) >>> 0; var x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  };

  /** MK.level(t, 時間表, {dur=0.35, ease='inOut2'})：分段數值。時間表＝[[秒, 值], …]（秒要遞增，第一筆是起始值），
      每到下一個秒數就花 dur 秒平滑變到新的值。常用在亮度、透明度：MK.level(t, [[0, 1], [T.T2, 0.45], [T.ALL, 1]]) */
  MK.level = function (t, st, o) {
    o = o || {}; var d = o.dur !== undefined ? o.dur : 0.35, fe = E(o, 'inOut2');
    var v = st[0][1];
    for (var i = 1; i < st.length; i++) v += (st[i][1] - v) * fe(prog(t, st[i][0], d));
    return v;
  };

  // ---------------- 圖示（線條 SVG symbol，風格跟 engine 既有圖示一致：24×24、方頭線、1.75 線寬） ----------------
  var DEFS = '<svg class="mk-defs" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
    '<symbol id="mk-person" viewBox="0 0 24 24"><circle cx="12" cy="5.5" r="3.5" fill="currentColor" stroke="none"/><path d="M5.5 22v-6.5A4.5 4.5 0 0 1 10 11h4a4.5 4.5 0 0 1 4.5 4.5V22z" fill="currentColor" stroke="none"/></symbol>' +
    '<symbol id="mk-pin" viewBox="0 0 24 24"><path d="M12 22s7-7.2 7-12.5a7 7 0 0 0-14 0C5 14.8 12 22 12 22z"/><circle cx="12" cy="9.5" r="2.5"/></symbol>' +
    '<symbol id="mk-printer" viewBox="0 0 24 24"><path d="M6 9V2.5h12V9M6 18H3.5V10.5A1.5 1.5 0 0 1 5 9h14a1.5 1.5 0 0 1 1.5 1.5V18H18"/><path d="M6 14h12v7.5H6z"/></symbol>' +
    '<symbol id="mk-receipt" viewBox="0 0 24 24"><path d="M5 2.5h14v19l-2.3-1.6-2.4 1.6-2.3-1.6-2.3 1.6-2.4-1.6L5 21.5z"/><path d="M8.5 7.5h7M8.5 11.5h7M8.5 15.5h4"/></symbol>' +
    '<symbol id="mk-chart" viewBox="0 0 24 24"><path d="M3 3v18h18"/><path d="M7.5 16v-4M12 16V8M16.5 16v-6"/></symbol>' +
    '<symbol id="mk-trend" viewBox="0 0 24 24"><path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/></symbol>' +
    '<symbol id="mk-gear" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></symbol>' +
    '<symbol id="mk-cloud" viewBox="0 0 24 24"><path d="M7 19h10.5a4.5 4.5 0 0 0 .6-8.96A6.5 6.5 0 0 0 5.6 11.2 4 4 0 0 0 7 19z"/></symbol>' +
    '<symbol id="mk-db" viewBox="0 0 24 24"><ellipse cx="12" cy="5" rx="8" ry="2.8"/><path d="M4 5v14c0 1.5 3.6 2.8 8 2.8s8-1.3 8-2.8V5M4 12c0 1.5 3.6 2.8 8 2.8s8-1.3 8-2.8"/></symbol>' +
    '<symbol id="mk-code" viewBox="0 0 24 24"><path d="M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15"/></symbol>' +
    '<symbol id="mk-term" viewBox="0 0 24 24"><rect x="2.5" y="4" width="19" height="16" rx="1.5"/><path d="m6.5 9.5 3 2.5-3 2.5M12 15h5"/></symbol>' +
    '<symbol id="mk-link" viewBox="0 0 24 24"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L11.8 5.8"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.4-1.4"/></symbol>' +
    '<symbol id="mk-star" viewBox="0 0 24 24"><path d="m12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z"/></symbol>' +
    '<symbol id="mk-target" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.5"/></symbol>' +
    '<symbol id="mk-folder" viewBox="0 0 24 24"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.2l2 2.5h8.8A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/></symbol>' +
    '<symbol id="mk-image" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="1.5"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="m21 16-5-5-9 9"/></symbol>' +
    '<symbol id="mk-heart" viewBox="0 0 24 24"><path d="M12 20.5s-8.5-5-8.5-11A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 8.5 2.9c0 6-8.5 11-8.5 11z"/></symbol>' +
    '<symbol id="mk-coin" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M15 8.8c-.6-1-1.7-1.5-3-1.5-1.7 0-3 .9-3 2.3 0 3 6 1.6 6 4.6 0 1.4-1.3 2.4-3 2.4-1.4 0-2.6-.6-3.1-1.6M12 5.5v1.8M12 16.7v1.8"/></symbol>' +
    '<symbol id="mk-cursor" viewBox="0 0 24 24"><path d="M5 3l14 8-6.2 1.8L10 19z" fill="currentColor" stroke="none"/></symbol>' +
    '<symbol id="mk-send" viewBox="0 0 24 24"><path d="M21.5 2.5 10.5 13.5M21.5 2.5 14.5 21.5l-4-8-8-4z"/></symbol>' +
    '<symbol id="mk-layers" viewBox="0 0 24 24"><path d="m12 2.5 9.5 5-9.5 5-9.5-5z"/><path d="m2.5 12 9.5 5 9.5-5M2.5 16.5l9.5 5 9.5-5"/></symbol>' +
    '<symbol id="mk-scissors" viewBox="0 0 24 24"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/></symbol>' +
    '</defs></svg>';
  function addDefs() {
    if (document.querySelector('svg.mk-defs')) return;
    (document.body || document.documentElement).insertAdjacentHTML('beforeend', DEFS);
  }
  addDefs();
  MK.icon = function (id, size) { return '<svg class="i"' + (size ? ' style="font-size:' + size + 'px"' : '') + '><use href="#' + id + '"/></svg>'; };

  window.MK = MK;
})();
