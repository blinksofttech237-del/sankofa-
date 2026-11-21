import { Link } from 'react-router-dom';
import { cx } from '../lib/utils';

interface LogoProps {
  variant?: 'dark' | 'light';
  compact?: boolean;
  to?: string;
  className?: string;
}

export function Logo({ variant = 'dark', compact = false, to = '/', className }: LogoProps) {
  return (
    <Link to={to} className={cx('logo', `logo-${variant}`, compact && 'logo-compact', className)} aria-label="Sankofa, accueil">
      <span className="logo-mark" aria-hidden="true">
        <svg viewBox="0 0 48 48" fill="none">
          <path
            d="M24 6c7.2 0 13 5.4 13 12.6 0 6.5-4.5 10.7-9.2 14L24 35.4l-3.8-2.8C15.5 29.3 11 25.1 11 18.6 11 11.4 16.8 6 24 6Z"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path
            d="M17.5 21.8c3.9 0 7 2.2 7 5.6 0 2.6-1.8 4.8-4.4 4.8"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="24" cy="15.2" r="2.8" fill="currentColor" />
        </svg>
      </span>
      {!compact && (
        <span className="logo-word">
          <span className="logo-name">SANKOFA</span>
          <span className="logo-tag">Rencontres dans le monde entier</span>
        </span>
      )}
    </Link>
  );
}
