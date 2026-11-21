import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  text: string;
  action?: { label: string; to?: string; onClick?: () => void };
  children?: ReactNode;
}

export function EmptyState({ icon: Icon, title, text, action, children }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon size={26} />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action &&
        (action.to ? (
          <Link className="btn btn-dark btn-sm" to={action.to}>
            {action.label}
          </Link>
        ) : (
          <button type="button" className="btn btn-dark btn-sm" onClick={action.onClick}>
            {action.label}
          </button>
        ))}
      {children}
    </div>
  );
}
