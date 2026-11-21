import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Heart, KeyRound, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { Avatar } from '../components/Avatar';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../lib/api';
import { defaultAvatar, plural } from '../lib/utils';

const showcase = [
  { name: 'Aminata', src: '/avatars/default-f-2.svg' },
  { name: 'Kofi', src: defaultAvatar('Homme', 3) },
  { name: 'Léa', src: defaultAvatar('Femme', 6) },
  { name: 'Youssef', src: defaultAvatar('Homme', 7) },
];

export function LoginPage() {
  const { me, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  if (me) return <Navigate to="/decouvrir" replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      await login(email.trim(), password);
      navigate('/decouvrir', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Connexion impossible. Réessayez.');
    } finally {
      setPending(false);
    }
  };

  return (
    <PublicLayout>
      <section className="auth-page">
        <div className="container auth-grid">
          <div className="auth-aside">
            <span className="eyebrow"><Sparkles size={14} /> Heureux de vous revoir</span>
            <h1>Les belles histoires commencent souvent par un simple bonjour.</h1>
            <p>
              Retrouvez vos matchs, vos conversations et les personnes qui ont déjà manifesté leur intérêt.
              Votre prochaine histoire est peut-être à quelques messages.
            </p>
            <div className="auth-collage">
              {showcase.map((person, index) => (
                <div key={person.name} className={`auth-collage-item coll-${index + 1}`}>
                  <Avatar src={person.src} name={person.name} size={index === 0 ? 'lg' : 'md'} />
                </div>
              ))}
              <span className="auth-collage-heart"><Heart size={18} fill="currentColor" /></span>
            </div>
            <ul className="auth-points">
              <li><ShieldCheck size={17} /> Profils vérifiés et modération attentive</li>
              <li><Heart size={17} /> {plural(61, 'profil', 'profils')} de démonstration à découvrir</li>
              <li><Sparkles size={17} /> Compatibilité calculée sur vos affinités</li>
            </ul>
          </div>

          <div className="auth-card">
            <header>
              <h2>Se connecter</h2>
              <p>Content de vous revoir sur Sankofa.</p>
            </header>

            {error && <div className="form-alert" role="alert">{error}</div>}

            <form onSubmit={submit} className="form-stack" noValidate>
              <label className="field">
                <span>Adresse e-mail</span>
                <span className="field-input">
                  <Mail size={17} />
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="vous@exemple.com"
                    required
                  />
                </span>
              </label>
              <label className="field">
                <span>Mot de passe</span>
                <span className="field-input">
                  <KeyRound size={17} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Votre mot de passe"
                    required
                  />
                  <button
                    type="button"
                    className="field-eye"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </span>
              </label>

              <div className="auth-links">
                <span className="muted-small">Mot de passe oublié ? Contactez le support de démonstration.</span>
              </div>

              <button type="submit" className="btn btn-primary btn-block" disabled={pending}>
                {pending ? 'Connexion…' : 'Se connecter'} {!pending && <ArrowRight size={17} />}
              </button>
            </form>

            <div className="demo-card">
              <div>
                <strong>Envie d’explorer sans créer de compte ?</strong>
                <p>Utilisez le profil de démonstration Kofi, déjà rempli de matchs et de messages.</p>
                <code>demo@sankofa.app · Sankofa2026!</code>
              </div>
              <button
                type="button"
                className="btn btn-light btn-sm"
                onClick={() => {
                  setEmail('demo@sankofa.app');
                  setPassword('Sankofa2026!');
                  setError('');
                }}
              >
                Remplir
              </button>
            </div>

            <p className="auth-switch">
              Pas encore de compte ? <Link to="/inscription">Créer un profil gratuit</Link>
            </p>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
