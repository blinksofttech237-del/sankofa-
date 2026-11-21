import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Inbox, Loader2, type LucideIcon } from 'lucide-react';
import { Avatar } from '../components/Avatar';
import { cx } from '../lib/utils';
import type { Pagination as PaginationType } from './api';

export const formatUsd = (value: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD' }).format(value);

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value));
}

export function roleLabel(role: string): string {
  if (role === 'superadmin') return 'Super admin';
  if (role === 'moderator') return 'Modérateur';
  if (role === 'support') return 'Support';
  return 'Admin';
}

export function planLabel(plan: string): string {
  if (plan === 'gold') return 'Gold';
  if (plan === 'platinum') return 'Platinum';
  return 'Standard';
}

export function reportStatusLabel(status: string): string {
  if (status === 'resolved') return 'Traité';
  if (status === 'dismissed') return 'Classé';
  return 'Ouvert';
}

export function meetAdminLabel(status: string): string {
  if (status === 'contacted') return 'Contact établi';
  if (status === 'scheduled') return 'Planifiée';
  if (status === 'completed') return 'Réalisée';
  if (status === 'cancelled') return 'Annulée';
  return 'À traiter';
}

export function meetUserLabel(status: string): string {
  if (status === 'funded') return 'Financée';
  if (status === 'accepted') return 'En tirage';
  if (status === 'declined') return 'Déclinée';
  return 'Proposée';
}

export function Loading({ label = 'Chargement des données…' }: { label?: string }) {
  return (
    <div className="adm-loading" role="status">
      <Loader2 size={20} className="adm-spin" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({ title, text, icon: Icon = Inbox }: { title: string; text?: string; icon?: LucideIcon }) {
  return (
    <div className="adm-empty">
      <span className="adm-empty-icon"><Icon size={22} /></span>
      <strong>{title}</strong>
      {text && <p>{text}</p>}
    </div>
  );
}

export function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: string }) {
  return <span className={cx('adm-pill', `adm-pill-${tone}`)}>{children}</span>;
}

export function PlanPill({ plan }: { plan: string }) {
  const tone = plan === 'gold' ? 'gold' : plan === 'platinum' ? 'plum' : 'neutral';
  return <Pill tone={tone}>{planLabel(plan)}</Pill>;
}

export function Kpi({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'clay',
}: {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  tone?: 'clay' | 'forest' | 'gold' | 'plum' | 'danger';
}) {
  return (
    <div className={cx('adm-kpi', `adm-kpi-${tone}`)}>
      <span className="adm-kpi-icon"><Icon size={19} /></span>
      <span className="adm-kpi-label">{label}</span>
      <strong className="adm-kpi-value">{value}</strong>
      {hint && <span className="adm-kpi-hint">{hint}</span>}
    </div>
  );
}

export function MemberCell({ name, avatar, email }: { name: string; avatar: string | null; email?: string }) {
  return (
    <div className="adm-member">
      <Avatar src={avatar || undefined} name={name} size="sm" />
      <span>
        <strong>{name}</strong>
        {email && <small>{email}</small>}
      </span>
    </div>
  );
}

export function Pagination({
  pagination,
  onChange,
}: {
  pagination: PaginationType;
  onChange: (page: number) => void;
}) {
  if (pagination.pages <= 1) return null;
  return (
    <div className="adm-pagination">
      <span>
        Page {pagination.page} sur {pagination.pages} · {pagination.total} résultat{pagination.total > 1 ? 's' : ''}
      </span>
      <div>
        <button
          type="button"
          className="adm-btn adm-btn-ghost adm-btn-sm"
          disabled={pagination.page <= 1}
          onClick={() => onChange(pagination.page - 1)}
        >
          <ChevronLeft size={15} /> Précédent
        </button>
        <button
          type="button"
          className="adm-btn adm-btn-ghost adm-btn-sm"
          disabled={pagination.page >= pagination.pages}
          onClick={() => onChange(pagination.page + 1)}
        >
          Suivant <ChevronRight size={15} />
        </button>
      </div>
    </div>
  );
}
