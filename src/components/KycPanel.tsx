import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookUser,
  CalendarDays,
  Car,
  CheckCircle2,
  Clock3,
  FileCheck2,
  Globe,
  Hash,
  Hourglass,
  IdCard,
  Loader2,
  LockKeyhole,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserRound,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, ApiError } from '../lib/api';
import type { KycDetail, KycDocType, KycResponse, KycSubmitPayload, Profile } from '../lib/types';
import { ageFromBirthdate, cx, formatDate, formatShortDate } from '../lib/utils';
import { KycVerifiedBadge } from './Badges';
import { Modal } from './Modal';

type DocKind = 'front' | 'back' | 'selfie';
type WizardStep = 0 | 1 | 2 | 3;

const DOC_ICONS: Record<KycDocType, typeof IdCard> = { cni: IdCard, passport: BookUser, license: Car };
const DOC_BLURB: Record<KycDocType, string> = {
  cni: 'Carte nationale d’identité — recto et verso.',
  passport: 'Passeport — page photo uniquement.',
  license: 'Permis de conduire — recto et verso.',
};
const STEP_LABELS = ['Document', 'Identité', 'Photos', 'Confirmation'];
const MAX_BYTES = 8 * 1024 * 1024;
const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp'];

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Lecture du fichier impossible.'));
    reader.readAsDataURL(file);
  });
}

const MAX_KYC_EDGE = 1600;

async function prepareKycImage(file: File): Promise<string> {
  if (file.type === 'image/png' && file.size <= 900 * 1024) return readAsDataUrl(file);
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_KYC_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) {
      bitmap.close();
      return readAsDataUrl(file);
    }
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL('image/jpeg', 0.82);
  } catch {
    return readAsDataUrl(file);
  }
}

interface UploadTileProps {
  label: string;
  hint: string;
  icon: typeof IdCard;
  value: string | null;
  required?: boolean;
  onChange: (dataUrl: string) => void;
  onClear: () => void;
}

function UploadTile({ label, hint, icon: Icon, value, required, onChange, onClear }: UploadTileProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) {
      setError('Format PNG, JPEG ou WebP requis.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('L’image dépasse 8 Mo.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      onChange(await prepareKycImage(file));
    } catch {
      setError('Lecture du fichier impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={cx('kyc-upload', value && 'has-file')}>
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={handleFile} />
      {value ? (
        <div className="kyc-upload-preview">
          <img src={value} alt={label} />
          <button type="button" className="kyc-upload-remove" onClick={onClear} aria-label={`Retirer ${label}`}>
            <X size={15} />
          </button>
          <span className="kyc-upload-done"><CheckCircle2 size={14} /> Ajouté</span>
        </div>
      ) : (
        <button type="button" className="kyc-upload-drop" onClick={() => inputRef.current?.click()} disabled={busy}>
          <span className="kyc-upload-icon">
            {busy ? <Loader2 size={22} className="kyc-spin" /> : <Icon size={22} />}
          </span>
          <strong>{label}{required && <em aria-hidden="true">*</em>}</strong>
          <span className="kyc-upload-hint">{hint}</span>
          <span className="kyc-upload-cta"><Upload size={14} /> Choisir une image</span>
        </button>
      )}
      {error && <span className="kyc-upload-err" role="alert">{error}</span>}
    </div>
  );
}

function DocThumb({ kind, label, onOpen }: { kind: DocKind; label: string; onOpen: (url: string, label: string) => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    api
      .kycFile(kind)
      .then((result) => {
        if (active) {
          objectUrl = result;
          setUrl(result);
        } else {
          URL.revokeObjectURL(result);
        }
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [kind]);

  return (
    <button
      type="button"
      className={cx('kyc-thumb', failed && 'is-failed')}
      onClick={() => url && onOpen(url, label)}
      disabled={!url}
      aria-label={`Agrandir ${label}`}
    >
      {url ? <img src={url} alt={label} /> : failed ? <XCircle size={20} /> : <Loader2 size={20} className="kyc-spin" />}
      <span>{label}</span>
    </button>
  );
}

interface KycPanelProps {
  countries: string[];
  profile: Profile;
}

export function KycPanel({ countries, profile }: KycPanelProps) {
  const { refresh } = useAuth();
  const { push } = useToast();

  const [data, setData] = useState<KycResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [wizard, setWizard] = useState(false);
  const [step, setStep] = useState<WizardStep>(0);
  const [docType, setDocType] = useState<KycDocType | null>(null);
  const [fullName, setFullName] = useState('');
  const [docNumber, setDocNumber] = useState('');
  const [birthdate, setBirthdate] = useState('');
  const [issuingCountry, setIssuingCountry] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [front, setFront] = useState<string | null>(null);
  const [back, setBack] = useState<string | null>(null);
  const [selfie, setSelfie] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelPending, setCancelPending] = useState(false);
  const [lightbox, setLightbox] = useState<{ url: string; label: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setData(await api.kycStatus());
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const today = new Date();
  const maxBirth = isoDate(new Date(today.getFullYear() - 18, today.getMonth(), today.getDate()));
  const minBirth = isoDate(new Date(today.getFullYear() - 120, today.getMonth(), today.getDate()));
  const minExpiry = isoDate(today);

  const startWizard = (detail: KycDetail | null) => {
    setDocType(detail?.docType ?? null);
    setFullName(detail?.fullName ?? '');
    setDocNumber(detail?.docNumber ?? '');
    setBirthdate(detail?.birthdate ?? profile.birthdate ?? '');
    setIssuingCountry(detail?.issuingCountry ?? profile.country ?? '');
    setExpiresAt(detail?.expiresAt ?? '');
    setFront(null);
    setBack(null);
    setSelfie(null);
    setConsent(false);
    setError('');
    setStep(detail ? 1 : 0);
    setWizard(true);
  };

  const backRequired = docType !== 'passport';

  const validateStep = (current: WizardStep): string => {
    if (current === 0) {
      if (!docType) return 'Choisissez le type de document à vérifier.';
      return '';
    }
    if (current === 1) {
      if (fullName.trim().length < 3) return 'Indiquez votre nom complet tel qu’il figure sur le document.';
      if (docNumber.trim().length < 3) return 'Indiquez le numéro du document.';
      if (!birthdate) return 'Indiquez votre date de naissance.';
      const age = ageFromBirthdate(birthdate);
      if (age < 18 || age > 120) return 'Vous devez avoir entre 18 et 120 ans.';
      if (!issuingCountry) return 'Indiquez le pays de délivrance.';
      if (expiresAt && expiresAt < minExpiry) return 'La date d’expiration est déjà passée.';
      return '';
    }
    if (current === 2) {
      if (!front) return 'Ajoutez une photo du recto du document.';
      if (backRequired && !back) return 'Ajoutez une photo du verso du document.';
      if (!selfie) return 'Ajoutez un selfie tenant votre document.';
      return '';
    }
    if (!consent) return 'Vous devez accepter le traitement de vos données pour continuer.';
    return '';
  };

  const goNext = () => {
    const message = validateStep(step);
    if (message) {
      setError(message);
      return;
    }
    setError('');
    setStep((current) => Math.min(3, current + 1) as WizardStep);
  };

  const goBack = () => {
    setError('');
    setStep((current) => Math.max(0, current - 1) as WizardStep);
  };

  const submit = async () => {
    const message = validateStep(3);
    if (message) {
      setError(message);
      return;
    }
    if (!docType || !front || !selfie || (backRequired && !back)) {
      setError('Des documents sont manquants.');
      return;
    }
    setError('');
    setSubmitting(true);
    const payload: KycSubmitPayload = {
      docType,
      fullName: fullName.trim(),
      docNumber: docNumber.trim(),
      birthdate,
      issuingCountry,
      expiresAt: expiresAt || null,
      front,
      back: backRequired ? back : null,
      selfie,
    };
    try {
      const response = await api.submitKyc(payload);
      setData((current) => (
        current ? { ...current, kyc: response.kyc, detail: response.detail, verified: false, kycVerified: false } : current
      ));
      await refresh();
      push('success', 'Demande envoyée. Notre équipe examine votre document.');
      setWizard(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Envoi impossible. Réessayez.');
    } finally {
      setSubmitting(false);
    }
  };

  const cancel = async () => {
    setCancelPending(true);
    try {
      const response = await api.cancelKyc();
      setData((current) => (current ? { ...current, kyc: response.kyc, detail: null } : current));
      await refresh();
      push('success', 'Votre demande de vérification a été annulée.');
      setCancelOpen(false);
    } catch (err) {
      push('error', err instanceof ApiError ? err.message : 'Annulation impossible.');
    } finally {
      setCancelPending(false);
    }
  };

  const openLightbox = (url: string, label: string) => setLightbox({ url, label });

  if (loading) {
    return (
      <section className="settings-section">
        <div className="kyc-loading"><Loader2 size={20} className="kyc-spin" /> Chargement de votre vérification…</div>
      </section>
    );
  }

  if (loadError || !data) {
    return (
      <section className="settings-section">
        <div className="form-alert" role="alert">{loadError || 'Service indisponible.'}</div>
        <button type="button" className="btn btn-outline btn-sm" onClick={load}>Réessayer</button>
      </section>
    );
  }

  const status = data.kyc.status;
  const detail = data.detail;
  const docLabel = data.docTypes.find((option) => option.id === (detail?.docType ?? docType))?.label ?? 'Document';

  const header = (
    <header className="settings-section-head">
      <div>
        <h2>Vérification d’identité</h2>
        <p>Confirmez qui vous êtes pour obtenir le badge vérifié et rassurer vos matchs.</p>
      </div>
      {status === 'approved' && <KycVerifiedBadge />}
    </header>
  );

  if (wizard) {
    const DocIcon = docType ? DOC_ICONS[docType] : IdCard;
    return (
      <section className="settings-section kyc-section">
        {header}

        <ol className="kyc-stepper" aria-label="Étapes de vérification">
          {STEP_LABELS.map((label, index) => (
            <li key={label} className={cx('kyc-step', index === step && 'active', index < step && 'done')}>
              <span className="kyc-step-dot">{index < step ? <CheckCircle2 size={16} /> : index + 1}</span>
              <span className="kyc-step-label">{label}</span>
            </li>
          ))}
        </ol>

        {error && <div className="form-alert" role="alert"><AlertTriangle size={15} /> {error}</div>}

        {step === 0 && (
          <div className="kyc-body">
            <p className="kyc-lead">Quel document souhaitez-vous utiliser ? Il doit être en cours de validité, lisible et à votre nom.</p>
            <div className="kyc-doc-grid">
              {data.docTypes.map((option) => {
                const Icon = DOC_ICONS[option.id];
                return (
                  <button
                    key={option.id}
                    type="button"
                    className={cx('kyc-doc-card', docType === option.id && 'selected')}
                    onClick={() => { setDocType(option.id); setError(''); }}
                    aria-pressed={docType === option.id}
                  >
                    <span className="kyc-doc-icon"><Icon size={26} /></span>
                    <strong>{option.label}</strong>
                    <span>{DOC_BLURB[option.id]}</span>
                    <span className="kyc-doc-check"><CheckCircle2 size={18} /></span>
                  </button>
                );
              })}
            </div>
            <div className="kyc-privacy">
              <LockKeyhole size={16} />
              <span>Vos documents sont chiffrés et stockés dans un espace privé. Ils ne sont jamais publiés sur votre profil.</span>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="kyc-body">
            <p className="kyc-lead">Recopiez les informations exactement comme elles apparaissent sur votre {docLabel.toLowerCase()}.</p>
            <div className="form-grid">
              <label className="field kyc-field-span">
                <span><UserRound size={13} /> Nom complet</span>
                <input value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={80} placeholder="Ex. Amina Ndiaye" autoComplete="name" />
              </label>
              <label className="field">
                <span><Hash size={13} /> Numéro du document</span>
                <input value={docNumber} onChange={(event) => setDocNumber(event.target.value)} maxLength={40} placeholder="Ex. 123456789" />
              </label>
              <label className="field">
                <span><CalendarDays size={13} /> Date de naissance</span>
                <input type="date" value={birthdate} min={minBirth} max={maxBirth} onChange={(event) => setBirthdate(event.target.value)} />
              </label>
              <label className="field">
                <span><Globe size={13} /> Pays de délivrance</span>
                <select value={issuingCountry} onChange={(event) => setIssuingCountry(event.target.value)}>
                  <option value="">Sélectionnez un pays</option>
                  {countries.map((country) => <option key={country} value={country}>{country}</option>)}
                </select>
              </label>
              <label className="field">
                <span><CalendarDays size={13} /> Date d’expiration <em>(optionnel)</em></span>
                <input type="date" value={expiresAt} min={minExpiry} onChange={(event) => setExpiresAt(event.target.value)} />
              </label>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="kyc-body">
            <p className="kyc-lead">
              Photographiez votre document à plat, sans reflet, tous les coins visibles.
              {!backRequired && ' Le passeport ne nécessite que la page photo.'}
            </p>
            <div className={cx('kyc-upload-grid', !backRequired && 'two')}>
              <UploadTile
                label={backRequired ? 'Recto' : 'Page photo'}
                hint="Face avant du document"
                icon={DocIcon}
                value={front}
                required
                onChange={setFront}
                onClear={() => setFront(null)}
              />
              {backRequired && (
                <UploadTile
                  label="Verso"
                  hint="Face arrière du document"
                  icon={DocIcon}
                  value={back}
                  required
                  onChange={setBack}
                  onClear={() => setBack(null)}
                />
              )}
              <UploadTile
                label="Selfie avec document"
                hint="Tenez le document près de votre visage"
                icon={ScanFace}
                value={selfie}
                required
                onChange={setSelfie}
                onClear={() => setSelfie(null)}
              />
            </div>
            <div className="kyc-tips">
              <Sparkles size={15} />
              <span>Bonne lumière, document entier dans le cadre, visage net. PNG, JPEG ou WebP — 8 Mo max par image.</span>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="kyc-body">
            <p className="kyc-lead">Vérifiez vos informations avant l’envoi. Notre équipe répond sous 24 à 48 h.</p>
            <div className="kyc-review">
              <div className="kyc-review-row">
                <span className="kyc-review-icon"><DocIcon size={20} /></span>
                <div>
                  <strong>{docLabel}</strong>
                  <span>{issuingCountry}{expiresAt ? ` · expire le ${formatShortDate(expiresAt)}` : ''}</span>
                </div>
              </div>
              <dl className="kyc-review-fields">
                <div><dt>Nom complet</dt><dd>{fullName}</dd></div>
                <div><dt>Numéro</dt><dd>{docNumber}</dd></div>
                <div><dt>Naissance</dt><dd>{formatShortDate(birthdate)}</dd></div>
              </dl>
              <div className="kyc-review-thumbs">
                {front && <button type="button" className="kyc-thumb" onClick={() => openLightbox(front, 'Recto')}><img src={front} alt="Recto" /><span>Recto</span></button>}
                {backRequired && back && <button type="button" className="kyc-thumb" onClick={() => openLightbox(back, 'Verso')}><img src={back} alt="Verso" /><span>Verso</span></button>}
                {selfie && <button type="button" className="kyc-thumb" onClick={() => openLightbox(selfie, 'Selfie')}><img src={selfie} alt="Selfie" /><span>Selfie</span></button>}
              </div>
            </div>
            <label className={cx('kyc-consent', consent && 'checked')}>
              <input type="checkbox" checked={consent} onChange={(event) => { setConsent(event.target.checked); setError(''); }} />
              <span className="kyc-consent-box"><CheckCircle2 size={14} /></span>
              <span>
                J’accepte que Sankofa traite ces documents uniquement pour vérifier mon identité, conformément à la
                politique de confidentialité. Je certifie qu’ils sont authentiques et m’appartiennent.
              </span>
            </label>
          </div>
        )}

        <footer className="kyc-actions">
          <button type="button" className="btn btn-ghost" onClick={() => (step === 0 ? setWizard(false) : goBack())} disabled={submitting}>
            <ArrowLeft size={15} /> {step === 0 ? 'Annuler' : 'Retour'}
          </button>
          {step < 3 ? (
            <button type="button" className="btn btn-primary" onClick={goNext}>
              Continuer <ArrowRight size={15} />
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={submit} disabled={submitting}>
              {submitting ? <><Loader2 size={15} className="kyc-spin" /> Envoi…</> : <><FileCheck2 size={15} /> Envoyer ma demande</>}
            </button>
          )}
        </footer>

        <Modal open={!!lightbox} onClose={() => setLightbox(null)} title={lightbox?.label} size="lg">
          {lightbox && <img className="kyc-lightbox-img" src={lightbox.url} alt={lightbox.label} />}
        </Modal>
      </section>
    );
  }

  return (
    <section className="settings-section kyc-section">
      {header}

      {status === 'none' && (
        <div className="kyc-status kyc-status-none">
          <div className="kyc-hero">
            <span className="kyc-hero-icon"><ShieldCheck size={30} /></span>
            <div>
              <strong>Passez au profil vérifié</strong>
              <p>
                Une pièce d’identité suffit. Le badge <KycVerifiedBadge compact /> apparaît sur votre profil et vos
                conversations : les membres savent qu’ils parlent à une vraie personne.
              </p>
            </div>
          </div>
          <ul className="kyc-benefits">
            <li><BadgeCheck size={17} /> Badge « Vérifié » visible par tous</li>
            <li><Sparkles size={17} /> Davantage de confiance et de réponses</li>
            <li><LockKeyhole size={17} /> Documents privés, jamais affichés</li>
            <li><Clock3 size={17} /> Examen sous 24 à 48 h</li>
          </ul>
          <button type="button" className="btn btn-primary" onClick={() => startWizard(null)}>
            <ShieldCheck size={16} /> Commencer la vérification
          </button>
        </div>
      )}

      {status === 'pending' && (
        <div className="kyc-status kyc-status-pending">
          <div className="kyc-banner kyc-banner-pending">
            <Hourglass size={22} />
            <div>
              <strong>Demande en cours d’examen</strong>
              <span>Envoyée le {formatDate(data.kyc.submittedAt)}. Notre équipe vérifie votre {docLabel.toLowerCase()}.</span>
            </div>
          </div>
          <ol className="kyc-timeline">
            <li className="done"><span><CheckCircle2 size={15} /></span><div><strong>Demande envoyée</strong><em>{formatShortDate(data.kyc.submittedAt)}</em></div></li>
            <li className="active"><span><Loader2 size={15} className="kyc-spin" /></span><div><strong>En cours d’examen</strong><em>Sous 24 à 48 h</em></div></li>
            <li><span><BadgeCheck size={15} /></span><div><strong>Décision</strong><em>Badge vérifié ou motif de refus</em></div></li>
          </ol>
          {detail && (
            <div className="kyc-submitted">
              <span className="kyc-submitted-label"><FileCheck2 size={14} /> Documents transmis</span>
              <div className="kyc-review-thumbs">
                {detail.hasFront && <DocThumb kind="front" label="Recto" onOpen={openLightbox} />}
                {detail.hasBack && <DocThumb kind="back" label="Verso" onOpen={openLightbox} />}
                {detail.hasSelfie && <DocThumb kind="selfie" label="Selfie" onOpen={openLightbox} />}
              </div>
            </div>
          )}
          <div className="kyc-status-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCancelOpen(true)}>
              <Trash2 size={15} /> Annuler la demande
            </button>
          </div>
        </div>
      )}

      {status === 'approved' && (
        <div className="kyc-status kyc-status-approved">
          <div className="kyc-banner kyc-banner-approved">
            <CheckCircle2 size={24} />
            <div>
              <strong>Identité vérifiée</strong>
              <span>
                Votre {docLabel.toLowerCase()} a été validé{data.kyc.reviewedAt ? ` le ${formatDate(data.kyc.reviewedAt)}` : ''}.
                Le badge vérifié est actif sur votre profil.
              </span>
            </div>
            <KycVerifiedBadge />
          </div>
          {detail && (
            <div className="kyc-submitted">
              <span className="kyc-submitted-label"><FileCheck2 size={14} /> Dossier validé</span>
              <div className="kyc-review-thumbs">
                {detail.hasFront && <DocThumb kind="front" label="Recto" onOpen={openLightbox} />}
                {detail.hasBack && <DocThumb kind="back" label="Verso" onOpen={openLightbox} />}
                {detail.hasSelfie && <DocThumb kind="selfie" label="Selfie" onOpen={openLightbox} />}
              </div>
            </div>
          )}
        </div>
      )}

      {status === 'rejected' && (
        <div className="kyc-status kyc-status-rejected">
          <div className="kyc-banner kyc-banner-rejected">
            <XCircle size={24} />
            <div>
              <strong>Vérification refusée</strong>
              <span>{data.kyc.rejectReason || 'Votre document n’a pas pu être validé.'}</span>
            </div>
          </div>
          <p className="kyc-rejected-note">
            <AlertTriangle size={15} /> Corrigez le point ci-dessus puis renvoyez un document net, entier et en cours de validité.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => startWizard(detail)}>
            <ArrowRight size={16} /> Recommencer la vérification
          </button>
        </div>
      )}

      <p className="settings-note">
        <LockKeyhole size={15} /> Vos pièces d’identité sont conservées dans un espace privé et sécurisé, accessibles
        uniquement à vous et à l’équipe de vérification.
      </p>

      <Modal open={cancelOpen} onClose={() => !cancelPending && setCancelOpen(false)} size="sm">
        <h2>Annuler la demande ?</h2>
        <p className="modal-text">
          Votre demande en cours sera supprimée ainsi que les documents transmis. Vous pourrez relancer la vérification à tout moment.
        </p>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={() => setCancelOpen(false)} disabled={cancelPending}>Conserver</button>
          <button type="button" className="btn btn-danger" onClick={cancel} disabled={cancelPending}>
            {cancelPending ? <><Loader2 size={15} className="kyc-spin" /> Annulation…</> : <><Trash2 size={15} /> Annuler la demande</>}
          </button>
        </div>
      </Modal>

      <Modal open={!!lightbox} onClose={() => setLightbox(null)} title={lightbox?.label} size="lg">
        {lightbox && <img className="kyc-lightbox-img" src={lightbox.url} alt={lightbox.label} />}
      </Modal>
    </section>
  );
}