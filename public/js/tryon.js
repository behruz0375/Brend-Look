// ==========================================================================
//  3D VIRTUAL KIYINISH XONASI  (Three.js — parametrik maneken)
// ==========================================================================
const TO = {
  ready: false, scene: null, camera: null, renderer: null, group: null,
  bodyGroup: null, garmentGroup: null, raf: null, dragging: false, lastX: 0, lastY: 0,
  rotY: -0.35, rotX: 0, autoRotate: true, zoom: 6.4,
  product: null, garment: 'tshirt', color: '#6d5efc', skin: '#e7c9a9',
  build: 1, height: 1, container: null, gender: 'male', hair: '#1e150f',
};

function initTryOn(container) {
  TO.container = container;
  if (TO.ready) { onResize(); return; }

  container.innerHTML = `
    <div class="studio">
      <div class="stage" id="to-stage">
        <div class="stage-load" id="to-load">${icon('cube', 'spin')}<span style="margin-left:8px">3D sahna yuklanmoqda...</span></div>
        <div class="stage-hint">${icon('move')} Aylantirish uchun torting • g'ildirak — masshtab</div>
      </div>
      <div>
        <div class="panel" style="margin-bottom:16px">
          <h4>${icon('user')} Model</h4>
          <p class="sub">Kiyimni erkak yoki ayol modelga kiydiring</p>
          <div class="opt-grid" id="to-gender" style="grid-template-columns:1fr 1fr">
            <div class="opt-tile on" data-gender="male">${icon('user')}<span>Erkak</span></div>
            <div class="opt-tile" data-gender="female">${icon('user')}<span>Ayol</span></div>
          </div>
        </div>
        <div class="panel" style="margin-bottom:16px">
          <h4>${icon('shirt')} Kiyimni tanlang</h4>
          <p class="sub">Katalogdan mahsulot tanlang — modelga kiyintiramiz</p>
          <select class="input" id="to-product"></select>
          <div class="opt-grid" style="margin-top:14px" id="to-garment">
            ${garmentTile('tshirt', 'shirt', 'Futbolka')}
            ${garmentTile('hoodie', 'shirt', 'Hudi / Kurtka')}
            ${garmentTile('dress', 'user', 'Ko\'ylak')}
            ${garmentTile('pants', 'scissors', 'Shim / Jinsi')}
          </div>
          <label style="font-size:13px;font-weight:600;color:var(--muted);display:block;margin-bottom:8px">Kiyim rangi</label>
          <div class="swatches" id="to-colors"></div>
        </div>
        <div class="panel">
          <h4>${icon('ruler')} Tana o'lchamlari</h4>
          <p class="sub">Manekenni o'zingizga moslang</p>
          <div class="slider-row"><label>Bo'y <span id="to-h-val">O'rtacha</span></label><input type="range" class="range" id="to-height" min="0.9" max="1.12" step="0.01" value="1"></div>
          <div class="slider-row"><label>Gavda <span id="to-b-val">O'rtacha</span></label><input type="range" class="range" id="to-build" min="0.82" max="1.35" step="0.01" value="1"></div>
          <div class="slider-row"><label>Teri rangi</label><div class="swatches" id="to-skins"></div></div>
          <div class="slider-row"><label>Soch rangi</label><div class="swatches" id="to-hairs"></div></div>
          <div style="display:flex;gap:8px;margin-top:10px">
            <button class="btn btn-soft btn-block btn-sm" id="to-autorot">${icon('rotate')} Aylanish</button>
            <button class="btn btn-soft btn-block btn-sm" id="to-reset">${icon('refresh')} Boshlang'ich</button>
          </div>
          <button class="btn btn-brand btn-block" style="margin-top:10px" id="to-add">${icon('cart')} Buyurtma berish</button>
        </div>
      </div>
    </div>`;

  // swatches
  const palette = ['#6d5efc', '#111827', '#ffffff', '#ef4444', '#0ea5e9', '#16a34a', '#f0a52a', '#ec4899', '#78350f', '#334155'];
  $('#to-colors').innerHTML = palette.map((c, i) => `<div class="swatch ${i === 0 ? 'on' : ''}" data-color="${c}" style="background:${c}"></div>`).join('');
  const skins = ['#f2d3b6', '#e7c9a9', '#c99b70', '#a5673f', '#7a4a28'];
  $('#to-skins').innerHTML = skins.map((c, i) => `<div class="swatch ${i === 1 ? 'on' : ''}" data-skin="${c}" style="background:${c};width:30px;height:30px"></div>`).join('');
  const hairs = ['#1e150f', '#3b2417', '#6b4423', '#a86b32', '#111111', '#8a8a8a'];
  $('#to-hairs').innerHTML = hairs.map((c, i) => `<div class="swatch ${i === 0 ? 'on' : ''}" data-hair="${c}" style="background:${c};width:30px;height:30px"></div>`).join('');

  setupThree();
  buildBody();
  buildGarment();
  populateProducts();
  bindTryOnEvents();
  TO.ready = true;
  animate();
  setTimeout(() => { $('#to-load') && ($('#to-load').style.display = 'none'); onResize(); }, 200);
}

function garmentTile(id, ic, label) {
  return `<div class="opt-tile" data-garment="${id}">${icon(ic)}<span>${label}</span></div>`;
}

// ---------------------------------------------------------------- THREE setup
function setupThree() {
  const stage = $('#to-stage');
  const w = stage.clientWidth || 600, h = stage.clientHeight || 560;
  TO.scene = new THREE.Scene();
  TO.camera = new THREE.PerspectiveCamera(32, w / h, 0.1, 100);
  TO.camera.position.set(0, 0.05, TO.zoom);
  TO.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  TO.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  TO.renderer.setSize(w, h);
  if ('outputEncoding' in TO.renderer) TO.renderer.outputEncoding = THREE.sRGBEncoding;
  stage.appendChild(TO.renderer.domElement);

  TO.scene.add(new THREE.HemisphereLight(0xffffff, 0x4a4a6a, 0.95));
  const key = new THREE.DirectionalLight(0xffffff, 1.05); key.position.set(4, 8, 6); TO.scene.add(key);
  const fill = new THREE.DirectionalLight(0x99bbff, 0.4); fill.position.set(-5, 2, 3); TO.scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 0.6); rim.position.set(0, 4, -6); TO.scene.add(rim);

  TO.group = new THREE.Group();
  TO.scene.add(TO.group);

  // soft ground disc
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(1.2, 48),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.08 })
  );
  ground.rotation.x = -Math.PI / 2; ground.position.y = -1.02;
  TO.group.add(ground);
}

// ---------------------------------------------------------------- BODY
function mat(color, rough = 0.85, metal = 0) {
  return new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: rough, metalness: metal });
}
function limb(len, rTop, rBot, material) {
  const g = new THREE.Group();
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, 20), material);
  cyl.position.y = -len / 2; g.add(cyl);
  const s1 = new THREE.Mesh(new THREE.SphereGeometry(rTop, 16, 12), material); s1.position.y = 0; g.add(s1);
  const s2 = new THREE.Mesh(new THREE.SphereGeometry(rBot, 16, 12), material); s2.position.y = -len; g.add(s2);
  return g;
}
function buildBody() {
  if (TO.bodyGroup) { TO.group.remove(TO.bodyGroup); disposeGroup(TO.bodyGroup); }
  const b = new THREE.Group();
  const skinM = mat(TO.skin, 0.62);
  const hairM = mat(TO.hair, 0.7);
  const bw = TO.build;
  const female = TO.gender === 'female';

  // ---- TORSO (jinsga qarab profil) ----
  const prof = female
    ? [[0.145, 0.63], [0.165, 0.5], [0.2, 0.4], [0.135, 0.24], [0.13, 0.14], [0.175, 0.02], [0.185, -0.08]]
    : [[0.185, 0.63], [0.205, 0.48], [0.185, 0.3], [0.165, 0.16], [0.17, 0.04], [0.165, -0.08]];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0] * bw, p[1])), 34), skinM);
  torso.scale.z = female ? 0.56 : 0.6; torso.position.y = 0.33; b.add(torso);

  // ---- KO'KRAK (ayol) ----
  if (female) {
    [-1, 1].forEach(s => {
      const bu = new THREE.Mesh(new THREE.SphereGeometry(0.07 * bw, 18, 14), skinM);
      bu.position.set(0.062 * s, 0.455, 0.1); bu.scale.set(1, 0.9, 0.85); b.add(bu);
    });
  }

  // ---- SON / DUMBA ----
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry((female ? 0.205 : 0.17) * bw, 22, 16), skinM);
  pelvis.scale.set(1, 0.6, 0.6); pelvis.position.y = 0.13; b.add(pelvis);

  // ---- BO'YIN + BOSH ----
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.06, 0.09, 16), skinM); neck.position.y = 0.67; b.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 30, 26), skinM);
  head.scale.set(0.85, 1.08, 0.9); head.position.y = 0.79; b.add(head);
  // quloqlar
  [-1, 1].forEach(s => { const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), skinM); ear.position.set(0.105 * s, 0.78, 0); ear.scale.z = 0.6; b.add(ear); });

  // ---- YUZ ----
  const eyeW = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  const eyeD = new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.25 });
  [-1, 1].forEach(s => {
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10), eyeW);
    white.position.set(0.045 * s, 0.805, 0.098); white.scale.z = 0.5; b.add(white);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), eyeD);
    iris.position.set(0.045 * s, 0.805, 0.112); b.add(iris);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.008, 0.012), hairM);
    brow.position.set(0.045 * s, 0.842, 0.104); brow.rotation.z = s * 0.05; b.add(brow);
  });
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.045, 10), skinM);
  nose.rotation.x = Math.PI * 0.52; nose.position.set(0, 0.788, 0.115); b.add(nose);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.012, 0.01), mat(female ? '#c56b6b' : '#a05a50', 0.5));
  mouth.position.set(0, 0.745, 0.104); b.add(mouth);

  // ---- SOCH ----
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.132, 26, 22, 0, Math.PI * 2, 0, Math.PI * (female ? 0.62 : 0.55)), hairM);
  cap.scale.set(0.9, 1.06, 0.96); cap.position.y = 0.795; b.add(cap);
  if (female) {
    const back = new THREE.Mesh(new THREE.SphereGeometry(0.14, 22, 18), hairM);
    back.scale.set(0.92, 1.5, 0.55); back.position.set(0, 0.68, -0.05); b.add(back);
    [-1, 1].forEach(s => { const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.32, 12), hairM); strand.position.set(0.1 * s, 0.66, 0.01); strand.scale.z = 0.6; b.add(strand); });
  } else {
    const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.05, 0.12), hairM);
    fringe.position.set(0, 0.865, 0.06); fringe.scale.z = 0.9; b.add(fringe);
  }

  // ---- QO'LLAR ----
  const armR = female ? 0.052 : 0.062;
  const armLen = 0.33, shoulderX = (female ? 0.185 : 0.205) * bw;
  const mkArm = side => {
    const arm = new THREE.Group();
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(armR + 0.01, 14, 12), skinM); shoulder.position.set(shoulderX * side, 0.6, 0); arm.add(shoulder);
    const upper = limb(armLen, armR, armR * 0.85, skinM); upper.position.set(shoulderX * side, 0.6, 0); upper.rotation.z = side * 0.16;
    const fx = shoulderX * side + side * (armLen * Math.sin(0.16) + 0.02);
    const fore = limb(armLen, armR * 0.82, armR * 0.66, skinM); fore.position.set(fx, 0.6 - armLen * Math.cos(0.16), 0); fore.rotation.z = side * 0.05;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(armR * 0.9, 12, 10), skinM); hand.position.set(fx + side * 0.02, 0.6 - armLen * 2 + 0.03, 0); hand.scale.y = 1.3; arm.add(upper, fore, hand);
    return arm;
  };
  b.add(mkArm(-1), mkArm(1));

  // ---- OYOQLAR ----
  const legLen = 0.48, hipX = (female ? 0.1 : 0.09) * bw, legR = female ? 0.08 : 0.088;
  const mkLeg = side => {
    const leg = new THREE.Group();
    const thigh = limb(legLen, legR * bw, legR * 0.75, skinM); thigh.position.set(hipX * side, 0.1, 0);
    const shin = limb(legLen, legR * 0.7, legR * 0.5, skinM); shin.position.set(hipX * side, 0.1 - legLen, 0);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.055, 0.21), skinM);
    foot.position.set(hipX * side, 0.1 - 2 * legLen - 0.01, 0.06); foot.geometry.translate(0, 0, 0); leg.add(thigh, shin, foot);
    return leg;
  };
  b.add(mkLeg(-1), mkLeg(1));

  b.position.y = -0.52;
  b.scale.y = TO.height;
  TO.bodyGroup = b;
  TO.group.add(b);
}

// ---------------------------------------------------------------- GARMENT
function buildGarment() {
  if (TO.garmentGroup) { TO.group.remove(TO.garmentGroup); disposeGroup(TO.garmentGroup); }
  const g = new THREE.Group();
  const m = mat(TO.color, 0.72);
  const bw = TO.build;
  const t = TO.garment;
  const female = TO.gender === 'female';
  const shoulderX = (female ? 0.185 : 0.205) * bw;

  if (t === 'tshirt' || t === 'hoodie' || t === 'dress') {
    // torso shell (tanadan bir oz kattaroq — kiyim effekti)
    const bottom = t === 'dress' ? -0.32 : (t === 'hoodie' ? -0.18 : -0.1);
    const topR = female ? 0.19 : 0.215;
    const prof = [[topR, 0.65], [topR + 0.03, 0.5], [female ? 0.205 : 0.2, 0.3], [female ? 0.165 : 0.185, 0.1]];
    const pts = prof.map(p => new THREE.Vector2(p[0] * bw, p[1]));
    if (t === 'dress') { pts.push(new THREE.Vector2(0.18 * bw, 0), new THREE.Vector2(0.27 * bw, -0.18), new THREE.Vector2(0.35 * bw, bottom)); }
    else { pts.push(new THREE.Vector2((female ? 0.19 : 0.195) * bw, 0), new THREE.Vector2((female ? 0.2 : 0.2) * bw, bottom)); }
    const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), m);
    shell.scale.z = female ? 0.58 : 0.62; shell.position.y = 0.33; g.add(shell);

    // sleeves
    const sleeveLen = t === 'hoodie' ? 0.64 : 0.22;
    const mkSleeve = side => {
      const s = limb(sleeveLen, (female ? 0.07 : 0.08) * bw, t === 'hoodie' ? 0.052 : 0.065, m);
      s.position.set(shoulderX * side, 0.61, 0); s.rotation.z = side * 0.16; return s;
    };
    g.add(mkSleeve(-1), mkSleeve(1));

    // collar / hood
    if (t === 'hoodie') {
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.6), m);
      hood.position.y = 0.74; hood.position.z = -0.03; hood.scale.set(1.2, 1, 1.2); g.add(hood);
    } else {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 12, 24), m);
      collar.rotation.x = Math.PI / 2; collar.position.y = 0.63; collar.scale.z = 0.7; g.add(collar);
    }
  }

  if (t === 'pants') {
    const legLen = 0.48, hipX = (female ? 0.1 : 0.09) * bw;
    const mkPant = side => {
      const p = new THREE.Group();
      const thigh = limb(legLen, (female ? 0.095 : 0.1) * bw, 0.078, m); thigh.position.set(hipX * side, 0.12, 0);
      const shin = limb(legLen, 0.076, 0.058, m); shin.position.set(hipX * side, 0.12 - legLen, 0);
      p.add(thigh, shin); return p;
    };
    const waist = new THREE.Mesh(new THREE.SphereGeometry((female ? 0.215 : 0.19) * bw, 22, 16), m);
    waist.scale.set(1, 0.62, 0.62); waist.position.y = 0.16; g.add(waist);
    g.add(mkPant(-1), mkPant(1));
  }

  g.position.y = -0.55;
  g.scale.y = TO.height;
  TO.garmentGroup = g;
  TO.group.add(g);
}

function disposeGroup(grp) {
  grp.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
}

// ---------------------------------------------------------------- LOOP
function animate() {
  TO.raf = requestAnimationFrame(animate);
  if (TO.autoRotate && !TO.dragging) TO.rotY += 0.006;
  TO.group.rotation.y = TO.rotY;
  TO.group.rotation.x = TO.rotX;

  const t = performance.now() * 0.001;
  // Aylanish tezligiga qarab kiyim tebranishi (sway)
  const vel = TO.rotY - (TO._prevRotY ?? TO.rotY); TO._prevRotY = TO.rotY;
  TO._sway = (TO._sway || 0) * 0.86 + vel * 1.4;
  TO._sway = Math.max(-0.13, Math.min(0.13, TO._sway));
  const idle = Math.sin(t * 1.6) * 0.012;
  if (TO.garmentGroup) { TO.garmentGroup.rotation.z = TO._sway + idle; TO.garmentGroup.rotation.x = Math.cos(t * 1.3) * 0.006; }
  // Nafas olish — jonliroq ko'rinish uchun mayin harakat
  if (TO.bodyGroup) TO.bodyGroup.position.y = -0.52 + Math.sin(t * 1.1) * 0.004;

  TO.camera.position.z += (TO.zoom - TO.camera.position.z) * 0.1;
  TO.renderer.render(TO.scene, TO.camera);
}

function onResize() {
  if (!TO.renderer) return;
  const stage = $('#to-stage'); if (!stage) return;
  const w = stage.clientWidth, h = stage.clientHeight || 560;
  TO.camera.aspect = w / h; TO.camera.updateProjectionMatrix();
  TO.renderer.setSize(w, h);
}

// ---------------------------------------------------------------- EVENTS
function bindTryOnEvents() {
  const stage = $('#to-stage'), canvas = TO.renderer.domElement;
  const down = e => { TO.dragging = true; const p = e.touches ? e.touches[0] : e; TO.lastX = p.clientX; TO.lastY = p.clientY; };
  const move = e => {
    if (!TO.dragging) return;
    const p = e.touches ? e.touches[0] : e;
    TO.rotY += (p.clientX - TO.lastX) * 0.01;
    TO.rotX = Math.max(-0.5, Math.min(0.5, TO.rotX + (p.clientY - TO.lastY) * 0.005));
    TO.lastX = p.clientX; TO.lastY = p.clientY;
  };
  const up = () => TO.dragging = false;
  canvas.addEventListener('mousedown', down); window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  canvas.addEventListener('touchstart', down, { passive: true }); canvas.addEventListener('touchmove', move, { passive: true }); canvas.addEventListener('touchend', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); TO.zoom = Math.max(4, Math.min(9, TO.zoom + Math.sign(e.deltaY) * 0.4)); }, { passive: false });
  window.addEventListener('resize', onResize);

  $('#to-gender').onclick = e => { const t = e.target.closest('[data-gender]'); if (!t) return; $$('#to-gender .opt-tile').forEach(x => x.classList.remove('on')); t.classList.add('on'); TO.gender = t.dataset.gender; buildBody(); buildGarment(); };
  $('#to-hairs').onclick = e => { const s = e.target.closest('[data-hair]'); if (!s) return; $$('#to-hairs .swatch').forEach(x => x.classList.remove('on')); s.classList.add('on'); TO.hair = s.dataset.hair; buildBody(); };
  $('#to-garment').onclick = e => { const t = e.target.closest('[data-garment]'); if (!t) return; setGarmentType(t.dataset.garment); };
  $('#to-colors').onclick = e => { const s = e.target.closest('[data-color]'); if (!s) return; $$('#to-colors .swatch').forEach(x => x.classList.remove('on')); s.classList.add('on'); TO.color = s.dataset.color; buildGarment(); };
  $('#to-skins').onclick = e => { const s = e.target.closest('[data-skin]'); if (!s) return; $$('#to-skins .swatch').forEach(x => x.classList.remove('on')); s.classList.add('on'); TO.skin = s.dataset.skin; buildBody(); };
  $('#to-height').oninput = e => { TO.height = +e.target.value; $('#to-h-val').textContent = e.target.value < 0.97 ? 'Past' : e.target.value > 1.05 ? 'Baland' : 'O\'rtacha'; buildBody(); buildGarment(); };
  $('#to-build').oninput = e => { TO.build = +e.target.value; $('#to-b-val').textContent = e.target.value < 0.92 ? 'Nozik' : e.target.value > 1.12 ? 'To\'la' : 'O\'rtacha'; buildBody(); buildGarment(); };
  $('#to-autorot').onclick = () => { TO.autoRotate = !TO.autoRotate; $('#to-autorot').classList.toggle('btn-brand', TO.autoRotate); };
  $('#to-reset').onclick = () => { TO.rotY = -0.35; TO.rotX = 0; TO.zoom = 6.4; };
  $('#to-product').onchange = e => tryOnProduct(+e.target.value);
  $('#to-add').onclick = () => {
    if (!TO.product) return App.toast('Avval mahsulot tanlang', 'info');
    App.addToCart(TO.product.id, 1, '', TO.color);
  };
  $('#to-autorot').classList.add('btn-brand');
}

function setGarmentType(t) {
  TO.garment = t;
  $$('#to-garment .opt-tile').forEach(x => x.classList.toggle('on', x.dataset.garment === t));
  buildGarment();
}

// ---------------------------------------------------------------- PRODUCTS
function populateProducts() {
  const sel = $('#to-product');
  if (!sel) return;
  const ps = (typeof store !== 'undefined' && store.products) || [];
  sel.innerHTML = '<option value="">— Kiyim tanlang —</option>' +
    ps.filter(p => guessGarment(p) !== 'other').map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
}
function guessGarment(p) {
  const n = ((p.name || '') + ' ' + (p.category || '')).toLowerCase();
  if (/jinsi|shim|shortik|short|trouser|pant/.test(n)) return 'pants';
  if (/ko'ylak|koylak|libos|dress|kardigan/.test(n)) return 'dress';
  if (/hudi|tolstovka|hoodie|kurtka|palto|kostyum|sviter/.test(n)) return 'hoodie';
  return 'tshirt';
}
function tryOnProduct(id) {
  if (!TO.ready) initTryOn($('#tryon-root'));
  const p = (typeof store !== 'undefined') && store.products.find(x => x.id === id);
  if (!p) return;
  TO.product = p;
  const sel = $('#to-product'); if (sel) sel.value = id;
  setGarmentType(guessGarment(p));
  const col = (p.colors && p.colors[0]) || TO.color;
  TO.color = col;
  $$('#to-colors .swatch').forEach(x => x.classList.toggle('on', x.dataset.color.toLowerCase() === col.toLowerCase()));
  // agar rang paletda bo'lmasa, dinamik qo'shamiz
  if (![...$$('#to-colors .swatch')].some(x => x.classList.contains('on'))) {
    const box = $('#to-colors');
    box.insertAdjacentHTML('afterbegin', `<div class="swatch on" data-color="${col}" style="background:${col}"></div>`);
  }
  buildGarment();
  App.toast(`"${p.name}" kiyintirildi`, 'ok');
}

// dizayn studiyasi uchun
function applyCustomGarment(opts) {
  if (!TO.ready) initTryOn($('#tryon-root'));
  if (opts.garment) setGarmentType(opts.garment);
  if (opts.color) { TO.color = opts.color; buildGarment(); }
  TO.product = null;
}

window.initTryOn = initTryOn;
window.tryOnProduct = tryOnProduct;
window.applyCustomGarment = applyCustomGarment;
