import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Heart,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Star,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, ApiError } from '../lib/api';
import type { NotificationItem } from '../lib/types';
import { cx, dayLabel, formatTime } from '../lib/utils';
import { EmptyState } from '../components/EmptyState';

function iconFor(type: string) {
  switch (type) {
    case 'match':
      return <Heart size={17} fill="currentColor" />;
    case 'message':
      return <MessageCircle size={17} />;
    case 'superlike':
      return <Star size={17} fill="currentColor" />;
    case 'like':
      return <Heart size={17} />;
    case 'visit':
      return <UserPlus size={17} />;
    case 'security':
      return <ShieldCheck size={17} />;
    default:
      return <Sparkles size={17} />;
  }
}

export function NotificationsPage() {
  const { refresh } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .notifications()
      .then((response) => {
        if (active) setItems(response.items);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : 'Impossible de charger les notifications.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const unread = items.filter((item) => !item.read).length;

  const openItem = async (item: NotificationItem) => {
    if (!item.read) {
      setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, read: true } : entry)));
      api.markNotificationsRead(item.id).then(() => refresh()).catch(() => undefined);
    }
    const link = item.link || '';
    // Navigation interne uniquement : un lien externe ou « //domaine » est ignoré.
    navigate(link.startsWith('/') && !link.startsWith('//') ? link : '/decouvrir');
  };

  const markAll = async () => {
    const previous = items;
    setItems((current) => current.map((item) => ({ ...item, read: true })));
    try {
      await api.markNotificationsRead();
      await refresh();
      push('success', 'Toutes les notifications sont marquées comme lues.');
    } catch {
      setItems(previous);
      push('error', 'Action impossible pour le moment.');
    }
  };

  const groups: { day: string; items: NotificationItem[] }[] = [];
  for (const item of items) {
    const day = dayLabel(item.createdAt);
    const group = groups.find((entry) => entry.day === day);
    if (group) group.items.push(item);
    else groups.push({ day, items: [item] });
  }

  return (
    <div className="notifications-page">
      <header className="page-head">
        <div>
          <span className="eyebrow"><Bell size={14} /> Activité</span>
          <h1>Notifications</h1>
          <p>{unread > 0 ? `${unread} notification${unread > 1 ? 's' : ''} non lue${unread > 1 ? 's' : ''}.` : 'Vous êtes à jour.'}</p>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={markAll} disabled={!unread}>
          <CheckCheck size={15} /> Tout marquer comme lu
        </button>
      </header>

      {error && <div className="form-alert" role="alert">{error}</div>}

      {loading ? (
        <div className="notif-skeleton">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="notif-item skeleton-row">
              <span className="skeleton-avatar" />
              <div><span className="skeleton-line" /><span className="skeleton-line short" /></div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="Aucune notification pour le moment"
          text="Likes, matchs et nouveaux messages apparaîtront ici. Explorez les profils pour lancer les choses."
          action={{ label: 'Découvrir des profils', to: '/decouvrir' }}
        />
      ) : (
        <div className="notif-groups">
          {groups.map((group) => (
            <section key={group.day} className="notif-group">
              <h2 className="notif-day">{group.day}</h2>
              <div className="notif-list">
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={cx('notif-item', !item.read && 'unread', `notif-type-${item.type}`)}
                    onClick={() => openItem(item)}
                  >
                    <span className="notif-icon">{iconFor(item.type)}</span>
                    <span className="notif-body">
                      <strong>{item.title}</strong>
                      <span>{item.body}</span>
                    </span>
                    <span className="notif-time">{formatTime(item.createdAt)}</span>
                    {!item.read && <span className="notif-dot" aria-label="Non lue" />}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
