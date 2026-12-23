(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var app = $('#app'), S = { geo: { eg: true, sym: '' }, user: null, token: localStorage.getItem('token'), cfg: { zones: [], wallet: {}, instapay: {} }, products: [], colors: [], cart: {}, cat: '', colorF: null, A: { tab: 'home', f: {}, rep: { by: 'product' }, aq: '' }, edit: null, pc: {}, qr: '', my: [] };
  try { S.cart = JSON.parse(localStorage.getItem('cart') || '{}'); S.my = JSON.parse(sessionStorage.getItem('myorders') || '[]'); } catch (e) {}
  // لا تبقى بيانات عميل ولا قائمة طلبات على الجهاز: الطلبات لهذه الجلسة فقط، والبيانات المحفوظة سابقاً تُمحى
  try { localStorage.removeItem('cust'); localStorage.removeItem('myorders'); } catch (e) {}
  var ST = { new: 'جديد', processing: 'قيد التجهيز', shipped: 'تم الشحن', delivered: 'تم التسليم', cancelled: 'ملغي' };
  var PS = { pending: 'غير مدفوع', review: 'بانتظار المراجعة', paid: 'مدفوع' };
  var PM = { cod: 'عند الاستلام', wallet: 'فودافون كاش', instapay: 'إنستا باي' };
  var SPECS = [['spec_weight', 'الوزن'], ['spec_count', 'عدد البكر / القطع'], ['spec_length', 'الطول'], ['spec_material', 'الخامة'], ['spec_size', 'المقاس / الإبر المناسبة'], ['spec_usage', 'الاستخدام']];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function egp(c) { var v = c / 100; var en = document.documentElement.lang === 'en'; return (v % 1 ? v.toFixed(2) : v).toLocaleString(en ? 'en-US' : 'ar-EG') + (en ? ' EGP' : ' ج.م'); }
  // Outside Egypt the store shows one price: the retail price, converted on the server to the visitor's currency.
  function abroad() { return !S.geo.eg; }
  // Arabic counts: 1 has its own word, 3-10 take the plural, 11+ the singular.
  function nOf(n, one, few, many) { return n === 1 ? one : (n >= 3 && n <= 10 ? n + ' ' + few : n + ' ' + many); }
  // The one converted retail price a visitor outside Egypt sees. null when the exchange rate is missing,
  // so callers fall back to the Egyptian retail price instead of printing 0 or NaN.
  function abroadPrice(p) {
    if (!p) return null;
    if (p.p_retail_local != null && p.p_retail_local !== '') return { sym: p.sym || '', n: Number(p.p_retail_local) };
    return null;
  }
  function foreignTotal() {
    var t = 0, ok = true;
    groups().forEach(function (g) { var ap = abroadPrice(g.p); if (ap) t += ap.n * g.q; else ok = false; });
    return ok ? t : null;
  }
  function locNum(v) { v = Math.round((v || 0) * 100) / 100; return v.toLocaleString('en-US'); }
  function fxp(p) { var ap = abroadPrice(p); return ap ? esc(ap.sym) + locNum(ap.n) : egp(p && (p.p_retail != null ? p.p_retail : p.p_retail_egp)); }
  function localSub(gs) { var t = 0; gs.forEach(function (g) { t += (g.p.p_retail_local || 0) * g.q; }); return t; }
  function waWholesale() { return ''; }
  function toast(t) { var e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { e.hidden = true; }, 2400); }
  function api(path, opt) {
    opt = opt || {}; var h = { 'Content-Type': 'application/json' }; if (S.token) h.Authorization = 'Bearer ' + S.token;
    return fetch('/api' + path, { method: opt.method || 'GET', headers: h, body: opt.body ? JSON.stringify(opt.body) : undefined }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (r.status === 401 && S.token) logout(true);
        if (!r.ok) throw new Error(d.error || 'حدث خطأ'); return d; });
    });
  }
  function download(path, name) {
    fetch('/api' + path, { headers: { Authorization: 'Bearer ' + S.token } }).then(function (r) { if (!r.ok) throw new Error('تعذر التنزيل'); return r.blob(); }).then(function (b) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000); }).catch(function (x) { toast(x.message); });
  }
  function qs(o) { return Object.keys(o).filter(function (k) { return o[k]; }).map(function (k) { return k + '=' + encodeURIComponent(o[k]); }).join('&'); }
  function prod(id) { return S.products.filter(function (p) { return p.id === Number(id); })[0]; }
  function wall() {
    var cs = S.colors.filter(function (c) { return c.t; }), out = [], step = Math.max(1, Math.floor(cs.length / 15));
    for (var i = 0; i < cs.length && out.length < 15; i += step) out.push(cs[i]);
    return out.length ? '<div class="wall" aria-hidden="true">' + out.map(function (c) { return '<i' + (c.t ? ' data-lbg="' + esc(c.t) + '"' : '') + ' style="' + esc('background:' + c.hex + ';background-size:cover;background-position:center') + '"></i>'; }).join('') + '</div>' : '';
  }
  function dn(n) { return String(n || '').replace(/كروشية/g, 'كروشيه'); }
  function cntAr(n) { return Number(n || 0).toLocaleString('ar-EG'); }
  function cl(c) { return c ? (c.name ? c.code + ' - ' + c.name : c.code) : ''; }
  function cbg(c) { return c ? 'background:' + c.hex + (c.t ? ' url(' + c.t + ') center/cover' : '') : ''; }
  function avail(p) { return p.color_ids.filter(function (id) { var c = color(id); return !(c && c.oos); }).length; }
  function capOf(p, c) { return c && c.mx != null && (p.unit !== 'كيلو' || c.line === 'linen') ? c.mx : null; }
  function heroId(p) {
    if (M && M.p === p && M.hero && color(M.hero) && color(M.hero).img) return M.hero;
    var cs = p.color_ids.map(color).filter(function (c) { return c && c.img && !c.oos; });
    return cs.length ? cs[0].id : 0;
  }
  function heroImg(p) { if (!p.has_colors) return p.images[0]; var id = heroId(p), c = id && color(id); return c ? c.img : p.images[0]; }
  function color(id) { return S.colors.filter(function (c) { return c.id === Number(id); })[0]; }
  function unitPrice(p, q) { return q >= S.cfg.wholeMin ? p.p_whole : q >= S.cfg.halfMin ? p.p_half : p.p_retail; }
  function saveCart() { localStorage.setItem('cart', JSON.stringify(S.cart)); nav(); }
  function groups() {
    var g = {};
    Object.keys(S.cart).forEach(function (k) {
      var a = k.split(':'), p = prod(a[0]), c = Number(a[1]);
      if (!p || (p.has_colors && p.color_ids.indexOf(c) < 0)) { delete S.cart[k]; return; }
      g[p.id] = g[p.id] || { p: p, q: 0, lines: [] }; g[p.id].q += S.cart[k]; g[p.id].lines.push({ key: k, cid: c, qty: S.cart[k] });
    });
    return Object.keys(g).map(function (k) { return g[k]; });
  }
  function cartTotal() { return groups().reduce(function (n, g) { return n + unitPrice(g.p, g.q) * g.q; }, 0); }
  function cartCount() { return Object.keys(S.cart).reduce(function (n, k) { return n + S.cart[k]; }, 0); }
  function logout(silent) { localStorage.removeItem('token'); S.token = null; S.user = null; nav(); if (!silent) location.hash = '#/'; }
  function tabOn() {
    var hs = location.hash || '#/', els = document.querySelectorAll('#nav a');
    for (var i = 0; i < els.length; i++) { var h = els[i].getAttribute('href'); els[i].classList.toggle('on', h === '#/' ? (hs === '#/' || hs === '#' || hs === '') : hs.indexOf(h) === 0); }
  }
  // بيانات العميل لا تُحفظ على الجهاز: المتصفح ممكن يكون مشترك، فالبيانات تُمحى بعد الطلب
  function prefill() { var f = $('#co'); if (!f) return; coSummary(); }
  function nav() {
    var n = cartCount(), h = '<a class="nl tabh" href="#/">' + ic('house') + '<span>الرئيسية</span></a><a class="nl" href="#/orders">' + ic('box') + '<span>طلباتي</span></a>';
    if (S.user && (S.user.role === 'admin' || S.user.role === 'staff')) h += '<a class="nl" href="#/admin">' + ic('gear') + '<span>لوحة التحكم</span></a>';
    h += S.user ? '<button class="nl" data-act="logout">' + ic('user') + '<span>خروج</span></button>' : '<a class="nl" href="#/login">' + ic('user') + '<span>دخول</span></a>';
    h += '<a class="cartbtn" href="#/cart" aria-label="السلة">' + ic('cart') + '<span class="cnt' + (n ? '' : ' z') + '" id="cnt">' + n + '</span></a>';
    $('#nav').innerHTML = h; tabOn(); cartbar(); pvButton();
  }
  function msg(t, ok) { var e = $('#m'); if (e) { e.className = ok ? 'ok' : 'err'; e.textContent = t; } }
  function nudge(g) {
    if (abroad()) return '';
    var u = unitPrice(g.p, g.q), c = S.cfg;
    if (g.q < c.halfMin && g.p.p_half < u) return 'أضف ' + (c.halfMin - g.q) + ' ' + g.p.unit + ' لتحصل على سعر نصف الجملة ' + egp(g.p.p_half);
    if (g.q < c.wholeMin && g.p.p_whole < u) return 'أضف ' + (c.wholeMin - g.q) + ' ' + g.p.unit + ' لتحصل على سعر الجملة ' + egp(g.p.p_whole);
    return '';
  }
  function bg(u) { return u ? "background-image:url('" + esc(u) + "')" : ''; }
  // Images below the fold are only requested when they come near the viewport.
  var lbgObs = window.IntersectionObserver ? new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      var el = e.target, u = el.getAttribute('data-lbg');
      if (u) { el.style.setProperty('background-image', "url('" + u + "')", 'important'); el.removeAttribute('data-lbg'); }
      lbgObs.unobserve(el);
    });
  }, { rootMargin: '400px 0px' }) : null;
  function lazyBg() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-lbg]'), function (el) {
      var u = el.getAttribute('data-lbg');
      if (!lbgObs) { if (u) el.style.setProperty('background-image', "url('" + u + "')", 'important'); el.removeAttribute('data-lbg'); return; }
      lbgObs.observe(el);
    });
  }

  // ---------- أيقونات ----------
  var ICONS = {
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    house: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
    cart: '<path d="M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h8.7a1 1 0 0 0 1-.8L20 8H6"/><circle cx="9" cy="20" r="1.3"/><circle cx="18" cy="20" r="1.3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    box: '<path d="m3 7 9-4 9 4v10l-9 4-9-4z"/><path d="m3 7 9 4 9-4M12 11v10"/>',
    leaf: '<path d="M5 19C5 10 10 5 20 4c0 10-5 15-14 15z"/><path d="M5 19 14 10"/>',
    drop: '<path d="M12 3c4 4.5 6 7.5 6 10a6 6 0 0 1-12 0c0-2.5 2-5.5 6-10z"/>',
    tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
    truck: '<path d="M2 6h11v10H2z"/><path d="M13 9h5l3 3v4h-8"/><circle cx="6" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    palette: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.2"/><circle cx="12" cy="7.5" r="1.2"/><circle cx="16" cy="10" r="1.2"/>',
    chat: '<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/>',
    money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
    alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5"/>',
    share: '<path d="M12 15V4"/><path d="m8 8 4-4 4 4"/><path d="M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.7 2.6 4 5.6 4 9s-1.3 6.4-4 9c-2.7-2.6-4-5.6-4-9s1.3-6.4 4-9z"/>',
    link: '<path d="M9.5 14.5 14.5 9.5"/><path d="M11 7.5 13 5.5a4 4 0 0 1 5.6 5.6l-2 2"/><path d="M13 16.5 11 18.5a4 4 0 0 1-5.6-5.6l2-2"/>'
  };
  function ic(n) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[n] + '</svg>'; }
  function num(c) { return (c / 100).toLocaleString('ar-EG'); }
  function cartbar() {
    var b = $('#cartbar'), n = cartCount();
    b.hidden = !n || /^#\/(cart|admin|login|register)/.test(location.hash);
    if (n) b.innerHTML = '<a href="#/cart">' + ic('cart') + '<span>السلة (' + n + ')</span><b>' + (abroad() ? '' : egp(cartTotal())) + '</b><em>إتمام الطلب</em></a>';
  }
  function same(p) { return p.p_retail === p.p_half && p.p_half === p.p_whole; }
  function ladder(p) {
    if (abroad() || same(p)) return '';
    return '<div class="ladder"><div><small>قطاعي</small><b>' + num(p.p_retail) + '</b></div><div><small>من ' + S.cfg.halfMin + '</small><b>' + num(p.p_half) + '</b></div><div class="best"><small>من ' + S.cfg.wholeMin + '</small><b>' + num(p.p_whole) + '</b></div></div>';
  }
  function tiersTable(p, q) {
    if (abroad()) return '<div class="pr"><b>' + fxp(p) + '</b><span>/ ' + esc(p.unit) + '</span></div>';
    if (same(p)) return '<div class="pr"><b>' + egp(p.p_retail) + '</b><span>/ ' + esc(p.unit) + ' — سعر موحد</span></div>';
    var c = S.cfg, rows = [['قطاعي', 'أقل من ' + c.halfMin, p.p_retail, q < c.halfMin], ['نصف جملة', 'من ' + c.halfMin + ' إلى ' + (c.wholeMin - 1), p.p_half, q >= c.halfMin && q < c.wholeMin], ['جملة', 'من ' + c.wholeMin + ' فأكثر', p.p_whole, q >= c.wholeMin]];
    return '<div class="tcards">' + rows.map(function (r) {
      return '<div class="tcard' + (q && r[3] ? ' on' : '') + '"><small>' + r[0] + '</small><b>' + egp(r[2]) + '</b><span class="q">' + r[1] + ' ' + esc(p.unit) + '</span></div>';
    }).join('') + '</div>';
  }

  // ---------- المتجر ----------
  var WA = 'https://wa.me/201034497729', IG = 'https://www.instagram.com/bright_for_threads__yarns', FB = 'https://www.facebook.com/M.D.P.Egypt';
  var SI = {
    wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.5 15.2L2 22l4.9-1.5A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-2.9.9.9-2.8-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.700 6.700 0 0 1-3.300-2.900c-.2-.4.2-.4.700-1.300.1-.2 0-.3 0-.4l-.8-1.800c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.200 5.200 5.200 0 0 0 1.100 2.800 11.900 11.900 0 0 0 4.600 4c1.700.7 2.400.8 3.200.7a2.700 2.700 0 0 0 1.800-1.300 2.200 2.200 0 0 0 .2-1.300c-.1-.1-.3-.2-.5-.3z"/></svg>',
    ig: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.3" cy="6.7" r="1.2" fill="currentColor"/></svg>',
    fb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.500 21v-7.500h2.600l.4-3h-3V8.600c0-.9.3-1.500 1.600-1.500h1.500V4.400A20 20 0 0 0 14.400 4.300c-2.300 0-3.900 1.400-3.900 4v2.200H8v3h2.500V21z"/></svg>'
  };
  function socials() {
    return '<div class="soc"><a class="sw" target="_blank" rel="noopener" href="' + WA + '">' + SI.wa + '<span>واتساب <bdi dir="ltr">01034497729</bdi></span></a><a class="si" target="_blank" rel="noopener" href="' + IG + '">' + SI.ig + '<span>انستجرام</span></a><a class="si" target="_blank" rel="noopener" href="' + FB + '">' + SI.fb + '<span>فيسبوك</span></a></div>';
  }
  function cardCols(p) {
    if (!p.has_colors) return [];
    var cs = p.color_ids.map(color).filter(function (c) { return c && c.img; });
    if (cs.length < 2) return [];
    var st = Math.max(1, Math.floor(cs.length / 12)), out = [];
    for (var i = 0; i < cs.length && out.length < 12; i += st) out.push(cs[i]);
    return out;
  }
  function specChips(p, big) {
    var w = String(p.spec_weight || '').trim(), l = String(p.spec_length || '').trim(), c = String(p.spec_count || '').trim();
    function one(lbl, val) { return val ? '<span class="spec-c"><small>' + lbl + '</small><b>' + esc(val) + '</b></span>' : ''; }
    var cells = one('الوزن', w) + one('الطول', l) + (big && c ? one('العدد', c) : '');
    return cells ? '<div class="spec-row' + (big ? ' big' : '') + '">' + cells + '</div>' : '';
  }
  function card(p) {
    var cc = cardCols(p), rep = cc.length ? cc[Math.floor(cc.length / 2)] : null;
    return '<article class="card" tabindex="0" data-act="open" data-id="' + p.id + '">' +
      '<div class="img' + (rep ? ' col' : '') + '" data-lbg="' + esc(rep ? rep.img : (p.images[0] || '')) + '"' + (rep ? ' data-base="' + esc(rep.img) + '" data-cyc="' + cc.map(function (c) { return c.img; }).join(' ') + '"' : '') + ' role="img" aria-label="' + esc(p.name) + '">' + (p.has_colors && avail(p) ? '<span class="bd">' + nOf(avail(p), 'لون واحد', 'ألوان', 'لون') + '</span>' : (/أبيض/.test(p.name) ? '<span class="bd">أبيض</span>' : '')) + '</div>' +
      '<div class="cb"><span class="cat">' + esc(dn(p.category)) + '</span><h3>' + esc(dn(p.name)) + '</h3>' + specChips(p) +
      '<div class="pr"><b>' + fxp(p) + '</b><span>/ ' + esc(p.unit) + '</span></div></div></article>';
  }
  function shop() {
    var q = $('#q').value.trim().toLowerCase(), cats = [], count = {}, cimg = {};
    S.products.forEach(function (p) { if (!count[p.category]) { count[p.category] = 0; cats.push(p.category); cimg[p.category] = p.images[0]; } count[p.category]++; });
    var list = S.products.filter(function (p) {
      return (!S.cat || p.category === S.cat) && (!S.colorF || p.color_ids.indexOf(S.colorF) > -1) && (!q || (p.name + ' ' + p.name_en + ' ' + p.category).toLowerCase().indexOf(q) > -1);
    });
    var filtering = q || S.cat || S.colorF, h = '', c = S.cfg, cres = [];
    if (q && q.length >= 1) cres = S.colors.filter(function (k) { return k.code.toLowerCase().indexOf(q) > -1 || (k.name && k.name.toLowerCase().indexOf(q) > -1); });
    if (cres.length) cres.sort(function (x, y) { return (x.code.toLowerCase() === q ? 0 : x.code.toLowerCase().indexOf(q) === 0 ? 1 : 2) - (y.code.toLowerCase() === q ? 0 : y.code.toLowerCase().indexOf(q) === 0 ? 1 : 2); });
    if (!filtering) {
      var ims = cats.map(function (k) { return cimg[k]; }).filter(Boolean).slice(0, 3);
      h += '<section class="hero2"><h1>خيوط قطن مصري، بمئات الألوان</h1>' +
        '<p>كوتن بارليه وكروشيه ومالونيه ومكرمية وخيوط حياكة من مصنع برايت. اطلب بالقطعة أو بالجملة، ويتحدد السعر تلقائياً حسب كمية طلبك.</p>' +
        '<div class="hrow"><a class="btn" href="#products" data-act="goto" data-v="products">تصفّح المنتجات</a>' +
        '<a class="btn g" target="_blank" rel="noopener" href="' + WA + '">كلّمنا على واتساب</a></div>' +
        '<p class="hnote">شحن لكل المحافظات — المبلغ لا يشمل الشحن، وتتواصل معك شركة الشحن لتحديده. الدفع بفودافون كاش أو بإنستا باي.</p></section>' +
        '<section class="trust"><div>' + ic('leaf') + '<p style="margin:0"><b>قطن مصري <bdi>100%</bdi></b><span>محرر لنعومة ولمعان</span></p></div><div>' + ic('drop') + '<p style="margin:0"><b>ألوان ثابتة</b><span>صبغات أوروبية عالية الجودة</span></p></div><div>' + ic('tag') + '<p style="margin:0"><b>سعر الجملة تلقائياً</b></p></div><div>' + ic('truck') + '<p style="margin:0"><b>شحن لكل المحافظات</b></p></div></section>';
    }
    if (S.colors.length && S.colors.length < 80) {
      var cn = S.colorF && color(S.colorF);
      h += '<section id="colors"><div class="sec"><h2>تسوّق بحسب اللون</h2><span class="mut">' + (cn ? '' : 'اختر لوناً لتعرف أي المنتجات متوفرة به') + '</span>' + (cn ? '<span class="fchip">' + esc(cl(cn)) + '<button data-act="clear" aria-label="إلغاء فلتر اللون">إلغاء</button></span>' : '') + '</div><div class="spools">' +
        S.colors.map(function (k) { return '<button class="spool' + (S.colorF === k.id ? ' on' : '') + '" style="--c:' + esc(k.hex) + '" data-act="cfilter" data-id="' + k.id + '" title="' + esc(cl(k)) + '" aria-label="' + esc(cl(k)) + '"></button>'; }).join('') + '</div></section>';
    }
    if (cres.length) {
      h += '<section id="cres"><div class="sec"><h2>نتائج الألوان</h2><span class="mut">' + nOf(cres.length, 'لون واحد', 'ألوان', 'لون') + (cres.length > 48 ? ' (أول 48)' : '') + '</span></div><div class="cgrid">' +
        cres.slice(0, 48).map(function (k) {
          var ps = S.products.filter(function (p) { return p.color_ids.indexOf(k.id) > -1; }).slice(0, 4);
          return '<div class="ct"><button class="cimg" data-act="zc" data-id="' + k.id + '" data-lbg="' + esc(k.img || k.t) + '" aria-label="' + esc(cl(k)) + '"></button><b>' + esc(k.code) + '</b>' +
            ps.map(function (p) { return '<button class="g sm" data-act="open" data-id="' + p.id + '">' + esc(p.name) + '</button>'; }).join('') + '</div>';
        }).join('') + '</div></section>';
    }
    h += '<section id="products"><div class="sec"><h2>المنتجات</h2><span class="mut">' + nOf(list.length, 'منتج واحد', 'منتجات', 'منتج') + '</span></div><div class="tiles-wrap"><div class="tiles" aria-label="تصنيفات المنتجات">' +
      '<button class="tile' + (!S.cat ? ' on' : '') + '" data-act="tile" data-v=""><b>الكل</b></button>' + cats.map(function (k) { return '<button class="tile' + (S.cat === k ? ' on' : '') + '" data-act="tile" data-v="' + esc(k) + '" aria-pressed="' + (S.cat === k) + '"><i style="' + bg(cimg[k]) + '"></i><span>' + esc(dn(k)) + '<small>' + nOf(count[k], 'منتج واحد', 'منتجات', 'منتج') + '</small></span></button>'; }).join('') + '</div></div><div class="grid" style="margin-top:14px">' +
      (list.length ? list.map(card).join('') : '<div class="panel empty"><h3>لا توجد منتجات مطابقة</h3><p>' + (cres.length ? 'لقينا ألوان مطابقة لبحثك فوق، لكن مفيش منتجات مطابقة' + (S.cat ? ' داخل تصنيف «' + esc(dn(S.cat)) + '»' : '') + '. امسح البحث والفلاتر عشان تشوف كل المنتجات، أو افتح المنتج من نتيجة اللون فوق.' : 'جرّب كلمة بحث أخرى أو كود لون، أو امسح البحث والفلاتر لعرض كل المنتجات.') + '</p><button data-act="clear">مسح البحث والفلاتر</button></div>') + '</div></section>';
    app.innerHTML = h;
    lazyBg();
  }
  var M = null, cyc = null;
  function cycStop() { if (!cyc) return; clearInterval(cyc.t); cyc.el.style.backgroundImage = "url('" + cyc.el.dataset.base + "')"; cyc = null; }
  function cycStart(card) {
    var el = card.querySelector('.img[data-cyc]'); if (!el || (cyc && cyc.el === el)) return; cycStop();
    var l = el.dataset.cyc.split(' '), i = 0; l.forEach(function (u) { new Image().src = u; });
    function tick() { i = (i + 1) % l.length; el.style.backgroundImage = "url('" + l[i] + "')"; }
    tick(); cyc = { el: el, t: setInterval(tick, 650) };
  }
  document.addEventListener('mouseover', function (e) { var c = e.target.closest && e.target.closest('.card'); if (c) cycStart(c); else cycStop(); });
  document.addEventListener('mouseleave', cycStop);
  document.addEventListener('touchstart', function (e) { var c = e.target.closest && e.target.closest('.card'); if (c) cycStart(c); }, { passive: true });
  ['touchend', 'touchcancel', 'scroll'].forEach(function (ev) { document.addEventListener(ev, function () { setTimeout(cycStop, ev === 'touchend' ? 1200 : 0); }, { passive: true }); });
  function openProduct(id) {
    if (/^\/(?:p|product)\/\d+\/?$/.test(location.pathname)) { history.pushState({}, '', '/p/' + id); M.p = null; route(); return; } if (prod(id)) location.hash = '#/p/' + id; }
  function productPage(id) {
    var p = prod(id); if (!p) { location.hash = '#/'; return; }
    M = { p: p, sel: {}, q: '' };
    Object.keys(S.cart).forEach(function (k) { var a = k.split(':'); if (Number(a[0]) === p.id) M.sel[a[1]] = S.cart[k]; });
    document.title = document.documentElement.lang === 'en' ? ((p.name_en || p.name) + ' · Bright Yarns') : (p.name + ' — برايت للخيوط · Bright Yarns');
    var specs = SPECS.filter(function (s) { return p[s[0]]; }).map(function (s) { return '<tr><td>' + s[1] + '</td><td>' + esc(p[s[0]]) + '</td></tr>'; }).join('');
    var desc = String(p.description || '').split(/\n/).map(function (l) { return l.replace(/^\s*•\s*/, '').trim(); }).filter(Boolean);
    var html = [];
    html.push('<div class="pp">');
    html.push('<nav class="crumbs" aria-label="مسار"><a href="#/">الرئيسية</a><span>/</span><a href="#/">' + esc(p.category) + '</a><span>/</span><b>' + esc(p.name) + '</b></nav>');
    html.push('<header class="pp-head"><div class="pp-h1"><span class="eyebrow">' + esc(p.category) + '</span><h1>' + esc(p.name) + '</h1>' +
      (p.name_en && document.documentElement.lang !== 'en' ? '<p class="pp-en" dir="ltr">' + esc(p.name_en) + '</p>' : '') + specChips(p, true) +
      '<div class="pp-price"><b>' + (abroad() ? fxp(p) : egp(p.p_retail)) + '</b><span>/ ' + esc(p.unit) + '</span>' +
      (abroad() ? '' : (same(p) ? '<small>سعر موحد</small>' : '<small>نصف جملة ' + egp(p.p_half) + ' · جملة ' + egp(p.p_whole) + '</small>')) + '</div>' +
      '<div class="pp-sel" id="ppsel" hidden></div></div>' +
      shareMenu(p) + '</header>');
    html.push('<div class="pp-grid"><div class="pp-media"><div class="img zoomable" id="gm" data-act="zoomimg" title="تكبير" style="' + bg(heroImg(p)) + '"></div>' +
      (!p.has_colors && p.images.length > 1 ? '<div class="gal">' + p.images.map(function (u, i) { return '<div class="th' + (i ? '' : ' on') + '" data-act="gal" data-i="' + i + '" data-lbg="' + esc(u) + '"></div>'; }).join('') + '</div>' : '') + '</div>');
    html.push('<div class="pp-buy">' + (abroad() ? '' : '<div class="pp-sec"><h2>الأسعار</h2><div id="tt"></div></div>') +
      ((desc.length || specs) ? '<details class="pp-details"><summary>تفاصيل المنتج والمواصفات</summary>' + (desc.length ? '<ul class="dl">' + desc.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' : '') + (specs ? '<table class="spec">' + specs + '</table>' : '') + '</details>' : '') +
      (p.has_colors ? (p.color_ids.length ? '<div class="pp-sec"><h2>الألوان المتاحة <span class="mut">(' + nOf(p.color_ids.length, 'لون واحد', 'ألوان', 'لون') + ')</span></h2><p class="cq-hint"><b>إزاي تطلب؟</b> دوس على اللون عشان تختاره وتحدد الكمية بالزرارين + و−. أيقونة اللوحة على الصورة بتضيف اللون للوحة ألوانك للمقارنة بس، ومش بتضيفه للسلة. الألوان من غير صورة موجودة بالكود، وابحث بالكود تحت.</p><input id="cq" type="search" aria-label="بحث في الألوان بالكود أو الاسم" placeholder="ابحث بكود اللون أو اسمه… مثال: W001"><div class="sw" id="sw" style="margin-top:8px"></div></div>' : '<p class="err">لا توجد ألوان متاحة لهذا المنتج حالياً.</p>') : '') +
      '<div id="ms"></div></div></div>');
    html.push('<section class="pp-desc">' + (desc.length ? '<div><h2>تفاصيل المنتج</h2><ul class="dl">' + desc.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul></div>' : '') +
      (specs ? '<div><h2>المواصفات</h2><table class="spec">' + specs + '</table></div>' : '') + '</section>');
    html.push('<div id="px"></div></div>');
    app.innerHTML = html.join('');
    mColors(); mSel(); sheetExtras(p); lazyBg();
  }
  function shareMenu(p) {
    var url = shareUrl(p), txt = p.name + ' — برايت للخيوط';
    return '<div class="share-wrap"><button type="button" class="share-btn" data-act="share" aria-haspopup="menu" aria-expanded="false">' + ic('share') + '<span>مشاركة</span></button>' +
      '<div class="share-menu" id="shmenu" hidden role="menu">' +
      (navigator.share ? '<button type="button" role="menuitem" data-act="shnative">' + ic('share') + '<span>مشاركة…</span></button>' : '') +
      '<a role="menuitem" href="https://wa.me/?text=' + encodeURIComponent(txt + '\n' + url) + '" target="_blank" rel="noopener">' + SI.wa + '<span>واتساب</span></a>' +
      '<button type="button" role="menuitem" data-act="shcopy">' + ic('link') + '<span>نسخ اللينك</span></button></div></div>';
  }
  function toggleShare() {
    var m = $('#shmenu'), b = document.querySelector('.share-btn'); if (!m) return;
    m.hidden = !m.hidden; if (b) b.setAttribute('aria-expanded', m.hidden ? 'false' : 'true');
  }
  function closeShare() { var m = $('#shmenu'), b = document.querySelector('.share-btn'); if (m && !m.hidden) { m.hidden = true; if (b) b.setAttribute('aria-expanded', 'false'); } }
  function nativeShare(p) {
    if (!p || !navigator.share) return;
    navigator.share({ title: p.name, text: p.name + ' — برايت للخيوط', url: shareUrl(p) }).catch(function () { });
    closeShare();
  }
  function copyShare(p) {
    if (!p) return;
    var url = shareUrl(p);
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { toast('تم نسخ لينك المنتج'); }, function () { toast(url); });
    closeShare();
  }
  function shareUrl(p) { return location.origin + '/p/' + p.id; }
  function pxRel(p) {
    var rel = S.products.filter(function (x) { return x.id !== p.id && x.category === p.category; });
    if (rel.length < 3) S.products.forEach(function (x) { if (rel.length >= 3 || x.id === p.id || rel.indexOf(x) > -1) return; if ((x.color_ids || []).some(function (c) { return (p.color_ids || []).indexOf(c) > -1; })) rel.push(x); });
    if (rel.length < 3) S.products.forEach(function (x) { if (rel.length >= 3 || x.id === p.id || rel.indexOf(x) > -1) return; rel.push(x); });
    return rel.slice(0, 3);
  }
  function projForm() {
    return '<div class="panel" style="margin:10px 0 0"><b>شارك صورة شغلك</b>' +
      '<label for="pjn">الاسم</label><input id="pjn" maxlength="60" autocomplete="name">' +
      '<label for="pjp">رقم الموبايل</label><input id="pjp" inputmode="tel" autocomplete="tel" placeholder="01xxxxxxxxx">' +
      '<label for="pjc">تعليق قصير (اختياري)</label><input id="pjc" maxlength="200" placeholder="نوع الخيط واسم الشغل">' +
      '<label for="pji">الصورة</label><input id="pji" type="file" accept="image/*">' +
      '<label class="o" style="display:flex;gap:8px;align-items:flex-start;margin-top:8px"><input id="pjok" type="checkbox" style="width:auto;margin-top:4px"><span>أوافق إن برايت تنشر الصورة على الموقع ومعاها اسمي الأول، والفريق بيراجع الصورة قبل النشر.</span></label>' +
      '<button type="button" class="btn" style="margin-top:10px" data-act="projsub">إرسال للمراجعة</button><p id="pjm" class="mut"></p></div>';
  }
  function sheetExtras(p) {
    var box = $('#px'); if (!box) return;
    var h = '';
    h += '<div class="px-row"><b>شغل عملاءنا</b><div id="pg" class="px-gal"><span class="mut">…</span></div><button type="button" class="btn g sm" style="margin-top:8px" data-act="projopen">شارك صورة شغلك</button><div id="pj" hidden></div></div>';
    box.innerHTML = h;
    api('/projects?product=' + p.id).then(function (rows) {
      var g = $('#pg'); if (!g) return;
      if (!rows || !rows.length) { g.innerHTML = '<span class="mut">لسه مفيش صور منشورة للمنتج ده.</span>'; return; }
      g.innerHTML = rows.map(function (r) {
        return '<figure><img src="/api/project-img/' + r.id + '" alt="' + esc(r.caption || 'صورة عميل') + '" loading="lazy"><figcaption>' + esc(r.name) + (r.caption ? ' — ' + esc(r.caption) : '') + '</figcaption></figure>';
      }).join('');
    }).catch(function () { var g = $('#pg'); if (g) g.innerHTML = ''; });
  }
  function mColors() {
    var sw = $('#sw'); if (!sw) return; var q = M.q.toLowerCase();
    var vis = S.colors.filter(function (c) { return M.p.color_ids.indexOf(c.id) > -1 && (!q || (c.name + ' ' + c.code).toLowerCase().indexOf(q) > -1); }); vis.sort(function (a, b) { return (a.oos ? 1 : 0) - (b.oos ? 1 : 0); }); M.vis = vis.filter(function (c) { return !c.oos; }).map(function (c) { return c.id; });
    sw.innerHTML = (q ? '<div class="mut" style="grid-column:1/-1">' + cntAr(vis.length) + ' لون مطابق لبحثك</div>' : '') + vis.map(function (c) {
      var n = M.sel[c.id] || 0;
      var palOn = window.BRpal && window.BRpal.has(M.p.id, c.id) ? ' on' : '';
      var chip = (c.t && !c.oos ? '<button type="button" class="zb" data-act="zoomc" data-id="' + c.id + '" aria-label="تكبير صورة اللون ' + esc(c.code) + '" title="تكبير الصورة">⤢</button>' : '') +
        (!c.oos ? '<button type="button" class="pb' + palOn + '" data-pal="' + M.p.id + ':' + c.id + '" aria-label="أضف اللون ' + esc(c.code) + ' للوحة الألوان" title="أضف للوحة الألوان للمقارنة">' + (window.BRico || '+') + '</button>' : '') +
        (!c.t ? '<span class="phcode" aria-hidden="true">' + esc(c.code) + '</span>' : '');
      return '<div class="s' + (n ? ' on' : '') + (c.oos ? ' oos' : '') + '"' + (c.oos ? ' data-miss="' + M.p.id + ':' + c.id + '" role="button"' : ' data-act="pick" data-id="' + c.id + '"') + '>' +
        '<i' + (c.t ? ' data-lbg="' + esc(c.t) + '"' : ' class="ph"') + ' style="' + esc('background:' + c.hex + '!important;background-size:cover!important;background-position:center!important;background-repeat:no-repeat!important') + '">' + chip + '</i>' +
        '<span class="cd">' + esc(c.code) + '</span>' +
        (c.oos ? '<span class="ox">غير متوفر ›</span>' : (n ? '<span class="mini"><button type="button" data-act="mdec" data-k="' + c.id + '" aria-label="إنقاص">−</button><b>' + n + '</b><button type="button" data-act="minc" data-k="' + c.id + '" aria-label="زيادة">+</button></span>' : (c.name ? '<span class="cn">' + esc(c.name) + '</span>' : ''))) + '</div>';
    }).join('') || '<div class="empty" style="grid-column:1/-1"><h3>لا توجد ألوان مطابقة</h3><p>تأكد من كود اللون، أو امسح البحث عشان تشوف كل الألوان.</p></div>';
    lazyBg();
  }
  function step(kind, key, n) { return '<span class="step"><button class="g sm" data-act="' + kind + 'dec" data-k="' + esc(key) + '" aria-label="إنقاص">−</button><input type="number" min="0" value="' + n + '" data-act="' + kind + 'set" data-k="' + esc(key) + '" aria-label="الكمية"><button class="g sm" data-act="' + kind + 'inc" data-k="' + esc(key) + '" aria-label="زيادة">+</button></span>'; }
  function mSel() {
    var p = M.p, keys = Object.keys(M.sel), q = keys.reduce(function (n, k) { return n + M.sel[k]; }, 0), lines;
    if (p.has_colors) lines = keys.map(function (k) { var c = color(k); return '<div class="it"><span><i class="dotc" style="' + esc(cbg(c)) + '"></i> ' + esc(cl(c)) + '</span>' + step('m', k, M.sel[k]) + '</div>'; }).join('');
    else lines = '<div class="it"><span>الكمية (' + esc(p.unit) + ')</span>' + step('m', '0', M.sel['0'] || 0) + '</div>';
    var u = unitPrice(p, q), n = nudge({ p: p, q: q });
    var selNames = keys.map(function (k) { var c = color(k); return c ? cl(c) : ''; }).filter(Boolean);
    var pe = $('#ppsel'); if (pe) { if (selNames.length) { pe.hidden = false; pe.innerHTML = '<small>اللون المختار</small><b>' + esc(selNames.join(' · ')) + '</b>'; } else { pe.hidden = true; pe.innerHTML = ''; } }
    var tt = $('#tt'); if (tt) tt.innerHTML = tiersTable(p, q);
    $('#ms').innerHTML = '<div style="padding:0 18px">' + lines + (n && q ? '<div class="nudge">' + esc(n) + '</div>' : '') + '</div><div class="sbar"><div class="tot" style="padding:0 0 8px"><span>' + q + ' ' + esc(p.unit) + ' × ' + (abroad() ? esc(p.sym || '') + locNum(p.p_retail_local || 0) : egp(u)) + '</span><span>' + (abroad() ? esc(p.sym || '') + locNum((p.p_retail_local || 0) * q) : egp(u * q)) + '</span></div><button class="blk lg" data-act="addcart"' + (q ? '' : ' disabled aria-disabled="true"') + '>' + (q ? 'أضف إلى السلة' : (p.has_colors ? 'اختر لوناً أولاً' : 'حدّد الكمية أولاً')) + '</button>' + (q ? '' : '<div class="cta-hint">' + (p.has_colors ? 'دوس على أي لون فوق عشان تفعّل زرار الإضافة' : 'زوّد الكمية بالزرار + عشان تفعّل الإضافة') + '</div>') + '</div>';
  }
  function setSel(k, n) { n = Math.max(0, Math.min(100000, parseInt(n, 10) || 0)); var cp = M.p.has_colors ? capOf(M.p, color(k)) : null; if (cp != null && n > cp) { n = cp; toast('الكمية المطلوبة أكبر من المتاح لهذا اللون'); } if (n) M.sel[k] = n; else delete M.sel[k]; var hc = color(k); if (n && M.p.has_colors && hc && hc.img) { M.hero = hc.id; var g = $('#gm'); if (g) g.style.backgroundImage = "url('" + hc.img + "')"; } mSel(); mColors(); }

  // ---------- السلة والطلب (بدون حساب) ----------
  function coSummary() {
    var f = $('#co'); if (!f) return; var sub = cartTotal();
    var ft = abroad() ? foreignTotal() : null;
    $('#sum').innerHTML = '<div class="tot"><span>الإجمالي</span><span>' + (ft != null ? esc((S.geo && S.geo.sym) || '') + locNum(ft) : egp(sub)) + '</span></div><div class="mut"><span>المبلغ لا يشمل الشحن. تتواصل معك شركة الشحن لتحديده.</span></div>';
  }
  function tierName(g) { return g.q >= S.cfg.wholeMin ? 'سعر الجملة' : g.q >= S.cfg.halfMin ? 'سعر نصف الجملة' : 'سعر القطاعي'; }
  window.BRrefresh = function () { if (M && $('#sw')) mColors(); };
  window.BRdata = function () { return { products: S.products || [], colors: S.colors || [] }; };
  window.BRadd = function (pid, cid, q) {
    q = Math.max(1, Math.floor(Number(q) || 1)); var k = pid + ':' + cid, n = (S.cart[k] || 0) + q, cp = capOf(prod(pid), color(cid));
    if (cp != null && n > cp) { n = cp; toast('الكمية المطلوبة أكبر من المتاح لهذا اللون'); }
    S.cart[k] = n; saveCart(); var cb = $('#cnt'); if (cb) cb.classList.add('bump'); return n;
  };
  function capCart(k, n) { var a = k.split(':'), cp = capOf(prod(a[0]), color(a[1])); if (cp != null && n > cp) { toast('الكمية المطلوبة أكبر من المتاح لهذا اللون'); return cp; } return n; }
  function cartThumb(g) { if (g.p.has_colors) for (var i = 0; i < g.lines.length; i++) { var c = color(g.lines[i].cid); if (c && c.img) return c.img; } return g.p.images[0]; }
  function cart() {
    var fd = null, fe = $('#co'); if (fe) { fd = {}; ['name', 'phone', 'governorate', 'area', 'address', 'note', 'payment'].forEach(function (n) { var el = fe.elements[n]; if (!el) return; if (el.length && el[0] && el[0].type === 'radio') { for (var i = 0; i < el.length; i++) if (el[i].checked) fd[n] = el[i].value; } else fd[n] = el.value; }); } var sy = window.scrollY;
    var gs = groups();
    if (!gs.length) { app.innerHTML = '<div class="panel done"><h2>السلة فارغة</h2><p class="mut">أضف منتجات لتبدأ طلبك.</p><a class="btn" href="#/">تصفّح المنتجات</a></div>'; return; }
    var h = '<h2>إتمام الطلب</h2><div class="cols"><div><div class="panel" style="margin-top:0"><h3>المنتجات</h3>';
    gs.forEach(function (g) {
      var u = unitPrice(g.p, g.q), n = nudge(g);
      var ap = abroad() ? abroadPrice(g.p) : null;
      h += '<div class="line"><div class="th2" style="' + bg(cartThumb(g)) + '"></div><div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;gap:8px"><b>' + esc(g.p.name) + '</b><b>' + (ap ? esc(ap.sym) + locNum(ap.n * g.q) : egp(u * g.q)) + '</b></div><div class="mut">' + g.q + ' ' + esc(g.p.unit) + ' × ' + (ap ? esc(ap.sym) + locNum(ap.n) : egp(u) + ' (' + tierName(g) + ')') + '</div>';
      g.lines.forEach(function (l) { var c = color(l.cid); h += '<div class="it"><span>' + (l.cid && c ? '<i class="dotc cdot" style="' + esc(cbg(c)) + '"></i> <b class="ccode">' + esc(cl(c)) + '</b>' : 'الكمية') + '</span><span class="lr">' + step('c', l.key, l.qty) + '<button type="button" class="rm" data-act="cdel" data-k="' + esc(l.key) + '" aria-label="حذف">✕</button></span></div>'; });
      h += (n ? '<div class="nudge">' + esc(n) + '</div>' : '') + '<button class="g sm" style="margin-top:8px" data-act="rmprod" data-id="' + g.p.id + '">إزالة المنتج</button></div></div>';
    });
    var hasW = S.cfg.wallet.number, hasI = S.cfg.instapay.number || S.cfg.instapay.handle || S.cfg.instapay.qr;
    h += '</div><form class="panel" id="co"><h3>بيانات التوصيل</h3><p class="mut" style="margin-top:-6px">لا تحتاج لإنشاء حساب. اكتب بياناتك وأكّد الطلب.</p>' +
      '<div class="row"><div><label for="f1">الاسم</label><input id="f1" name="name" required autocomplete="name" value="' + esc(S.user ? S.user.name : '') + '"></div><div><label for="f2">رقم الموبايل</label><input id="f2" name="phone" required inputmode="tel" autocomplete="tel" placeholder="01xxxxxxxxx"></div></div>' +
      '<div class="row"><div><label for="f3">المحافظة</label><select id="f3" name="governorate" required><option value="">اختر المحافظة</option>' + S.cfg.zones.map(function (z) { return '<option value="' + esc(z.name) + '">' + esc(z.name) + '</option>'; }).join('') + '</select></div><div><label for="f4">المنطقة / الحي</label><input id="f4" name="area"></div></div>' +
      '<label for="f5">العنوان بالتفصيل</label><textarea id="f5" name="address" required placeholder="الشارع، رقم العقار، علامة مميزة"></textarea><label for="f6" style="margin-top:8px">ملاحظات (اختياري)</label><input id="f6" name="note">' +
      '<h3 style="margin-top:18px">طريقة الدفع</h3><div class="pay">' +
      (hasW ? '<label class="o"><input type="radio" name="payment" value="wallet" checked> فودافون كاش (تحوّل ثم تؤكد التحويل)</label>' : '') + (hasI ? '<label class="o"><input type="radio" name="payment" value="instapay"' + (hasW ? '' : ' checked') + '> إنستا باي (QR أو رقم)</label>' : '') + '</div></form></div>' +
      '<aside class="sticky"><div class="panel" style="margin-top:0"><h3>ملخص الطلب</h3><div class="sum" id="sum"></div><button class="blk lg" type="submit" form="co">تأكيد الطلب</button><p class="mut" style="margin-top:8px">كل الألوان متاحة للاختيار، والتوفر بيتأكد من فريقنا بعد الطلب.</p><p id="m"></p></div></aside></div>';
    app.innerHTML = h; coSummary(); prefill();
    if (fd) { var f2 = $('#co'); if (f2) { Object.keys(fd).forEach(function (n) { var el = f2.elements[n]; if (!el || fd[n] == null || fd[n] === '') return; if (el.length && el[0] && el[0].type === 'radio') { for (var i = 0; i < el.length; i++) el[i].checked = el[i].value === fd[n]; } else el.value = fd[n]; }); coSummary(); } window.scrollTo(0, sy); }
  }
  function payBox(o, token) {
    var EN = document.documentElement.lang === 'en';
    if (o.payment_method === 'cod') return '<p>' + (EN ? 'Cash on delivery: ' : 'الدفع عند الاستلام: ') + '<b>' + egp(o.total_cents) + '</b></p>';
    if (o.payment_status === 'paid') return '<p class="ok"><b>' + (EN ? 'Payment confirmed.' : 'تم تأكيد الدفع.') + '</b></p>';
    var w = S.cfg.wallet, i = S.cfg.instapay, h = '<div class="panel" style="background:var(--mist);border-style:dashed"><b>' + (EN ? 'Transfer ' : 'حوّل مبلغ ') + egp(o.total_cents) + (EN ? ' then send us the transaction reference' : ' ثم أرسل رقم العملية') + '</b>';
    if (o.payment_method === 'wallet') h += '<p>' + (EN ? 'Wallet number: ' : 'رقم المحفظة: ') + '<span class="big">' + esc(w.number) + '</span> <button class="g sm" data-act="copy" data-v="' + esc(w.number) + '">' + (EN ? 'Copy' : 'نسخ') + '</button><br><span class="mut">' + esc(w.name) + '</span></p>';
    else h += (i.qr ? '<p><img class="qr" alt="QR إنستا باي" src="' + esc(i.qr) + '"></p>' : '') + (i.number ? '<p>' + (EN ? 'InstaPay number: ' : 'رقم إنستا باي: ') + '<span class="big">' + esc(i.number) + '</span> <button class="g sm" data-act="copy" data-v="' + esc(i.number) + '">' + (EN ? 'Copy' : 'نسخ') + '</button></p>' : '') + (i.handle ? '<p>العنوان: <b>' + esc(i.handle) + '</b></p>' : '') + (w.name ? '<p class="mut">باسم: ' + esc(w.name) + '</p>' : '') + (i.link ? '<p><a class="btn" target="_blank" rel="noopener" href="' + esc(i.link) + '">الدفع عبر رابط إنستا باي</a></p>' : '');
    if (o.payment_status === 'review') h += '<p class="ok">استلمنا بيانات التحويل (' + esc(o.payment_ref) + ') وهي قيد المراجعة.</p>';
    return h + '<form data-proof="' + o.id + '" data-token="' + esc(token || '') + '" class="row"><input name="ref" placeholder="رقم العملية أو الرقم المحوَّل منه" required aria-label="رقم العملية"><button>تأكيد التحويل</button></form><p id="m' + o.id + '" class="mut"></p></div>';
  }
  function waLink(text) { return S.cfg.whatsapp ? '<a class="btn gr" target="_blank" rel="noopener" href="https://wa.me/' + esc(S.cfg.whatsapp) + '?text=' + encodeURIComponent(text) + '">' + ic('chat') + 'تواصل مع برايت على واتساب</a>' : ''; }
  var PMN = { wallet: 'فودافون كاش', instapay: 'إنستا باي' };
  function shortName(n) { return n; }
  function waOrderText(o) {
    var its = o.items || [], head = 'طلب رقم #' + o.id + (o.name ? ' - ' + o.name : '') + (o.phone ? '\nالهاتف: ' + o.phone : '') + '\n\nالطلب:\n';
    var st = o.payment_status === 'paid' ? '✅ تم الدفع (مؤكد)' : o.payment_status === 'review' ? '💳 تم التحويل' + (o.payment_ref ? ' (المرجع: ' + o.payment_ref + ')' : '') + ' - بانتظار تأكيدكم' : '❌ لم أدفع بعد';
    var tail = '\n\nالإجمالي: ' + egp(o.total_cents) + '\nالدفع: ' + (PMN[o.payment_method] || '') + '\nحالة الدفع: ' + st;
    var lines = its.map(function (i, k) { return (k + 1) + '- ' + shortName(i.name) + (i.color ? ' | ' + i.color : '') + ' × ' + i.qty; }), body = '';
    for (var k = 0; k < lines.length; k++) { if ((head + body + lines[k] + tail).length > 1500) { body += '... و' + (lines.length - k) + ' صنف آخر (التفاصيل في رسالة الطلب)\n'; break; } body += lines[k] + '\n'; }
    return head + body.replace(/\n$/, '') + tail;
  }
  function waOrderBtn(o, label) { S.oc = S.oc || {}; S.oc[o.id] = o; return S.cfg.whatsapp ? '<button type="button" class="btn gr" data-act="waord" data-id="' + o.id + '">' + ic('chat') + (label || 'أرسل طلبي على واتساب') + '</button>' : ''; }
  function done(r, f, locTotal) {
    var o = { id: r.orderId, payment_method: r.payment, payment_status: 'pending', total_cents: r.total, items: r.items || [], name: f.name, phone: f.phone };
    app.innerHTML = '<div class="panel done"><div class="chk">' + ic('check') + '</div><h2>تم استلام طلبك</h2><p style="font-size:20px;margin:0 0 12px">رقم الطلب <b>' + r.orderId + '</b></p><div class="sum"><div class="tot"><span>الإجمالي</span><span>' + (locTotal != null ? '≈ ' + esc((S.geo && S.geo.sym) || '') + locNum(locTotal) + ' <small class="mut" style="font-weight:400">(' + egp(r.total) + ')</small>' : egp(r.total)) + '</span></div></div>' +
      (document.documentElement.lang === 'en'
        ? '<p class="mut">We will contact you on ' + esc(f.phone) + ' to confirm shipping. Keep the order number to track it under My orders.</p><p class="mut">Our team confirms availability after you order, before shipping.</p>'
        : '<p class="mut">سنتواصل معك على ' + esc(f.phone) + ' لتأكيد الشحن. احتفظ برقم الطلب لمتابعته من «طلباتي».</p><p class="mut">التوفر بيتأكد من فريقنا بعد الطلب قبل الشحن.</p>') + '<div style="text-align:right">' + payBox(o, r.token) + '</div>' +
      '<div class="row" style="justify-content:center">' + waOrderBtn(o) + '<a class="btn g" href="#/orders">متابعة طلباتي</a><a class="btn g" href="#/">متابعة التسوق</a></div></div>';
  }
  function login(reg) {
    app.innerHTML = '<form class="panel auth" id="au" data-reg="' + (reg ? 1 : 0) + '"><h2>' + (reg ? 'إنشاء حساب' : 'تسجيل الدخول') + '</h2><p class="mut">الحساب اختياري، ويمكنك الطلب كضيف.</p>' + (reg ? '<label for="a1">الاسم</label><input id="a1" name="name" required><br><br>' : '') + '<label for="a2">' + (reg ? 'البريد الإلكتروني' : 'البريد أو اسم المستخدم') + '</label><input id="a2" name="email" ' + (reg ? 'type="email"' : 'type="text" autocapitalize="none" dir="ltr"') + ' required><br><br><label for="a3">كلمة المرور</label><input id="a3" name="password" type="password" required minlength="8" placeholder="8 أحرف على الأقل"><p id="m"></p><button class="blk lg">' + (reg ? 'إنشاء الحساب' : 'دخول') + '</button><p style="text-align:center"><a href="#/' + (reg ? 'login' : 'register') + '">' + (reg ? 'لدي حساب بالفعل' : 'إنشاء حساب جديد') + '</a></p></form>';
  }
  function track(o) {
    if (o.status === 'cancelled') return '<span class="pill p-bad">ملغي</span>';
    var order = ['new', 'processing', 'shipped', 'delivered'], i = order.indexOf(o.status);
    return '<div class="track">' + order.map(function (s, k) { return '<div class="' + (k <= i ? 'd' : '') + '">' + ST[s] + '</div>'; }).join('') + '</div>';
  }
  function orders() {
    Promise.all([S.user ? api('/orders') : [], S.my.length ? api('/orders/lookup', { method: 'POST', body: { orders: S.my } }) : []]).then(function (r) {
      var own = {}; r[0].forEach(function (o) { own[o.id] = 1; });
      var seen = {}, list = r[0].concat(r[1], S.found || []).filter(function (o) { return seen[o.id] ? false : (seen[o.id] = 1); }).sort(function (a, b) { return b.id - a.id; });
      var tok = {}; S.my.forEach(function (m) { tok[m.id] = m.token; });
      var pc = { paid: 'p-ok', review: 'p-gold', pending: 'p-new' };
      app.innerHTML = '<h2>طلباتي</h2><form class="panel" id="lk" style="margin-top:0"><b>تتبّع طلب برقمه</b><div class="row"><input name="oid" type="number" placeholder="رقم الطلب" required aria-label="رقم الطلب"><input name="phone" placeholder="رقم الموبايل المسجل في الطلب" required aria-label="رقم الموبايل"><button>بحث</button></div><p id="m" class="err"></p></form>' +
        (list.length ? list.map(function (o) {
          return '<div class="panel"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>طلب <bdi dir="ltr">#' + o.id + '</bdi></b><span><span class="pill ' + pc[o.payment_status] + '">' + PS[o.payment_status] + '</span> <span class="mut">' + PM[o.payment_method] + '</span></span></div><div class="mut">' + esc(o.local_at || o.created_at) + ' — ' + esc(o.governorate) + '</div>' + track(o) +
            o.items.map(function (i) { return '<div class="it"><span>' + esc(i.name) + (i.color ? ' — ' + esc(i.color) : '') + '</span><span>' + i.qty + ' × ' + egp(i.price_cents) + '</span></div>'; }).join('') +
            '<div class="tot"><span>الإجمالي</span><span>' + egp(o.total_cents) + '</span></div>' + (o.status === 'cancelled' ? '' : (tok[o.id] || own[o.id] ? payBox(o, tok[o.id]) : (o.payment_method === 'cod' ? payBox(o) : '<p class="mut">لتأكيد التحويل تواصل معنا على واتساب.</p>'))) + '<div>' + waOrderBtn(o, 'أرسل تفاصيل الطلب على واتساب') + '</div></div>';
        }).join('') : '<div class="panel">لا توجد طلبات على هذا الجهاز أو الحساب بعد.</div>');
    });
  }

  // ---------- Admin ----------
  var TABS = { home: 'نظرة عامة', products: 'المنتجات', colors: 'الألوان', orders: 'الطلبات', projects: 'صور العملاء', reports: 'التقارير', audit: 'سجل التعديلات', settings: 'الإعدادات', users: 'الحسابات' };
  var PERM_L = { orders: 'الطلبات (عرض وتغيير الحالة والدفع)', orders_delete: 'حذف الطلبات الملغاة', products: 'المنتجات والأسعار', colors: 'الألوان', reports: 'التقارير', audit: 'سجل التعديلات', settings: 'الإعدادات والنسخ الاحتياطي' };
  function can(p) { return !!S.user && (S.user.role === 'admin' || (S.user.perms || []).indexOf(p) > -1); }
  function tabOk(k) { return k === 'home' || (k === 'users' ? S.user && S.user.role === 'admin' : can(k)); }
  var TAB_IC = { users: 'user', home: 'grid', products: 'box', colors: 'palette', orders: 'list', projects: 'palette', reports: 'chart', audit: 'clock', settings: 'gear' };
  // دول المعاينة: مصر = العرض الطبيعي، والباقي بيعرض الموقع كزائر من البلد دي (عملة + لغة + أسعار)
  var PVL = [['', 'طبيعي (حسب البلد)'], ['SA', 'السعودية'], ['AE', 'الإمارات'], ['KW', 'الكويت'], ['QA', 'قطر'], ['BH', 'البحرين'], ['OM', 'عمان'], ['JO', 'الأردن'], ['LB', 'لبنان'], ['IQ', 'العراق'], ['MA', 'المغرب'], ['DZ', 'الجزائر'], ['TN', 'تونس'], ['LY', 'ليبيا'], ['SD', 'السودان'], ['TR', 'تركيا'], ['US', 'الولايات المتحدة'], ['GB', 'المملكة المتحدة'], ['DE', 'ألمانيا'], ['FR', 'فرنسا'], ['ES', 'إسبانيا'], ['IT', 'إيطاليا'], ['NL', 'هولندا'], ['SE', 'السويد'], ['CH', 'سويسرا'], ['IN', 'الهند'], ['PK', 'باكستان'], ['CN', 'الصين'], ['JP', 'اليابان'], ['RU', 'روسيا'], ['BR', 'البرازيل'], ['CA', 'كندا'], ['AU', 'أستراليا'], ['ZA', 'جنوب أفريقيا'], ['NG', 'نيجيريا'], ['KE', 'كينيا']];
  function pvName(c) { for (var i = 0; i < PVL.length; i++) if (PVL[i][0] === c) return PVL[i][1]; return c; }
  function pvBox() {
    if (!S.user || S.user.role !== 'admin') return '';
    var cur = (S.geo && S.geo.pv) || '';
    return '<div class="pvbox"><label>معاينة كزائر من</label><select id="pvsel">' + PVL.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === cur ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select>' + (cur ? '<button type="button" class="g sm" data-act="pvoff">رجوع للعرض الطبيعي</button>' : '') + '<small class="mut">بتتغير على متصفحك إنت بس، ومحدش تاني بيتأثر.</small></div>';
  }
  function side() { return Object.keys(TABS).filter(tabOk).map(function (k) { return '<button class="sl' + (S.A.tab === k ? ' on' : '') + '" data-act="tab" data-v="' + k + '">' + ic(TAB_IC[k]) + '<span>' + TABS[k] + '</span></button>'; }).join('') + pvBox(); }
  function pvSet(c) {
    api('/admin/preview', { method: 'POST', body: { country: c } }).then(function () { location.reload(); }).catch(function (x) { toast(x.message); });
  }
  function dlgOpen(title, html) {
    var el = $('#dlg');
    if (!el) {
      el = document.createElement('div'); el.id = 'dlg'; el.className = 'ov';
      el.innerHTML = '<div class="sheet dlgs"><div class="sh-head"><h3 id="dlgt" style="margin:0"></h3><button type="button" class="ib g" data-act="dlgx" aria-label="إغلاق">✕</button></div><div id="dlgb" class="dlgb"></div></div>';
      document.body.appendChild(el);
      el.addEventListener('click', function (e) { if (e.target === el) dlgClose(); });
    }
    $('#dlgt').textContent = title; $('#dlgb').innerHTML = html;
    el.hidden = false; document.documentElement.classList.add('lock');
  }
  function dlgClose() { var el = $('#dlg'); if (el) el.hidden = true; document.documentElement.classList.remove('lock'); }
  function orderById(id) { return (S.A.os || []).filter(function (x) { return x.id === Number(id); })[0]; }
  function oEditDlg(id) {
    var o = orderById(id); if (!o) return;
    var zs = (S.cfg.zones || []).map(function (z) { return z.name; });
    var optsOf = function (obj, cur) { return Object.keys(obj).map(function (k) { return '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + obj[k] + '</option>'; }).join(''); };
    var h = '<form id="oef">' +
      '<div class="row"><div><label>الاسم</label><input name="name" value="' + esc(o.name) + '" maxlength="80" required></div>' +
      '<div><label>الهاتف</label><input name="phone" value="' + esc(o.phone) + '" dir="ltr" maxlength="30" required></div></div>' +
      '<div class="row"><div><label>المحافظة</label><select name="governorate">' + zs.map(function (z) { return '<option' + (z === o.governorate ? ' selected' : '') + '>' + esc(z) + '</option>'; }).join('') + '</select></div>' +
      '<div><label>المنطقة</label><input name="area" value="' + esc(o.area || '') + '" maxlength="80"></div></div>' +
      '<label>العنوان</label><textarea name="address" maxlength="300" style="min-height:58px">' + esc(o.address || '') + '</textarea>' +
      '<div class="row"><div><label>حالة الطلب</label><select name="status">' + optsOf(ST, o.status) + '</select></div>' +
      '<div><label>حالة الدفع</label><select name="payment_status">' + optsOf(PS, o.payment_status) + '</select></div>' +
      '<div><label>رقم / مرجع الدفع</label><input name="payment_ref" value="' + esc(o.payment_ref || '') + '" dir="ltr" maxlength="100"></div></div>' +
      '<label>ملاحظات</label><input name="note" value="' + esc(o.note || '') + '" maxlength="300">' +
      '<h4 style="margin:14px 0 4px">الكميات</h4>' +
      o.items.map(function (i) { return '<div class="orow"><div>' + esc(i.name) + (i.color ? ' <span class="mut">[' + esc(i.color) + ']</span>' : '') + '<br><span class="mut">' + egp(i.price_cents) + ' للوحدة</span></div><div><input type="number" min="1" max="100000" name="q' + i.id + '" value="' + i.qty + '" dir="ltr"></div></div>'; }).join('') +
      '<div class="sum"><div class="tot"><span>الإجمالي الحالي</span><span>' + egp(o.total_cents) + '</span></div></div>' +
      '<div class="sbar"><button type="submit">حفظ التعديلات</button> <button type="button" class="g" data-act="dlgx">إلغاء</button></div></form>';
    dlgOpen('تعديل الطلب #' + o.id, h);
    $('#oef').addEventListener('submit', function (e) {
      e.preventDefault();
      var fd = new FormData(e.target);
      var body = { name: fd.get('name'), phone: fd.get('phone'), governorate: fd.get('governorate'), area: fd.get('area'), address: fd.get('address'), note: fd.get('note'), payment_ref: fd.get('payment_ref'), status: fd.get('status'), payment_status: fd.get('payment_status'), items: o.items.map(function (i) { return { id: i.id, qty: Number(fd.get('q' + i.id)) }; }) };
      api('/admin/orders/' + o.id, { method: 'PATCH', body: body }).then(function (r) {
        dlgClose(); toast(r.total_cents !== o.total_cents ? 'تم الحفظ — الإجمالي بقى ' + egp(r.total_cents) : 'تم حفظ التعديلات'); aOrders($('#abody'));
      }).catch(function (x) { toast(x.message); });
    });
  }
  function oDelDlg(id) {
    var o = orderById(id); if (!o) return;
    var h = '<p style="margin:0 0 6px">هتحذف <b>الطلب #' + o.id + '</b> — <b>' + esc(o.name) + '</b> <span class="mut" dir="ltr">' + esc(o.phone) + '</span></p>' +
      '<p class="mut" style="margin:0 0 10px">' + egp(o.total_cents) + ' · ' + (ST[o.status] || o.status) + ' · ' + (PS[o.payment_status] || o.payment_status) + ' · ' + esc(o.local_at || o.created_at || '') + '</p>' +
      '<p class="mut">الحذف نهائي. هيتكتب سطر في سجل التعديلات بكل بيانات الطلب قبل الحذف، والمخزون اللي الطلب خصمه هيرجع.</p>' +
      '<label>اكتب رقم الطلب <b>' + o.id + '</b> للتأكيد</label><input id="delc" inputmode="numeric" dir="ltr" autocomplete="off" style="max-width:160px">' +
      '<div class="sbar" style="margin-top:14px"><button type="button" id="delgo" class="danger" disabled>حذف الطلب نهائياً</button> <button type="button" class="g" data-act="dlgx">إلغاء</button></div>';
    dlgOpen('تأكيد الحذف', h);
    var inp = $('#delc'), go = $('#delgo');
    inp.addEventListener('input', function () { go.disabled = inp.value.trim() !== String(o.id); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !go.disabled) go.click(); });
    go.addEventListener('click', function () {
      if (inp.value.trim() !== String(o.id)) return;
      go.disabled = true;
      api('/admin/orders/' + o.id, { method: 'DELETE', body: { confirm: o.id } }).then(function () { dlgClose(); toast('تم حذف الطلب #' + o.id); aOrders($('#abody')); }).catch(function (x) { go.disabled = false; toast(x.message); });
    });
    inp.focus();
  }
  function adminView() {
    if (!S.user || (S.user.role !== 'admin' && S.user.role !== 'staff')) { location.hash = '#/'; return; }
    if (!tabOk(S.A.tab)) S.A.tab = 'home';
    var body = $('#abody');
    if (!body) { app.innerHTML = '<div class="adm"><aside class="side" id="side">' + side() + '</aside><section id="abody"></section></div>'; body = $('#abody'); } else $('#side').innerHTML = side();
    ({ home: aHome, products: aProducts, colors: aColors, orders: aOrders, projects: aProjects, reports: aReports, audit: aAudit, settings: aSettings, users: aUsers }[S.A.tab])(body);
  }
  function aHome(b) {
    api('/admin/stats').then(function (s) { S.A.stats = s; paintHome(b); })
      .catch(function (x) { b.innerHTML = '<div class="panel err">' + esc(x.message) + '</div>'; });
  }
  function deltaTag(cur, prev) {
    if (!prev) return '';
    var p = Math.round((cur - prev) / prev * 100);
    if (!p) return '<span class="delta flat">زي الفترة اللي فاتت</span>';
    return '<span class="delta ' + (p > 0 ? 'up' : 'down') + '">' + (p > 0 ? '▲' : '▼') + ' ' + Number(Math.abs(p)).toLocaleString('ar-EG') + '٪</span>';
  }
  function paintHome(b) {
    var s = S.A.stats; if (!s) return;
    var per = S.A.period === '14' ? '14' : 'month';
    var ser = (per === '14' ? s.series14 : s.series) || [];
    var tot = per === '14' ? s.series14Total : s.seriesTotal;
    var ords = per === '14' ? s.series14Orders : s.seriesOrders;
    var peak = 0, peakDay = null;
    ser.forEach(function (p) { if (p.tot > peak) { peak = p.tot; peakDay = p; } });
    var top = peak || 1;
    function cnt(n) { return Number(n || 0).toLocaleString('ar-EG'); }
    function cntV(n, unit) { var v = Number(n || 0); if (v) return cnt(v); return '<span class="zv">\u0660 ' + unit + '</span>'; }
    function dl(d) { var x = (d || '').slice(5, 10).split('-'); return Number(x[1]) + '/' + Number(x[0]); }
    function tm(t) { return (t || '').slice(11, 16); }
    var bars = ser.map(function (p) {
      var h = p.tot ? Math.max(6, Math.round(p.tot / top * 100)) : 0;
      return '<div class="bcol' + (peakDay && p.d === peakDay.d && p.tot ? ' peak' : '') + '" title="' + dl(p.d) + ' — ' + egp(p.tot) + ' (' + cnt(p.n) + ' طلب)">' +
        (h ? '<i style="height:' + h + '%"></i>' : '<i class="z"></i>') + '</div>';
    }).join('');
    var every = ser.length > 20 ? 5 : (ser.length > 12 ? 2 : 1);
    var axis = ser.map(function (p, i) { return '<span>' + ((ser.length - 1 - i) % every === 0 ? dl(p.d) : '') + '</span>'; }).join('');
    var mname = '';
    try { mname = new Date((s.monthLabel || '') + '-02').toLocaleDateString('ar-EG', { month: 'long' }); } catch (e) { mname = ''; }
    var unpaid = Math.max(0, (s.month || 0) - (s.collected || 0));
    var pct = s.month ? Math.min(100, Math.round(s.collected / s.month * 100)) : 0;
    var todayLbl = '';
    try { todayLbl = new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) { todayLbl = ''; }
    var low = s.low || [], recent = s.recent || [];
    var SP = { new: 'p-new', processing: 'p-gold', shipped: 'p-gold', delivered: 'p-ok', cancelled: 'p-bad' };
    b.innerHTML = '<div class="dash">' +
      '<div class="dhead"><div><span class="eyeb">لوحة برايت</span><h2>نظرة عامة</h2><p class="mut">' + esc(todayLbl) + ' — ملخص الطلبات والمبيعات</p></div>' +
      '<span class="dhint"><i></i>الطلبات الملغاة غير محسوبة</span></div>' +
      '<div class="dstats">' +
        '<div class="dcard stat hero"><span class="st-ic">' + ic('money') + '</span><span class="st-l">قيمة الطلبات · الشهر</span>' +
          '<div class="st-row"><b class="st-v">' + egp(s.month) + '</b>' + deltaTag(s.month, s.prevMonthTotal) + '</div>' +
          '<span class="st-s">' + cnt(s.ordersMonth) + ' طلب هذا الشهر</span>' + (s.prevMonthTotal ? '<span class="st-s">الشهر اللي فات ' + egp(s.prevMonthTotal) + '</span>' : '') + '</div>' +
        '<div class="dcard stat paid"><span class="st-ic">' + ic('check') + '</span><span class="st-l">المبالغ المحصّلة</span>' +
          '<div class="st-row"><b class="st-v">' + egp(s.collected) + '</b>' + deltaTag(s.collected, s.prevCollected) + '</div>' +
          '<div class="pbar" role="img" aria-label="نسبة المحصّل ' + pct + '٪"><i style="width:' + pct + '%"></i></div>' +
          '<span class="st-s">' + cnt(pct) + '٪ محصّل</span><span class="st-s">' + (unpaid ? 'الباقي ' + egp(unpaid) : 'كله اتحصّل') + '</span></div>' +
        '<div class="dcard stat"><span class="st-ic">' + ic('bell') + '</span><span class="st-l">طلبات جديدة</span><b class="st-v">' + cntV(s.newOrders, 'طلب') + '</b><span class="st-s">محتاجة تأكيد</span></div>' +
        '<div class="dcard stat"><span class="st-ic">' + ic('clock') + '</span><span class="st-l">تحويلات للمراجعة</span><b class="st-v">' + cntV(s.review, 'تحويل') + '</b><span class="st-s">بانتظار مراجعة الدفع</span></div>' +
      '</div>' +
      '<div class="drow">' +
        '<section class="dcard chart"><div class="ch-h"><div><b>حركة المبيعات</b><span class="mut">' + (per === '14' ? 'آخر ١٤ يوم' : esc(mname)) + '</span></div>' +
          '<div class="ptog"><button type="button" class="g sm' + (per === 'month' ? ' on' : '') + '" data-act="period" data-v="month">الشهر</button><button type="button" class="g sm' + (per === '14' ? ' on' : '') + '" data-act="period" data-v="14">١٤ يوم</button></div></div>' +
        '<div class="ch-bars" dir="ltr" style="--n:' + ser.length + '">' + bars + '</div><div class="ch-axis" dir="ltr" style="--n:' + ser.length + '">' + axis + '</div>' +
        '<div class="ch-f"><span>' + (peakDay ? 'أعلى يوم ' + dl(peakDay.d) + ' — ' + egp(peakDay.tot) : 'لا مبيعات في الفترة دي') + '</span><span>الإجمالي ' + egp(tot) + ' · ' + cnt(ords) + ' طلب</span></div></section>' +
        '<div class="dside">' +
          '<div class="dcard"><div class="ch-h"><div><b>مخزون منخفض</b></div><span class="chip">' + cnt(low.length) + '</span></div>' +
            (low.length ? low.slice(0, 5).map(function (p) { return '<div class="lrow"><span>' + esc(p.name) + '</span><b>' + cnt(p.stock) + '</b></div>'; }).join('') : '<p class="mut" style="margin:0">لا يوجد منتج منخفض المخزون.</p>') + '</div>' +
          '<div class="dcard"><div class="ch-h"><div><b>صور العملاء</b><span class="mut">بانتظار المراجعة</span></div><span class="chip">' + cnt(s.pendingPhotos) + '</span></div>' +
            '<p class="mut" style="margin:0 0 10px">' + (s.pendingPhotos ? 'فيه صور مستنية موافقتك قبل ما تظهر في المتجر.' : 'مفيش صور جديدة بانتظار المراجعة.') + '</p>' +
            (can('products') ? '<button type="button" class="g sm" data-act="tab" data-v="projects">راجع الصور</button>' : '') + '</div>' +
          (recent.length ? '<div class="dcard"><div class="ch-h"><div><b>آخر النشاط</b><span class="mut">آخر الطلبات</span></div><span class="chip">' + cnt(recent.length) + '</span></div>' +
            recent.map(function (o) {
              return '<div class="arow"><div class="a1"><b>#' + cnt(o.id) + '</b> <span>' + esc(o.name || 'عميل') + '</span></div>' +
                '<div class="a2"><span class="pill ' + (SP[o.status] || 'p-new') + '">' + (ST[o.status] || esc(o.status)) + '</span><b>' + egp(o.total_cents) + '</b></div>' +
                '<span class="at">' + dl(o.created_at) + ' · ' + tm(o.created_at) + '</span></div>';
            }).join('') +
            (can('orders') ? '<button type="button" class="g sm" data-act="tab" data-v="orders" style="margin-top:10px">كل الطلبات</button>' : '') + '</div>' : '') +
        '</div>' +
      '</div></div>';
  }
  function f(n, l, t, v, x) { return '<div><label>' + l + '</label><input name="' + n + '" type="' + (t || 'text') + '" ' + (x || '') + ' value="' + esc(v == null ? '' : v) + '"></div>'; }
  function renderPC() {
    var g = $('#pcg'); if (!g) return;
    g.innerHTML = S.colors.map(function (c) { var on = S.pc[c.id]; return '<div class="s' + (on ? ' on' : '') + '" data-act="pcol" data-id="' + c.id + '">' + (on ? '<em>✓</em>' : '') + '<i style="' + esc(cbg(c)) + '"></i>' + esc(c.code) + '<br>' + esc(c.name) + '</div>'; }).join('');
    $('#pcn').textContent = Object.keys(S.pc).filter(function (k) { return S.pc[k]; }).length + ' / ' + S.colors.length;
  }
  function aProducts(b) {
    Promise.all([api('/admin/products'), api('/colors')]).then(function (r) {
      S.products = r[0]; S.colors = r[1]; var e = S.edit && prod(S.edit) || {};
      if (S.edit && !S.pcInit) { S.pc = {}; (e.color_ids || []).forEach(function (c) { S.pc[c] = true; }); S.pcInit = true; }
      var imgs = (e.images || []).map(function (u) { var m = /^\/api\/img\/(\d+)$/.exec(u); return '<div><div class="th2" style="width:70px;height:70px;' + bg(u) + '"></div>' + (m ? '<button class="g sm" data-act="cover" data-id="' + m[1] + '">رئيسية</button><button class="g sm" data-act="delimg" data-id="' + m[1] + '">حذف</button>' : '<span class="mut">كتالوج</span>') + '</div>'; }).join('');
      b.innerHTML = '<form class="panel" id="pf"><h3>' + (e.id ? 'تعديل: ' + esc(e.name) : 'إضافة منتج') + '</h3><div class="row">' + f('name', 'الاسم', '', e.name, 'required') + f('name_en', 'الاسم بالإنجليزية', '', e.name_en) + f('category', 'القسم', '', e.category, 'required') + f('unit', 'الوحدة (علبة/كيلو/شلة)', '', e.unit) + '</div><div class="row">' +
        f('p_retail', 'سعر القطاعي ج.م', 'number', e.p_retail ? e.p_retail / 100 : '', 'required step="0.01" min="0.01"') + f('p_half', 'نصف جملة', 'number', e.p_half ? e.p_half / 100 : '', 'step="0.01" min="0.01"') + f('p_whole', 'جملة', 'number', e.p_whole ? e.p_whole / 100 : '', 'step="0.01" min="0.01"') + f('stock', 'المخزون (فارغ = غير محدود)', 'number', e.stock, 'min="0"') + '</div>' +
        '<div class="row">' + f('description', 'وصف قصير', '', e.description) + f('sort', 'الترتيب', 'number', e.sort || 0) + '</div><h4>المواصفات</h4><div class="row">' + SPECS.map(function (s) { return f(s[0], s[1], '', e[s[0]]); }).join('') + '</div>' +
        '<label><input type="checkbox" name="has_colors" style="width:auto" ' + (e.has_colors ? 'checked' : '') + '> للمنتج ألوان (يختار العميل من الألوان المحددة أدناه فقط)</label>' +
        '<div id="pcw" ' + (e.has_colors ? '' : 'hidden') + '><div class="row" style="align-items:center"><b>الألوان المتاحة: <span id="pcn"></span></b><button type="button" class="g sm" data-act="pcall">تحديد الكل</button><button type="button" class="g sm" data-act="pcnone">إلغاء الكل</button></div><div class="sw" id="pcg" style="max-height:220px"></div></div>' +
        (e.id ? '<h4>الصور</h4><div class="imgs">' + imgs + '</div><label>إضافة صورة (حتى 8)</label><input type="file" accept="image/*" data-act="imgadd" data-id="' + e.id + '">' : '<p class="mut">احفظ المنتج أولاً ثم أضف الصور.</p>') +
        '<p id="m"></p><button>حفظ</button> ' + (e.id ? '<button type="button" class="g" data-act="canceledit">إلغاء</button>' : '') + '</form>' +
        '<div class="panel"><h3>تعديل الأسعار بنسبة</h3><div class="row"><input id="pct" type="number" step="0.5" placeholder="مثال: 10 للزيادة أو -5 للتخفيض"><button data-act="bump">تطبيق على كل المنتجات</button></div><p class="mut">تُقرَّب الأسعار لأقرب جنيه وتُسجَّل في سجل التعديلات.</p></div>' +
        '<div class="panel scroll"><h3>المنتجات (عدّل السعر والمخزون مباشرة)</h3><table><tr><th></th><th>المنتج</th><th>قطاعي</th><th>نصف جملة</th><th>جملة</th><th>مخزون</th><th></th></tr>' + r[0].map(function (p) {
          var pi = function (k) { return '<td><input class="price-in" type="number" step="0.01" min="0.01" data-price="' + p.id + '" data-k="' + k + '" value="' + p[k] / 100 + '"></td>'; };
          return '<tr><td><div class="th2" style="' + bg(p.images[0]) + '"></div></td><td>' + esc(p.name) + (p.hidden ? ' <span class="tag">متوقف</span>' : '') + '</td>' + pi('p_retail') + pi('p_half') + pi('p_whole') + '<td><input class="price-in" type="number" min="0" placeholder="∞" data-stock="' + p.id + '" value="' + (p.stock == null ? '' : p.stock) + '"></td><td><button class="g sm" data-act="edit" data-id="' + p.id + '">تعديل</button> <button class="g sm" data-act="hide" data-id="' + p.id + '" data-v="' + (p.hidden ? 0 : 1) + '">' + (p.hidden ? 'تفعيل' : 'إيقاف') + '</button> <button class="g sm" data-act="del" data-id="' + p.id + '">حذف</button></td></tr>';
        }).join('') + '</table></div>';
      renderPC();
    });
  }
  function aColors(b) {
    Promise.all([api('/colors'), api('/admin/color-alerts').catch(function () { return []; })]).then(function (rs) {
      var cs = rs[0], al = rs[1]; S.colors = cs;
      var alp = '<div class="panel scroll"><h3>طلبات "أبلغني عند التوفر" (' + al.filter(function (x) { return !x.notified; }).length + ' منتظر)</h3>' + (al.length ? '<table><tr><th>اللون</th><th>العميل</th><th>الرصيد</th><th></th></tr>' + al.map(function (x) {
        var inS = x.stock === null || x.stock > 0;
        return '<tr><td><b>' + esc(x.code) + '</b><br><span class="mut">' + esc(x.product || '') + '</span></td><td>' + esc(x.name) + '<br><span class="mut" dir="ltr">' + esc(x.phone) + '</span><br><span class="mut">' + esc(x.created_at) + '</span></td><td>' + (x.notified ? '✅ تم الإخطار' : inS ? 'متوفر' : '<input type="number" min="0" placeholder="الرصيد" style="width:80px" id="cas' + x.id + '"> <button type="button" class="g sm" data-act="castock" data-id="' + x.id + '" data-c="' + x.color_id + '">توفر</button>') + '</td><td><button type="button" class="g sm" data-act="cadel" data-id="' + x.id + '">حذف</button></td></tr>';
      }).join('') + '</table>' : '<p class="mut">لا توجد طلبات.</p>') + '</div>';
      b.innerHTML = alp + '<form class="panel" id="cf"><h3>استيراد / تحديث الألوان</h3><p class="mut">سطر لكل لون: <b>الكود , الاسم , #لون</b> — مثال: 205, أزرق ملكي, #1f3a93. الكود الموجود يتم تحديثه.</p><textarea name="text" style="min-height:140px;direction:ltr" placeholder="205,أزرق ملكي,#1f3a93"></textarea><label><input type="checkbox" name="addToAll" style="width:auto" checked> إضافة الألوان الجديدة لكل المنتجات ذات الألوان (يمكن تخصيصها لاحقاً لكل منتج)</label><p id="m"></p><button>استيراد</button></form>' +
        '<div class="panel"><h3>كل الألوان (' + cs.length + ')</h3><div class="sw" style="max-height:none">' + cs.map(function (c) { return '<div class="s"><i style="' + esc(cbg(c)) + '"></i>' + esc(c.code) + '<br>' + esc(c.name) + '<br><button class="g sm" data-act="delcolor" data-id="' + c.id + '">حذف</button></div>'; }).join('') + '</div></div>';
    });
  }
  function sel(obj, cur, id, k) { return '<select data-ostat="' + id + '" data-k="' + k + '">' + Object.keys(obj).map(function (x) { return '<option value="' + x + '"' + (x === cur ? ' selected' : '') + '>' + obj[x] + '</option>'; }).join('') + '</select>'; }
  function opts(obj, cur, all) { return '<option value="">' + all + '</option>' + Object.keys(obj).map(function (x) { return '<option value="' + x + '"' + (x === cur ? ' selected' : '') + '>' + obj[x] + '</option>'; }).join(''); }
  function aOrders(b) {
    var F = S.A.f, zs = {}; S.cfg.zones.forEach(function (z) { zs[z.name] = z.name; });
    Promise.all([api('/admin/orders?' + qs(F)), api('/admin/notify-alerts').catch(function () { return []; })]).then(function (R) {
      var os = R[0], al = R[1] || [];
      S.A.os = os;
      var banner = al.length ? '<div class="panel nfail"><h3>⚠ إشعار تليجرام لطلب لم يوصل</h3>' + al.map(function (a) { return '<div class="nrow"><b>طلب #' + a.order_id + '</b> <span class="mut">' + esc(a.reason || '') + ' · ' + esc(a.at || '') + '</span></div>'; }).join('') + '<p style="margin:10px 0 0"><button type="button" class="g sm" data-act="nclear">تم الاطلاع</button></p></div>' : '';
      b.innerHTML = banner + '<form class="panel" id="of"><div class="flt"><div><label>من</label><input type="date" name="from" value="' + esc(F.from || '') + '"></div><div><label>إلى</label><input type="date" name="to" value="' + esc(F.to || '') + '"></div><div><label>المحافظة</label><select name="governorate">' + opts(zs, F.governorate, 'الكل') + '</select></div><div><label>حالة الطلب</label><select name="status">' + opts(ST, F.status, 'الكل') + '</select></div><div><label>حالة الدفع</label><select name="payment_status">' + opts(PS, F.payment_status, 'الكل') + '</select></div><div><label>طريقة الدفع</label><select name="payment_method">' + opts(PM, F.payment_method, 'الكل') + '</select></div><div><label>بحث (اسم/هاتف/رقم)</label><input name="q" value="' + esc(F.q || '') + '"></div><button>تطبيق</button><button type="button" class="g" data-act="oreset">مسح</button><button type="button" data-act="oxlsx" style="background:#15803d">تصدير Excel</button></div></form>' +
        '<div class="panel scroll"><h3>الطلبات (' + os.length + ')</h3>' + (can('orders_delete') && os.some(function (o) { return o.status === 'cancelled'; }) ? '<button type="button" class="g sm" data-act="opurge">🗑 حذف كل الطلبات الملغاة</button>' : '') + '<table><tr><th>#</th><th>العميل</th><th>الأصناف</th><th>الإجمالي</th><th>الدفع</th><th>الحالة</th></tr>' + os.map(function (o) {
          return '<tr><td>' + o.id + '<br><span class="mut">' + esc(o.local_at) + '</span><br><button type="button" class="g sm" data-act="oedit" data-id="' + o.id + '">تعديل</button></td><td>' + esc(o.name) + '<br><span class="mut">' + esc(o.phone) + '<br>' + esc(o.governorate) + (o.area ? ' / ' + esc(o.area) : '') + '<br>' + esc(o.address) + (o.note ? '<br>📝 ' + esc(o.note) : '') + '</span></td><td>' + o.items.map(function (i) { return esc(i.name) + (i.color ? ' [' + esc(i.color) + ']' : '') + ' ×' + i.qty; }).join('<br>') + '</td><td>' + egp(o.total_cents) + '</td><td>' + PM[o.payment_method] + '<br>' + sel(PS, o.payment_status, o.id, 'payment_status') + (o.payment_ref ? '<br><span class="mut">مرجع: ' + esc(o.payment_ref) + '</span>' : '') + '</td><td>' + sel(ST, o.status, o.id, 'status') + (can('orders_delete') && (S.user.role === 'admin' || o.status === 'cancelled') ? '<br><button type="button" class="g sm" data-act="odel" data-id="' + o.id + '">حذف الطلب</button>' : '') + '</td></tr>';
        }).join('') + '</table></div>';
    });
  }
  function aProjects(b) {
    var st = S.A.pst || 'pending';
    api('/admin/projects?status=' + st).then(function (rows) {
      var tabs = { pending: 'بانتظار المراجعة', approved: 'منشورة', rejected: 'مرفوضة' };
      b.innerHTML = '<form class="panel" id="pjf"><h3>أضف صورة من عندك</h3><p class="mut" style="margin:0 0 10px">الصورة بتظهر في صفحة المنتج فوراً.</p>' +
        '<div class="row"><div><label>المنتج (اختياري)</label><select name="product"><option value="">كل المنتجات / بدون منتج</option>' + (S.products || []).map(function (x) { return '<option value="' + x.id + '">' + esc(x.name) + '</option>'; }).join('') + '</select></div>' +
        '<div><label>الاسم اللي يظهر</label><input name="name" maxlength="60" value="' + esc((S.cfg && S.cfg.shop) || 'برايت') + '"></div></div>' +
        '<label>تعليق قصير (اختياري)</label><input name="caption" maxlength="200">' +
        '<label>الصورة</label><input type="file" name="file" accept="image/*" required>' +
        '<button type="submit" style="margin-top:10px">نشر الصورة</button><p id="pjm" class="mut"></p></form>' +
        '<div class="panel"><h3>صور العملاء</h3><div class="row">' + Object.keys(tabs).map(function (k) {
        return '<button type="button" class="g sm" data-act="pst" data-v="' + k + '"' + (k === st ? ' style="background:var(--brand);color:#fff"' : '') + '>' + tabs[k] + '</button>';
      }).join('') + '</div><p class="mut">الصور بتظهر للعملاء بعد الموافقة بس، وبتظهر باسم العميل الأول.</p></div>' +
        (rows.length ? rows.map(function (r) {
          return '<div class="panel"><div class="row" style="align-items:flex-start;gap:12px"><img src="/api/admin/project-img/' + r.id + '" alt="" style="width:120px;height:120px;object-fit:cover;border-radius:10px;border:1px solid var(--line)"><div style="flex:1;min-width:0"><b>#' + r.id + '</b> — ' + esc(r.name) + '<br><span class="mut" dir="ltr">' + esc(r.phone) + '</span><br><span class="mut">' + esc(r.created_at) + '</span>' + (r.caption ? '<br>' + esc(r.caption) : '') + '<div style="margin-top:8px">' +
            '<button type="button" class="g sm" data-act="papprove" data-id="' + r.id + '">✅ نشر</button> ' +
            '<button type="button" class="g sm" data-act="preject" data-id="' + r.id + '">✕ رفض</button> ' +
            '<button type="button" class="g sm" data-act="pdel" data-id="' + r.id + '">🗑 حذف</button></div></div></div></div>';
        }).join('') : '<div class="panel"><span class="mut">مفيش صور في القسم ده.</span></div>');
    });
  }
  function aUsers(b) {
    api('/admin/users').then(function (us) {
      var pk = Object.keys(PERM_L);
      b.innerHTML = '<form class="panel" id="uf"><h3>إضافة حساب موظف</h3><div class="row"><div><label>الاسم</label><input name="name" required></div><div><label>اسم المستخدم (إنجليزي)</label><input name="email" required autocomplete="off" autocapitalize="none" dir="ltr" pattern="[A-Za-z0-9._@\-]{3,60}"></div><div><label>كلمة المرور (8 أحرف على الأقل)</label><input name="password" type="text" minlength="8" required autocomplete="off"></div></div>' +
        '<label>الصلاحيات</label><div class="perms">' + pk.map(function (k) { return '<label class="pm"><input type="checkbox" name="perm_' + k + '" style="width:auto"' + (k === 'orders' ? ' checked' : '') + '> ' + PERM_L[k] + '</label>'; }).join('') + '</div><button>إنشاء الحساب</button><p id="m" class="err"></p></form>' +
        us.map(function (u) {
          var adm = u.role === 'admin';
          return '<div class="panel ucard"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>' + esc(u.name) + (adm ? ' <span class="pill p-ok">مدير</span>' : '') + (u.active ? '' : ' <span class="pill p-bad">معطّل</span>') + '</b><span class="mut" dir="ltr">' + esc(u.email) + '</span></div>' +
            (adm ? '<p class="mut">المدير لديه كل الصلاحيات.</p>' : '<div class="perms">' + pk.map(function (k) { return '<label class="pm"><input type="checkbox" data-uperm="' + u.id + '" data-k="' + k + '" style="width:auto"' + (u.perms.indexOf(k) > -1 ? ' checked' : '') + '> ' + PERM_L[k] + '</label>'; }).join('') + '</div>' +
              '<div class="row"><button type="button" class="g sm" data-act="utoggle" data-id="' + u.id + '" data-v="' + (u.active ? 0 : 1) + '">' + (u.active ? 'تعطيل الحساب' : 'تفعيل الحساب') + '</button><button type="button" class="g sm" data-act="upass" data-id="' + u.id + '">تغيير كلمة المرور</button><button type="button" class="g sm" data-act="udel" data-id="' + u.id + '">حذف الحساب</button></div>') + '</div>';
        }).join('');
    }).catch(function (x) { b.innerHTML = '<div class="panel err">' + esc(x.message) + '</div>'; });
  }
  function aReports(b) {
    var R = S.A.rep, BY = { product: 'حسب المنتج', customer: 'حسب العميل', day: 'حسب اليوم', governorate: 'حسب المحافظة' };
    api('/admin/reports?' + qs(R)).then(function (d) {
      var tot = d.rows.reduce(function (n, r) { return n + r.tot; }, 0);
      b.innerHTML = '<form class="panel" id="rf"><div class="flt"><div><label>التقرير</label><select name="by">' + Object.keys(BY).map(function (k) { return '<option value="' + k + '"' + (k === R.by ? ' selected' : '') + '>' + BY[k] + '</option>'; }).join('') + '</select></div><div><label>من</label><input type="date" name="from" value="' + esc(R.from || '') + '"></div><div><label>إلى</label><input type="date" name="to" value="' + esc(R.to || '') + '"></div><button>عرض</button><button type="button" data-act="rxlsx" style="background:#15803d">تصدير Excel</button></div><p class="mut">الطلبات الملغاة غير محسوبة.</p></form>' +
        '<div class="panel scroll"><table><tr><th>' + d.heads[1][0] + '</th><th>' + (d.heads[1][1] || '') + '</th><th>' + d.heads[2][0] + '</th><th>' + (d.heads[2][1] || '') + '</th><th>الإجمالي</th></tr>' + d.rows.map(function (r) { return '<tr><td>' + esc(r.k1) + '</td><td>' + esc(r.k2) + '</td><td>' + r.c1 + '</td><td>' + (d.heads[2][1] ? (R.by === 'day' ? egp(r.c2) : r.c2) : '') + '</td><td><b>' + egp(r.tot) + '</b></td></tr>'; }).join('') + '<tr><td colspan="4"><b>المجموع</b></td><td><b>' + egp(tot) + '</b></td></tr></table></div>';
    });
  }
  function aAudit(b) {
    var AC = { price: '💲 سعر', stock: '📦 مخزون', status: '⏸ حالة', create: '➕ إضافة', delete: '🗑 حذف' };
    api('/admin/audit?q=' + encodeURIComponent(S.A.aq)).then(function (rows) {
      b.innerHTML = '<div class="panel"><input id="aq" placeholder="ابحث باسم المنتج أو التفاصيل…" value="' + esc(S.A.aq) + '"></div><div class="panel scroll"><table><tr><th>الوقت</th><th>بواسطة</th><th>النوع</th><th>المنتج</th><th>التفاصيل</th></tr>' + rows.map(function (r) { return '<tr><td>' + esc(r.at) + '</td><td>' + esc(r.who) + '</td><td>' + (AC[r.action] || esc(r.action)) + '</td><td>' + esc(r.product) + '</td><td>' + esc(r.detail) + '</td></tr>'; }).join('') + '</table></div>';
    });
  }
  function aSettings(b) {
    api('/admin/settings').then(function (s) {
      S.qr = s.instapay_qr; var g = function (n, l, t) { return f(n, l, t, s[n]); };
      b.innerHTML = '<form class="panel" id="sf"><h3>إعدادات المتجر</h3><div class="row">' + g('shop_name', 'اسم المتجر') + g('half_min', 'بداية نصف الجملة (وحدة)', 'number') + g('whole_min', 'بداية الجملة (وحدة)', 'number') + '</div><div class="row">' + g('whatsapp_number', 'واتساب برايت (دولي: 2010xxxxxxxx)') + '</div>' +
        '<h3>الدفع</h3><div class="row">' + g('wallet_number', 'رقم المحفظة الإلكترونية') + g('wallet_name', 'اسم صاحب المحفظة') + '</div><div class="row">' + g('instapay_number', 'رقم إنستا باي') + g('instapay_handle', 'عنوان إنستا باي (name@instapay)') + g('instapay_link', 'رابط دفع إنستا باي (ipn.eg)') + '</div><div class="row"><div><label>QR إنستا باي (صورة)</label><input type="file" accept="image/*" data-act="qrfile"></div><img id="qrp" class="qr" style="max-width:120px;' + (s.instapay_qr ? '' : 'display:none') + '" src="' + esc(s.instapay_qr) + '"></div>' +
        '<h3>إشعارات الطلبات على تيليجرام</h3><p class="mut">أنشئ بوتاً من @BotFather وخذ التوكن، ثم أرسل له رسالة وخذ معرّف المحادثة (Chat ID) من @userinfobot، أو أضف البوت لجروب واستخدم معرّفه.</p><div class="row">' + g('telegram_token', 'Bot Token') + g('telegram_chat', 'Chat ID') + '</div><p id="m"></p><button>حفظ الإعدادات</button> <button type="button" class="g" data-act="tgtest">إرسال رسالة اختبار</button></form>' +
        '<div class="panel"><h3>نسخة احتياطية</h3><p class="mut">حمّل نسخة من قاعدة البيانات (طلبات، منتجات، حسابات) واحتفظ بها بعيداً عن السيرفر.</p><button data-act="backup" class="g">تنزيل نسخة احتياطية</button></div>';
    });
  }

  var closing = 0;
  function closeModal(fromPop) {
    var el = $('#modal'); if (el.hidden || closing) return;
    if (!fromPop && history.state && history.state.sheet) { history.back(); return; }
    closing = 1; el.classList.add('out');
    setTimeout(function () { el.hidden = true; el.classList.remove('out'); closing = 0; document.documentElement.classList.remove('lock'); }, 230);
  }
  window.addEventListener('popstate', function () { if (!(history.state && history.state.sheet)) closeModal(true); });
  var SCR = {};
  function route() {
    var r = location.hash.replace('#/', '').split('?')[0], pdeep = /^p\/(\d+)$/.exec(r);
    if (!location.hash.replace('#', '')) { var pm = /^\/(?:p|product)\/(\d+)\/?$/.exec(location.pathname); if (pm) pdeep = pm; }
    $('#modal').hidden = true; document.documentElement.classList.remove('lock'); closing = 0; app.className = r === 'admin' ? 'wide' : ''; document.documentElement.classList.toggle('adm-on', r === 'admin'); document.documentElement.classList.toggle('cart-on', r === 'cart');
    if (pdeep) { productPage(Number(pdeep[1])); }
    else {
      document.title = document.documentElement.lang === 'en' ? 'Bright Yarns' : 'برايت للخيوط · Bright Yarns';
      ({ '': shop, cart: cart, login: function () { login(false); }, register: function () { login(true); }, orders: orders, admin: adminView }[r] || shop)();
    }
    window.scrollTo(0, SCR[r] || 0); cartbar();
  }
  function img(file, max, cb) {
    var r = new FileReader(); r.onload = function () { var i = new Image(); i.onload = function () {
      var k = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = i.width * k; c.height = i.height * k;
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
      var q = 0.85, d = c.toDataURL('image/jpeg', q); while (d.length > 380000 && q > 0.4) { q -= 0.1; d = c.toDataURL('image/jpeg', q); } cb(d); }; i.src = r.result; }; r.readAsDataURL(file);
  }
  function reAdmin() { if (S.A.tab === 'products') aProducts($('#abody')); }


  // ---------- Lightbox ----------
  var Z = { items: [], i: 0 };
  function lbEl() {
    var el = document.getElementById('lb');
    if (!el) {
      el = document.createElement('div'); el.id = 'lb'; el.className = 'lb'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      el.innerHTML = '<button class="lbx" data-act="lbclose" aria-label="إغلاق">✕</button><button class="lbn lbp" data-act="lbprev" aria-label="السابق">‹</button><button class="lbn lbq" data-act="lbnext" aria-label="التالي">›</button><div class="lbs" id="lbs"><img id="lbimg" alt="" data-act="lbz"></div><div class="lbf" id="lbf"></div>';
      document.body.appendChild(el);
      var x0 = null; el.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
      el.addEventListener('touchend', function (e) { if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 60 && !$('#lbs').classList.contains('z')) lbGo(dx < 0 ? 1 : -1); }, { passive: true });
    }
    return el;
  }
  function lbOpen(items, i) { Z.items = items; Z.i = i; lbEl().hidden = false; document.body.classList.add('noscroll'); lbShow(); var b = document.querySelector('#lb .lbx'); if (b) b.focus(); }
  function lbClose() { var el = document.getElementById('lb'); if (el) el.hidden = true; document.body.classList.remove('noscroll'); }
  function lbGo(d) { if (!Z.items.length) return; Z.i = (Z.i + d + Z.items.length) % Z.items.length; $('#lbs').classList.remove('z'); lbShow(); }
  function lbShow() {
    var it = Z.items[Z.i]; if (!it) return;
    var im = $('#lbimg'); if (im.getAttribute('src') !== it.src) im.src = it.src; im.alt = it.title || '';
    var multi = Z.items.length > 1; document.querySelectorAll('#lb .lbn').forEach(function (b) { b.hidden = !multi; });
    var h = '<div class="lbt"><b>' + esc(it.title || '') + '</b><span class="mut">' + (Z.i + 1) + ' / ' + Z.items.length + '</span></div>';
    if (it.id) { var n = (M.sel[it.id] || 0); h += '<div class="lba"><span class="step"><button class="g sm" data-act="lbdec" data-id="' + it.id + '" aria-label="إنقاص">−</button><b class="lbq">' + n + '</b><button class="sm" data-act="lbinc" data-id="' + it.id + '" aria-label="زيادة">+</button></span></div>'; }
    $('#lbf').innerHTML = h;
  }
  function zoomColor(id) {
    var ids = (M.vis && M.vis.indexOf(Number(id)) > -1) ? M.vis : [Number(id)];
    var items = ids.map(function (cid) { var c = color(cid); return { src: c && c.img || '', title: cl(c), id: cid }; }).filter(function (x) { return x.src; });
    var i = items.map(function (x) { return x.id; }).indexOf(Number(id));
    if (i < 0) { setSel(id, (M.sel[id] || 0) + 1); return; }
    lbOpen(items, i);
  }
  function zoomProduct() {
    if (M.p.has_colors) { var hc = heroId(M.p); if (hc) { zoomColor(hc); return; } }
    var items = M.p.images.map(function (u) { return { src: u, title: M.p.name }; }); if (!items.length) return;
    var cur = ($('#gm').style.backgroundImage || '').replace(/^url\(["']?|["']?\)$/g, ''), i = 0;
    items.forEach(function (x, k) { if (cur.indexOf(x.src) > -1 && x.src) i = k; });
    lbOpen(items, i);
  }
  document.addEventListener('keydown', function (e) {
    var el = document.getElementById('lb'); if (!el || el.hidden) return;
    if (e.key === 'Escape') { lbClose(); e.stopPropagation(); } else if (e.key === 'ArrowLeft') lbGo(document.documentElement.dir === 'rtl' ? 1 : -1); else if (e.key === 'ArrowRight') lbGo(document.documentElement.dir === 'rtl' ? -1 : 1);
  }, true);
  document.addEventListener('click', function (e) { if (e.target && e.target.id === 'lb') lbClose(); });
  // ---------- Theme / language ----------
  function setTheme(t) { document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem('theme', t); } catch (x) {} var m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'dark' ? '#12141b' : '#faf8f5'; }
  document.addEventListener('click', function (e) {
    if (e.target.closest('#theme')) setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    else if (e.target.closest('#lang')) { try { var nl = document.documentElement.lang === 'en' ? 'ar' : 'en'; localStorage.setItem('lang', nl); document.cookie = 'bg_lang=' + nl + '; path=/; max-age=31536000; SameSite=Lax'; } catch (x) {} location.reload(); }
  });
  // ---------- Events ----------
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]'); if (!t || t.tagName === 'INPUT') return;
    var a = t.dataset.act, id = t.dataset.id, k = t.dataset.k;
    if (a === 'logout') logout();
    else if (a === 'share') { toggleShare(); }
    else if (a === 'shnative') { nativeShare(M && M.p); }
    else if (a === 'shcopy') { copyShare(M && M.p); }
    else if (a === 'sharecopy') { var su = shareUrl(M.p); (navigator.clipboard ? navigator.clipboard.writeText(su) : Promise.reject()).then(function () { toast('تم نسخ لينك المنتج'); }, function () { toast(su); }); }
    else if (a === 'projopen') { var pj = $('#pj'); if (pj) { pj.hidden = false; pj.innerHTML = projForm(); var pn = $('#pjn'); if (pn && S.user) pn.value = S.user.name || ''; } }
    else if (a === 'projsub') {
      var nm = ($('#pjn') || {}).value || '', ph = ($('#pjp') || {}).value || '', cp = ($('#pjc') || {}).value || '';
      var ok = $('#pjok') && $('#pjok').checked, fl = ($('#pji') || {}).files, pm = $('#pjm');
      if (nm.trim().length < 2) { if (pm) { pm.className = 'err'; pm.textContent = 'اكتب اسمك'; } return; }
      if (!/^01\d{9}$|^\+?\d{10,15}$/.test(ph.replace(/[\s\-()]/g, ''))) { if (pm) { pm.className = 'err'; pm.textContent = 'رقم الموبايل غير صحيح'; } return; }
      if (!ok) { if (pm) { pm.className = 'err'; pm.textContent = 'لازم توافق على نشر الصورة'; } return; }
      if (!fl || !fl[0]) { if (pm) { pm.className = 'err'; pm.textContent = 'اختار صورة'; } return; }
      if (pm) { pm.className = 'mut'; pm.textContent = 'بنرفع الصورة…'; }
      img(fl[0], 1200, function (d) {
        var cid = Object.keys(M.sel)[0];
        api('/projects', { method: 'POST', body: { name: nm, phone: ph, caption: cp, consent: true, data: d, product: M.p.id, color: cid ? Number(cid) : null } })
          .then(function () { var pj2 = $('#pj'); if (pj2) pj2.innerHTML = '<div class="panel" style="margin:10px 0 0"><b>وصلتنا صورتك ✓</b><p class="mut" style="margin:6px 0 0">هنراجعها وننشرها بعد الموافقة، وهنكلمك لو محتاجين حاجة.</p></div>'; })
          .catch(function (x) { if (pm) { pm.className = 'err'; pm.textContent = x.message || 'حصل خطأ'; } });
      });
    }
    else if (a === 'tile') { var sy2 = window.scrollY; S.cat = t.dataset.v; shop(); window.scrollTo(0, sy2); var on = document.querySelector('.tile.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' }); }
    else if (a === 'cfilter') { var sy3 = window.scrollY; S.colorF = S.colorF === Number(id) ? null : Number(id); shop(); window.scrollTo(0, sy3); }
    else if (a === 'clear') { S.cat = ''; S.colorF = null; $('#q').value = ''; shop(); }
    else if (a === 'goto') { var ge = document.getElementById(t.dataset.v); if (ge) ge.scrollIntoView(); }
    else if (a === 'waord') { var wo = S.oc && S.oc[id]; if (wo) { if (S.refs && S.refs[id] && wo.payment_status === 'pending') { wo.payment_status = 'review'; wo.payment_ref = S.refs[id]; } window.open('https://wa.me/' + S.cfg.whatsapp + '?text=' + encodeURIComponent(waOrderText(wo)), '_blank'); } }
    else if (a === 'pst') { S.A.pst = t.dataset.v; aProjects($('#abody')); }
    else if (a === 'papprove' || a === 'preject') { api('/admin/projects/' + id, { method: 'PATCH', body: { status: a === 'papprove' ? 'approved' : 'rejected' } }).then(function () { toast(a === 'papprove' ? 'تم النشر' : 'تم الرفض'); aProjects($('#abody')); }).catch(function (x) { toast(x.message); }); }
    else if (a === 'pdel') { if (confirm('حذف الصورة نهائياً؟')) api('/admin/projects/' + id, { method: 'DELETE' }).then(function () { toast('تم الحذف'); aProjects($('#abody')); }).catch(function (x) { toast(x.message); }); }
    else if (a === 'odel') oDelDlg(id);
    else if (a === 'oedit') oEditDlg(id);
    else if (a === 'dlgx') dlgClose();
    else if (a === 'pvoff') pvSet('');
    else if (a === 'nclear') api('/admin/notify-alerts/seen', { method: 'POST', body: {} }).then(function () { aOrders($('#abody')); }).catch(function (x) { toast(x.message); });
    else if (a === 'opurge') { if (confirm('حذف كل الطلبات الملغاة نهائياً؟ لا يمكن التراجع.')) api('/admin/orders/purge-cancelled', { method: 'POST', body: {} }).then(function (r) { toast('تم حذف ' + r.deleted + ' طلب'); aOrders($('#abody')); }).catch(function (x) { toast(x.message); }); }
    else if (a === 'utoggle') api('/admin/users/' + id, { method: 'PATCH', body: { active: t.dataset.v === '1' } }).then(function () { aUsers($('#abody')); }).catch(function (x) { toast(x.message); });
    else if (a === 'upass') { var np = prompt('كلمة المرور الجديدة (8 أحرف على الأقل)'); if (np) api('/admin/users/' + id, { method: 'PATCH', body: { password: np } }).then(function () { toast('تم تغيير كلمة المرور'); }).catch(function (x) { toast(x.message); }); }
    else if (a === 'udel') { if (confirm('حذف هذا الحساب؟')) api('/admin/users/' + id, { method: 'DELETE' }).then(function () { toast('تم حذف الحساب'); aUsers($('#abody')); }).catch(function (x) { toast(x.message); }); }
    else if (a === 'cdel') { delete S.cart[k]; saveCart(); cart(); }
    else if (a === 'rmprod') { Object.keys(S.cart).forEach(function (key) { if (key.split(':')[0] === id) delete S.cart[key]; }); saveCart(); cart(); }
    else if (a === 'open') openProduct(id);
    else if (a === 'close') closeModal();
    else if (a === 'gal') { $('#gm').style.backgroundImage = "url('" + M.p.images[t.dataset.i] + "')"; document.querySelectorAll('.gal .th').forEach(function (x) { x.classList.toggle('on', x === t); }); }
    else if (a === 'pick') { if (!(M.sel[id] > 0)) setSel(id, 1); }
    else if (a === 'zoomc') zoomColor(id);
    else if (a === 'zc') { var zc = color(id); if (zc && zc.img) { M = M || { sel: {} }; lbOpen([{ src: zc.img, title: cl(zc) }], 0); } }
    else if (a === 'zoomimg') zoomProduct();
    else if (a === 'lbclose') lbClose();
    else if (a === 'lbprev') lbGo(-1);
    else if (a === 'lbnext') lbGo(1);
    else if (a === 'lbz') $('#lbs').classList.toggle('z');
    else if (a === 'lbinc') { setSel(id, (M.sel[id] || 0) + 1); lbShow(); }
    else if (a === 'lbdec') { setSel(id, (M.sel[id] || 0) - 1); lbShow(); }
    else if (a === 'minc') setSel(k, (M.sel[k] || 0) + 1);
    else if (a === 'mdec') setSel(k, (M.sel[k] || 0) - 1);
    else if (a === 'addcart') {
      Object.keys(S.cart).forEach(function (key) { if (Number(key.split(':')[0]) === M.p.id) delete S.cart[key]; });
      Object.keys(M.sel).forEach(function (c) { S.cart[M.p.id + ':' + c] = M.sel[c]; });
      saveCart(); closeModal(); toast('تمت الإضافة إلى السلة'); var cb = $('#cnt'); if (cb) cb.classList.add('bump');
    }
    else if (a === 'cinc' || a === 'cdec') { S.cart[k] = capCart(k, (S.cart[k] || 0) + (a === 'cinc' ? 1 : -1)); if (S.cart[k] <= 0) delete S.cart[k]; saveCart(); cart(); }
    else if (a === 'copy') { (navigator.clipboard ? navigator.clipboard.writeText(t.dataset.v) : Promise.reject()).then(function () { toast('تم النسخ'); }, function () { toast(t.dataset.v); }); }
    else if (a === 'tab') { S.A.tab = t.dataset.v; adminView(); }
    else if (a === 'period') { S.A.period = t.dataset.v; paintHome($('#abody')); }
    else if (a === 'edit') { S.edit = Number(id); S.pcInit = false; aProducts($('#abody')); window.scrollTo(0, 0); }
    else if (a === 'canceledit') { S.edit = null; S.pcInit = false; aProducts($('#abody')); }
    else if (a === 'hide') api('/admin/products/' + id + '/hidden', { method: 'PATCH', body: { hidden: t.dataset.v === '1' } }).then(function () { toast(t.dataset.v === '1' ? 'تم إيقاف المنتج مؤقتاً' : 'تم تفعيل المنتج'); reAdmin(); });
    else if (a === 'del' && confirm('حذف المنتج؟ (يمكنك بدلاً من ذلك إيقافه مؤقتاً)')) api('/admin/products/' + id, { method: 'DELETE' }).then(reAdmin);
    else if (a === 'castock') { var cv = $('#cas' + id); api('/admin/colors/' + t.dataset.c + '/stock', { method: 'PATCH', body: { stock: cv ? cv.value : '' } }).then(function () { toast('تم تحديث الرصيد وإشعار تيليجرام'); aColors($('#abody')); }).catch(function (x) { toast(x.message || 'خطأ'); }); }
    else if (a === 'cadel') api('/admin/color-alerts/' + id, { method: 'DELETE' }).then(function () { aColors($('#abody')); });
    else if (a === 'delcolor') api('/admin/colors/' + id, { method: 'DELETE' }).then(function () { aColors($('#abody')); });
    else if (a === 'pcol') { S.pc[id] = !S.pc[id]; renderPC(); }
    else if (a === 'pcall') { S.colors.forEach(function (c) { S.pc[c.id] = true; }); renderPC(); }
    else if (a === 'pcnone') { S.pc = {}; renderPC(); }
    else if (a === 'cover') api('/admin/images/' + id + '/cover', { method: 'POST' }).then(reAdmin);
    else if (a === 'delimg' && confirm('حذف الصورة؟')) api('/admin/images/' + id, { method: 'DELETE' }).then(reAdmin);
    else if (a === 'bump') { var p = Number($('#pct').value); if (p && confirm('تغيير كل الأسعار بنسبة ' + p + '% ؟')) api('/admin/prices/bump', { method: 'POST', body: { percent: p } }).then(function () { toast('تم تعديل الأسعار'); reAdmin(); }).catch(function (x) { toast(x.message); }); }
    else if (a === 'oreset') { S.A.f = {}; aOrders($('#abody')); }
    else if (a === 'oxlsx') download('/admin/orders?' + qs(Object.assign({}, S.A.f, { format: 'xlsx' })), 'orders.xlsx');
    else if (a === 'rxlsx') download('/admin/reports?' + qs(Object.assign({}, S.A.rep, { format: 'xlsx' })), 'report.xlsx');
    else if (a === 'backup') download('/admin/backup', 'bright-store-backup.db');
    else if (a === 'tgtest') api('/admin/telegram/test', { method: 'POST' }).then(function () { toast('تم الإرسال ✓'); }).catch(function (x) { toast(x.message); });
    else if (a === 'zapply') { var v = $('#zall').value; if (v !== '') document.querySelectorAll('[data-zone]').forEach(function (i) { i.value = v; }); }
  });
  document.addEventListener('change', function (e) {
    var t = e.target, a = t.dataset.act;
    if (t.name === 'governorate' && t.closest('#co')) coSummary();
    else if (a === 'mset') setSel(t.dataset.k, t.value);
    else if (a === 'cset') { var n = capCart(t.dataset.k, parseInt(t.value, 10) || 0); if (n > 0) S.cart[t.dataset.k] = n; else delete S.cart[t.dataset.k]; saveCart(); cart(); }
    else if (a === 'imgadd' && t.files[0]) img(t.files[0], 900, function (d) { api('/admin/products/' + t.dataset.id + '/images', { method: 'POST', body: { data: d } }).then(function () { toast('تمت إضافة الصورة ✓'); reAdmin(); }).catch(function (x) { toast(x.message); }); });
    else if (a === 'qrfile' && t.files[0]) img(t.files[0], 500, function (d) { S.qr = d; $('#qrp').src = d; $('#qrp').style.display = 'block'; });
    else if (t.dataset.uperm) { var uid = t.dataset.uperm, ps = Array.prototype.filter.call(document.querySelectorAll('[data-uperm="' + uid + '"]'), function (c) { return c.checked; }).map(function (c) { return c.dataset.k; }); api('/admin/users/' + uid, { method: 'PATCH', body: { perms: ps } }).then(function () { toast('تم حفظ الصلاحيات ✓'); }).catch(function (x) { toast(x.message); }); }
    else if (t.name === 'has_colors') $('#pcw').hidden = !t.checked;
    else if (t.dataset.price) { var row = t.closest('tr'), body = {}; row.querySelectorAll('[data-price]').forEach(function (i) { body[i.dataset.k] = i.value; });
      api('/admin/products/' + t.dataset.price + '/prices', { method: 'PATCH', body: body }).then(function () { toast('تم حفظ السعر ✓'); }).catch(function (x) { toast(x.message); }); }
    else if (t.dataset.stock) api('/admin/products/' + t.dataset.stock + '/stock', { method: 'PATCH', body: { stock: t.value } }).then(function () { toast('تم حفظ المخزون ✓'); }).catch(function (x) { toast(x.message); });
    else if (t.dataset.ostat) { var b = {}; b[t.dataset.k] = t.value; api('/admin/orders/' + t.dataset.ostat, { method: 'PATCH', body: b }).then(function () { toast('تم التحديث ✓'); }).catch(function (x) { toast(x.message); }); }
  });
  var aqT;
  document.addEventListener('input', function (e) {
    if (e.target.id === 'cq') { var v = e.target.value; clearTimeout(window.__cqT); window.__cqT = setTimeout(function () { M.q = v; mColors(); }, 130); }
    else if (e.target.id === 'aq') { S.A.aq = e.target.value; clearTimeout(aqT); aqT = setTimeout(function () { aAudit($('#abody')); $('#aq') && $('#aq').focus(); }, 400); }
  });
  document.addEventListener('submit', function (e) {
    e.preventDefault();
    var fm = e.target, d = Object.fromEntries(new FormData(fm)), btn = e.submitter || fm.querySelector('button'); if (btn) btn.disabled = true;
    var again = function () { if (btn) btn.disabled = false; }, bad = function (x) { msg(x.message); again(); };
    if (fm.id === 'au') api('/auth/' + (fm.dataset.reg === '1' ? 'register' : 'login'), { method: 'POST', body: d }).then(function (r) {
      S.token = r.token; S.user = r.user; localStorage.setItem('token', r.token); nav(); location.hash = '#/'; }).catch(bad);
    else if (fm.id === 'co') { var locAtOrder = abroad() ? localSub(groups()) : null; api('/orders', { method: 'POST', body: Object.assign({}, d, { items: Object.keys(S.cart).map(function (k) { var a = k.split(':'); return { id: Number(a[0]), color: Number(a[1]), qty: S.cart[k] }; }) }) }).then(function (r) {
      try { localStorage.removeItem('cust'); localStorage.removeItem('myorders'); } catch (e) { } S.my.unshift({ id: r.orderId, token: r.token }); S.my = S.my.slice(0, 20); try { sessionStorage.setItem('myorders', JSON.stringify(S.my)); } catch (e) { }
      S.cart = {}; saveCart(); done(r, d, locAtOrder); window.scrollTo(0, 0); }).catch(bad); }
    else if (fm.id === 'lk') api('/orders/lookup', { method: 'POST', body: { id: d.oid, phone: d.phone } }).then(function (r) {
      if (!r.length) { msg('لا يوجد طلب بهذه البيانات'); again(); return; }
      S.found = r; orders(); }).catch(bad);
    else if (fm.dataset.proof) api('/orders/' + fm.dataset.proof + '/proof', { method: 'POST', body: { ref: d.ref, token: fm.dataset.token } }).then(function () { S.refs = S.refs || {}; S.refs[fm.dataset.proof] = d.ref; toast('تم إرسال بيانات التحويل ✓'); route(); }).catch(function (x) { var m = $('#m' + fm.dataset.proof); if (m) { m.className = 'err'; m.textContent = x.message; } again(); });
    else if (fm.id === 'pf') { var cur = prod(S.edit) || {}; d.has_colors = fm.has_colors.checked; d.image_url = cur.image_url || '';
      api(S.edit ? '/admin/products/' + S.edit : '/admin/products', { method: S.edit ? 'PUT' : 'POST', body: d }).then(function (r) {
        var id = S.edit || r.id; return api('/admin/products/' + id + '/colors', { method: 'PUT', body: { ids: d.has_colors ? Object.keys(S.pc).filter(function (c) { return S.pc[c]; }) : [] } }).then(function () { return id; });
      }).then(function (id) { S.edit = id; S.pcInit = false; toast('تم الحفظ ✓'); aProducts($('#abody')); }).catch(bad); }
    else if (fm.id === 'cf') api('/admin/colors/bulk', { method: 'POST', body: { text: d.text, addToAll: !!d.addToAll } }).then(function (r) { toast('تم استيراد ' + r.imported + ' لون'); aColors($('#abody')); }).catch(bad);
    else if (fm.id === 'sf') { d.instapay_qr = S.qr || ''; api('/admin/settings', { method: 'PUT', body: d }).then(function () { toast('تم الحفظ ✓'); return api('/config').then(function (c) { S.cfg = c; }); }).then(again).catch(bad); }
    else if (fm.id === 'zf') api('/admin/zones', { method: 'PUT', body: { zones: Array.prototype.map.call(fm.querySelectorAll('[data-zone]'), function (i) { return { name: i.dataset.zone, fee: i.value, active: fm.querySelector('[data-zon="' + i.dataset.zone + '"]').checked }; }) } }).then(function () { toast('تم حفظ الشحن ✓'); return api('/config').then(function (c) { S.cfg = c; }); }).then(again).catch(function (x) { toast(x.message); again(); });
    else if (fm.id === 'uf') api('/admin/users', { method: 'POST', body: { name: d.name, email: d.email, password: d.password, perms: Object.keys(PERM_L).filter(function (k) { return d['perm_' + k]; }) } }).then(function () { toast('تم إنشاء الحساب ✓'); aUsers($('#abody')); }).catch(bad);
    else if (fm.id === 'pjf') {
      var pf = d.file, pmsg = $('#pjm');
      if (!pf || !pf.size) { if (pmsg) { pmsg.className = 'err'; pmsg.textContent = 'اختار صورة'; } again(); return; }
      if (pmsg) { pmsg.className = 'mut'; pmsg.textContent = 'بنرفع الصورة…'; }
      img(pf, 1200, function (dataUrl) {
        api('/admin/projects', { method: 'POST', body: { data: dataUrl, name: d.name, caption: d.caption, product: d.product ? Number(d.product) : null } })
          .then(function () { toast('تم نشر الصورة ✓'); S.A.pst = 'approved'; aProjects($('#abody')); })
          .catch(function (x) { if (pmsg) { pmsg.className = 'err'; pmsg.textContent = x.message || 'حصل خطأ'; } again(); });
      });
    }
    else if (fm.id === 'of') { S.A.f = d; aOrders($('#abody')); }
    else if (fm.id === 'rf') { S.A.rep = d; aReports($('#abody')); }
  });
  $('#q').addEventListener('input', function () { clearTimeout(window.__qT); window.__qT = setTimeout(function () { if (location.hash && location.hash !== '#/') location.hash = '#/'; else shop(); }, 180); });
  $('#modal').addEventListener('click', function (e) { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('click', function (e) { if (!e.target.closest || !e.target.closest('.share-wrap')) closeShare(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.act === 'open') openProduct(e.target.dataset.id); if (e.key === 'Escape') closeModal(); });
  window.addEventListener('hashchange', function () { tabOn(); app.classList.remove('pg'); void app.offsetWidth; app.classList.add('pg'); });
  window.addEventListener('hashchange', route);
  window.addEventListener('scroll', function () { SCR[location.hash.replace('#/', '').split('?')[0]] = window.scrollY; }, { passive: true });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(function () { });
  var shade = document.createElement('div'); shade.className = 'topshade'; shade.setAttribute('aria-hidden', 'true'); document.body.appendChild(shade);
  var dip = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); dip = e; if (localStorage.getItem('noinstall')) return;
    var b = document.createElement('div'); b.className = 'inst';
    b.innerHTML = '<span>ثبّت تطبيق برايت على موبايلك</span><button type="button" id="instgo">تثبيت</button><button type="button" class="g" id="instno" aria-label="إغلاق">✕</button>';
    document.body.appendChild(b);
    var setIH = function () { document.documentElement.style.setProperty('--insth', (b.isConnected ? b.offsetHeight + 12 : 0) + 'px'); };
    setIH(); setTimeout(setIH, 60);
    $('#instgo').onclick = function () { dip.prompt(); b.remove(); setIH(); };
    $('#instno').onclick = function () { localStorage.setItem('noinstall', '1'); b.remove(); setIH(); };
  });

  function pvBar(c) {
    var el = document.getElementById('pvbar');
    if (!el) { el = document.createElement('div'); el.id = 'pvbar'; el.className = 'pvbar'; document.body.insertBefore(el, document.body.firstChild); }
    el.innerHTML = '<span>معاينة كزائر من <b>' + esc(pvName(c)) + '</b> — الأسعار ' + esc((S.geo && S.geo.cur) || '') + '</span><button type="button" class="g sm" data-act="pvoff">رجوع للعرض الطبيعي</button>';
    el.hidden = false; document.body.classList.add('pvon');
  }
  // زر المعاينة في أدوات الهيدر (جنب اللغة والوضع الداكن) — يظهر للأدمن بس
  function pvButton() {
    var tb = $('.top .tools'); if (!tb) return;
    var b = tb.querySelector('#pvbtn'), on = !!(S.geo && S.geo.pv);
    if (!(S.user && S.user.role === 'admin')) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('button'); b.id = 'pvbtn'; b.type = 'button'; b.className = 'ib pvbtn';
      b.addEventListener('click', function () { if (S.geo && S.geo.pv) pvSet(''); else pvDlg(); });
      tb.insertBefore(b, tb.firstChild);
    }
    var en = (localStorage.getItem('lang') || 'ar') === 'en';
    var label = en ? (on ? 'Normal' : 'Preview') : (on ? 'طبيعي' : 'معاينة');
    b.className = 'ib pvbtn' + (on ? ' on' : '');
    b.setAttribute('aria-label', en ? (on ? 'Back to the normal view' : 'Preview as a visitor from a country') : (on ? 'رجوع للعرض الطبيعي' : 'معاينة كزائر من بلد'));
    b.title = b.getAttribute('aria-label');
    b.innerHTML = ic('globe') + '<span>' + label + '</span>';
  }
  function pvDlg() {
    var cur = (S.geo && S.geo.pv) || '';
    var en = (localStorage.getItem('lang') || 'ar') === 'en';
    dlgOpen(en ? 'Preview as a visitor' : 'معاينة كزائر', '<div class="pvbox" style="border:0;margin:0;padding:0"><label for="pvsel2">' + (en ? 'Show the store as a visitor from' : 'اعرض المتجر كزائر من بلد') + '</label><select id="pvsel2">' + PVL.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === cur ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select><small class="mut">' + (en ? 'This only changes your own browser; visitors never see it.' : 'العرض ده على متصفحك إنت بس، والزوار مش شايفينه.') + '</small><button type="button" class="g" data-act="dlgx" style="margin-top:10px;width:100%">' + (en ? 'Close' : 'إغلاق') + '</button></div>');
  }
  document.addEventListener('change', function (e) { if (e.target && /^pvsel/.test(e.target.id)) pvSet(e.target.value); });
  function footer() {
    var c = S.cfg; $('#foot').innerHTML = '<div class="ft"><div><img class="flogo" src="/img/logo.png" alt="Bright" width="70" height="79"><b style="color:#fff;font-size:17px">' + esc(c.shop) + '</b><p>مصنع مصري لخيوط القطن والبوليستر: كوتن بارليه، كروشيه، تطريز، مكرمية وخيوط حياكة. نبيع بالقطعة وبالجملة.</p></div><div><h4>تواصل معنا</h4>' + '<p>العنوان: المنطقة الصناعية الثالثة، السادس من أكتوبر، الجيزة، مصر</p>' + (c.whatsapp ? '<p>اتصال وواتساب: <bdi dir="ltr">0' + esc(String(c.whatsapp).slice(2)) + '</bdi></p><p class="fsoc"><a href="tel:+' + esc(c.whatsapp) + '">' + ic('phone') + '<span>اتصال</span></a><a target="_blank" rel="noopener" href="https://wa.me/' + esc(c.whatsapp) + '">' + ic('chat') + '<span>واتساب</span></a></p>' : '') + '<p class="fsoc"><a target="_blank" rel="noopener" href="' + IG + '">' + SI.ig + '<span>انستجرام</span></a><a target="_blank" rel="noopener" href="' + FB + '">' + SI.fb + '<span>فيسبوك</span></a></p><small>© ' + new Date().getFullYear() + ' ' + esc(c.shop) + '</small></div></div>';
  }
  app.innerHTML = '<div class="grid" aria-busy="true"><div class="loadwrap"><p class="loadmsg">جارٍ تحميل المتجر…</p></div>' + new Array(9).join('<div class="sk"></div>') + '</div>';
  var geoP = api('/geo').then(function (g) { S.geo = g || { eg: true }; if (g && g.pv) pvBar(g.pv); }).catch(function () { S.geo = { eg: true }; });
  Promise.all([
    api('/config').then(function (c) { S.cfg = c; $('#shopname').textContent = c.shop; document.title = document.documentElement.lang === 'en' ? 'Bright Yarns' : (c.shop + ' · Bright Yarns'); footer(); if (c.whatsapp) { var w = $('#wa'); w.href = 'https://wa.me/' + c.whatsapp; w.innerHTML = SI.wa; w.hidden = false; } }),
    geoP,
    geoP.then(function () { return api('/products' + (S.geo && S.geo.pv ? '?pv=' + Date.now() : '')); }).then(function (p) { S.products = p; window.BR = { products: p }; }), api('/colors').then(function (c) { S.colors = c; }),
    S.token ? api('/me').then(function (r) { S.user = r.user; }).catch(function () {}) : 0
  ]).then(function () { nav(); route(); }).catch(function (e) { app.textContent = 'تعذر تحميل المتجر: ' + e.message; });
})();
