import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  Compass,
  Crown,
  HeartHandshake,
  LogOut,
  MessageCircle,
  Search,
  Settings,
  Sparkles,
  UserRound,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Logo } from './Logo';
import { Avatar } from './Avatar';
import { KycVerifiedBadge, PlanBadge } from './Badges';
import { cx, planLabel } from '../lib/utils';

const pageMeta: Record<string, { title: string; subtitle: string }> = {
  '/decouvrir': { title: 'Découvrir', subtitle: 'Des profils qui vous ressemblent, partout dans le monde.' },
  '/matchs': { title: 'Vos matchs', subtitle: 'Vos affinités réciproques, réunies au même endroit.' },
  '/messages': { title: 'Messages', subtitle: 'Une conversation peut tout changer.' },
  '/notifications': { title: 'Notifications', subtitle: 'Ce qui s’est passé pendant votre absence.' },
  '/parametres': { title: 'Paramètres', subtitle: 'Votre profil, vos préférences, votre tranquillité.' },
  '/tarifs': { title: 'Abonnement', subtitle: 'Choisissez la formule qui vous ressemble.' },
};

function metaFor(pathname: string) {
  if (pageMeta[pathname]) return pageMeta[pathname];
  if (pathname.startsWith('/profil/')) return { title: 'Profil', subtitle: 'Un profil, une histoire.' };
  if (pathname.startsWith('/messages/')) return pageMeta['/messages'];
  return { title: 'Sankofa', subtitle: 'Des rencontres, partout dans le monde.' };
}

function useOnlineStatus() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return online;
}

export function AppShell({ children }: { children?: ReactNode }) {
  const { me, logout, refresh } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const meta = metaFor(location.pathname);

  const online = useOnlineStatus();

  useEffect(() => {
    // Pas de requêtes inutiles quand l'onglet est en arrière-plan.
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, 30000);
    const onFocus = () => refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  // Titre d'onglet explicite, avec le nombre d'éléments non lus.
  const unreadTotal = (me?.stats.unreadMessages ?? 0) + (me?.stats.unreadNotifications ?? 0);
  useEffect(() => {
    document.title = `${unreadTotal > 0 ? `(${unreadTotal}) ` : ''}${meta.title} · Sankofa`;
  }, [meta.title, unreadTotal]);

  useEffect(() => {
    refresh();
  }, [location.pathname, refresh]);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  if (!me) return null;
  const premium = me.user.plan !== 'free';

  const navItems = [
    { to: '/decouvrir', label: 'Découvrir', icon: Compass, badge: 0 },
    { to: '/matchs', label: 'Matchs', icon: HeartHandshake, badge: me.stats.likesYou + me.stats.matches },
    { to: '/messages', label: 'Messages', icon: MessageCircle, badge: me.stats.unreadMessages },
    { to: '/notifications', label: 'Notifications', icon: Bell, badge: me.stats.unreadNotifications },
  ];

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const value = query.trim();
    navigate(value ? `/decouvrir?q=${encodeURIComponent(value)}` : '/decouvrir');
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <div className="shell">
      <a href="#contenu" className="skip-link">Aller au contenu principal</a>
      {!online && (
        <div className="offline-banner" role="status">
          <WifiOff size={15} aria-hidden="true" /> Vous êtes hors ligne. Les nouveaux messages s’afficheront dès le retour de la connexion.
        </div>
      )}
      <aside className="sidebar">
        <div className="side-brand">
          <Logo variant="light" to="/decouvrir" />
        </div>

        <nav className="side-nav" aria-label="Navigation de l’application">
          <span className="side-label">Découvrir</span>
          {navItems.map(({ to, label, icon: Icon, badge }) => (
            <NavLink key={to} to={to} className={({ isActive }) => cx('side-link', isActive && 'active')}>
              <span className="side-icon"><Icon size={19} /></span>
              <span>{label}</span>
              {badge > 0 && <span className="side-count">{badge > 99 ? '99+' : badge}</span>}
            </NavLink>
          ))}

          <span className="side-label side-label-spaced">Mon espace</span>
          <NavLink
            to={`/profil/${me.profile.id}`}
            className={({ isActive }) => cx('side-link', isActive && 'active')}
          >
            <span className="side-icon"><UserRound size={19} /></span>
            <span>Mon profil</span>
          </NavLink>
          <NavLink to="/parametres" className={({ isActive }) => cx('side-link', isActive && 'active')}>
            <span className="side-icon"><Settings size={19} /></span>
            <span>Paramètres</span>
          </NavLink>
          <NavLink to="/tarifs" className={({ isActive }) => cx('side-link', isActive && 'active')}>
            <span className="side-icon"><Crown size={19} /></span>
            <span>Abonnement</span>
            {premium && <PlanBadge plan={me.user.plan} />}
          </NavLink>
        </nav>

        <div className="side-bottom">
          {!premium ? (
            <div className="side-promo">
              <span className="side-promo-kicker"><Sparkles size={13} /> Sankofa Gold</span>
              <h3>Voyez qui vous a déjà liké.</h3>
              <p>Débloquez les likes reçus, la messagerie illimitée et les filtres avancés.</p>
              <Link to="/tarifs" className="btn btn-gold btn-sm">Découvrir Gold</Link>
            </div>
          ) : (
            <div className="side-premium">
              <div>
                <span className="side-promo-kicker"><Crown size={13} /> Membre {planLabel(me.user.plan)}</span>
                <p>Votre abonnement est actif.</p>
              </div>
              <Link to="/parametres?tab=abonnement" className="text-link">Gérer</Link>
            </div>
          )}

          <div className="side-user">
            <Link to={`/profil/${me.profile.id}`} className="side-user-link">
              <Avatar src={me.profile.avatar} name={me.profile.firstName} size="sm" online />
              <span className="side-user-info">
                <strong>
                  {me.profile.firstName}
                  {me.profile.kycVerified && <KycVerifiedBadge compact />}
                </strong>
                <span>{planLabel(me.user.plan)}</span>
              </span>
            </Link>
            <button type="button" className="side-logout" onClick={handleLogout} aria-label="Se déconnecter">
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            <div className="mobile-logo">
              <Logo variant="dark" to="/decouvrir" compact />
            </div>
            <div className="topbar-title">
              <h1>{meta.title}</h1>
              <p>{meta.subtitle}</p>
            </div>
          </div>

          <form className="topbar-search" onSubmit={submitSearch} role="search">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              placeholder="Rechercher un prénom, une ville…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Rechercher des profils"
            />
          </form>

          <div className="topbar-actions">
            {!premium && (
              <Link to="/tarifs" className="btn btn-gold btn-sm topbar-upgrade">
                <Crown size={15} /> Passer Gold
              </Link>
            )}
            <Link to="/messages" className="icon-btn" aria-label={`Messages${me.stats.unreadMessages ? `, ${me.stats.unreadMessages} non lus` : ''}`}>
              <MessageCircle size={19} />
              {me.stats.unreadMessages > 0 && <span className="icon-badge">{me.stats.unreadMessages}</span>}
            </Link>
            <Link to="/notifications" className="icon-btn" aria-label={`Notifications${me.stats.unreadNotifications ? `, ${me.stats.unreadNotifications} non lues` : ''}`}>
              <Bell size={19} />
              {me.stats.unreadNotifications > 0 && <span className="icon-badge">{me.stats.unreadNotifications}</span>}
            </Link>

            <div className="user-menu" ref={menuRef}>
              <button
                type="button"
                className="user-chip"
                onClick={() => setMenuOpen((open) => !open)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Menu du compte"
              >
                <Avatar src={me.profile.avatar} name={me.profile.firstName} size="sm" />
                <ChevronDown size={15} />
              </button>
              {menuOpen && (
                <div className="user-dropdown">
                  <div className="user-dropdown-head">
                    <Avatar src={me.profile.avatar} name={me.profile.firstName} size="md" />
                    <div>
                      <strong>
                        {me.profile.firstName}
                        {me.profile.kycVerified && <KycVerifiedBadge compact />}
                      </strong>
                      <span>{me.user.email}</span>
                    </div>
                  </div>
                  <Link to={`/profil/${me.profile.id}`}><UserRound size={16} /> Mon profil</Link>
                  <Link to="/parametres"><Settings size={16} /> Paramètres</Link>
                  <Link to="/tarifs"><Crown size={16} /> Abonnement</Link>
                  <button type="button" onClick={handleLogout}><LogOut size={16} /> Se déconnecter</button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="page" id="contenu" tabIndex={-1}>{children ?? <Outlet />}</main>
      </div>

      <nav className="mobile-nav" aria-label="Navigation mobile">
        {[
          { to: '/decouvrir', label: 'Découvrir', icon: Compass },
          { to: '/matchs', label: 'Matchs', icon: HeartHandshake },
          { to: '/messages', label: 'Messages', icon: MessageCircle, badge: me.stats.unreadMessages },
          { to: '/notifications', label: 'Alertes', icon: Bell, badge: me.stats.unreadNotifications },
        ].map(({ to, label, icon: Icon, badge }) => (
          <NavLink key={to} to={to} className={({ isActive }) => cx('mobile-nav-link', isActive && 'active')}>
            <span className="mobile-nav-icon">
              <Icon size={21} />
              {!!badge && badge > 0 && <span className="icon-badge">{badge}</span>}
            </span>
            <span>{label}</span>
          </NavLink>
        ))}
        <NavLink to={`/profil/${me.profile.id}`} className={({ isActive }) => cx('mobile-nav-link', isActive && 'active')}>
          <span className="mobile-nav-icon">
            <Avatar src={me.profile.avatar} name={me.profile.firstName} size="xs" />
          </span>
          <span>Profil</span>
        </NavLink>
      </nav>
    </div>
  );
}
