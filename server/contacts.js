// Masquage des coordonnées dans la messagerie.
// Règle produit : on ne peut échanger un numéro, un e-mail ou un lien de
// messagerie externe que si les DEUX membres de la conversation ont une
// formule Gold ou Platinum active. Sinon, ces coordonnées sont masquées à
// l'affichage (le texte d'origine reste en base : si les deux passent Gold,
// les coordonnées redeviennent visibles).

export const CONTACT_MASK = '[coordonnées masquées]';

// Au moins 8 chiffres, séparés éventuellement par des espaces, points, tirets ou
// parenthèses, avec un indicatif +XXX ou 00XXX facultatif.
const PHONE = /(?:\+|\b00)?\d(?:[\s.\-()]{0,3}\d){7,}/g;
const EMAIL = /[A-Z0-9._%+-]+\s*(?:@|\(at\)|\[at\]|\bat\b)\s*[A-Z0-9-]+(?:\s*(?:\.|\(dot\)|\[dot\]|\bdot\b)\s*[A-Z0-9-]+)*\s*(?:\.|\(dot\)|\[dot\]|\bdot\b)\s*[A-Z]{2,}/gi;
const MESSENGER_LINK = /\b(?:https?:\/\/)?(?:www\.)?(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|t\.me|telegram\.me|m\.me|snapchat\.com\/add|instagram\.com|facebook\.com|fb\.com)\/[^\s]+/gi;

// Faux positifs à laisser passer : dates (12.05.2026, 12-05-2026) et plages d'années.
const DATE_LIKE = /^\d{1,2}[\s.\-]\d{1,2}[\s.\-]\d{2,4}$/;
const YEAR_RANGE = /^(?:19|20)\d{2}\s*-\s*(?:19|20)\d{2}$/;

function digitCount(value) {
  return (value.match(/\d/g) || []).length;
}

/**
 * Remplace les coordonnées d'un texte par CONTACT_MASK.
 * @returns {{ text: string, masked: boolean }}
 */
export function maskContacts(input) {
  let text = String(input ?? '');
  let masked = false;
  const replace = (pattern, accept = () => true) => {
    text = text.replace(pattern, (match) => {
      if (!accept(match.trim())) return match;
      masked = true;
      return CONTACT_MASK;
    });
  };
  replace(MESSENGER_LINK);
  replace(EMAIL);
  replace(PHONE, (match) => digitCount(match) >= 8 && !DATE_LIKE.test(match) && !YEAR_RANGE.test(match));
  return { text, masked };
}

export function containsContact(input) {
  return maskContacts(input).masked;
}

/** Une formule premium (Gold ou Platinum) encore valide. */
export function hasActivePremium(user) {
  if (!user || (user.plan !== 'gold' && user.plan !== 'platinum')) return false;
  if (!user.plan_expires) return true;
  return new Date(user.plan_expires).getTime() >= Date.now();
}

/** Les deux membres peuvent-ils échanger leurs coordonnées ? */
export function contactsAllowed(userA, userB) {
  return hasActivePremium(userA) && hasActivePremium(userB);
}
