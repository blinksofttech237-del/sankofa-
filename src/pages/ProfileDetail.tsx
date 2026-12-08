import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Flag,
  GraduationCap,
  Heart,
  Languages,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Eye,
  Images,
  Pencil,
  Ruler,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, ApiError } from '../lib/api';
import type { Profile } from '../lib/types';
import { cx, lastActiveLabel, planLabel } from '../lib/utils';
import { CompatRing, KycVerifiedBadge, PlanBadge, VerifiedBadge } from '../components/Badges';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { MatchModal } from '../components/MatchModal';
import { UpgradeDialog } from '../components/UpgradeDialog';

const reportReasons = [
  'Faux profil ou usurpation d’identité',
  'Harcèlement ou messages insistants',
  'Demande d’argent ou tentative d’arnaque',
  'Contenu choquant ou explicite',
  'Discours haineux ou discriminatoire',
  'Autre comportement inapproprié',
];

export function ProfileDetailPage() {
  const { id } = useParams();
  const profileId = Number(id);
  const navigate = useNavigate();
  const { me, refresh } = useAuth();
  const { push } = useToast();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [photoIndex, setPhotoIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [upgrade, setUpgrade] = useState<'super' | 'messaging' | null>(null);
  const [matchInfo, setMatchInfo] = useState<{ profile: Profile; conversationId: number | null } | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setPhotoIndex(0);
    api
      .profile(profileId)
      .then((response) => {
        if (active) setProfile(response.profile);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : 'Profil introuvable.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profileId]);

  const photos = profile ? (profile.photos.length ? profile.photos : [profile.avatar]) : [];

  const handleLike = async (kind: 'like' | 'super' = 'like') => {
    if (!profile) return;
    setBusy(true);
    try {
      const response = await api.like(profile.id, kind);
      setProfile((current) =>
        current
          ? {
              ...current,
              likedByMe: kind,
              matched: current.matched || response.matchedNow,
              conversationId: response.conversationId ?? current.conversationId,
            }
          : current,
      );
      if (response.matchedNow) {
        setMatchInfo({ profile, conversationId: response.conversationId });
      } else {
        push('success', kind === 'super' ? 'Votre coup de cœur est parti !' : `Like envoyé à ${profile.firstName}.`);
      }
      refresh();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PREMIUM_REQUIRED') setUpgrade('super');
      else if (err instanceof ApiError && err.code === 'LIKE_LIMIT') push('error', err.message);
      else push('error', err instanceof ApiError ? err.message : 'Action impossible.');
    } finally {
      setBusy(false);
    }
  };

  const handleMessage = async () => {
    if (!profile) return;
    if (profile.conversationId) {
      navigate(`/messages/${profile.conversationId}`);
      return;
    }
    setBusy(true);
    try {
      const response = await api.startConversation(profile.id);
      navigate(`/messages/${response.conversationId}`);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PREMIUM_REQUIRED') setUpgrade('messaging');
      else push('error', err instanceof ApiError ? err.message : 'Messagerie indisponible.');
    } finally {
      setBusy(false);
    }
  };

  const handlePass = async () => {
    if (!profile) return;
    setBusy(true);
    try {
      await api.pass(profile.id);
      push('info', `${profile.firstName} a été passé.`);
      navigate('/decouvrir');
    } catch {
      push('error', 'Action impossible.');
    } finally {
      setBusy(false);
    }
  };

  const handleBlock = async () => {
    if (!profile) return;
    try {
      await api.block(profile.id);
      push('success', `${profile.firstName} est bloqué. Vous ne verrez plus son profil.`);
      setBlockOpen(false);
      navigate('/decouvrir');
    } catch {
      push('error', 'Impossible de bloquer ce membre.');
    }
  };

  if (loading) {
    return (
      <div className="detail-loading" aria-busy="true">
        <span className="skeleton-media" />
        <div>
          <span className="skeleton-line" />
          <span className="skeleton-line short" />
          <span className="skeleton-line" />
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <EmptyState
        icon={X}
        title="Profil introuvable"
        text={error || 'Ce profil n’existe pas ou n’est plus accessible.'}
        action={{ label: 'Retour aux découvertes', to: '/decouvrir' }}
      />
    );
  }

  const reasons: string[] = [];
  if (profile.sharedInterests?.length) {
    reasons.push(`${profile.sharedInterests.length} centre${profile.sharedInterests.length > 1 ? 's' : ''} d’intérêt commun${profile.sharedInterests.length > 1 ? 's' : ''} : ${profile.sharedInterests.join(', ')}`);
  }
  if (profile.sharedLanguages?.length) {
    reasons.push(`Vous parlez ${profile.sharedLanguages.join(' et ')}`);
  }
  if (me?.profile.relationshipGoal && profile.relationshipGoal === me.profile.relationshipGoal) {
    reasons.push(`Même projet de relation : ${profile.relationshipGoal.toLowerCase()}`);
  }
  if (me?.profile.originCountry && profile.originCountry === me.profile.originCountry) {
    reasons.push(`Même pays d’origine : ${profile.originCountry}`);
  }
  if (!reasons.length) reasons.push('Un profil à découvrir, au-delà des critères.');

  // Sur son propre profil : aperçu « tel que les autres le voient », sans actions de rencontre.
  const isOwn = !!me && me.profile.id === profile.id;

  const detailRows = [
    { icon: Briefcase, label: 'Profession', value: profile.profession },
    { icon: GraduationCap, label: 'Études', value: profile.education },
    { icon: Ruler, label: 'Taille', value: profile.heightCm ? `${profile.heightCm} cm` : '' },
    { icon: Languages, label: 'Langues', value: profile.languages.join(', ') },
    { icon: MapPin, label: 'Origine', value: profile.originCountry },
    { icon: Heart, label: 'Enfants', value: profile.children },
    { icon: Sparkles, label: 'Religion', value: profile.religion },
  ].filter((row) => row.value);

  return (
    <div className="detail-page">
      <div className="detail-top">
        <Link to="/decouvrir" className="back-link"><ArrowLeft size={16} /> Découvrir</Link>
        <div className="detail-top-actions">
          <span className="detail-activity">
            {profile.online ? <><span className="online-dot" /> En ligne</> : lastActiveLabel(profile)}
          </span>
          {!isOwn && (
            <details className="detail-menu">
              <summary aria-label="Plus d’options"><MoreHorizontal size={18} /></summary>
              <div className="detail-menu-pop">
                <button type="button" onClick={() => setReportOpen(true)}><Flag size={15} /> Signaler ce profil</button>
                <button type="button" onClick={() => setBlockOpen(true)}><Ban size={15} /> Bloquer ce membre</button>
              </div>
            </details>
          )}
        </div>
      </div>

      <div className="detail-grid">
        <div className="detail-gallery">
          <div className="detail-photo">
            <img src={photos[photoIndex]} alt={`${profile.firstName} — photo ${photoIndex + 1}`} />
            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  className="photo-nav prev"
                  onClick={() => setPhotoIndex((index) => (index - 1 + photos.length) % photos.length)}
                  aria-label="Photo précédente"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  className="photo-nav next"
                  onClick={() => setPhotoIndex((index) => (index + 1) % photos.length)}
                  aria-label="Photo suivante"
                >
                  <ChevronRight size={18} />
                </button>
              </>
            )}
            <div className="detail-photo-badges">
              {profile.kycVerified ? <KycVerifiedBadge /> : profile.verified && <VerifiedBadge />}
              <PlanBadge plan={profile.plan} />
            </div>
          </div>
          {photos.length > 1 && (
            <div className="detail-thumbs">
              {photos.map((photo, index) => (
                <button
                  key={photo}
                  type="button"
                  className={cx('detail-thumb', index === photoIndex && 'active')}
                  onClick={() => setPhotoIndex(index)}
                  aria-label={`Voir la photo ${index + 1}`}
                >
                  <img src={photo} alt="" />
                </button>
              ))}
            </div>
          )}

          <section className="detail-card detail-about">
            <h2>À propos de {profile.firstName}</h2>
            <p>{profile.bio || 'Ce membre n’a pas encore écrit sa présentation.'}</p>
            {detailRows.length > 0 && (
              <div className="detail-facts">
                {detailRows.map((row) => {
                  const Icon = row.icon;
                  return (
                    <div key={row.label} className="detail-fact">
                      <Icon size={16} />
                      <div>
                        <span>{row.label}</span>
                        <strong>{row.value}</strong>
                      </div>
                    </div>
                  );
                })}
                <div className="detail-fact">
                  <MapPin size={16} />
                  <div>
                    <span>Résidence</span>
                    <strong>{profile.city}, {profile.country}</strong>
                  </div>
                </div>
              </div>
            )}
          </section>

          <section className="detail-card">
            <h2>Centres d’intérêt</h2>
            <div className="detail-interests">
              {profile.interests.length === 0 && <p className="muted">Aucun centre d’intérêt renseigné.</p>}
              {profile.interests.map((interest) => (
                <span
                  key={interest}
                  className={cx('tag tag-lg', profile.sharedInterests?.includes(interest) && 'tag-shared')}
                >
                  {interest}
                  {profile.sharedInterests?.includes(interest) && <Heart size={12} fill="currentColor" />}
                </span>
              ))}
            </div>
          </section>

          <section className="detail-card detail-safety">
            <ShieldCheck size={18} />
            <div>
              <strong>Rencontrez en toute sérénité</strong>
              <p>
                Ne partagez jamais d’informations bancaires. Privilégiez un premier rendez-vous dans un lieu public.
                Vous pouvez signaler ou bloquer ce profil à tout moment.
              </p>
            </div>
          </section>
        </div>

        <aside className="detail-side">
          <div className="detail-headline">
            <div className="detail-name-row">
              <h1>{profile.firstName}, {profile.age}</h1>
              {profile.kycVerified ? (
                <ShieldCheck size={22} className="detail-verified detail-kyc" />
              ) : (
                profile.verified && <BadgeCheck size={22} className="detail-verified" />
              )}
            </div>
            <p className="detail-location"><MapPin size={15} /> {profile.city}, {profile.country}</p>
            {profile.headline && <p className="detail-tagline">« {profile.headline} »</p>}
            <div className="detail-meta">
              <span>{planLabel(profile.plan)}</span>
              <span>{profile.relationshipGoal}</span>
              {profile.age ? <span>{profile.age} ans</span> : null}
            </div>
          </div>

          {isOwn ? (
            <div className="own-profile-card">
              <span className="own-profile-icon"><Eye size={20} /></span>
              <div>
                <strong>Votre profil, tel que les autres membres le voient</strong>
                <span>Un profil complet avec plusieurs photos reçoit beaucoup plus de likes.</span>
              </div>
              <div className="own-profile-actions">
                <Link to="/parametres?tab=profil" className="btn btn-primary btn-block">
                  <Pencil size={16} /> Modifier mon profil
                </Link>
                <Link to="/parametres?tab=photos" className="btn btn-outline btn-block">
                  <Images size={16} /> Gérer mes photos
                </Link>
              </div>
            </div>
          ) : (<>
          <div className="compat-card">
            <CompatRing value={profile.compatibility ?? 0} size={76} />
            <div>
              <strong>Affinité avec vous</strong>
              <span>Calculée sur vos profils, vos envies et vos origines.</span>
            </div>
          </div>

          <div className="detail-reasons">
            <h3>Ce qui vous rapproche</h3>
            <ul>
              {reasons.map((reason) => (
                <li key={reason}><Sparkles size={14} /> {reason}</li>
              ))}
            </ul>
          </div>

          {profile.matched && (
            <div className="match-banner">
              <Heart size={16} fill="currentColor" />
              Vous vous êtes déjà plu — la conversation vous attend.
            </div>
          )}

          <div className="detail-actions">
            <button type="button" className="btn btn-primary btn-block" onClick={handleMessage} disabled={busy}>
              <MessageCircle size={17} /> {profile.matched ? 'Envoyer un message' : 'Écrire un message'}
            </button>
            <div className="detail-action-row">
              <button
                type="button"
                className={cx('btn btn-like', profile.likedByMe && 'is-active')}
                onClick={() => handleLike('like')}
                disabled={busy || !!profile.likedByMe}
              >
                <Heart size={17} fill={profile.likedByMe ? 'currentColor' : 'none'} />
                {profile.likedByMe ? 'Liké' : 'J’aime'}
              </button>
              <button type="button" className="btn btn-super" onClick={() => handleLike('super')} disabled={busy}>
                <Star size={17} /> Coup de cœur
              </button>
              <button type="button" className="btn btn-icon btn-ghost" onClick={handlePass} disabled={busy} aria-label="Passer ce profil">
                <X size={18} />
              </button>
            </div>
          </div>

          </>)}

          {!isOwn && (
            <p className="detail-disclaimer">
              Profil de démonstration. Les informations affichées sont fictives.
            </p>
          )}
        </aside>
      </div>

      <MatchModal
        open={!!matchInfo}
        profile={matchInfo?.profile ?? null}
        me={me?.profile ?? null}
        conversationId={matchInfo?.conversationId ?? null}
        onClose={() => setMatchInfo(null)}
      />

      <UpgradeDialog open={!!upgrade} context={upgrade ?? 'generic'} onClose={() => setUpgrade(null)} />

      <ReportModal
        open={reportOpen}
        profile={profile}
        onClose={() => setReportOpen(false)}
        onSubmitted={() => {
          setReportOpen(false);
          push('success', 'Votre signalement a été enregistré. Merci de contribuer à la sécurité de la communauté.');
        }}
      />

      <Modal open={blockOpen} onClose={() => setBlockOpen(false)} size="sm">
        <h2>Bloquer {profile.firstName} ?</h2>
        <p className="modal-text">
          Vous ne verrez plus son profil et il ne pourra plus vous contacter. Vous pourrez débloquer ce membre depuis
          vos paramètres.
        </p>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setBlockOpen(false)}>Annuler</button>
          <button type="button" className="btn btn-danger" onClick={handleBlock}><Ban size={16} /> Bloquer</button>
        </div>
      </Modal>
    </div>
  );
}

interface ReportModalProps {
  open: boolean;
  profile: Profile;
  onClose: () => void;
  onSubmitted: () => void;
}

function ReportModal({ open, profile, onClose, onSubmitted }: ReportModalProps) {
  const [reason, setReason] = useState(reportReasons[0]);
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const submit = async () => {
    setPending(true);
    setError('');
    try {
      await api.report(profile.id, reason, details.trim());
      setDetails('');
      onSubmitted();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Signalement impossible.');
    } finally {
      setPending(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} size="sm" title={`Signaler ${profile.firstName}`}>
      <p className="modal-text">
        Dites-nous ce qui ne va pas. Votre signalement est confidentiel et n’est pas communiqué à ce membre.
      </p>
      {error && <div className="form-alert" role="alert">{error}</div>}
      <div className="form-stack">
        <label className="field">
          <span>Motif</span>
          <select value={reason} onChange={(event) => setReason(event.target.value)}>
            {reportReasons.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Précisions <small>(facultatif)</small></span>
          <textarea
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            rows={4}
            maxLength={1000}
            placeholder="Décrivez la situation…"
          />
        </label>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Annuler</button>
          <button type="button" className="btn btn-danger" onClick={submit} disabled={pending}>
            {pending ? 'Envoi…' : 'Envoyer le signalement'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
