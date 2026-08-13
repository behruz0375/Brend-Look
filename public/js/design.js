// ==========================================================================
//  DIZAYN STUDIYASI — o'z kiyimingizni yarating (canvas jonli ko'rinish)
// ==========================================================================
const DS = {
  ready: false, garment: 'tshirt', color: '#ffffff', text: '', textColor: '#111827',
  textSize: 46, printImg: null, printDataUrl: '', canvas: null, ctx: null, price: 149000,
};

function initStudio(container) {
  if (DS.ready) return;
  DS.ready = true;
  container.innerHTML = `
  <div class="studio">
    <div class="stage" style="min-height:600px;display:grid;place-items:center;padding:20px">
      <canvas id="ds-canvas" width="500" height="580" style="max-width:100%;max-height:100%;border-radius:var(--r)"></canvas>
      <div class="stage-hint">${icon('sparkles')} Jonli ko'rinish — o'ng tomonda sozlang</div>
    </div>
    <div>
      <div class="panel" style="margin-bottom:16px">
        <h4>${icon('shirt')} Kiyim turi</h4>
        <div class="opt-grid" id="ds-garment" style="margin-top:12px">
          <div class="opt-tile on" data-g="tshirt">${icon('shirt')}<span>Futbolka</span></div>
          <div class="opt-tile" data-g="hoodie">${icon('shirt')}<span>Hudi</span></div>
        </div>
        <label style="font-size:13px;font-weight:600;color:var(--muted);display:block;margin:6px 0 8px">Asosiy rang</label>
        <div class="swatches" id="ds-colors"></div>
      </div>
      <div class="panel" style="margin-bottom:16px">
        <h4>${icon('type')} Matn qo'shish</h4>
        <div class="field" style="margin-top:10px"><input class="input" id="ds-text" placeholder="Matn kiriting (masalan: BOSS)" maxlength="18"></div>
        <div class="form-row">
          <div class="field"><label>Matn rangi</label><input type="color" class="input" id="ds-textcolor" value="#111827" style="height:44px;padding:4px"></div>
          <div class="field"><label>O'lcham</label><input type="range" class="range" id="ds-textsize" min="24" max="72" value="46" style="margin-top:14px"></div>
        </div>
      </div>
      <div class="panel">
        <h4>${icon('image')} Rasm / logo</h4>
        <p class="sub">Ko'krak qismiga rasm joylang (PNG/JPG)</p>
        <label class="btn btn-soft btn-block" style="cursor:pointer">${icon('upload')} Rasm yuklash
          <input type="file" id="ds-print" accept="image/*" hidden>
        </label>
        <button class="btn btn-ghost btn-block btn-sm" id="ds-clearprint" style="margin-top:8px">Rasmni olib tashlash</button>
        <div style="display:flex;gap:8px;margin-top:16px">
          <button class="btn btn-ghost btn-block" id="ds-3d">${icon('cube')} 3D</button>
          <button class="btn btn-soft btn-block" id="ds-save">${icon('save')} Saqlash</button>
        </div>
        <button class="btn btn-brand btn-block" style="margin-top:8px" id="ds-cart">${icon('cart')} Savatga qo'shish (${money(DS.price)})</button>
      </div>
    </div>
  </div>`;

  const palette = ['#ffffff', '#111827', '#6d5efc', '#ef4444', '#0ea5e9', '#16a34a', '#f0a52a', '#ec4899', '#334155', '#78350f'];
  $('#ds-colors').innerHTML = palette.map((c, i) => `<div class="swatch ${i === 0 ? 'on' : ''}" data-color="${c}" style="background:${c};box-shadow:inset 0 0 0 1px rgba(0,0,0,.1)"></div>`).join('');

  DS.canvas = $('#ds-canvas'); DS.ctx = DS.canvas.getContext('2d');
  bindStudio();
  renderGarment();
}

function bindStudio() {
  $('#ds-garment').onclick = e => { const t = e.target.closest('[data-g]'); if (!t) return; $$('#ds-garment .opt-tile').forEach(x => x.classList.remove('on')); t.classList.add('on'); DS.garment = t.dataset.g; renderGarment(); };
  $('#ds-colors').onclick = e => { const s = e.target.closest('[data-color]'); if (!s) return; $$('#ds-colors .swatch').forEach(x => x.classList.remove('on')); s.classList.add('on'); DS.color = s.dataset.color; renderGarment(); };
  $('#ds-text').oninput = e => { DS.text = e.target.value; renderGarment(); };
  $('#ds-textcolor').oninput = e => { DS.textColor = e.target.value; renderGarment(); };
  $('#ds-textsize').oninput = e => { DS.textSize = +e.target.value; renderGarment(); };
  $('#ds-print').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 4 * 1024 * 1024) return App.toast('Rasm 4MB dan katta', 'err');
    const rd = new FileReader();
    rd.onload = () => { DS.printDataUrl = rd.result; const img = new Image(); img.onload = () => { DS.printImg = img; renderGarment(); }; img.src = rd.result; };
    rd.readAsDataURL(f);
  };
  $('#ds-clearprint').onclick = () => { DS.printImg = null; DS.printDataUrl = ''; $('#ds-print').value = ''; renderGarment(); };
  $('#ds-3d').onclick = () => {
    App.showView('tryon');
    setTimeout(() => window.applyCustomGarment && applyCustomGarment({ garment: DS.garment === 'hoodie' ? 'hoodie' : 'tshirt', color: DS.color }), 300);
  };
  $('#ds-save').onclick = () => saveDesign(false);
  $('#ds-cart').onclick = () => saveDesign(true);
}

// ---------------------------------------------------------------- CANVAS RENDER
function renderGarment() {
  const ctx = DS.ctx, W = 500, H = 580;
  ctx.clearRect(0, 0, W, H);

  // fon
  ctx.save();
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(125,92,255,0.05)'); grad.addColorStop(1, 'rgba(34,211,238,0.05)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.restore();

  drawShirt(ctx, DS.garment, DS.color);

  // print
  if (DS.printImg) {
    const size = 180, cx = 250, cy = 300;
    const iw = DS.printImg.width, ih = DS.printImg.height, ratio = Math.min(size / iw, size / ih);
    const w = iw * ratio, h = ih * ratio;
    ctx.drawImage(DS.printImg, cx - w / 2, cy - h / 2, w, h);
  }

  // matn
  if (DS.text) {
    ctx.save();
    ctx.font = `800 ${DS.textSize}px Sora, Inter, sans-serif`;
    ctx.fillStyle = DS.textColor; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(DS.text, 250, DS.printImg ? 430 : 320);
    ctx.restore();
  }
}

function drawShirt(ctx, type, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = shade(color, -18);
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  // soya
  ctx.shadowColor = 'rgba(0,0,0,0.14)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10;

  const longSleeve = type === 'hoodie';
  ctx.beginPath();
  ctx.moveTo(185, 95);                          // chap yelka (bo'yin chapi)
  ctx.quadraticCurveTo(250, 145, 315, 95);       // bo'yin o'yig'i
  ctx.lineTo(360, 110);                          // o'ng yelka
  ctx.lineTo(440, 160);                          // o'ng yeng ustki
  if (longSleeve) { ctx.lineTo(415, 470); ctx.lineTo(350, 460); }
  else { ctx.lineTo(400, 250); ctx.lineTo(352, 232); }
  ctx.lineTo(352, 520);                          // o'ng yon pastga
  ctx.quadraticCurveTo(250, 540, 148, 520);      // etak
  ctx.lineTo(148, 232);                          // chap yon
  if (longSleeve) { ctx.lineTo(85, 460); ctx.lineTo(60, 470); ctx.lineTo(60, 160); }
  else { ctx.lineTo(100, 250); ctx.lineTo(60, 160); }
  ctx.lineTo(140, 110);                          // chap yelka
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.shadowColor = 'transparent';

  // bo'yin yoqasi
  ctx.beginPath();
  ctx.moveTo(185, 95); ctx.quadraticCurveTo(250, 150, 315, 95);
  ctx.quadraticCurveTo(250, 120, 185, 95);
  ctx.fillStyle = shade(color, -12); ctx.fill();

  // hudi qo'shimchalari
  if (type === 'hoodie') {
    // qalpoq
    ctx.beginPath();
    ctx.moveTo(190, 100); ctx.quadraticCurveTo(250, 40, 310, 100);
    ctx.quadraticCurveTo(250, 130, 190, 100); ctx.closePath();
    ctx.fillStyle = shade(color, -14); ctx.fill(); ctx.stroke();
    // cho'ntak
    ctx.beginPath();
    ctx.moveTo(185, 400); ctx.lineTo(315, 400); ctx.lineTo(300, 470); ctx.lineTo(200, 470); ctx.closePath();
    ctx.fillStyle = shade(color, -8); ctx.fill(); ctx.stroke();
    // ip
    ctx.strokeStyle = shade(color, -30); ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(235, 120); ctx.lineTo(232, 175); ctx.moveTo(265, 120); ctx.lineTo(268, 175); ctx.stroke();
  }
  // yeng buramalari
  ctx.strokeStyle = shade(color, -18); ctx.lineWidth = 2;
  ctx.restore();
}

function shade(hex, percent) {
  try {
    const c = hex.replace('#', '');
    let r = parseInt(c.substr(0, 2), 16), g = parseInt(c.substr(2, 2), 16), b = parseInt(c.substr(4, 2), 16);
    r = Math.max(0, Math.min(255, r + percent)); g = Math.max(0, Math.min(255, g + percent)); b = Math.max(0, Math.min(255, b + percent));
    return `rgb(${r},${g},${b})`;
  } catch { return hex; }
}

// ---------------------------------------------------------------- SAVE
async function saveDesign(addCart) {
  if (!store.user) { App.openAuth(); return App.toast('Dizayn saqlash uchun tizimga kiring', 'info'); }
  const name = prompt('Dizaynga nom bering:', DS.text ? DS.text + ' dizayni' : 'Mening dizaynim');
  if (name === null) return;
  const preview = DS.canvas.toDataURL('image/png');
  try {
    const r = await API.post('/designs', {
      name: name || 'Mening dizaynim', base_garment: DS.garment, base_color: DS.color,
      text: DS.text, text_color: DS.textColor, print: DS.printDataUrl, preview, price: DS.price,
    });
    App.toast('Dizayn saqlandi', 'ok');
    if (addCart) {
      store.cart = await API.post('/cart', { design_id: r.design.id, qty: 1 });
      App.updateCartBadge(); App.openCart();
      App.toast('Dizayn savatga qo\'shildi', 'ok');
    }
  } catch (e) { App.toast(e.message, 'err'); }
}

window.initStudio = initStudio;
