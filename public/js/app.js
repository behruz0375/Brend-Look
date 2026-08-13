// ==========================================================================
//  STOREFRONT — asosiy mantiq
// ==========================================================================
const store = {
  settings: {}, categories: [], products: [], cart: { items: [], count: 0, subtotal: 0, total: 0, delivery_fee: 0 },
  myReactions: JSON.parse(localStorage.getItem('kb_reactions') || '{}'),
  currentCat: 'all', currentSort: 'new', currentSearch: '',
};

const REGIONS = ['Toshkent shahri', 'Toshkent viloyati', 'Andijon', "Farg'ona", 'Namangan',
  'Samarqand', 'Buxoro', 'Xorazm', 'Qashqadaryo', 'Surxondaryo', 'Jizzax', 'Sirdaryo',
  'Navoiy', "Qoraqalpog'iston"];

const NAV = [
  { view: 'home', label: 'Bosh sahifa', icon: 'home' },
  { view: 'catalog', label: 'Katalog', icon: 'grid' },
  { view: 'studio', label: 'Dizayn studiya', icon: 'palette' },
  { view: 'tryon', label: '3D kiyib ko\'rish', icon: 'cube' },
  { view: 'orders', label: 'Buyurtmalarim', icon: 'truck' },
];

// ---------------------------------------------------------------- INIT
async function init() {
  bindGlobalEvents();
  renderNav();
  $$('.theme-toggle').forEach(b => b.innerHTML = icon(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon'));
  $('#cart-btn').insertAdjacentHTML('afterbegin', icon('cart'));
  $('#search-btn').innerHTML = icon('search');
  $('#hamburger').innerHTML = icon('menu');

  try {
    const [s, c] = await Promise.all([API.get('/settings'), API.get('/categories')]);
    store.settings = s.settings; store.categories = c.categories;
  } catch (e) { toast('Sozlamalarni yuklashda xato', 'err'); }

  applySettings();
  renderFeatures();
  renderCategories();
  await loadProducts();
  loadReviews();
  await restoreSession();
  routeFromHash();
}

// ---------------------------------------------------------------- REVIEWS (helpers)
function stars(n, cls = '') {
  let h = '<span class="stars ' + cls + '">';
  for (let i = 1; i <= 5; i++) h += icon('star', i <= n ? '' : 'empty');
  return h + '</span>';
}
function luhnClient(num) {
  const s = String(num || '').replace(/\D/g, '');
  if (s.length < 13 || s.length > 19) return false;
  let sum = 0, alt = false;
  for (let i = s.length - 1; i >= 0; i--) { let d = +s[i]; if (alt) { d *= 2; if (d > 9) d -= 9; } sum += d; alt = !alt; }
  return sum % 10 === 0;
}
async function loadReviews() {
  try {
    const r = await API.get('/reviews');
    if (!r.reviews.length) return;
    $('#reviews-section').style.display = '';
    $('#home-reviews').innerHTML = r.reviews.slice(0, 6).map(rv => `
      <div class="review-card">
        <div class="rc-top"><div class="rc-av">${esc((rv.user_name || 'M')[0].toUpperCase())}</div>
          <div><div class="rc-name">${esc(rv.user_name || 'Mijoz')}</div>${stars(rv.rating)}</div></div>
        <p>${esc(rv.comment)}</p>
        ${rv.reply ? `<div class="review-reply"><b>Do'kon javobi:</b> ${esc(rv.reply)}</div>` : ''}
      </div>`).join('');
  } catch {}
}
async function loadProductReviews(id) {
  const box = $('#pm-reviews'); if (!box) return;
  try {
    const r = await API.get('/products/' + id + '/reviews');
    if (!r.reviews.length) { box.innerHTML = `<h4 style="margin-bottom:8px">Sharhlar</h4><p style="color:var(--muted);font-size:13.5px">Bu mahsulotga hali sharh yo'q. Sotib olib, birinchi bo'lib sharh qoldiring!</p>`; return; }
    const avg = (r.reviews.reduce((s, x) => s + x.rating, 0) / r.reviews.length).toFixed(1);
    box.innerHTML = `<h4 style="margin-bottom:12px">Sharhlar ${stars(Math.round(avg))} <span style="color:var(--muted);font-size:13px">${avg} / 5 · ${r.reviews.length} ta</span></h4>
      ${r.reviews.map(rv => `<div class="review-card" style="margin-bottom:10px">
        <div class="rc-top"><div class="rc-av">${esc((rv.user_name || 'M')[0].toUpperCase())}</div>
        <div><div class="rc-name">${esc(rv.user_name)}</div>${stars(rv.rating)}</div>
        <span style="margin-left:auto;font-size:12px;color:var(--faint)">${fmtDate(rv.created_at)}</span></div>
        <p>${esc(rv.comment)}</p>${rv.reply ? `<div class="review-reply"><b>Do'kon javobi:</b> ${esc(rv.reply)}</div>` : ''}</div>`).join('')}`;
  } catch {}
}

// ---------------------------------------------------------------- SETTINGS
function applySettings() {
  const s = store.settings;
  const logo = `${esc(s.store_name || 'KIYIM')}<span>${esc(s.store_suffix || 'BOZOR')}</span>`;
  $('#logo-text').innerHTML = logo;
  $('#footer-logo').innerHTML = logo;
  $('#logo-sub').textContent = s.tagline || '';
  $('#hero-title').innerHTML = esc(s.hero_title || 'Uslub. Sifat.') .replace(/([^.]+\.)\s*$/, '<em>$1</em>');
  $('#hero-subtitle').textContent = s.hero_subtitle || '';
  $('#footer-about').textContent = s.about || '';
  $('#foot-name').textContent = `${s.store_name || ''} ${s.store_suffix || ''}`;
  $('#tb-phone').innerHTML = icon('phone') + ' ' + esc(s.phone || '');
  $('#footer-phone').innerHTML = icon('phone') + ' ' + esc(s.phone || '');
  // hero CTA
  const cta = $$('.hero-cta .btn');
  cta[0].innerHTML = icon('bag') + ' Xaridni boshlash';
  cta[1].innerHTML = icon('cube') + ' 3D kiyib ko\'rish';
  $('#hf-1').innerHTML = icon('truck') + '<span>24 soatda yetkazamiz</span>';
  $('#hf-2').innerHTML = icon('shield') + '<span>Sifat kafolati</span>';
  // socials
  const soc = (url, ic) => url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${icon(ic)}</a>` : '';
  const socHTML = soc(s.instagram, 'instagram') + soc(s.telegram, 'send') + soc(s.facebook, 'facebook');
  $('#social-links').innerHTML = '<span style="opacity:.7">Biz ijtimoiy tarmoqlarda:</span>' + socHTML;
  $('#footer-socials').innerHTML = socHTML;
}

function renderFeatures() {
  const feats = [
    ['truck', 'Tezkor yetkazish', 'Butun respublika bo\'ylab 24 soatda'],
    ['shield', 'Xavfsiz to\'lov', 'Naqd, Click, Payme, karta'],
    ['refresh', '14 kun qaytarish', 'O\'lcham to\'g\'ri kelmasa almashtiramiz'],
    ['gem', 'Original mahsulot', '100% sifat kafolati bilan'],
  ];
  $('#features').innerHTML = feats.map(f =>
    `<div class="feature"><div class="fi">${icon(f[0])}</div><div><h4>${f[1]}</h4><p>${f[2]}</p></div></div>`).join('');
}

// ---------------------------------------------------------------- NAV / VIEWS
function renderNav() {
  $('#mainnav').innerHTML = NAV.map(n =>
    `<a class="navlink" data-view="${n.view}">${icon(n.icon)} ${n.label}</a>`).join('') +
    `<a class="navlink" data-courier-apply style="cursor:pointer;color:var(--brand)">${icon('send')} Kuryerlikka ishga kirish</a>`;
}

function showView(name) {
  $$('.view').forEach(v => v.classList.remove('active'));
  const v = $('#view-' + name);
  if (!v) return;
  v.classList.add('active');
  $$('.navlink').forEach(a => a.classList.toggle('active', a.dataset.view === name));
  window.scrollTo({ top: 0, behavior: 'smooth' });
  location.hash = name;

  if (name === 'catalog') loadCatalog();
  if (name === 'orders') renderOrders();
  if (name === 'profile') renderProfile();
  if (name === 'studio' && window.initStudio) initStudio($('#studio-root'));
  if (name === 'tryon' && window.initTryOn) initTryOn($('#tryon-root'));
}

function routeFromHash() {
  const h = (location.hash || '').replace('#', '');
  if (h && $('#view-' + h)) showView(h); else showView('home');
}

// ---------------------------------------------------------------- PRODUCTS
async function loadProducts() {
  try {
    const r = await API.get('/products');
    store.products = r.products;
    $('#stat-products').textContent = store.products.length + '+';
    renderHomeProducts();
  } catch (e) { toast(e.message, 'err'); }
}

function renderHomeProducts() {
  const top = [...store.products].sort((a, b) => b.likes - a.likes).slice(0, 8);
  $('#home-products').innerHTML = top.map(cardHTML).join('') || emptyHTML('Mahsulotlar yo\'q');
}

function renderCategories() {
  const catChip = (slug, name, icn) => `<button class="chip" data-cat="${slug}">${icon(icn)} ${esc(name)}</button>`;
  const homeCats = store.categories.map(c => `<button class="chip" data-gocat="${c.slug}">${icon(c.icon || 'tag')} ${esc(c.name)}</button>`).join('');
  $('#home-cats').innerHTML = homeCats;
  const chips = `<button class="chip active" data-cat="all">${icon('grid')} Barchasi</button>` +
    store.categories.map(c => catChip(c.slug, c.name, c.icon || 'tag')).join('');
  $('#catalog-cats').innerHTML = chips;
}

async function loadCatalog() {
  const grid = $('#catalog-products');
  grid.innerHTML = Array(8).fill('<div class="sk sk-card"></div>').join('');
  const params = new URLSearchParams();
  if (store.currentCat !== 'all') params.set('category', store.currentCat);
  if (store.currentSort) params.set('sort', store.currentSort);
  if (store.currentSearch) params.set('search', store.currentSearch);
  try {
    const r = await API.get('/products?' + params.toString());
    const cat = store.categories.find(c => c.slug === store.currentCat);
    $('#catalog-title').textContent = store.currentSearch ? `"${store.currentSearch}" bo'yicha` : (cat ? cat.name : 'Barcha kiyimlar');
    $('#catalog-count').textContent = r.products.length + ' ta mahsulot topildi';
    grid.innerHTML = r.products.map(cardHTML).join('') || emptyHTML('Bu bo\'limda mahsulot topilmadi');
  } catch (e) { grid.innerHTML = emptyHTML(e.message); }
}

function cardHTML(p) {
  const my = store.myReactions[p.id];
  const badges = [];
  if (p.badge) badges.push(`<span class="badge badge-brand">${esc(p.badge)}</span>`);
  if (p.discount > 0) badges.push(`<span class="badge badge-danger">-${p.discount}%</span>`);
  const img = p.image || placeholderImg(p.name);
  return `<article class="card" data-id="${p.id}">
    <div class="card-media" data-action="view" data-id="${p.id}" style="cursor:pointer">
      <div class="card-badges">${badges.join('')}</div>
      <img src="${esc(img)}" alt="${esc(p.name)}" loading="lazy" onerror="this.src='${placeholderImg(p.name)}'">
      <button class="card-tryon" data-action="tryon" data-id="${p.id}">${icon('cube')} 3D kiyib ko'rish</button>
    </div>
    <div class="card-body">
      <span class="card-cat">${esc(catName(p.category))}</span>
      <h3 class="card-title" data-action="view" data-id="${p.id}">${esc(p.name)}</h3>
      <div class="card-foot">
        <div class="price"><b>${money(p.price)}</b>${p.old_price > p.price ? `<s>${money(p.old_price)}</s>` : ''}</div>
        <button class="card-add" data-action="add" data-id="${p.id}" title="Savatga qo'shish">${icon('plus')}</button>
      </div>
      <div class="card-react">
        <button class="react-btn like ${my === 'like' ? 'on' : ''}" data-action="like" data-id="${p.id}">${icon('like')} <span>${p.likes}</span></button>
        <button class="react-btn dislike ${my === 'dislike' ? 'on' : ''}" data-action="dislike" data-id="${p.id}">${icon('dislike')} <span>${p.dislikes}</span></button>
      </div>
    </div>
  </article>`;
}

function catName(slug) { const c = store.categories.find(x => x.slug === slug); return c ? c.name : slug; }
function placeholderImg(name) {
  const t = encodeURIComponent((name || 'Kiyim').slice(0, 14));
  return `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='440'%3E%3Crect width='400' height='440' fill='%23e9edf4'/%3E%3Ctext x='50%25' y='50%25' font-family='sans-serif' font-size='22' fill='%239aa6bd' text-anchor='middle' dy='.3em'%3E${t}%3C/text%3E%3C/svg%3E`;
}
function emptyHTML(msg) {
  return `<div class="empty" style="grid-column:1/-1">${icon('box')}<h3>Bo'sh</h3><p>${esc(msg)}</p></div>`;
}

// ---------------------------------------------------------------- REACTIONS
async function react(id, type) {
  if (!store.user) { openAuth(); return toast('Baho berish uchun tizimga kiring', 'info'); }
  try {
    const r = await API.post(`/products/${id}/react`, { type });
    store.myReactions[id] = r.myReaction;
    if (!r.myReaction) delete store.myReactions[id];
    localStorage.setItem('kb_reactions', JSON.stringify(store.myReactions));
    // update product in store
    const p = store.products.find(x => x.id === id); if (p) { p.likes = r.likes; p.dislikes = r.dislikes; }
    // refresh visible cards for this product
    $$(`.card[data-id="${id}"]`).forEach(card => {
      const lb = card.querySelector('.react-btn.like'), db = card.querySelector('.react-btn.dislike');
      lb.classList.toggle('on', r.myReaction === 'like'); db.classList.toggle('on', r.myReaction === 'dislike');
      lb.querySelector('span').textContent = r.likes; db.querySelector('span').textContent = r.dislikes;
    });
  } catch (e) { toast(e.message, 'err'); }
}

// ---------------------------------------------------------------- PRODUCT MODAL
let modalSel = { size: '', color: '', qty: 1, id: null };
async function openProduct(id) {
  modalSel = { size: '', color: '', qty: 1, id };
  const p = store.products.find(x => x.id === id) || (await API.get('/products/' + id)).product;
  const img = p.image || placeholderImg(p.name);
  $('#product-body').innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px" class="pm-grid">
      <div style="border-radius:var(--r);overflow:hidden;background:var(--surface-3);aspect-ratio:1/1.1;position:relative">
        <img src="${esc(img)}" style="width:100%;height:100%;object-fit:cover" onerror="this.src='${placeholderImg(p.name)}'">
        <div id="pm-tint" style="position:absolute;inset:0;pointer-events:none;mix-blend-mode:color;opacity:0;transition:opacity .3s,background .3s"></div>
      </div>
      <div>
        <span class="card-cat">${esc(catName(p.category))}</span>
        <h2 style="font-size:24px;margin:6px 0 10px">${esc(p.name)}</h2>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px">
          <span class="price"><b style="font-size:26px">${money(p.price)}</b></span>
          ${p.old_price > p.price ? `<s style="color:var(--faint)">${money(p.old_price)}</s><span class="badge badge-danger">-${p.discount}%</span>` : ''}
        </div>
        <p style="color:var(--muted);font-size:14px;margin-bottom:18px">${esc(p.description || '')}</p>
        ${p.sizes.length ? `<div class="field"><label>O'lcham</label><div class="size-opts" id="pm-sizes">${p.sizes.map(s => `<button class="size-opt" data-size="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>` : ''}
        ${p.colors.length ? `<div class="field"><label>Rang</label><div class="color-opts" id="pm-colors">${p.colors.map(c => `<button class="color-opt" data-color="${esc(c)}" style="background:${esc(c)}"></button>`).join('')}</div></div>` : ''}
        <div class="field"><label>Miqdor</label>
          <div class="qty"><button data-q="-1">−</button><input id="pm-qty" value="1" readonly><button data-q="1">+</button></div>
          <span style="font-size:12.5px;color:var(--muted);margin-left:10px">Omborda: ${p.stock} ta</span>
        </div>
        <div style="display:flex;gap:10px;margin-top:18px">
          <button class="btn btn-brand btn-block" id="pm-add">${icon('cart')} Savatga qo'shish</button>
          <button class="btn btn-ghost" id="pm-tryon" title="3D kiyib ko'rish">${icon('cube')}</button>
        </div>
      </div>
    </div>
    <div id="pm-reviews" style="margin-top:22px"></div>`;
  loadProductReviews(p.id);
  // events
  const sizes = $('#pm-sizes'); if (sizes) sizes.onclick = e => { const b = e.target.closest('[data-size]'); if (!b) return; $$('.size-opt', sizes).forEach(x => x.classList.remove('on')); b.classList.add('on'); modalSel.size = b.dataset.size; };
  const colors = $('#pm-colors'); if (colors) colors.onclick = e => { const b = e.target.closest('[data-color]'); if (!b) return; $$('.color-opt', colors).forEach(x => x.classList.remove('on')); b.classList.add('on'); modalSel.color = b.dataset.color; const tint = $('#pm-tint'); if (tint) { tint.style.background = b.dataset.color; tint.style.opacity = '0.55'; } };
  $('#product-body').querySelector('.qty').onclick = e => {
    const b = e.target.closest('[data-q]'); if (!b) return;
    modalSel.qty = Math.max(1, Math.min(p.stock || 99, modalSel.qty + (+b.dataset.q)));
    $('#pm-qty').value = modalSel.qty;
  };
  $('#pm-add').onclick = () => addToCart(p.id, modalSel.qty, modalSel.size, modalSel.color);
  $('#pm-tryon').onclick = () => { closeModals(); showView('tryon'); setTimeout(() => window.tryOnProduct && tryOnProduct(p.id), 300); };
  openModal('product-modal');
}

// ---------------------------------------------------------------- CART
async function refreshCart() {
  if (!store.user) { store.cart = { items: [], count: 0, subtotal: 0, total: 0, delivery_fee: 0 }; updateCartBadge(); return; }
  try { store.cart = await API.get('/cart'); } catch {}
  updateCartBadge();
}
function updateCartBadge() {
  const el = $('#cart-count'); const n = store.cart.count || 0;
  el.textContent = n; el.classList.toggle('hidden', n === 0);
}
async function addToCart(product_id, qty = 1, size = '', color = '', sourceEl) {
  if (!store.user) { closeModals(); openAuth('register'); return toast('Avval ro\'yxatdan o\'ting', 'info'); }
  const src = sourceEl || $('#product-body img');
  try {
    store.cart = await API.post('/cart', { product_id, qty, size, color });
    updateCartBadge();
    flyToCart(src);
    closeModals();
    toast('Savatga qo\'shildi', 'ok');
  } catch (e) { toast(e.message, 'err'); }
}
// Tez qo'shish (karta + tugmasi) — mehmon bo'lsa ro'yxatga, aks holda uchish animatsiyasi
async function quickAdd(id, cardEl) {
  if (!store.user) { openAuth('register'); return toast('Xarid qilish uchun avval ro\'yxatdan o\'ting', 'info'); }
  const p = store.products.find(x => x.id === id) || {};
  const size = (p.sizes && p.sizes[0]) || '';
  const color = (p.colors && p.colors[0]) || '';
  try {
    store.cart = await API.post('/cart', { product_id: id, qty: 1, size, color });
    updateCartBadge();
    flyToCart(cardEl ? cardEl.querySelector('.card-media img') : null);
    toast('Savatga qo\'shildi', 'ok');
  } catch (e) { toast(e.message, 'err'); }
}
// Rasmni savat ikonkasiga uchirish animatsiyasi
function flyToCart(imgEl) {
  const cartBtn = $('#cart-btn');
  if (!imgEl || !cartBtn) { bumpCart(); return; }
  const s = imgEl.getBoundingClientRect(), d = cartBtn.getBoundingClientRect();
  const fly = document.createElement('img');
  fly.src = imgEl.src;
  fly.style.cssText = `position:fixed;z-index:5000;left:${s.left}px;top:${s.top}px;width:${s.width}px;height:${s.height}px;` +
    `border-radius:14px;object-fit:cover;pointer-events:none;box-shadow:var(--shadow-lg);opacity:.95;` +
    `transition:all .75s cubic-bezier(.55,-0.3,.65,1)`;
  document.body.appendChild(fly);
  requestAnimationFrame(() => {
    fly.style.left = (d.left + d.width / 2 - 16) + 'px';
    fly.style.top = (d.top + d.height / 2 - 16) + 'px';
    fly.style.width = '32px'; fly.style.height = '32px';
    fly.style.opacity = '0.2'; fly.style.transform = 'rotate(18deg)';
  });
  setTimeout(() => { fly.remove(); bumpCart(); }, 760);
}
function bumpCart() {
  const c = $('#cart-btn'); if (!c) return;
  c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump');
}
let cartUnsel = new Set();
function openCart() { renderCart(); openDrawer('cart-drawer'); }
function renderCart() {
  const body = $('#cart-body'), foot = $('#cart-foot');
  if (!store.user) {
    body.innerHTML = `<div class="gate">${icon('lock')}<h3>Savatchani ko'rish uchun kiring</h3><p style="color:var(--muted);margin:8px 0 16px">Tizimga kirib xarid qiling va buyurtma bering</p><button class="btn btn-brand" onclick="openAuth()">Kirish / Ro'yxatdan o'tish</button></div>`;
    foot.innerHTML = ''; return;
  }
  const c = store.cart;
  if (!c.items.length) {
    body.innerHTML = `<div class="empty">${icon('cart')}<h3>Savatcha bo'sh</h3><p>Katalogdan mahsulot tanlang</p><button class="btn btn-brand btn-sm" style="margin-top:14px" data-view="catalog" data-close>Katalogga o'tish</button></div>`;
    foot.innerHTML = ''; return;
  }
  body.innerHTML = c.items.map(i => `
    <div class="cart-row" data-cid="${i.id}">
      <input type="checkbox" data-sel="${i.id}" ${cartUnsel.has(i.id) ? '' : 'checked'} title="Buyurtmaga qo'shish" style="width:20px;height:20px;accent-color:var(--brand);flex:none;align-self:center;cursor:pointer">
      <img src="${esc(i.image || placeholderImg(i.name))}" onerror="this.src='${placeholderImg(i.name)}'">
      <div class="cr-info">
        <h5>${esc(i.name)}</h5>
        <div class="cr-meta">
          <span>${money(i.price)} × ${i.qty}</span>
          ${i.size ? `<span>O'lcham: ${esc(i.size)}</span>` : ''}
          ${i.color ? `<span style="display:inline-flex;align-items:center;gap:4px">Rang <i style="width:12px;height:12px;border-radius:50%;background:${esc(i.color)};display:inline-block;border:1px solid var(--border)"></i></span>` : ''}
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between">
          <div class="qty"><button data-cq="-1" data-cid="${i.id}">−</button><input value="${i.qty}" readonly><button data-cq="1" data-cid="${i.id}">+</button></div>
          <span class="cr-price">${money(i.price * i.qty)}</span>
        </div>
      </div>
      <button class="cr-remove" data-crm="${i.id}">${icon('trash')}</button>
    </div>`).join('');
  const sel = c.items.filter(i => !cartUnsel.has(i.id));
  const selCount = sel.reduce((s, i) => s + i.qty, 0);
  const selSub = sel.reduce((s, i) => s + i.price * i.qty, 0);
  const thr = +((store.settings && store.settings.free_delivery_threshold) || 0);
  const fee = (selSub > 0 && selSub < thr) ? +((store.settings && store.settings.delivery_fee) || 0) : 0;
  foot.innerHTML = `
    <div class="cart-summary"><span>Tanlangan (${selCount})</span><span>${money(selSub)}</span></div>
    <div class="cart-summary"><span>Yetkazib berish</span><span>${fee ? money(fee) : '<b style="color:var(--ok)">Bepul</b>'}</span></div>
    <div class="cart-summary total"><span>Jami</span><span>${money(selSub + fee)}</span></div>
    <button class="btn btn-brand btn-block btn-lg" id="checkout-btn" style="margin-top:14px" ${sel.length ? '' : 'disabled'}>${icon('bag')} Buyurtma berish (${sel.length})</button>`;
  $$('#cart-body [data-sel]').forEach(cb => cb.onchange = () => { cb.checked ? cartUnsel.delete(+cb.dataset.sel) : cartUnsel.add(+cb.dataset.sel); renderCart(); });
  const cob = $('#checkout-btn'); if (cob) cob.onclick = openCheckout;
}
async function changeCartQty(cid, delta) {
  const item = store.cart.items.find(i => i.id === cid); if (!item) return;
  const q = item.qty + delta;
  try {
    if (q <= 0) store.cart = await API.del('/cart/' + cid);
    else store.cart = await API.put('/cart/' + cid, { qty: q });
    updateCartBadge(); renderCart();
  } catch (e) { toast(e.message, 'err'); }
}
async function removeCartItem(cid) {
  try { store.cart = await API.del('/cart/' + cid); updateCartBadge(); renderCart(); toast('O\'chirildi', 'info'); }
  catch (e) { toast(e.message, 'err'); }
}

// ---------------------------------------------------------------- CHECKOUT
function openCheckout() {
  if (!store.cart.items.length) return toast('Savatcha bo\'sh', 'err');
  const u = store.user, c = store.cart;
  const selItems = c.items.filter(i => !cartUnsel.has(i.id));
  if (!selItems.length) return toast('Kamida bitta mahsulot tanlang', 'err');
  const selCount = selItems.reduce((s, i) => s + i.qty, 0);
  const selSub = selItems.reduce((s, i) => s + i.price * i.qty, 0);
  const selThr = +((store.settings && store.settings.free_delivery_threshold) || 0);
  const selFee = (selSub > 0 && selSub < selThr) ? +((store.settings && store.settings.delivery_fee) || 0) : 0;
  const selTotal = selSub + selFee;
  const pay = [['naqd', 'cash', 'Naqd pul'], ['click', 'card', 'Click'], ['payme', 'card', 'Payme'], ['karta', 'card', 'Plastik karta']];
  $('#checkout-body').innerHTML = `
    <form id="checkout-form">
      <div class="form-row">
        <div class="field"><label>Ism-familiya *</label><input class="input" name="customer_name" value="${esc(u.name || '')}" required></div>
        <div class="field"><label>Telefon *</label><input class="input" name="phone" value="${esc(u.phone || '')}" placeholder="+998 90 123 45 67" required></div>
      </div>
      <div class="field"><label>Viloyat / shahar *</label>
        <select class="input" name="region" required><option value="">Tanlang...</option>${REGIONS.map(r => `<option ${u.region === r ? 'selected' : ''}>${r}</option>`).join('')}</select>
      </div>
      <div class="field"><label>Manzil (tuman, ko'cha, uy) *</label><input class="input" name="address" value="${esc(u.address || '')}" placeholder="Chilonzor tumani, 12-uy" required></div>
      <div class="field"><label>Aniq joylashuv (kuryer uchun)</label>
        <button type="button" class="btn btn-ghost btn-block" id="geo-btn">${icon('pin')} Joriy joylashuvni belgilash (GPS)</button>
        <div class="loc-status hidden" id="geo-status"></div>
      </div>
      <div class="field"><label>Izoh (ixtiyoriy)</label><textarea class="input" name="note" rows="2" placeholder="Kuryerga qo'shimcha ma'lumot..."></textarea></div>
      <div class="field"><label>To'lov usuli</label>
        <div class="opt-grid" id="pay-opts" style="grid-template-columns:repeat(4,1fr)">
          ${pay.map((p, i) => `<div class="opt-tile ${i === 0 ? 'on' : ''}" data-pay="${p[0]}">${icon(p[1])}<span>${p[2]}</span></div>`).join('')}
        </div>
      </div>
      <div id="card-fields" class="hidden" style="background:var(--surface-2);border-radius:var(--r);padding:16px;margin-bottom:14px">
        <div style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:13.5px;margin-bottom:12px">${icon('card')} <span id="card-title">Karta ma'lumotlari</span> <span class="badge badge-ok" style="margin-left:auto">🔒 Xavfsiz</span></div>
        <div class="field"><label>Karta raqami</label><input class="input" id="card-number" inputmode="numeric" placeholder="0000 0000 0000 0000" maxlength="23"></div>
        <div class="form-row">
          <div class="field"><label>Amal qilish muddati</label><input class="input" id="card-expiry" placeholder="OO/YY" maxlength="5"></div>
          <div class="field"><label>CVV</label><input class="input" id="card-cvv" inputmode="numeric" placeholder="123" maxlength="4"></div>
        </div>
        <div class="field" style="margin-bottom:0"><label>Karta egasi</label><input class="input" id="card-name" placeholder="ISM FAMILIYA"></div>
        <p style="font-size:11.5px;color:var(--faint);margin-top:8px">Sinov karta: 4242 4242 4242 4242 · 12/30 · 123</p>
      </div>
      <div style="background:var(--surface-2);border-radius:var(--r);padding:16px;margin:8px 0 16px">
        <div class="cart-summary"><span>Mahsulotlar (${selCount})</span><span>${money(selSub)}</span></div>
        <div class="cart-summary"><span>Yetkazib berish</span><span>${selFee ? money(selFee) : '<b style="color:var(--ok)">Bepul</b>'}</span></div>
        <div class="cart-summary total"><span>To'lov summasi</span><span>${money(selTotal)}</span></div>
      </div>
      <button class="btn btn-brand btn-block btn-lg" type="submit">${icon('check-circle')} Buyurtmani tasdiqlash</button>
    </form>`;
  let payMethod = 'naqd';
  const geo = { lat: null, lng: null };
  const cardTitles = { karta: 'Plastik karta', click: 'Click (demo)', payme: 'Payme (demo)' };
  $('#pay-opts').onclick = e => {
    const t = e.target.closest('[data-pay]'); if (!t) return;
    $$('.opt-tile', $('#pay-opts')).forEach(x => x.classList.remove('on')); t.classList.add('on'); payMethod = t.dataset.pay;
    const cf = $('#card-fields');
    if (payMethod === 'karta') { cf.classList.remove('hidden'); $('#card-title').textContent = cardTitles.karta; }
    else cf.classList.add('hidden');
  };
  // GPS lokatsiya
  $('#geo-btn').onclick = () => {
    const st = $('#geo-status'); st.classList.remove('hidden'); st.classList.remove('ok'); st.innerHTML = icon('clock') + ' Joylashuv aniqlanmoqda...';
    if (!navigator.geolocation) { st.innerHTML = icon('alert') + ' Brauzer GPSni qo\'llamaydi'; return; }
    navigator.geolocation.getCurrentPosition(
      pos => { geo.lat = +pos.coords.latitude.toFixed(6); geo.lng = +pos.coords.longitude.toFixed(6); st.classList.add('ok'); st.innerHTML = icon('check-circle') + ` Joylashuv belgilandi (${geo.lat}, ${geo.lng})`; },
      () => { st.innerHTML = icon('alert') + ' Joylashuvga ruxsat berilmadi'; },
      { enableHighAccuracy: true, timeout: 10000 });
  };
  // Karta formatlash
  const cn = $('#card-number');
  if (cn) cn.oninput = e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim(); };
  const ce = $('#card-expiry');
  if (ce) ce.oninput = e => { let v = e.target.value.replace(/\D/g, '').slice(0, 4); if (v.length >= 3) v = v.slice(0, 2) + '/' + v.slice(2); e.target.value = v; };
  const cv = $('#card-cvv');
  if (cv) cv.oninput = e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); };

  $('#checkout-form').onsubmit = async ev => {
    ev.preventDefault();
    const fd = Object.fromEntries(new FormData(ev.target).entries());
    fd.payment_method = payMethod;
    fd.lat = geo.lat; fd.lng = geo.lng;
    fd.item_ids = selItems.map(i => i.id);
    if (payMethod === 'karta') {
      const num = ($('#card-number').value || '').replace(/\s/g, '');
      if (!luhnClient(num)) return toast('Karta raqami noto\'g\'ri', 'err');
      if (!/^\d{2}\/\d{2}$/.test($('#card-expiry').value)) return toast('Muddat: OO/YY formatida', 'err');
      if (!/^\d{3,4}$/.test($('#card-cvv').value)) return toast('CVV noto\'g\'ri', 'err');
      fd.card = { number: num, expiry: $('#card-expiry').value, cvv: $('#card-cvv').value, name: $('#card-name').value };
    }
    const btn = ev.target.querySelector('button[type=submit]'); btn.disabled = true;
    btn.innerHTML = payMethod === 'naqd' ? 'Yuborilmoqda...' : 'To\'lov amalga oshirilmoqda...';
    try {
      const r = await API.post('/orders', fd);
      closeModals(); await refreshCart(); renderCart();
      toast(r.order.paid ? 'To\'lov muvaffaqiyatli! Buyurtma qabul qilindi 🎉' : 'Buyurtma qabul qilindi! 🎉', 'ok');
      showOrderDetail(r.order);
    } catch (e) { toast(e.message, 'err'); btn.disabled = false; btn.innerHTML = 'Buyurtmani tasdiqlash'; }
  };
  closeDrawer('cart-drawer');
  openModal('checkout-modal');
}

// ---------------------------------------------------------------- ORDERS
async function renderOrders() {
  const root = $('#orders-root');
  if (!store.user) { root.innerHTML = gateHTML('Buyurtmalaringizni ko\'rish uchun tizimga kiring'); return; }
  root.innerHTML = '<div class="sk" style="height:120px;margin-bottom:12px"></div>'.repeat(2);
  try {
    const r = await API.get('/orders');
    if (!r.orders.length) { root.innerHTML = `<div class="empty">${icon('truck')}<h3>Buyurtmalar yo'q</h3><p>Hali buyurtma bermagansiz</p><button class="btn btn-brand btn-sm" style="margin-top:14px" data-view="catalog">Xaridni boshlash</button></div>`; return; }
    root.innerHTML = r.orders.map(orderCardHTML).join('');
  } catch (e) { root.innerHTML = emptyHTML(e.message); }
}
const STATUS_META = {
  yangi: ['Yangi', 'badge-info'], tasdiqlangan: ['Tasdiqlangan', 'badge-info'],
  tayyorlanmoqda: ['Tayyorlanmoqda', 'badge-gold'], "yo'lda": ['Yo\'lda', 'badge-gold'],
  yetkazildi: ['Yetkazildi', 'badge-ok'], bekor: ['Bekor qilingan', 'badge-danger'],
};
function orderCardHTML(o) {
  const st = STATUS_META[o.status] || ['—', 'badge-muted'];
  return `<div class="order-card">
    <div class="order-top">
      <div><h4>Buyurtma ${esc(o.code)}</h4><span style="color:var(--muted);font-size:13px">${fmtDate(o.created_at)}</span></div>
      <span class="status-pill ${st[1]}">${st[0]}</span>
    </div>
    <div class="order-items">${o.items.map(i => `<img class="oi-thumb" src="${esc(i.image || placeholderImg(i.name))}" title="${esc(i.name)} ×${i.qty}" onerror="this.src='${placeholderImg(i.name)}'">`).join('')}</div>
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
      <div><span style="color:var(--muted);font-size:13px">${o.items.length} ta mahsulot • ${esc(o.region)}</span><br><b style="font-family:var(--head);font-size:18px">${money(o.total)}</b></div>
      <button class="btn btn-soft btn-sm" data-order="${o.id}">${icon('eye')} Kuzatish</button>
    </div>
  </div>`;
}
async function showOrderDetail(o) {
  if (typeof o === 'number') { try { o = (await API.get('/orders/' + o)).order; } catch (e) { return toast(e.message, 'err'); } }
  const steps = ['yangi', 'tasdiqlangan', 'tayyorlanmoqda', "yo'lda", 'yetkazildi'];
  const stepLabels = { yangi: 'Buyurtma qabul qilindi', tasdiqlangan: 'Tasdiqlandi', tayyorlanmoqda: 'Tayyorlanmoqda', "yo'lda": 'Yo\'lda (kuryer)', yetkazildi: 'Yetkazib berildi' };
  const cancelled = o.status === 'bekor';
  const curIdx = steps.indexOf(o.status);
  const eventsByStatus = {}; o.events.forEach(e => eventsByStatus[e.status] = e);
  const timeline = cancelled
    ? `<div class="tl-step done"><div class="tl-dot">${icon('x')}</div><div class="tl-info"><b>Bekor qilindi</b><span>${fmtDate((o.events.find(e => e.status === 'bekor') || {}).created_at)}</span></div></div>`
    : steps.map((s, i) => {
      const done = i < curIdx, current = i === curIdx;
      const ev = eventsByStatus[s];
      return `<div class="tl-step ${done ? 'done' : ''} ${current ? 'current' : ''}">
        <div class="tl-dot">${done ? icon('check') : current ? icon('truck') : icon('clock')}</div>
        <div class="tl-info"><b>${stepLabels[s]}</b><span>${ev ? fmtDate(ev.created_at) + (ev.note ? ' • ' + esc(ev.note) : '') : 'Kutilmoqda'}</span></div>
      </div>`;
    }).join('');
  const st = STATUS_META[o.status] || ['—', 'badge-muted'];
  $('#order-body').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
      <div><h3 style="font-size:20px">${esc(o.code)}</h3><span style="color:var(--muted);font-size:13px">${fmtDate(o.created_at)}</span></div>
      <span class="status-pill ${st[1]}">${st[0]}</span>
    </div>
    <div style="background:var(--surface-2);border-radius:var(--r);padding:14px;margin:14px 0;font-size:13.5px">
      <div style="display:flex;gap:8px;margin-bottom:6px">${icon('user')} <b>${esc(o.customer_name)}</b> • ${esc(o.phone)}</div>
      <div style="display:flex;gap:8px">${icon('pin')} ${esc(o.region)}, ${esc(o.address)}</div>
      ${o.lat && o.lng ? `<a href="https://www.google.com/maps?q=${o.lat},${o.lng}" target="_blank" style="display:inline-flex;gap:6px;margin-top:8px;color:var(--brand);font-weight:600">${icon('pin')} Xaritada ochish</a>` : ''}
      ${o.courier_info ? `<div style="display:flex;gap:8px;margin-top:6px">${icon('truck')} Kuryer: <b>${esc(o.courier_info.name)}</b> • ${esc(o.courier_info.phone)}</div>` : ''}
      <div style="display:flex;gap:14px;margin-top:8px;flex-wrap:wrap">
        <span class="badge ${o.paid ? 'badge-ok' : 'badge-gold'}">${o.paid ? '✓ To\'langan' : 'Yetkazishda to\'lov'}</span>
        <span class="badge badge-muted">${icon('card')} ${esc(o.payment_method)}${o.card_last4 ? ' ••' + o.card_last4 : ''}</span>
        ${o.eta_hours && !['yetkazildi', 'bekor'].includes(o.status) ? `<span class="badge badge-info">${icon('clock')} ~${o.eta_hours} soatda</span>` : ''}
      </div>
    </div>
    <div style="margin-bottom:14px">${o.items.map(i => `
      <div class="cart-row"><img src="${esc(i.image || placeholderImg(i.name))}" onerror="this.src='${placeholderImg(i.name)}'">
        <div class="cr-info"><h5>${esc(i.name)}</h5><div class="cr-meta">${i.size ? 'O\'lcham: ' + esc(i.size) + ' • ' : ''}${i.qty} × ${money(i.price)}</div></div>
        <span class="cr-price">${money(i.price * i.qty)}</span></div>`).join('')}</div>
    <div class="cart-summary"><span>Mahsulotlar</span><span>${money(o.subtotal)}</span></div>
    <div class="cart-summary"><span>Yetkazib berish</span><span>${o.delivery_fee ? money(o.delivery_fee) : 'Bepul'}</span></div>
    <div class="cart-summary total"><span>Jami</span><span>${money(o.total)}</span></div>
    <h4 style="margin:20px 0 4px">${icon('truck')} Yetkazib berish jarayoni</h4>
    <div class="timeline">${timeline}</div>
    ${!cancelled ? `<div style="margin-top:18px;padding-top:16px;border-top:1px dashed var(--border)">
      ${o.review ? `<h4 style="margin-bottom:8px">Sizning sharhingiz</h4><div class="review-card">${stars(o.review.rating)}<p style="margin-top:6px">${esc(o.review.comment)}</p>${o.review.reply ? `<div class="review-reply"><b>Do'kon javobi:</b> ${esc(o.review.reply)}</div>` : ''}</div>
        <button class="btn btn-soft btn-block btn-sm" style="margin-top:8px" data-review="${o.id}">Sharhni tahrirlash</button>`
      : `<button class="btn btn-brand btn-block" data-review="${o.id}">${icon('star')} Buyurtma haqida sharh qoldirish</button>`}
    </div>` : ''}
    ${['yangi', 'tasdiqlangan'].includes(o.status) ? `<button class="btn btn-ghost btn-block" style="margin-top:10px;color:var(--danger);border-color:var(--danger)" data-cancel="${o.id}">Buyurtmani bekor qilish</button>` : ''}
  `;
  openModal('order-modal');
}

// ---------------------------------------------------------------- PROFILE
async function renderProfile() {
  const root = $('#profile-root');
  if (!store.user) { root.innerHTML = gateHTML('Profilni ko\'rish uchun tizimga kiring'); return; }
  const u = store.user;
  let orders = []; try { orders = (await API.get('/orders')).orders; } catch {}
  let designs = []; try { designs = (await API.get('/designs')).designs; } catch {}
  const spent = orders.filter(o => o.status !== 'bekor').reduce((s, o) => s + o.total, 0);
  root.innerHTML = `
  <div class="prof-grid">
    <div class="prof-card">
      <div class="prof-av">${esc((u.name || 'U')[0].toUpperCase())}</div>
      <h3>${esc(u.name)}</h3>
      <p style="color:var(--muted);font-size:13.5px">${esc(u.email)}</p>
      <div class="stat-row">
        <div class="stat-box"><b>${orders.length}</b><span>Buyurtma</span></div>
        <div class="stat-box"><b>${designs.length}</b><span>Dizayn</span></div>
      </div>
      <div class="stat-box" style="margin-top:12px"><b>${money(spent)}</b><span>Jami xarid</span></div>
      <button class="btn btn-ghost btn-block" style="margin-top:16px;color:var(--danger);border-color:var(--danger)" id="logout-btn">${icon('logout')} Chiqish</button>
    </div>
    <div>
      <div class="panel" style="margin-bottom:18px">
        <h4>Shaxsiy ma'lumotlar</h4><p class="sub">Yetkazib berish uchun ma'lumotlaringizni to'ldiring</p>
        <form id="profile-form">
          <div class="form-row">
            <div class="field"><label>Ism-familiya</label><input class="input" name="name" value="${esc(u.name || '')}"></div>
            <div class="field"><label>Telefon</label><input class="input" name="phone" value="${esc(u.phone || '')}"></div>
          </div>
          <div class="form-row">
            <div class="field"><label>Viloyat</label><select class="input" name="region"><option value="">Tanlang...</option>${REGIONS.map(r => `<option ${u.region === r ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
            <div class="field"><label>Manzil</label><input class="input" name="address" value="${esc(u.address || '')}"></div>
          </div>
          <button class="btn btn-brand" type="submit">${icon('save')} Saqlash</button>
        </form>
      </div>
      <div class="panel">
        <h4>Mening dizaynlarim</h4><p class="sub">Dizayn studiyasida yaratgan kiyimlaringiz</p>
        <div id="my-designs">${designs.length ? '' : '<p style="color:var(--muted)">Hali dizayn yaratmadingiz. <a data-view="studio" style="color:var(--brand);cursor:pointer">Studiyaga o\'tish →</a></p>'}</div>
      </div>
    </div>
  </div>`;
  if (designs.length) $('#my-designs').innerHTML = `<div class="grid" style="grid-template-columns:repeat(3,1fr)">${designs.map(d => `
    <div class="card"><div class="card-media" style="aspect-ratio:1/1;background:${esc(d.base_color)}">${d.preview ? `<img src="${esc(d.preview)}" style="object-fit:contain">` : ''}</div>
    <div class="card-body"><h3 class="card-title">${esc(d.name)}</h3><div class="card-foot"><b class="price">${money(d.price)}</b>
    <button class="card-add" data-design-cart="${d.id}">${icon('cart')}</button></div></div></div>`).join('')}</div>`;
  $('#profile-form').onsubmit = async ev => {
    ev.preventDefault();
    const fd = Object.fromEntries(new FormData(ev.target).entries());
    try { const r = await API.put('/auth/profile', fd); store.user = r.user; updateAcct(); toast('Saqlandi', 'ok'); }
    catch (e) { toast(e.message, 'err'); }
  };
  $('#logout-btn').onclick = logout;
}
function gateHTML(msg) {
  return `<div class="gate">${icon('lock')}<h3>Kirish talab qilinadi</h3><p style="color:var(--muted);margin:8px 0 16px">${esc(msg)}</p><button class="btn btn-brand" onclick="openAuth()">Kirish / Ro'yxatdan o'tish</button></div>`;
}

// ---------------------------------------------------------------- AUTH
let authCtx = { method: 'email' };
function openAuth(tab = 'register') { renderAuth(tab); openModal('auth-modal'); }
function renderAuth(tab) {
  $$('#auth-tabs button').forEach(b => b.classList.toggle('active', b.dataset.auth === tab));
  $('#auth-title').textContent = tab === 'login' ? 'Kirish' : 'Ro\'yxatdan o\'tish';
  const body = $('#auth-body');
  if (tab === 'login') {
    body.innerHTML = `<form id="auth-form">
      <div class="field"><label>Email yoki telefon raqam</label><input class="input" name="email" placeholder="siz@gmail.com yoki +998901234567" required></div>
      <div class="field"><label>Parol</label><input class="input" name="password" type="password" placeholder="••••••" required></div>
      <button class="btn btn-brand btn-block btn-lg" type="submit">Kirish</button>
      <p class="hint">Hisobingiz yo'qmi? <b data-auth="register" style="cursor:pointer;color:var(--brand)">Ro'yxatdan o'ting</b></p>
      <p class="hint">Demo: <b>user@kiyim.uz / user123</b></p>
    </form>`;
    $('#auth-form').onsubmit = doLogin;
    return;
  }
  const m = authCtx.method;
  body.innerHTML = `
    <div class="tabs" id="regm-tabs" style="margin-bottom:16px">
      <button type="button" class="${m === 'email' ? 'active' : ''}" data-regm="email">${icon('mail')} Email</button>
      <button type="button" class="${m === 'phone' ? 'active' : ''}" data-regm="phone">${icon('phone')} Telefon</button>
    </div>
    <form id="auth-form">
      <div class="field"><label>Ism-familiya</label><input class="input" name="name" placeholder="Ismingiz" required></div>
      ${m === 'email'
      ? `<div class="field"><label>Email</label><input class="input" name="email" type="email" placeholder="siz@gmail.com" required></div>`
      : `<div class="field"><label>Telefon raqam</label>
           <div style="display:flex;gap:8px">
             <div class="input" style="width:96px;flex:none;display:flex;align-items:center;justify-content:center;font-weight:700;background:var(--surface-3)">🇺🇿 +998</div>
             <input class="input" id="reg-phone" inputmode="numeric" placeholder="90 123 45 67" style="flex:1" required>
           </div></div>`}
      <div class="field"><label>Parol</label><input class="input" name="password" type="password" placeholder="Kamida 5 belgi" required></div>
      <button class="btn btn-brand btn-block btn-lg" type="submit">${icon('check-circle')} Ro'yxatdan o'tish</button>
      <p class="hint">Hisobingiz bormi? <b data-auth="login" style="cursor:pointer;color:var(--brand)">Kiring</b></p>
    </form>`;
  $('#regm-tabs').onclick = e => { const b = e.target.closest('[data-regm]'); if (!b) return; authCtx.method = b.dataset.regm; renderAuth('register'); };
  const rp = $('#reg-phone');
  if (rp) rp.oninput = e => { const d = e.target.value.replace(/\D/g, '').slice(0, 9); e.target.value = d.replace(/(\d{2})(\d{0,3})(\d{0,2})(\d{0,2})/, (_, a, b, c, dd) => [a, b, c, dd].filter(Boolean).join(' ')); };
  $('#auth-form').onsubmit = doRegister;
}
async function doLogin(ev) {
  ev.preventDefault();
  const fd = Object.fromEntries(new FormData(ev.target).entries());
  const btn = ev.target.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Kirilmoqda...';
  try { await authSuccess(await API.post('/auth/login', fd)); }
  catch (e) { toast(e.message, 'err'); btn.disabled = false; btn.textContent = 'Kirish'; }
}
async function doRegister(ev) {
  ev.preventDefault();
  const fd = Object.fromEntries(new FormData(ev.target).entries());
  const payload = { method: authCtx.method, name: fd.name, password: fd.password };
  if (authCtx.method === 'email') payload.email = fd.email;
  else payload.phone = '+998' + (($('#reg-phone').value || '').replace(/\D/g, ''));
  const btn = ev.target.querySelector('button[type=submit]'); btn.disabled = true; btn.innerHTML = 'Ro\'yxatdan o\'tilmoqda...';
  try { await authSuccess(await API.post('/auth/register', payload)); }
  catch (e) { toast(e.message, 'err'); btn.disabled = false; btn.innerHTML = 'Ro\'yxatdan o\'tish'; }
}
async function authSuccess(r) {
  setToken(r.token); store.user = r.user; updateAcct(); await refreshCart();
  closeModals(); toast('Xush kelibsiz, ' + r.user.name + '! 🎉', 'ok');
}
async function restoreSession() {
  if (!state.token) { updateAcct(); return; }
  try {
    const r = await API.get('/auth/me');
    if (r.user) store.user = r.user; else setToken(null);
  } catch { /* tarmoq xatosi — tokenni saqlab qolamiz, chiqarib yubormaymiz */ }
  updateAcct(); await refreshCart();
}
function updateAcct() {
  const u = store.user;
  if (u) {
    $('#acct-av').textContent = (u.name || 'U')[0].toUpperCase();
    $('#acct-name').textContent = u.name.split(' ')[0];
    $('#acct-av').style.display = '';
  } else {
    $('#acct-av').textContent = ''; $('#acct-av').innerHTML = icon('user');
    $('#acct-name').textContent = 'Kirish';
  }
}
function logout() {
  API.post('/auth/logout').catch(() => {});
  setToken(null); store.user = null; store.cart = { items: [], count: 0, subtotal: 0, total: 0 };
  updateAcct(); updateCartBadge(); showView('home'); toast('Tizimdan chiqdingiz', 'info');
}

// ---------------------------------------------------------------- MODAL/DRAWER helpers
function openModal(id) { $('#overlay').classList.add('show'); $('#' + id).classList.add('show'); lockScroll(true); }
function openDrawer(id) { $('#overlay').classList.add('show'); $('#' + id).classList.add('show'); lockScroll(true); }
function closeModals() {
  $('#overlay').classList.remove('show');
  $$('.modal.show,.drawer.show,.mobile-menu.show').forEach(m => m.classList.remove('show'));
  lockScroll(false);
}

// ---------------------------------------------------------------- MOBILE MENU
function openMobileMenu() {
  const u = store.user;
  const active = ($('.view.active') || {}).id?.replace('view-', '');
  const links = NAV.map(n => `<a data-view="${n.view}" class="${n.view === active ? 'active' : ''}">${icon(n.icon)} ${n.label}</a>`).join('');
  $('#mobile-menu').innerHTML = `
    <div class="mm-head"><b style="font-family:var(--head);font-size:18px">Menyu</b><button class="modal-close" data-close>${icon('x')}</button></div>
    <div class="mm-search">${icon('search')}<input id="mm-search-input" placeholder="Qidirish..."></div>
    <div class="mm-links">
      ${links}
      <a data-courier-apply>${icon('send')} Kuryerlikka ishga kirish</a>
      <div class="mm-div"></div>
      ${u ? `<a data-view="profile">${icon('user')} ${esc(u.name.split(' ')[0])}</a><button id="mm-logout">${icon('logout')} Chiqish</button>`
        : `<button id="mm-auth">${icon('user')} Ro'yxatdan o'tish / Kirish</button>`}
      <div class="mm-div"></div>
      <div class="mm-panels">
        <a href="/admin" target="_blank">${icon('settings')} Admin panel</a>
        <a href="/courier" target="_blank">${icon('send')} Kuryer paneli</a>
      </div>
    </div>`;
  const mi = $('#mm-search-input');
  if (mi) mi.addEventListener('keydown', e => { if (e.key === 'Enter') { $('#search-input').value = e.target.value; closeModals(); doSearch(); } });
  const ml = $('#mm-logout'); if (ml) ml.onclick = () => { closeModals(); logout(); };
  const ma = $('#mm-auth'); if (ma) ma.onclick = () => { closeModals(); openAuth('register'); };
  $('#overlay').classList.add('show'); $('#mobile-menu').classList.add('show'); lockScroll(true);
}
function closeDrawer(id) { $('#' + id).classList.remove('show'); }

// ---------------------------------------------------------------- GLOBAL EVENTS
function bindGlobalEvents() {
  document.addEventListener('click', e => {
    const t = e.target;
    const viewEl = t.closest('[data-view]');
    if (viewEl) { showView(viewEl.dataset.view); closeModals(); return; }
    if (t.closest('[data-close]')) { closeModals(); return; }
    if (t.closest('#overlay')) { closeModals(); return; }
    if (t.closest('#hamburger')) { openMobileMenu(); return; }
    if (t.closest('#cart-btn')) { openCart(); return; }
    if (t.closest('#acct-btn')) { store.user ? showView('profile') : openAuth(); return; }
    if (t.closest('.theme-toggle')) { toggleTheme(); return; }

    const authTab = t.closest('[data-auth]'); if (authTab) { renderAuth(authTab.dataset.auth); return; }
    const goCat = t.closest('[data-gocat]'); if (goCat) { store.currentCat = goCat.dataset.gocat; showView('catalog'); return; }
    const catBtn = t.closest('[data-cat]'); if (catBtn) { store.currentCat = catBtn.dataset.cat; $$('#catalog-cats .chip').forEach(c => c.classList.toggle('active', c === catBtn)); loadCatalog(); return; }

    const act = t.closest('[data-action]');
    if (act) {
      const id = +act.dataset.id;
      if (act.dataset.action === 'view') openProduct(id);
      if (act.dataset.action === 'add') quickAdd(id, act.closest('.card'));
      if (act.dataset.action === 'like') react(id, 'like');
      if (act.dataset.action === 'dislike') react(id, 'dislike');
      if (act.dataset.action === 'tryon') { showView('tryon'); setTimeout(() => window.tryOnProduct && tryOnProduct(id), 300); }
      return;
    }
    const cq = t.closest('[data-cq]'); if (cq) { changeCartQty(+cq.dataset.cid, +cq.dataset.cq); return; }
    const crm = t.closest('[data-crm]'); if (crm) { removeCartItem(+crm.dataset.crm); return; }
    const ord = t.closest('[data-order]'); if (ord) { showOrderDetail(+ord.dataset.order); return; }
    const cancel = t.closest('[data-cancel]'); if (cancel) { cancelOrder(+cancel.dataset.cancel); return; }
    const dcart = t.closest('[data-design-cart]'); if (dcart) { addDesignToCart(+dcart.dataset.designCart); return; }
    const rev = t.closest('[data-review]'); if (rev) { openReview(+rev.dataset.review); return; }
    if (t.closest('[data-courier-apply]')) { openCourierApply(); return; }
  });

  $('#search-input').addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });
  $('#search-btn').addEventListener('click', doSearch);
  $('#sort-select').addEventListener('change', e => { store.currentSort = e.target.value; loadCatalog(); });
  $('#orders-refresh').addEventListener('click', renderOrders);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModals(); });
  window.addEventListener('hashchange', () => {
    const h = (location.hash || '').replace('#', '');
    if (h && $('#view-' + h) && !$('#view-' + h).classList.contains('active')) showView(h);
  });
}
function doSearch() {
  store.currentSearch = $('#search-input').value.trim();
  store.currentCat = 'all';
  showView('catalog');
}
async function cancelOrder(id) {
  if (!confirm('Buyurtmani bekor qilmoqchimisiz?')) return;
  try { const r = await API.post(`/orders/${id}/cancel`); toast('Bekor qilindi', 'info'); showOrderDetail(r.order); renderOrders(); }
  catch (e) { toast(e.message, 'err'); }
}
async function addDesignToCart(id) {
  if (!store.user) return openAuth();
  try { store.cart = await API.post('/cart', { design_id: id, qty: 1 }); updateCartBadge(); openCart(); toast('Dizayn savatga qo\'shildi', 'ok'); }
  catch (e) { toast(e.message, 'err'); }
}

// ---------------------------------------------------------------- REVIEW modal
let reviewSel = { id: null, rating: 5 };
async function openReview(orderId) {
  let existing = null;
  try { existing = (await API.get('/orders/' + orderId)).order.review; } catch {}
  reviewSel = { id: orderId, rating: existing ? existing.rating : 5 };
  $('#review-body').innerHTML = `
    <p style="color:var(--muted);font-size:14px;margin-bottom:6px">Mahsulot va xizmatimizni baholang</p>
    <div class="star-pick" id="star-pick">${[1, 2, 3, 4, 5].map(i => `<svg class="ico ${i <= reviewSel.rating ? 'on' : ''}" data-star="${i}" viewBox="0 0 24 24">${ICONS.star}</svg>`).join('')}</div>
    <div class="field"><textarea class="input" id="review-text" rows="4" placeholder="Fikringizni yozing...">${esc(existing ? existing.comment : '')}</textarea></div>
    <button class="btn btn-brand btn-block btn-lg" id="review-submit">${icon('send')} Yuborish</button>`;
  $('#star-pick').onclick = e => { const s = e.target.closest('[data-star]'); if (!s) return; reviewSel.rating = +s.dataset.star; $$('#star-pick .ico').forEach((x, i) => x.classList.toggle('on', i < reviewSel.rating)); };
  $('#review-submit').onclick = async () => {
    const comment = $('#review-text').value.trim();
    if (!comment) return toast('Sharh matnini yozing', 'err');
    try {
      await API.post(`/orders/${orderId}/review`, { rating: reviewSel.rating, comment });
      closeModals(); toast('Sharhingiz uchun rahmat! 🌟', 'ok'); loadReviews();
    } catch (e) { toast(e.message, 'err'); }
  };
  openModal('review-modal');
}

// ---------------------------------------------------------------- COURIER application
function openCourierApply() {
  const vehicles = ['Piyoda', 'Velosiped', 'Mototsikl (skuter)', 'Avtomobil'];
  $('#courier-apply-body').innerHTML = `
    <p style="color:var(--muted);font-size:14px;margin-bottom:16px">Bizning jamoaga qo'shiling! Arizangizni yuboring — admin ko'rib chiqib, sizga login-parol beradi.</p>
    <form id="courier-apply-form">
      <div class="field"><label>Ism-familiya *</label><input class="input" name="name" required></div>
      <div class="field"><label>Telefon *</label><input class="input" name="phone" placeholder="+998 90 123 45 67" required></div>
      <div class="field"><label>Hudud</label><select class="input" name="region">${REGIONS.map(r => `<option>${r}</option>`).join('')}</select></div>
      <div class="field"><label>Transport turi</label><select class="input" name="vehicle">${vehicles.map(v => `<option>${v}</option>`).join('')}</select></div>
      <div class="field"><label>Qo'shimcha (tajriba, vaqt)</label><textarea class="input" name="note" rows="2"></textarea></div>
      <button class="btn btn-brand btn-block btn-lg" type="submit">${icon('send')} Arizani yuborish</button>
    </form>`;
  $('#courier-apply-form').onsubmit = async ev => {
    ev.preventDefault();
    const fd = Object.fromEntries(new FormData(ev.target).entries());
    try { await API.post('/courier-applications', fd); closeModals(); toast('Arizangiz yuborildi! Tez orada bog\'lanamiz.', 'ok'); }
    catch (e) { toast(e.message, 'err'); }
  };
  openModal('courier-apply-modal');
}

// expose for tryon.js / design.js
window.App = { store, addToCart, openAuth, showView, refreshCart, updateCartBadge, toast, openCart };
window.openAuth = openAuth;

init();
