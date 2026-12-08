import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  CreditCard,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Megaphone,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  BadgeCheck,
  UserCog,
  UsersRound,
} from 'lucide-react';
import { useAdmin } from './AdminAuthContext';
import { roleLabel } from './ui';
import { cx } from '../lib/utils';

const navGroups = [
  {
    label: 'Pilotage',
    items: [
      { to: '/admin', label: 'Tableau de bord', icon: LayoutDashboard, end: true, perm: 'dashboard.view' },
      { to: '/admin/membres', label: 'Membres', icon: UsersRound, perm: 'users.view' },
    ],
  },
  {
    label: 'Communauté',
    items: [
      { to: '/admin/moderation', label: 'Modération', icon: ShieldAlert, perm: 'reports.view' },
      { to: '/admin/verification', label: 'Vérification', icon: BadgeCheck, perm: 'kyc.review' },
      { to: '/admin/rencontres', label: 'Rencontres', icon: HeartHandshake, perm: 'meets.view' },
    ],
  },
  {
    label: 'Finances',
    items: [
      { to: '/admin/abonnements', label: 'Abonnements', icon: CreditCard, perm: 'billing.view' },
    ],
  },
  {
    label: 'Système',
    items: [
      { to: '/admin/communication', label: 'Communication', icon: Megaphone, perm: 'broadcast.send' },
      { to: '/admin/journal', label: 'Journal d’audit', icon: ScrollText, perm: 'audit.view' },
      { to: '/admin/administrateurs', label: 'Administrateurs', icon: UserCog, perm: 'admins.manage' },
    ],
  },
];

const titles: Record<string, { title: string; subtitle: string }> = {
  '/admin': { title: 'Tableau de bord', subtitle: 'Vue d’ensemble de la communauté Sankofa.' },
  '/admin/membres': { title: 'Membres', subtitle: 'Recherchez, vérifiez et gérez les comptes.' },
  '/admin/moderation': { title: 'Modération', subtitle: 'Signalements, sanctions et sécurité.' },
  '/admin/verification': { title: 'Vérification d’identité', subtitle: 'Examinez les pièces d’identité et attribuez le badge vérifié.' },
  '/admin/rencontres': { title: 'Rencontres', subtitle: 'Tirage Sankofa et suivi de l’organisation.' },
  '/admin/abonnements': { title: 'Abonnements', subtitle: 'Paiements et revenus premium.' },
  '/admin/communication': { title: 'Communication', subtitle: 'Diffusions et notifications ciblées.' },
  '/admin/journal': { title: 'Journal d’audit', subtitle: 'Traçabilité de toutes les actions.' },
  '/admin/administrateurs': { title: 'Administrateurs', subtitle: 'Équipe et niveaux d’accès.' },
};

function metaFor(pathname: string) {
  if (titles[pathname]) return titles[pathname];
  if (pathname.startsWith('/admin/membres/')) return { title: 'Fiche membre', subtitle: 'Profil, finances et modération.' };
  return { title: 'Back-office', subtitle: 'Pilotage de Sankofa.' };
}

export function AdminLayout() {
  const { admin, logout } = useAdmin();
  const location = useLocation();
  const navigate = useNavigate();
  const meta = metaFor(location.pathname);

  if (!admin) return null;

  // Le serveur reste l'arbitre des droits ; le menu masque seulement ce qui serait refusé.
  const allowed = (perm?: string) => {
    if (!perm) return true;
    if (perm === 'admins.manage') return admin.role === 'superadmin';
    return !admin.permissions || admin.permissions.includes(perm);
  };

  const handleLogout = () => {
    logout();
    navigate('/admin/connexion', { replace: true });
  };

  return (
    <div className="adm-app">
      <aside className="adm-sidebar">
        <Link to="/admin" className="adm-brand">
          <span className="adm-brand-mark"><ShieldCheck size={20} /></span>
          <span>
            <strong>SANKOFA</strong>
            <small>Back-office</small>
          </span>
        </Link>

        <nav className="adm-nav" aria-label="Navigation administration">
          {navGroups
            .map((group) => ({ ...group, items: group.items.filter((item) => allowed(item.perm)) }))
            .filter((group) => group.items.length > 0)
            .map((group) => (
            <div key={group.label} className="adm-nav-group">
              <span className="adm-nav-label">{group.label}</span>
              {group.items.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  title={label}
                  aria-label={label}
                  className={({ isActive }) => cx('adm-nav-link', isActive && 'active')}
                >
                  <Icon size={18} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="adm-sidebar-foot">
          <Link to="/" className="adm-site-link">Voir le site public</Link>
          <div className="adm-identity">
            <span className="adm-avatar">{admin.name.slice(0, 1).toUpperCase()}</span>
            <span>
              <strong>{admin.name}</strong>
              <small>{roleLabel(admin.role)}</small>
            </span>
            <button type="button" onClick={handleLogout} aria-label="Se déconnecter">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="adm-main">
        <header className="adm-topbar">
          <div>
            <h1>{meta.title}</h1>
            <p>{meta.subtitle}</p>
          </div>
          <div className="adm-topbar-actions">
            <span className="adm-live"><span /> Connecté</span>
            <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={handleLogout}>
              <LogOut size={15} /> Déconnexion
            </button>
          </div>
        </header>
        <main className="adm-page">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
