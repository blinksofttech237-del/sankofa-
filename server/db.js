import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

try {
  process.loadEnvFile(path.join(ROOT_DIR, '.env.local'));
} catch {
  // .env.local facultatif : les variables peuvent venir de l'environnement.
}
try {
  process.loadEnvFile(path.join(ROOT_DIR, '.env'));
} catch {
  // idem
}

// Sur Vercel, seul /tmp est inscriptible ; les fichiers y restent éphémères
// et propres à l'instance de fonction qui les a reçus.
const RUNTIME_ROOT = process.env.VERCEL ? path.join(os.tmpdir(), 'sankofa') : null;

export const DATA_DIR = RUNTIME_ROOT ? path.join(RUNTIME_ROOT, 'data') : path.join(ROOT_DIR, 'data');
export const UPLOAD_DIR = RUNTIME_ROOT ? path.join(RUNTIME_ROOT, 'uploads') : path.resolve(__dirname, 'uploads');
// Les pièces d'identité KYC sont sensibles : stockage hors du dossier /uploads servi publiquement.
export const KYC_DIR = RUNTIME_ROOT ? path.join(RUNTIME_ROOT, 'kyc-files') : path.resolve(__dirname, 'kyc-files');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(KYC_DIR, { recursive: true });

const { Pool, types } = pg;
types.setTypeParser(20, (value) => Number(value));
types.setTypeParser(1700, (value) => Number(value));

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(
    'DATABASE_URL manquant. Copiez .env.example vers .env.local et renseignez la chaîne de connexion Supabase.',
  );
}

const isLocal = /^postgres(ql)?:\/\/[^@]*@(localhost|127\.0\.0\.1)/.test(connectionString);

export const pool = new Pool({
  connectionString,
  max: Number(process.env.PGPOOL_MAX || 12),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 20_000,
  keepAlive: true,
  ssl: isLocal ? false : { rejectUnauthorized: false },
});

pool.on('error', (err) => {
  console.error('[db] erreur du pool Postgres', err);
});

function toPgPlaceholders(sql) {
  let out = '';
  let index = 0;
  let inString = false;
  for (let i = 0; i < sql.length; i += 1) {
    const char = sql[i];
    if (char === "'") {
      inString = !inString;
      out += char;
    } else if (!inString && char === '?') {
      index += 1;
      out += `$${index}`;
    } else {
      out += char;
    }
  }
  return out;
}

async function execute(target, sql, params = []) {
  return target.query(toPgPlaceholders(sql), params);
}

export async function query(sql, params = []) {
  return execute(pool, sql, params);
}

export async function all(sql, ...params) {
  const result = await execute(pool, sql, params);
  return result.rows;
}

export async function get(sql, ...params) {
  const result = await execute(pool, sql, params);
  return result.rows[0];
}

export async function run(sql, ...params) {
  const result = await execute(pool, sql, params);
  return { changes: result.rowCount, rows: result.rows, lastInsertRowid: result.rows[0]?.id };
}

export const db = {
  prepare(sql) {
    return {
      run: (...params) => run(sql, ...params),
      get: (...params) => get(sql, ...params),
      all: (...params) => all(sql, ...params),
    };
  },
  exec(sql) {
    return query(sql);
  },
};

export async function transaction(fn) {
  const client = await pool.connect();
  const api = {
    query: (sql, params = []) => execute(client, sql, params),
    all: async (sql, ...params) => (await execute(client, sql, params)).rows,
    get: async (sql, ...params) => (await execute(client, sql, params)).rows[0],
    run: async (sql, ...params) => {
      const result = await execute(client, sql, params);
      return { changes: result.rowCount, rows: result.rows, lastInsertRowid: result.rows[0]?.id };
    },
  };
  try {
    await client.query('BEGIN');
    const result = await fn(api);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function initDb() {
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await query(schema);
}

export function parseJSON(value, fallback) {
  try {
    const parsed = JSON.parse(value);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function ageFromBirthdate(birthdate) {
  if (!birthdate) return 0;
  const b = new Date(birthdate);
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age -= 1;
  return age;
}

export function getUserById(id) {
  return get('SELECT * FROM users WHERE id = ?', id);
}

export function getUserByEmail(email) {
  return get('SELECT * FROM users WHERE email = ?', email.toLowerCase());
}

export function getProfileRow(userId) {
  return get(
    `SELECT p.*, u.email, u.plan, u.plan_expires, u.auto_renew, u.incognito, u.notif_prefs, u.suspended_at,
            u.created_at AS user_created_at
     FROM profiles p JOIN users u ON u.id = p.user_id WHERE p.user_id = ?`,
    userId,
  );
}

export const KYC_DOC_TYPES = ['cni', 'passport', 'license'];

export function getKycRow(userId) {
  return get('SELECT * FROM kyc_submissions WHERE user_id = ?', userId);
}

export function kycSummary(row) {
  if (!row) return { status: 'none', docType: null, reviewedAt: null, rejectReason: '', submittedAt: null };
  return {
    status: row.status,
    docType: row.doc_type,
    reviewedAt: row.reviewed_at,
    rejectReason: row.reject_reason || '',
    submittedAt: row.created_at,
  };
}

const ONLINE_WINDOW_MS = 10 * 60 * 1000;

// Un membre réel est « en ligne » s'il a été actif ces 10 dernières minutes.
// Les profils de démonstration (@sankofa.demo) gardent leur statut figé.
function isOnline(row) {
  if (!row.online) return false;
  if (typeof row.email === 'string' && row.email.endsWith('@sankofa.demo')) return true;
  const last = row.last_active ? new Date(row.last_active).getTime() : 0;
  return Number.isFinite(last) && Date.now() - last < ONLINE_WINDOW_MS;
}

export function mapProfile(row) {
  if (!row) return null;
  return {
    id: row.user_id,
    firstName: row.first_name,
    gender: row.gender,
    seeking: row.seeking,
    age: ageFromBirthdate(row.birthdate),
    birthdate: row.birthdate,
    country: row.country,
    city: row.city,
    originCountry: row.origin_country || '',
    headline: row.headline,
    bio: row.bio,
    profession: row.profession,
    education: row.education,
    heightCm: row.height_cm,
    languages: parseJSON(row.languages, []),
    interests: parseJSON(row.interests, []),
    religion: row.religion,
    children: row.children,
    smoking: row.smoking,
    drinking: row.drinking,
    relationshipGoal: row.relationship_goal,
    avatar: row.avatar,
    photos: parseJSON(row.photos, []),
    verified: !!row.verified,
    kycVerified: !!row.kyc_verified,
    online: isOnline(row),
    lastActive: row.last_active,
    prefAgeMin: row.pref_age_min,
    prefAgeMax: row.pref_age_max,
    prefCountries: parseJSON(row.pref_countries, []),
    plan: row.plan || 'free',
  };
}

/**
 * Profil tel que les autres membres le voient : sans date de naissance exacte
 * (l'âge suffit) ni préférences de recherche, qui restent privées.
 */
export function mapPublicProfile(row) {
  const profile = mapProfile(row);
  if (!profile) return null;
  const { birthdate, prefAgeMin, prefAgeMax, prefCountries, ...rest } = profile;
  return rest;
}

export function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    plan: row.plan,
    planExpires: row.plan_expires,
    autoRenew: !!row.auto_renew,
    incognito: !!row.incognito,
    notifPrefs: parseJSON(row.notif_prefs, {}),
    createdAt: row.created_at,
  };
}

export function areBlocked(a, b) {
  return get(
    `SELECT 1 AS x FROM blocks
     WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)`,
    a,
    b,
    b,
    a,
  ).then((row) => !!row);
}

export function findMatch(a, b) {
  const [x, y] = a < b ? [a, b] : [b, a];
  return get('SELECT * FROM matches WHERE user_a = ? AND user_b = ?', x, y);
}

export function findConversation(a, b) {
  const [x, y] = a < b ? [a, b] : [b, a];
  return get('SELECT * FROM conversations WHERE user_a = ? AND user_b = ?', x, y);
}

export function conversationForUser(conversationId, userId) {
  return get(
    'SELECT * FROM conversations WHERE id = ? AND (user_a = ? OR user_b = ?)',
    conversationId,
    userId,
    userId,
  );
}

export function otherParticipant(conv, userId) {
  return conv.user_a === userId ? conv.user_b : conv.user_a;
}

export async function unreadCounts(userId) {
  const notifications = await get(
    'SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL',
    userId,
  );
  const messages = await get(
    `SELECT COUNT(*) AS n FROM messages m
     JOIN conversations c ON c.id = m.conversation_id
     WHERE (c.user_a = ? OR c.user_b = ?) AND m.sender_id != ? AND m.read_at IS NULL`,
    userId,
    userId,
    userId,
  );
  return { notifications: notifications.n, messages: messages.n };
}

export function likesYouRows(userId) {
  return all(
    `SELECT l.* FROM likes l
     WHERE l.to_user = ?
       AND NOT EXISTS (SELECT 1 FROM likes l2 WHERE l2.from_user = ? AND l2.to_user = l.from_user)
       AND NOT EXISTS (SELECT 1 FROM passes p WHERE p.from_user = ? AND p.to_user = l.from_user)
       AND NOT EXISTS (
         SELECT 1 FROM blocks b
         WHERE (b.blocker_id = ? AND b.blocked_id = l.from_user)
            OR (b.blocker_id = l.from_user AND b.blocked_id = ?)
       )
     ORDER BY l.created_at DESC`,
    userId,
    userId,
    userId,
    userId,
    userId,
  );
}

export async function likesRemaining(user, limit = 15) {
  if (user.plan !== 'free') return null;
  const row = await get(
    `SELECT COUNT(*) AS n FROM likes
     WHERE from_user = ? AND (created_at::timestamptz)::date = CURRENT_DATE`,
    user.id,
  );
  return Math.max(0, limit - row.n);
}

export function compatibility(viewer, target) {
  if (!viewer || !target) return 70;
  const sharedInterests = viewer.interests.filter((i) => target.interests.includes(i));
  const sharedLanguages = viewer.languages.filter((l) => target.languages.includes(l));
  let score = 58 + sharedInterests.length * 4 + sharedLanguages.length * 3;
  if (viewer.relationshipGoal && viewer.relationshipGoal === target.relationshipGoal) score += 5;
  if (viewer.originCountry && viewer.originCountry === target.originCountry) score += 4;
  if (viewer.country === target.country) score += 3;
  if (Math.abs(viewer.age - target.age) <= 6) score += 4;
  if (target.verified) score += 2;
  if (target.online) score += 1;
  score += (viewer.id * 7 + target.id * 13) % 5;
  return Math.max(56, Math.min(99, score));
}
