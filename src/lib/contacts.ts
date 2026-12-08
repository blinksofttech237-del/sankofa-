// Miroir côté interface de server/contacts.js : sert uniquement à prévenir le
// membre pendant la saisie. Le masquage réel est fait par le serveur.

const PHONE = /(?:\+|\b00)?\d(?:[\s.\-()]{0,3}\d){7,}/g;
const EMAIL = /[A-Z0-9._%+-]+\s*(?:@|\(at\)|\[at\]|\bat\b)\s*[A-Z0-9-]+(?:\s*(?:\.|\(dot\)|\[dot\]|\bdot\b)\s*[A-Z0-9-]+)*\s*(?:\.|\(dot\)|\[dot\]|\bdot\b)\s*[A-Z]{2,}/gi;
const MESSENGER_LINK = /\b(?:https?:\/\/)?(?:www\.)?(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|t\.me|telegram\.me|m\.me|snapchat\.com\/add|instagram\.com|facebook\.com|fb\.com)\/[^\s]+/gi;
const DATE_LIKE = /^\d{1,2}[\s.\-]\d{1,2}[\s.\-]\d{2,4}$/;
const YEAR_RANGE = /^(?:19|20)\d{2}\s*-\s*(?:19|20)\d{2}$/;

export function containsContact(text: string): boolean {
  if (new RegExp(MESSENGER_LINK.source, 'i').test(text)) return true;
  if (new RegExp(EMAIL.source, 'i').test(text)) return true;
  const phones = text.match(new RegExp(PHONE.source, 'g')) ?? [];
  return phones.some((match) => {
    const value = match.trim();
    return (value.match(/\d/g) ?? []).length >= 8 && !DATE_LIKE.test(value) && !YEAR_RANGE.test(value);
  });
}
