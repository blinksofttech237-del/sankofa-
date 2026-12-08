import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { KYC_DIR, KYC_DOC_TYPES, ageFromBirthdate, db, getProfileRow, getUserById, mapProfile } from './db.js';
import { createAdminToken, hashPassword, verifyAdminToken, verifyPassword } from './auth.js';
import { hit, isLimited, passwordProblem, resetLimit, safeInternalLink } from './security.js';

const router = express.Router();

const PLAN_IDS = ['free', 'gold', 'platinum'];
const ADMIN_ROLES = ['superadmin', 'moderator', 'support'];
const MEET_ADMIN_STATUSES = ['pending', 'contacted', 'scheduled', 'completed', 'cancelled'];
const REPORT_STATUSES = ['open', 'resolved', 'dismissed'];
const KYC_STATUSES = ['pending', 'approved', 'rejected'];
const KYC_DOC_LABELS = { cni: 'Carte nationale d’identité', passport: 'Passeport', license: 'Permis de conduire' };
const AUDIENCES = ['all', 'active', 'free', 'gold', 'platinum', 'verified', 'suspended'];
const DEFAULT_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@sankofa.app').toLowerCase();
const IS_PROD = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;
// En production, jamais de mot de passe administrateur connu publiquement.
const DEFAULT_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD
  || (IS_PROD ? `${crypto.randomBytes(12).toString('base64url')}9a` : 'AdminSankofa2026!');

// Matrice des droits : chaque rôle ne voit et ne fait que ce que sa mission exige.
//  - superadmin : tout, dont finances, diffusion, suppression et équipe ;
//  - moderator  : sécurité de la communauté (membres, signalements, KYC, rencontres) ;
//  - support    : consultation et suivi de l'organisation des rencontres.
const PERMISSIONS = {
  'dashboard.view': ['superadmin', 'moderator', 'support'],
  'users.view': ['superadmin', 'moderator', 'support'],
  'users.moderate': ['superadmin', 'moderator'],
  'users.plan': ['superadmin'],
  'users.delete': ['superadmin'],
  'reports.view': ['superadmin', 'moderator', 'support'],
  'reports.resolve': ['superadmin', 'moderator'],
  'kyc.review': ['superadmin', 'moderator'],
  'meets.view': ['superadmin', 'moderator', 'support'],
  'meets.update': ['superadmin', 'moderator', 'support'],
  'meets.draw': ['superadmin'],
  'billing.view': ['superadmin', 'support'],
  'broadcast.send': ['superadmin'],
  'audit.view': ['superadmin', 'moderator'],
};

export function permissionsFor(role) {
  return Object.entries(PERMISSIONS)
    .filter(([, roles]) => roles.includes(role))
    .map(([key]) => key);
}

function can(permission) {
  return (req, res, next) => {
    if (!PERMISSIONS[permission]?.includes(req.admin?.role)) {
      return res.status(403).json({ error: 'Votre rôle ne permet pas cette action.', code: 'FORBIDDEN' });
    }
    next();
  };
}

const isoNow = () => new Date().toISOString();
const clean = (value, max = 500) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const like = (value) => `%${value.replace(/[%_]/g, '')}%`;

const ah = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch((err) => {
    console.error('[admin]', err);
    if (!res.headersSent) res.status(500).json({ error: 'Une erreur interne est survenue.' });
    else next(err);
  });
};

function publicAdmin(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    active: !!row.active,
    createdAt: row.created_at,
    lastLogin: row.last_login,
    permissions: permissionsFor(row.role),
  };
}

function removeKycFilesFor(row) {
  if (!row) return;
  for (const key of ['front_file', 'back_file', 'selfie_file']) {
    if (!row[key]) continue;
    try {
      fs.unlinkSync(path.join(KYC_DIR, path.basename(row[key])));
    } catch {
      // déjà supprimé
    }
  }
}

function getAdminById(id) {
  return db.prepare('SELECT * FROM admins WHERE id = ?').get(id);
}

function getAdminByEmail(email) {
  return db.prepare('SELECT * FROM admins WHERE email = ?').get(String(email || '').toLowerCase());
}

export function logAudit(adminId, action, targetType = '', targetId = null, details = '') {
  return db
    .prepare('INSERT INTO admin_audit (admin_id, action, target_type, target_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(adminId, action, targetType, targetId, details, isoNow());
}

export async function ensureDefaultAdmin() {
  const row = await db.prepare('SELECT COUNT(*) AS n FROM admins').get();
  if (Number(row.n) > 0) return;
  const existing = await getAdminByEmail(DEFAULT_ADMIN_EMAIL);
  if (existing) return;
  await db
    .prepare('INSERT INTO admins (email, password_hash, name, role, active, created_at) VALUES (?, ?, ?, ?, 1, ?)')
    .run(DEFAULT_ADMIN_EMAIL, hashPassword(DEFAULT_ADMIN_PASSWORD), 'Administrateur Sankofa', 'superadmin', isoNow());
  console.log(`[admin] compte administrateur créé : ${DEFAULT_ADMIN_EMAIL}`);
  if (IS_PROD && !process.env.ADMIN_PASSWORD) {
    console.log(`[admin] mot de passe initial généré (à changer immédiatement) : ${DEFAULT_ADMIN_PASSWORD}`);
  }
}

async function adminRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const data = verifyAdminToken(token);
  if (!data) return res.status(401).json({ error: 'Session administrateur requise.' });
  try {
    const admin = await getAdminById(data.aid);
    if (!admin || !admin.active) {
      return res.status(401).json({ error: 'Compte administrateur invalide ou désactivé.' });
    }
    if ((Number(data.sv) || 0) !== (Number(admin.session_version) || 0)) {
      return res.status(401).json({ error: 'Session administrateur expirée. Reconnectez-vous.', code: 'SESSION_REVOKED' });
    }
    req.admin = admin;
    req.adminId = admin.id;
    next();
  } catch (err) {
    next(err);
  }
}

function superadminOnly(req, res, next) {
  if (req.admin.role !== 'superadmin') {
    return res.status(403).json({ error: 'Action réservée aux super administrateurs.' });
  }
  next();
}

function pageParams(req, defaultLimit = 20, maxLimit = 100) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(maxLimit, Math.max(5, Number(req.query.limit) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

function pagination(page, limit, total) {
  return { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}

function audienceWhere(audience) {
  switch (audience) {
    case 'active':
      return { sql: 'WHERE u.suspended_at IS NULL', params: [] };
    case 'free':
      return { sql: "WHERE u.plan = 'free' AND u.suspended_at IS NULL", params: [] };
    case 'gold':
      return { sql: "WHERE u.plan = 'gold' AND u.suspended_at IS NULL", params: [] };
    case 'platinum':
      return { sql: "WHERE u.plan = 'platinum' AND u.suspended_at IS NULL", params: [] };
    case 'verified':
      return {
        sql: 'WHERE u.suspended_at IS NULL AND EXISTS (SELECT 1 FROM profiles p WHERE p.user_id = u.id AND p.verified = 1)',
        params: [],
      };
    case 'suspended':
      return { sql: 'WHERE u.suspended_at IS NOT NULL', params: [] };
    default:
      return { sql: '', params: [] };
  }
}

function notification(userId, type, title, body, link) {
  return db
    .prepare('INSERT INTO notifications (user_id, type, title, body, link, read_at, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)')
    .run(userId, type, title, body, link, isoNow());
}

function mapMeetRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    conversationId: row.conversation_id,
    status: row.status,
    adminStatus: row.admin_status || 'pending',
    adminNote: row.admin_note || '',
    adminUpdatedAt: row.admin_updated_at,
    createdAt: row.created_at,
    decidedAt: row.decided_at,
    fundedAt: row.funded_at || null,
    pair: [
      { id: row.user_a, name: row.a_name || `Membre #${row.user_a}`, avatar: row.a_avatar || null },
      { id: row.user_b, name: row.b_name || `Membre #${row.user_b}`, avatar: row.b_avatar || null },
    ],
  };
}

const ADMIN_LOGIN_WINDOW = 15 * 60 * 1000;

router.post('/auth/login', ah(async (req, res) => {
  const email = clean(req.body?.email, 160).toLowerCase();
  const ipKey = `admin-login:ip:${req.ip || 'unknown'}`;
  const accountKey = `admin-login:acct:${email}`;
  if (isLimited(ipKey, 8) || isLimited(accountKey, 5)) {
    res.setHeader('Retry-After', '900');
    return res.status(429).json({ error: 'Trop de tentatives. Réessayez dans 15 minutes.' });
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const admin = email ? await getAdminByEmail(email) : null;
  // verifyPassword est toujours appelé : temps de réponse identique, compte existant ou non.
  const valid = verifyPassword(password, admin?.password_hash);
  if (!admin || !admin.active || !valid) {
    hit(ipKey, 8, ADMIN_LOGIN_WINDOW);
    hit(accountKey, 5, ADMIN_LOGIN_WINDOW);
    if (admin) await logAudit(admin.id, 'admin.login_failed', 'admin', admin.id, `Échec de connexion depuis ${req.ip || 'IP inconnue'}`);
    return res.status(401).json({ error: 'Identifiants administrateur invalides.' });
  }
  resetLimit(ipKey);
  resetLimit(accountKey);
  await db.prepare('UPDATE admins SET last_login = ? WHERE id = ?').run(isoNow(), admin.id);
  await logAudit(admin.id, 'admin.login', 'admin', admin.id, 'Connexion au back-office');
  res.json({ token: createAdminToken(admin), admin: publicAdmin(admin) });
}));

router.use(adminRequired);

router.get('/auth/me', (req, res) => {
  res.json({ admin: publicAdmin(req.admin) });
});

// Déconnexion serveur : le jeton courant (et tous ceux de cet admin) sont révoqués.
router.post('/auth/logout', ah(async (req, res) => {
  await db.prepare('UPDATE admins SET session_version = session_version + 1 WHERE id = ?').run(req.adminId);
  await logAudit(req.adminId, 'admin.logout', 'admin', req.adminId, 'Déconnexion du back-office');
  res.json({ ok: true });
}));

// Changement de son propre mot de passe (tous rôles).
router.put('/auth/password', ah(async (req, res) => {
  const current = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const next = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (!verifyPassword(current, req.admin.password_hash)) {
    return res.status(400).json({ error: 'Mot de passe actuel incorrect.' });
  }
  const weak = passwordProblem(next, { min: 12, email: req.admin.email });
  if (weak) return res.status(400).json({ error: weak });
  const updated = await db
    .prepare('UPDATE admins SET password_hash = ?, session_version = session_version + 1 WHERE id = ? RETURNING *')
    .get(hashPassword(next), req.adminId);
  await logAudit(req.adminId, 'admin.password', 'admin', req.adminId, 'Mot de passe modifié');
  res.json({ ok: true, token: createAdminToken(updated), admin: publicAdmin(updated) });
}));

router.get('/dashboard', can('dashboard.view'), ah(async (req, res) => {
  const [stats, plans, countries, recentReports, recentMeets, recentAudit, userSeries, messageSeries] = await Promise.all([
    db.prepare(
      `SELECT
        (SELECT COUNT(*) FROM users) AS users,
        (SELECT COUNT(*) FROM users WHERE suspended_at IS NOT NULL) AS suspended,
        (SELECT COUNT(*) FROM users WHERE suspended_at IS NULL) AS active,
        (SELECT COUNT(*) FROM profiles WHERE verified = 1) AS verified,
        (SELECT COUNT(*) FROM matches) AS matches,
        (SELECT COUNT(*) FROM conversations) AS conversations,
        (SELECT COUNT(*) FROM messages) AS messages,
        (SELECT COUNT(*) FROM likes) AS likes,
        (SELECT COUNT(*) FROM reports WHERE status = 'open') AS open_reports,
        (SELECT COUNT(*) FROM kyc_submissions WHERE status = 'pending') AS kyc_pending,
        (SELECT COUNT(*) FROM meets) AS meets,
        (SELECT COUNT(*) FROM meets WHERE status = 'accepted') AS accepted_meets,
        (SELECT COUNT(*) FROM meets WHERE status = 'funded') AS funded_meets,
        (SELECT COALESCE(SUM(amount), 0) FROM billing WHERE status = 'paid') AS revenue,
        (SELECT COUNT(*) FROM billing WHERE status = 'paid') AS subscriptions,
        (SELECT COUNT(*) FROM admins WHERE active = 1) AS admins`,
    ).get(),
    db.prepare('SELECT plan, COUNT(*) AS n FROM users GROUP BY plan').all(),
    db.prepare('SELECT country, COUNT(*) AS n FROM profiles GROUP BY country ORDER BY n DESC LIMIT 6').all(),
    db
      .prepare(
        `SELECT r.*, rp.first_name AS reporter_name, dp.first_name AS reported_name, dp.avatar AS reported_avatar
         FROM reports r
         JOIN profiles rp ON rp.user_id = r.reporter_id
         JOIN profiles dp ON dp.user_id = r.reported_id
         ORDER BY r.created_at DESC LIMIT 5`,
      )
      .all(),
    db
      .prepare(
        `SELECT m.*, pa.first_name AS a_name, pa.avatar AS a_avatar, pb.first_name AS b_name, pb.avatar AS b_avatar
         FROM meets m
         JOIN profiles pa ON pa.user_id = m.user_a
         JOIN profiles pb ON pb.user_id = m.user_b
         ORDER BY m.created_at DESC LIMIT 5`,
      )
      .all(),
    db
      .prepare(
        `SELECT a.*, ad.name AS admin_name, ad.email AS admin_email
         FROM admin_audit a LEFT JOIN admins ad ON ad.id = a.admin_id
         ORDER BY a.created_at DESC LIMIT 6`,
      )
      .all(),
    db
      .prepare(
        `SELECT to_char((created_at::timestamptz)::date, 'YYYY-MM-DD') AS day, COUNT(*) AS n
         FROM users WHERE created_at::timestamptz >= CURRENT_DATE - INTERVAL '13 days'
         GROUP BY 1 ORDER BY 1`,
      )
      .all(),
    db
      .prepare(
        `SELECT to_char((created_at::timestamptz)::date, 'YYYY-MM-DD') AS day, COUNT(*) AS n
         FROM messages WHERE created_at::timestamptz >= CURRENT_DATE - INTERVAL '13 days'
         GROUP BY 1 ORDER BY 1`,
      )
      .all(),
  ]);

  const days = [];
  const userMap = new Map(userSeries.map((r) => [r.day, Number(r.n)]));
  const messageMap = new Map(messageSeries.map((r) => [r.day, Number(r.n)]));
  for (let i = 13; i >= 0; i -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const key = date.toISOString().slice(0, 10);
    days.push({
      day: key,
      label: new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit' }).format(date),
      users: userMap.get(key) || 0,
      messages: messageMap.get(key) || 0,
    });
  }

  const planCounts = plans.reduce((acc, row) => ({ ...acc, [row.plan]: Number(row.n) }), {});

  res.json({
    stats: {
      users: Number(stats.users),
      active: Number(stats.active),
      suspended: Number(stats.suspended),
      verified: Number(stats.verified),
      matches: Number(stats.matches),
      conversations: Number(stats.conversations),
      messages: Number(stats.messages),
      likes: Number(stats.likes),
      openReports: Number(stats.open_reports),
      kycPending: Number(stats.kyc_pending),
      meets: Number(stats.meets),
      acceptedMeets: Number(stats.accepted_meets),
      fundedMeets: Number(stats.funded_meets),
      revenue: Number(stats.revenue),
      subscriptions: Number(stats.subscriptions),
      admins: Number(stats.admins),
    },
    plans: {
      free: planCounts.free || 0,
      gold: planCounts.gold || 0,
      platinum: planCounts.platinum || 0,
    },
    countries: countries.map((c) => ({ country: c.country, count: Number(c.n) })),
    series: days,
    recentReports,
    recentMeets: recentMeets.map(mapMeetRow),
    recentAudit,
    generatedAt: isoNow(),
  });
}));

router.get('/users', can('users.view'), ah(async (req, res) => {
  const { page, limit, offset } = pageParams(req);
  const q = clean(req.query.q, 80);
  const plan = PLAN_IDS.includes(req.query.plan) ? req.query.plan : '';
  const status = ['active', 'suspended', 'verified'].includes(req.query.status) ? req.query.status : '';
  const where = [];
  const params = [];
  if (q) {
    where.push('(u.email ILIKE ? OR p.first_name ILIKE ? OR p.city ILIKE ?)');
    const term = like(q);
    params.push(term, term, term);
  }
  if (plan) {
    where.push('u.plan = ?');
    params.push(plan);
  }
  if (status === 'active') where.push('u.suspended_at IS NULL');
  if (status === 'suspended') where.push('u.suspended_at IS NOT NULL');
  if (status === 'verified') where.push('p.verified = 1');
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const totalRow = await db
    .prepare(`SELECT COUNT(*) AS n FROM users u LEFT JOIN profiles p ON p.user_id = u.id ${clause}`)
    .get(...params);

  const rows = await db
    .prepare(
      `SELECT u.id, u.email, u.plan, u.plan_expires, u.auto_renew, u.created_at, u.last_seen,
              u.suspended_at, u.suspended_reason,
              p.first_name, p.city, p.country, p.avatar, p.verified, p.online,
              (SELECT COUNT(*) FROM matches m WHERE m.user_a = u.id OR m.user_b = u.id) AS matches,
              (SELECT COUNT(*) FROM reports r WHERE r.reported_id = u.id AND r.status = 'open') AS open_reports
       FROM users u
       LEFT JOIN profiles p ON p.user_id = u.id
       ${clause}
       ORDER BY u.created_at DESC, u.id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset);

  res.json({
    items: rows.map((row) => ({
      id: row.id,
      email: row.email,
      firstName: row.first_name || '—',
      city: row.city || '',
      country: row.country || '',
      avatar: row.avatar,
      plan: row.plan,
      planExpires: row.plan_expires,
      verified: !!row.verified,
      online: !!row.online,
      suspended: !!row.suspended_at,
      suspendedReason: row.suspended_reason || '',
      matches: Number(row.matches) || 0,
      openReports: Number(row.open_reports) || 0,
      createdAt: row.created_at,
      lastSeen: row.last_seen,
    })),
    pagination: pagination(page, limit, Number(totalRow.n)),
  });
}));

router.get('/users/:id', can('users.view'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const user = await getUserById(id);
  if (!user) return res.status(404).json({ error: 'Membre introuvable.' });
  const profileRow = await getProfileRow(id);
  const [billing, reports, meets, audit, counts, notifications] = await Promise.all([
    db.prepare('SELECT * FROM billing WHERE user_id = ? ORDER BY created_at DESC LIMIT 20').all(id),
    db
      .prepare(
        `SELECT r.*, p.first_name AS reporter_name
         FROM reports r JOIN profiles p ON p.user_id = r.reporter_id
         WHERE r.reported_id = ? ORDER BY r.created_at DESC LIMIT 20`,
      )
      .all(id),
    db
      .prepare(
        `SELECT m.*,
          CASE WHEN m.user_a = ? THEN pb.first_name ELSE pa.first_name END AS other_name,
          CASE WHEN m.user_a = ? THEN pb.avatar ELSE pa.avatar END AS other_avatar
         FROM meets m
         JOIN profiles pa ON pa.user_id = m.user_a
         JOIN profiles pb ON pb.user_id = m.user_b
         WHERE m.user_a = ? OR m.user_b = ?
         ORDER BY m.created_at DESC LIMIT 20`,
      )
      .all(id, id, id, id),
    db
      .prepare(
        `SELECT a.*, ad.name AS admin_name FROM admin_audit a LEFT JOIN admins ad ON ad.id = a.admin_id
         WHERE a.target_type = 'user' AND a.target_id = ? ORDER BY a.created_at DESC LIMIT 30`,
      )
      .all(id),
    db
      .prepare(
        `SELECT
          (SELECT COUNT(*) FROM matches WHERE user_a = ? OR user_b = ?) AS matches,
          (SELECT COUNT(*) FROM likes WHERE from_user = ?) AS likes_sent,
          (SELECT COUNT(*) FROM likes WHERE to_user = ?) AS likes_received,
          (SELECT COUNT(*) FROM conversations WHERE user_a = ? OR user_b = ?) AS conversations,
          (SELECT COUNT(*) FROM messages WHERE sender_id = ?) AS messages_sent,
          (SELECT COUNT(*) FROM notifications WHERE user_id = ?) AS notifications,
          (SELECT COUNT(*) FROM blocks WHERE blocker_id = ? OR blocked_id = ?) AS blocks`,
      )
      .get(id, id, id, id, id, id, id, id, id, id),
    db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ?').get(id),
  ]);

  res.json({
    user: {
      id: user.id,
      email: user.email,
      plan: user.plan,
      planExpires: user.plan_expires,
      planMonths: user.plan_months,
      autoRenew: !!user.auto_renew,
      incognito: !!user.incognito,
      createdAt: user.created_at,
      lastSeen: user.last_seen,
      suspendedAt: user.suspended_at,
      suspendedReason: user.suspended_reason || '',
    },
    profile: profileRow ? mapProfile(profileRow) : null,
    stats: {
      matches: Number(counts.matches),
      likesSent: Number(counts.likes_sent),
      likesReceived: Number(counts.likes_received),
      conversations: Number(counts.conversations),
      messagesSent: Number(counts.messages_sent),
      notifications: Number(notifications.n),
      blocks: Number(counts.blocks),
    },
    billing: billing.map((b) => ({
      id: b.id,
      plan: b.plan,
      months: b.months,
      amount: Number(b.amount),
      currency: b.currency,
      status: b.status,
      createdAt: b.created_at,
    })),
    reports: reports.map((r) => ({
      id: r.id,
      reporterId: r.reporter_id,
      reporterName: r.reporter_name,
      reason: r.reason,
      details: r.details,
      status: r.status,
      resolutionNote: r.resolution_note,
      createdAt: r.created_at,
      resolvedAt: r.resolved_at,
    })),
    meets: meets.map((m) => ({
      id: m.id,
      status: m.status,
      adminStatus: m.admin_status,
      adminNote: m.admin_note,
      createdAt: m.created_at,
      fundedAt: m.funded_at || null,
      other: { id: m.user_a === id ? m.user_b : m.user_a, name: m.other_name, avatar: m.other_avatar },
    })),
    audit: audit.map((a) => ({
      id: a.id,
      action: a.action,
      adminName: a.admin_name || 'Système',
      details: a.details,
      createdAt: a.created_at,
    })),
  });
}));

router.post('/users/:id/verify', can('users.moderate'), ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!(await getUserById(id))) return res.status(404).json({ error: 'Membre introuvable.' });
  const verified = req.body?.verified === true || req.body?.verified === 1;
  if (verified) {
    await db.prepare('UPDATE profiles SET verified = 1, updated_at = ? WHERE user_id = ?').run(isoNow(), id);
  } else {
    await db.prepare('UPDATE profiles SET verified = 0, kyc_verified = 0, updated_at = ? WHERE user_id = ?').run(isoNow(), id);
  }
  await logAudit(req.adminId, verified ? 'user.verify' : 'user.unverify', 'user', id, verified ? 'Profil vérifié' : 'Vérification retirée');
  await notification(
    id,
    'system',
    verified ? 'Votre profil est vérifié' : 'Vérification retirée',
    verified
      ? 'Votre profil porte désormais le badge vérifié. Il inspire davantage confiance aux autres membres.'
      : 'Le badge vérifié a été retiré de votre profil. Contactez le support pour plus d’informations.',
    '/parametres',
  );
  res.json({ ok: true, verified });
}));

router.post('/users/:id/suspend', can('users.moderate'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const user = await getUserById(id);
  if (!user) return res.status(404).json({ error: 'Membre introuvable.' });
  const reason = clean(req.body?.reason, 500) || 'Non conforme aux règles de la communauté.';
  // La suspension révoque aussi toutes les sessions ouvertes du membre.
  await db
    .prepare('UPDATE users SET suspended_at = ?, suspended_reason = ?, session_version = session_version + 1 WHERE id = ?')
    .run(isoNow(), reason, id);
  await db.prepare('UPDATE profiles SET online = 0 WHERE user_id = ?').run(id);
  await logAudit(req.adminId, 'user.suspend', 'user', id, reason);
  await notification(
    id,
    'system',
    'Compte suspendu',
    `Votre compte a été suspendu par la modération. Motif : ${reason}`,
    '/securite',
  );
  res.json({ ok: true });
}));

router.post('/users/:id/restore', can('users.moderate'), ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!(await getUserById(id))) return res.status(404).json({ error: 'Membre introuvable.' });
  await db.prepare('UPDATE users SET suspended_at = NULL, suspended_reason = ? WHERE id = ?').run('', id);
  await logAudit(req.adminId, 'user.restore', 'user', id, 'Suspension levée');
  await notification(
    id,
    'system',
    'Compte réactivé',
    'Votre compte a été réactivé par l’équipe Sankofa. Vous pouvez à nouveau utiliser la plateforme.',
    '/decouvrir',
  );
  res.json({ ok: true });
}));

router.post('/users/:id/plan', can('users.plan'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const user = await getUserById(id);
  if (!user) return res.status(404).json({ error: 'Membre introuvable.' });
  const plan = req.body?.plan;
  if (!PLAN_IDS.includes(plan)) return res.status(400).json({ error: 'Formule invalide.' });
  let months = null;
  let expires = null;
  if (plan !== 'free') {
    months = Number(req.body?.months);
    if (![1, 3, 6, 12].includes(months)) return res.status(400).json({ error: 'Durée invalide.' });
    const base = user.plan_expires && new Date(user.plan_expires).getTime() > Date.now() ? new Date(user.plan_expires) : new Date();
    expires = new Date(base);
    expires.setMonth(expires.getMonth() + months);
    expires = expires.toISOString();
  }
  await db
    .prepare(
      `UPDATE users SET plan = ?, plan_months = ?, plan_expires = ?, auto_renew = 0 WHERE id = ?`,
    )
    .run(plan, months, expires, id);
  if (plan !== 'platinum') await db.prepare('UPDATE users SET incognito = 0 WHERE id = ?').run(id);
  await logAudit(req.adminId, 'user.plan', 'user', id, `Formule ${plan}${months ? ` (${months} mois)` : ''}`);
  await notification(
    id,
    'system',
    'Abonnement mis à jour',
    plan === 'free'
      ? 'Votre compte est revenu à la formule Standard.'
      : `L’équipe Sankofa a activé la formule ${plan === 'gold' ? 'Gold' : 'Platinum'} pour votre compte.`,
    '/tarifs',
  );
  res.json({ ok: true, plan, planExpires: expires });
}));

router.delete('/users/:id', can('users.delete'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const user = await getUserById(id);
  if (!user) return res.status(404).json({ error: 'Membre introuvable.' });
  const kyc = await db.prepare('SELECT * FROM kyc_submissions WHERE user_id = ?').get(id);
  await db.prepare('DELETE FROM users WHERE id = ?').run(id);
  removeKycFilesFor(kyc);
  await logAudit(req.adminId, 'user.delete', 'user', id, `Compte ${user.email} supprimé`);
  res.json({ ok: true });
}));

router.get('/reports', can('reports.view'), ah(async (req, res) => {
  const { page, limit, offset } = pageParams(req);
  const status = REPORT_STATUSES.includes(req.query.status) ? req.query.status : '';
  const clause = status ? 'WHERE r.status = ?' : '';
  const params = status ? [status] : [];
  const totalRow = await db.prepare(`SELECT COUNT(*) AS n FROM reports r ${clause}`).get(...params);
  const rows = await db
    .prepare(
      `SELECT r.*, rp.first_name AS reporter_name, rp.avatar AS reporter_avatar,
              dp.first_name AS reported_name, dp.avatar AS reported_avatar
       FROM reports r
       JOIN profiles rp ON rp.user_id = r.reporter_id
       JOIN profiles dp ON dp.user_id = r.reported_id
       ${clause}
       ORDER BY CASE WHEN r.status = 'open' THEN 0 ELSE 1 END, r.created_at DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset);
  const counts = await db.prepare('SELECT status, COUNT(*) AS n FROM reports GROUP BY status').all();
  const countMap = counts.reduce((acc, row) => ({ ...acc, [row.status]: Number(row.n) }), {});
  res.json({
    items: rows.map((r) => ({
      id: r.id,
      reporter: { id: r.reporter_id, name: r.reporter_name, avatar: r.reporter_avatar },
      reported: { id: r.reported_id, name: r.reported_name, avatar: r.reported_avatar },
      reason: r.reason,
      details: r.details,
      status: r.status,
      resolutionNote: r.resolution_note,
      createdAt: r.created_at,
      resolvedAt: r.resolved_at,
    })),
    counts: { open: countMap.open || 0, resolved: countMap.resolved || 0, dismissed: countMap.dismissed || 0 },
    pagination: pagination(page, limit, Number(totalRow.n)),
  });
}));

router.post('/reports/:id/resolve', can('reports.resolve'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const report = await db.prepare('SELECT * FROM reports WHERE id = ?').get(id);
  if (!report) return res.status(404).json({ error: 'Signalement introuvable.' });
  const status = req.body?.status === 'dismissed' ? 'dismissed' : 'resolved';
  const note = clean(req.body?.note, 1000);
  await db
    .prepare('UPDATE reports SET status = ?, resolved_at = ?, resolved_by = ?, resolution_note = ? WHERE id = ?')
    .run(status, isoNow(), req.adminId, note, id);
  await logAudit(req.adminId, `report.${status}`, 'report', id, note || `Signalement ${status}`);
  await notification(
    report.reporter_id,
    'system',
    'Signalement traité',
    status === 'resolved'
      ? 'Merci, votre signalement a été examiné et une mesure a été prise si nécessaire.'
      : 'Votre signalement a été examiné. Aucune violation n’a pu être établie cette fois-ci.',
    '/securite',
  );
  res.json({ ok: true, status });
}));

router.get('/meets', can('meets.view'), ah(async (req, res) => {
  const { page, limit, offset } = pageParams(req);
  const status = MEET_ADMIN_STATUSES.includes(req.query.status) ? req.query.status : '';
  const clause = status ? 'WHERE m.admin_status = ?' : '';
  const params = status ? [status] : [];
  const totalRow = await db.prepare(`SELECT COUNT(*) AS n FROM meets m ${clause}`).get(...params);
  const rows = await db
    .prepare(
      `SELECT m.*, pa.first_name AS a_name, pa.avatar AS a_avatar, pb.first_name AS b_name, pb.avatar AS b_avatar
       FROM meets m
       JOIN profiles pa ON pa.user_id = m.user_a
       JOIN profiles pb ON pb.user_id = m.user_b
       ${clause}
       ORDER BY m.created_at DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset);
  const counts = await db.prepare('SELECT admin_status, COUNT(*) AS n FROM meets GROUP BY admin_status').all();
  const countMap = counts.reduce((acc, row) => ({ ...acc, [row.admin_status]: Number(row.n) }), {});
  const financingRows = await db.prepare('SELECT status, COUNT(*) AS n FROM meets GROUP BY status').all();
  const financingCounts = financingRows.reduce((acc, row) => ({ ...acc, [row.status]: Number(row.n) }), {});
  res.json({
    items: rows.map(mapMeetRow),
    counts: MEET_ADMIN_STATUSES.reduce((acc, key) => ({ ...acc, [key]: countMap[key] || 0 }), { total: Number(totalRow.n) }),
    financingCounts,
    pagination: pagination(page, limit, Number(totalRow.n)),
  });
}));

router.post('/meets/draw', can('meets.draw'), ah(async (req, res) => {
  const count = Math.min(5, Math.max(1, Number(req.body?.count) || 3));
  const candidates = await db
    .prepare(
      `SELECT m.*, pa.first_name AS a_name, pa.avatar AS a_avatar, pb.first_name AS b_name, pb.avatar AS b_avatar
       FROM meets m
       JOIN profiles pa ON pa.user_id = m.user_a
       JOIN profiles pb ON pb.user_id = m.user_b
       WHERE m.status = 'accepted'
       ORDER BY RANDOM()
       LIMIT ?`,
    )
    .all(count);
  if (!candidates.length) {
    return res.json({ ok: true, selected: [], remaining: 0 });
  }
  const drawnAt = isoNow();
  const selected = [];
  for (const meet of candidates) {
    const updated = await db
      .prepare("UPDATE meets SET status = 'funded', funded_at = ?, admin_updated_at = ? WHERE id = ? AND status = 'accepted'")
      .run(drawnAt, drawnAt, meet.id);
    if (!updated.changes) continue;
    selected.push(mapMeetRow(meet));
    for (const userId of [meet.user_a, meet.user_b]) {
      await notification(
        userId,
        'meet',
        'Votre rencontre est sélectionnée et financée',
        'Félicitations ! Sankofa prend en charge votre voyage, votre hôtel, votre dîner aux chandelles et votre sécurité. Notre équipe vous contacte pour organiser le moment.',
        `/messages/${meet.conversation_id}`,
      );
    }
    await logAudit(req.adminId, 'meet.draw', 'meet', meet.id, 'Couple sélectionné au tirage Sankofa');
  }
  const remainingRow = await db.prepare("SELECT COUNT(*) AS n FROM meets WHERE status = 'accepted'").get();
  res.json({ ok: true, selected, remaining: Number(remainingRow.n) });
}));

router.get('/meets/:id', can('meets.view'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const row = await db
    .prepare(
      `SELECT m.*, pa.first_name AS a_name, pa.avatar AS a_avatar, pb.first_name AS b_name, pb.avatar AS b_avatar
       FROM meets m
       JOIN profiles pa ON pa.user_id = m.user_a
       JOIN profiles pb ON pb.user_id = m.user_b
       WHERE m.id = ?`,
    )
    .get(id);
  if (!row) return res.status(404).json({ error: 'Rencontre introuvable.' });
  res.json({ meet: mapMeetRow(row) });
}));

router.patch('/meets/:id', can('meets.update'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const meet = await db.prepare('SELECT * FROM meets WHERE id = ?').get(id);
  if (!meet) return res.status(404).json({ error: 'Rencontre introuvable.' });
  const adminStatus = MEET_ADMIN_STATUSES.includes(req.body?.adminStatus) ? req.body.adminStatus : null;
  if (!adminStatus) return res.status(400).json({ error: 'Statut invalide.' });
  const note = clean(req.body?.note, 1000);
  await db
    .prepare('UPDATE meets SET admin_status = ?, admin_note = ?, admin_updated_at = ? WHERE id = ?')
    .run(adminStatus, note, isoNow(), id);
  await logAudit(req.adminId, 'meet.update', 'meet', id, `${adminStatus}${note ? ` — ${note}` : ''}`);
  const labels = {
    pending: 'en attente de traitement',
    contacted: 'en cours de contact',
    scheduled: 'planifiée',
    completed: 'réalisée',
    cancelled: 'annulée',
  };
  for (const userId of [meet.user_a, meet.user_b]) {
    await notification(
      userId,
      'meet',
      'Votre rencontre avec Sankofa',
      `Un membre de l’équipe vous contactera pour organiser le voyage, l’hôtel, le dîner aux chandelles et la sécurité. Statut : ${labels[adminStatus]}.${note ? ` ${note}` : ''}`,
      `/messages/${meet.conversation_id}`,
    );
  }
  res.json({ ok: true, adminStatus, adminNote: note });
}));

router.get('/subscriptions', can('billing.view'), ah(async (req, res) => {
  const { page, limit, offset } = pageParams(req, 25);
  const totalRow = await db.prepare('SELECT COUNT(*) AS n FROM billing').get();
  const rows = await db
    .prepare(
      `SELECT b.*, u.email, p.first_name, p.avatar FROM billing b
       JOIN users u ON u.id = b.user_id LEFT JOIN profiles p ON p.user_id = u.id
       ORDER BY b.created_at DESC LIMIT ? OFFSET ?`,
    )
    .all(limit, offset);
  const stats = await db
    .prepare(
      `SELECT
        (SELECT COALESCE(SUM(amount), 0) FROM billing WHERE status = 'paid') AS revenue,
        (SELECT COUNT(*) FROM billing WHERE status = 'paid') AS payments,
        (SELECT COUNT(*) FROM users WHERE plan != 'free' AND suspended_at IS NULL) AS premium,
        (SELECT COUNT(*) FROM billing WHERE provider = 'sebpay' AND status = 'paid') AS sebpay_payments,
        (SELECT COUNT(*) FROM sebpay_checkouts WHERE status = 'pending' AND created_at::timestamptz > NOW() - INTERVAL '30 minutes') AS pending_checkouts`,
    )
    .get();
  const byPlan = await db
    .prepare(
      `SELECT plan, COUNT(*) AS n, COALESCE(SUM(amount), 0) AS revenue
       FROM billing WHERE status = 'paid' GROUP BY plan`,
    )
    .all();
  res.json({
    items: rows.map((b) => ({
      id: b.id,
      user: { id: b.user_id, name: b.first_name || b.email, email: b.email, avatar: b.avatar },
      plan: b.plan,
      months: b.months,
      amount: Number(b.amount),
      currency: b.currency,
      status: b.status,
      provider: b.provider || '',
      reference: b.reference || '',
      providerAmount: b.provider_amount ?? null,
      providerCurrency: b.provider_currency || null,
      createdAt: b.created_at,
    })),
    stats: {
      revenue: Number(stats.revenue),
      payments: Number(stats.payments),
      premium: Number(stats.premium),
      autoRenew: 0,
      sebpayPayments: Number(stats.sebpay_payments),
      pendingCheckouts: Number(stats.pending_checkouts),
      byPlan: byPlan.map((p) => ({ plan: p.plan, count: Number(p.n), revenue: Number(p.revenue) })),
    },
    pagination: pagination(page, limit, Number(totalRow.n)),
  });
}));

router.get('/broadcast/audience', can('broadcast.send'), ah(async (req, res) => {
  const audience = AUDIENCES.includes(req.query.audience) ? req.query.audience : 'active';
  const { sql, params } = audienceWhere(audience);
  const row = await db.prepare(`SELECT COUNT(*) AS n FROM users u ${sql}`).get(...params);
  res.json({ audience, recipients: Number(row.n) });
}));

router.post('/broadcast', can('broadcast.send'), ah(async (req, res) => {
  const title = clean(req.body?.title, 140);
  const body = clean(req.body?.body, 1000);
  const audience = AUDIENCES.includes(req.body?.audience) ? req.body.audience : 'active';
  const link = safeInternalLink(clean(req.body?.link, 200) || '/');
  if (!title || !body) return res.status(400).json({ error: 'Titre et message requis.' });
  const { sql, params } = audienceWhere(audience);
  const result = await db
    .prepare(
      `INSERT INTO notifications (user_id, type, title, body, link, read_at, created_at)
       SELECT u.id, 'system', ?, ?, ?, NULL, ? FROM users u ${sql}`,
    )
    .run(title, body, link, isoNow(), ...params);
  await logAudit(req.adminId, 'broadcast.send', 'audience', null, `${audience} — ${title} (${result.changes} destinataires)`);
  res.json({ ok: true, recipients: result.changes, audience });
}));

router.get('/audit', can('audit.view'), ah(async (req, res) => {
  const { page, limit, offset } = pageParams(req, 30);
  const q = clean(req.query.q, 80);
  const where = [];
  const params = [];
  if (q) {
    where.push('(a.action ILIKE ? OR ad.email ILIKE ? OR a.details ILIKE ?)');
    const term = like(q);
    params.push(term, term, term);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const totalRow = await db
    .prepare(`SELECT COUNT(*) AS n FROM admin_audit a LEFT JOIN admins ad ON ad.id = a.admin_id ${clause}`)
    .get(...params);
  const rows = await db
    .prepare(
      `SELECT a.*, ad.name AS admin_name, ad.email AS admin_email
       FROM admin_audit a LEFT JOIN admins ad ON ad.id = a.admin_id
       ${clause} ORDER BY a.created_at DESC, a.id DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset);
  res.json({
    items: rows.map((a) => ({
      id: a.id,
      action: a.action,
      adminName: a.admin_name || 'Système',
      adminEmail: a.admin_email || '',
      targetType: a.target_type,
      targetId: a.target_id,
      details: a.details,
      createdAt: a.created_at,
    })),
    pagination: pagination(page, limit, Number(totalRow.n)),
  });
}));

router.get('/admins', superadminOnly, ah(async (req, res) => {
  const rows = await db.prepare('SELECT * FROM admins ORDER BY created_at ASC').all();
  res.json({ items: rows.map(publicAdmin) });
}));

router.post('/admins', superadminOnly, ah(async (req, res) => {
  const email = clean(req.body?.email, 160).toLowerCase();
  const name = clean(req.body?.name, 80);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const role = ADMIN_ROLES.includes(req.body?.role) ? req.body.role : 'support';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return res.status(400).json({ error: 'Adresse e-mail invalide.' });
  if (!name) return res.status(400).json({ error: 'Nom requis.' });
  const weak = passwordProblem(password, { min: 12, email });
  if (weak) return res.status(400).json({ error: weak });
  try {
    const result = await db
      .prepare('INSERT INTO admins (email, password_hash, name, role, active, created_at) VALUES (?, ?, ?, ?, 1, ?) RETURNING id')
      .run(email, hashPassword(password), name, role, isoNow());
    const admin = await getAdminById(result.lastInsertRowid);
    await logAudit(req.adminId, 'admin.create', 'admin', admin.id, `${email} (${role})`);
    res.status(201).json({ ok: true, admin: publicAdmin(admin) });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Un administrateur utilise déjà cette adresse.' });
    throw err;
  }
}));

router.patch('/admins/:id', superadminOnly, ah(async (req, res) => {
  const id = Number(req.params.id);
  const admin = await getAdminById(id);
  if (!admin) return res.status(404).json({ error: 'Administrateur introuvable.' });
  const updates = [];
  const params = [];
  let revoke = false;
  if (typeof req.body?.active === 'boolean') {
    if (id === req.adminId && !req.body.active) {
      return res.status(400).json({ error: 'Vous ne pouvez pas désactiver votre propre compte.' });
    }
    updates.push('active = ?');
    params.push(req.body.active ? 1 : 0);
    if (!req.body.active) revoke = true;
  }
  if (ADMIN_ROLES.includes(req.body?.role)) {
    if (id === req.adminId && req.body.role !== 'superadmin') {
      return res.status(400).json({ error: 'Vous ne pouvez pas retirer votre propre rôle super administrateur.' });
    }
    if (admin.role === 'superadmin' && req.body.role !== 'superadmin') {
      const others = await db
        .prepare("SELECT COUNT(*) AS n FROM admins WHERE role = 'superadmin' AND active = 1 AND id != ?")
        .get(id);
      if (Number(others.n) === 0) {
        return res.status(400).json({ error: 'Il doit rester au moins un super administrateur actif.' });
      }
    }
    updates.push('role = ?');
    params.push(req.body.role);
    if (req.body.role !== admin.role) revoke = true;
  }
  if (typeof req.body?.name === 'string') {
    const name = clean(req.body.name, 80);
    if (!name) return res.status(400).json({ error: 'Nom requis.' });
    updates.push('name = ?');
    params.push(name);
  }
  if (typeof req.body?.password === 'string' && req.body.password) {
    const weak = passwordProblem(req.body.password, { min: 12, email: admin.email });
    if (weak) return res.status(400).json({ error: weak });
    updates.push('password_hash = ?');
    params.push(hashPassword(req.body.password));
    revoke = true;
  }
  if (!updates.length) return res.status(400).json({ error: 'Aucune modification.' });
  // Désactivation, changement de rôle ou de mot de passe : sessions existantes révoquées.
  if (revoke && id !== req.adminId) updates.push('session_version = session_version + 1');
  params.push(id);
  await db.prepare(`UPDATE admins SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  await logAudit(
    req.adminId,
    'admin.update',
    'admin',
    id,
    updates.map((u) => u.split(' = ')[0]).filter((c) => c !== 'session_version').join(', '),
  );
  const updated = await getAdminById(id);
  res.json({ ok: true, admin: publicAdmin(updated) });
}));

function maskDocNumber(value) {
  const v = String(value || '');
  if (!v) return '';
  if (v.length <= 4) return '•'.repeat(v.length);
  return `${v.slice(0, 2)}${'•'.repeat(Math.max(3, v.length - 4))}${v.slice(-2)}`;
}

const KYC_SELECT = `SELECT k.*, p.first_name, p.avatar, p.country, p.city, p.birthdate, p.verified, p.kyc_verified,
                           u.email, u.plan, ad.name AS reviewer_name
                    FROM kyc_submissions k
                    JOIN profiles p ON p.user_id = k.user_id
                    JOIN users u ON u.id = k.user_id
                    LEFT JOIN admins ad ON ad.id = k.reviewed_by`;

function kycAdminRow(row) {
  return {
    id: row.id,
    userId: row.user_id,
    member: {
      id: row.user_id,
      name: row.first_name,
      avatar: row.avatar,
      email: row.email,
      country: row.country,
      city: row.city,
      age: ageFromBirthdate(row.birthdate),
      verified: !!row.verified,
      kycVerified: !!row.kyc_verified,
      plan: row.plan,
    },
    docType: row.doc_type,
    docLabel: KYC_DOC_LABELS[row.doc_type] || row.doc_type,
    fullName: row.full_name,
    docNumberMasked: maskDocNumber(row.doc_number),
    issuingCountry: row.issuing_country,
    status: row.status,
    rejectReason: row.reject_reason || '',
    submittedAt: row.created_at,
    reviewedAt: row.reviewed_at,
    reviewerName: row.reviewer_name || null,
  };
}

router.get('/kyc', can('kyc.review'), ah(async (req, res) => {
  const { page, limit, offset } = pageParams(req);
  const status = KYC_STATUSES.includes(req.query.status) ? req.query.status : '';
  const docType = KYC_DOC_TYPES.includes(req.query.docType) ? req.query.docType : '';
  const q = clean(req.query.q, 80);
  const clauses = [];
  const params = [];
  if (status) { clauses.push('k.status = ?'); params.push(status); }
  if (docType) { clauses.push('k.doc_type = ?'); params.push(docType); }
  if (q) {
    clauses.push('(p.first_name ILIKE ? OR u.email ILIKE ? OR k.full_name ILIKE ?)');
    params.push(like(q), like(q), like(q));
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const totalRow = await db.prepare(`SELECT COUNT(*) AS n FROM kyc_submissions k JOIN profiles p ON p.user_id = k.user_id JOIN users u ON u.id = k.user_id ${where}`).get(...params);
  const rows = await db
    .prepare(`${KYC_SELECT} ${where} ORDER BY CASE WHEN k.status = 'pending' THEN 0 ELSE 1 END, k.created_at DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset);
  const counts = await db.prepare('SELECT status, COUNT(*) AS n FROM kyc_submissions GROUP BY status').all();
  const countMap = counts.reduce((acc, row) => ({ ...acc, [row.status]: Number(row.n) }), {});
  res.json({
    items: rows.map(kycAdminRow),
    counts: { pending: countMap.pending || 0, approved: countMap.approved || 0, rejected: countMap.rejected || 0 },
    pagination: pagination(page, limit, Number(totalRow.n)),
  });
}));

router.get('/kyc/:id', can('kyc.review'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const row = await db.prepare(`${KYC_SELECT} WHERE k.id = ?`).get(id);
  if (!row) return res.status(404).json({ error: 'Demande de vérification introuvable.' });
  // Toute consultation d'une pièce d'identité est tracée.
  await logAudit(req.adminId, 'kyc.view', 'kyc', id, `Consultation du dossier de ${row.first_name}`);
  const profile = mapProfile(await getProfileRow(row.user_id));
  const user = await getUserById(row.user_id);
  const base = `/api/admin/kyc/${id}/file`;
  res.json({
    submission: {
      ...kycAdminRow(row),
      docNumber: row.doc_number,
      birthdate: row.birthdate,
      expiresAt: row.expires_at,
      hasFront: !!row.front_file,
      hasBack: !!row.back_file,
      hasSelfie: !!row.selfie_file,
      files: {
        front: row.front_file ? `${base}/front` : null,
        back: row.back_file ? `${base}/back` : null,
        selfie: row.selfie_file ? `${base}/selfie` : null,
      },
    },
    member: profile,
    account: {
      email: user.email,
      plan: user.plan,
      createdAt: user.created_at,
      lastSeen: user.last_seen,
      suspended: !!user.suspended_at,
      suspendedReason: user.suspended_reason || '',
    },
  });
}));

router.get('/kyc/:id/file/:kind', can('kyc.review'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const kind = req.params.kind;
  if (!['front', 'back', 'selfie'].includes(kind)) return res.status(400).json({ error: 'Document invalide.' });
  const row = await db.prepare('SELECT * FROM kyc_submissions WHERE id = ?').get(id);
  const filename = row?.[`${kind}_file`];
  if (!filename) return res.status(404).json({ error: 'Document introuvable.' });
  const filePath = path.join(KYC_DIR, path.basename(filename));
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Document introuvable.' });
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.sendFile(filePath);
}));

router.post('/kyc/:id/approve', can('kyc.review'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const row = await db.prepare('SELECT * FROM kyc_submissions WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'Demande de vérification introuvable.' });
  const now = isoNow();
  await db
    .prepare("UPDATE kyc_submissions SET status = 'approved', reject_reason = '', reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ?")
    .run(req.adminId, now, now, id);
  await db.prepare('UPDATE profiles SET verified = 1, kyc_verified = 1, updated_at = ? WHERE user_id = ?').run(now, row.user_id);
  await logAudit(req.adminId, 'kyc.approve', 'kyc', id, `${KYC_DOC_LABELS[row.doc_type] || row.doc_type} — ${row.full_name}`);
  await notification(
    row.user_id,
    'system',
    'Identité vérifiée ✓',
    'Félicitations, votre identité a été vérifiée. Votre profil porte désormais le badge vérifié et inspire confiance à toute la communauté.',
    '/parametres?tab=verification',
  );
  res.json({ ok: true, status: 'approved' });
}));

router.post('/kyc/:id/reject', can('kyc.review'), ah(async (req, res) => {
  const id = Number(req.params.id);
  const row = await db.prepare('SELECT * FROM kyc_submissions WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'Demande de vérification introuvable.' });
  const reason = clean(req.body?.reason, 500);
  if (reason.length < 3) return res.status(400).json({ error: 'Indiquez un motif de rejet (au moins 3 caractères).' });
  const now = isoNow();
  await db
    .prepare("UPDATE kyc_submissions SET status = 'rejected', reject_reason = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE id = ?")
    .run(reason, req.adminId, now, now, id);
  await db.prepare('UPDATE profiles SET verified = 0, kyc_verified = 0, updated_at = ? WHERE user_id = ?').run(now, row.user_id);
  await logAudit(req.adminId, 'kyc.reject', 'kyc', id, reason);
  await notification(
    row.user_id,
    'system',
    'Vérification d’identité refusée',
    `Votre document n’a pas pu être validé. Motif : ${reason}. Vous pouvez soumettre un nouveau document conforme.`,
    '/parametres?tab=verification',
  );
  res.json({ ok: true, status: 'rejected' });
}));

export default router;
