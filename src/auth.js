// ==========================================================================
//  SESSIYALAR VA AUTENTIFIKATSIYA
// ==========================================================================
import { db, newToken } from './db.js';

const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

export function createSession(userId) {
  const token = newToken();
  const now = new Date();
  const exp = new Date(now.getTime() + THIRTY_DAYS);
  db.prepare('INSERT INTO sessions(token,user_id,created_at,expires_at) VALUES(?,?,?,?)')
    .run(token, userId, now.toISOString(), exp.toISOString());
  return token;
}

export function destroySession(token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token=?').run(token);
}

// So'rovdan Bearer tokenni ajratib olish
export function tokenFromReq(req) {
  const h = req.headers['authorization'] || '';
  if (h.startsWith('Bearer ')) return h.slice(7).trim();
  return null;
}

// Token orqali foydalanuvchini olish (muddati va bloklanganini tekshiradi)
export function userFromReq(req) {
  const token = tokenFromReq(req);
  if (!token) return null;
  const s = db.prepare('SELECT * FROM sessions WHERE token=?').get(token);
  if (!s) return null;
  if (new Date(s.expires_at).getTime() < Date.now()) {
    destroySession(token);
    return null;
  }
  const u = db.prepare('SELECT id,name,email,phone,role,address,region,blocked,created_at FROM users WHERE id=?')
    .get(s.user_id);
  if (!u || u.blocked) return null;
  return u;
}

// Eskirgan sessiyalarni tozalash
export function cleanupSessions() {
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(new Date().toISOString());
}
