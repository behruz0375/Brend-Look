// ==========================================================================
//  ADMIN PANEL — boshqaruv mantig'i
// ==========================================================================
const A = { user: null, products: [], categories: [], orders: [], users: [], designs: [], couriers: [], applications: [], reviews: [], settings: {}, section: 'dashboard', orderFilter: '', prodSearch: '', prodCat: 'all' };

const ANAV = [
  { id: 'dashboard', label: 'Boshqaruv paneli', icon: 'dashboard' },
  { id: 'products', label: 'Mahsulotlar', icon: 'box' },
  { id: 'categories', label: 'Kategoriyalar', icon: 'tag' },
  { id: 'orders', label: 'Buyurtmalar', icon: 'truck', badge: true },
  { id: 'couriers', label: 'Kuryerlar', icon: 'send' },
  { id: 'applications', label: 'Kuryer arizalari', icon: 'mail', badge2: true },
  { id: 'reviews', label: 'Sharhlar', icon: 'star' },
  { id: 'users', label: 'Foydalanuvchilar', icon: 'users' },
  { id: 'designs', label: 'Dizaynlar', icon: 'palette' },
  { id: 'settings', label: 'Sozlamalar', icon: 'settings' },
];
const STATUSES = ['yangi', 'tasdiqlangan', 'tayyorlanmoqda', "yo'lda", 'yetkazildi', 'bekor'];
const ST_LABEL = { yangi: 'Yangi', tasdiqlangan: 'Tasdiqlangan', tayyorlanmoqda: 'Tayyorlanmoqda', "yo'lda": "Yo'lda", yetkazildi: 'Yetkazildi', bekor: 'Bekor qilingan' };
const ST_BADGE = { yangi: 'badge-info', tasdiqlangan: 'badge-info', tayyorlanmoqda: 'badge-gold', "yo'lda": 'badge-gold', yetkazildi: 'badge-ok', bekor: 'badge-danger' };

// ---------------------------------------------------------------- INIT
async function adminInit() {
  $$('.theme-toggle-a span').forEach(s => s.parentElement.innerHTML = icon(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon') + ' Rejim');
  bindAdminEvents();
  if (state.token) {
    try { const r = await API.get('/auth/me'); if (r.user && r.user.role === 'admin') { A.user = r.user; return enterAdmin(); } } catch {}
  }
  showGate();
}
function showGate() { $('#admin-gate').classList.remove('hidden'); $('#admin-app').classList.add('hidden'); }
async function enterAdmin() {
  $('#admin-gate').classList.add('hidden'); $('#admin-app').classList.remove('hidden');
  $('#admin-name').textContent = A.user.name; $('#admin-av').textContent = (A.user.name || 'A')[0].toUpperCase();
  renderSideNav();
  try { const s = await API.get('/settings'); A.settings = s.settings; $('#side-store').textContent = (A.settings.store_name || '') + ' ' + (A.settings.store_suffix || ''); } catch {}
  await loadAll();
  switchSection('dashboard');
}
async function loadAll() {
  try {
    const [p, c, o, u, cr, ap, rv] = await Promise.all([
      API.get('/admin/products'), API.get('/categories'), API.get('/admin/orders'), API.get('/admin/users'),
      API.get('/admin/couriers'), API.get('/admin/courier-applications'), API.get('/admin/reviews'),
    ]);
    A.products = p.products; A.categories = c.categories; A.orders = o.orders; A.users = u.users;
    A.couriers = cr.couriers; A.applications = ap.applications; A.reviews = rv.reviews;
  } catch (e) { toast(e.message, 'err'); }
  renderSideNav();
}

// ---------------------------------------------------------------- NAV
function renderSideNav() {
  const newOrders = A.orders.filter(o => o.status === 'yangi').length;
  const pendingApps = A.applications.filter(a => a.status === 'pending').length;
  $('#side-nav').innerHTML = ANAV.map(n => {
    let badge = '';
    if (n.badge && newOrders) badge = `<span class="side-badge">${newOrders}</span>`;
    if (n.badge2 && pendingApps) badge = `<span class="side-badge">${pendingApps}</span>`;
    return `<button class="side-link ${n.id === A.section ? 'active' : ''}" data-sec="${n.id}">${icon(n.icon)} ${n.label}${badge}</button>`;
  }).join('');
}
function switchSection(id) {
  A.section = id;
  $$('.asection').forEach(s => s.classList.remove('active'));
  $('#as-' + id).classList.add('active');
  $('#page-title').textContent = (ANAV.find(n => n.id === id) || {}).label || '';
  renderSideNav();
  $('#sidebar').classList.remove('open');
  ({ dashboard: renderDashboard, products: renderProducts, categories: renderCategories, orders: renderOrders, couriers: renderCouriers, applications: renderApplications, reviews: renderReviews, users: renderUsers, designs: renderDesigns, settings: renderSettings }[id])();
}

// ---------------------------------------------------------------- DASHBOARD
async function renderDashboard() {
  const el = $('#as-dashboard');
  el.innerHTML = '<div class="stat-grid">' + '<div class="sk" style="height:120px"></div>'.repeat(4) + '</div>';
  let s; try { s = await API.get('/admin/stats'); } catch (e) { el.innerHTML = `<p>${e.message}</p>`; return; }
  const card = (cls, ic, val, lbl) => `<div class="stat-card ${cls}"><div class="si">${icon(ic)}</div><b>${val}</b><span>${lbl}</span></div>`;
  el.innerHTML = `
    <div class="stat-grid">
      ${card('c1', 'chart', money(s.revenue), 'Umumiy tushum')}
      ${card('c2', 'truck', s.orders, 'Buyurtmalar')}
      ${card('c3', 'users', s.users, 'Mijozlar')}
      ${card('c4', 'box', s.products, 'Mahsulotlar')}
    </div>
    <div class="stat-grid">
      ${card('c2', 'send', s.couriers || 0, 'Kuryerlar')}
      ${card('c3', 'star', (s.avgRating || 0) + ' / 5', s.reviews + ' ta sharh')}
      ${card('c1', 'mail', s.pendingApps || 0, 'Kutilayotgan arizalar')}
      ${card('c4', 'palette', s.designs || 0, 'Mijoz dizaynlari')}
    </div>
    <div class="two-col">
      <div class="card-panel">
        <h3>${icon('activity')} Buyurtmalar holati</h3>
        ${STATUSES.map(st => { const n = s.byStatus[st] || 0; const max = Math.max(1, ...Object.values(s.byStatus)); return `
          <div style="margin-bottom:12px">
            <div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:5px"><span>${ST_LABEL[st]}</span><b>${n}</b></div>
            <div style="height:8px;background:var(--surface-3);border-radius:20px;overflow:hidden"><div style="height:100%;width:${n / max * 100}%;background:var(--grad);border-radius:20px"></div></div>
          </div>`; }).join('')}
      </div>
      <div class="card-panel">
        <h3>${icon('star')} Ommabop mahsulotlar</h3>
        ${s.topProducts.map(p => `<div style="display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid var(--border);font-size:14px"><span>${esc(p.name)}</span><span class="badge badge-brand">${icon('like')} ${p.likes}</span></div>`).join('') || '<p style="color:var(--muted)">Ma\'lumot yo\'q</p>'}
        <h3 style="margin:20px 0 12px">${icon('alert')} Kam qolgan mahsulotlar</h3>
        ${s.lowStock.length ? s.lowStock.map(p => `<div style="display:flex;justify-content:space-between;padding:8px 0;font-size:14px"><span>${esc(p.name)}</span><span class="badge ${p.stock <= 5 ? 'badge-danger' : 'badge-gold'}">${p.stock} ta</span></div>`).join('') : '<p style="color:var(--muted);font-size:14px">Barcha mahsulotlar yetarli</p>'}
      </div>
    </div>
    <div class="card-panel">
      <h3>${icon('clock')} So'nggi buyurtmalar</h3>
      <div class="tbl-wrap" style="border:none">
        <table class="tbl"><thead><tr><th>Kod</th><th>Sana</th><th>Summa</th><th>Holat</th></tr></thead>
        <tbody>${s.recent.length ? s.recent.map(o => `<tr><td><b>${esc(o.code)}</b></td><td>${fmtDate(o.created_at)}</td><td>${money(o.total)}</td><td><span class="badge ${ST_BADGE[o.status]}">${ST_LABEL[o.status]}</span></td></tr>`).join('') : '<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:24px">Hali buyurtma yo\'q</td></tr>'}</tbody></table>
      </div>
    </div>`;
}

// ---------------------------------------------------------------- PRODUCTS
function renderProducts() {
  const el = $('#as-products');
  el.innerHTML = `
    <div class="section-title"><div><h2>Mahsulotlar</h2><p>Jami ${A.products.length} ta mahsulot</p></div>
      <button class="btn btn-brand" id="add-prod">${icon('plus')} Yangi mahsulot</button></div>
    <div class="toolbar">
      <div class="search grow" style="max-width:340px"><svg class="ico" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg><input id="prod-search" placeholder="Nomi bo'yicha qidirish..." value="${esc(A.prodSearch)}"></div>
      <select class="select" id="prod-cat"><option value="all">Barcha kategoriyalar</option>${A.categories.map(c => `<option value="${c.slug}" ${A.prodCat === c.slug ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    </div>
    <div id="prod-table"></div>`;
  $('#add-prod').onclick = () => openProductForm();
  $('#prod-search').oninput = e => { A.prodSearch = e.target.value; drawProdTable(); };
  $('#prod-cat').onchange = e => { A.prodCat = e.target.value; drawProdTable(); };
  drawProdTable();
}
function drawProdTable() {
  let list = A.products;
  if (A.prodCat !== 'all') list = list.filter(p => p.category === A.prodCat);
  if (A.prodSearch) list = list.filter(p => p.name.toLowerCase().includes(A.prodSearch.toLowerCase()));
  $('#prod-table').innerHTML = `<div class="tbl-wrap"><table class="tbl">
    <thead><tr><th>Mahsulot</th><th>Kategoriya</th><th>Narx</th><th>Ombor</th><th>Holat</th><th></th></tr></thead>
    <tbody>${list.length ? list.map(p => `<tr>
      <td><div class="prod-cell"><img src="${esc(p.image || phImg(p.name))}" onerror="this.src='${phImg(p.name)}'"><div><b>${esc(p.name)}</b>${p.badge ? ` <span class="badge badge-brand" style="font-size:10px">${esc(p.badge)}</span>` : ''}<br><span style="color:var(--faint);font-size:12px">ID: ${p.id}</span></div></div></td>
      <td>${esc(catName(p.category))}</td>
      <td><b>${money(p.price)}</b>${p.old_price > p.price ? `<br><s style="color:var(--faint);font-size:12px">${money(p.old_price)}</s>` : ''}</td>
      <td><span class="badge ${p.stock <= 10 ? 'badge-danger' : 'badge-muted'}">${p.stock} ta</span></td>
      <td><button class="badge ${p.active ? 'badge-ok' : 'badge-muted'}" data-toggle="${p.id}" style="cursor:pointer;border:none">${p.active ? 'Faol' : 'Yashirin'}</button></td>
      <td><div class="tbl-actions"><button class="icon-btn brand" data-edit="${p.id}">${icon('edit')}</button><button class="icon-btn danger" data-del="${p.id}">${icon('trash')}</button></div></td>
    </tr>`).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:30px">Mahsulot topilmadi</td></tr>'}</tbody></table></div>`;
  $$('#prod-table [data-edit]').forEach(b => b.onclick = () => openProductForm(+b.dataset.edit));
  $$('#prod-table [data-del]').forEach(b => b.onclick = () => deleteProduct(+b.dataset.del));
  $$('#prod-table [data-toggle]').forEach(b => b.onclick = () => toggleProduct(+b.dataset.toggle));
}
function catName(slug) { const c = A.categories.find(x => x.slug === slug); return c ? c.name : slug; }
function phImg(n) { return `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='72'%3E%3Crect width='60' height='72' fill='%23e9edf4'/%3E%3C/svg%3E`; }

function openProductForm(id) {
  const p = id ? A.products.find(x => x.id === id) : { name: '', description: '', price: '', old_price: '', category: A.categories[0]?.slug || '', image: '', sizes: ['S', 'M', 'L', 'XL'], colors: ['#111827'], stock: 100, badge: '', active: true };
  openAdminModal(id ? 'Mahsulotni tahrirlash' : 'Yangi mahsulot qo\'shish', `
    <form id="prod-form">
      <div class="form-row">
        <div class="field" style="grid-column:1/-1"><label>Nomi *</label><input class="input" name="name" value="${esc(p.name)}" required></div>
      </div>
      <div class="field"><label>Tavsif</label><textarea class="input" name="description" rows="2">${esc(p.description)}</textarea></div>
      <div class="form-row">
        <div class="field"><label>Narx (so'm) *</label><input class="input" name="price" type="number" value="${p.price}" required></div>
        <div class="field"><label>Eski narx (chegirma uchun)</label><input class="input" name="old_price" type="number" value="${p.old_price || ''}"></div>
      </div>
      <div class="form-row">
        <div class="field"><label>Kategoriya *</label><select class="input" name="category">${A.categories.map(c => `<option value="${c.slug}" ${p.category === c.slug ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Ombor (soni)</label><input class="input" name="stock" type="number" value="${p.stock}"></div>
      </div>
      <div class="field"><label>Belgi (Yangi / Chegirma / Hit ...)</label><input class="input" name="badge" value="${esc(p.badge)}"></div>
      <div class="field"><label>Rasm</label>
        <img class="img-preview" id="img-preview" src="${esc(p.image || '')}" style="${p.image ? 'display:block' : ''}">
        <div class="img-drop" id="img-drop">${icon('upload')} Rasm yuklash uchun bosing (yoki pastga URL kiriting)</div>
        <input type="file" id="img-file" accept="image/*" hidden>
        <input class="input" name="image" id="img-url" placeholder="https://... yoki yuklangan rasm" value="${esc(p.image)}" style="margin-top:8px">
      </div>
      <div class="field"><label>O'lchamlar</label>
        <div class="chip-input" id="size-chips">${p.sizes.map(s => tagChip(s)).join('')}<input id="size-add" placeholder="S, M, L... + Enter"></div>
      </div>
      <div class="field"><label>Ranglar</label>
        <div class="color-input-row" id="color-row">${p.colors.map(c => colorSwatchEdit(c)).join('')}
          <input type="color" id="color-pick" value="#6d5efc" style="width:44px;height:38px;border:none;border-radius:8px;cursor:pointer">
          <button type="button" class="btn btn-soft btn-sm" id="color-add">${icon('plus')} Rang</button>
        </div>
      </div>
      <label style="display:flex;align-items:center;gap:8px;margin:10px 0;font-weight:600;font-size:14px"><input type="checkbox" name="active" ${p.active ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--brand)"> Saytda ko'rsatilsin (faol)</label>
      <button class="btn btn-brand btn-block btn-lg" type="submit">${icon('save')} ${id ? 'Saqlash' : 'Qo\'shish'}</button>
    </form>`);

  // image upload
  $('#img-drop').onclick = () => $('#img-file').click();
  $('#img-file').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    $('#img-drop').textContent = 'Yuklanmoqda...';
    try { const url = await uploadFile(f); $('#img-url').value = url; $('#img-preview').src = url; $('#img-preview').style.display = 'block'; $('#img-drop').innerHTML = icon('check') + ' Yuklandi'; }
    catch (err) { toast(err.message, 'err'); $('#img-drop').innerHTML = icon('upload') + ' Qayta urinish'; }
  };
  $('#img-url').oninput = e => { const v = e.target.value; if (v) { $('#img-preview').src = v; $('#img-preview').style.display = 'block'; } };
  // size chips
  $('#size-add').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const v = e.target.value.trim().toUpperCase(); if (v) { e.target.insertAdjacentHTML('beforebegin', tagChip(v)); e.target.value = ''; wireChipRemoves(); } } };
  wireChipRemoves();
  // colors
  $('#color-add').onclick = () => { const c = $('#color-pick').value; $('#color-pick').insertAdjacentHTML('beforebegin', colorSwatchEdit(c)); wireColorRemoves(); };
  wireColorRemoves();

  $('#prod-form').onsubmit = async ev => {
    ev.preventDefault();
    const fd = Object.fromEntries(new FormData(ev.target).entries());
    fd.sizes = $$('#size-chips .tagchip').map(c => c.dataset.val);
    fd.colors = $$('#color-row .cse').map(c => c.dataset.val);
    fd.active = ev.target.active.checked;
    const btn = ev.target.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      if (id) await API.put('/products/' + id, fd); else await API.post('/products', fd);
      toast(id ? 'Saqlandi' : 'Mahsulot qo\'shildi', 'ok');
      closeAdminModal(); const r = await API.get('/admin/products'); A.products = r.products; drawProdTable();
    } catch (e) { toast(e.message, 'err'); btn.disabled = false; }
  };
}
function tagChip(v) { return `<span class="tagchip" data-val="${esc(v)}">${esc(v)} <b data-rm>×</b></span>`; }
function colorSwatchEdit(c) { return `<span class="cse" data-val="${esc(c)}" style="width:34px;height:34px;border-radius:9px;background:${esc(c)};border:2px solid var(--border);position:relative;cursor:pointer;display:inline-block" title="O'chirish"><b data-crm style="position:absolute;top:-6px;right:-6px;background:var(--danger);color:#fff;width:16px;height:16px;border-radius:50%;font-size:11px;display:grid;place-items:center;cursor:pointer">×</b></span>`; }
function wireChipRemoves() { $$('#size-chips [data-rm]').forEach(b => b.onclick = () => b.closest('.tagchip').remove()); }
function wireColorRemoves() { $$('#color-row [data-crm]').forEach(b => b.onclick = () => b.closest('.cse').remove()); }

async function uploadFile(file) {
  return new Promise((resolve, reject) => {
    if (file.size > 6 * 1024 * 1024) return reject(new Error('Rasm 6MB dan katta'));
    const rd = new FileReader();
    rd.onload = async () => { try { const r = await API.post('/upload', { data: rd.result }); resolve(r.url); } catch (e) { reject(e); } };
    rd.onerror = () => reject(new Error('Faylni o\'qib bo\'lmadi'));
    rd.readAsDataURL(file);
  });
}
async function deleteProduct(id) {
  const p = A.products.find(x => x.id === id);
  if (!confirm(`"${p.name}" mahsulotini o'chirmoqchimisiz?`)) return;
  try { await API.del('/products/' + id); A.products = A.products.filter(x => x.id !== id); drawProdTable(); toast('O\'chirildi', 'info'); }
  catch (e) { toast(e.message, 'err'); }
}
async function toggleProduct(id) {
  const p = A.products.find(x => x.id === id);
  try { const r = await API.put('/products/' + id, { ...p, active: !p.active }); Object.assign(p, r.product); drawProdTable(); }
  catch (e) { toast(e.message, 'err'); }
}

// ---------------------------------------------------------------- CATEGORIES
function renderCategories() {
  const el = $('#as-categories');
  el.innerHTML = `
    <div class="section-title"><div><h2>Kategoriyalar</h2><p>${A.categories.length} ta kategoriya</p></div>
      <button class="btn btn-brand" id="add-cat">${icon('plus')} Yangi kategoriya</button></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Nomi</th><th>Slug</th><th>Mahsulotlar</th><th></th></tr></thead>
      <tbody>${A.categories.map(c => { const n = A.products.filter(p => p.category === c.slug).length; return `<tr>
        <td><b>${icon(c.icon || 'tag')} ${esc(c.name)}</b></td><td><code>${esc(c.slug)}</code></td><td>${n} ta</td>
        <td><div class="tbl-actions"><button class="icon-btn brand" data-cedit="${c.id}">${icon('edit')}</button><button class="icon-btn danger" data-cdel="${c.id}">${icon('trash')}</button></div></td></tr>`; }).join('')}</tbody></table></div>`;
  $('#add-cat').onclick = () => openCategoryForm();
  $$('[data-cedit]').forEach(b => b.onclick = () => openCategoryForm(+b.dataset.cedit));
  $$('[data-cdel]').forEach(b => b.onclick = () => deleteCategory(+b.dataset.cdel));
}
function openCategoryForm(id) {
  const c = id ? A.categories.find(x => x.id === id) : { name: '', slug: '', icon: 'tag' };
  const icons = ['tag', 'shirt', 'user', 'child', 'watch', 'scissors', 'activity', 'gem', 'bag'];
  openAdminModal(id ? 'Kategoriyani tahrirlash' : 'Yangi kategoriya', `
    <form id="cat-form">
      <div class="field"><label>Nomi *</label><input class="input" name="name" value="${esc(c.name)}" required></div>
      ${id ? '' : '<div class="field"><label>Slug (lotin, masalan: sport) *</label><input class="input" name="slug" value="" placeholder="sport" required></div>'}
      <div class="field"><label>Ikonka</label><div class="opt-grid" id="cat-icons" style="grid-template-columns:repeat(5,1fr)">${icons.map(i => `<div class="opt-tile ${c.icon === i ? 'on' : ''}" data-ic="${i}">${icon(i)}</div>`).join('')}</div></div>
      <button class="btn btn-brand btn-block" type="submit">${icon('save')} Saqlash</button>
    </form>`);
  let selIcon = c.icon;
  $('#cat-icons').onclick = e => { const t = e.target.closest('[data-ic]'); if (!t) return; $$('#cat-icons .opt-tile').forEach(x => x.classList.remove('on')); t.classList.add('on'); selIcon = t.dataset.ic; };
  $('#cat-form').onsubmit = async ev => {
    ev.preventDefault();
    const fd = Object.fromEntries(new FormData(ev.target).entries()); fd.icon = selIcon;
    try {
      if (id) await API.put('/categories/' + id, fd); else await API.post('/categories', fd);
      toast('Saqlandi', 'ok'); closeAdminModal();
      const r = await API.get('/categories'); A.categories = r.categories; renderCategories();
    } catch (e) { toast(e.message, 'err'); }
  };
}
async function deleteCategory(id) {
  const c = A.categories.find(x => x.id === id);
  if (!confirm(`"${c.name}" kategoriyasini o'chirmoqchimisiz?`)) return;
  try { await API.del('/categories/' + id); A.categories = A.categories.filter(x => x.id !== id); renderCategories(); toast('O\'chirildi', 'info'); }
  catch (e) { toast(e.message, 'err'); }
}

// ---------------------------------------------------------------- ORDERS + DELIVERY
function renderOrders() {
  const el = $('#as-orders');
  const filtered = A.orderFilter ? A.orders.filter(o => o.status === A.orderFilter) : A.orders;
  el.innerHTML = `
    <div class="section-title"><div><h2>Buyurtmalar va yetkazib berish</h2><p>Jami ${A.orders.length} ta • Yangi: ${A.orders.filter(o => o.status === 'yangi').length}</p></div>
      <button class="btn btn-soft btn-sm" id="ord-refresh">${icon('refresh')} Yangilash</button></div>
    <div class="toolbar">
      <button class="chip ${!A.orderFilter ? 'active' : ''}" data-ofilter="">Barchasi</button>
      ${STATUSES.map(s => `<button class="chip ${A.orderFilter === s ? 'active' : ''}" data-ofilter="${s}">${ST_LABEL[s]}</button>`).join('')}
    </div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Kod</th><th>Mijoz</th><th>Manzil</th><th>Summa</th><th>Holat</th><th>Sana</th><th></th></tr></thead>
      <tbody>${filtered.length ? filtered.map(o => `<tr>
        <td><b>${esc(o.code)}</b></td>
        <td>${esc(o.customer_name)}<br><span style="color:var(--faint);font-size:12px">${esc(o.phone)}</span></td>
        <td style="max-width:180px"><span style="font-size:13px">${esc(o.region)}, ${esc(o.address)}</span></td>
        <td><b>${money(o.total)}</b></td>
        <td><span class="badge ${ST_BADGE[o.status]}">${ST_LABEL[o.status]}</span></td>
        <td style="font-size:12.5px;color:var(--muted)">${fmtDate(o.created_at)}</td>
        <td><button class="icon-btn brand" data-oview="${o.id}">${icon('eye')}</button></td>
      </tr>`).join('') : '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:30px">Buyurtma yo\'q</td></tr>'}</tbody></table></div>`;
  $('#ord-refresh').onclick = async () => { const r = await API.get('/admin/orders'); A.orders = r.orders; renderOrders(); renderSideNav(); };
  $$('[data-ofilter]').forEach(b => b.onclick = () => { A.orderFilter = b.dataset.ofilter; renderOrders(); });
  $$('[data-oview]').forEach(b => b.onclick = () => openOrderManage(+b.dataset.oview));
}
function openOrderManage(id) {
  const o = A.orders.find(x => x.id === id);
  const steps = ['yangi', 'tasdiqlangan', 'tayyorlanmoqda', "yo'lda", 'yetkazildi'];
  const curIdx = steps.indexOf(o.status);
  openAdminModal('Buyurtma ' + o.code, `
    <div style="background:var(--surface-2);border-radius:var(--r);padding:16px;margin-bottom:16px;font-size:14px">
      <div style="display:flex;gap:8px;margin-bottom:6px">${icon('user')} <b>${esc(o.customer_name)}</b> • <a href="tel:${esc(o.phone)}" style="color:var(--brand)">${esc(o.phone)}</a></div>
      <div style="display:flex;gap:8px;margin-bottom:6px">${icon('pin')} ${esc(o.region)}, ${esc(o.address)}</div>
      ${o.lat && o.lng ? `<a href="https://www.google.com/maps?q=${o.lat},${o.lng}" target="_blank" style="display:inline-flex;gap:6px;color:var(--brand);font-weight:600;margin-bottom:6px">${icon('pin')} Xaritada ochish</a><br>` : ''}
      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:4px">
        <span class="badge ${o.paid ? 'badge-ok' : 'badge-gold'}">${o.paid ? '✓ To\'langan' : 'Yetkazishda to\'lov'}</span>
        <span class="badge badge-muted">${icon('card')} ${esc(o.payment_method)}${o.card_last4 ? ' ••' + o.card_last4 : ''}</span>
        ${o.payment_ref ? `<span class="badge badge-muted">${esc(o.payment_ref)}</span>` : ''}
      </div>
      ${o.note ? `<div style="display:flex;gap:8px;margin-top:8px">${icon('info')} ${esc(o.note)}</div>` : ''}
    </div>
    <div style="margin-bottom:16px">${o.items.map(i => `<div class="cart-row"><img src="${esc(i.image || phImg(i.name))}" onerror="this.src='${phImg(i.name)}'"><div class="cr-info"><h5>${esc(i.name)}</h5><div class="cr-meta">${i.size ? 'O\'lcham: ' + esc(i.size) + ' • ' : ''}${i.qty} × ${money(i.price)}</div></div><span class="cr-price">${money(i.price * i.qty)}</span></div>`).join('')}</div>
    <div class="cart-summary total"><span>Jami</span><span>${money(o.total)}</span></div>
    ${o.review ? `<div style="margin-top:14px;padding:14px;background:var(--surface-2);border-radius:var(--r)"><div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">${icon('star')} <b>Mijoz sharhi</b> ${starsA(o.review.rating)}</div><p style="font-size:13.5px">${esc(o.review.comment)}</p></div>` : ''}
    <hr style="border:none;border-top:1px dashed var(--border);margin:18px 0">
    <h4 style="margin-bottom:12px">${icon('truck')} Yetkazib berishni boshqarish</h4>
    <div class="field"><label>Holatni o'zgartirish</label>
      <div class="opt-grid" id="st-opts" style="grid-template-columns:repeat(3,1fr)">
        ${steps.map((s) => `<div class="opt-tile ${o.status === s ? 'on' : ''}" data-st="${s}"><span>${ST_LABEL[s]}</span></div>`).join('')}
        <div class="opt-tile ${o.status === 'bekor' ? 'on' : ''}" data-st="bekor" style="border-color:var(--danger)"><span style="color:var(--danger)">Bekor qilish</span></div>
      </div>
    </div>
    <div class="form-row">
      <div class="field"><label>Kuryer tayinlash</label>
        <select class="input" id="courier-select"><option value="">— Tanlanmagan —</option>${A.couriers.map(c => `<option value="${c.id}" ${o.courier_id === c.id ? 'selected' : ''}>${esc(c.name)} (${esc(c.region || '')})</option>`).join('')}</select>
      </div>
      <div class="field"><label>Yetkazish vaqti (soat)</label><input class="input" id="eta-input" type="number" min="1" max="72" value="${o.eta_hours || ''}" placeholder="Masalan: 3"></div>
    </div>
    <div class="field"><label>Izoh (mijozga ko'rinadi)</label><input class="input" id="note-input" placeholder="Masalan: Kuryer 30 daqiqada yetib boradi"></div>
    <button class="btn btn-brand btn-block btn-lg" id="save-status">${icon('check-circle')} Holatni yangilash</button>
    <div class="timeline" style="margin-top:20px">${o.events.map(e => `<div class="tl-step done"><div class="tl-dot">${icon('check')}</div><div class="tl-info"><b>${ST_LABEL[e.status] || e.status}</b><span>${fmtDate(e.created_at)}${e.note ? ' • ' + esc(e.note) : ''}</span></div></div>`).join('')}</div>
  `);
  let newStatus = o.status;
  $('#st-opts').onclick = e => { const t = e.target.closest('[data-st]'); if (!t) return; $$('#st-opts .opt-tile').forEach(x => x.classList.remove('on')); t.classList.add('on'); newStatus = t.dataset.st; };
  $('#save-status').onclick = async () => {
    try {
      const r = await API.put(`/admin/orders/${id}/status`, { status: newStatus, courier_id: $('#courier-select').value, eta_hours: $('#eta-input').value, note: $('#note-input').value });
      Object.assign(o, r.order);
      toast('Holat yangilandi' + ($('#courier-select').value ? ' • kuryerga tayinlandi' : ''), 'ok'); closeAdminModal();
      const rr = await API.get('/admin/orders'); A.orders = rr.orders; renderOrders(); renderSideNav();
    } catch (e) { toast(e.message, 'err'); }
  };
}

// ---------------------------------------------------------------- USERS
function renderUsers() {
  const el = $('#as-users');
  el.innerHTML = `
    <div class="section-title"><div><h2>Foydalanuvchilar</h2><p>${A.users.length} ta hisob</p></div></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Foydalanuvchi</th><th>Telefon</th><th>Buyurtma</th><th>Xarid</th><th>Rol</th><th></th></tr></thead>
      <tbody>${A.users.map(u => `<tr>
        <td><div class="prod-cell"><div class="av" style="width:40px;height:40px;border-radius:50%;background:var(--grad);color:#fff;display:grid;place-items:center;font-weight:700">${esc((u.name || 'U')[0].toUpperCase())}</div><div><b>${esc(u.name)}</b>${u.blocked ? ' <span class="badge badge-danger">Bloklangan</span>' : ''}<br><span style="color:var(--faint);font-size:12px">${esc(u.email)}</span></div></div></td>
        <td>${esc(u.phone || '—')}</td><td>${u.orders_count} ta</td><td><b>${money(u.spent)}</b></td>
        <td><span class="badge ${u.role === 'admin' ? 'badge-brand' : 'badge-muted'}">${u.role === 'admin' ? 'Admin' : 'Mijoz'}</span></td>
        <td><div class="tbl-actions">
          ${u.role !== 'admin' ? `<button class="icon-btn ${u.blocked ? 'brand' : ''}" data-block="${u.id}" data-b="${u.blocked}" title="${u.blocked ? 'Blokdan chiqarish' : 'Bloklash'}">${icon(u.blocked ? 'check' : 'lock')}</button>
          <button class="icon-btn danger" data-udel="${u.id}">${icon('trash')}</button>` : '<span style="color:var(--faint);font-size:12px">—</span>'}
        </div></td></tr>`).join('')}</tbody></table></div>`;
  $$('[data-block]').forEach(b => b.onclick = () => blockUser(+b.dataset.block, b.dataset.b !== 'true'));
  $$('[data-udel]').forEach(b => b.onclick = () => deleteUser(+b.dataset.udel));
}
async function blockUser(id, block) {
  try { await API.put('/admin/users/' + id, { blocked: block }); const r = await API.get('/admin/users'); A.users = r.users; renderUsers(); toast(block ? 'Bloklandi' : 'Blokdan chiqarildi', 'info'); }
  catch (e) { toast(e.message, 'err'); }
}
async function deleteUser(id) {
  const u = A.users.find(x => x.id === id);
  if (!confirm(`"${u.name}" foydalanuvchisini o'chirmoqchimisiz?`)) return;
  try { await API.del('/admin/users/' + id); A.users = A.users.filter(x => x.id !== id); renderUsers(); toast('O\'chirildi', 'info'); }
  catch (e) { toast(e.message, 'err'); }
}

// ---------------------------------------------------------------- DESIGNS
async function renderDesigns() {
  const el = $('#as-designs');
  el.innerHTML = '<div class="section-title"><div><h2>Mijoz dizaynlari</h2><p>Dizayn studiyasida yaratilgan kiyimlar</p></div></div><div id="dgrid"></div>';
  try {
    const r = await API.get('/admin/designs'); A.designs = r.designs;
    $('#dgrid').innerHTML = A.designs.length ? `<div class="grid">${A.designs.map(d => `
      <div class="card"><div class="card-media" style="aspect-ratio:1/1;background:${esc(d.base_color)};display:grid;place-items:center">${d.preview ? `<img src="${esc(d.preview)}" style="object-fit:contain">` : icon('shirt')}</div>
      <div class="card-body"><span class="card-cat">${esc(d.user_name || 'Mijoz')}</span><h3 class="card-title">${esc(d.name)}</h3>
      <div class="card-foot"><b class="price">${money(d.price)}</b><span class="badge badge-muted">${esc(d.base_garment)}</span></div></div></div>`).join('')}</div>`
      : `<div class="empty">${icon('palette')}<h3>Dizaynlar yo'q</h3><p>Hali hech kim dizayn yaratmadi</p></div>`;
  } catch (e) { $('#dgrid').innerHTML = `<p>${e.message}</p>`; }
}

// ---------------------------------------------------------------- COURIERS
function starsA(n) { let h = '<span class="stars">'; for (let i = 1; i <= 5; i++) h += icon('star', i <= n ? '' : 'empty'); return h + '</span>'; }
async function reloadCouriers() { const r = await API.get('/admin/couriers'); A.couriers = r.couriers; }
function renderCouriers() {
  const el = $('#as-couriers');
  el.innerHTML = `
    <div class="section-title"><div><h2>Kuryerlar</h2><p>${A.couriers.length} ta kuryer • login-parol siz belgilaysiz</p></div>
      <button class="btn btn-brand" id="add-courier">${icon('plus')} Yangi kuryer</button></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Kuryer</th><th>Login</th><th>Telefon</th><th>Yo'lda</th><th>Yetkazgan</th><th></th></tr></thead>
      <tbody>${A.couriers.length ? A.couriers.map(c => `<tr>
        <td><div class="prod-cell"><div class="av" style="width:38px;height:38px;border-radius:50%;background:var(--grad);color:#fff;display:grid;place-items:center;font-weight:700">${esc((c.name || 'K')[0].toUpperCase())}</div><div><b>${esc(c.name)}</b>${c.blocked ? ' <span class="badge badge-danger">Bloklangan</span>' : ''}<br><span style="color:var(--faint);font-size:12px">${esc(c.region || '')}</span></div></div></td>
        <td><code>${esc(c.login || '—')}</code></td><td>${esc(c.phone || '—')}</td>
        <td><span class="badge badge-gold">${c.active}</span></td><td><span class="badge badge-ok">${c.delivered}</span></td>
        <td><div class="tbl-actions">
          <button class="icon-btn brand" data-cview="${c.id}" title="Batafsil / qayerga bordi">${icon('eye')}</button>
          <button class="icon-btn ${c.blocked ? 'brand' : ''}" data-cblock="${c.id}" data-b="${c.blocked}" title="${c.blocked ? 'Blokdan chiqarish' : 'Qabulni cheklash (bloklash)'}">${icon(c.blocked ? 'check' : 'lock')}</button>
          <button class="icon-btn brand" data-cedit2="${c.id}" title="Tahrirlash / parol">${icon('edit')}</button>
          <button class="icon-btn danger" data-cdel2="${c.id}">${icon('trash')}</button>
        </div></td>
      </tr>`).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:30px">Hali kuryer yo\'q. "Yangi kuryer" tugmasi orqali qo\'shing.</td></tr>'}</tbody></table></div>`;
  $('#add-courier').onclick = () => openCourierForm();
  $$('[data-cview]').forEach(b => b.onclick = () => openCourierDetail(+b.dataset.cview));
  $$('[data-cblock]').forEach(b => b.onclick = () => blockCourier(+b.dataset.cblock, b.dataset.b !== 'true'));
  $$('[data-cedit2]').forEach(b => b.onclick = () => openCourierForm(+b.dataset.cedit2));
  $$('[data-cdel2]').forEach(b => b.onclick = () => deleteCourier(+b.dataset.cdel2));
}
async function blockCourier(id, block) {
  try { await API.put('/admin/couriers/' + id, { blocked: block }); await reloadCouriers(); renderCouriers(); toast(block ? 'Kuryer bloklandi (endi qabul qila olmaydi)' : 'Blokdan chiqarildi', 'info'); }
  catch (e) { toast(e.message, 'err'); }
}
function openCourierDetail(id) {
  const c = A.couriers.find(x => x.id === id);
  const orders = A.orders.filter(o => o.courier_id === id);
  openAdminModal('Kuryer: ' + c.name, `
    <div style="background:var(--surface-2);border-radius:var(--r);padding:16px;margin-bottom:16px;font-size:14px">
      <div style="display:flex;gap:8px;margin-bottom:6px">${icon('user')} <b>${esc(c.name)}</b> ${c.blocked ? '<span class="badge badge-danger">Bloklangan</span>' : '<span class="badge badge-ok">Faol</span>'}</div>
      <div style="display:flex;gap:8px;margin-bottom:6px">${icon('lock')} Login: <b>${esc(c.login || '—')}</b></div>
      <div style="display:flex;gap:8px;margin-bottom:6px">${icon('phone')} <a href="tel:${esc(c.phone)}" style="color:var(--brand)">${esc(c.phone || '—')}</a></div>
      <div style="display:flex;gap:8px">${icon('pin')} ${esc(c.region || '—')}</div>
    </div>
    <div class="stat-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:16px">
      <div class="stat-card c3"><b>${c.active}</b><span>Yo'lda</span></div>
      <div class="stat-card c2"><b>${c.delivered}</b><span>Yetkazgan</span></div>
      <div class="stat-card c1"><b>${orders.length}</b><span>Jami</span></div>
    </div>
    <h4 style="margin-bottom:10px">${icon('truck')} Buyurtmalari (qayerga bordi)</h4>
    ${orders.length ? orders.map(o => `<div class="cart-row" style="align-items:center">
      <div class="cr-info"><h5>${esc(o.code)} — ${esc(o.customer_name)}</h5>
        <div class="cr-meta">${esc(o.region)}, ${esc(o.address)} ${o.lat && o.lng ? `• <a href="https://www.google.com/maps?q=${o.lat},${o.lng}" target="_blank" style="color:var(--brand)">xarita</a>` : ''}</div></div>
      <span class="badge ${ST_BADGE[o.status]}">${ST_LABEL[o.status]}</span></div>`).join('') : '<p style="color:var(--muted)">Hali buyurtma tayinlanmagan</p>'}
  `);
}
function openCourierForm(id) {
  const c = id ? A.couriers.find(x => x.id === id) : { name: '', login: '', phone: '', region: '' };
  const regions = ['Toshkent shahri', 'Toshkent viloyati', 'Andijon', "Farg'ona", 'Namangan', 'Samarqand', 'Buxoro', 'Xorazm', 'Qashqadaryo', 'Surxondaryo', 'Jizzax', 'Sirdaryo', 'Navoiy', "Qoraqalpog'iston"];
  openAdminModal(id ? 'Kuryerni tahrirlash' : 'Yangi kuryer qo\'shish', `
    <form id="courier-form">
      <div class="field"><label>Ism-familiya *</label><input class="input" name="name" value="${esc(c.name)}" required></div>
      <div class="form-row">
        <div class="field"><label>Login *</label><input class="input" name="login" value="${esc(c.login || '')}" placeholder="masalan: aziz01" ${id ? 'readonly style="opacity:.6"' : ''} required></div>
        <div class="field"><label>Telefon</label><input class="input" name="phone" value="${esc(c.phone)}" placeholder="+998..."></div>
      </div>
      <div class="field"><label>Hudud</label><select class="input" name="region">${regions.map(r => `<option ${c.region === r ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
      <div class="field"><label>Parol ${id ? '(o\'zgartirish uchun yozing)' : '*'}</label><input class="input" name="password" type="text" placeholder="${id ? 'Bo\'sh qoldirsangiz o\'zgarmaydi' : 'Kamida 5 belgi'}" ${id ? '' : 'required'}></div>
      <button class="btn btn-brand btn-block btn-lg" type="submit">${icon('save')} ${id ? 'Saqlash' : 'Kuryer yaratish'}</button>
    </form>`);
  $('#courier-form').onsubmit = async ev => {
    ev.preventDefault();
    const fd = Object.fromEntries(new FormData(ev.target).entries());
    try {
      if (id) await API.put('/admin/couriers/' + id, fd); else await API.post('/admin/couriers', fd);
      toast(id ? 'Saqlandi' : 'Kuryer yaratildi', 'ok'); closeAdminModal(); await reloadCouriers(); renderCouriers();
    } catch (e) { toast(e.message, 'err'); }
  };
}
async function deleteCourier(id) {
  const c = A.couriers.find(x => x.id === id);
  if (!confirm(`"${c.name}" kuryerni o'chirmoqchimisiz?`)) return;
  try { await API.del('/admin/couriers/' + id); await reloadCouriers(); renderCouriers(); toast('O\'chirildi', 'info'); }
  catch (e) { toast(e.message, 'err'); }
}

// ---------------------------------------------------------------- APPLICATIONS
function renderApplications() {
  const el = $('#as-applications');
  el.innerHTML = `
    <div class="section-title"><div><h2>Kuryerlikka arizalar</h2><p>Saytdan kelgan arizalar. Tasdiqlaganingizda kuryer hisobi yaratiladi.</p></div></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Ism</th><th>Telefon</th><th>Hudud</th><th>Transport</th><th>Holat</th><th></th></tr></thead>
      <tbody>${A.applications.length ? A.applications.map(a => `<tr>
        <td><b>${esc(a.name)}</b>${a.note ? `<br><span style="color:var(--faint);font-size:12px">${esc(a.note)}</span>` : ''}</td>
        <td>${esc(a.phone)}</td><td>${esc(a.region || '—')}</td><td>${esc(a.vehicle || '—')}</td>
        <td><span class="badge ${a.status === 'pending' ? 'badge-gold' : a.status === 'approved' ? 'badge-ok' : 'badge-danger'}">${a.status === 'pending' ? 'Kutilmoqda' : a.status === 'approved' ? 'Tasdiqlangan' : 'Rad etilgan'}</span></td>
        <td>${a.status === 'pending' ? `<div class="tbl-actions"><button class="btn btn-brand btn-sm" data-appapprove="${a.id}">Tasdiqlash</button><button class="icon-btn danger" data-appreject="${a.id}">${icon('x')}</button></div>` : '—'}</td>
      </tr>`).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:30px">Ariza yo\'q</td></tr>'}</tbody></table></div>`;
  $$('[data-appapprove]').forEach(b => b.onclick = () => approveApplication(+b.dataset.appapprove));
  $$('[data-appreject]').forEach(b => b.onclick = () => rejectApplication(+b.dataset.appreject));
}
function approveApplication(id) {
  const a = A.applications.find(x => x.id === id);
  openAdminModal('Arizani tasdiqlash', `
    <p style="color:var(--muted);font-size:14px;margin-bottom:14px"><b>${esc(a.name)}</b> (${esc(a.phone)}) uchun kuryer hisobi yaratamiz. Login va parolni belgilang:</p>
    <form id="approve-form">
      <div class="field"><label>Login *</label><input class="input" name="login" placeholder="masalan: sardor01" required></div>
      <div class="field"><label>Parol *</label><input class="input" name="password" type="text" placeholder="Kamida 5 belgi" required></div>
      <button class="btn btn-brand btn-block btn-lg" type="submit">${icon('check-circle')} Tasdiqlash va hisob yaratish</button>
    </form>`);
  $('#approve-form').onsubmit = async ev => {
    ev.preventDefault();
    const fd = Object.fromEntries(new FormData(ev.target).entries()); fd.status = 'approved';
    try {
      await API.put('/admin/courier-applications/' + id, fd);
      toast('Kuryer hisobi yaratildi!', 'ok'); closeAdminModal();
      const [ap, cr] = await Promise.all([API.get('/admin/courier-applications'), API.get('/admin/couriers')]);
      A.applications = ap.applications; A.couriers = cr.couriers; renderApplications(); renderSideNav();
    } catch (e) { toast(e.message, 'err'); }
  };
}
async function rejectApplication(id) {
  if (!confirm('Arizani rad etmoqchimisiz?')) return;
  try { await API.put('/admin/courier-applications/' + id, { status: 'rejected' }); const ap = await API.get('/admin/courier-applications'); A.applications = ap.applications; renderApplications(); renderSideNav(); toast('Rad etildi', 'info'); }
  catch (e) { toast(e.message, 'err'); }
}

// ---------------------------------------------------------------- REVIEWS
function renderReviews() {
  const el = $('#as-reviews');
  el.innerHTML = `
    <div class="section-title"><div><h2>Mijozlar sharhlari</h2><p>${A.reviews.length} ta sharh • javob yozishingiz mumkin</p></div></div>
    <div id="rev-list">${A.reviews.length ? A.reviews.map(r => `
      <div class="card-panel" style="margin-bottom:14px">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
          <div class="av" style="width:38px;height:38px;border-radius:50%;background:var(--grad);color:#fff;display:grid;place-items:center;font-weight:700">${esc((r.user_name || 'M')[0].toUpperCase())}</div>
          <div><b>${esc(r.user_name || 'Mijoz')}</b> ${starsA(r.rating)}<br><span style="color:var(--faint);font-size:12px">${esc(r.order_code || '')} • ${fmtDate(r.created_at)}</span></div>
          <button class="icon-btn danger" style="margin-left:auto" data-revdel="${r.id}">${icon('trash')}</button>
        </div>
        <p style="font-size:14px;margin-bottom:10px">${esc(r.comment)}</p>
        <div style="display:flex;gap:8px"><input class="input" id="reply-${r.id}" placeholder="Javob yozish..." value="${esc(r.reply || '')}"><button class="btn btn-soft" data-revreply="${r.id}">${icon('send')}</button></div>
      </div>`).join('') : `<div class="empty">${icon('star')}<h3>Sharh yo'q</h3><p>Hali mijozlar sharh qoldirmadi</p></div>`}</div>`;
  $$('[data-revreply]').forEach(b => b.onclick = () => replyReview(+b.dataset.revreply));
  $$('[data-revdel]').forEach(b => b.onclick = () => deleteReview(+b.dataset.revdel));
}
async function replyReview(id) {
  const reply = $('#reply-' + id).value.trim();
  try { await API.put('/admin/reviews/' + id, { reply }); const r = A.reviews.find(x => x.id === id); if (r) r.reply = reply; toast('Javob saqlandi', 'ok'); }
  catch (e) { toast(e.message, 'err'); }
}
async function deleteReview(id) {
  if (!confirm('Sharhni o\'chirmoqchimisiz?')) return;
  try { await API.del('/admin/reviews/' + id); A.reviews = A.reviews.filter(x => x.id !== id); renderReviews(); toast('O\'chirildi', 'info'); }
  catch (e) { toast(e.message, 'err'); }
}

// ---------------------------------------------------------------- SETTINGS
async function renderSettings() {
  try { const r = await API.get('/admin/settings'); A.settings = r.settings; } catch {}
  const s = A.settings;
  const f = (name, label, val, type = 'text') => `<div class="field"><label>${label}</label><input class="input" name="${name}" type="${type}" value="${esc(val ?? '')}"></div>`;
  $('#as-settings').innerHTML = `
    <div class="section-title"><div><h2>Sayt sozlamalari</h2><p>Do'kon nomi, aloqa, yetkazib berish va tasdiqlash sozlamalari</p></div></div>
    <form id="settings-form" style="max-width:760px">
      <div class="card-panel"><h3>${icon('shirt')} Umumiy</h3>
        <div class="form-row">${f('store_name', 'Do\'kon nomi (1-qism)', s.store_name)}${f('store_suffix', 'Do\'kon nomi (2-qism)', s.store_suffix)}</div>
        ${f('tagline', 'Shior (logo tagida)', s.tagline)}
        ${f('hero_title', 'Bosh sahifa sarlavhasi', s.hero_title)}
        <div class="field"><label>Bosh sahifa matni</label><textarea class="input" name="hero_subtitle" rows="2">${esc(s.hero_subtitle || '')}</textarea></div>
        <div class="field"><label>Do'kon haqida</label><textarea class="input" name="about" rows="2">${esc(s.about || '')}</textarea></div>
      </div>
      <div class="card-panel"><h3>${icon('phone')} Aloqa</h3>
        <div class="form-row">${f('phone', 'Telefon', s.phone)}${f('instagram', 'Instagram havolasi', s.instagram)}</div>
        <div class="form-row">${f('telegram', 'Telegram havolasi', s.telegram)}${f('facebook', 'Facebook havolasi', s.facebook)}</div>
      </div>
      <div class="card-panel"><h3>${icon('truck')} Yetkazib berish</h3>
        <div class="form-row">${f('delivery_fee', 'Yetkazish narxi (so\'m)', s.delivery_fee, 'number')}${f('free_delivery_threshold', 'Bepul yetkazish chegarasi (so\'m)', s.free_delivery_threshold, 'number')}</div>
        ${f('delivery_hours', 'Yetkazish muddati (soat)', s.delivery_hours, 'number')}
        <p style="color:var(--muted);font-size:13px">Yetkazish narxini, bepul chegarasini va standart yetkazish muddatini o'zingiz belgilaysiz. Belgilangan summadan yuqori xaridlarda yetkazish bepul.</p>
      </div>
      <button class="btn btn-brand btn-lg" type="submit">${icon('save')} Sozlamalarni saqlash</button>
    </form>
    <div class="card-panel" style="max-width:760px;margin-top:18px"><h3>${icon('lock')} Mening hisobim (admin login va parol)</h3>
      <p class="sub" style="color:var(--muted);font-size:13px;margin-bottom:14px">Admin panelга kirish uchun email(login) va parolni shu yerda yangilang.</p>
      <form id="admin-account-form">
        <div class="form-row">
          <div class="field"><label>Email (login)</label><input class="input" name="email" type="email" value="${esc(A.user.email || '')}" required></div>
          <div class="field"><label>Yangi parol</label><input class="input" name="password" type="text" placeholder="Bo'sh qoldirsangiz o'zgarmaydi"></div>
        </div>
        <button class="btn btn-dark" type="submit">${icon('save')} Hisobni yangilash</button>
      </form>
    </div>`;
  $('#settings-form').onsubmit = async ev => {
    ev.preventDefault();
    const fd = Object.fromEntries(new FormData(ev.target).entries());
    try { const r = await API.put('/admin/settings', fd); A.settings = r.settings; toast('Sozlamalar saqlandi', 'ok'); $('#side-store').textContent = (A.settings.store_name || '') + ' ' + (A.settings.store_suffix || ''); }
    catch (e) { toast(e.message, 'err'); }
  };
  $('#admin-account-form').onsubmit = async ev => {
    ev.preventDefault();
    const fd = Object.fromEntries(new FormData(ev.target).entries());
    if (!fd.password) delete fd.password;
    try { const r = await API.put('/auth/profile', fd); A.user = r.user; toast('Hisob yangilandi. Keyingi kirishда yangi login/paroldan foydalaning.', 'ok'); }
    catch (e) { toast(e.message, 'err'); }
  };
}

// ---------------------------------------------------------------- MODAL + EVENTS
function openAdminModal(title, body) { $('#admin-modal-title').textContent = title; $('#admin-modal-body').innerHTML = body; $('#overlay').classList.add('show'); $('#admin-modal').classList.add('show'); lockScroll(true); }
function closeAdminModal() { $('#overlay').classList.remove('show'); $('#admin-modal').classList.remove('show'); lockScroll(false); }
function bindAdminEvents() {
  document.addEventListener('click', e => {
    const sec = e.target.closest('[data-sec]'); if (sec) return switchSection(sec.dataset.sec);
    if (e.target.closest('[data-close]') || e.target.closest('#overlay')) return closeAdminModal();
    if (e.target.closest('.theme-toggle-a')) { toggleTheme(); $$('.theme-toggle-a').forEach(b => b.innerHTML = icon(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon') + ' Rejim'); return; }
    if (e.target.closest('#menu-toggle')) return $('#sidebar').classList.toggle('open');
    if (e.target.closest('#admin-logout')) { API.post('/auth/logout').catch(() => {}); setToken(null); location.reload(); }
  });
  $('#admin-login-form').onsubmit = async ev => {
    ev.preventDefault();
    const fd = Object.fromEntries(new FormData(ev.target).entries());
    const btn = ev.target.querySelector('button'); btn.disabled = true; btn.textContent = 'Kirilmoqda...';
    try {
      const r = await API.post('/auth/login', fd);
      if (r.user.role !== 'admin') { toast('Bu hisob admin emas', 'err'); btn.disabled = false; btn.textContent = 'Kirish'; return; }
      setToken(r.token); A.user = r.user; enterAdmin();
    } catch (e) { toast(e.message, 'err'); btn.disabled = false; btn.textContent = 'Kirish'; }
  };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAdminModal(); });
}

adminInit();
