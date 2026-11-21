import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';
import { useAdmin } from './AdminAuthContext';
import { AdminApiError } from './api';
import { Loading } from './ui';

export function AdminLogin() {
  const { admin, loading, login } = useAdmin();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Connexion administration · Sankofa';
  }, []);

  if (loading) return <Loading label="Vérification de la session…" />;

  const from = (location.state as { from?: string } | null)?.from ?? '/admin';
  if (admin) return <Navigate to={from} replace />;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 429) {
        setError('Trop de tentatives échouées. Réessayez dans une dizaine de minutes.');
      } else if (err instanceof AdminApiError) {
        setError(err.message);
      } else {
        setError('Connexion impossible. Vérifiez votre réseau puis réessayez.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="adm-login">
      <div className="adm-login-aside">
        <Link to="/" className="adm-login-back"><ArrowLeft size={16} /> Retour au site</Link>
        <div>
          <span className="adm-brand-mark adm-brand-mark-lg"><ShieldCheck size={30} /></span>
          <h1>SANKOFA<span>Administration</span></h1>
          <p>Pilotez la communauté, sécurisez les échanges et suivez les rencontres financées depuis un espace unique.</p>
        </div>
        <ul>
          <li>Modération et sanctions en temps réel</li>
          <li>Tirages des rencontres et suivi des abonnements</li>
          <li>Journal d’audit de chaque action</li>
        </ul>
        <small>Accès strictement réservé à l’équipe Sankofa.</small>
      </div>

      <div className="adm-login-panel">
        <form className="adm-login-form" onSubmit={onSubmit}>
          <h2>Connexion</h2>
          <p>Identifiez-vous avec votre compte administrateur.</p>

          {error && (
            <div className="adm-alert adm-alert-error" role="alert">
              <AlertCircle size={16} /> {error}
            </div>
          )}

          <label className="adm-field">
            <span>Adresse e-mail</span>
            <div className="adm-input-icon">
              <Mail size={16} />
              <input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="admin@sankofa.app"
                required
                autoFocus
              />
            </div>
          </label>

          <label className="adm-field">
            <span>Mot de passe</span>
            <div className="adm-input-icon">
              <LockKeyhole size={16} />
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••••"
                required
              />
            </div>
          </label>

          <button type="submit" className="adm-btn adm-btn-primary adm-btn-block" disabled={submitting}>
            {submitting ? 'Connexion…' : 'Se connecter'}
          </button>
          <small className="adm-login-note">Session sécurisée · expire automatiquement après 12 heures.</small>
        </form>
      </div>
    </div>
  );
}
