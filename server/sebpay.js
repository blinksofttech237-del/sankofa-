import crypto from 'node:crypto';

const DEFAULT_API_BASE = 'https://newapi.sebpay.bj/api/v1';

// Le service SebPay n'est proposé que dans la zone Mobile Money XOF / XAF.
// Les montants sont ceux du menu, en francs CFA.
export const MOBILE_MONEY_COUNTRIES = [
  { code: 'BJ', name: 'Bénin', currency: 'XOF', prefix: '+229' },
  { code: 'BF', name: 'Burkina Faso', currency: 'XOF', prefix: '+226' },
  { code: 'CI', name: "Côte d'Ivoire", currency: 'XOF', prefix: '+225' },
  { code: 'GW', name: 'Guinée-Bissau', currency: 'XOF', prefix: '+245' },
  { code: 'ML', name: 'Mali', currency: 'XOF', prefix: '+223' },
  { code: 'NE', name: 'Niger', currency: 'XOF', prefix: '+227' },
  { code: 'SN', name: 'Sénégal', currency: 'XOF', prefix: '+221' },
  { code: 'TG', name: 'Togo', currency: 'XOF', prefix: '+228' },
  { code: 'CM', name: 'Cameroun', currency: 'XAF', prefix: '+237' },
  { code: 'CF', name: 'République centrafricaine', currency: 'XAF', prefix: '+236' },
  { code: 'CG', name: 'Congo-Brazzaville', currency: 'XAF', prefix: '+242' },
  { code: 'GA', name: 'Gabon', currency: 'XAF', prefix: '+241' },
  { code: 'GQ', name: 'Guinée équatoriale', currency: 'XAF', prefix: '+240' },
  { code: 'TD', name: 'Tchad', currency: 'XAF', prefix: '+235' },
];

export const MOBILE_MONEY_PRICES = {
  gold: { XOF: 1500, XAF: 1500 },
  platinum: { XOF: 2250, XAF: 2250 },
};

export class SebpayError extends Error {
  constructor(message, { status = 502, code = '', details = null } = {}) {
    super(message);
    this.name = 'SebpayError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function apiBase() {
  return (process.env.SEBPAY_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, '');
}

export function sebpayConfigured() {
  return Boolean(process.env.SEBPAY_PUBLIC_KEY && process.env.SEBPAY_SECRET_KEY);
}

export function mobileMoneyOptions() {
  return {
    provider: 'sebpay',
    enabled: sebpayConfigured(),
    countries: MOBILE_MONEY_COUNTRIES,
    prices: MOBILE_MONEY_PRICES,
    currencies: ['XOF', 'XAF'],
  };
}

export function mobileMoneyCountry(code) {
  const wanted = String(code || '').trim().toUpperCase();
  return MOBILE_MONEY_COUNTRIES.find((country) => country.code === wanted) || null;
}

export function mobileMoneyPrice(plan, currency) {
  const table = MOBILE_MONEY_PRICES[plan];
  if (!table) return null;
  return table[String(currency || '').toUpperCase()] ?? null;
}

async function sebpayRequest(path, { method = 'GET', body, timeoutMs = 25_000 } = {}) {
  if (!sebpayConfigured()) {
    throw new SebpayError('Le paiement Mobile Money n’est pas encore configuré.', {
      status: 503,
      code: 'SEBPAY_NOT_CONFIGURED',
    });
  }

  let response;
  try {
    response = await fetch(`${apiBase()}${path}`, {
      method,
      headers: {
        'X-Public-Key': process.env.SEBPAY_PUBLIC_KEY,
        'X-Secret-Key': process.env.SEBPAY_SECRET_KEY,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new SebpayError('Le service de paiement Mobile Money est injoignable. Réessayez dans un instant.', {
      status: 502,
      code: 'SEBPAY_UNREACHABLE',
    });
  }

  const payload = await response.json().catch(() => null);
  const data = payload?.data ?? payload;
  const details = payload?.errors || data?.errors || null;
  const code = payload?.code || payload?.error_code || data?.code || data?.error_code || details?.code || '';

  if (!response.ok || payload?.success === false) {
    let message = payload?.message || data?.message || 'Le paiement Mobile Money a été refusé.';
    if (code === 'WRONG_ENVIRONMENT') {
      message = 'Les clés SebPay ne correspondent pas à l’environnement configuré.';
    } else if (code === 'AMOUNT_TOO_LOW' && details?.min_amount) {
      message = `Le montant est inférieur au minimum accepté par SebPay (${details.min_amount}).`;
    } else if (code === 'OPERATOR_MAINTENANCE') {
      message = 'L’opérateur Mobile Money est momentanément indisponible. Réessayez plus tard.';
    } else if (code === 'IP_NOT_ALLOWED') {
      message =
        'L’adresse IP du serveur n’est pas autorisée par SebPay. Ajoutez l’IP de sortie du serveur à la liste blanche du compte SebPay.';
    } else if (response.status === 401 || response.status === 403) {
      message = 'Authentification SebPay refusée. Vérifiez les clés API du serveur.';
    }
    throw new SebpayError(message, {
      status: response.status >= 500 ? 502 : Math.max(400, response.status),
      code,
      details,
    });
  }

  if (!data || typeof data !== 'object') {
    throw new SebpayError('Réponse SebPay invalide.', { status: 502, code: 'SEBPAY_BAD_RESPONSE' });
  }
  return data;
}

export function createCheckoutSession(payload) {
  return sebpayRequest('/checkout/sessions', { method: 'POST', body: payload });
}

export function getCheckoutSession(idOrReference, options = {}) {
  return sebpayRequest(`/checkout/sessions/${encodeURIComponent(idOrReference)}`, options);
}

export function verifyWebhookSignature(rawBody, signature) {
  const secret = process.env.SEBPAY_SECRET_KEY;
  if (!secret || !rawBody || !signature) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const provided = String(signature).trim().toLowerCase();
  const expectedBuffer = Buffer.from(expected, 'utf8');
  const providedBuffer = Buffer.from(provided, 'utf8');
  if (expectedBuffer.length !== providedBuffer.length) return false;
  return crypto.timingSafeEqual(expectedBuffer, providedBuffer);
}
