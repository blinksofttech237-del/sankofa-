import { useEffect, type ReactNode } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { AppShell } from './components/AppShell';
import { Logo } from './components/Logo';
import { PublicLayout } from './components/PublicLayout';
import { HomePage } from './pages/Home';
import { LoginPage } from './pages/Login';
import { RegisterPage } from './pages/Register';
import { PricingPage } from './pages/Pricing';
import { StoriesPage } from './pages/Stories';
import { SafetyPage } from './pages/Safety';
import { DiscoverPage } from './pages/Discover';
import { ProfileDetailPage } from './pages/ProfileDetail';
import { MatchesPage } from './pages/Matches';
import { MessagesPage } from './pages/Messages';
import { NotificationsPage } from './pages/Notifications';
import { PaymentReturnPage } from './pages/PaymentReturn';
import { SettingsPage } from './pages/Settings';
import { useAdmin } from './admin/AdminAuthContext';import { AdminLogin } from './admin/AdminLogin';
import { AdminLayout } from './admin/AdminLayout';
import { DashboardPage } from './admin/DashboardPage';
import { UsersPage } from './admin/UsersPage';
import { ModerationPage } from './admin/ModerationPage';
import { KycPage } from './admin/KycPage';
import { MeetsPage } from './admin/MeetsPage';
import { SubscriptionsPage } from './admin/SubscriptionsPage';
import { CommunicationPage } from './admin/CommunicationPage';
import { AuditPage } from './admin/AuditPage';
import { AdminsPage } from './admin/AdminsPage';

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, hash]);
  return null;
}

function Splash() {
  return (
    <div className="splash">
      <Logo />
      <span className="splash-loader" aria-label="Chargement" />
    </div>
  );
}

function RequireAuth() {
  const { me, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Splash />;
  if (!me) return <Navigate to="/connexion" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

function Shell({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}

function PricingRoute() {
  const { me, loading } = useAuth();
  if (loading) return <Splash />;
  return me ? (
    <AppShell>
      <PricingPage embedded />
    </AppShell>
  ) : (
    <PricingPage />
  );
}

function RequireAdmin() {
  const { admin, loading } = useAdmin();
  const location = useLocation();
  if (loading) return <Splash />;
  if (!admin) return <Navigate to="/admin/connexion" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

function NotFoundPage() {
  return (
    <PublicLayout>
      <section className="notfound">
        <div className="container">
          <span className="eyebrow">Erreur 404</span>
          <h1>Cette page s’est perdue en chemin.</h1>
          <p>Le lien a peut-être changé, ou la page n’existe pas. Revenons à de belles rencontres.</p>
          <div className="notfound-actions">
            <Link to="/" className="btn btn-primary">Retour à l’accueil</Link>
            <Link to="/decouvrir" className="btn btn-outline">Découvrir des profils</Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/inscription" element={<RegisterPage />} />
        <Route path="/connexion" element={<LoginPage />} />
        <Route path="/admin/connexion" element={<AdminLogin />} />
        <Route path="/admin" element={<RequireAdmin />}>
          <Route element={<AdminLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="membres" element={<UsersPage />} />
            <Route path="moderation" element={<ModerationPage />} />
            <Route path="verification" element={<KycPage />} />
            <Route path="rencontres" element={<MeetsPage />} />
            <Route path="abonnements" element={<SubscriptionsPage />} />
            <Route path="communication" element={<CommunicationPage />} />
            <Route path="journal" element={<AuditPage />} />
            <Route path="administrateurs" element={<AdminsPage />} />
          </Route>
        </Route>
        <Route path="/tarifs" element={<PricingRoute />} />
        <Route path="/histoires" element={<StoriesPage />} />
        <Route path="/securite" element={<SafetyPage />} />

        <Route element={<RequireAuth />}>
          <Route path="/decouvrir" element={<Shell><DiscoverPage /></Shell>} />
          <Route path="/profil/:id" element={<Shell><ProfileDetailPage /></Shell>} />
          <Route path="/matchs" element={<Shell><MatchesPage /></Shell>} />
          <Route path="/messages" element={<Shell><MessagesPage /></Shell>} />
          <Route path="/messages/:id" element={<Shell><MessagesPage /></Shell>} />
          <Route path="/notifications" element={<Shell><NotificationsPage /></Shell>} />
          <Route path="/paiement/retour" element={<Shell><PaymentReturnPage /></Shell>} />
          <Route path="/parametres" element={<Shell><SettingsPage /></Shell>} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}
