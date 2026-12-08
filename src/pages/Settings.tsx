import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Ban,
  BadgeCheck,
  Bell,
  Check,
  CheckCheck,
  Crown,
  Eye,
  EyeOff,
  ImagePlus,
  Images,
  KeyRound,
  LockKeyhole,
  Mail,
  MapPin,
  RefreshCw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Star,
  Trash2,
  UserRound,
  MonitorSmartphone,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, ApiError, tokenStore } from '../lib/api';
import type { AppConfig, BillingResponse, Profile } from '../lib/types';
import {
  cx,
  defaultAvatarGallery,
  formatDate,
  formatMoney,
  planLabel,
  timeAgo,
  passwordIssue,
} from '../lib/utils';
import { PasswordStrength } from '../components/PasswordStrength';
import { Avatar } from '../components/Avatar';
import { KycVerifiedBadge, PlanBadge, VerifiedBadge } from '../components/Badges';
import { KycPanel } from '../components/KycPanel';
import { Modal } from '../components/Modal';
import { UpgradeDialog } from '../components/UpgradeDialog';

type TabKey = 'profil' | 'photos' | 'preferences' | 'confidentialite' | 'verification' | 'securite' | 'abonnement';

const tabs: { key: TabKey; label: string; icon: typeof UserRound; hint: string }[] = [
  { key: 'profil', label: 'Mon profil', icon: UserRound, hint: 'Identité et présentation' },
  { key: 'photos', label: 'Photos', icon: Images, hint: 'Galerie et photo principale' },
  { key: 'preferences', label: 'Préférences', icon: SlidersHorizontal, hint: 'Critères de rencontre' },
  { key: 'confidentialite', label: 'Confidentialité', icon: ShieldCheck, hint: 'Visibilité et notifications' },
  { key: 'verification', label: 'Vérification', icon: BadgeCheck, hint: 'Identité et badge vérifié' },
  { key: 'securite', label: 'Sécurité', icon: KeyRound, hint: 'Mot de passe et comptes bloqués' },
  { key: 'abonnement', label: 'Abonnement', icon: Crown, hint: 'Formule et facturation' },
];

const religions = ['Chrétien(ne)', 'Musulman(e)', 'Juif(ve)', 'Bouddhiste', 'Hindou(e)', 'Spirituel(le)', 'Agnostique', 'Autre', 'Préfère ne pas dire'];
const childrenOptions = ['Pas d’enfants', 'Des enfants', 'Préfère ne pas dire'];
const smokingOptions = ['Jamais', 'Occasionnellement', 'Régulièrement', 'En train d’arrêter'];
const drinkingOptions = ['Jamais', 'Occasionnellement', 'Socialement', 'Régulièrement'];
const heightOptions = Array.from({ length: 71 }, (_, i) => 150 + i);
const MAX_GALLERY_PHOTOS = 3;

async function preparePhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Traitement de l’image indisponible.');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}

const BILLING_STATUS_LABELS: Record<string, string> = {
  paid: 'Payé',
  pending: 'En attente',
  rejected: 'Refusé',
  expired: 'Expiré',
};

function billingStatusClass(status: string) {
  if (status === 'paid') return 'status-paid';
  if (status === 'pending') return 'status-pending';
  return 'status-failed';
}

interface ProfileForm {
  firstName: string;
  gender: string;
  seeking: string;
  headline: string;
  bio: string;
  profession: string;
  education: string;
  heightCm: number;
  city: string;
  country: string;
  originCountry: string;
  religion: string;
  children: string;
  smoking: string;
  drinking: string;
  relationshipGoal: string;
  languages: string[];
  interests: string[];
}

function formFromProfile(profile: Profile): ProfileForm {
  return {
    firstName: profile.firstName,
    gender: profile.gender,
    seeking: profile.seeking,
    headline: profile.headline,
    bio: profile.bio,
    profession: profile.profession,
    education: profile.education,
    heightCm: profile.heightCm ?? 170,
    city: profile.city,
    country: profile.country,
    originCountry: profile.originCountry,
    religion: profile.religion,
    children: profile.children,
    smoking: profile.smoking,
    drinking: profile.drinking,
    relationshipGoal: profile.relationshipGoal,
    languages: profile.languages,
    interests: profile.interests,
  };
}

function SessionsCard({ onSignOutEverywhere }: { onSignOutEverywhere: () => Promise<void> }) {
  const [pending, setPending] = useState(false);
  return (
    <div className="settings-subsection">
      <h3><MonitorSmartphone size={17} /> Appareils connectés</h3>
      <p className="muted">
        Un téléphone perdu, un ordinateur partagé ? Déconnectez toutes les sessions ouvertes, y compris celle-ci.
        Changer de mot de passe déconnecte aussi automatiquement vos autres appareils.
      </p>
      <button
        type="button"
        className="btn btn-outline btn-sm"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          try {
            await onSignOutEverywhere();
          } finally {
            setPending(false);
          }
        }}
      >
        {pending ? 'Déconnexion…' : 'Déconnecter tous mes appareils'}
      </button>
    </div>
  );
}

export function SettingsPage() {
  const { me, refresh, applyMe, logout } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab') as TabKey | null;
  const tab: TabKey = tabs.some((item) => item.key === requestedTab) ? (requestedTab as TabKey) : 'profil';

  const [config, setConfig] = useState<AppConfig | null>(null);
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [photoToDelete, setPhotoToDelete] = useState<string | null>(null);
  const [photoToReplace, setPhotoToReplace] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<Profile[]>([]);
  const [billing, setBilling] = useState<BillingResponse | null>(null);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [downgradeOpen, setDowngradeOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deletePending, setDeletePending] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  const [passwordError, setPasswordError] = useState('');
  const [passwordPending, setPasswordPending] = useState(false);

  const [prefs, setPrefs] = useState({ ageMin: 22, ageMax: 45, countries: [] as string[] });
  const [prefsSaving, setPrefsSaving] = useState(false);

  const profile = me?.profile;
  const user = me?.user;
  const isPlatinum = user?.plan === 'platinum';

  useEffect(() => {
    api.config().then(setConfig).catch(() => undefined);
    api.blocks().then((response) => setBlocks(response.items)).catch(() => undefined);
    api.billing().then(setBilling).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (profile && !form) setForm(formFromProfile(profile));
  }, [profile, form]);

  useEffect(() => {
    if (!profile) return;
    setPrefs({
      ageMin: profile.prefAgeMin ?? 22,
      ageMax: profile.prefAgeMax ?? 45,
      countries: profile.prefCountries ?? [],
    });
  }, [profile?.id]);

  const setTab = (key: TabKey) => {
    setSearchParams(key === 'profil' ? {} : { tab: key }, { replace: true });
  };

  const setField = <K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) =>
    setForm((current) => (current ? { ...current, [key]: value } : current));

  const toggleList = (key: 'languages' | 'interests', value: string, max: number) => {
    setForm((current) => {
      if (!current) return current;
      const list = current[key];
      if (list.includes(value)) return { ...current, [key]: list.filter((item) => item !== value) };
      if (list.length >= max) return current;
      return { ...current, [key]: [...list, value] };
    });
  };

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (!form) return;
    if (form.firstName.trim().length < 2) return setFormError('Le prénom doit contenir au moins 2 caractères.');
    if (form.city.trim().length < 2) return setFormError('Indiquez votre ville.');
    setFormError('');
    setSaving(true);
    try {
      const response = await api.updateProfile({
        ...form,
        firstName: form.firstName.trim(),
        city: form.city.trim(),
        headline: form.headline.trim(),
        bio: form.bio.trim(),
        profession: form.profession.trim(),
        education: form.education.trim(),
        heightCm: form.heightCm,
      });
      applyMe(response);
      push('success', 'Votre profil a été mis à jour.');
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  };

  const chooseAvatar = async (src: string) => {
    try {
      await api.setAvatar(src);
      const response = await refresh();
      if (response) setForm(formFromProfile(response.profile));
      push('success', 'Photo principale mise à jour.');
    } catch (err) {
      push('error', err instanceof ApiError ? err.message : 'Impossible de définir cette photo.');
    }
  };

  const pickPhoto = (replace?: string) => {
    setPhotoToReplace(replace ?? null);
    fileRef.current?.click();
  };

  const onUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    const replacing = photoToReplace;
    setPhotoToReplace(null);
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      push('error', 'Formats acceptés : PNG, JPEG ou WebP.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      push('error', 'L’image source dépasse 20 Mo.');
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await preparePhoto(file);
      await api.uploadPhoto(dataUrl, replacing ?? undefined);
      await refresh();
      push('success', replacing ? 'Photo remplacée.' : 'Photo ajoutée à votre galerie.');
    } catch (err) {
      push('error', err instanceof ApiError ? err.message : 'Mise à jour de la photo impossible.');
    } finally {
      setUploading(false);
    }
  };

  const confirmDeletePhoto = async () => {
    if (!photoToDelete) return;
    try {
      await api.deletePhoto(photoToDelete);
      await refresh();
      push('success', 'Photo supprimée.');
    } catch (err) {
      push('error', err instanceof ApiError ? err.message : 'Suppression impossible.');
    } finally {
      setPhotoToDelete(null);
    }
  };

  const savePrefs = async () => {
    setPrefsSaving(true);
    try {
      const response = await api.updateProfile({
        prefAgeMin: prefs.ageMin,
        prefAgeMax: prefs.ageMax,
        prefCountries: prefs.countries,
      });
      applyMe(response);
      push('success', 'Vos préférences ont été enregistrées.');
    } catch (err) {
      push('error', err instanceof ApiError ? err.message : 'Enregistrement impossible.');
    } finally {
      setPrefsSaving(false);
    }
  };

  const toggleIncognito = async () => {
    if (!isPlatinum) {
      setUpgradeOpen(true);
      return;
    }
    try {
      const response = await api.setPrivacy(!user?.incognito);
      if (me) applyMe({ ...me, user: { ...me.user, incognito: response.incognito } });
      push('success', response.incognito ? 'Navigation discrète activée.' : 'Navigation discrète désactivée.');
    } catch (err) {
      push('error', err instanceof ApiError ? err.message : 'Action impossible.');
    }
  };

  const toggleNotif = async (key: 'matches' | 'messages' | 'likes' | 'newsletter', value: boolean) => {
    if (!me) return;
    const previous = me.user.notifPrefs || {};
    applyMe({ ...me, user: { ...me.user, notifPrefs: { ...previous, [key]: value } } });
    try {
      await api.setNotificationPrefs({ [key]: value });
    } catch (err) {
      applyMe({ ...me, user: { ...me.user, notifPrefs: previous } });
      push('error', err instanceof ApiError ? err.message : 'Préférence non enregistrée.');
    }
  };

  const unblock = async (id: number) => {
    try {
      await api.unblock(id);
      setBlocks((current) => current.filter((item) => item.id !== id));
      push('success', 'Membre débloqué.');
    } catch {
      push('error', 'Impossible de débloquer ce membre.');
    }
  };

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    setPasswordError('');
    if (!passwords.current) return setPasswordError('Indiquez votre mot de passe actuel.');
    const issue = passwordIssue(passwords.next);
    if (issue) return setPasswordError(`Nouveau mot de passe : ${issue.toLowerCase()}`);
    if (passwords.next !== passwords.confirm) return setPasswordError('Les deux mots de passe ne correspondent pas.');
    setPasswordPending(true);
    try {
      const response = await api.changePassword(passwords.current, passwords.next);
      // Le serveur a révoqué les anciennes sessions : on garde celle-ci avec le nouveau jeton.
      if (response.token) tokenStore.set(response.token);
      setPasswords({ current: '', next: '', confirm: '' });
      push('success', 'Mot de passe modifié. Vos autres appareils ont été déconnectés.');
    } catch (err) {
      setPasswordError(err instanceof ApiError ? err.message : 'Modification impossible.');
    } finally {
      setPasswordPending(false);
    }
  };

  const downgrade = async () => {
    try {
      const response = await api.downgrade();
      applyMe(response);
      setDowngradeOpen(false);
      api.billing().then(setBilling).catch(() => undefined);
      push('success', 'Vous êtes repassé en formule Standard.');
    } catch {
      push('error', 'Action impossible.');
    }
  };

  const deleteAccount = async () => {
    if (deleteConfirm.trim().toUpperCase() !== 'SUPPRIMER' || !deletePassword) return;
    setDeletePending(true);
    setDeleteError('');
    try {
      await api.deleteAccount(deletePassword);
      tokenStore.clear();
      await logout();
      navigate('/', { replace: true });
      push('success', 'Votre compte a été supprimé. Merci d’avoir fait partie de Sankofa.');
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : 'Suppression impossible.');
    } finally {
      setDeletePending(false);
    }
  };

  const signOutEverywhere = async () => {
    await logout({ everywhere: true });
    navigate('/connexion', { replace: true });
    push('success', 'Toutes vos sessions ont été fermées.');
  };

  if (!me || !profile || !user || !form) {
    return <div className="settings-loading">Chargement de vos paramètres…</div>;
  }

  const photos = profile.photos?.length ? profile.photos : [profile.avatar];

  return (
    <div className="settings-page">
      <header className="page-head">
        <div>
          <span className="eyebrow"><UserRound size={14} /> Mon compte</span>
          <h1>Paramètres</h1>
          <p>Gérez votre profil, vos préférences et la sécurité de votre compte.</p>
        </div>
        <div className="settings-user">
          <Avatar src={profile.avatar} name={profile.firstName} size="sm" />
          <div>
            <strong>{profile.firstName}</strong>
            <span>{user.email}</span>
          </div>
          <PlanBadge plan={user.plan} />
        </div>
      </header>

      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Sections des paramètres">
          {tabs.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                className={cx('settings-nav-item', tab === item.key && 'active')}
                onClick={() => setTab(item.key)}
              >
                <Icon size={17} />
                <span>
                  <strong>{item.label}</strong>
                  <em>{item.hint}</em>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="settings-panel">
          {tab === 'profil' && (
            <form onSubmit={saveProfile} className="settings-section">
              <header className="settings-section-head">
                <div>
                  <h2>Mon profil</h2>
                  <p>Votre présentation est visible par les autres membres.</p>
                </div>
                <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                  <Save size={15} /> {saving ? 'Enregistrement…' : 'Enregistrer'}
                </button>
              </header>

              {formError && <div className="form-alert" role="alert">{formError}</div>}

              <div className="settings-profile-top">
                <Avatar src={profile.avatar} name={profile.firstName} size="lg" />
                <div>
                  <strong>{form.firstName || 'Votre prénom'}, {profile.age} ans</strong>
                  <span><MapPin size={13} /> {form.city}, {form.country}</span>
                  {profile.kycVerified ? <KycVerifiedBadge /> : profile.verified && <VerifiedBadge />}
                  <button type="button" className="link-btn" onClick={() => setTab('photos')}>
                    <Images size={13} /> Changer la photo
                  </button>
                </div>
                <div className="settings-email">
                  <Mail size={14} />
                  <span>{user.email}</span>
                  <small>Jamais affiché publiquement</small>
                </div>
              </div>

              <div className="form-grid">
                <label className="field">
                  <span>Prénom</span>
                  <input value={form.firstName} onChange={(event) => setField('firstName', event.target.value)} maxLength={40} />
                </label>
                <label className="field">
                  <span>Genre</span>
                  <select value={form.gender} onChange={(event) => setField('gender', event.target.value)}>
                    {(config?.genders || ['Femme', 'Homme', 'Non-binaire']).map((gender) => (
                      <option key={gender} value={gender}>{gender}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Je recherche</span>
                  <select value={form.seeking} onChange={(event) => setField('seeking', event.target.value)}>
                    {(config?.seeking || ['Femmes', 'Hommes', 'Tout le monde']).map((seeking) => (
                      <option key={seeking} value={seeking}>{seeking}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Ville</span>
                  <input value={form.city} onChange={(event) => setField('city', event.target.value)} maxLength={60} />
                </label>
                <label className="field">
                  <span>Pays de résidence</span>
                  <select value={form.country} onChange={(event) => setField('country', event.target.value)}>
                    {(config?.countries || [form.country]).map((country) => (
                      <option key={country} value={country}>{country}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Pays d’origine</span>
                  <select value={form.originCountry} onChange={(event) => setField('originCountry', event.target.value)}>
                    <option value="">Non précisé</option>
                    {(config?.countries || [form.country]).map((country) => (
                      <option key={country} value={country}>{country}</option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="field">
                <span>Phrase d’accroche</span>
                <input value={form.headline} onChange={(event) => setField('headline', event.target.value)} maxLength={120} />
              </label>

              <label className="field">
                <span>Présentation</span>
                <textarea value={form.bio} onChange={(event) => setField('bio', event.target.value)} rows={5} maxLength={1500} />
                <small className="field-note">{form.bio.length}/1500 caractères</small>
              </label>

              <div className="form-grid">
                <label className="field">
                  <span>Profession</span>
                  <input value={form.profession} onChange={(event) => setField('profession', event.target.value)} maxLength={80} />
                </label>
                <label className="field">
                  <span>Études</span>
                  <input value={form.education} onChange={(event) => setField('education', event.target.value)} maxLength={80} />
                </label>
                <label className="field">
                  <span>Taille</span>
                  <select value={form.heightCm} onChange={(event) => setField('heightCm', Number(event.target.value))}>
                    {heightOptions.map((height) => (
                      <option key={height} value={height}>{height} cm</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Religion</span>
                  <select value={form.religion} onChange={(event) => setField('religion', event.target.value)}>
                    <option value="">Non précisé</option>
                    {religions.map((religion) => <option key={religion} value={religion}>{religion}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Enfants</span>
                  <select value={form.children} onChange={(event) => setField('children', event.target.value)}>
                    <option value="">Non précisé</option>
                    {childrenOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Tabac</span>
                  <select value={form.smoking} onChange={(event) => setField('smoking', event.target.value)}>
                    <option value="">Non précisé</option>
                    {smokingOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Alcool</span>
                  <select value={form.drinking} onChange={(event) => setField('drinking', event.target.value)}>
                    <option value="">Non précisé</option>
                    {drinkingOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Projet de relation</span>
                  <select value={form.relationshipGoal} onChange={(event) => setField('relationshipGoal', event.target.value)}>
                    {(config?.goals || [form.relationshipGoal]).map((goal) => (
                      <option key={goal} value={goal}>{goal}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="field">
                <span>Langues <small>({form.languages.length}/6)</small></span>
                <div className="chip-grid">
                  {(config?.languages || form.languages).map((language) => (
                    <button
                      key={language}
                      type="button"
                      className={cx('chip', form.languages.includes(language) && 'selected')}
                      onClick={() => toggleList('languages', language, 6)}
                    >
                      {language}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <span>Centres d’intérêt <small>({form.interests.length}/10)</small></span>
                <div className="chip-grid">
                  {(config?.interests || form.interests).map((interest) => (
                    <button
                      key={interest}
                      type="button"
                      className={cx('chip', form.interests.includes(interest) && 'selected')}
                      onClick={() => toggleList('interests', interest, 10)}
                    >
                      {interest}
                    </button>
                  ))}
                </div>
              </div>

              <div className="settings-actions">
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  <Save size={16} /> {saving ? 'Enregistrement…' : 'Enregistrer les modifications'}
                </button>
              </div>
            </form>
          )}

          {tab === 'photos' && (
            <section className="settings-section">
              <header className="settings-section-head">
                <div>
                  <h2>Photos</h2>
                  <p>Jusqu’à 3 photos. La première est votre photo principale.</p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => pickPhoto()}
                  disabled={uploading || photos.length >= MAX_GALLERY_PHOTOS}
                >
                  <ImagePlus size={15} /> {uploading ? 'Ajout…' : 'Ajouter une photo'}
                </button>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={onUpload} />
              </header>

              <div className="photo-grid">
                {photos.map((photo) => (
                  <div key={photo} className={cx('photo-tile', photo === profile.avatar && 'is-primary')}>
                    <img src={photo} alt="Photo de profil" />
                    {photo === profile.avatar && <span className="photo-primary"><Check size={12} /> Principale</span>}
                    <div className="photo-actions">
                      {photo !== profile.avatar && (
                        <button type="button" className="photo-btn" onClick={() => chooseAvatar(photo)}>
                          <Star size={14} /> Principale
                        </button>
                      )}
                      <button
                        type="button"
                        className="photo-btn"
                        onClick={() => pickPhoto(photo)}
                        disabled={uploading}
                        aria-label="Remplacer la photo"
                      >
                        <RefreshCw size={14} />
                      </button>
                      <button
                        type="button"
                        className="photo-btn danger"
                        onClick={() => setPhotoToDelete(photo)}
                        aria-label="Supprimer la photo"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
                {photos.length < MAX_GALLERY_PHOTOS && (
                  <button type="button" className="photo-add" onClick={() => pickPhoto()} disabled={uploading}>
                    <ImagePlus size={22} />
                    <span>{uploading ? 'Ajout en cours…' : 'Ajouter une photo'}</span>
                    <em>PNG, JPEG ou WebP · 20 Mo max</em>
                  </button>
                )}
              </div>

              <div className="settings-subsection">
                <h3>Avatars illustrés</h3>
                <p>Envie de changer d’ambiance ? Choisissez un portrait illustré comme photo principale.</p>
                <div className="avatar-picker avatar-picker-sm">
                  {defaultAvatarGallery(profile.gender).map((src) => (
                    <button
                      key={src}
                      type="button"
                      className={cx('avatar-option', profile.avatar === src && 'selected')}
                      onClick={() => chooseAvatar(src)}
                      aria-label="Choisir cet avatar"
                    >
                      <img src={src} alt="" />
                      {profile.avatar === src && <span className="avatar-check"><Check size={13} /></span>}
                    </button>
                  ))}
                </div>
              </div>

              <p className="settings-note">
                <ShieldCheck size={15} /> Les photos uploadées sont enregistrées dans votre profil pour cette démonstration et ne
                sont pas modérées par une équipe réelle.
              </p>
            </section>
          )}

          {tab === 'preferences' && (
            <section className="settings-section">
              <header className="settings-section-head">
                <div>
                  <h2>Préférences de rencontre</h2>
                  <p>Ces critères initialisent votre page Découvrir. Vous pouvez les ajuster à tout moment.</p>
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={savePrefs} disabled={prefsSaving}>
                  <Save size={15} /> {prefsSaving ? 'Enregistrement…' : 'Enregistrer'}
                </button>
              </header>

              <div className="settings-pref-summary">
                <div><strong>{profile.seeking}</strong><span>Personnes recherchées</span></div>
                <div><strong>{prefs.ageMin} – {prefs.ageMax} ans</strong><span>Tranche d’âge</span></div>
                <div><strong>{prefs.countries.length || 'Tous'}</strong><span>Pays sélectionnés</span></div>
              </div>

              <div className="field">
                <span>Tranche d’âge</span>
                <div className="range-row">
                  <label className="field">
                    <span>De {prefs.ageMin} ans</span>
                    <input
                      type="range"
                      min={18}
                      max={80}
                      value={prefs.ageMin}
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        setPrefs((current) => ({ ...current, ageMin: value, ageMax: Math.max(value + 1, current.ageMax) }));
                      }}
                    />
                  </label>
                  <label className="field">
                    <span>À {prefs.ageMax} ans</span>
                    <input
                      type="range"
                      min={19}
                      max={99}
                      value={prefs.ageMax}
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        setPrefs((current) => ({ ...current, ageMax: value, ageMin: Math.min(value - 1, current.ageMin) }));
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="field">
                <span>Pays où chercher <small>({prefs.countries.length}/12)</small></span>
                <p className="field-help">Aucun pays sélectionné = recherche mondiale.</p>
                <div className="chip-grid chip-grid-scroll">
                  {(config?.countries || []).map((country) => (
                    <button
                      key={country}
                      type="button"
                      className={cx('chip', prefs.countries.includes(country) && 'selected')}
                      onClick={() =>
                        setPrefs((current) => {
                          const exists = current.countries.includes(country);
                          if (exists) return { ...current, countries: current.countries.filter((item) => item !== country) };
                          if (current.countries.length >= 12) return current;
                          return { ...current, countries: [...current.countries, country] };
                        })
                      }
                    >
                      {country}
                    </button>
                  ))}
                </div>
              </div>

              <div className="settings-actions">
                <button type="button" className="btn btn-outline" onClick={() => setPrefs({ ageMin: 18, ageMax: 99, countries: [] })}>
                  Réinitialiser
                </button>
                <button type="button" className="btn btn-primary" onClick={savePrefs} disabled={prefsSaving}>
                  <Save size={16} /> Enregistrer les préférences
                </button>
              </div>
            </section>
          )}

          {tab === 'confidentialite' && (
            <section className="settings-section">
              <header className="settings-section-head">
                <div>
                  <h2>Confidentialité & notifications</h2>
                  <p>Choisissez votre visibilité et les alertes que vous recevez.</p>
                </div>
              </header>

              <div className="settings-subsection">
                <h3><LockKeyhole size={17} /> Navigation discrète</h3>
                <p>Masquez votre statut en ligne et votre passage dans les suggestions.</p>
                <label className="switch-row">
                  <span>
                    <Eye size={15} /> Mode incognito {!isPlatinum && <span className="lock-inline"><LockKeyhole size={11} /> Platinum</span>}
                  </span>
                  <input type="checkbox" checked={!!user.incognito} onChange={toggleIncognito} />
                  <span className="switch" />
                </label>
                {!isPlatinum && (
                  <button type="button" className="link-btn" onClick={() => setUpgradeOpen(true)}>
                    <Crown size={13} /> Débloquer avec Platinum
                  </button>
                )}
              </div>

              <div className="settings-subsection">
                <h3><Bell size={17} /> Notifications</h3>
                <div className="switch-list">
                  {[
                    { key: 'matches' as const, label: 'Nouveaux matchs', text: 'Soyez alerté quand quelqu’un vous liké en retour.' },
                    { key: 'messages' as const, label: 'Nouveaux messages', text: 'Recevez une alerte à chaque message reçu.' },
                    { key: 'likes' as const, label: 'Likes et coups de cœur', text: 'Sachez quand un membre s’intéresse à vous.' },
                    { key: 'newsletter' as const, label: 'Conseils et actualités', text: 'Nos idées de rendez-vous et histoires de la communauté.' },
                  ].map((item) => (
                    <label key={item.key} className="switch-row switch-row-text">
                      <span>
                        <strong>{item.label}</strong>
                        <em>{item.text}</em>
                      </span>
                      <input
                        type="checkbox"
                        checked={user.notifPrefs?.[item.key] !== false}
                        onChange={(event) => toggleNotif(item.key, event.target.checked)}
                      />
                      <span className="switch" />
                    </label>
                  ))}
                </div>
              </div>

              <div className="settings-subsection">
                <h3><ShieldCheck size={17} /> Visibilité de votre profil</h3>
                <div className="privacy-facts">
                  <div><CheckCheck size={15} /><span>Votre e-mail <strong>{user.email}</strong> n’est jamais affiché.</span></div>
                  <div><CheckCheck size={15} /><span>Vos préférences de rencontre restent privées.</span></div>
                  <div><CheckCheck size={15} /><span>Vous pouvez bloquer un membre à tout moment.</span></div>
                </div>
              </div>
            </section>
          )}

          {tab === 'verification' && (
            <KycPanel countries={config?.countries ?? []} profile={profile} />
          )}

          {tab === 'securite' && (
            <section className="settings-section">
              <header className="settings-section-head">
                <div>
                  <h2>Sécurité</h2>
                  <p>Protégez votre compte et gérez les membres bloqués.</p>
                </div>
              </header>

              <form onSubmit={changePassword} className="settings-subsection">
                <h3><KeyRound size={17} /> Changer de mot de passe</h3>
                {passwordError && <div className="form-alert" role="alert">{passwordError}</div>}
                <div className="form-grid">
                  <label className="field field-full">
                    <span>Mot de passe actuel</span>
                    <span className="field-input">
                      <LockKeyhole size={16} />
                      <input
                        type="password"
                        value={passwords.current}
                        onChange={(event) => setPasswords((current) => ({ ...current, current: event.target.value }))}
                        autoComplete="current-password"
                      />
                    </span>
                  </label>
                  <label className="field">
                    <span>Nouveau mot de passe</span>
                    <input
                      type="password"
                      value={passwords.next}
                      onChange={(event) => setPasswords((current) => ({ ...current, next: event.target.value }))}
                      autoComplete="new-password"
                      aria-describedby="settings-pw-strength"
                      maxLength={72}
                    />
                    <PasswordStrength password={passwords.next} id="settings-pw-strength" />
                  </label>
                  <label className="field">
                    <span>Confirmer</span>
                    <input
                      type="password"
                      value={passwords.confirm}
                      onChange={(event) => setPasswords((current) => ({ ...current, confirm: event.target.value }))}
                      autoComplete="new-password"
                    />
                  </label>
                </div>
                <button type="submit" className="btn btn-dark btn-sm" disabled={passwordPending}>
                  {passwordPending ? 'Modification…' : 'Mettre à jour le mot de passe'}
                </button>
              </form>

              <div className="settings-subsection">
                <h3><Ban size={17} /> Membres bloqués <small>({blocks.length})</small></h3>
                {blocks.length === 0 ? (
                  <p className="muted">Vous n’avez bloqué aucun membre.</p>
                ) : (
                  <ul className="block-list">
                    {blocks.map((item) => (
                      <li key={item.id}>
                        <Avatar src={item.avatar} name={item.firstName} size="sm" />
                        <div>
                          <strong>{item.firstName}, {item.age}</strong>
                          <span>{item.city}, {item.country}</span>
                        </div>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => unblock(item.id)}>
                          Débloquer
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <SessionsCard onSignOutEverywhere={signOutEverywhere} />

              <div className="settings-subsection danger-zone">
                <h3><Trash2 size={17} /> Supprimer mon compte</h3>
                <p>
                  Cette action supprime définitivement votre profil, vos matchs, vos conversations et vos photos.
                  Elle est irréversible.
                </p>
                <button type="button" className="btn btn-danger btn-sm" onClick={() => setDeleteOpen(true)}>
                  Supprimer mon compte
                </button>
              </div>
            </section>
          )}

          {tab === 'abonnement' && (
            <section className="settings-section">
              <header className="settings-section-head">
                <div>
                  <h2>Abonnement</h2>
                  <p>Votre formule et vos paiements Mobile Money.</p>
                </div>
                <Link to="/tarifs" className="btn btn-gold btn-sm"><Crown size={15} /> Voir les offres</Link>
              </header>

              <div className="subscription-card">
                <span className={`plan-icon ${user.plan === 'free' ? 'standard' : user.plan}`}>
                  {user.plan === 'platinum' ? <Crown size={20} /> : <Star size={20} />}
                </span>
                <div className="subscription-info">
                  <span className="subscription-kicker">Formule actuelle</span>
                  <strong>{planLabel(user.plan)}</strong>
                  <span>
                    {user.plan === 'free'
                      ? 'Vous utilisez les fonctionnalités gratuites de Sankofa.'
                      : user.planExpires
                        ? `Active jusqu’au ${formatDate(user.planExpires)}.`
                        : 'Abonnement premium actif.'}
                  </span>
                </div>
                {user.plan !== 'free' && (
                  <span className="subscription-renew-note">
                    <Smartphone size={15} /> Paiement Mobile Money · sans reconduction automatique
                  </span>
                )}
              </div>

              {user.plan === 'free' ? (
                <div className="subscription-upsell">
                  <Crown size={22} />
                  <div>
                    <strong>Débloquez les likes reçus et la messagerie illimitée.</strong>
                    <span>Gold dès 2 $/mois (1 500 FCFA), payable par Mobile Money. Sans engagement.</span>
                  </div>
                  <a href="/tarifs" className="btn btn-gold">Découvrir Gold</a>
                </div>
              ) : (
                <div className="subscription-actions">
                  <a href="/tarifs" className="btn btn-outline">Changer de formule</a>
                  <button type="button" className="btn btn-ghost" onClick={() => setDowngradeOpen(true)}>
                    Revenir à la formule Standard
                  </button>
                </div>
              )}

              <div className="settings-subsection">
                <h3>Historique de facturation</h3>
                {!billing || billing.history.length === 0 ? (
                  <p className="muted">Aucun paiement Mobile Money pour le moment.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead><tr><th>Date</th><th>Formule</th><th>Durée</th><th>Montant</th><th>Statut</th></tr></thead>
                      <tbody>
                        {billing.history.map((record) => {
                          const displayed =
                            record.providerAmount != null && record.providerCurrency
                              ? formatMoney(record.providerAmount, record.providerCurrency)
                              : formatMoney(record.amount, record.currency);
                          return (
                            <tr key={record.id}>
                              <td>{formatDate(record.createdAt)}</td>
                              <td>{planLabel(record.plan)}</td>
                              <td>{record.months} mois</td>
                              <td>{displayed}</td>
                              <td>
                                <span className={billingStatusClass(record.status)}>
                                  {BILLING_STATUS_LABELS[record.status] ?? record.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <p className="settings-note">
                <ShieldCheck size={15} /> Paiements sécurisés via SebPay Mobile Money. Aucune donnée de carte bancaire
                n’est collectée.
              </p>
            </section>
          )}
        </div>
      </div>

      <UpgradeDialog open={upgradeOpen} context="incognito" onClose={() => setUpgradeOpen(false)} />

      <Modal open={!!photoToDelete} onClose={() => setPhotoToDelete(null)} size="sm">
        <h2>Supprimer cette photo ?</h2>
        <p className="modal-text">Si c’était votre photo principale, elle sera remplacée automatiquement.</p>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setPhotoToDelete(null)}>Annuler</button>
          <button type="button" className="btn btn-danger" onClick={confirmDeletePhoto}><Trash2 size={15} /> Supprimer</button>
        </div>
      </Modal>

      <Modal open={downgradeOpen} onClose={() => setDowngradeOpen(false)} size="sm">
        <h2>Revenir à Standard ?</h2>
        <p className="modal-text">
          Vous perdrez immédiatement l’accès aux likes reçus, à la messagerie illimitée et aux filtres avancés.
          Cette action n’entraîne aucun remboursement.
        </p>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setDowngradeOpen(false)}>Annuler</button>
          <button type="button" className="btn btn-danger" onClick={downgrade}>Confirmer</button>
        </div>
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => {
          if (deletePending) return;
          setDeleteOpen(false);
          setDeletePassword('');
          setDeleteConfirm('');
          setDeleteError('');
        }}
        size="sm"
      >
        <h2>Supprimer définitivement mon compte</h2>
        <p className="modal-text">
          Toutes vos données seront effacées : profil, photos, likes, matchs, conversations et pièces d’identité.
          Cette action est irréversible. Tapez <strong>SUPPRIMER</strong> et confirmez avec votre mot de passe.
        </p>
        {deleteError && <div className="form-alert" role="alert">{deleteError}</div>}
        <label className="field">
          <span>Confirmation</span>
          <input
            value={deleteConfirm}
            onChange={(event) => setDeleteConfirm(event.target.value)}
            placeholder="SUPPRIMER"
            autoComplete="off"
          />
        </label>
        <label className="field">
          <span>Mot de passe</span>
          <input
            type="password"
            value={deletePassword}
            onChange={(event) => setDeletePassword(event.target.value)}
            autoComplete="current-password"
          />
        </label>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setDeleteOpen(false)} disabled={deletePending}>
            Annuler
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={deleteAccount}
            disabled={deletePending || !deletePassword || deleteConfirm.trim().toUpperCase() !== 'SUPPRIMER'}
          >
            <Trash2 size={15} /> {deletePending ? 'Suppression…' : 'Supprimer mon compte'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
