// ==========================================================================
//  API — barcha endpointlar
// ==========================================================================
import { db, hashPassword, verifyPassword } from './db.js';
import { createSession, destroySession, userFromReq, tokenFromReq } from './auth.js';
import { sendMail, sendSms } from './mailer.js';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';
import { writeFileSync, mkdirSync } from 'node:fs';
import crypto from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const UPLOAD_DIR = join(__dirname, '..', 'uploads');
mkdirSync(UPLOAD_DIR, { recursive: true });

// ---- Yordamchilar ---------------------------------------------------------
class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const err = (status, msg) => { throw new ApiError(status, msg); };
const now = () => new Date().toISOString();
const safeJson = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

function requireUser(user) { if (!user) err(401, 'Avval tizimga kiring'); return user; }
function requireAdmin(user) {
  if (!user) err(401, 'Avval tizimga kiring');
  if (user.role !== 'admin') err(403, 'Faqat admin uchun');
  return user;
}
function requireCourier(user) {
  if (!user) err(401, 'Avval tizimga kiring');
  if (user.role !== 'courier' && user.role !== 'admin') err(403, 'Faqat kuryer uchun');
  return user;
}
// Luhn algoritmi — karta raqamini tekshirish
function luhnValid(num) {
  const s = String(num || '').replace(/\D/g, '');
  if (s.length < 13 || s.length > 19) return false;
  let sum = 0, alt = false;
  for (let i = s.length - 1; i >= 0; i--) {
    let d = +s[i]; if (alt) { d *= 2; if (d > 9) d -= 9; } sum += d; alt = !alt;
  }
  return sum % 10 === 0;
}

const ORDER_STATUSES = ['yangi', 'tasdiqlangan', 'tayyorlanmoqda', "yo'lda", 'yetkazildi', 'bekor'];

function serializeProduct(p) {
  if (!p) return p;
  return {
    ...p,
    sizes: safeJson(p.sizes, []),
    colors: safeJson(p.colors, []),
    active: !!p.active,
    discount: p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0,
  };
}

function getSettings() {
  const rows = db.prepare('SELECT key,value FROM settings').all();
  const o = {};
  for (const r of rows) o[r.key] = r.value;
  return o;
}
// Public sozlamalar — maxfiy kalitlar (smtp_pass, sms_token) chiqmasin
function publicSettings() {
  const all = getSettings();
  const pub = ['store_name', 'store_suffix', 'tagline', 'hero_title', 'hero_subtitle', 'phone',
    'telegram', 'instagram', 'facebook', 'delivery_fee', 'free_delivery_threshold', 'delivery_hours', 'currency', 'about', 'otp_mode'];
  const o = {}; for (const k of pub) if (k in all) o[k] = all[k];
  return o;
}

function publicUser(u) {
  if (!u) return null;
  return { id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role,
           address: u.address, region: u.region, reg_method: u.reg_method, login: u.login };
}

function orderWithDetails(order) {
  const items = db.prepare('SELECT * FROM order_items WHERE order_id=?').all(order.id);
  const events = db.prepare('SELECT * FROM delivery_events WHERE order_id=? ORDER BY id ASC').all(order.id);
  const review = db.prepare('SELECT * FROM reviews WHERE order_id=?').get(order.id) || null;
  const courier = order.courier_id ? db.prepare('SELECT id,name,phone FROM users WHERE id=?').get(order.courier_id) : null;
  return { ...order, items, events, review, courier_info: courier };
}

// ==========================================================================
//  ASOSIY ROUTER
// ==========================================================================
export async function routeApi(ctx) {
  const { method, segments, query, body, req } = ctx;
  const user = userFromReq(req);
  const [r0, r1, r2, r3] = segments; // /api/<r0>/<r1>/<r2>...

  // ---------------- AUTH ----------------
  if (r0 === 'auth') {
    if (r1 === 'register' && r2 === 'start' && method === 'POST') return authRegisterStart(body);
    if (r1 === 'register' && r2 === 'verify' && method === 'POST') return authRegisterVerify(body);
    if (r1 === 'register' && r2 === 'resend' && method === 'POST') return authResend(body);
    if (r1 === 'register' && !r2 && method === 'POST') return authRegister(body);
    if (r1 === 'login' && method === 'POST') return authLogin(body);
    if (r1 === 'logout' && method === 'POST') { destroySession(tokenFromReq(req)); return { ok: true }; }
    if (r1 === 'me' && method === 'GET') return { user: publicUser(user) };
    if (r1 === 'profile' && method === 'PUT') return updateProfile(user, body);
  }

  // ---------------- SETTINGS ----------------
  if (r0 === 'settings' && method === 'GET') return { settings: publicSettings() };

  // ---------------- CATEGORIES ----------------
  if (r0 === 'categories') {
    if (method === 'GET') return { categories: db.prepare('SELECT * FROM categories ORDER BY sort,id').all() };
    if (method === 'POST') { requireAdmin(user); return createCategory(body); }
    if (r1 && method === 'PUT') { requireAdmin(user); return updateCategory(+r1, body); }
    if (r1 && method === 'DELETE') { requireAdmin(user); return deleteCategory(+r1); }
  }

  // ---------------- REVIEWS (public list) ----------------
  if (r0 === 'reviews' && !r1 && method === 'GET') return { reviews: recentReviews() };

  // ---------------- PRODUCTS (public) ----------------
  if (r0 === 'products') {
    if (!r1 && method === 'GET') return listProducts(query);
    if (r1 && r2 === 'reviews' && method === 'GET') return { reviews: productReviews(+r1) };
    if (r1 && !r2 && method === 'GET') return getProduct(+r1);
    if (r1 && r2 === 'react' && method === 'POST') { requireUser(user); return reactProduct(user, +r1, body); }
    if (!r1 && method === 'POST') { requireAdmin(user); return createProduct(body); }
    if (r1 && !r2 && method === 'PUT') { requireAdmin(user); return updateProduct(+r1, body); }
    if (r1 && !r2 && method === 'DELETE') { requireAdmin(user); return deleteProduct(+r1); }
  }

  // ---------------- CART ----------------
  if (r0 === 'cart') {
    requireUser(user);
    if (!r1 && method === 'GET') return getCart(user);
    if (!r1 && method === 'POST') return addToCart(user, body);
    if (!r1 && method === 'DELETE') return clearCart(user);
    if (r1 && method === 'PUT') return updateCartItem(user, +r1, body);
    if (r1 && method === 'DELETE') return removeCartItem(user, +r1);
  }

  // ---------------- ORDERS ----------------
  if (r0 === 'orders') {
    requireUser(user);
    if (!r1 && method === 'POST') return createOrder(user, body);
    if (!r1 && method === 'GET') return listMyOrders(user);
    if (r1 && !r2 && method === 'GET') return getOrder(user, +r1);
    if (r1 && r2 === 'track' && method === 'GET') return trackOrder(user, +r1);
    if (r1 && r2 === 'cancel' && method === 'POST') return cancelOrder(user, +r1);
    if (r1 && r2 === 'review' && method === 'POST') return addReview(user, +r1, body);
  }

  // ---------------- COURIER APPLICATIONS (public apply) ----------------
  if (r0 === 'courier-applications' && method === 'POST') return applyCourier(body);

  // ---------------- COURIER PANEL ----------------
  if (r0 === 'courier') {
    requireCourier(user);
    if (r1 === 'orders' && !r2 && method === 'GET') return courierOrders(user);
    if (r1 === 'me' && method === 'GET') return courierStats(user);
    if (r1 === 'orders' && r2 && r3 === 'accept' && method === 'POST') return courierAccept(user, +r2);
    if (r1 === 'orders' && r2 && r3 === 'status' && method === 'PUT') return courierSetStatus(user, +r2, body);
  }

  // ---------------- DESIGNS ----------------
  if (r0 === 'designs') {
    requireUser(user);
    if (!r1 && method === 'GET') return { designs: db.prepare('SELECT * FROM designs WHERE user_id=? ORDER BY id DESC').all(user.id) };
    if (!r1 && method === 'POST') return saveDesign(user, body);
    if (r1 && method === 'GET') return getDesign(user, +r1);
    if (r1 && method === 'DELETE') return deleteDesign(user, +r1);
  }

  // ---------------- UPLOAD ----------------
  if (r0 === 'upload' && method === 'POST') { requireUser(user); return uploadImage(body); }

  // ---------------- ADMIN ----------------
  if (r0 === 'admin') {
    requireAdmin(user);
    if (r1 === 'stats' && method === 'GET') return adminStats();
    if (r1 === 'products' && method === 'GET') return { products: db.prepare('SELECT * FROM products ORDER BY id DESC').all().map(serializeProduct) };
    if (r1 === 'orders' && !r2 && method === 'GET') return adminOrders(query);
    if (r1 === 'orders' && r2 && r3 === 'status' && method === 'PUT') return adminUpdateOrderStatus(+r2, body);
    if (r1 === 'users' && !r2 && method === 'GET') return adminUsers();
    if (r1 === 'users' && r2 && method === 'PUT') return adminUpdateUser(+r2, body);
    if (r1 === 'users' && r2 && method === 'DELETE') return adminDeleteUser(user, +r2);
    if (r1 === 'designs' && method === 'GET') return { designs: db.prepare('SELECT d.*, u.name AS user_name FROM designs d LEFT JOIN users u ON u.id=d.user_id ORDER BY d.id DESC').all() };
    if (r1 === 'settings' && method === 'GET') return { settings: getSettings() };
    if (r1 === 'settings' && method === 'PUT') return adminUpdateSettings(body);
    // couriers
    if (r1 === 'couriers' && !r2 && method === 'GET') return adminCouriers();
    if (r1 === 'couriers' && !r2 && method === 'POST') return adminCreateCourier(body);
    if (r1 === 'couriers' && r2 && method === 'PUT') return adminUpdateCourier(+r2, body);
    if (r1 === 'couriers' && r2 && method === 'DELETE') return adminDeleteCourier(+r2);
    // courier applications
    if (r1 === 'courier-applications' && !r2 && method === 'GET') return { applications: db.prepare('SELECT * FROM courier_applications ORDER BY id DESC').all() };
    if (r1 === 'courier-applications' && r2 && method === 'PUT') return adminHandleApplication(+r2, body);
    // reviews
    if (r1 === 'reviews' && !r2 && method === 'GET') return { reviews: adminReviews() };
    if (r1 === 'reviews' && r2 && method === 'PUT') return adminReplyReview(+r2, body);
    if (r1 === 'reviews' && r2 && method === 'DELETE') { db.prepare('DELETE FROM reviews WHERE id=?').run(+r2); return { ok: true }; }
  }

  err(404, 'Endpoint topilmadi: ' + segments.join('/'));
}

// ==========================================================================
//  AUTH handlerlar
// ==========================================================================
// ---- Telefon / kod yordamchilari ----
const UZ_PREFIX = ['20', '33', '50', '55', '61', '62', '65', '66', '67', '69', '70', '71', '72', '73', '74', '75', '76', '77', '78', '79', '88', '90', '91', '93', '94', '95', '97', '98', '99'];
function normalizePhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.startsWith('998')) d = d.slice(3);
  if (d.length !== 9) return null;
  return '+998' + d;
}
function validUzPhone(ph) { const d = ph.replace(/\D/g, '').slice(3); return d.length === 9 && UZ_PREFIX.includes(d.slice(0, 2)); }
function genCode() { return String(Math.floor(100000 + (crypto.randomBytes(3).readUIntBE(0, 3) % 900000))); }
function escH(s) { return String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }

async function deliverCode(method, target, code, name) {
  const s = getSettings();
  if (s.otp_mode === 'auto') {
    if (method === 'email') {
      await sendMail({ host: s.smtp_host, port: s.smtp_port, user: s.smtp_user, pass: s.smtp_pass, from: s.smtp_from || s.smtp_user },
        { to: target, subject: 'Kiyim Bozor — tasdiqlash kodi', html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto"><h2 style="color:#6d5efc">Kiyim Bozor</h2><p>Salom, ${escH(name)}!</p><p>Ro'yxatdan o'tishni yakunlash uchun tasdiqlash kodi:</p><p style="font-size:32px;font-weight:bold;letter-spacing:6px;color:#111">${code}</p><p style="color:#888;font-size:13px">Kod 10 daqiqa amal qiladi. Agar bu siz bo'lmasangiz, e'tiborsiz qoldiring.</p></div>` });
    } else {
      await sendSms({ url: s.sms_url, token: s.sms_token, from: s.sms_from }, { phone: target, text: `Kiyim Bozor tasdiqlash kodi: ${code}` });
    }
    return { demo: false };
  }
  return { demo: true };
}

async function authRegisterStart(b) {
  const method = b.method === 'phone' ? 'phone' : 'email';
  const name = (b.name || '').trim();
  const password = b.password || '';
  if (name.length < 2) err(400, 'Ism-familiyani kiriting');
  if (password.length < 5) err(400, 'Parol kamida 5 ta belgi bo\'lsin');
  let target, email = '', phone = '';
  if (method === 'email') {
    email = (b.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) err(400, 'Email noto\'g\'ri');
    if (db.prepare('SELECT id FROM users WHERE email=?').get(email)) err(409, 'Bu email allaqachon ro\'yxatdan o\'tgan');
    target = email;
  } else {
    phone = normalizePhone(b.phone);
    if (!phone || !validUzPhone(phone)) err(400, 'Telefon raqami noto\'g\'ri. Format: +998 XX XXX XX XX');
    if (db.prepare('SELECT id FROM users WHERE phone=?').get(phone)) err(409, 'Bu raqam allaqachon ro\'yxatdan o\'tgan');
    target = phone;
  }
  const code = genCode();
  const data = JSON.stringify({ name, method, email, phone, region: (b.region || '').trim(), password_hash: hashPassword(password) });
  db.prepare('DELETE FROM otp_codes WHERE target=?').run(target);
  db.prepare('INSERT INTO otp_codes(target,method,code,data,expires_at,created_at) VALUES(?,?,?,?,?,?)')
    .run(target, method, code, data, new Date(Date.now() + 10 * 60 * 1000).toISOString(), now());
  let delivery;
  try { delivery = await deliverCode(method, target, code, name); }
  catch (e) { db.prepare('DELETE FROM otp_codes WHERE target=?').run(target); err(502, 'Kodni yuborib bo\'lmadi: ' + e.message + '. Sozlamalarni tekshiring yoki demo rejimdan foydalaning.'); }
  return { pending: true, target, method, demo: delivery.demo, code: delivery.demo ? code : undefined };
}

async function authResend(b) {
  const target = (b.target || '').trim();
  const row = db.prepare('SELECT * FROM otp_codes WHERE target=?').get(target);
  if (!row) err(400, 'Avval ro\'yxatdan o\'tishni boshlang');
  const code = genCode();
  db.prepare('UPDATE otp_codes SET code=?,attempts=0,expires_at=? WHERE id=?').run(code, new Date(Date.now() + 10 * 60 * 1000).toISOString(), row.id);
  const d = JSON.parse(row.data);
  let delivery; try { delivery = await deliverCode(row.method, target, code, d.name); } catch (e) { err(502, e.message); }
  return { pending: true, target, method: row.method, demo: delivery.demo, code: delivery.demo ? code : undefined };
}

function authRegisterVerify(b) {
  const target = (b.target || '').trim();
  const code = (b.code || '').trim();
  const row = db.prepare('SELECT * FROM otp_codes WHERE target=?').get(target);
  if (!row) err(400, 'Kod topilmadi. Qaytadan ro\'yxatdan o\'ting.');
  if (new Date(row.expires_at) < new Date()) { db.prepare('DELETE FROM otp_codes WHERE id=?').run(row.id); err(400, 'Kod muddati tugagan. Qaytadan urining.'); }
  if (row.attempts >= 5) { db.prepare('DELETE FROM otp_codes WHERE id=?').run(row.id); err(429, 'Juda ko\'p noto\'g\'ri urinish. Qaytadan boshlang.'); }
  if (row.code !== code) { db.prepare('UPDATE otp_codes SET attempts=attempts+1 WHERE id=?').run(row.id); err(400, 'Tasdiqlash kodi xato'); }
  const d = JSON.parse(row.data);
  const email = d.method === 'phone' ? 'p' + d.phone.replace(/\D/g, '') + '@phone.local' : d.email;
  const res = db.prepare(`INSERT INTO users(name,email,phone,password_hash,role,region,reg_method,verified,created_at)
    VALUES(?,?,?,?,'user',?,?,1,?)`).run(d.name, email, d.phone, d.password_hash, d.region || '', d.method, now());
  db.prepare('DELETE FROM otp_codes WHERE id=?').run(row.id);
  const id = Number(res.lastInsertRowid);
  const token = createSession(id);
  return { token, user: publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(id)) };
}

// Darhol ro'yxatdan o'tish (kodsiz) — email yoki telefon
function authRegister(b) {
  const method = b.method === 'phone' ? 'phone' : 'email';
  const name = (b.name || '').trim();
  const password = b.password || '';
  if (name.length < 2) err(400, 'Ism-familiyani kiriting');
  if (password.length < 5) err(400, 'Parol kamida 5 ta belgi bo\'lsin');
  let email = '', phone = '';
  if (method === 'email') {
    email = (b.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) err(400, 'Email noto\'g\'ri');
    if (db.prepare('SELECT id FROM users WHERE email=?').get(email)) err(409, 'Bu email allaqachon ro\'yxatdan o\'tgan');
  } else {
    phone = normalizePhone(b.phone);
    if (!phone || !validUzPhone(phone)) err(400, 'Telefon raqami noto\'g\'ri. Format: +998 XX XXX XX XX');
    if (db.prepare('SELECT id FROM users WHERE phone=?').get(phone)) err(409, 'Bu raqam allaqachon ro\'yxatdan o\'tgan');
    email = 'p' + phone.replace(/\D/g, '') + '@phone.local';
  }
  const res = db.prepare(`INSERT INTO users(name,email,phone,password_hash,role,reg_method,verified,created_at)
                          VALUES(?,?,?,?,'user',?,1,?)`).run(name, email, phone, hashPassword(password), method, now());
  const id = Number(res.lastInsertRowid);
  return { token: createSession(id), user: publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(id)) };
}

function authLogin(b) {
  const idf = (b.email || b.identifier || b.login || '').trim();
  const password = b.password || '';
  let u;
  if (idf.includes('@')) u = db.prepare('SELECT * FROM users WHERE email=?').get(idf.toLowerCase());
  else {
    const ph = normalizePhone(idf);
    if (ph) u = db.prepare('SELECT * FROM users WHERE phone=?').get(ph);
    if (!u) u = db.prepare("SELECT * FROM users WHERE login=? AND login!=''").get(idf);
  }
  if (!u || !verifyPassword(password, u.password_hash)) err(401, 'Login yoki parol xato');
  if (u.blocked) err(403, 'Hisobingiz bloklangan');
  return { token: createSession(u.id), user: publicUser(u) };
}

function updateProfile(user, b) {
  requireUser(user);
  const name = (b.name ?? user.name).trim();
  const phone = (b.phone ?? user.phone).trim();
  const region = (b.region ?? user.region).trim();
  const address = (b.address ?? user.address).trim();
  db.prepare('UPDATE users SET name=?,phone=?,region=?,address=? WHERE id=?')
    .run(name, phone, region, address, user.id);
  if (b.email) {
    const email = String(b.email).trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) err(400, 'Email noto\'g\'ri');
    if (db.prepare('SELECT id FROM users WHERE email=? AND id!=?').get(email, user.id)) err(409, 'Bu email band');
    db.prepare('UPDATE users SET email=? WHERE id=?').run(email, user.id);
  }
  if (b.password) {
    if (String(b.password).length < 5) err(400, 'Parol kamida 5 ta belgi');
    db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(b.password), user.id);
  }
  return { user: publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(user.id)) };
}

// ==========================================================================
//  PRODUCTS
// ==========================================================================
function listProducts(query) {
  let sql = 'SELECT * FROM products WHERE active=1';
  const params = [];
  if (query.category && query.category !== 'all') { sql += ' AND category=?'; params.push(query.category); }
  if (query.search) { sql += ' AND (LOWER(name) LIKE ? OR LOWER(description) LIKE ?)'; const s = `%${query.search.toLowerCase()}%`; params.push(s, s); }
  if (query.badge) { sql += ' AND badge=?'; params.push(query.badge); }
  switch (query.sort) {
    case 'price_asc': sql += ' ORDER BY price ASC'; break;
    case 'price_desc': sql += ' ORDER BY price DESC'; break;
    case 'popular': sql += ' ORDER BY likes DESC'; break;
    default: sql += ' ORDER BY id DESC';
  }
  const rows = db.prepare(sql).all(...params).map(serializeProduct);
  return { products: rows };
}

function getProduct(id) {
  const p = db.prepare('SELECT * FROM products WHERE id=?').get(id);
  if (!p) err(404, 'Mahsulot topilmadi');
  return { product: serializeProduct(p) };
}

function validateProductBody(b) {
  const name = (b.name || '').trim();
  const price = parseInt(b.price) || 0;
  const category = (b.category || '').trim();
  if (name.length < 2) err(400, 'Mahsulot nomini kiriting');
  if (price <= 0) err(400, 'Narxni to\'g\'ri kiriting');
  if (!category) err(400, 'Kategoriyani tanlang');
  return {
    name, price, category,
    description: (b.description || '').trim(),
    old_price: parseInt(b.old_price) || 0,
    image: (b.image || '').trim(),
    sizes: JSON.stringify(Array.isArray(b.sizes) ? b.sizes : []),
    colors: JSON.stringify(Array.isArray(b.colors) ? b.colors : []),
    stock: parseInt(b.stock) >= 0 ? parseInt(b.stock) : 100,
    badge: (b.badge || '').trim(),
    active: b.active === false ? 0 : 1,
  };
}

function createProduct(b) {
  const p = validateProductBody(b);
  const res = db.prepare(`INSERT INTO products
    (name,description,price,old_price,category,image,sizes,colors,stock,badge,active,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    p.name, p.description, p.price, p.old_price, p.category, p.image,
    p.sizes, p.colors, p.stock, p.badge, p.active, now());
  return { product: serializeProduct(db.prepare('SELECT * FROM products WHERE id=?').get(Number(res.lastInsertRowid))) };
}

function updateProduct(id, b) {
  const cur = db.prepare('SELECT * FROM products WHERE id=?').get(id);
  if (!cur) err(404, 'Mahsulot topilmadi');
  const p = validateProductBody({ ...cur, sizes: safeJson(cur.sizes, []), colors: safeJson(cur.colors, []), ...b });
  db.prepare(`UPDATE products SET name=?,description=?,price=?,old_price=?,category=?,image=?,
    sizes=?,colors=?,stock=?,badge=?,active=? WHERE id=?`).run(
    p.name, p.description, p.price, p.old_price, p.category, p.image,
    p.sizes, p.colors, p.stock, p.badge, p.active, id);
  return { product: serializeProduct(db.prepare('SELECT * FROM products WHERE id=?').get(id)) };
}

function deleteProduct(id) {
  const r = db.prepare('DELETE FROM products WHERE id=?').run(id);
  if (!r.changes) err(404, 'Mahsulot topilmadi');
  return { ok: true };
}

function reactProduct(user, id, b) {
  const type = b.type === 'dislike' ? 'dislike' : 'like';
  const p = db.prepare('SELECT * FROM products WHERE id=?').get(id);
  if (!p) err(404, 'Mahsulot topilmadi');
  const cur = db.prepare('SELECT * FROM reactions WHERE user_id=? AND product_id=?').get(user.id, id);
  let myReaction = type;
  if (cur && cur.type === type) {
    db.prepare('DELETE FROM reactions WHERE id=?').run(cur.id);
    db.prepare(`UPDATE products SET ${type === 'like' ? 'likes' : 'dislikes'}=MAX(0,${type === 'like' ? 'likes' : 'dislikes'}-1) WHERE id=?`).run(id);
    myReaction = null;
  } else {
    if (cur) {
      db.prepare(`UPDATE products SET ${cur.type === 'like' ? 'likes' : 'dislikes'}=MAX(0,${cur.type === 'like' ? 'likes' : 'dislikes'}-1) WHERE id=?`).run(id);
      db.prepare('UPDATE reactions SET type=? WHERE id=?').run(type, cur.id);
    } else {
      db.prepare('INSERT INTO reactions(user_id,product_id,type) VALUES(?,?,?)').run(user.id, id, type);
    }
    db.prepare(`UPDATE products SET ${type === 'like' ? 'likes' : 'dislikes'}=${type === 'like' ? 'likes' : 'dislikes'}+1 WHERE id=?`).run(id);
  }
  const np = db.prepare('SELECT likes,dislikes FROM products WHERE id=?').get(id);
  return { likes: np.likes, dislikes: np.dislikes, myReaction };
}

// ==========================================================================
//  CATEGORIES
// ==========================================================================
function createCategory(b) {
  const slug = (b.slug || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  const name = (b.name || '').trim();
  if (!slug || !name) err(400, 'Slug va nom kerak');
  const exists = db.prepare('SELECT id FROM categories WHERE slug=?').get(slug);
  if (exists) err(409, 'Bu slug band');
  const res = db.prepare('INSERT INTO categories(slug,name,icon,sort) VALUES(?,?,?,?)')
    .run(slug, name, (b.icon || 'tag').trim(), parseInt(b.sort) || 0);
  return { category: db.prepare('SELECT * FROM categories WHERE id=?').get(Number(res.lastInsertRowid)) };
}
function updateCategory(id, b) {
  const c = db.prepare('SELECT * FROM categories WHERE id=?').get(id);
  if (!c) err(404, 'Kategoriya topilmadi');
  db.prepare('UPDATE categories SET name=?,icon=?,sort=? WHERE id=?')
    .run((b.name ?? c.name).trim(), (b.icon ?? c.icon).trim(), parseInt(b.sort ?? c.sort) || 0, id);
  return { category: db.prepare('SELECT * FROM categories WHERE id=?').get(id) };
}
function deleteCategory(id) {
  const c = db.prepare('SELECT * FROM categories WHERE id=?').get(id);
  if (!c) err(404, 'Kategoriya topilmadi');
  const used = db.prepare('SELECT COUNT(*) n FROM products WHERE category=?').get(c.slug).n;
  if (used > 0) err(400, `Bu kategoriyada ${used} ta mahsulot bor. Avval ularni ko'chiring yoki o'chiring.`);
  db.prepare('DELETE FROM categories WHERE id=?').run(id);
  return { ok: true };
}

// ==========================================================================
//  CART
// ==========================================================================
function getCart(user) {
  const items = db.prepare('SELECT * FROM cart_items WHERE user_id=? ORDER BY id').all(user.id);
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  const count = items.reduce((s, i) => s + i.qty, 0);
  const st = getSettings();
  const fee = subtotal >= (+st.free_delivery_threshold || 0) || subtotal === 0 ? 0 : (+st.delivery_fee || 0);
  return { items, subtotal, count, delivery_fee: fee, total: subtotal + fee };
}

function addToCart(user, b) {
  const qty = Math.max(1, parseInt(b.qty) || 1);
  const size = (b.size || '').toString();
  const color = (b.color || '').toString();
  if (b.design_id) {
    const d = db.prepare('SELECT * FROM designs WHERE id=? AND user_id=?').get(+b.design_id, user.id);
    if (!d) err(404, 'Dizayn topilmadi');
    const ex = db.prepare('SELECT * FROM cart_items WHERE user_id=? AND design_id=? AND size=? AND color=?')
      .get(user.id, d.id, size, color);
    if (ex) db.prepare('UPDATE cart_items SET qty=qty+? WHERE id=?').run(qty, ex.id);
    else db.prepare(`INSERT INTO cart_items(user_id,design_id,name,price,image,qty,size,color,created_at)
      VALUES(?,?,?,?,?,?,?,?,?)`).run(user.id, d.id, 'Dizayn: ' + d.name, d.price, d.preview, qty, size, color, now());
    return getCart(user);
  }
  const p = db.prepare('SELECT * FROM products WHERE id=?').get(+b.product_id);
  if (!p) err(404, 'Mahsulot topilmadi');
  const ex = db.prepare('SELECT * FROM cart_items WHERE user_id=? AND product_id=? AND size=? AND color=?')
    .get(user.id, p.id, size, color);
  if (ex) db.prepare('UPDATE cart_items SET qty=qty+? WHERE id=?').run(qty, ex.id);
  else db.prepare(`INSERT INTO cart_items(user_id,product_id,name,price,image,qty,size,color,created_at)
    VALUES(?,?,?,?,?,?,?,?,?)`).run(user.id, p.id, p.name, p.price, p.image, qty, size, color, now());
  return getCart(user);
}

function updateCartItem(user, id, b) {
  const qty = Math.max(1, parseInt(b.qty) || 1);
  const r = db.prepare('UPDATE cart_items SET qty=? WHERE id=? AND user_id=?').run(qty, id, user.id);
  if (!r.changes) err(404, 'Element topilmadi');
  return getCart(user);
}
function removeCartItem(user, id) {
  db.prepare('DELETE FROM cart_items WHERE id=? AND user_id=?').run(id, user.id);
  return getCart(user);
}
function clearCart(user) {
  db.prepare('DELETE FROM cart_items WHERE user_id=?').run(user.id);
  return getCart(user);
}

// ==========================================================================
//  ORDERS + DELIVERY
// ==========================================================================
// Eng mos kuryerni tanlash: hudud mos + eng kam band (yo'lda bo'lmagan)
function pickBestCourier(order) {
  const couriers = db.prepare("SELECT id,region FROM users WHERE role='courier' AND blocked=0").all();
  if (!couriers.length) return null;
  const loadOf = (cid) => db.prepare("SELECT COUNT(*) n FROM orders WHERE courier_id=? AND status IN ('tayyorlanmoqda','yo''lda')").get(cid).n;
  const scored = couriers.map(c => ({
    id: c.id,
    sameRegion: (c.region && order.region && c.region === order.region) ? 0 : 1,
    load: loadOf(c.id),
  }));
  scored.sort((a, b) => a.sameRegion - b.sameRegion || a.load - b.load || a.id - b.id);
  return scored[0].id;
}
// Buyurtma yaratilganda avtomatik tasdiqlash va eng yaqin kuryer tayinlash
function autoAssignCourier(orderId) {
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
  if (!o || o.status !== 'yangi') return;
  const st = getSettings();
  const eta = parseInt(st.delivery_hours) || 24;
  db.prepare('INSERT INTO delivery_events(order_id,status,note,created_at) VALUES(?,?,?,?)')
    .run(orderId, 'tasdiqlangan', 'Buyurtma avtomatik tasdiqlandi', now());
  const cid = pickBestCourier(o);
  if (cid) {
    const c = db.prepare('SELECT name FROM users WHERE id=?').get(cid);
    db.prepare('UPDATE orders SET status=?,courier_id=?,courier=?,eta_hours=? WHERE id=?')
      .run('tayyorlanmoqda', cid, c.name, eta, orderId);
    db.prepare('INSERT INTO delivery_events(order_id,status,note,created_at) VALUES(?,?,?,?)')
      .run(orderId, 'tayyorlanmoqda', `Tayyorlanmoqda • Kuryer (${c.name}) tayinlandi • ~${eta} soatda`, now());
  } else {
    db.prepare('UPDATE orders SET status=? WHERE id=?').run('tasdiqlangan', orderId);
  }
}

function createOrder(user, b) {
  let items = db.prepare('SELECT * FROM cart_items WHERE user_id=?').all(user.id);
  if (Array.isArray(b.item_ids) && b.item_ids.length) {
    const idset = new Set(b.item_ids.map(Number));
    items = items.filter(i => idset.has(i.id));
  }
  if (items.length === 0) err(400, 'Savatchangiz bo\'sh');
  const name = (b.customer_name || user.name || '').trim();
  const phone = (b.phone || user.phone || '').trim();
  const region = (b.region || '').trim();
  const address = (b.address || '').trim();
  if (!name) err(400, 'Ism-familiyani kiriting');
  if (!phone) err(400, 'Telefon raqamini kiriting');
  if (!region) err(400, 'Viloyat/shaharni tanlang');
  if (address.length < 4) err(400, 'Yetkazish manzilini to\'liq kiriting');

  const payment = ['naqd', 'click', 'payme', 'karta'].includes(b.payment_method) ? b.payment_method : 'naqd';
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  const st = getSettings();
  const fee = subtotal >= (+st.free_delivery_threshold || 0) ? 0 : (+st.delivery_fee || 0);
  const total = subtotal + fee;
  const lat = (b.lat != null && !isNaN(+b.lat)) ? +b.lat : null;
  const lng = (b.lng != null && !isNaN(+b.lng)) ? +b.lng : null;

  // To'lovni qayta ishlash (karta/online)
  let paid = 0, payRef = '', last4 = '';
  if (payment === 'karta') {
    const card = b.card || {};
    const num = String(card.number || '').replace(/\s/g, '');
    if (!luhnValid(num)) err(400, 'Karta raqami noto\'g\'ri');
    if (!/^\d{2}\/\d{2}$/.test(String(card.expiry || ''))) err(400, 'Amal qilish muddati noto\'g\'ri (OO/YY)');
    const [mm, yy] = String(card.expiry).split('/').map(Number);
    if (mm < 1 || mm > 12) err(400, 'Oy noto\'g\'ri');
    const exp = new Date(2000 + yy, mm, 0, 23, 59); if (exp < new Date()) err(400, 'Kartaning muddati o\'tgan');
    if (!/^\d{3,4}$/.test(String(card.cvv || ''))) err(400, 'CVV noto\'g\'ri');
    paid = 1; last4 = num.slice(-4); payRef = 'CARD-' + Date.now().toString(36).toUpperCase();
  } else if (payment === 'click' || payment === 'payme') {
    paid = 1; payRef = payment.toUpperCase() + '-' + Date.now().toString(36).toUpperCase();
  }

  db.exec('BEGIN');
  try {
    const res = db.prepare(`INSERT INTO orders
      (code,user_id,subtotal,delivery_fee,total,status,payment_method,customer_name,phone,region,address,note,lat,lng,paid,payment_ref,card_last4,created_at)
      VALUES(?,?,?,?,?,'yangi',?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      'TMP', user.id, subtotal, fee, total, payment, name, phone, region, address, (b.note || '').trim(),
      lat, lng, paid, payRef, last4, now());
    const oid = Number(res.lastInsertRowid);
    const code = 'KD-' + String(oid).padStart(5, '0');
    db.prepare('UPDATE orders SET code=? WHERE id=?').run(code, oid);
    const insItem = db.prepare(`INSERT INTO order_items(order_id,product_id,name,price,qty,size,color,image)
      VALUES(?,?,?,?,?,?,?,?)`);
    for (const it of items) {
      insItem.run(oid, it.product_id, it.name, it.price, it.qty, it.size, it.color, it.image);
      if (it.product_id) db.prepare('UPDATE products SET stock=MAX(0,stock-?) WHERE id=?').run(it.qty, it.product_id);
    }
    db.prepare('INSERT INTO delivery_events(order_id,status,note,created_at) VALUES(?,?,?,?)')
      .run(oid, 'yangi', 'Buyurtma qabul qilindi', now());
    const delCart = db.prepare('DELETE FROM cart_items WHERE id=?');
    for (const it of items) delCart.run(it.id);
    db.exec('COMMIT');
    autoAssignCourier(oid); // avtomatik tasdiqlash + eng yaqin kuryer
    return { order: orderWithDetails(db.prepare('SELECT * FROM orders WHERE id=?').get(oid)) };
  } catch (e) {
    db.exec('ROLLBACK');
    err(500, 'Buyurtma yaratishda xatolik: ' + e.message);
  }
}

function listMyOrders(user) {
  const orders = db.prepare('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC').all(user.id);
  return { orders: orders.map(orderWithDetails) };
}
function getOrder(user, id) {
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(id);
  if (!o) err(404, 'Buyurtma topilmadi');
  if (o.user_id !== user.id && user.role !== 'admin') err(403, 'Ruxsat yo\'q');
  return { order: orderWithDetails(o) };
}
function trackOrder(user, id) {
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(id);
  if (!o) err(404, 'Buyurtma topilmadi');
  if (o.user_id !== user.id && user.role !== 'admin') err(403, 'Ruxsat yo\'q');
  return { order: orderWithDetails(o) };
}
function cancelOrder(user, id) {
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(id);
  if (!o) err(404, 'Buyurtma topilmadi');
  if (o.user_id !== user.id) err(403, 'Ruxsat yo\'q');
  if (!['yangi', 'tasdiqlangan'].includes(o.status))
    err(400, 'Buyurtma tayyorlana boshlagan — endi bekor qilib bo\'lmaydi. Operator bilan bog\'laning.');
  db.prepare('UPDATE orders SET status=? WHERE id=?').run('bekor', id);
  db.prepare('INSERT INTO delivery_events(order_id,status,note,created_at) VALUES(?,?,?,?)')
    .run(id, 'bekor', 'Mijoz tomonidan bekor qilindi', now());
  return { order: orderWithDetails(db.prepare('SELECT * FROM orders WHERE id=?').get(id)) };
}

// ==========================================================================
//  DESIGNS
// ==========================================================================
function saveDesign(user, b) {
  const name = (b.name || 'Mening dizaynim').trim();
  const res = db.prepare(`INSERT INTO designs(user_id,name,base_garment,base_color,text,text_color,print,preview,price,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?)`).run(
    user.id, name, (b.base_garment || 'tshirt'), (b.base_color || '#ffffff'),
    (b.text || ''), (b.text_color || '#111111'), (b.print || ''), (b.preview || ''),
    parseInt(b.price) || 149000, now());
  return { design: db.prepare('SELECT * FROM designs WHERE id=?').get(Number(res.lastInsertRowid)) };
}
function getDesign(user, id) {
  const d = db.prepare('SELECT * FROM designs WHERE id=?').get(id);
  if (!d) err(404, 'Dizayn topilmadi');
  if (d.user_id !== user.id && user.role !== 'admin') err(403, 'Ruxsat yo\'q');
  return { design: d };
}
function deleteDesign(user, id) {
  db.prepare('DELETE FROM designs WHERE id=? AND user_id=?').run(id, user.id);
  return { ok: true };
}

// ==========================================================================
//  UPLOAD (base64 -> fayl)
// ==========================================================================
function uploadImage(b) {
  const data = b.data || '';
  const m = /^data:(image\/(png|jpe?g|webp|gif));base64,(.+)$/.exec(data);
  if (!m) err(400, 'Rasm formati noto\'g\'ri (png/jpg/webp/gif kerak)');
  const buf = Buffer.from(m[3], 'base64');
  if (buf.length > 6 * 1024 * 1024) err(400, 'Rasm hajmi 6MB dan oshmasin');
  const ext = m[1] === 'image/jpeg' ? '.jpg' : '.' + m[1].split('/')[1];
  const fname = crypto.randomBytes(10).toString('hex') + ext;
  writeFileSync(join(UPLOAD_DIR, fname), buf);
  return { url: '/uploads/' + fname };
}

// ==========================================================================
//  ADMIN
// ==========================================================================
function adminStats() {
  const revenue = db.prepare("SELECT COALESCE(SUM(total),0) v FROM orders WHERE status!='bekor'").get().v;
  const delivered = db.prepare("SELECT COALESCE(SUM(total),0) v FROM orders WHERE status='yetkazildi'").get().v;
  const orders = db.prepare('SELECT COUNT(*) n FROM orders').get().n;
  const users = db.prepare("SELECT COUNT(*) n FROM users WHERE role='user'").get().n;
  const products = db.prepare('SELECT COUNT(*) n FROM products').get().n;
  const designs = db.prepare('SELECT COUNT(*) n FROM designs').get().n;
  const couriers = db.prepare("SELECT COUNT(*) n FROM users WHERE role='courier'").get().n;
  const reviews = db.prepare('SELECT COUNT(*) n FROM reviews').get().n;
  const pendingApps = db.prepare("SELECT COUNT(*) n FROM courier_applications WHERE status='pending'").get().n;
  const avgRating = db.prepare('SELECT ROUND(AVG(rating),1) a FROM reviews').get().a || 0;
  const byStatus = {};
  for (const s of ORDER_STATUSES) byStatus[s] = db.prepare('SELECT COUNT(*) n FROM orders WHERE status=?').get(s).n;
  const recent = db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 6').all();
  const lowStock = db.prepare('SELECT id,name,stock FROM products WHERE stock<=10 ORDER BY stock ASC LIMIT 6').all();
  const topProducts = db.prepare('SELECT id,name,likes FROM products ORDER BY likes DESC LIMIT 5').all();
  return { revenue, delivered, orders, users, products, designs, couriers, reviews, pendingApps, avgRating, byStatus, recent, lowStock, topProducts };
}

function adminOrders(query) {
  let sql = 'SELECT o.*, u.name AS user_name, u.email AS user_email FROM orders o LEFT JOIN users u ON u.id=o.user_id';
  const params = [];
  if (query.status && ORDER_STATUSES.includes(query.status)) { sql += ' WHERE o.status=?'; params.push(query.status); }
  sql += ' ORDER BY o.id DESC';
  const orders = db.prepare(sql).all(...params).map(orderWithDetails);
  return { orders };
}

function adminUpdateOrderStatus(id, b) {
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(id);
  if (!o) err(404, 'Buyurtma topilmadi');
  const status = b.status;
  if (!ORDER_STATUSES.includes(status)) err(400, 'Status noto\'g\'ri');
  // kuryer tayinlash (id bo'yicha) — courier ismini ham yozib qo'yamiz
  let courierId = o.courier_id;
  let courierName = o.courier || '';
  if (b.courier_id !== undefined && b.courier_id !== null && b.courier_id !== '') {
    const c = db.prepare("SELECT id,name FROM users WHERE id=? AND role='courier'").get(+b.courier_id);
    if (!c) err(400, 'Kuryer topilmadi');
    courierId = c.id; courierName = c.name;
  }
  const eta = (b.eta_hours !== undefined && b.eta_hours !== '') ? parseInt(b.eta_hours) : o.eta_hours;
  db.prepare('UPDATE orders SET status=?,courier=?,courier_id=?,eta_hours=? WHERE id=?')
    .run(status, courierName, courierId, eta, id);
  const labels = {
    yangi: 'Buyurtma qabul qilindi', tasdiqlangan: 'Buyurtma tasdiqlandi',
    tayyorlanmoqda: 'Buyurtma tayyorlanmoqda', "yo'lda": 'Kuryer yo\'lga chiqdi',
    yetkazildi: 'Buyurtma yetkazib berildi', bekor: 'Buyurtma bekor qilindi',
  };
  let note = (b.note || labels[status] || '');
  if (courierName && status !== o.status) note += ` (Kuryer: ${courierName})`;
  if (eta && ['tasdiqlangan', 'tayyorlanmoqda', "yo'lda"].includes(status)) note += ` • Taxminan ${eta} soatda`;
  db.prepare('INSERT INTO delivery_events(order_id,status,note,created_at) VALUES(?,?,?,?)')
    .run(id, status, note, now());
  return { order: orderWithDetails(db.prepare('SELECT * FROM orders WHERE id=?').get(id)) };
}

function adminUsers() {
  const users = db.prepare(`SELECT u.id,u.name,u.email,u.phone,u.role,u.region,u.blocked,u.reg_method,u.created_at,
    (SELECT COUNT(*) FROM orders o WHERE o.user_id=u.id) AS orders_count,
    (SELECT COALESCE(SUM(total),0) FROM orders o WHERE o.user_id=u.id AND o.status!='bekor') AS spent
    FROM users u WHERE u.role='user' ORDER BY u.id DESC`).all();
  return { users };
}
function adminUpdateUser(id, b) {
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(id);
  if (!u) err(404, 'Foydalanuvchi topilmadi');
  if (typeof b.blocked === 'boolean') db.prepare('UPDATE users SET blocked=? WHERE id=?').run(b.blocked ? 1 : 0, id);
  if (b.role && ['user', 'admin'].includes(b.role)) db.prepare('UPDATE users SET role=? WHERE id=?').run(b.role, id);
  return { user: db.prepare('SELECT id,name,email,phone,role,region,blocked,created_at FROM users WHERE id=?').get(id) };
}
function adminDeleteUser(admin, id) {
  if (id === admin.id) err(400, 'O\'zingizni o\'chira olmaysiz');
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(id);
  if (!u) err(404, 'Foydalanuvchi topilmadi');
  db.prepare('DELETE FROM users WHERE id=?').run(id);
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
  db.prepare('DELETE FROM cart_items WHERE user_id=?').run(id);
  return { ok: true };
}

function adminUpdateSettings(b) {
  const allowed = ['store_name', 'store_suffix', 'tagline', 'hero_title', 'hero_subtitle',
    'phone', 'telegram', 'instagram', 'facebook', 'delivery_fee', 'free_delivery_threshold', 'delivery_hours', 'currency', 'about',
    'otp_mode', 'smtp_host', 'smtp_port', 'smtp_user', 'smtp_pass', 'smtp_from', 'sms_url', 'sms_token', 'sms_from'];
  const up = db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  for (const k of allowed) if (k in b) up.run(k, String(b[k]));
  return { settings: getSettings() };
}

// ==========================================================================
//  SHARHLAR (reviews)
// ==========================================================================
function addReview(user, orderId, b) {
  requireUser(user);
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
  if (!o) err(404, 'Buyurtma topilmadi');
  if (o.user_id !== user.id) err(403, 'Ruxsat yo\'q');
  if (o.status === 'bekor') err(400, 'Bekor qilingan buyurtmaga sharh yozib bo\'lmaydi');
  const exists = db.prepare('SELECT id FROM reviews WHERE order_id=?').get(orderId);
  const rating = Math.max(1, Math.min(5, parseInt(b.rating) || 5));
  const comment = (b.comment || '').trim().slice(0, 800);
  if (!comment) err(400, 'Sharh matnini yozing');
  if (exists) db.prepare('UPDATE reviews SET rating=?,comment=?,created_at=? WHERE id=?').run(rating, comment, now(), exists.id);
  else db.prepare('INSERT INTO reviews(user_id,order_id,user_name,rating,comment,created_at) VALUES(?,?,?,?,?,?)')
    .run(user.id, orderId, user.name, rating, comment, now());
  return { review: db.prepare('SELECT * FROM reviews WHERE order_id=?').get(orderId) };
}
function recentReviews() {
  return db.prepare("SELECT r.id,r.user_name,r.rating,r.comment,r.reply,r.created_at FROM reviews r WHERE r.comment!='' ORDER BY r.id DESC LIMIT 12").all();
}
function productReviews(productId) {
  return db.prepare(`SELECT r.id,r.user_name,r.rating,r.comment,r.reply,r.created_at FROM reviews r
    WHERE r.order_id IN (SELECT order_id FROM order_items WHERE product_id=?) ORDER BY r.id DESC LIMIT 20`).all(productId);
}
function adminReviews() {
  return db.prepare(`SELECT r.*, o.code AS order_code FROM reviews r LEFT JOIN orders o ON o.id=r.order_id ORDER BY r.id DESC`).all();
}
function adminReplyReview(id, b) {
  const r = db.prepare('SELECT * FROM reviews WHERE id=?').get(id);
  if (!r) err(404, 'Sharh topilmadi');
  db.prepare('UPDATE reviews SET reply=? WHERE id=?').run((b.reply || '').trim(), id);
  return { review: db.prepare('SELECT * FROM reviews WHERE id=?').get(id) };
}

// ==========================================================================
//  KURYERLAR (admin boshqaruvi)
// ==========================================================================
function adminCouriers() {
  const couriers = db.prepare(`SELECT u.id,u.name,u.login,u.phone,u.region,u.blocked,u.created_at,
    (SELECT COUNT(*) FROM orders o WHERE o.courier_id=u.id) AS total,
    (SELECT COUNT(*) FROM orders o WHERE o.courier_id=u.id AND o.status='yetkazildi') AS delivered,
    (SELECT COUNT(*) FROM orders o WHERE o.courier_id=u.id AND o.status='yo''lda') AS active
    FROM users u WHERE u.role='courier' ORDER BY u.id DESC`).all();
  return { couriers };
}
function validLogin(l) { return /^[a-z0-9_.]{3,}$/.test(l); }
function adminCreateCourier(b) {
  const name = (b.name || '').trim();
  const login = (b.login || '').trim().toLowerCase();
  const phone = (b.phone || '').trim();
  const password = b.password || '';
  const region = (b.region || '').trim();
  if (name.length < 2) err(400, 'Ismni kiriting');
  if (!validLogin(login)) err(400, 'Login kamida 3 ta lotin harf/raqam bo\'lsin');
  if (password.length < 5) err(400, 'Parol kamida 5 ta belgi');
  if (db.prepare("SELECT id FROM users WHERE login=?").get(login)) err(409, 'Bu login band');
  const email = 'c_' + login + '@courier.local';
  const res = db.prepare(`INSERT INTO users(name,email,login,phone,password_hash,role,region,created_at)
    VALUES(?,?,?,?,?,'courier',?,?)`).run(name, email, login, phone, hashPassword(password), region, now());
  return { courier: db.prepare('SELECT id,name,login,phone,region FROM users WHERE id=?').get(Number(res.lastInsertRowid)) };
}
function adminUpdateCourier(id, b) {
  const c = db.prepare("SELECT * FROM users WHERE id=? AND role='courier'").get(id);
  if (!c) err(404, 'Kuryer topilmadi');
  db.prepare('UPDATE users SET name=?,phone=?,region=? WHERE id=?')
    .run((b.name ?? c.name).trim(), (b.phone ?? c.phone).trim(), (b.region ?? c.region).trim(), id);
  if (b.login) {
    const login = String(b.login).trim().toLowerCase();
    if (!validLogin(login)) err(400, 'Login noto\'g\'ri');
    if (db.prepare('SELECT id FROM users WHERE login=? AND id!=?').get(login, id)) err(409, 'Bu login band');
    db.prepare('UPDATE users SET login=? WHERE id=?').run(login, id);
  }
  if (b.password) { if (String(b.password).length < 5) err(400, 'Parol kamida 5 ta belgi'); db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(b.password), id); }
  if (typeof b.blocked === 'boolean') db.prepare('UPDATE users SET blocked=? WHERE id=?').run(b.blocked ? 1 : 0, id);
  return { courier: db.prepare('SELECT id,name,login,phone,region,blocked FROM users WHERE id=?').get(id) };
}
function adminDeleteCourier(id) {
  const c = db.prepare("SELECT * FROM users WHERE id=? AND role='courier'").get(id);
  if (!c) err(404, 'Kuryer topilmadi');
  db.prepare('UPDATE orders SET courier_id=NULL WHERE courier_id=?').run(id);
  db.prepare('DELETE FROM users WHERE id=?').run(id);
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
  return { ok: true };
}

// ==========================================================================
//  KURYER PANELI
// ==========================================================================
function courierOrders(user) {
  const rows = user.role === 'admin'
    ? db.prepare("SELECT * FROM orders WHERE status IN ('tayyorlanmoqda','yo''lda','yetkazildi') ORDER BY id DESC LIMIT 60").all()
    : db.prepare('SELECT * FROM orders WHERE courier_id=? ORDER BY id DESC').all(user.id);
  return { orders: rows.map(orderWithDetails) };
}
function courierStats(user) {
  const total = db.prepare('SELECT COUNT(*) n FROM orders WHERE courier_id=?').get(user.id).n;
  const delivered = db.prepare("SELECT COUNT(*) n FROM orders WHERE courier_id=? AND status='yetkazildi'").get(user.id).n;
  const active = db.prepare("SELECT COUNT(*) n FROM orders WHERE courier_id=? AND status IN ('tayyorlanmoqda','yo''lda') AND accepted=1").get(user.id).n;
  const pending = db.prepare("SELECT COUNT(*) n FROM orders WHERE courier_id=? AND accepted=0 AND status!='bekor' AND status!='yetkazildi'").get(user.id).n;
  return { user: publicUser(user), stats: { total, delivered, active, pending } };
}
function courierAccept(user, id) {
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(id);
  if (!o) err(404, 'Buyurtma topilmadi');
  if (user.role !== 'admin' && o.courier_id !== user.id) err(403, 'Bu buyurtma sizga tayinlanmagan');
  db.prepare("UPDATE orders SET accepted=1, status='yo''lda' WHERE id=?").run(id);
  db.prepare('INSERT INTO delivery_events(order_id,status,note,created_at) VALUES(?,?,?,?)')
    .run(id, "yo'lda", `Kuryer (${user.name}) buyurtmani qabul qildi va yo'lga chiqdi`, now());
  return { order: orderWithDetails(db.prepare('SELECT * FROM orders WHERE id=?').get(id)) };
}
function courierSetStatus(user, id, b) {
  const o = db.prepare('SELECT * FROM orders WHERE id=?').get(id);
  if (!o) err(404, 'Buyurtma topilmadi');
  if (user.role !== 'admin' && o.courier_id !== user.id) err(403, 'Ruxsat yo\'q');
  const status = b.status;
  if (!["yo'lda", 'yetkazildi'].includes(status)) err(400, 'Kuryer faqat "yo\'lda" yoki "yetkazildi" qo\'ya oladi');
  db.prepare('UPDATE orders SET status=? WHERE id=?').run(status, id);
  const note = status === 'yetkazildi' ? `Buyurtma yetkazib berildi (Kuryer: ${user.name})` : `Kuryer yo'lda (${user.name})`;
  db.prepare('INSERT INTO delivery_events(order_id,status,note,created_at) VALUES(?,?,?,?)').run(id, status, note, now());
  return { order: orderWithDetails(db.prepare('SELECT * FROM orders WHERE id=?').get(id)) };
}

// ==========================================================================
//  KURYERLIKKA ARIZA
// ==========================================================================
function applyCourier(b) {
  const name = (b.name || '').trim();
  const phone = (b.phone || '').trim();
  if (name.length < 2) err(400, 'Ism-familiyani kiriting');
  if (phone.length < 7) err(400, 'Telefon raqamini kiriting');
  db.prepare(`INSERT INTO courier_applications(name,phone,region,vehicle,note,status,created_at)
    VALUES(?,?,?,?,?,'pending',?)`).run(name, phone, (b.region || '').trim(), (b.vehicle || '').trim(), (b.note || '').trim(), now());
  return { ok: true };
}
function adminHandleApplication(id, b) {
  const app = db.prepare('SELECT * FROM courier_applications WHERE id=?').get(id);
  if (!app) err(404, 'Ariza topilmadi');
  if (b.status === 'rejected') {
    db.prepare("UPDATE courier_applications SET status='rejected' WHERE id=?").run(id);
    return { application: db.prepare('SELECT * FROM courier_applications WHERE id=?').get(id) };
  }
  if (b.status === 'approved') {
    const login = (b.login || '').trim().toLowerCase();
    const password = b.password || '';
    if (!validLogin(login)) err(400, 'Kuryer uchun login kiriting (lotin, kamida 3 belgi)');
    if (password.length < 5) err(400, 'Parol kamida 5 ta belgi');
    if (db.prepare('SELECT id FROM users WHERE login=?').get(login)) err(409, 'Bu login band');
    const email = 'c_' + login + '@courier.local';
    db.prepare(`INSERT INTO users(name,email,login,phone,password_hash,role,region,created_at)
      VALUES(?,?,?,?,?,'courier',?,?)`).run(app.name, email, login, app.phone, hashPassword(password), app.region, now());
    db.prepare("UPDATE courier_applications SET status='approved' WHERE id=?").run(id);
    return { application: db.prepare('SELECT * FROM courier_applications WHERE id=?').get(id), created: true };
  }
  err(400, 'Noto\'g\'ri amal');
}

export { ApiError };
