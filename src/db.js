// ==========================================================================
//  MA'LUMOTLAR BAZASI QATLAMI  (node:sqlite — tashqi kutubxonasiz)
// ==========================================================================
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', 'data');
mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(join(DATA_DIR, 'store.db'));
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

// --------------------------------------------------------------------------
//  SXEMA (jadvallar)
// --------------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT UNIQUE NOT NULL,
  phone         TEXT DEFAULT '',
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user',
  address       TEXT DEFAULT '',
  region        TEXT DEFAULT '',
  blocked       INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  slug  TEXT UNIQUE NOT NULL,
  name  TEXT NOT NULL,
  icon  TEXT DEFAULT 'tag',
  sort  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  description TEXT DEFAULT '',
  price       INTEGER NOT NULL DEFAULT 0,
  old_price   INTEGER NOT NULL DEFAULT 0,
  category    TEXT NOT NULL,
  image       TEXT DEFAULT '',
  sizes       TEXT DEFAULT '[]',
  colors      TEXT DEFAULT '[]',
  stock       INTEGER NOT NULL DEFAULT 100,
  badge       TEXT DEFAULT '',
  likes       INTEGER NOT NULL DEFAULT 0,
  dislikes    INTEGER NOT NULL DEFAULT 0,
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reactions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  type       TEXT NOT NULL,
  UNIQUE(user_id, product_id)
);

CREATE TABLE IF NOT EXISTS cart_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL,
  product_id INTEGER,
  design_id  INTEGER,
  name       TEXT NOT NULL,
  price      INTEGER NOT NULL,
  image      TEXT DEFAULT '',
  qty        INTEGER NOT NULL DEFAULT 1,
  size       TEXT DEFAULT '',
  color      TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  code           TEXT NOT NULL,
  user_id        INTEGER NOT NULL,
  subtotal       INTEGER NOT NULL DEFAULT 0,
  delivery_fee   INTEGER NOT NULL DEFAULT 0,
  total          INTEGER NOT NULL DEFAULT 0,
  status         TEXT NOT NULL DEFAULT 'yangi',
  payment_method TEXT DEFAULT 'naqd',
  customer_name  TEXT DEFAULT '',
  phone          TEXT DEFAULT '',
  region         TEXT DEFAULT '',
  address        TEXT DEFAULT '',
  note           TEXT DEFAULT '',
  courier        TEXT DEFAULT '',
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS order_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   INTEGER NOT NULL,
  product_id INTEGER,
  name       TEXT NOT NULL,
  price      INTEGER NOT NULL,
  qty        INTEGER NOT NULL,
  size       TEXT DEFAULT '',
  color      TEXT DEFAULT '',
  image      TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS delivery_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   INTEGER NOT NULL,
  status     TEXT NOT NULL,
  note       TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS designs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL,
  name        TEXT NOT NULL,
  base_garment TEXT DEFAULT 'tshirt',
  base_color  TEXT DEFAULT '#ffffff',
  text        TEXT DEFAULT '',
  text_color  TEXT DEFAULT '#111111',
  print       TEXT DEFAULT '',
  preview     TEXT DEFAULT '',
  price       INTEGER NOT NULL DEFAULT 149000,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS reviews (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL,
  order_id   INTEGER NOT NULL,
  user_name  TEXT DEFAULT '',
  rating     INTEGER NOT NULL DEFAULT 5,
  comment    TEXT DEFAULT '',
  reply      TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS courier_applications (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  phone      TEXT DEFAULT '',
  region     TEXT DEFAULT '',
  vehicle    TEXT DEFAULT '',
  note       TEXT DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS otp_codes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  target     TEXT NOT NULL,
  method     TEXT NOT NULL,
  code       TEXT NOT NULL,
  data       TEXT DEFAULT '',
  attempts   INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`);

// --- Migratsiya: orders jadvaliga yangi ustunlar ---
(function migrate() {
  const oc = db.prepare('PRAGMA table_info(orders)').all().map(c => c.name);
  const addO = (name, def) => { if (!oc.includes(name)) db.exec(`ALTER TABLE orders ADD COLUMN ${name} ${def}`); };
  addO('lat', 'REAL'); addO('lng', 'REAL'); addO('courier_id', 'INTEGER'); addO('eta_hours', 'INTEGER');
  addO('paid', 'INTEGER NOT NULL DEFAULT 0'); addO('payment_ref', "TEXT DEFAULT ''");
  addO('card_last4', "TEXT DEFAULT ''"); addO('accepted', 'INTEGER NOT NULL DEFAULT 0');

  const uc = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  const addU = (name, def) => { if (!uc.includes(name)) db.exec(`ALTER TABLE users ADD COLUMN ${name} ${def}`); };
  addU('reg_method', "TEXT DEFAULT 'email'");
  addU('verified', 'INTEGER NOT NULL DEFAULT 1');
  addU('login', "TEXT DEFAULT ''");
  // Demo kuryerga login berish (email o'rniga)
  db.prepare("UPDATE users SET login='courier' WHERE role='courier' AND email='courier@kiyim.uz' AND (login IS NULL OR login='')").run();
})();

// --------------------------------------------------------------------------
//  PAROL HASHLASH VA TOKENLAR (crypto)
// --------------------------------------------------------------------------
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
export function verifyPassword(password, stored) {
  try {
    const [salt, hash] = String(stored).split(':');
    const test = crypto.scryptSync(String(password), salt, 64).toString('hex');
    const a = Buffer.from(hash, 'hex');
    const b = Buffer.from(test, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch { return false; }
}
export function newToken() {
  return crypto.randomBytes(32).toString('hex');
}

// --------------------------------------------------------------------------
//  BOSHLANG'ICH MA'LUMOTLAR (seed) — bir marta
// --------------------------------------------------------------------------
function seed() {
  const now = () => new Date().toISOString();

  // Sozlamalar
  const defaults = {
    store_name: 'KIYIM',
    store_suffix: 'BOZOR',
    tagline: 'Zamonaviy kiyimlar ekotizimi',
    hero_title: 'Uslub. Sifat. Ishonch.',
    hero_subtitle: "O'zbekistondagi eng zamonaviy onlayn kiyim do'koni. Buyurtma bering — 24 soatda yetkazamiz.",
    phone: '+998 90 123 45 67',
    telegram: 'https://t.me/',
    instagram: 'https://instagram.com/',
    facebook: 'https://facebook.com/',
    delivery_fee: '25000',
    free_delivery_threshold: '500000',
    delivery_hours: '24',
    currency: 'UZS',
    about: "Biz — sifatli va zamonaviy kiyimlarni hamyonbop narxlarda taklif etuvchi onlayn do'konmiz.",
    // Tasdiqlash (OTP) — real yuborish uchun to'ldiring, aks holda demo (kod ekranda)
    otp_mode: 'demo',            // 'demo' | 'auto'
    smtp_host: '', smtp_port: '465', smtp_user: '', smtp_pass: '', smtp_from: '',
    sms_url: '', sms_token: '', sms_from: '4546',
  };
  const setSetting = db.prepare('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)');
  for (const [k, v] of Object.entries(defaults)) setSetting.run(k, v);

  // Admin foydalanuvchi
  const adminExists = db.prepare("SELECT id FROM users WHERE email=?").get('admin@kiyim.uz');
  if (!adminExists) {
    db.prepare(`INSERT INTO users(name,email,phone,password_hash,role,created_at)
                VALUES(?,?,?,?,?,?)`).run(
      'Administrator', 'admin@kiyim.uz', '+998 90 000 00 00',
      hashPassword('admin123'), 'admin', now());
  }
  // Demo user
  const demoExists = db.prepare("SELECT id FROM users WHERE email=?").get('user@kiyim.uz');
  if (!demoExists) {
    db.prepare(`INSERT INTO users(name,email,phone,password_hash,role,region,address,created_at)
                VALUES(?,?,?,?,?,?,?,?)`).run(
      'Demo Mijoz', 'user@kiyim.uz', '+998 91 111 22 33',
      hashPassword('user123'), 'user', 'Toshkent', 'Chilonzor tumani, 12-kvartal', now());
  }
  // Demo kuryer
  const courierExists = db.prepare("SELECT id FROM users WHERE email=?").get('courier@kiyim.uz');
  if (!courierExists) {
    db.prepare(`INSERT INTO users(name,email,phone,password_hash,role,region,created_at)
                VALUES(?,?,?,?,?,?,?)`).run(
      'Aziz Kuryer', 'courier@kiyim.uz', '+998 93 444 55 66',
      hashPassword('courier123'), 'courier', 'Toshkent shahri', now());
  }

  // Kategoriyalar
  const catCount = db.prepare('SELECT COUNT(*) c FROM categories').get().c;
  if (catCount === 0) {
    const cats = [
      ['men', 'Erkaklar', 'user', 1],
      ['women', 'Ayollar', 'user', 2],
      ['kids', 'Bolalar', 'child', 3],
      ['jinsi', 'Jinsi', 'scissors', 4],
      ['aksessuar', 'Aksessuarlar', 'watch', 5],
      ['sport', 'Sport', 'activity', 6],
    ];
    const ins = db.prepare('INSERT INTO categories(slug,name,icon,sort) VALUES(?,?,?,?)');
    for (const c of cats) ins.run(...c);
  }

  // Mahsulotlar
  const prodCount = db.prepare('SELECT COUNT(*) c FROM products').get().c;
  if (prodCount === 0) {
    const P = (name, price, old_price, category, image, badge, colors, desc) => ({
      name, price, old_price, category, image, badge,
      sizes: JSON.stringify(category === 'aksessuar' ? ['Standart'] : ['S', 'M', 'L', 'XL']),
      colors: JSON.stringify(colors),
      desc,
    });
    const items = [
      P('Erkaklar Premium Paxta T-Shirt', 129000, 159000, 'men', 'https://images.unsplash.com/photo-1618354691373-d851c5c3a990?q=80&w=600', 'Chegirma', ['#111827', '#ffffff', '#0a7e8c'], '100% tabiiy paxta, yumshoq va nafas oluvchi mato.'),
      P('Klassik Biznes Shim', 219000, 0, 'men', 'https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?q=80&w=600', '', ['#1f2937', '#334155'], 'Ofis va tadbirlar uchun ideal klassik shim.'),
      P('Oq Tolstovka (Hudi)', 259000, 299000, 'men', 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?q=80&w=600', 'Chegirma', ['#f8fafc', '#111827'], 'Yumshoq flis astarli issiq hudi.'),
      P('Premium Kostyum', 690000, 0, 'men', 'https://images.unsplash.com/photo-1593032465175-481ac7f401a0?q=80&w=600', 'Premium', ['#111827', '#1e3a5f'], 'Yuqori sifatli matodan tikilgan zamonaviy kostyum.'),
      P('Kechki Qizil Ko\'ylak', 349000, 399000, 'women', 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?q=80&w=600', 'Hit', ['#dc2626', '#111827'], 'Maxsus tadbirlar uchun nafis kechki libos.'),
      P('Bahorgi Kardigan', 199000, 0, 'women', 'https://images.unsplash.com/photo-1611042553975-08733608b2db?q=80&w=600', 'Yangi', ['#f9a8d4', '#fef3c7'], 'Yengil va shinam bahorgi kardigan.'),
      P('Ofis Kostyum To\'plami', 470000, 0, 'women', 'https://images.unsplash.com/photo-1544022613-e87ca75a784a?q=80&w=600', '', ['#334155', '#7c2d12'], 'Ishbilarmon ayollar uchun uslubli to\'plam.'),
      P('Sport Ayollar To\'plami', 189000, 229000, 'women', 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?q=80&w=600', 'Chegirma', ['#0ea5e9', '#111827'], 'Mashg\'ulotlar uchun qulay sport kiyim.'),
      P('Bolalar Kombinezoni', 99000, 0, 'kids', 'https://images.unsplash.com/photo-1522771930-78848d9293e8?q=80&w=600', 'Yangi', ['#f59e0b', '#22c55e'], 'Issiq va qulay bolalar kombinezoni.'),
      P('Multfilmli Futbolka', 59000, 79000, 'kids', 'https://images.unsplash.com/photo-1519457431-44ccd64a579b?q=80&w=600', 'Chegirma', ['#ef4444', '#3b82f6'], 'Yorqin va quvnoq bolalar futbolkasi.'),
      P('Maktab Formasi', 229000, 0, 'kids', 'https://images.unsplash.com/photo-1503919545889-aef636e10ad4?q=80&w=600', '', ['#1e40af', '#111827'], 'Sifatli va bardoshli maktab formasi.'),
      P('Klassik Havorang Jinsi', 219000, 0, 'jinsi', 'https://images.unsplash.com/photo-1542272604-787c3835535d?q=80&w=600', 'Hit', ['#3b82f6', '#1e3a5f'], 'Denim matodan tayyorlangan klassik jinsi.'),
      P('Oversize Yirtiq Jinsi', 249000, 289000, 'jinsi', 'https://images.unsplash.com/photo-1584030373081-f37b7bb4fa8e?q=80&w=600', 'Trend', ['#60a5fa', '#111827'], 'Yoshlar uslubidagi oversize jinsi shim.'),
      P('Klassik Qo\'l Soati', 450000, 0, 'aksessuar', 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=600', 'Premium', ['#111827', '#78350f'], 'Nafis dizayndagi kvars qo\'l soati.'),
      P('Quyoshdan Himoya Ko\'zoynak', 180000, 220000, 'aksessuar', 'https://images.unsplash.com/photo-1511499767150-a48a237f0083?q=80&w=600', 'Chegirma', ['#111827', '#92400e'], 'UV himoyali zamonaviy ko\'zoynak.'),
      P('Sport Krossovka', 390000, 0, 'sport', 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?q=80&w=600', 'Hit', ['#ef4444', '#111827', '#f8fafc'], 'Yengil va qulay yugurish krossovkalari.'),
      P('Sport Futbolka Dry-Fit', 119000, 149000, 'sport', 'https://images.unsplash.com/photo-1581655353564-df123a1eb820?q=80&w=600', 'Chegirma', ['#0ea5e9', '#111827'], 'Terni tez quritadigan sport futbolka.'),
    ];
    const ins = db.prepare(`INSERT INTO products
      (name,description,price,old_price,category,image,sizes,colors,stock,badge,likes,dislikes,active,created_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1,?)`);
    for (const it of items) {
      ins.run(it.name, it.desc, it.price, it.old_price, it.category, it.image,
        it.sizes, it.colors, 50 + Math.floor(Math.random() * 100), it.badge,
        Math.floor(Math.random() * 40), Math.floor(Math.random() * 5), now());
    }
  }
}
seed();

// Qo'shimcha mahsulotlar (bir marta, flag bilan)
function seedMore() {
  const flag = db.prepare("SELECT value FROM settings WHERE key='seeded_v2'").get();
  if (flag) return;
  const now = () => new Date().toISOString();
  const extra = [
    ['Erkaklar Charm Kurtka', 520000, 620000, 'men', 'https://images.unsplash.com/photo-1551028719-00167b16eac5?q=80&w=600', 'Chegirma', ['#111827', '#3f2a1a'], 'Tabiiy charmdan tikilgan issiq kurtka.'],
    ['Klassik Oq Ko\'ylak (Erkaklar)', 165000, 0, 'men', 'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?q=80&w=600', 'Hit', ['#ffffff', '#dbeafe'], 'Ofis uchun klassik oq ko\'ylak.'],
    ['Bomber Kurtka', 340000, 399000, 'men', 'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?q=80&w=600', 'Chegirma', ['#1f2937', '#065f46'], 'Yoshlar uslubidagi zamonaviy bomber.'],
    ['Trikotaj Sviter', 210000, 0, 'men', 'https://images.unsplash.com/photo-1638593592100-1e0f4b3b0b6f?q=80&w=600', 'Yangi', ['#78350f', '#334155'], 'Yumshoq va issiq kuzgi sviter.'],
    ['Ayollar Yozgi Ko\'ylak', 175000, 210000, 'women', 'https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?q=80&w=600', 'Chegirma', ['#fca5a5', '#fef3c7'], 'Yengil va shinam yozgi libos.'],
    ['Ayollar Charm Kurtka', 480000, 0, 'women', 'https://images.unsplash.com/photo-1520975954732-35dd22299614?q=80&w=600', 'Premium', ['#111827', '#7f1d1d'], 'Nafis ayollar charm kurtkasi.'],
    ['Trikotaj Ayollar Kozogi', 230000, 280000, 'women', 'https://images.unsplash.com/photo-1434389677669-e08b4cac3105?q=80&w=600', 'Hit', ['#a78bfa', '#f9a8d4'], 'Zamonaviy trikotaj to\'plam.'],
    ['Ayollar Palto', 590000, 690000, 'women', 'https://images.unsplash.com/photo-1548624313-0396c75e4b1a?q=80&w=600', 'Chegirma', ['#292524', '#a8a29e'], 'Uzun issiq qishki palto.'],
    ['Bolalar Sport Kostyum', 145000, 0, 'kids', 'https://images.unsplash.com/photo-1519241047957-be31d7379a5d?q=80&w=600', 'Yangi', ['#2563eb', '#dc2626'], 'Faol bolalar uchun sport kostyum.'],
    ['Bolalar Qishki Kurtka', 189000, 229000, 'kids', 'https://images.unsplash.com/photo-1547949003-9792a18a2601?q=80&w=600', 'Chegirma', ['#ef4444', '#1d4ed8'], 'Issiq va yengil qishki kurtka.'],
    ['Skinny Jinsi (Ayollar)', 199000, 0, 'jinsi', 'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?q=80&w=600', 'Trend', ['#1e3a5f', '#0f172a'], 'Zamonaviy skinny fason jinsi.'],
    ['Klassik To\'q Jinsi', 235000, 275000, 'jinsi', 'https://images.unsplash.com/photo-1598554747436-c9293d6a588f?q=80&w=600', 'Chegirma', ['#1e293b', '#334155'], 'To\'q ko\'k klassik jinsi shim.'],
    ['Charm Kamar', 95000, 0, 'aksessuar', 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?q=80&w=600', 'Yangi', ['#78350f', '#111827'], 'Tabiiy charm kamar.'],
    ['Sport Ryukzak', 175000, 210000, 'aksessuar', 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?q=80&w=600', 'Chegirma', ['#111827', '#1d4ed8'], 'Keng va bardoshli ryukzak.'],
    ['Yugurish Krossovkasi Pro', 420000, 480000, 'sport', 'https://images.unsplash.com/photo-1600185365483-26d7a4cc7519?q=80&w=600', 'Hit', ['#111827', '#22d3ee', '#ffffff'], 'Professional yugurish krossovkasi.'],
    ['Sport Legginslar', 129000, 159000, 'sport', 'https://images.unsplash.com/photo-1506629082955-511b1aa562c8?q=80&w=600', 'Chegirma', ['#111827', '#7c3aed'], 'Mashg\'ulot uchun elastik legginslar.'],
  ];
  const ins = db.prepare(`INSERT INTO products
    (name,description,price,old_price,category,image,sizes,colors,stock,badge,likes,dislikes,active,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1,?)`);
  for (const e of extra) {
    ins.run(e[0], e[7], e[1], e[2], e[3], e[4],
      JSON.stringify(e[3] === 'aksessuar' ? ['Standart'] : e[3] === 'sport' ? ['38', '39', '40', '41', '42', '43'] : ['S', 'M', 'L', 'XL']),
      JSON.stringify(e[6]), 40 + Math.floor(Math.random() * 90), e[5],
      Math.floor(Math.random() * 50), Math.floor(Math.random() * 6), now());
  }
  db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)').run('seeded_v2', '1');
}
seedMore();

// --------------------------------------------------------------------------
//  KICHIK YORDAMCHILAR
// --------------------------------------------------------------------------
export const get = (sql, ...p) => db.prepare(sql).get(...p);
export const all = (sql, ...p) => db.prepare(sql).all(...p);
export const run = (sql, ...p) => db.prepare(sql).run(...p);
