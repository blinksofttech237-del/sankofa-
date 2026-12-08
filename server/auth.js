import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, db, getUserById } from './db.js';

const secretFile = path.join(DATA_DIR, 'secret.key');

function loadSecret() {
  if (process.env.AUTH_SECRET) {
    if (process.env.AUTH_SECRET.length < 32) {
      console.warn('[auth] AUTH_SECRET est trop court : utilisez au moins 32 caractères aléatoires.');
    }
    return process.env.AUTH_SECRET;
  }
  if (process.env.VERCEL) {
    // Sur Vercel, /tmp est propre à chaque instance : un secret généré ici
    // invaliderait les sessions au hasard d'une instance à l'autre.
    throw new Error('AUTH_SECRET doit être défini dans les variables d’environnement Vercel.');
  }
  if (fs.existsSync(secretFile)) return fs.readFileSync(secretFile, 'utf8').trim();
  const secret = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretFile, secret, { mode: 0o600 });
  return secret;
}

const SECRET = loadSecret();
const TOKEN_TTL = 60 * 60 * 24 * 30;
const ADMIN_TOKEN_TTL = 60 * 60 * 12;
const ADMIN_SECRET = crypto.createHmac('sha256', SECRET).update('sankofa-admin').digest();

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

// Empreinte factice : vérifiée quand le compte n'existe pas, pour que le temps
// de réponse ne révèle pas quelles adresses sont inscrites.
const DUMMY_HASH = hashPassword(crypto.randomBytes(12).toString('hex'));

export function verifyPassword(password, stored) {
  if (typeof password !== 'string' || password.length > 200) return false;
  if (typeof stored !== 'string') {
    verifyPassword('x', DUMMY_HASH);
    return false;
  }
  const [scheme, saltHex, hashHex] = stored.split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function sign(data) {
  return crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
}

export function createToken(userId, sessionVersion = 0) {
  const payload = Buffer.from(
    JSON.stringify({
      uid: userId,
      sv: Number(sessionVersion) || 0,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + TOKEN_TTL,
    }),
  ).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = sign(payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.uid || typeof data.exp !== 'number' || data.exp < Date.now() / 1000) return null;
    return data;
  } catch {
    return null;
  }
}

export function createAdminToken(admin) {
  const payload = Buffer.from(
    JSON.stringify({
      aid: admin.id,
      role: admin.role,
      sv: Number(admin.session_version) || 0,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + ADMIN_TOKEN_TTL,
    }),
  ).toString('base64url');
  return `${payload}.${signAdmin(payload)}`;
}

function signAdmin(data) {
  return crypto.createHmac('sha256', ADMIN_SECRET).update(data).digest('base64url');
}

export function verifyAdminToken(token) {
  if (!token || typeof token !== 'string') return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = signAdmin(payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.aid || typeof data.exp !== 'number' || data.exp < Date.now() / 1000) return null;
    return data;
  } catch {
    return null;
  }
}

export async function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const data = verifyToken(token);
  if (!data) return res.status(401).json({ error: 'Authentification requise.' });
  try {
    const user = await getUserById(data.uid);
    if (!user) return res.status(401).json({ error: 'Session invalide.' });
    // Toute session émise avant une déconnexion globale ou un changement de mot
    // de passe est refusée.
    if ((Number(data.sv) || 0) !== (Number(user.session_version) || 0)) {
      return res.status(401).json({ error: 'Votre session a expiré. Reconnectez-vous.', code: 'SESSION_REVOKED' });
    }
    if (user.suspended_at) {
      return res.status(403).json({ error: 'Votre compte est suspendu. Contactez le support Sankofa.', code: 'SUSPENDED' });
    }
    req.user = user;
    req.userId = user.id;
    touchPresence(user.id);
    next();
  } catch (err) {
    next(err);
  }
}

// Présence : last_active est rafraîchi au plus une fois par minute et par membre.
const presenceSeen = new Map();
function touchPresence(userId) {
  const now = Date.now();
  if (now - (presenceSeen.get(userId) || 0) < 60_000) return;
  presenceSeen.set(userId, now);
  if (presenceSeen.size > 5000) presenceSeen.clear();
  const iso = new Date(now).toISOString();
  db.prepare('UPDATE profiles SET online = 1, last_active = ? WHERE user_id = ?')
    .run(iso, userId)
    .catch((err) => console.error('[presence]', err.message));
}
