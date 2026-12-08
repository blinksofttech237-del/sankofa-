import type { ReactNode } from 'react';
import { BadgeCheck, Crown, LockKeyhole, ShieldCheck } from 'lucide-react';
import { cx } from '../lib/utils';

export function VerifiedBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span className={cx('verified-badge', compact && 'verified-compact')} title="Profil vérifié">
      <BadgeCheck size={compact ? 14 : 16} />
      {!compact && <span>Vérifié</span>}
    </span>
  );
}

export function KycVerifiedBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={cx('kyc-badge', compact && 'kyc-badge-compact')}
      title="Identité vérifiée — dossier KYC validé"
    >
      <ShieldCheck size={compact ? 13 : 16} />
      {compact ? <span>Vérifié</span> : <span>Identité vérifiée</span>}
    </span>
  );
}

export function PlanBadge({ plan }: { plan?: string }) {
  if (plan !== 'gold' && plan !== 'platinum') return null;
  return (
    <span className={cx('plan-badge', `plan-${plan}`)}>
      <Crown size={12} />
      {plan === 'gold' ? 'Gold' : 'Platinum'}
    </span>
  );
}

export function LockBadge({ children }: { children?: ReactNode }) {
  return (
    <span className="lock-badge">
      <LockKeyhole size={13} />
      {children ?? 'Premium'}
    </span>
  );
}

export function CompatRing({ value, size = 52 }: { value: number; size?: number }) {
  const stroke = 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, value)) / 100) * circumference;
  return (
    <span className="compat-ring" style={{ width: size, height: size }} title={`Compatibilité ${value}%`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="compat-track" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} fill="none" />
        <circle
          className="compat-value"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="compat-label">{value}%</span>
    </span>
  );
}
