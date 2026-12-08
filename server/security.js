// Briques de sécurité partagées par l'API membre et le back-office :
// en-têtes HTTP, CORS restreint, limitation de débit, validation d'images,
// politique de mot de passe et liens internes sûrs.

const isProd = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;

// ---------------------------------------------------------------------------
// En-têtes de sécurité
// ---------------------------------------------------------------------------

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isProd ? ['upgrade-insecure-requests'] : []),
].join('; ');

export function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  // La caméra sert au selfie KYC ; tout le reste est désactivé.
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()');
  if (req.secure || req.get('x-forwarded-proto') === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  if (req.path.startsWith('/api/')) {
    // Les réponses d'API contiennent des données personnelles : jamais en cache partagé.
    if (!res.getHeader('Cache-Control')) res.setHeader('Cache-Control', 'no-store');
  } else {
    res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  }
  next();
}

// ---------------------------------------------------------------------------
// CORS : l'application est servie depuis la même origine que l'API.
// Seules les origines déclarées (PUBLIC_APP_URL, ALLOWED_ORIGINS) sont admises.
// ---------------------------------------------------------------------------

function allowedOrigins() {
  const list = [process.env.PUBLIC_APP_URL, ...(process.env.ALLOWED_ORIGINS || '').split(',')]
    .map((value) => String(value || '').trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (!isProd) list.push('http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4000');
  return new Set(list);
}

export function corsOptions() {
  const origins = allowedOrigins();
  return {
    origin(origin, callback) {
      // Requêtes same-origin, outils serveur et webhooks : pas d'en-tête Origin.
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/+$/, '');
      if (origins.has(normalized)) return callback(null, true);
      // Prévisualisations Vercel : même projet, URL différente à chaque déploiement.
      if (process.env.VERCEL_ENV === 'preview' && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(normalized)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
    maxAge: 600,
  };
}

// ---------------------------------------------------------------------------
// Limitation de débit en mémoire (par instance). Suffisant contre le
// bourrage d'identifiants et le spam ; derrière plusieurs instances, préférer
// un stockage partagé (Redis, Postgres).
// ---------------------------------------------------------------------------

const buckets = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.reset <= now) buckets.delete(key);
  }
}, 60_000).unref?.();

/** Incrémente un compteur ; renvoie le nombre de secondes à attendre si la limite est atteinte. */
export function hit(key, max, windowMs) {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || bucket.reset <= now) {
    bucket = { count: 0, reset: now + windowMs };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  if (bucket.count > max) return Math.max(1, Math.ceil((bucket.reset - now) / 1000));
  return 0;
}

export function isLimited(key, max) {
  const bucket = buckets.get(key);
  return !!bucket && bucket.reset > Date.now() && bucket.count >= max;
}

export function resetLimit(key) {
  buckets.delete(key);
}

/**
 * Middleware de limitation. `scope` distingue les compteurs ; `by` choisit la clé
 * ('ip' ou 'user' — l'utilisateur authentifié, à défaut l'IP).
 */
export function rateLimit({ scope, max, windowMs, by = 'ip', message }) {
  return (req, res, next) => {
    const who = by === 'user' && req.userId ? `u:${req.userId}` : `ip:${req.ip || 'unknown'}`;
    const wait = hit(`${scope}:${who}`, max, windowMs);
    if (wait) {
      res.setHeader('Retry-After', String(wait));
      return res.status(429).json({
        error: message || 'Trop de requêtes. Patientez un instant avant de réessayer.',
        code: 'RATE_LIMITED',
        retryAfter: wait,
      });
    }
    next();
  };
}

// ---------------------------------------------------------------------------
// Images : on vérifie la signature binaire, pas seulement le type annoncé.
// ---------------------------------------------------------------------------

const DATA_URL = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/;

function sniffImage(buffer) {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpeg';
  if (
    buffer.length >= 12
    && buffer.subarray(0, 4).toString('ascii') === 'RIFF'
    && buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

/**
 * Décode une data URL d'image et vérifie son contenu réel.
 * Lève une erreur { status, message } si l'image est invalide.
 */
export function decodeImageDataUrl(dataUrl, { maxBytes, minBytes = 512, label = 'L’image' } = {}) {
  const match = DATA_URL.exec(String(dataUrl || ''));
  if (!match) throw Object.assign(new Error('Format d’image non pris en charge (PNG, JPEG ou WebP).'), { status: 400 });
  const buffer = Buffer.from(match[2], 'base64');
  if (maxBytes && buffer.length > maxBytes) {
    throw Object.assign(new Error(`${label} dépasse ${Math.round(maxBytes / 1024 / 1024)} Mo.`), { status: 413 });
  }
  if (buffer.length < minBytes) throw Object.assign(new Error(`${label} semble vide ou corrompue.`), { status: 400 });
  const kind = sniffImage(buffer);
  if (!kind) throw Object.assign(new Error(`${label} n’est pas une image PNG, JPEG ou WebP valide.`), { status: 400 });
  return { buffer, mime: `image/${kind}`, ext: kind === 'jpeg' ? 'jpg' : kind };
}

// ---------------------------------------------------------------------------
// Mots de passe
// ---------------------------------------------------------------------------

const COMMON_PASSWORDS = new Set([
  'password', 'password1', 'motdepasse', 'azertyuiop', 'qwertyuiop', '12345678', '123456789', '1234567890',
  'azerty123', 'qwerty123', 'iloveyou', 'sankofa1', 'sankofa123', 'admin123', 'abcd1234', '11111111', '00000000',
]);

/** Renvoie un message d'erreur, ou null si le mot de passe est acceptable. */
export function passwordProblem(password, { min = 8, email = '' } = {}) {
  if (typeof password !== 'string' || password.length < min || password.length > 72) {
    return `Le mot de passe doit contenir entre ${min} et 72 caractères.`;
  }
  if (!/[A-Za-zÀ-ÿ]/.test(password) || !/\d/.test(password)) {
    return 'Le mot de passe doit contenir au moins une lettre et un chiffre.';
  }
  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) return 'Ce mot de passe est trop courant. Choisissez-en un plus personnel.';
  const local = String(email || '').split('@')[0].toLowerCase();
  if (local.length >= 4 && lower.includes(local)) {
    return 'Le mot de passe ne doit pas reprendre votre adresse e-mail.';
  }
  return null;
}

// ---------------------------------------------------------------------------
// Liens internes (notifications, redirections) : jamais vers un autre domaine.
// ---------------------------------------------------------------------------

export function safeInternalLink(value, fallback = '/') {
  const link = String(value || '').trim();
  if (!link.startsWith('/') || link.startsWith('//') || link.startsWith('/\\')) return fallback;
  if (/[\s<>"']/.test(link) || link.length > 300) return fallback;
  return link;
}

export function isSafeHttpsUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:' || (!isProd && url.protocol === 'http:');
  } catch {
    return false;
  }
}
