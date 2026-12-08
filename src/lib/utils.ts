export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Math.max(0, Date.now() - then);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `il y a ${days} j`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `il y a ${weeks} sem.`;
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(new Date(iso));
}

export function formatDate(iso: string | null | undefined, options?: Intl.DateTimeFormatOptions): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('fr-FR', options ?? { day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(iso),
  );
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(
    new Date(iso),
  );
}

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export function dayLabel(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(date, today)) return "Aujourd'hui";
  if (sameDay(date, yesterday)) return 'Hier';
  return new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(date);
}

export function shortDayLabel(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return formatTime(iso);
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit' }).format(date);
}

export function formatMoney(amount: number, currency = 'USD'): string {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(amount);
}

export function planLabel(plan?: string): string {
  if (plan === 'gold') return 'Gold';
  if (plan === 'platinum') return 'Platinum';
  return 'Standard';
}

export function displayName(firstName: string): string {
  return firstName ? firstName.charAt(0).toUpperCase() + firstName.slice(1) : '';
}

export function plural(count: number, singular: string, pluralForm?: string): string {
  return `${count} ${count > 1 ? pluralForm ?? `${singular}s` : singular}`;
}

export function lastActiveLabel(profile: { online?: boolean; lastActive?: string | null }): string {
  if (profile.online) return 'En ligne';
  if (!profile.lastActive) return 'Récemment actif';
  return `Actif ${timeAgo(profile.lastActive)}`;
}

export function ageFromBirthdate(value: string): number {
  if (!value) return 0;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 0;
  const now = new Date();
  let age = now.getFullYear() - date.getFullYear();
  const m = now.getMonth() - date.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < date.getDate())) age -= 1;
  return age;
}

export function defaultAvatar(gender: string, index = 1): string {
  const letter = gender === 'Homme' ? 'h' : gender === 'Non-binaire' ? 'n' : 'f';
  return `/avatars/default-${letter}-${index}.svg`;
}

export function defaultAvatarGallery(gender: string): string[] {
  return Array.from({ length: 8 }, (_, i) => defaultAvatar(gender, i + 1));
}

export function isPremium(plan?: string): boolean {
  return plan === 'gold' || plan === 'platinum';
}

export function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** Même règle que le serveur : 8 à 72 caractères, au moins une lettre et un chiffre. */
export function passwordIssue(password: string, min = 8): string | null {
  if (password.length < min) return `Au moins ${min} caractères.`;
  if (password.length > 72) return '72 caractères maximum.';
  if (!/[A-Za-zÀ-ÿ]/.test(password) || !/\d/.test(password)) return 'Au moins une lettre et un chiffre.';
  return null;
}

/** Score indicatif de 0 (vide) à 4 (excellent). */
export function passwordScore(password: string): number {
  if (!password) return 0;
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-zà-ÿ]/.test(password) && /[A-ZÀ-Ý]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-zÀ-ÿ0-9]/.test(password)) score += 1;
  if (passwordIssue(password)) score = Math.min(score, 1);
  return Math.max(1, Math.min(4, score));
}
