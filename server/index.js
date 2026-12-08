import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  UPLOAD_DIR,
  KYC_DIR,
  KYC_DOC_TYPES,
  areBlocked,
  compatibility,
  conversationForUser,
  db,
  findConversation,
  findMatch,
  getKycRow,
  getProfileRow,
  getUserByEmail,
  getUserById,
  initDb,
  kycSummary,
  likesRemaining,
  likesYouRows,
  mapProfile,
  mapPublicProfile,
  otherParticipant,
  parseJSON,
  publicUser,
  transaction,
  unreadCounts,
} from './db.js';
import { authRequired, createToken, hashPassword, verifyPassword } from './auth.js';
import {
  corsOptions,
  decodeImageDataUrl,
  hit,
  isLimited,
  isSafeHttpsUrl,
  passwordProblem,
  rateLimit,
  resetLimit,
  safeInternalLink,
  securityHeaders,
} from './security.js';
import { contactsAllowed, maskContacts } from './contacts.js';
import adminRouter, { ensureDefaultAdmin } from './admin.js';
import { seedIfEmpty } from './seed.js';
import {
  MOBILE_MONEY_PRICES,
  SebpayError,
  createCheckoutSession,
  getCheckoutSession,
  mobileMoneyCountry,
  mobileMoneyOptions,
  mobileMoneyPrice,
  sebpayConfigured,
  verifyWebhookSignature,
} from './sebpay.js';
import {
  COUNTRIES,
  GENDERS,
  INTERESTS,
  LANGUAGES,
  RELATIONSHIP_GOALS,
  SEEKING,
} from './seedData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 4000;
const DAILY_LIKE_LIMIT = 15;

const MEET_PACKAGE = [
  { id: 'travel', label: 'Voyage', detail: 'Trajets aller-retour organisés par Sankofa' },
  { id: 'hotel', label: 'Hôtel', detail: 'Hébergement réservé et entièrement pris en charge' },
  { id: 'dinner', label: 'Dîner aux chandelles', detail: 'Table privée et expérience romantique' },
  { id: 'security', label: 'Sécurité', detail: 'Accompagnement et sécurité assurés par la plateforme' },
];

const PLANS = {
  free: {
    id: 'free',
    name: 'Standard',
    tagline: 'Pour commencer sereinement',
    features: [
      'Profil complet et vérifiable',
      'Découverte et filtres de base',
      '15 likes par jour',
      'Messagerie avec vos matchs',
      'Rencontres éligibles au financement Sankofa',
    ],
  },
  gold: {
    id: 'gold',
    name: 'Gold',
    tagline: 'Le plus choisi par nos membres',
    currency: 'USD',
    prices: {
      1: { total: 2, perMonth: 2 },
    },
    localPrices: MOBILE_MONEY_PRICES.gold,
    features: [
      'Messagerie avec tous les profils',
      'Échange de numéros et contacts avec les membres Gold',
      'Voir qui vous a liké',
      'Likes illimités et coups de cœur',
      'Filtres avancés',
      'Accusés de lecture',
      'Badge Gold sur votre profil',
    ],
  },
  platinum: {
    id: 'platinum',
    name: 'Platinum',
    tagline: 'Pour vivre l’expérience complète',
    currency: 'USD',
    prices: {
      1: { total: 3, perMonth: 3 },
    },
    localPrices: MOBILE_MONEY_PRICES.platinum,
    features: [
      'Tout ce que Gold inclut',
      'Mode incognito',
      'Priorité dans les suggestions',
      'Soutien prioritaire',
      'Badge Platinum sur votre profil',
    ],
  },
};

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(securityHeaders);
app.use('/api', cors(corsOptions()));

// Taille de corps adaptée à chaque route : les pièces d'identité (3 images) et
// les photos sont volumineuses, tout le reste tient largement dans 100 Ko.
const jsonParser = (limit) =>
  express.json({
    limit,
    verify: (req, res, buf) => {
      // Conserver le corps brut : la signature SebPay porte sur les octets reçus.
      if (req.originalUrl.startsWith('/api/payments/')) req.rawBody = Buffer.from(buf);
    },
  });
const parseKyc = jsonParser('34mb');
const parsePhoto = jsonParser('9mb');
const parseDefault = jsonParser('100kb');
app.use((req, res, next) => {
  if (req.path === '/api/me/kyc') return parseKyc(req, res, next);
  if (req.path === '/api/me/photos') return parsePhoto(req, res, next);
  return parseDefault(req, res, next);
});
app.use('/uploads', express.static(UPLOAD_DIR, { fallthrough: true, maxAge: '7d' }));
// Les avatars générés au seed sont écrits dans public/avatars à l'exécution ;
// on les sert aussi hors du build Vite pour qu'ils restent disponibles en production.
app.use('/avatars', express.static(path.resolve(__dirname, '../public/avatars'), { fallthrough: true, maxAge: '7d' }));

const h = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch((err) => {
    console.error('[api]', err);
    if (!res.headersSent) res.status(500).json({ error: 'Une erreur interne est survenue.' });
    else next(err);
  });
};

const isoNow = () => new Date().toISOString();
const clean = (value, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || ''));
const asBool = (value) => value === true || value === 1 || value === '1';

const MAX_PROFILE_PHOTOS = 3;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

const limitRegister = rateLimit({ scope: 'register', max: 6, windowMs: 60 * 60 * 1000, message: 'Trop d’inscriptions depuis cette connexion. Réessayez plus tard.' });
const limitMessages = rateLimit({ scope: 'messages', max: 40, windowMs: 60 * 1000, by: 'user', message: 'Vous envoyez des messages trop rapidement. Patientez quelques secondes.' });
const limitLikes = rateLimit({ scope: 'likes', max: 120, windowMs: 60 * 1000, by: 'user' });
const limitReports = rateLimit({ scope: 'reports', max: 10, windowMs: 60 * 60 * 1000, by: 'user', message: 'Vous avez envoyé beaucoup de signalements. Notre équipe les examine.' });
const limitUploads = rateLimit({ scope: 'uploads', max: 30, windowMs: 60 * 60 * 1000, by: 'user', message: 'Trop d’envois d’images. Réessayez dans un moment.' });
const limitKyc = rateLimit({ scope: 'kyc', max: 6, windowMs: 60 * 60 * 1000, by: 'user', message: 'Trop de tentatives de vérification. Réessayez dans une heure.' });
const limitCheckout = rateLimit({ scope: 'checkout', max: 12, windowMs: 10 * 60 * 1000, by: 'user' });
const limitSensitive = rateLimit({ scope: 'sensitive', max: 10, windowMs: 15 * 60 * 1000, by: 'user', message: 'Trop de tentatives. Réessayez dans quelques minutes.' });
const limitMeets = rateLimit({ scope: 'meets', max: 20, windowMs: 60 * 60 * 1000, by: 'user' });
const STORED_PHOTO_PATH = /^\/api\/photos\/([0-9a-f-]{36})$/;

function allowedAvatar(value, gender) {
  if (
    typeof value === 'string'
    && (/^\/avatars\/[a-zA-Z0-9._-]+\.svg$/.test(value)
      || /^\/uploads\/[a-zA-Z0-9._-]+\.(png|jpe?g|webp)$/.test(value)
      || /^\/photos\/(people|stories)\/[a-zA-Z0-9._-]+\.jpg$/.test(value)
      || STORED_PHOTO_PATH.test(value))
  ) {
    return value;
  }
  const letter = gender === 'Homme' ? 'h' : gender === 'Non-binaire' ? 'n' : 'f';
  return `/avatars/default-${letter}-1.svg`;
}

async function normalizePlan(user) {
  if (!user) return user;
  if (user.plan === 'free' || !user.plan_expires) return user;
  if (new Date(user.plan_expires).getTime() >= Date.now()) return user;

  // Sans renouvellement récurrent, la formule expire simplement à sa date.
  await db
    .prepare("UPDATE users SET plan = 'free', plan_months = NULL, plan_expires = NULL, auto_renew = 0, incognito = 0 WHERE id = ?")
    .run(user.id);
  return getUserById(user.id);
}

function planInfo(user) {
  return {
    plan: user.plan,
    planExpires: user.plan_expires,
    // Le paiement Mobile Money est un achat ponctuel : aucun débit automatique.
    autoRenew: false,
  };
}

async function mePayload(userId) {
  const user = await normalizePlan(await getUserById(userId));
  if (!user) return null;
  const profile = mapProfile(await getProfileRow(userId));
  const unread = await unreadCounts(userId);
  const matchesRows = await dbMatches(userId);
  const matches = matchesRows.length;
  const hasMatchIds = new Set(matchesRows.map((m) => m.otherId));
  const likes = (await likesYouRows(userId)).filter((l) => !hasMatchIds.has(l.from_user));
  return {
    user: { ...publicUser(user), ...planInfo(user) },
    profile,
    kyc: kycSummary(await getKycRow(userId)),
    stats: {
      unreadNotifications: unread.notifications,
      unreadMessages: unread.messages,
      likesYou: likes.length,
      matches,
    },
  };
}

async function dbMatches(userId) {
  const rows = await db.prepare('SELECT * FROM matches WHERE user_a = ? OR user_b = ?').all(userId, userId);
  const items = [];
  for (const m of rows) {
    const otherId = m.user_a === userId ? m.user_b : m.user_a;
    if (!(await areBlocked(userId, otherId))) items.push({ match: m, otherId });
  }
  return items;
}

async function profileWithMeta(row, viewerId) {
  const viewer = mapProfile(await getProfileRow(viewerId));
  const profile = viewerId === row?.user_id ? mapProfile(row) : mapPublicProfile(row);
  if (!profile) return null;
  const liked = await db.prepare('SELECT kind FROM likes WHERE from_user = ? AND to_user = ?').get(viewerId, profile.id);
  const passed = await db.prepare('SELECT 1 AS x FROM passes WHERE from_user = ? AND to_user = ?').get(viewerId, profile.id);
  const match = await findMatch(viewerId, profile.id);
  const conv = await findConversation(viewerId, profile.id);
  const user = await getUserById(viewerId);
  const sharedInterests = viewer ? viewer.interests.filter((i) => profile.interests.includes(i)) : [];
  const sharedLanguages = viewer ? viewer.languages.filter((l) => profile.languages.includes(l)) : [];
  return {
    ...profile,
    compatibility: compatibility(viewer, profile),
    sharedInterests,
    sharedLanguages,
    likedByMe: liked?.kind || null,
    passedByMe: !!passed,
    matched: !!match,
    matchedAt: match?.created_at || null,
    conversationId: conv?.id || null,
    canMessage: !!match || user.plan !== 'free',
    locked: false,
  };
}

function notify(userId, type, title, body, link = '/') {
  return db.prepare(
    'INSERT INTO notifications (user_id, type, title, body, link, read_at, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)',
  ).run(userId, type, title, body, safeInternalLink(link), isoNow());
}

async function wantsNotifications(userId, key) {
  const user = await getUserById(userId);
  const prefs = parseJSON(user?.notif_prefs || '{}', {});
  return prefs[key] !== false;
}

async function meetView(row, userId) {
  if (!row) return null;
  const otherId = row.user_a === userId ? row.user_b : row.user_a;
  const otherRow = await getProfileRow(otherId);
  return {
    id: row.id,
    conversationId: row.conversation_id,
    status: row.status,
    proposedBy: row.proposed_by,
    mine: row.proposed_by === userId,
    package: MEET_PACKAGE,
    createdAt: row.created_at,
    decidedAt: row.decided_at,
    fundedAt: row.funded_at || null,
    other: otherRow
      ? { id: otherRow.user_id, firstName: otherRow.first_name, avatar: otherRow.avatar }
      : null,
  };
}

function meetForConversation(convId) {
  return db.prepare('SELECT * FROM meets WHERE conversation_id = ?').get(convId);
}

async function getConversationPayload(convId, userId) {
  const conv = await conversationForUser(convId, userId);
  if (!conv) return null;
  const otherId = otherParticipant(conv, userId);
  if (await areBlocked(userId, otherId)) return null;
  const otherRow = await getProfileRow(otherId);
  if (!otherRow) return null;
  const user = await getUserById(userId);
  const otherUser = await getUserById(otherId);
  const allowContacts = contactsAllowed(user, otherUser);
  const match = await findMatch(userId, otherId);
  const last = await db
    .prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(convId);
  const unread = (await db
    .prepare('SELECT COUNT(*) AS n FROM messages WHERE conversation_id = ? AND sender_id != ? AND read_at IS NULL')
    .get(convId, userId)).n;
  return {
    id: conv.id,
    createdAt: conv.created_at,
    lastMessageAt: conv.last_message_at,
    other: await profileWithMeta(otherRow, userId),
    lastMessage: last
      ? {
        id: last.id,
        senderId: last.sender_id,
        body: allowContacts ? last.body : maskContacts(last.body).text,
        createdAt: last.created_at,
        readAt: last.read_at,
      }
      : null,
    unreadCount: unread,
    matched: !!match,
    canMessage: !!match || user.plan !== 'free',
  };
}

// Les coordonnées (téléphone, e-mail, liens WhatsApp/Telegram…) ne sont
// visibles que si les deux membres ont une formule Gold ou Platinum active.
function serializeMessage(row, userId, allowContacts = false) {
  const { text, masked } = allowContacts ? { text: row.body, masked: false } : maskContacts(row.body);
  return {
    id: row.id,
    senderId: row.sender_id,
    body: text,
    contactMasked: masked,
    createdAt: row.created_at,
    readAt: row.read_at,
    mine: row.sender_id === userId,
  };
}

function autoReplyPool(city, firstName) {
  return [
    `Merci ${firstName}, ça me fait plaisir de te lire.`,
    "J'aime bien ta façon de voir les choses. Raconte-moi un peu plus.",
    'Ta journée se passe bien ? Ici, je profite d’un moment calme.',
    'Je me disais justement que j’aimerais mieux te connaître. Tu es plutôt matin ou soir ?',
    `Ici à ${city}, la soirée commence à peine. Et chez toi ?`,
    'Tu écris vite, j’aime bien. Qu’est-ce qui te fait sourire en ce moment ?',
    'On dirait que tu aimes les belles histoires. Moi aussi.',
  ];
}

app.get('/api/health', (req, res) => res.json({ ok: true, name: 'Sankofa API' }));

app.use('/api/admin', adminRouter);

app.get('/api/config', (req, res) => {
  res.json({
    interests: INTERESTS,
    languages: LANGUAGES,
    countries: COUNTRIES,
    genders: GENDERS,
    seeking: SEEKING,
    goals: RELATIONSHIP_GOALS,
    plans: PLANS,
    payment: mobileMoneyOptions(),
    dailyLikeLimit: DAILY_LIKE_LIMIT,
  });
});

app.post('/api/auth/register', limitRegister, h(async (req, res) => {
  const b = req.body || {};
  const firstName = clean(b.firstName, 40);
  const email = clean(b.email, 160).toLowerCase();
  const password = typeof b.password === 'string' ? b.password : '';
  const gender = GENDERS.includes(b.gender) ? b.gender : null;
  const seeking = SEEKING.includes(b.seeking) ? b.seeking : null;
  const country = COUNTRIES.includes(b.country) ? b.country : null;
  const city = clean(b.city, 60);
  const birthdate = typeof b.birthdate === 'string' ? b.birthdate : '';
  const birth = new Date(birthdate);

  if (firstName.length < 2) return res.status(400).json({ error: 'Indiquez un prénom d’au moins 2 caractères.', field: 'firstName' });
  if (!isEmail(email)) return res.status(400).json({ error: 'Adresse e-mail invalide.', field: 'email' });
  const weak = passwordProblem(password, { email });
  if (weak) return res.status(400).json({ error: weak, field: 'password' });
  if (!gender) return res.status(400).json({ error: 'Sélectionnez votre genre.', field: 'gender' });
  if (!seeking) return res.status(400).json({ error: 'Indiquez qui vous recherchez.', field: 'seeking' });
  if (!country) return res.status(400).json({ error: 'Sélectionnez un pays.', field: 'country' });
  if (city.length < 2) return res.status(400).json({ error: 'Indiquez votre ville.', field: 'city' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthdate) || Number.isNaN(birth.getTime())) {
    return res.status(400).json({ error: 'Date de naissance invalide.', field: 'birthdate' });
  }
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const md = now.getMonth() - birth.getMonth();
  if (md < 0 || (md === 0 && now.getDate() < birth.getDate())) age -= 1;
  if (age < 18) return res.status(400).json({ error: 'Vous devez avoir au moins 18 ans.', field: 'birthdate' });
  if (age > 95) return res.status(400).json({ error: 'Date de naissance invalide.', field: 'birthdate' });
  if (await getUserByEmail(email)) {
    return res.status(409).json({ error: 'Un compte existe déjà avec cette adresse. Connectez-vous plutôt.', field: 'email', code: 'EMAIL_TAKEN' });
  }

  const interests = Array.isArray(b.interests) ? b.interests.filter((i) => INTERESTS.includes(i)).slice(0, 10) : [];
  const languages = Array.isArray(b.languages) ? b.languages.filter((l) => LANGUAGES.includes(l)).slice(0, 6) : ['Français'];
  const goal = RELATIONSHIP_GOALS.includes(b.relationshipGoal) ? b.relationshipGoal : 'Relation sérieuse';
  const avatar = allowedAvatar(b.avatar, gender);
  const originCountry = COUNTRIES.includes(b.originCountry) ? b.originCountry : country;
  const prefAgeMin = Math.min(80, Math.max(18, Number(b.prefAgeMin) || 22));
  const prefAgeMax = Math.min(99, Math.max(prefAgeMin + 1, Number(b.prefAgeMax) || 45));
  const prefCountries = Array.isArray(b.prefCountries) ? b.prefCountries.filter((c) => COUNTRIES.includes(c)).slice(0, 10) : [];
  const createdAt = isoNow();
  const passwordHash = hashPassword(password);

  let userId;
  try {
    userId = await transaction(async (tx) => {
      const inserted = await tx.run(
        `INSERT INTO users (email, password_hash, plan, auto_renew, notif_prefs, created_at, last_seen)
         VALUES (?, ?, 'free', 0, ?, ?, ?) RETURNING id`,
        email,
        passwordHash,
        JSON.stringify({ matches: true, messages: true, likes: true, newsletter: false }),
        createdAt,
        createdAt,
      );
      const id = inserted.lastInsertRowid;
      await tx.run(
        `INSERT INTO profiles (
          user_id, first_name, gender, seeking, birthdate, country, city, origin_country,
          headline, bio, profession, education, height_cm, languages, interests, religion,
          children, smoking, drinking, relationship_goal, avatar, photos, verified, online,
          last_active, pref_age_min, pref_age_max, pref_countries, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?, ?, ?, ?, ?)`,
        id,
        firstName,
        gender,
        seeking,
        birthdate,
        country,
        city,
        originCountry,
        clean(b.headline, 120),
        clean(b.bio, 1500),
        clean(b.profession, 80),
        clean(b.education, 80),
        Math.min(220, Math.max(130, Number(b.heightCm) || 170)),
        JSON.stringify(languages),
        JSON.stringify(interests),
        clean(b.religion, 60),
        clean(b.children, 60),
        clean(b.smoking, 60),
        clean(b.drinking, 60),
        goal,
        avatar,
        JSON.stringify([avatar]),
        createdAt,
        prefAgeMin,
        prefAgeMax,
        JSON.stringify(prefCountries),
        createdAt,
        createdAt,
      );
      return id;
    });
  } catch (err) {
    if (err.code === '23505' || String(err.message).includes('duplicate key')) {
      return res.status(409).json({ error: 'Un compte existe déjà avec cette adresse. Connectez-vous plutôt.', field: 'email', code: 'EMAIL_TAKEN' });
    }
    throw err;
  }

  await notify(userId, 'system', 'Bienvenue sur Sankofa', 'Votre profil est prêt. Complétez-le et commencez à découvrir des profils qui vous ressemblent.', '/decouvrir');
  const token = createToken(userId, 0);
  return res.status(201).json({ token, ...(await mePayload(userId)) });
}));

const LOGIN_WINDOW = 15 * 60 * 1000;
app.post('/api/auth/login', h(async (req, res) => {
  const email = clean(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!isEmail(email) || !password) return res.status(400).json({ error: 'E-mail ou mot de passe manquant.' });

  // Deux compteurs : par compte visé (bourrage ciblé) et par IP (pulvérisation).
  const accountKey = `login:acct:${email}`;
  const ipKey = `login:ip:${req.ip || 'unknown'}`;
  if (isLimited(accountKey, 8) || isLimited(ipKey, 40)) {
    res.setHeader('Retry-After', '900');
    return res.status(429).json({
      error: 'Trop de tentatives de connexion. Pour votre sécurité, réessayez dans 15 minutes.',
      code: 'RATE_LIMITED',
    });
  }

  const user = await getUserByEmail(email);
  if (!verifyPassword(password, user?.password_hash) || !user) {
    hit(accountKey, 8, LOGIN_WINDOW);
    hit(ipKey, 40, LOGIN_WINDOW);
    return res.status(401).json({ error: 'E-mail ou mot de passe incorrect.' });
  }
  if (user.suspended_at) {
    return res.status(403).json({ error: 'Votre compte est suspendu. Contactez le support Sankofa.', code: 'SUSPENDED' });
  }
  resetLimit(accountKey);
  const now = isoNow();
  await db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(now, user.id);
  await db.prepare('UPDATE profiles SET online = 1, last_active = ? WHERE user_id = ?').run(now, user.id);
  const token = createToken(user.id, user.session_version);
  res.json({ token, ...(await mePayload(user.id)) });
}));

// Déconnexion : marque le membre hors ligne. Avec `everywhere`, toutes les
// sessions ouvertes (autres appareils compris) sont révoquées.
app.post('/api/auth/logout', authRequired, h(async (req, res) => {
  if (req.body?.everywhere === true) {
    await db.prepare('UPDATE users SET session_version = session_version + 1 WHERE id = ?').run(req.userId);
  }
  await db.prepare('UPDATE profiles SET online = 0 WHERE user_id = ?').run(req.userId);
  res.json({ ok: true });
}));

app.get('/api/auth/me', authRequired, h(async (req, res) => {
  const payload = await mePayload(req.userId);
  if (!payload) return res.status(401).json({ error: 'Session invalide.' });
  res.json(payload);
}));

app.get('/api/profiles', authRequired, h(async (req, res) => {
  const viewerId = req.userId;
  const viewerRow = await getProfileRow(viewerId);
  const viewer = mapProfile(viewerRow);
  const viewerUser = await normalizePlan(await getUserById(viewerId));
  const {
    q = '',
    gender = '',
    ageMin,
    ageMax,
    country = '',
    online,
    verified,
    interests = '',
    goal = '',
    sort = 'compat',
    page = '1',
    limit = '12',
    hideLiked = '0',
  } = req.query;

  const blocked = new Set(
    (await db.prepare(
      `SELECT blocked_id AS id FROM blocks WHERE blocker_id = ?
       UNION SELECT blocker_id AS id FROM blocks WHERE blocked_id = ?`,
    ).all(viewerId, viewerId)).map((r) => r.id),
  );
  const passed = new Set((await db.prepare('SELECT to_user FROM passes WHERE from_user = ?').all(viewerId)).map((r) => r.to_user));
  const liked = new Map(
    (await db.prepare('SELECT to_user, kind FROM likes WHERE from_user = ?').all(viewerId)).map((r) => [r.to_user, r.kind]),
  );
  const matched = new Set((await dbMatches(viewerId)).map((m) => m.otherId));
  const rows = await db
    .prepare(
      `SELECT p.*, u.plan, u.plan_expires, u.auto_renew, u.incognito, u.notif_prefs, u.email, u.created_at AS user_created_at
       FROM profiles p JOIN users u ON u.id = p.user_id
       WHERE p.user_id != ? AND u.suspended_at IS NULL`,
    )
    .all(viewerId);

  const search = String(q).trim().toLowerCase().slice(0, 80);
  const searchNorm = search.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const wantGender =
    gender === 'Tout le monde' || gender === 'toutes' || gender === ''
      ? viewer.seeking === 'Femmes'
        ? 'Femme'
        : viewer.seeking === 'Hommes'
          ? 'Homme'
          : null
      : gender;
  const minAge = Number(ageMin) || viewer.prefAgeMin || 18;
  const maxAge = Number(ageMax) || viewer.prefAgeMax || 99;
  const countryList = String(country).split(',').map((s) => s.trim()).filter(Boolean);
  const interestList = String(interests).split(',').map((s) => s.trim()).filter(Boolean);
  const interestValidated = interestList.filter((i) => INTERESTS.includes(i));
  const hideAlready = asBool(hideLiked);
  const perPage = Math.min(48, Math.max(1, Number(limit) || 12));
  const currentPage = Math.max(1, Number(page) || 1);

  let results = rows
    .filter((row) => {
      const profile = mapProfile(row);
      if (!profile) return false;
      if (blocked.has(profile.id) || passed.has(profile.id)) return false;
      if (row.incognito && profile.id !== viewerId) return false;
      if (wantGender && profile.gender !== wantGender) return false;
      if (profile.age < minAge || profile.age > maxAge) return false;
      if (countryList.length && !countryList.includes(profile.country)) return false;
      if (asBool(online) && !profile.online) return false;
      if (asBool(verified) && !profile.verified) return false;
      if (goal && profile.relationshipGoal !== goal) return false;
      if (interestValidated.length && !interestValidated.every((i) => profile.interests.includes(i))) return false;
      if (hideAlready && (liked.has(profile.id) || matched.has(profile.id))) return false;
      if (search) {
        const haystack = `${profile.firstName} ${profile.city} ${profile.country} ${profile.profession} ${profile.headline}`
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        if (!haystack.includes(searchNorm)) return false;
      }
      return true;
    })
    .map((row) => {
      const profile = mapPublicProfile(row);
      const score = compatibility(viewer, profile);
      return {
        ...profile,
        compatibility: score,
        sharedInterests: viewer.interests.filter((i) => profile.interests.includes(i)),
        likedByMe: liked.get(profile.id) || null,
        matched: matched.has(profile.id),
      };
    });

  if (sort === 'recent') {
    results.sort((a, b) => (b.id > a.id ? 1 : -1));
  } else if (sort === 'active') {
    results.sort((a, b) => Number(b.online) - Number(a.online) || b.compatibility - a.compatibility);
  } else if (sort === 'age') {
    results.sort((a, b) => a.age - b.age);
  } else {
    results.sort((a, b) => b.compatibility - a.compatibility);
  }

  const total = results.length;
  const start = (currentPage - 1) * perPage;
  res.json({
    profiles: results.slice(start, start + perPage),
    total,
    page: currentPage,
    pages: Math.ceil(total / perPage),
    likesRemaining: await likesRemaining(viewerUser, DAILY_LIKE_LIMIT),
    dailyLikeLimit: DAILY_LIKE_LIMIT,
  });
}));

app.get('/api/profiles/:id', authRequired, h(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(404).json({ error: 'Profil introuvable.' });
  const row = await getProfileRow(id);
  if (!row || (row.suspended_at && id !== req.userId)) return res.status(404).json({ error: 'Profil introuvable.' });
  if (await areBlocked(req.userId, id)) return res.status(404).json({ error: 'Profil introuvable.' });
  res.json({ profile: await profileWithMeta(row, req.userId) });
}));

app.post('/api/profiles/:id/like', authRequired, limitLikes, h(async (req, res) => {
  const targetId = Number(req.params.id);
  const kind = req.body?.kind === 'super' ? 'super' : 'like';
  const me = await normalizePlan(await getUserById(req.userId));
  const target = Number.isInteger(targetId) ? await getUserById(targetId) : null;
  if (!target || target.suspended_at || targetId === req.userId) return res.status(404).json({ error: 'Profil introuvable.' });
  if (await areBlocked(req.userId, targetId)) return res.status(404).json({ error: 'Profil introuvable.' });
  if (kind === 'super' && me.plan === 'free') {
    return res.status(403).json({ error: 'Les coups de cœur sont réservés aux membres Gold et Platinum.', code: 'PREMIUM_REQUIRED' });
  }
  const existing = await db.prepare('SELECT * FROM likes WHERE from_user = ? AND to_user = ?').get(req.userId, targetId);
  if (!existing && me.plan === 'free') {
    const remaining = await likesRemaining(me, DAILY_LIKE_LIMIT);
    if (remaining <= 0) {
      return res.status(429).json({
        error: 'Vous avez utilisé tous vos likes gratuits pour aujourd’hui.',
        code: 'LIKE_LIMIT',
      });
    }
  }
  await db.prepare('DELETE FROM passes WHERE from_user = ? AND to_user = ?').run(req.userId, targetId);
  if (existing) {
    await db.prepare('UPDATE likes SET kind = ? WHERE from_user = ? AND to_user = ?').run(kind, req.userId, targetId);
  } else {
    await db.prepare('INSERT INTO likes (from_user, to_user, kind, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (from_user, to_user) DO NOTHING').run(
      req.userId,
      targetId,
      kind,
      isoNow(),
    );
  }

  const reciprocal = await db
    .prepare('SELECT * FROM likes WHERE from_user = ? AND to_user = ?')
    .get(targetId, req.userId);
  let matchedNow = false;
  let conversationId = null;

  if (reciprocal) {
    const [a, b] = req.userId < targetId ? [req.userId, targetId] : [targetId, req.userId];
    const match = await db.prepare('SELECT * FROM matches WHERE user_a = ? AND user_b = ?').get(a, b);
    if (!match) {
      // ON CONFLICT : deux likes simultanés ne créent qu'un seul match.
      const created = await db
        .prepare('INSERT INTO matches (user_a, user_b, created_at) VALUES (?, ?, ?) ON CONFLICT (user_a, user_b) DO NOTHING')
        .run(a, b, isoNow());
      matchedNow = created.changes > 0;
    }
    if (matchedNow) {
      const meProfile = await getProfileRow(req.userId);
      const targetProfile = await getProfileRow(targetId);
      await notify(req.userId, 'match', `Nouveau match avec ${targetProfile.first_name}`, 'Vous vous êtes plu mutuellement. Lancez la conversation.', '/matchs');
      await notify(targetId, 'match', `Nouveau match avec ${meProfile.first_name}`, 'Vous vous êtes plu mutuellement. Lancez la conversation.', '/matchs');
    }
    const conv = await findConversation(req.userId, targetId);
    if (!conv) {
      const result = await db
        .prepare(
          `INSERT INTO conversations (user_a, user_b, created_at, last_message_at) VALUES (?, ?, ?, NULL)
           ON CONFLICT (user_a, user_b) DO UPDATE SET user_a = EXCLUDED.user_a RETURNING id`,
        )
        .run(a, b, isoNow());
      conversationId = result.lastInsertRowid;
    } else {
      conversationId = conv.id;
    }
  } else if ((!existing || existing.kind !== kind) && (await wantsNotifications(targetId, 'likes'))) {
    const meProfile = await getProfileRow(req.userId);
    await notify(
      targetId,
      kind === 'super' ? 'superlike' : 'like',
      kind === 'super' ? `${meProfile.first_name} vous a envoyé un coup de cœur` : `${meProfile.first_name} s'intéresse à votre profil`,
      'Découvrez qui pourrait vous plaire.',
      '/matchs?tab=recus',
    );
  }

  res.json({
    ok: true,
    matched: !!(await findMatch(req.userId, targetId)),
    matchedNow,
    conversationId,
    likesRemaining: await likesRemaining(me, DAILY_LIKE_LIMIT),
  });
}));

app.post('/api/profiles/:id/pass', authRequired, h(async (req, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || !(await getUserById(targetId)) || targetId === req.userId) {
    return res.status(404).json({ error: 'Profil introuvable.' });
  }
  await db.prepare(
    'INSERT INTO passes (from_user, to_user, created_at) VALUES (?, ?, ?) ON CONFLICT (from_user, to_user) DO UPDATE SET created_at = EXCLUDED.created_at',
  ).run(req.userId, targetId, isoNow());
  await db.prepare('DELETE FROM likes WHERE from_user = ? AND to_user = ?').run(req.userId, targetId);
  res.json({ ok: true });
}));

app.get('/api/likes/received', authRequired, h(async (req, res) => {
  const me = await normalizePlan(await getUserById(req.userId));
  const viewerProfile = mapProfile(await getProfileRow(req.userId));
  const rows = await likesYouRows(req.userId);
  const items = [];
  for (const like of rows) {
    const row = await getProfileRow(like.from_user);
    if (!row || row.suspended_at) continue;
    const profile = mapPublicProfile(row);
    if (me.plan === 'free') {
      items.push({
        id: profile.id,
        firstName: profile.firstName,
        age: profile.age,
        city: profile.city,
        country: profile.country,
        avatar: profile.avatar,
        verified: profile.verified,
        kycVerified: profile.kycVerified,
        online: profile.online,
        kind: like.kind,
        likedAt: like.created_at,
        locked: true,
      });
    } else {
      items.push({
        ...profile,
        likedAt: like.created_at,
        kind: like.kind,
        compatibility: compatibility(viewerProfile, profile),
        locked: false,
      });
    }
  }
  res.json({ items, count: items.length, locked: me.plan === 'free' });
}));

app.get('/api/likes/sent', authRequired, h(async (req, res) => {
  const rows = await db
    .prepare('SELECT * FROM likes WHERE from_user = ? ORDER BY created_at DESC')
    .all(req.userId);
  const viewerProfile = mapProfile(await getProfileRow(req.userId));
  const items = [];
  for (const like of rows) {
    const row = await getProfileRow(like.to_user);
    if (!row || row.suspended_at || (await areBlocked(req.userId, like.to_user))) continue;
    const profile = mapPublicProfile(row);
    const match = await findMatch(req.userId, like.to_user);
    items.push({
      ...profile,
      likedAt: like.created_at,
      kind: like.kind,
      matched: !!match,
      compatibility: compatibility(viewerProfile, profile),
    });
  }
  res.json({ items, count: items.length });
}));

app.get('/api/matches', authRequired, h(async (req, res) => {
  const rows = await dbMatches(req.userId);
  const matches = [];
  for (const { match, otherId } of rows) {
    const row = await getProfileRow(otherId);
    if (!row) continue;
    const conv = await findConversation(req.userId, otherId);
    const convPayload = conv ? await getConversationPayload(conv.id, req.userId) : null;
    matches.push({
      matchId: match.id,
      matchedAt: match.created_at,
      profile: await profileWithMeta(row, req.userId),
      conversationId: conv?.id || null,
      lastMessage: convPayload?.lastMessage || null,
      unreadCount: convPayload?.unreadCount || 0,
      lastActivity: convPayload?.lastMessage?.createdAt || match.created_at,
    });
  }
  matches.sort((a, b) => new Date(b.lastActivity) - new Date(a.lastActivity));
  res.json({ items: matches, count: matches.length });
}));

app.get('/api/conversations', authRequired, h(async (req, res) => {
  const rows = await db
    .prepare('SELECT * FROM conversations WHERE user_a = ? OR user_b = ? ORDER BY COALESCE(last_message_at, created_at) DESC')
    .all(req.userId, req.userId);
  const items = [];
  for (const c of rows) {
    const payload = await getConversationPayload(c.id, req.userId);
    if (payload) items.push(payload);
  }
  res.json({ items });
}));

app.get('/api/conversations/:id', authRequired, h(async (req, res) => {
  const payload = await getConversationPayload(Number(req.params.id), req.userId);
  if (!payload) return res.status(404).json({ error: 'Conversation introuvable.' });
  res.json(payload);
}));

app.post('/api/conversations', authRequired, h(async (req, res) => {
  const targetId = Number(req.body?.userId);
  const me = await normalizePlan(await getUserById(req.userId));
  const targetUser = Number.isInteger(targetId) ? await getUserById(targetId) : null;
  if (!targetUser || targetUser.suspended_at || targetId === req.userId || (await areBlocked(req.userId, targetId))) {
    return res.status(404).json({ error: 'Profil introuvable.' });
  }
  const match = await findMatch(req.userId, targetId);
  if (!match && me.plan === 'free') {
    return res.status(403).json({
      error: 'La messagerie est réservée à vos matchs. Passez Gold pour écrire à tous les profils.',
      code: 'PREMIUM_REQUIRED',
    });
  }
  let conv = await findConversation(req.userId, targetId);
  if (!conv) {
    const [a, b] = req.userId < targetId ? [req.userId, targetId] : [targetId, req.userId];
    conv = await db
      .prepare(
        `INSERT INTO conversations (user_a, user_b, created_at, last_message_at) VALUES (?, ?, ?, NULL)
         ON CONFLICT (user_a, user_b) DO UPDATE SET user_a = EXCLUDED.user_a RETURNING *`,
      )
      .get(a, b, isoNow());
  }
  res.json({ conversationId: conv.id });
}));

app.get('/api/conversations/:id/messages', authRequired, h(async (req, res) => {
  const convId = Number(req.params.id);
  const conv = await conversationForUser(convId, req.userId);
  if (!conv) return res.status(404).json({ error: 'Conversation introuvable.' });
  const otherId = otherParticipant(conv, req.userId);
  if (await areBlocked(req.userId, otherId)) return res.status(404).json({ error: 'Conversation introuvable.' });
  const after = typeof req.query.after === 'string' && ISO_DATE.test(req.query.after) ? req.query.after : null;
  let rows;
  if (after) {
    rows = await db
      .prepare('SELECT * FROM messages WHERE conversation_id = ? AND created_at > ? ORDER BY created_at ASC LIMIT 200')
      .all(convId, after);
  } else {
    rows = (await db
      .prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC LIMIT 500')
      .all(convId))
      .slice(-200);
  }
  const other = await getProfileRow(otherId);
  const match = await findMatch(req.userId, otherId);
  const me = await normalizePlan(await getUserById(req.userId));
  const allowContacts = contactsAllowed(me, await getUserById(otherId));
  // Accusés de lecture (Gold/Platinum) : date du dernier de mes messages lu par l'autre membre.
  const readRow = me.plan !== 'free'
    ? await db
      .prepare('SELECT MAX(created_at) AS at FROM messages WHERE conversation_id = ? AND sender_id = ? AND read_at IS NOT NULL')
      .get(convId, req.userId)
    : null;
  res.json({
    messages: rows.map((m) => serializeMessage(m, req.userId, allowContacts)),
    contactsAllowed: allowContacts,
    readUpTo: readRow?.at || null,
    other: other ? await profileWithMeta(other, req.userId) : null,
    matched: !!match,
    canMessage: !!match || me.plan !== 'free',
    meet: await meetView(await meetForConversation(convId), req.userId),
  });
}));

app.post('/api/conversations/:id/messages', authRequired, limitMessages, h(async (req, res) => {
  const convId = Number(req.params.id);
  const conv = await conversationForUser(convId, req.userId);
  if (!conv) return res.status(404).json({ error: 'Conversation introuvable.' });
  const otherId = otherParticipant(conv, req.userId);
  if (await areBlocked(req.userId, otherId)) return res.status(403).json({ error: 'Cette conversation n’est plus disponible.' });
  const me = await normalizePlan(await getUserById(req.userId));
  const match = await findMatch(req.userId, otherId);
  if (!match && me.plan === 'free') {
    return res.status(403).json({
      error: 'Écrivez librement avec Gold ou Platinum.',
      code: 'PREMIUM_REQUIRED',
    });
  }
  const otherAccount = await getUserById(otherId);
  if (!otherAccount || otherAccount.suspended_at) {
    return res.status(403).json({ error: 'Ce membre n’est plus disponible.' });
  }
  const body = clean(req.body?.body, 2000).replace(/\u0000/g, '');
  if (!body) return res.status(400).json({ error: 'Votre message est vide.' });
  // Anti-spam : un même texte ne peut pas être envoyé en rafale.
  const dupKey = `dupmsg:${req.userId}:${crypto.createHash('sha1').update(body.toLowerCase()).digest('hex')}`;
  if (body.length > 12 && hit(dupKey, 4, 10 * 60 * 1000)) {
    return res.status(429).json({ error: 'Vous avez déjà envoyé ce message plusieurs fois. Personnalisez-le un peu.', code: 'RATE_LIMITED' });
  }
  const createdAt = isoNow();
  const messageRow = await db
    .prepare('INSERT INTO messages (conversation_id, sender_id, body, created_at, read_at) VALUES (?, ?, ?, ?, NULL) RETURNING *')
    .get(convId, req.userId, body, createdAt);
  await db.prepare('UPDATE conversations SET last_message_at = ? WHERE id = ?').run(createdAt, convId);

  if (await wantsNotifications(otherId, 'messages')) {
    const sender = await getProfileRow(req.userId);
    const preview = contactsAllowed(me, otherAccount) ? body : maskContacts(body).text;
    await notify(otherId, 'message', `Nouveau message de ${sender.first_name}`, `« ${preview.slice(0, 90)}${preview.length > 90 ? '…' : ''} »`, `/messages/${convId}`);
  }

  const allowContacts = contactsAllowed(me, otherAccount);
  res.status(201).json({ message: serializeMessage(messageRow, req.userId, allowContacts), contactsAllowed: allowContacts });

  const otherUser = await getUserById(otherId);
  if (otherUser?.email?.endsWith('@sankofa.demo')) {
    const delay = 4500 + Math.floor(Math.random() * 4000);
    setTimeout(async () => {
      try {
        const still = await db.prepare('SELECT * FROM conversations WHERE id = ?').get(convId);
        if (!still) return;
        const last = await db
          .prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 1')
          .get(convId);
        if (!last || last.sender_id !== req.userId) return;
        const otherProfile = await getProfileRow(otherId);
        const senderProfile = await getProfileRow(req.userId);
        if (!otherProfile) return;
        const count = (await db.prepare('SELECT COUNT(*) AS n FROM messages WHERE conversation_id = ?').get(convId)).n;
        const replies = autoReplyPool(otherProfile.city, senderProfile.first_name);
        const reply = replies[count % replies.length];
        const repliedAt = isoNow();
        await db.prepare('UPDATE messages SET read_at = COALESCE(read_at, ?) WHERE conversation_id = ? AND sender_id = ?').run(repliedAt, convId, req.userId);
        await db.prepare('INSERT INTO messages (conversation_id, sender_id, body, created_at, read_at) VALUES (?, ?, ?, ?, NULL)').run(
          convId,
          otherId,
          reply,
          repliedAt,
        );
        await db.prepare('UPDATE conversations SET last_message_at = ? WHERE id = ?').run(repliedAt, convId);
        if (await wantsNotifications(req.userId, 'messages')) {
          await notify(req.userId, 'message', `Nouveau message de ${otherProfile.first_name}`, `« ${reply} »`, `/messages/${convId}`);
        }
      } catch (err) {
        console.error('[auto-reply]', err);
      }
    }, delay);
  }
}));

app.post('/api/conversations/:id/read', authRequired, h(async (req, res) => {
  const convId = Number(req.params.id);
  const conv = await conversationForUser(convId, req.userId);
  if (!conv) return res.status(404).json({ error: 'Conversation introuvable.' });
  if (await areBlocked(req.userId, otherParticipant(conv, req.userId))) {
    return res.status(404).json({ error: 'Conversation introuvable.' });
  }
  await db.prepare('UPDATE messages SET read_at = ? WHERE conversation_id = ? AND sender_id != ? AND read_at IS NULL').run(
    isoNow(),
    convId,
    req.userId,
  );
  res.json({ ok: true });
}));

app.get('/api/notifications', authRequired, h(async (req, res) => {
  const rows = await db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(req.userId);
  const unread = rows.filter((r) => !r.read_at).length;
  res.json({
    items: rows.map((r) => ({
      id: r.id,
      type: r.type,
      title: r.title,
      body: r.body,
      link: safeInternalLink(r.link),
      read: !!r.read_at,
      createdAt: r.created_at,
    })),
    unread,
  });
}));

app.post('/api/notifications/read', authRequired, h(async (req, res) => {
  const id = Number(req.body?.id);
  if (id) {
    await db.prepare('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?').run(isoNow(), id, req.userId);
  } else {
    await db.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL').run(isoNow(), req.userId);
  }
  res.json({ ok: true });
}));

function publicBaseUrl(req) {
  const configured = (process.env.PUBLIC_APP_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const origin = (req.get('origin') || '').trim().replace(/\/+$/, '');
  // En preview Vercel, chaque déploiement a sa propre URL : l'origine de la
  // requête est la seule adresse fiable pour le retour de paiement.
  if (origin && process.env.VERCEL_ENV === 'preview') return origin;
  if (process.env.NODE_ENV === 'production') {
    throw new SebpayError(
      'PUBLIC_APP_URL doit être configuré en production pour sécuriser le retour de paiement.',
      { status: 503, code: 'PUBLIC_APP_URL_MISSING' },
    );
  }
  return (origin || 'http://localhost:5173').replace(/\/+$/, '');
}

function sebpayCallbackUrl(baseUrl) {
  const configured = (process.env.SEBPAY_CALLBACK_URL || '').trim();
  if (configured) return configured;
  return baseUrl.startsWith('https://') ? `${baseUrl}/api/payments/sebpay/webhook` : null;
}

function sebpayCheckoutState(session) {
  if (session.transaction_status === 'approved') return 'approved';
  if (session.status === 'expired') return 'expired';
  if (session.transaction_status === 'rejected') return 'rejected';
  return 'pending';
}

async function confirmSebpayCheckout(row, session) {
  const state = sebpayCheckoutState(session);

  if (state !== 'approved') {
    if (state !== 'pending' && row.status !== 'approved') {
      await db
        .prepare("UPDATE sebpay_checkouts SET status = ?, transaction_id = ?, updated_at = ? WHERE id = ? AND status != 'approved'")
        .run(state, session.transaction_id || row.transaction_id || null, isoNow(), row.id);
    }
    return { status: state, activated: false, expires: null };
  }

  const paidAmount = Number(session.amount);
  if (!Number.isFinite(paidAmount) || Math.abs(paidAmount - Number(row.amount)) > 0.01) {
    throw new Error(`Montant SebPay inattendu pour la référence ${row.external_reference}.`);
  }
  if (String(session.currency || '').toUpperCase() !== String(row.currency).toUpperCase()) {
    throw new Error(`Devise SebPay inattendue pour la référence ${row.external_reference}.`);
  }
  if (session.external_reference && session.external_reference !== row.external_reference) {
    throw new Error(`Référence SebPay inattendue pour le paiement #${row.id}.`);
  }

  const outcome = await transaction(async (tx) => {
    const locked = await tx.get('SELECT * FROM sebpay_checkouts WHERE id = ? FOR UPDATE', row.id);
    if (!locked || locked.status === 'approved') {
      return { activated: false, expires: null };
    }
    const user = await tx.get('SELECT * FROM users WHERE id = ? FOR UPDATE', locked.user_id);
    if (!user) return { activated: false, expires: null };

    const plan = PLANS[locked.plan];
    if (!plan) throw new Error(`Offre inconnue sur le paiement #${locked.id}.`);

    const months = locked.months || 1;
    const base =
      user.plan_expires && new Date(user.plan_expires).getTime() > Date.now()
        ? new Date(user.plan_expires)
        : new Date();
    const nextExpiry = new Date(base);
    nextExpiry.setMonth(nextExpiry.getMonth() + months);
    const expires = nextExpiry.toISOString();
    const paidAt = isoNow();

    await tx.run(
      `UPDATE sebpay_checkouts
          SET status = 'approved', transaction_id = ?, paid_at = ?, updated_at = ?, metadata = ?
        WHERE id = ?`,
      session.transaction_id || locked.transaction_id || null,
      paidAt,
      paidAt,
      JSON.stringify(session.metadata || {}),
      locked.id,
    );
    await tx.run(
      'UPDATE users SET plan = ?, plan_months = ?, plan_expires = ?, auto_renew = 0 WHERE id = ?',
      locked.plan,
      months,
      expires,
      locked.user_id,
    );

    const alreadyBilled = await tx.get('SELECT id FROM billing WHERE reference = ?', locked.external_reference);
    if (!alreadyBilled) {
      const referenceTotal =
        plan.prices?.[months]?.total ?? plan.prices?.[1]?.total ?? 0;
      await tx.run(
        `INSERT INTO billing
           (user_id, plan, months, amount, currency, status, created_at, provider, reference, provider_amount, provider_currency)
         VALUES (?, ?, ?, ?, ?, 'paid', ?, 'sebpay', ?, ?, ?)`,
        locked.user_id,
        locked.plan,
        months,
        referenceTotal,
        plan.currency || 'USD',
        paidAt,
        locked.external_reference,
        locked.amount,
        locked.currency,
      );
    }

    return { activated: true, expires };
  });

  if (outcome.activated) {
    const planName = PLANS[row.plan]?.name || row.plan;
    const formatted = new Date(outcome.expires).toLocaleDateString('fr-FR');
    await notify(
      row.user_id,
      'system',
      `Abonnement ${planName} activé`,
      `Paiement Mobile Money de ${Number(row.amount).toLocaleString('fr-FR')} ${row.currency} confirmé. Votre formule ${planName} est active jusqu’au ${formatted}.`,
      '/parametres?tab=abonnement',
    );
  }

  return { status: 'approved', activated: outcome.activated, expires: outcome.expires };
}

app.get('/api/billing', authRequired, h(async (req, res) => {
  const me = await normalizePlan(await getUserById(req.userId));
  const history = (await db
    .prepare('SELECT * FROM billing WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.userId))
    .map((b) => ({
      id: b.id,
      plan: b.plan,
      months: b.months,
      amount: b.amount,
      currency: b.currency,
      status: b.status,
      provider: b.provider || '',
      reference: b.reference || '',
      providerAmount: b.provider_amount ?? null,
      providerCurrency: b.provider_currency || null,
      createdAt: b.created_at,
    }));
  res.json({
    plans: PLANS,
    payment: mobileMoneyOptions(),
    current: { ...planInfo(me), plan: me.plan },
    history,
  });
}));

app.post('/api/billing/sebpay/checkout', authRequired, limitCheckout, h(async (req, res) => {
  if (!sebpayConfigured()) {
    return res.status(503).json({
      error: 'Le paiement Mobile Money n’est pas encore configuré sur ce serveur.',
      code: 'SEBPAY_NOT_CONFIGURED',
    });
  }

  const plan = req.body?.plan;
  if (!['gold', 'platinum'].includes(plan)) {
    return res.status(400).json({ error: 'Offre invalide.' });
  }
  const country = mobileMoneyCountry(req.body?.country);
  if (!country) {
    return res.status(400).json({ error: 'Choisissez un pays Mobile Money pris en charge.' });
  }
  const amount = mobileMoneyPrice(plan, country.currency);
  if (!amount) {
    return res.status(400).json({ error: 'Cette offre n’est pas disponible dans cette devise.' });
  }

  const user = await getUserById(req.userId);
  if (!user) return res.status(404).json({ error: 'Compte introuvable.' });

  // Réutiliser une session encore ouverte évite de créer un doublon si le
  // membre clique deux fois sur « Payer ».
  const reusableSince = new Date(Date.now() - 25 * 60 * 1000).toISOString();
  const pending = await db
    .prepare(
      `SELECT * FROM sebpay_checkouts
        WHERE user_id = ? AND plan = ? AND currency = ? AND status = 'pending'
          AND checkout_url != '' AND created_at > ?
        ORDER BY id DESC LIMIT 1`,
    )
    .get(req.userId, plan, country.currency, reusableSince);
  if (pending) {
    return res.json({
      ok: true,
      checkoutUrl: pending.checkout_url,
      sessionId: pending.checkout_session_id,
      reference: pending.external_reference,
      amount: pending.amount,
      currency: pending.currency,
      country: pending.country,
    });
  }

  const baseUrl = publicBaseUrl(req);
  const callbackUrl = sebpayCallbackUrl(baseUrl);
  const reference = `SNK-${req.userId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const profile = await getProfileRow(req.userId);
  const metadata = { userId: user.id, plan, months: 1, country: country.code, reference };

  const payload = {
    amount,
    currency: country.currency,
    redirect_url: `${baseUrl}/paiement/retour`,
    cancel_url: `${baseUrl}/tarifs?paiement=annule`,
    external_reference: reference,
    description: `Sankofa ${PLANS[plan].name} — abonnement 1 mois`,
    customer_email: user.email,
    metadata,
  };
  if (profile?.first_name) payload.customer_name = profile.first_name;
  if (callbackUrl) payload.callback_url = callbackUrl;

  let session;
  try {
    session = await createCheckoutSession(payload);
  } catch (err) {
    console.error('[sebpay] création de session refusée', {
      status: err.status,
      code: err.code,
      reference,
    });
    return res.status(err.status || 502).json({
      error: err.message || 'Le paiement Mobile Money est indisponible.',
      code: err.code || 'SEBPAY_ERROR',
    });
  }

  const sessionId = String(session.id || '');
  if (!sessionId || !session.checkout_url || !isSafeHttpsUrl(session.checkout_url)) {
    return res.status(502).json({ error: 'SebPay n’a pas renvoyé de page de paiement valide.' });
  }

  const createdAt = isoNow();
  await db
    .prepare(
      `INSERT INTO sebpay_checkouts
         (user_id, plan, months, amount, currency, country, external_reference, checkout_session_id,
          status, checkout_url, customer_email, metadata, created_at, updated_at)
       VALUES (?, ?, 1, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)`,
    )
    .run(
      req.userId,
      plan,
      amount,
      country.currency,
      country.code,
      reference,
      sessionId,
      session.checkout_url,
      user.email,
      JSON.stringify(metadata),
      createdAt,
      createdAt,
    );

  res.status(201).json({
    ok: true,
    checkoutUrl: session.checkout_url,
    sessionId,
    reference,
    amount,
    currency: country.currency,
    country: country.code,
  });
}));

app.post('/api/billing/sebpay/confirm', authRequired, limitCheckout, h(async (req, res) => {
  const sessionId = clean(req.body?.checkoutSessionId, 200);
  if (!sessionId) return res.status(400).json({ error: 'Session de paiement manquante.' });

  const row = await db
    .prepare('SELECT * FROM sebpay_checkouts WHERE checkout_session_id = ? AND user_id = ?')
    .get(sessionId, req.userId);
  if (!row) return res.status(404).json({ error: 'Paiement introuvable.' });

  if (row.status === 'approved') {
    return res.json({ ok: true, status: 'approved', me: await mePayload(req.userId) });
  }

  let session;
  try {
    session = await getCheckoutSession(sessionId);
  } catch (err) {
    return res.status(err.status || 502).json({
      error: err.message || 'Vérification du paiement impossible.',
      code: err.code || 'SEBPAY_ERROR',
    });
  }

  let result;
  try {
    result = await confirmSebpayCheckout(row, { ...session, transaction_id: session.transaction_id });
  } catch (err) {
    console.error('[sebpay] confirmation impossible', { checkoutId: row.id, error: err.message });
    return res.status(502).json({ error: 'La confirmation du paiement a échoué. Réessayez dans un instant.' });
  }

  res.json({
    ok: true,
    status: result.status,
    retryable: result.status === 'rejected' && session.status === 'open',
    checkoutUrl: result.status === 'rejected' && session.status === 'open' ? row.checkout_url : null,
    me: result.status === 'approved' ? await mePayload(req.userId) : null,
  });
}));

app.post('/api/payments/sebpay/webhook', h(async (req, res) => {
  const signature = req.get('x-sebpay-signature');
  if (!verifyWebhookSignature(req.rawBody, signature)) {
    return res.status(401).json({ error: 'Signature SebPay invalide.' });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const event = body.data && typeof body.data === 'object' ? body.data : body;
  const sessionId = clean(event.checkout_session_id, 200);
  const reference = clean(event.external_reference, 200);

  if (!sessionId && !reference) {
    return res.status(400).json({ error: 'Événement SebPay incomplet.' });
  }

  const row = sessionId
    ? await db.prepare('SELECT * FROM sebpay_checkouts WHERE checkout_session_id = ?').get(sessionId)
    : await db.prepare('SELECT * FROM sebpay_checkouts WHERE external_reference = ?').get(reference);
  if (!row) {
    // Paiement d'un autre marchand ou référence inconnue : acquitter sans agir.
    return res.json({ received: true });
  }
  if (row.status === 'approved') {
    return res.json({ received: true });
  }

  let session;
  try {
    session = await getCheckoutSession(sessionId || row.external_reference, { timeoutMs: 6000 });
  } catch (err) {
    console.error('[sebpay] webhook : vérification indisponible', {
      checkoutId: row.id,
      code: err.code,
    });
    // Réponse non-2xx : SebPay réessaiera (30 s puis 2 min).
    return res.status(503).json({ error: 'Vérification SebPay indisponible.' });
  }

  try {
    await confirmSebpayCheckout(row, {
      ...session,
      transaction_id: session.transaction_id || event.transaction_id,
    });
  } catch (err) {
    console.error('[sebpay] webhook : activation impossible', { checkoutId: row.id, error: err.message });
    return res.status(500).json({ error: 'Traitement du paiement impossible.' });
  }

  res.json({ received: true });
}));

app.post('/api/billing/downgrade', authRequired, h(async (req, res) => {
  await db
    .prepare("UPDATE users SET plan = 'free', plan_months = NULL, plan_expires = NULL, auto_renew = 0, incognito = 0 WHERE id = ?")
    .run(req.userId);
  res.json({ ok: true, ...(await mePayload(req.userId)) });
}));

app.post('/api/conversations/:id/meet', authRequired, limitMeets, h(async (req, res) => {
  const convId = Number(req.params.id);
  const conv = await conversationForUser(convId, req.userId);
  if (!conv) return res.status(404).json({ error: 'Conversation introuvable.' });
  const otherId = otherParticipant(conv, req.userId);
  if (await areBlocked(req.userId, otherId)) return res.status(403).json({ error: 'Cette conversation n’est plus disponible.' });
  if (!(await findMatch(req.userId, otherId))) {
    return res.status(403).json({
      error: 'Seuls les membres qui ont matché peuvent organiser une rencontre financée.',
      code: 'MATCH_REQUIRED',
    });
  }
  const existing = await meetForConversation(convId);
  if (existing && existing.status === 'proposed') {
    return res.status(409).json({ error: 'Une demande de rencontre est déjà en attente de réponse.' });
  }
  if (existing && existing.status === 'funded') {
    return res.status(409).json({ error: 'Cette rencontre a déjà été financée.' });
  }
  if (existing && existing.status === 'accepted') {
    return res.status(409).json({ error: 'Votre rencontre est déjà confirmée et participe au tirage Sankofa.' });
  }
  const createdAt = isoNow();
  let meetId;
  if (existing) {
    await db.prepare(
      `UPDATE meets SET proposed_by = ?, status = 'proposed', created_at = ?, decided_at = NULL,
       funded_at = NULL, admin_status = 'pending', admin_note = '', admin_updated_at = NULL WHERE id = ?`,
    ).run(req.userId, createdAt, existing.id);
    meetId = existing.id;
  } else {
    const [a, b] = req.userId < otherId ? [req.userId, otherId] : [otherId, req.userId];
    const inserted = await db
      .prepare(
        `INSERT INTO meets (conversation_id, user_a, user_b, proposed_by, status, created_at)
         VALUES (?, ?, ?, ?, 'proposed', ?) RETURNING id`,
      )
      .run(convId, a, b, req.userId, createdAt);
    meetId = inserted.lastInsertRowid;
  }
  const proposer = await getProfileRow(req.userId);
  if (await wantsNotifications(otherId, 'matches')) {
    await notify(
      otherId,
      'meet',
      `${proposer.first_name} souhaite vous rencontrer`,
      'Confirmez la rencontre et votre couple entrera dans le tirage Sankofa : voyage, hôtel, dîner aux chandelles et sécurité entièrement financés.',
      `/messages/${convId}`,
    );
  }
  res.status(201).json({ ok: true, meet: await meetView(await db.prepare('SELECT * FROM meets WHERE id = ?').get(meetId), req.userId) });
}));

app.post('/api/meets/:id/accept', authRequired, h(async (req, res) => {
  const meet = await db.prepare('SELECT * FROM meets WHERE id = ?').get(Number(req.params.id));
  if (!meet) return res.status(404).json({ error: 'Demande de rencontre introuvable.' });
  if (meet.user_a !== req.userId && meet.user_b !== req.userId) {
    return res.status(404).json({ error: 'Demande de rencontre introuvable.' });
  }
  if (meet.status !== 'proposed') {
    return res.status(409).json({ error: 'Cette demande n’est plus en attente.' });
  }
  if (meet.proposed_by === req.userId) {
    return res.status(400).json({ error: 'C’est à votre partenaire de confirmer cette rencontre.' });
  }
  const decidedAt = isoNow();
  const result = await db
    .prepare("UPDATE meets SET status = 'accepted', decided_at = ? WHERE id = ? AND status = 'proposed'")
    .run(decidedAt, meet.id);
  if (!result.changes) return res.status(409).json({ error: 'Cette demande n’est plus en attente.' });

  for (const participant of [meet.user_a, meet.user_b]) {
    await notify(
      participant,
      'meet',
      'Votre rencontre entre dans le tirage Sankofa',
      'Vous êtes tous les deux d’accord. Sankofa sélectionne au hasard plusieurs couples et prend en charge le voyage, l’hôtel, le dîner aux chandelles et la sécurité. Vous serez prévenus dès la sélection.',
      `/messages/${meet.conversation_id}`,
    );
  }
  await db.prepare('UPDATE conversations SET last_message_at = ? WHERE id = ?').run(decidedAt, meet.conversation_id);
  res.json({
    ok: true,
    meet: await meetView(await db.prepare('SELECT * FROM meets WHERE id = ?').get(meet.id), req.userId),
  });
}));

app.post('/api/meets/:id/decline', authRequired, h(async (req, res) => {
  const meet = await db.prepare('SELECT * FROM meets WHERE id = ?').get(Number(req.params.id));
  if (!meet) return res.status(404).json({ error: 'Demande de rencontre introuvable.' });
  if (meet.user_a !== req.userId && meet.user_b !== req.userId) {
    return res.status(404).json({ error: 'Demande de rencontre introuvable.' });
  }
  if (meet.status !== 'proposed') {
    return res.status(409).json({ error: 'Cette demande n’est plus en attente.' });
  }
  const decidedAt = isoNow();
  const updated = await db
    .prepare("UPDATE meets SET status = 'declined', decided_at = ? WHERE id = ? AND status = 'proposed'")
    .run(decidedAt, meet.id);
  if (!updated.changes) return res.status(409).json({ error: 'Cette demande n’est plus en attente.' });
  const otherId = meet.user_a === req.userId ? meet.user_b : meet.user_a;
  const me = await getProfileRow(req.userId);
  const cancelledByProposer = meet.proposed_by === req.userId;
  await notify(
    otherId,
    'meet',
    cancelledByProposer ? 'Demande de rencontre annulée' : 'Demande de rencontre déclinée',
    cancelledByProposer
      ? `${me.first_name} a retiré sa proposition de rencontre pour le moment.`
      : `${me.first_name} ne souhaite pas donner suite pour le moment.`,
    `/messages/${meet.conversation_id}`,
  );
  res.json({ ok: true, meet: await meetView(await db.prepare('SELECT * FROM meets WHERE id = ?').get(meet.id), req.userId) });
}));

app.put('/api/me/profile', authRequired, h(async (req, res) => {
  const b = req.body || {};
  const row = await getProfileRow(req.userId);
  if (!row) return res.status(404).json({ error: 'Profil introuvable.' });
  const sets = [];
  const values = [];
  const strFields = {
    firstName: ['first_name', 2, 40],
    headline: ['headline', 0, 120],
    bio: ['bio', 0, 1500],
    city: ['city', 2, 60],
    profession: ['profession', 0, 80],
    education: ['education', 0, 80],
    originCountry: ['origin_country', 0, 80],
    religion: ['religion', 0, 60],
    children: ['children', 0, 60],
    smoking: ['smoking', 0, 60],
    drinking: ['drinking', 0, 60],
    relationshipGoal: ['relationship_goal', 0, 80],
  };
  if (typeof b.relationshipGoal === 'string' && b.relationshipGoal && !RELATIONSHIP_GOALS.includes(b.relationshipGoal)) {
    return res.status(400).json({ error: 'Projet de relation invalide.', field: 'relationshipGoal' });
  }
  if (typeof b.originCountry === 'string' && b.originCountry && !COUNTRIES.includes(b.originCountry)) {
    return res.status(400).json({ error: 'Pays d’origine invalide.', field: 'originCountry' });
  }
  const fieldLabels = { firstName: 'Le prénom', city: 'La ville' };
  for (const [key, [column, min, max]] of Object.entries(strFields)) {
    if (typeof b[key] === 'string') {
      const value = b[key].trim().slice(0, max);
      if (value.length < min) {
        return res.status(400).json({ error: `${fieldLabels[key] || 'Ce champ'} doit contenir au moins ${min} caractères.`, field: key });
      }
      sets.push(`${column} = ?`);
      values.push(value);
    }
  }
  if (COUNTRIES.includes(b.country)) {
    sets.push('country = ?');
    values.push(b.country);
  }
  if (GENDERS.includes(b.gender)) {
    sets.push('gender = ?');
    values.push(b.gender);
  }
  if (SEEKING.includes(b.seeking)) {
    sets.push('seeking = ?');
    values.push(b.seeking);
  }
  if (Array.isArray(b.interests)) {
    sets.push('interests = ?');
    values.push(JSON.stringify(b.interests.filter((i) => INTERESTS.includes(i)).slice(0, 10)));
  }
  if (Array.isArray(b.languages)) {
    sets.push('languages = ?');
    values.push(JSON.stringify(b.languages.filter((l) => LANGUAGES.includes(l)).slice(0, 6)));
  }
  if (b.heightCm != null) {
    const height = Number(b.heightCm);
    if (!Number.isFinite(height) || height < 130 || height > 220) {
      return res.status(400).json({ error: 'Taille invalide.' });
    }
    sets.push('height_cm = ?');
    values.push(Math.round(height));
  }
  if (b.prefAgeMin != null || b.prefAgeMax != null) {
    const min = Math.min(80, Math.max(18, Number(b.prefAgeMin ?? row.pref_age_min) || 22));
    const max = Math.min(99, Math.max(min + 1, Number(b.prefAgeMax ?? row.pref_age_max) || 45));
    sets.push('pref_age_min = ?', 'pref_age_max = ?');
    values.push(min, max);
  }
  if (Array.isArray(b.prefCountries)) {
    sets.push('pref_countries = ?');
    values.push(JSON.stringify(b.prefCountries.filter((c) => COUNTRIES.includes(c)).slice(0, 12)));
  }
  if (!sets.length) return res.status(400).json({ error: 'Aucune modification fournie.' });
  sets.push('updated_at = ?');
  values.push(isoNow(), req.userId);
  await db.prepare(`UPDATE profiles SET ${sets.join(', ')} WHERE user_id = ?`).run(...values);
  res.json(await mePayload(req.userId));
}));

async function deleteStoredPhoto(url, userId) {
  const stored = STORED_PHOTO_PATH.exec(url);
  if (stored) {
    await db.prepare('DELETE FROM profile_photos WHERE id = ? AND user_id = ?').run(stored[1], userId);
  }
}

app.get('/api/photos/:id', h(async (req, res) => {
  const id = String(req.params.id || '');
  if (!/^[0-9a-f-]{36}$/.test(id)) return res.status(404).end();
  const row = await db.prepare('SELECT mime, data FROM profile_photos WHERE id = ?').get(id);
  if (!row) return res.status(404).end();
  const mime = ['image/png', 'image/jpeg', 'image/webp'].includes(row.mime) ? row.mime : 'application/octet-stream';
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.send(row.data);
}));

app.post('/api/me/avatar', authRequired, h(async (req, res) => {
  const row = await getProfileRow(req.userId);
  const avatar = allowedAvatar(req.body?.avatar, row?.gender || 'Femme');
  const photos = parseJSON(row.photos, []);
  let nextPhotos;
  if (photos.includes(avatar)) {
    nextPhotos = [avatar, ...photos.filter((photo) => photo !== avatar)].slice(0, MAX_PROFILE_PHOTOS);
  } else if (avatar.startsWith('/avatars/')) {
    // Un avatar illustré ne remplace pas les photos réelles de la galerie.
    nextPhotos = photos.length ? photos : [avatar];
  } else {
    nextPhotos = [avatar, ...photos].slice(0, MAX_PROFILE_PHOTOS);
  }
  await db.prepare('UPDATE profiles SET avatar = ?, photos = ?, updated_at = ? WHERE user_id = ?').run(
    avatar,
    JSON.stringify(nextPhotos),
    isoNow(),
    req.userId,
  );
  res.json({ avatar, photos: nextPhotos });
}));

app.post('/api/me/photos', authRequired, limitUploads, h(async (req, res) => {
  let image;
  try {
    image = decodeImageDataUrl(req.body?.dataUrl, { maxBytes: 6 * 1024 * 1024, label: 'La photo' });
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.message });
  }
  const { buffer, mime } = image;
  const row = await getProfileRow(req.userId);
  const photos = parseJSON(row.photos, []);
  const replace = typeof req.body?.replace === 'string' ? req.body.replace : null;
  const replacing = Boolean(replace && photos.includes(replace));
  if (photos.length >= MAX_PROFILE_PHOTOS && !replacing) {
    return res.status(400).json({ error: 'Vous avez atteint la limite de 3 photos.' });
  }
  const id = crypto.randomUUID();
  await db.prepare('INSERT INTO profile_photos (id, user_id, mime, data, created_at) VALUES (?, ?, ?, ?, ?)').run(
    id,
    req.userId,
    mime,
    buffer,
    isoNow(),
  );
  const url = `/api/photos/${id}`;
  const nextPhotos = replacing ? photos.map((photo) => (photo === replace ? url : photo)) : [...photos, url];
  const avatar = replacing && row.avatar === replace ? url : row.avatar || url;
  await db.prepare('UPDATE profiles SET photos = ?, avatar = ?, updated_at = ? WHERE user_id = ?').run(
    JSON.stringify(nextPhotos),
    avatar,
    isoNow(),
    req.userId,
  );
  if (replacing) await deleteStoredPhoto(replace, req.userId);
  res.json({ photos: nextPhotos, avatar });
}));

app.delete('/api/me/photos', authRequired, h(async (req, res) => {
  const url = typeof req.body?.url === 'string' ? req.body.url : '';
  const row = await getProfileRow(req.userId);
  const photos = parseJSON(row.photos, []);
  if (!photos.includes(url)) return res.status(404).json({ error: 'Photo introuvable.' });
  const nextPhotos = photos.filter((p) => p !== url);
  let avatar = row.avatar;
  if (avatar === url) {
    const letter = row.gender === 'Homme' ? 'h' : row.gender === 'Non-binaire' ? 'n' : 'f';
    avatar = nextPhotos[0] || `/avatars/default-${letter}-1.svg`;
  }
  if (STORED_PHOTO_PATH.test(url)) {
    await deleteStoredPhoto(url, req.userId);
  } else if (url.startsWith('/uploads/')) {
    const filename = path.basename(url);
    try {
      fs.unlinkSync(path.join(UPLOAD_DIR, filename));
    } catch {
      // file already gone
    }
  }
  await db.prepare('UPDATE profiles SET photos = ?, avatar = ?, updated_at = ? WHERE user_id = ?').run(
    JSON.stringify(nextPhotos),
    avatar,
    isoNow(),
    req.userId,
  );
  res.json({ photos: nextPhotos, avatar });
}));

const KYC_DOC_LABELS = { cni: 'Carte nationale d’identité', passport: 'Passeport', license: 'Permis de conduire' };
const KYC_MAX_BYTES = 8 * 1024 * 1024;

function saveKycImage(dataUrl, userId, kind) {
  const labels = { front: 'Le recto', back: 'Le verso', selfie: 'Le selfie' };
  const { buffer, ext } = decodeImageDataUrl(dataUrl, { maxBytes: KYC_MAX_BYTES, minBytes: 1024, label: labels[kind] || 'L’image' });
  const filename = `kyc-${userId}-${kind}-${Date.now()}-${crypto.randomBytes(5).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(KYC_DIR, filename), buffer, { mode: 0o600 });
  return filename;
}

function removeKycFiles(row) {
  if (!row) return;
  for (const key of ['front_file', 'back_file', 'selfie_file']) {
    const name = row[key];
    if (!name) continue;
    try {
      fs.unlinkSync(path.join(KYC_DIR, path.basename(name)));
    } catch {
      // fichier déjà supprimé
    }
  }
}

function kycMemberDetail(row) {
  if (!row) return null;
  return {
    docType: row.doc_type,
    fullName: row.full_name,
    docNumber: row.doc_number,
    birthdate: row.birthdate,
    issuingCountry: row.issuing_country,
    expiresAt: row.expires_at,
    hasFront: !!row.front_file,
    hasBack: !!row.back_file,
    hasSelfie: !!row.selfie_file,
    updatedAt: row.updated_at,
  };
}

app.get('/api/me/kyc', authRequired, h(async (req, res) => {
  const row = await getKycRow(req.userId);
  const profile = await getProfileRow(req.userId);
  res.json({
    kyc: kycSummary(row),
    detail: kycMemberDetail(row),
    verified: !!profile?.verified,
    kycVerified: !!profile?.kyc_verified,
    docTypes: KYC_DOC_TYPES.map((id) => ({ id, label: KYC_DOC_LABELS[id], backRequired: id !== 'passport' })),
  });
}));

app.post('/api/me/kyc', authRequired, limitKyc, h(async (req, res) => {
  const body = req.body || {};
  const docType = clean(body.docType, 20);
  if (!KYC_DOC_TYPES.includes(docType)) return res.status(400).json({ error: 'Type de document invalide.' });
  const fullName = clean(body.fullName, 120);
  if (fullName.length < 3) return res.status(400).json({ error: 'Indiquez le nom complet figurant sur le document.', field: 'fullName' });
  const docNumber = clean(body.docNumber, 60);
  if (docNumber.length < 3) return res.status(400).json({ error: 'Indiquez le numéro du document.', field: 'docNumber' });
  const birthdate = clean(body.birthdate, 20);
  const birth = new Date(birthdate);
  if (!birthdate || Number.isNaN(birth.getTime())) return res.status(400).json({ error: 'Date de naissance invalide.', field: 'birthdate' });
  const age = (Date.now() - birth.getTime()) / (365.25 * 24 * 3600 * 1000);
  if (age < 18) return res.status(400).json({ error: 'La vérification d’identité est réservée aux membres majeurs.', field: 'birthdate' });
  if (age > 120) return res.status(400).json({ error: 'Date de naissance invalide.', field: 'birthdate' });
  const issuingCountry = clean(body.issuingCountry, 80);
  if (!issuingCountry) return res.status(400).json({ error: 'Indiquez le pays de délivrance du document.', field: 'issuingCountry' });
  let expiresAt = clean(body.expiresAt, 20) || null;
  if (expiresAt) {
    const exp = new Date(expiresAt);
    if (Number.isNaN(exp.getTime())) return res.status(400).json({ error: 'Date d’expiration invalide.', field: 'expiresAt' });
    if (exp.getTime() < Date.now()) return res.status(400).json({ error: 'Le document fourni est expiré.', field: 'expiresAt' });
    expiresAt = exp.toISOString().slice(0, 10);
  }
  const backRequired = docType !== 'passport';
  if (!body.front) return res.status(400).json({ error: 'Ajoutez le recto du document.', field: 'front' });
  if (backRequired && !body.back) return res.status(400).json({ error: 'Ajoutez le verso du document.', field: 'back' });
  if (!body.selfie) return res.status(400).json({ error: 'Ajoutez un selfie de vérification.', field: 'selfie' });

  const existing = await getKycRow(req.userId);
  if (existing && existing.status === 'pending') {
    return res.status(409).json({ error: 'Une vérification est déjà en cours d’examen. Patientez ou annulez-la avant d’en soumettre une nouvelle.' });
  }

  let frontFile;
  let backFile = null;
  let selfieFile;
  try {
    frontFile = saveKycImage(body.front, req.userId, 'front');
    if (backRequired) backFile = saveKycImage(body.back, req.userId, 'back');
    selfieFile = saveKycImage(body.selfie, req.userId, 'selfie');
  } catch (err) {
    for (const name of [frontFile, backFile, selfieFile]) {
      if (name) { try { fs.unlinkSync(path.join(KYC_DIR, name)); } catch { /* ignore */ } }
    }
    return res.status(err.status || 400).json({ error: err.message || 'Image invalide.' });
  }

  const now = isoNow();
  try {
    await transaction(async (tx) => {
      await tx.run(
        `INSERT INTO kyc_submissions
          (user_id, doc_type, full_name, doc_number, birthdate, issuing_country, expires_at, front_file, back_file, selfie_file, status, reject_reason, reviewed_by, reviewed_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', NULL, NULL, ?, ?)
         ON CONFLICT (user_id) DO UPDATE SET
           doc_type = EXCLUDED.doc_type, full_name = EXCLUDED.full_name, doc_number = EXCLUDED.doc_number,
           birthdate = EXCLUDED.birthdate, issuing_country = EXCLUDED.issuing_country, expires_at = EXCLUDED.expires_at,
           front_file = EXCLUDED.front_file, back_file = EXCLUDED.back_file, selfie_file = EXCLUDED.selfie_file,
           status = 'pending', reject_reason = '', reviewed_by = NULL, reviewed_at = NULL,
           created_at = EXCLUDED.created_at, updated_at = EXCLUDED.updated_at`,
        req.userId, docType, fullName, docNumber, birthdate.slice(0, 10), issuingCountry, expiresAt,
        frontFile, backFile, selfieFile, now, now,
      );
      await tx.run('UPDATE profiles SET verified = 0, kyc_verified = 0, updated_at = ? WHERE user_id = ?', now, req.userId);
    });
  } catch (err) {
    for (const name of [frontFile, backFile, selfieFile]) {
      if (name) { try { fs.unlinkSync(path.join(KYC_DIR, name)); } catch { /* ignore */ } }
    }
    throw err;
  }
  removeKycFiles(existing);
  await notify(
    req.userId,
    'system',
    'Vérification d’identité envoyée',
    `Votre ${KYC_DOC_LABELS[docType].toLowerCase()} a bien été reçu. Notre équipe examine votre dossier sous 24 à 48 h.`,
    '/parametres?tab=verification',
  );
  const row = await getKycRow(req.userId);
  res.json({ ok: true, kyc: kycSummary(row), detail: kycMemberDetail(row) });
}));

app.get('/api/me/kyc/file/:kind', authRequired, h(async (req, res) => {
  const kind = req.params.kind;
  if (!['front', 'back', 'selfie'].includes(kind)) return res.status(400).json({ error: 'Document invalide.' });
  const row = await getKycRow(req.userId);
  const filename = row?.[`${kind}_file`];
  if (!filename) return res.status(404).json({ error: 'Document introuvable.' });
  const filePath = path.join(KYC_DIR, path.basename(filename));
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Document introuvable.' });
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.sendFile(filePath);
}));

app.delete('/api/me/kyc', authRequired, h(async (req, res) => {
  const row = await getKycRow(req.userId);
  if (!row) return res.status(404).json({ error: 'Aucune vérification en cours.' });
  if (row.status !== 'pending') return res.status(400).json({ error: 'Seule une vérification en attente peut être annulée.' });
  removeKycFiles(row);
  await db.prepare('DELETE FROM kyc_submissions WHERE user_id = ?').run(req.userId);
  res.json({ ok: true, kyc: kycSummary(null) });
}));

app.put('/api/me/password', authRequired, limitSensitive, h(async (req, res) => {
  const current = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const next = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (!verifyPassword(current, req.user.password_hash)) {
    return res.status(400).json({ error: 'Mot de passe actuel incorrect.', field: 'currentPassword' });
  }
  const weak = passwordProblem(next, { email: req.user.email });
  if (weak) return res.status(400).json({ error: weak, field: 'newPassword' });
  if (next === current) {
    return res.status(400).json({ error: 'Le nouveau mot de passe doit être différent de l’actuel.', field: 'newPassword' });
  }
  // Changer de mot de passe déconnecte tous les autres appareils ; l'appareil
  // courant reçoit un nouveau jeton.
  const updated = await db
    .prepare('UPDATE users SET password_hash = ?, session_version = session_version + 1 WHERE id = ? RETURNING session_version')
    .get(hashPassword(next), req.userId);
  res.json({ ok: true, token: createToken(req.userId, updated.session_version) });
}));

app.put('/api/me/privacy', authRequired, h(async (req, res) => {
  const wanted = asBool(req.body?.incognito);
  const me = await normalizePlan(req.user);
  if (wanted && me.plan !== 'platinum') {
    return res.status(403).json({ error: 'Le mode incognito est réservé aux membres Platinum.', code: 'PREMIUM_REQUIRED' });
  }
  await db.prepare('UPDATE users SET incognito = ? WHERE id = ?').run(wanted ? 1 : 0, req.userId);
  res.json({ ok: true, incognito: wanted });
}));

app.put('/api/me/notifications', authRequired, h(async (req, res) => {
  const current = parseJSON(req.user.notif_prefs, {});
  const next = {
    ...current,
    ...(typeof req.body?.matches === 'boolean' ? { matches: req.body.matches } : {}),
    ...(typeof req.body?.messages === 'boolean' ? { messages: req.body.messages } : {}),
    ...(typeof req.body?.likes === 'boolean' ? { likes: req.body.likes } : {}),
    ...(typeof req.body?.newsletter === 'boolean' ? { newsletter: req.body.newsletter } : {}),
  };
  await db.prepare('UPDATE users SET notif_prefs = ? WHERE id = ?').run(JSON.stringify(next), req.userId);
  res.json({ ok: true, notifPrefs: next });
}));

app.get('/api/me/blocks', authRequired, h(async (req, res) => {
  const rows = await db.prepare('SELECT * FROM blocks WHERE blocker_id = ?').all(req.userId);
  const items = [];
  for (const b of rows) {
    const row = await getProfileRow(b.blocked_id);
    if (row) items.push({ ...mapPublicProfile(row), blockedAt: b.created_at });
  }
  res.json({ items });
}));

app.post('/api/blocks/:id', authRequired, h(async (req, res) => {
  const target = Number(req.params.id);
  if (!Number.isInteger(target) || !(await getUserById(target)) || target === req.userId) {
    return res.status(404).json({ error: 'Profil introuvable.' });
  }
  await transaction(async (tx) => {
    await tx.run(
      'INSERT INTO blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?) ON CONFLICT (blocker_id, blocked_id) DO NOTHING',
      req.userId,
      target,
      isoNow(),
    );
    await tx.run('DELETE FROM likes WHERE (from_user = ? AND to_user = ?) OR (from_user = ? AND to_user = ?)', req.userId, target, target, req.userId);
    await tx.run('DELETE FROM matches WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?)', req.userId, target, target, req.userId);
    await tx.run('DELETE FROM conversations WHERE (user_a = ? AND user_b = ?) OR (user_a = ? AND user_b = ?)', req.userId, target, target, req.userId);
  });
  res.json({ ok: true });
}));

app.delete('/api/blocks/:id', authRequired, h(async (req, res) => {
  await db.prepare('DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?').run(req.userId, Number(req.params.id));
  res.json({ ok: true });
}));

app.post('/api/reports', authRequired, limitReports, h(async (req, res) => {
  const target = Number(req.body?.userId);
  const reason = clean(req.body?.reason, 100);
  const details = clean(req.body?.details, 1500);
  if (!Number.isInteger(target) || !(await getUserById(target)) || target === req.userId) {
    return res.status(404).json({ error: 'Profil introuvable.' });
  }
  if (!reason) return res.status(400).json({ error: 'Sélectionnez un motif.' });
  // Un seul signalement ouvert par couple signaleur/signalé : on complète l'existant.
  const duplicate = await db
    .prepare("SELECT id FROM reports WHERE reporter_id = ? AND reported_id = ? AND status = 'open'")
    .get(req.userId, target);
  if (duplicate) {
    if (details) {
      await db.prepare("UPDATE reports SET details = LEFT(details || ' — ' || ?, 3000) WHERE id = ?").run(details, duplicate.id);
    }
    return res.json({ ok: true, duplicate: true });
  }
  await db.prepare('INSERT INTO reports (reporter_id, reported_id, reason, details, created_at) VALUES (?, ?, ?, ?, ?)').run(
    req.userId,
    target,
    reason,
    details,
    isoNow(),
  );
  await notify(req.userId, 'system', 'Signalement transmis', 'Notre équipe de sécurité examine votre signalement. Merci de contribuer à une communauté sereine.', '/securite');
  res.json({ ok: true });
}));

app.delete('/api/me', authRequired, limitSensitive, h(async (req, res) => {
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!verifyPassword(password, req.user.password_hash)) {
    return res.status(400).json({ error: 'Mot de passe incorrect. Confirmez votre identité pour supprimer le compte.', field: 'password' });
  }
  const kyc = await getKycRow(req.userId);
  const profile = await getProfileRow(req.userId);
  await db.prepare('DELETE FROM users WHERE id = ?').run(req.userId);
  // Effacement des fichiers hors base : pièces d'identité et anciennes photos.
  removeKycFiles(kyc);
  for (const url of parseJSON(profile?.photos, [])) {
    if (typeof url === 'string' && url.startsWith('/uploads/')) {
      try { fs.unlinkSync(path.join(UPLOAD_DIR, path.basename(url))); } catch { /* déjà supprimé */ }
    }
  }
  res.json({ ok: true });
}));

app.use('/api', (req, res) => res.status(404).json({ error: 'Route API introuvable.' }));

const distDir = path.resolve(__dirname, '../dist');
if (fs.existsSync(distDir)) {
  app.use('/assets', express.static(path.join(distDir, 'assets'), { maxAge: '1y', immutable: true }));
  app.use(express.static(distDir, { index: false }));
  app.get('*', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Le contenu envoyé est trop volumineux. Réduisez la taille des images.', code: 'PAYLOAD_TOO_LARGE' });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Requête mal formée.', code: 'BAD_JSON' });
  }
  console.error('[express]', err);
  res.status(500).json({ error: 'Une erreur interne est survenue.' });
});

let readyPromise = null;

export function ensureServerReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      await initDb();
      await ensureDefaultAdmin();
      await seedIfEmpty();
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

export { app };

if (!process.env.VERCEL) {
  ensureServerReady()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`[sankofa] API prête sur http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('[sankofa] démarrage impossible', err);
      process.exit(1);
    });
}
