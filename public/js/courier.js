// ==========================================================================
//  KURYER PANELI
// ==========================================================================
const C = { user: null, orders: [], seen: new Set(), audioCtx: null, timer: null };
const CST = { yangi: ['Yangi', 'badge-info'], tasdiqlangan: ['Tasdiqlangan', 'badge-info'], tayyorlanmoqda: ['Tayyorlanmoqda', 'badge-gold'], "yo'lda": ["Yo'lda", 'badge-gold'], yetkazildi: ['Yetkazildi', 'badge-ok'], bekor: ['Bekor', 'badge-danger'] };

async function crInit() {
  $$('.theme-toggle').forEach(b => b.innerHTML = icon(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon'));
  $('#cr-refresh').innerHTML = icon('refresh');
  $('#cr-logout').innerHTML = icon('logout');
  bindCr();
  if (state.token) {
    try { const r = await API.get('/auth/me'); if (r.user && (r.user.role === 'courier' || r.user.role === 'admin')) { C.user = r.user; return crEnter(); } } catch {}
  }
}
function bindCr() {
  $('#cr-login-form').onsubmit = async ev => {
    ev.preventDefault();
    const fd = Object.fromEntries(new FormData(ev.target).entries());
    const btn = ev.target.querySelector('button'); btn.disabled = true; btn.textContent = 'Kirilmoqda...';
    try {
      const r = await API.post('/auth/login', fd);
      if (r.user.role !== 'courier' && r.user.role !== 'admin') { toast('Bu hisob kuryer emas', 'err'); btn.disabled = false; btn.textContent = 'Kirish'; return; }
      setToken(r.token); C.user = r.user; initAudio(); crEnter();
    } catch (e) { toast(e.message, 'err'); btn.disabled = false; btn.textContent = 'Kirish'; }
  };
  document.addEventListener('click', e => {
    if (e.target.closest('.theme-toggle')) { toggleTheme(); return; }
    if (e.target.closest('#cr-refresh')) { loadCrOrders(); return; }
    if (e.target.closest('#cr-logout')) { API.post('/auth/logout').catch(() => {}); setToken(null); location.reload(); return; }
    const acc = e.target.closest('[data-accept]'); if (acc) return crAccept(+acc.dataset.accept);
    const dlv = e.target.closest('[data-deliver]'); if (dlv) return crDeliver(+dlv.dataset.deliver);
  });
}
function initAudio() {
  try { C.audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch {}
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
}
async function crEnter() {
  $('#cr-gate').classList.add('hidden'); $('#cr-app').classList.remove('hidden');
  $('#cr-name').textContent = C.user.name; $('#cr-av').textContent = (C.user.name || 'K')[0].toUpperCase();
  if (!C.audioCtx) initAudio();
  await loadCrOrders(true);
  C.timer = setInterval(() => loadCrOrders(), 12000);
}

async function loadCrOrders(first) {
  try {
    const [o, s] = await Promise.all([API.get('/courier/orders'), API.get('/courier/me')]);
    // yangi tayinlangan (qabul qilinmagan) buyurtmalarni aniqlash
    const pendingNow = o.orders.filter(x => !x.accepted && !['yetkazildi', 'bekor'].includes(x.status));
    if (!first) {
      const fresh = pendingNow.filter(x => !C.seen.has(x.id));
      if (fresh.length) notifyNewOrder(fresh[0]);
    }
    pendingNow.forEach(x => C.seen.add(x.id));
    C.orders = o.orders;
    renderCrStats(s.stats);
    renderCrOrders(pendingNow.map(x => x.id));
  } catch (e) { if (first) toast(e.message, 'err'); }
}
function renderCrStats(st) {
  $('#cr-stats').innerHTML = `
    <div class="cr-stat"><b style="color:var(--gold)">${st.pending}</b><span>Yangi (qabul kutmoqda)</span></div>
    <div class="cr-stat"><b style="color:var(--brand)">${st.active}</b><span>Yo'lda</span></div>
    <div class="cr-stat"><b style="color:var(--ok)">${st.delivered}</b><span>Yetkazilgan</span></div>`;
}
function renderCrOrders(newIds) {
  const box = $('#cr-orders');
  if (!C.orders.length) { box.innerHTML = `<div class="empty">${icon('truck')}<h3>Buyurtma yo'q</h3><p>Sizga hali buyurtma tayinlanmagan. Admin buyurtma tayinlaganda bu yerda paydo bo'ladi.</p></div>`; return; }
  box.innerHTML = C.orders.map(o => {
    const st = CST[o.status] || ['—', 'badge-muted'];
    const canAccept = !o.accepted && !['yetkazildi', 'bekor'].includes(o.status);
    const canDeliver = o.accepted && o.status === "yo'lda";
    const payLabel = { naqd: 'Naqd pul', karta: 'Plastik karta', click: 'Click', payme: 'Payme' }[o.payment_method] || o.payment_method;
    const deadline = o.eta_hours ? new Date(new Date(o.created_at).getTime() + o.eta_hours * 3600000) : null;
    const mapUrl = (o.lat && o.lng)
      ? `https://www.google.com/maps/dir/?api=1&destination=${o.lat},${o.lng}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.region + ' ' + o.address)}`;
    return `<div class="cr-order ${newIds.includes(o.id) ? 'newpulse' : ''}">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <h3>${esc(o.code)}</h3><span class="badge ${st[1]}">${st[0]}</span>
      </div>
      <div class="cr-line">${icon('user')} <b style="color:var(--text)">${esc(o.customer_name)}</b> <a href="tel:${esc(o.phone)}" style="margin-left:auto">${icon('phone')} Qo'ng'iroq</a></div>

      <div class="cr-loc">
        <div style="display:flex;gap:8px;align-items:flex-start">${icon('pin')} <div><b>Yetkazish manzili:</b><br>${esc(o.region)}, ${esc(o.address)}
          ${o.lat && o.lng ? `<div style="font-size:12px;color:var(--muted);margin-top:2px">GPS: ${o.lat}, ${o.lng}</div>` : '<div style="font-size:12px;color:var(--warn);margin-top:2px">Aniq GPS berilmagan — manzil bo\'yicha qidiring</div>'}</div></div>
        <a class="btn ${o.lat && o.lng ? 'btn-brand' : 'btn-soft'} btn-block btn-sm" href="${mapUrl}" target="_blank" style="margin-top:10px">${icon('pin')} ${o.lat && o.lng ? 'Navigatsiyani boshlash' : 'Manzilni xaritada qidirish'}</a>
      </div>

      <div class="cr-line">${icon('clock')} Buyurtma vaqti: <span style="color:var(--text)">${fmtDate(o.created_at)}</span></div>
      ${deadline ? `<div class="cr-line">${icon('truck')} Yetkazib berish muddati: <b style="color:var(--text)">${fmtDate(deadline.toISOString())}</b> (${o.eta_hours} soat)</div>` : ''}
      <div class="cr-line">${icon('card')} To'lov: <b style="color:var(--text)">${payLabel}</b> ${o.paid ? '<span class="badge badge-ok" style="margin-left:4px">To\'langan</span>' : '<span class="badge badge-gold" style="margin-left:4px">Naqd olinadi</span>'}</div>

      <div class="cr-items">
        <div style="font-size:12.5px;color:var(--muted);margin-bottom:6px">${icon('box')} Mahsulotlar (${o.items.length}):</div>
        ${o.items.map(i => `<div class="cr-item">
          <img src="${esc(i.image || phImg())}" onerror="this.src='${phImg()}'">
          <div class="cr-item-info"><b>${esc(i.name)}</b><span>${i.size ? "O'lcham: " + esc(i.size) + ' • ' : ''}${i.color ? 'Rang ' : ''}${i.qty} dona × ${money(i.price)}</span></div>
          <b style="white-space:nowrap">${money(i.price * i.qty)}</b>
        </div>`).join('')}
      </div>
      <div class="cr-line" style="justify-content:space-between;font-size:16px"><b style="color:var(--text)">Jami:</b> <b style="color:var(--text)">${money(o.total)}</b></div>

      <div class="cr-actions">
        ${canAccept ? `<button class="btn btn-brand btn-block btn-lg" data-accept="${o.id}">${icon('check-circle')} Qabul qildim</button>` : ''}
        ${canDeliver ? `<button class="btn btn-block btn-lg" data-deliver="${o.id}" style="background:var(--ok);color:#fff">${icon('check')} Yetkazib berdim</button>` : ''}
        ${o.status === 'yetkazildi' ? `<div class="badge badge-ok" style="padding:12px;width:100%;justify-content:center;font-size:14px">${icon('check-circle')} Yetkazib berildi ✓</div>` : ''}
        ${o.status === 'bekor' ? `<div class="badge badge-danger" style="padding:12px;width:100%;justify-content:center">Bekor qilingan</div>` : ''}
      </div>
    </div>`;
  }).join('');
}
function phImg() { return "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='70'%3E%3Crect width='60' height='70' fill='%23e9edf4'/%3E%3C/svg%3E"; }
async function crAccept(id) {
  try { const r = await API.post(`/courier/orders/${id}/accept`); toast('Buyurtma qabul qilindi — yo\'lga chiqing!', 'ok'); await loadCrOrders(); }
  catch (e) { toast(e.message, 'err'); }
}
async function crDeliver(id) {
  try { const r = await API.put(`/courier/orders/${id}/status`, { status: 'yetkazildi' }); toast('Ajoyib! Buyurtma yetkazildi ✓', 'ok'); await loadCrOrders(); }
  catch (e) { toast(e.message, 'err'); }
}

// ---- Bildirishnoma (ovoz + brauzer notification) ----
function beep() {
  if (!$('#notif-chk') || !$('#notif-chk').checked || !C.audioCtx) return;
  try {
    const ctx = C.audioCtx;
    if (ctx.state === 'suspended') ctx.resume();
    [0, 0.28].forEach(t => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination); o.type = 'sine'; o.frequency.value = 880;
      const s = ctx.currentTime + t;
      g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.35, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.24);
      o.start(s); o.stop(s + 0.25);
    });
  } catch {}
}
function notifyNewOrder(o) {
  beep();
  if ('vibrate' in navigator) navigator.vibrate([200, 100, 200]);
  toast('🔔 Yangi buyurtma: ' + o.code, 'info');
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('🛵 Yangi buyurtma tayinlandi!', { body: `${o.code} — ${o.customer_name}, ${o.region}. Summa: ${money(o.total)}`, tag: 'order-' + o.id });
    }
  } catch {}
}

crInit();
