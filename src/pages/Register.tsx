import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleUserRound,
  Compass,
  Globe2,
  Heart,
  MapPin,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { Avatar } from '../components/Avatar';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, ApiError } from '../lib/api';
import type { AppConfig, RegisterPayload } from '../lib/types';
import { ageFromBirthdate, cx, defaultAvatar, defaultAvatarGallery, passwordIssue } from '../lib/utils';
import { PasswordStrength } from '../components/PasswordStrength';

const steps = [
  { key: 'compte', label: 'Compte', icon: CircleUserRound },
  { key: 'identite', label: 'Vous', icon: UserRound },
  { key: 'profil', label: 'Profil', icon: Sparkles },
  { key: 'preferences', label: 'Préférences', icon: Compass },
];

const religions = [
  'Chrétien(ne)',
  'Musulman(e)',
  'Juif(ve)',
  'Bouddhiste',
  'Hindou(e)',
  'Spirituel(le)',
  'Agnostique',
  'Autre',
  'Préfère ne pas dire',
];
const childrenOptions = ['Pas d’enfants', 'Des enfants', 'Préfère ne pas dire'];
const smokingOptions = ['Jamais', 'Occasionnellement', 'Régulièrement', 'En train d’arrêter'];
const drinkingOptions = ['Jamais', 'Occasionnellement', 'Socialement', 'Régulièrement'];
const heightOptions = Array.from({ length: 66 }, (_, i) => 150 + i);

interface FormState {
  firstName: string;
  email: string;
  password: string;
  confirm: string;
  gender: string;
  seeking: string;
  birthdate: string;
  country: string;
  city: string;
  originCountry: string;
  avatar: string;
  headline: string;
  bio: string;
  profession: string;
  education: string;
  heightCm: number;
  languages: string[];
  interests: string[];
  religion: string;
  children: string;
  smoking: string;
  drinking: string;
  relationshipGoal: string;
  prefAgeMin: number;
  prefAgeMax: number;
  prefCountries: string[];
}

const initialState: FormState = {
  firstName: '',
  email: '',
  password: '',
  confirm: '',
  gender: 'Femme',
  seeking: 'Hommes',
  birthdate: '',
  country: 'France',
  city: '',
  originCountry: '',
  avatar: defaultAvatar('Femme', 1),
  headline: '',
  bio: '',
  profession: '',
  education: '',
  heightCm: 168,
  languages: ['Français'],
  interests: [],
  religion: '',
  children: '',
  smoking: '',
  drinking: '',
  relationshipGoal: 'Relation sérieuse',
  prefAgeMin: 24,
  prefAgeMax: 42,
  prefCountries: [],
};

export function RegisterPage() {
  const { me, register } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [configError, setConfigError] = useState('');
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormState>(initialState);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [agree, setAgree] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .config()
      .then((response) => {
        if (active) setConfig(response);
      })
      .catch(() => {
        if (active) setConfigError('Impossible de charger les options d’inscription. Vérifiez que l’API est démarrée.');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.getElementById('register-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [step]);

  const age = useMemo(() => ageFromBirthdate(form.birthdate), [form.birthdate]);
  const maxBirthdate = useMemo(() => {
    const date = new Date();
    date.setFullYear(date.getFullYear() - 18);
    return date.toISOString().slice(0, 10);
  }, []);

  if (me) return <Navigate to="/decouvrir" replace />;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const toggle = (key: 'languages' | 'interests' | 'prefCountries', value: string, max: number) =>
    setForm((current) => {
      const list = current[key];
      if (list.includes(value)) return { ...current, [key]: list.filter((item) => item !== value) };
      if (list.length >= max) return current;
      return { ...current, [key]: [...list, value] };
    });

  const validate = (index: number): string => {
    if (index === 0) {
      if (form.firstName.trim().length < 2) return 'Indiquez un prénom d’au moins 2 caractères.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return 'Adresse e-mail invalide.';
      const pwIssue = passwordIssue(form.password);
      if (pwIssue) return `Mot de passe : ${pwIssue.toLowerCase()}`;
      if (form.password !== form.confirm) return 'Les deux mots de passe ne correspondent pas.';
    }
    if (index === 1) {
      if (!form.birthdate) return 'Indiquez votre date de naissance.';
      if (age < 18) return 'Vous devez avoir au moins 18 ans pour créer un profil.';
      if (form.city.trim().length < 2) return 'Indiquez votre ville.';
      if (!form.country) return 'Sélectionnez votre pays de résidence.';
    }
    if (index === 2) {
      if (form.interests.length < 3) return 'Choisissez au moins 3 centres d’intérêt.';
      if (!form.languages.length) return 'Choisissez au moins une langue parlée.';
      if (form.profession.trim().length < 2) return 'Indiquez votre profession ou activité.';
    }
    if (index === 3) {
      if (!agree) return 'Merci d’accepter la charte et les conditions d’utilisation.';
    }
    return '';
  };

  const next = () => {
    const message = validate(step);
    if (message) {
      setError(message);
      return;
    }
    setError('');
    setStep((current) => Math.min(steps.length - 1, current + 1));
  };

  const back = () => {
    setError('');
    setStep((current) => Math.max(0, current - 1));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    for (let i = 0; i < steps.length; i += 1) {
      const message = validate(i);
      if (message) {
        setStep(i);
        setError(message);
        return;
      }
    }
    setPending(true);
    setError('');
    const payload: RegisterPayload = {
      firstName: form.firstName.trim(),
      email: form.email.trim(),
      password: form.password,
      gender: form.gender,
      seeking: form.seeking,
      birthdate: form.birthdate,
      country: form.country,
      city: form.city.trim(),
      originCountry: form.originCountry || form.country,
      headline: form.headline.trim(),
      bio: form.bio.trim(),
      profession: form.profession.trim(),
      education: form.education.trim(),
      heightCm: form.heightCm,
      languages: form.languages,
      interests: form.interests,
      religion: form.religion,
      children: form.children,
      smoking: form.smoking,
      drinking: form.drinking,
      relationshipGoal: form.relationshipGoal,
      avatar: form.avatar,
      prefAgeMin: form.prefAgeMin,
      prefAgeMax: form.prefAgeMax,
      prefCountries: form.prefCountries,
    };
    try {
      await register(payload);
      push('success', 'Bienvenue sur Sankofa ! Votre profil est en ligne.');
      navigate('/decouvrir', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.field) {
          const fieldStep: Record<string, number> = {
            firstName: 0,
            email: 0,
            password: 0,
            gender: 1,
            seeking: 1,
            birthdate: 1,
            country: 1,
            city: 1,
          };
          setStep(fieldStep[err.field] ?? 2);
        }
      } else {
        setError('Inscription impossible. Réessayez dans un instant.');
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <PublicLayout>
      <section className="register-page" id="register-top">
        <div className="container register-layout">
          <aside className="register-aside">
            <span className="eyebrow"><Heart size={14} /> Créer un profil gratuit</span>
            <h1>Une inscription pensée pour les vraies rencontres.</h1>
            <p>
              Quelques minutes suffisent pour raconter qui vous êtes, ce qui vous anime et la relation que vous
              recherchez. La compatibilité fera le reste.
            </p>
            <div className="register-preview">
              <Avatar src={form.avatar} name={form.firstName || 'Vous'} size="lg" />
              <div>
                <strong>{form.firstName || 'Votre prénom'}{age >= 18 ? `, ${age}` : ''}</strong>
                <span>{form.city || 'Votre ville'}{form.country ? `, ${form.country}` : ''}</span>
                <em>{form.headline || 'Votre phrase d’accroche apparaîtra ici.'}</em>
              </div>
            </div>
            <ul className="register-bullets">
              <li><ShieldCheck size={16} /> Vos coordonnées ne sont jamais publiques.</li>
              <li><Heart size={16} /> Vous choisissez qui peut vous contacter.</li>
              <li><Globe2 size={16} /> Des célibataires partout dans le monde.</li>
            </ul>
            <p className="register-login">
              Déjà membre ? <Link to="/connexion">Se connecter</Link>
            </p>
          </aside>

          <div className="register-card">
            <ol className="stepper">
              {steps.map((item, index) => {
                const Icon = item.icon;
                return (
                  <li key={item.key} className={cx(index === step && 'active', index < step && 'done')}>
                    <span className="stepper-dot">{index < step ? <Check size={14} /> : <Icon size={15} />}</span>
                    <span>{item.label}</span>
                  </li>
                );
              })}
            </ol>
            <div className="progress"><span style={{ width: `${((step + 1) / steps.length) * 100}%` }} /></div>

            {configError && <div className="form-alert" role="alert">{configError}</div>}
            {error && <div className="form-alert" role="alert">{error}</div>}

            {!config ? (
              !configError && <div className="register-loading">Chargement du formulaire…</div>
            ) : (
              <form onSubmit={submit} className="form-stack register-form" noValidate>
                {step === 0 && (
                  <div className="form-grid">
                    <label className="field field-full">
                      <span>Prénom</span>
                      <input
                        value={form.firstName}
                        onChange={(event) => set('firstName', event.target.value)}
                        placeholder="Aminata, Kofi, Yasmine…"
                        maxLength={40}
                        autoComplete="given-name"
                      />
                    </label>
                    <label className="field field-full">
                      <span>Adresse e-mail</span>
                      <input
                        type="email"
                        value={form.email}
                        onChange={(event) => set('email', event.target.value)}
                        placeholder="vous@exemple.com"
                        autoComplete="email"
                      />
                    </label>
                    <label className="field">
                      <span>Mot de passe</span>
                      <input
                        type="password"
                        value={form.password}
                        onChange={(event) => set('password', event.target.value)}
                        placeholder="8 caractères, une lettre et un chiffre"
                        autoComplete="new-password"
                        aria-describedby="register-pw-strength"
                        maxLength={72}
                      />
                      <PasswordStrength password={form.password} id="register-pw-strength" />
                    </label>
                    <label className="field">
                      <span>Confirmer le mot de passe</span>
                      <input
                        type="password"
                        value={form.confirm}
                        onChange={(event) => set('confirm', event.target.value)}
                        placeholder="Retapez votre mot de passe"
                        autoComplete="new-password"
                      />
                    </label>
                    <p className="form-hint field-full">
                      <ShieldCheck size={15} /> Votre mot de passe est chiffré. Votre e-mail reste privé et sert
                      uniquement à sécuriser votre compte.
                    </p>
                  </div>
                )}

                {step === 1 && (
                  <div className="form-stack">
                    <div className="field">
                      <span>Je suis…</span>
                      <div className="choice-row">
                        {config.genders.map((gender) => (
                          <button
                            key={gender}
                            type="button"
                            className={cx('choice-card', form.gender === gender && 'selected')}
                            onClick={() => {
                              set('gender', gender);
                              set('avatar', defaultAvatar(gender, 1));
                            }}
                          >
                            {gender}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="field">
                      <span>Je souhaite rencontrer…</span>
                      <div className="choice-row">
                        {config.seeking.map((seeking) => (
                          <button
                            key={seeking}
                            type="button"
                            className={cx('choice-card', form.seeking === seeking && 'selected')}
                            onClick={() => set('seeking', seeking)}
                          >
                            {seeking}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="form-grid">
                      <label className="field">
                        <span>Date de naissance</span>
                        <input
                          type="date"
                          value={form.birthdate}
                          max={maxBirthdate}
                          onChange={(event) => set('birthdate', event.target.value)}
                        />
                        {age >= 18 && <small className="field-note">{age} ans</small>}
                      </label>
                      <label className="field">
                        <span>Pays de résidence</span>
                        <select value={form.country} onChange={(event) => set('country', event.target.value)}>
                          {config.countries.map((country) => (
                            <option key={country} value={country}>{country}</option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        <span>Ville</span>
                        <span className="field-input">
                          <MapPin size={16} />
                          <input
                            value={form.city}
                            onChange={(event) => set('city', event.target.value)}
                            placeholder="Paris, Tokyo, São Paulo…"
                            maxLength={60}
                          />
                        </span>
                      </label>
                      <label className="field">
                        <span>Pays d’origine <small>(facultatif)</small></span>
                        <select value={form.originCountry} onChange={(event) => set('originCountry', event.target.value)}>
                          <option value="">Identique au pays de résidence</option>
                          {config.countries.map((country) => (
                            <option key={country} value={country}>{country}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div className="form-stack">
                    <div className="field">
                      <span>Choisissez votre photo de profil</span>
                      <p className="field-help">Portraits illustrés de démonstration — vous pourrez ajouter vos photos ensuite.</p>
                      <div className="avatar-picker">
                        {defaultAvatarGallery(form.gender).map((src) => (
                          <button
                            key={src}
                            type="button"
                            className={cx('avatar-option', form.avatar === src && 'selected')}
                            onClick={() => set('avatar', src)}
                            aria-label="Choisir cet avatar"
                          >
                            <img src={src} alt="" />
                            {form.avatar === src && <span className="avatar-check"><Check size={14} /></span>}
                          </button>
                        ))}
                      </div>
                    </div>
                    <label className="field">
                      <span>Votre phrase d’accroche</span>
                      <input
                        value={form.headline}
                        onChange={(event) => set('headline', event.target.value)}
                        placeholder="Ex. La tête à Paris, le cœur entre Tokyo et Montréal."
                        maxLength={120}
                      />
                    </label>
                    <label className="field">
                      <span>Présentez-vous</span>
                      <textarea
                        value={form.bio}
                        onChange={(event) => set('bio', event.target.value)}
                        placeholder="Ce qui vous fait sourire, vos envies, votre vision d’une belle relation…"
                        rows={4}
                        maxLength={1500}
                      />
                    </label>
                    <div className="form-grid">
                      <label className="field">
                        <span>Profession</span>
                        <input
                          value={form.profession}
                          onChange={(event) => set('profession', event.target.value)}
                          placeholder="Architecte, cheffe de projet…"
                          maxLength={80}
                        />
                      </label>
                      <label className="field">
                        <span>Niveau d’études</span>
                        <input
                          value={form.education}
                          onChange={(event) => set('education', event.target.value)}
                          placeholder="Master, licence, formation…"
                          maxLength={80}
                        />
                      </label>
                      <label className="field">
                        <span>Taille</span>
                        <select value={form.heightCm} onChange={(event) => set('heightCm', Number(event.target.value))}>
                          {heightOptions.map((height) => (
                            <option key={height} value={height}>{height} cm</option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        <span>Religion</span>
                        <select value={form.religion} onChange={(event) => set('religion', event.target.value)}>
                          <option value="">Choisir…</option>
                          {religions.map((religion) => (
                            <option key={religion} value={religion}>{religion}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="field">
                      <span>Langues parlées <small>({form.languages.length}/6)</small></span>
                      <div className="chip-grid">
                        {config.languages.map((language) => (
                          <button
                            key={language}
                            type="button"
                            className={cx('chip', form.languages.includes(language) && 'selected')}
                            onClick={() => toggle('languages', language, 6)}
                          >
                            {language}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="field">
                      <span>Centres d’intérêt <small>({form.interests.length}/10 — 3 minimum)</small></span>
                      <div className="chip-grid">
                        {config.interests.map((interest) => (
                          <button
                            key={interest}
                            type="button"
                            className={cx('chip', form.interests.includes(interest) && 'selected')}
                            onClick={() => toggle('interests', interest, 10)}
                          >
                            {interest}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="form-grid">
                      <label className="field">
                        <span>Enfants</span>
                        <select value={form.children} onChange={(event) => set('children', event.target.value)}>
                          <option value="">Choisir…</option>
                          {childrenOptions.map((option) => (
                            <option key={option} value={option}>{option}</option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        <span>Tabac</span>
                        <select value={form.smoking} onChange={(event) => set('smoking', event.target.value)}>
                          <option value="">Choisir…</option>
                          {smokingOptions.map((option) => (
                            <option key={option} value={option}>{option}</option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        <span>Alcool</span>
                        <select value={form.drinking} onChange={(event) => set('drinking', event.target.value)}>
                          <option value="">Choisir…</option>
                          {drinkingOptions.map((option) => (
                            <option key={option} value={option}>{option}</option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        <span>Objectif de la rencontre</span>
                        <select
                          value={form.relationshipGoal}
                          onChange={(event) => set('relationshipGoal', event.target.value)}
                        >
                          {config.goals.map((goal) => (
                            <option key={goal} value={goal}>{goal}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div className="form-stack">
                    <div className="field">
                      <span>Tranche d’âge recherchée</span>
                      <div className="range-row">
                        <label className="field">
                          <span>De {form.prefAgeMin} ans</span>
                          <input
                            type="range"
                            min={18}
                            max={80}
                            value={form.prefAgeMin}
                            onChange={(event) => {
                              const value = Number(event.target.value);
                              set('prefAgeMin', value);
                              if (value >= form.prefAgeMax) set('prefAgeMax', Math.min(99, value + 1));
                            }}
                          />
                        </label>
                        <label className="field">
                          <span>À {form.prefAgeMax} ans</span>
                          <input
                            type="range"
                            min={19}
                            max={99}
                            value={form.prefAgeMax}
                            onChange={(event) => {
                              const value = Number(event.target.value);
                              set('prefAgeMax', value);
                              if (value <= form.prefAgeMin) set('prefAgeMin', Math.max(18, value - 1));
                            }}
                          />
                        </label>
                      </div>
                    </div>
                    <div className="field">
                      <span>Pays où vous cherchez <small>(facultatif, {form.prefCountries.length}/12)</small></span>
                      <p className="field-help">Laissez vide pour découvrir des profils partout dans le monde.</p>
                      <div className="chip-grid chip-grid-scroll">
                        {config.countries.map((country) => (
                          <button
                            key={country}
                            type="button"
                            className={cx('chip', form.prefCountries.includes(country) && 'selected')}
                            onClick={() => toggle('prefCountries', country, 12)}
                          >
                            {country}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="register-recap">
                      <Avatar src={form.avatar} name={form.firstName || 'Vous'} size="md" />
                      <div>
                        <strong>{form.firstName || 'Votre profil'}{age >= 18 ? `, ${age} ans` : ''}</strong>
                        <span>{form.city || 'Ville'}, {form.country}</span>
                        <span>{form.profession || 'Profession'} · {form.relationshipGoal}</span>
                        <span>{form.interests.length} centres d’intérêt · {form.languages.length} langue(s)</span>
                      </div>
                    </div>
                    <label className="checkbox-row">
                      <input type="checkbox" checked={agree} onChange={(event) => setAgree(event.target.checked)} />
                      <span>
                        J’accepte la <Link to="/securite">charte de la communauté</Link> et je certifie avoir 18 ans
                        ou plus. Je comprends que Sankofa est une démonstration : les profils sont fictifs et les
                        abonnements sont réglés par Mobile Money via SebPay.
                      </span>
                    </label>
                  </div>
                )}

                <div className="form-actions">
                  {step > 0 ? (
                    <button type="button" className="btn btn-ghost" onClick={back}>
                      <ArrowLeft size={16} /> Retour
                    </button>
                  ) : (
                    <span />
                  )}
                  {step < steps.length - 1 ? (
                    <button type="button" className="btn btn-primary" onClick={next}>
                      Continuer <ArrowRight size={16} />
                    </button>
                  ) : (
                    <button type="submit" className="btn btn-primary" disabled={pending}>
                      {pending ? 'Création du profil…' : 'Créer mon profil'} {!pending && <Sparkles size={16} />}
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
