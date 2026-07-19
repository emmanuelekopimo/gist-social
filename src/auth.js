'use strict';
const crypto = require('crypto');
const { db } = require('./db');

const SESSION_TTL = 30 * 24 * 3600 * 1000; // 30 days

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  const [scheme, salt, hash] = String(stored).split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .run(token, userId, now, now + SESSION_TTL);
  return token;
}

function destroySession(token) {
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > -1) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

// Express middleware: attaches req.user (or null) and req.sessionToken.
function sessionMiddleware(req, res, next) {
  const cookies = parseCookies(req.headers.cookie);
  req.sessionToken = cookies.sid || null;
  req.user = null;
  if (req.sessionToken) {
    const row = db.prepare(`
      SELECT u.id, u.username, u.about, u.is_moderator, s.expires_at
      FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ?`).get(req.sessionToken);
    if (row && row.expires_at > Date.now()) {
      req.user = { id: row.id, username: row.username, about: row.about, is_moderator: !!row.is_moderator };
    } else if (row) {
      destroySession(req.sessionToken);
    }
  }
  res.locals.user = req.user;
  next();
}

function setSessionCookie(res, token) {
  res.setHeader('Set-Cookie',
    `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL / 1000)}`);
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', 'sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
}

function requireLogin(req, res, next) {
  if (!req.user) {
    const wantsJson = req.headers.accept && req.headers.accept.includes('application/json');
    if (wantsJson) return res.status(401).json({ error: 'login_required' });
    return res.redirect('/auth/login?next=' + encodeURIComponent(req.originalUrl || '/'));
  }
  next();
}

module.exports = {
  hashPassword, verifyPassword, createSession, destroySession,
  sessionMiddleware, setSessionCookie, clearSessionCookie, requireLogin,
};
