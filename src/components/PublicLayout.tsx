import type { ReactNode } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { ArrowUpRight, Heart, Instagram, ShieldCheck, Sparkles } from 'lucide-react';
import { Logo } from './Logo';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <Logo variant="light" />
          <p>
            Des rencontres sérieuses, partout dans le monde. Des profils qui racontent une histoire,
            des affinités qui vont au-delà des frontières, des langues et des cultures.
          </p>
          <div className="footer-social" aria-hidden="true">
            <span><Heart size={16} /></span>
            <span><Instagram size={16} /></span>
            <span><ShieldCheck size={16} /></span>
          </div>
        </div>
        <div className="footer-col">
          <h4>Explorer</h4>
          <Link to="/decouvrir">Découvrir des profils</Link>
          <Link to="/tarifs">Abonnements</Link>
          <Link to="/histoires">Histoires de rencontres</Link>
          <Link to="/securite">Sécurité & conseils</Link>
        </div>
        <div className="footer-col">
          <h4>La communauté</h4>
          <Link to="/securite">Notre charte</Link>
          <Link to="/securite#verification">Profils vérifiés</Link>
          <Link to="/securite#signaler">Signaler un comportement</Link>
          <Link to="/histoires">Témoignages</Link>
        </div>
        <div className="footer-col footer-cta">
          <h4>Et si c’était ici ?</h4>
          <p>Rejoignez une communauté de célibataires qui croient encore aux belles histoires.</p>
          <Link to="/inscription" className="btn btn-light btn-sm">
            Créer mon profil <ArrowUpRight size={15} />
          </Link>
          <span className="footer-note">
            <Sparkles size={14} /> Démonstration produit — profils fictifs. Paiements Mobile Money via SebPay.
          </span>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} Sankofa. Projet de démonstration inspiré des plateformes de rencontres.</span>
        <div>
          <a href="#confidentialite">Confidentialité</a>
          <a href="#conditions">Conditions</a>
          <a href="#cookies">Cookies</a>
        </div>
      </div>
    </footer>
  );
}

interface PublicLayoutProps {
  children?: ReactNode;
}

export function PublicLayout({ children }: PublicLayoutProps) {
  return (
    <div className="public-shell">
      <a href="#contenu" className="skip-link">Aller au contenu principal</a>
      <header className="public-header">
        <div className="container ph-inner">
          <Logo variant="dark" />
          <nav className="ph-nav" aria-label="Navigation principale">
            <NavLink to="/decouvrir">Découvrir</NavLink>
            <NavLink to="/tarifs">Tarifs</NavLink>
            <NavLink to="/histoires">Histoires</NavLink>
            <NavLink to="/securite">Sécurité</NavLink>
          </nav>
          <div className="ph-actions">
            <Link to="/connexion" className="ph-login">Connexion</Link>
            <Link to="/inscription" className="btn btn-dark btn-sm">Rejoindre</Link>
          </div>
        </div>
      </header>
      <main id="contenu" tabIndex={-1} className="public-main">
        {children ?? <Outlet />}
      </main>
      <SiteFooter />
    </div>
  );
}
