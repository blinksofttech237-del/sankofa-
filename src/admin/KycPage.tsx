import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  BookUser,
  CalendarDays,
  Car,
  CheckCircle2,
  Clock3,
  Eye,
  FileCheck2,
  Globe,
  Hash,
  Hourglass,
  IdCard,
  Loader2,
  Mail,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
  X,
  XCircle,
} from 'lucide-react';
import { adminApi, type AdminKycDetail, type AdminKycItem, type Pagination } from './api';
import {
  EmptyState,
  Kpi,
  Loading,
  MemberCell,
  Pagination as Pager,
  Pill,
  PlanPill,
  formatDate,
  formatDateTime,
} from './ui';
import { useToast } from '../context/ToastContext';
import { cx } from '../lib/utils';

const DOC_ICONS: Record<string, typeof IdCard> = { cni: IdCard, passport: BookUser, license: Car };

const statusFilters = [
  { value: 'pending', label: 'En attente' },
  { value: 'approved', label: 'Approuvées' },
  { value: 'rejected', label: 'Refusées' },
  { value: '', label: 'Toutes' },
] as const;

const docFilters = [
  { value: '', label: 'Tous les documents' },
  { value: 'cni', label: 'CNI' },
  { value: 'passport', label: 'Passeport' },
  { value: 'license', label: 'Permis de conduire' },
];

function statusPill(status: string) {
  if (status === 'approved') return <Pill tone="success"><BadgeCheck size={12} /> Vérifié</Pill>;
  if (status === 'rejected') return <Pill tone="danger"><XCircle size={12} /> Refusé</Pill>;
  return <Pill tone="warn"><Hourglass size={12} /> En attente</Pill>;
}

function DocImage({
  id,
  kind,
  label,
  onOpen,
}: {
  id: number;
  kind: 'front' | 'back' | 'selfie';
  label: string;
  onOpen: (url: string, label: string) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    adminApi
      .kycFile(id, kind)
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
  }, [id, kind]);

  return (
    <button
      type="button"
      className={cx('adm-kyc-doc', failed && 'failed')}
      onClick={() => url && onOpen(url, label)}
      disabled={!url}
      aria-label={`Agrandir ${label}`}
    >
      {url ? <img src={url} alt={label} /> : failed ? <XCircle size={24} /> : <Loader2 size={24} className="adm-spin" />}
      <span className="adm-kyc-doc-label">{label}</span>
      {url && <span className="adm-kyc-doc-zoom"><Eye size={13} /> Agrandir</span>}
    </button>
  );
}

function KycDrawer({ id, onClose, onDecided }: { id: number; onClose: () => void; onDecided: () => void }) {
  const { push } = useToast();
  const [detail, setDetail] = useState<AdminKycDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [busy, setBusy] = useState('');
  const [lightbox, setLightbox] = useState<{ url: string; label: string } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    adminApi
      .kycDetail(id)
      .then((response) => active && setDetail(response))
      .catch((err) => active && setError(err instanceof Error ? err.message : 'Dossier indisponible.'))
      .finally(() => active && setLoading(false));
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setLightbox((current) => {
        if (current) return null;
        onClose();
        return current;
      });
    };
    window.addEventListener('keydown', onKey);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [id, onClose]);

  const approve = async () => {
    setBusy('approve');
    try {
      await adminApi.approveKyc(id);
      push('success', 'Identité vérifiée. Le membre reçoit le badge vérifié.');
      onDecided();
    } catch (err) {
      push('error', err instanceof Error ? err.message : 'Approbation impossible.');
    } finally {
      setBusy('');
    }
  };

  const reject = async () => {
    if (reason.trim().length < 3) {
      setReasonError('Indiquez un motif de rejet (au moins 3 caractères).');
      return;
    }
    setReasonError('');
    setBusy('reject');
    try {
      await adminApi.rejectKyc(id, reason.trim());
      push('success', 'Demande refusée. Le membre est notifié et peut resoumettre.');
      onDecided();
    } catch (err) {
      push('error', err instanceof Error ? err.message : 'Rejet impossible.');
    } finally {
      setBusy('');
    }
  };

  const submission = detail?.submission;
  const account = detail?.account;
  const DocIcon = submission ? DOC_ICONS[submission.docType] ?? IdCard : IdCard;
  const pending = submission?.status === 'pending';

  return (
    <div className="adm-drawer-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <aside className="adm-drawer adm-kyc-drawer" role="dialog" aria-modal="true" aria-label="Dossier de vérification">
        <header className="adm-drawer-head">
          <div>
            <span className="adm-eyebrow"><ShieldCheck size={13} /> Vérification d’identité #{id}</span>
            <h2>{submission?.member.name ?? 'Dossier'}</h2>
            <small>{submission ? `${submission.docLabel} · soumis le ${formatDateTime(submission.submittedAt)}` : 'Chargement…'}</small>
          </div>
          <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={onClose}>Fermer</button>
        </header>

        <div className="adm-drawer-body">
          {error && <div className="adm-alert adm-alert-error">{error}</div>}
          {loading ? (
            <Loading label="Ouverture du dossier…" />
          ) : submission ? (
            <>
              <div className="adm-kyc-statusline">
                {statusPill(submission.status)}
                {submission.reviewedAt && (
                  <span className="adm-muted">
                    <Clock3 size={13} /> {submission.status === 'approved' ? 'Approuvé' : 'Refusé'} le {formatDateTime(submission.reviewedAt)}
                    {submission.reviewerName ? ` par ${submission.reviewerName}` : ''}
                  </span>
                )}
              </div>

              {submission.status === 'rejected' && submission.rejectReason && (
                <div className="adm-alert adm-alert-error"><AlertTriangle size={15} /> Motif du refus : {submission.rejectReason}</div>
              )}

              <div className="adm-card adm-card-flat">
                <h3 className="adm-section-title"><UserRound size={15} /> Membre</h3>
                <div className="adm-kyc-member">
                  <MemberCell name={submission.member.name} avatar={submission.member.avatar} email={submission.member.email} />
                  <div className="adm-kyc-member-pills">
                    <PlanPill plan={submission.member.plan} />
                    {submission.member.verified ? <Pill tone="success"><BadgeCheck size={12} /> Vérifié</Pill> : <Pill tone="neutral">Non vérifié</Pill>}
                  </div>
                </div>
                <div className="adm-kyc-account">
                  <span><MapPin size={13} /> {submission.member.city}, {submission.member.country} · {submission.member.age} ans</span>
                  <span><Mail size={13} /> {account?.email}</span>
                  <span><CalendarDays size={13} /> Inscrit le {formatDate(account?.createdAt)}</span>
                  <span><Clock3 size={13} /> Vu {formatDateTime(account?.lastSeen)}</span>
                </div>
                {account?.suspended && (
                  <div className="adm-kyc-suspended"><Ban size={14} /> Compte suspendu{account.suspendedReason ? ` — ${account.suspendedReason}` : ''}</div>
                )}
              </div>

              <div className="adm-card adm-card-flat">
                <h3 className="adm-section-title"><DocIcon size={15} /> Informations déclarées</h3>
                <dl className="adm-kyc-fields">
                  <div><dt>Type</dt><dd>{submission.docLabel}</dd></div>
                  <div><dt>Nom complet</dt><dd>{submission.fullName}</dd></div>
                  <div><dt><Hash size={11} /> Numéro</dt><dd className="adm-kyc-mono">{submission.docNumber}</dd></div>
                  <div><dt><CalendarDays size={11} /> Naissance</dt><dd>{formatDate(submission.birthdate)}</dd></div>
                  <div><dt><Globe size={11} /> Délivrance</dt><dd>{submission.issuingCountry}</dd></div>
                  <div><dt><CalendarDays size={11} /> Expiration</dt><dd>{submission.expiresAt ? formatDate(submission.expiresAt) : 'Non précisée'}</dd></div>
                </dl>
              </div>

              <div className="adm-card adm-card-flat">
                <h3 className="adm-section-title"><FileCheck2 size={15} /> Documents transmis</h3>
                <div className="adm-kyc-docs">
                  {submission.hasFront && <DocImage id={id} kind="front" label={submission.docType === 'passport' ? 'Page photo' : 'Recto'} onOpen={(url, label) => setLightbox({ url, label })} />}
                  {submission.hasBack && <DocImage id={id} kind="back" label="Verso" onOpen={(url, label) => setLightbox({ url, label })} />}
                  {submission.hasSelfie && <DocImage id={id} kind="selfie" label="Selfie" onOpen={(url, label) => setLightbox({ url, label })} />}
                </div>
                <p className="adm-muted adm-kyc-private"><ShieldCheck size={13} /> Documents confidentiels — usage strictement limité à la vérification d’identité.</p>
              </div>

              {pending ? (
                <div className="adm-card adm-kyc-decision">
                  <h3 className="adm-section-title"><ShieldCheck size={15} /> Décision</h3>
                  <p className="adm-muted">
                    Comparez le nom, la photo du document et le selfie. Approuver active le badge vérifié ; refuser notifie le membre avec le motif.
                  </p>
                  <button type="button" className="adm-btn adm-btn-primary" onClick={approve} disabled={busy !== ''}>
                    {busy === 'approve' ? <><Loader2 size={15} className="adm-spin" /> Approbation…</> : <><CheckCircle2 size={16} /> Approuver et vérifier</>}
                  </button>
                  <div className="adm-kyc-reject">
                    <label className="adm-field">
                      Motif de rejet
                      <textarea
                        value={reason}
                        onChange={(event) => { setReason(event.target.value); setReasonError(''); }}
                        rows={3}
                        placeholder="Ex. Document expiré, photo illisible, nom ne correspondant pas au selfie…"
                      />
                    </label>
                    {reasonError && <span className="adm-kyc-reason-err" role="alert">{reasonError}</span>}
                    <button type="button" className="adm-btn adm-btn-danger" onClick={reject} disabled={busy !== ''}>
                      {busy === 'reject' ? <><Loader2 size={15} className="adm-spin" /> Refus…</> : <><XCircle size={16} /> Refuser la demande</>}
                    </button>
                  </div>
                </div>
              ) : (
                <div className={cx('adm-card adm-card-flat adm-kyc-decided', submission.status === 'approved' ? 'ok' : 'ko')}>
                  {submission.status === 'approved' ? <CheckCircle2 size={20} /> : <XCircle size={20} />}
                  <span>
                    {submission.status === 'approved'
                      ? 'Dossier approuvé — le badge vérifié est actif sur ce profil.'
                      : 'Dossier refusé — le membre peut soumettre un nouveau document.'}
                  </span>
                </div>
              )}
            </>
          ) : null}
        </div>
      </aside>

      {lightbox && (
        <div className="adm-modal-backdrop adm-kyc-lightbox" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setLightbox(null)}>
          <div className="adm-kyc-lightbox-inner" role="dialog" aria-modal="true" aria-label={lightbox.label}>
            <header>
              <strong>{lightbox.label}</strong>
              <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={() => setLightbox(null)}><X size={15} /> Fermer</button>
            </header>
            <img src={lightbox.url} alt={lightbox.label} />
          </div>
        </div>
      )}
    </div>
  );
}

export function KycPage() {
  const [status, setStatus] = useState('pending');
  const [docType, setDocType] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<AdminKycItem[]>([]);
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeId, setActiveId] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => { setQuery(search.trim()); setPage(1); }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await adminApi.kycList({ status, docType, q: query, page, limit: 12 });
      setItems(response.items);
      setCounts(response.counts);
      setPagination(response.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }, [status, docType, query, page]);

  useEffect(() => {
    document.title = 'Vérification d’identité · Administration Sankofa';
    load();
  }, [load]);

  const total = counts.pending + counts.approved + counts.rejected;

  return (
    <div className="adm-stack">
      <div className="adm-kpi-grid kyc-kpis">
        <Kpi label="En attente" value={String(counts.pending)} hint="À examiner" icon={Hourglass} tone="gold" />
        <Kpi label="Approuvées" value={String(counts.approved)} hint="Badge vérifié actif" icon={BadgeCheck} tone="forest" />
        <Kpi label="Refusées" value={String(counts.rejected)} hint="Resoumission possible" icon={XCircle} tone="danger" />
        <Kpi label="Dossiers" value={String(total)} hint="Toutes demandes" icon={FileCheck2} tone="clay" />
      </div>

      <div className="adm-toolbar">
        <div className="adm-tabs adm-tabs-inline">
          {statusFilters.map((filter) => (
            <button
              key={filter.value || 'all'}
              type="button"
              className={cx(status === filter.value && 'active')}
              onClick={() => { setStatus(filter.value); setPage(1); }}
            >
              {filter.label}
              {filter.value === 'pending' && counts.pending > 0 && <span className="adm-count">{counts.pending}</span>}
            </button>
          ))}
        </div>
        <div className="adm-filters">
          <div className="adm-search">
            <Search size={15} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Nom, e-mail ou nom déclaré…"
              aria-label="Rechercher une demande"
            />
          </div>
          <select value={docType} onChange={(event) => { setDocType(event.target.value); setPage(1); }} aria-label="Filtrer par document">
            {docFilters.map((filter) => <option key={filter.value} value={filter.value}>{filter.label}</option>)}
          </select>
          <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={load} aria-label="Rafraîchir">
            <RefreshCw size={15} />
          </button>
        </div>
      </div>

      {error && <div className="adm-alert adm-alert-error">{error}</div>}

      {loading ? (
        <Loading />
      ) : items.length === 0 ? (
        <EmptyState
          title="Aucune demande"
          text={status === 'pending' ? 'La file de vérification est vide. Tout est à jour.' : 'Rien à afficher pour ce filtre.'}
          icon={ShieldCheck}
        />
      ) : (
        <div className="adm-report-grid adm-kyc-grid">
          {items.map((item) => {
            const Icon = DOC_ICONS[item.docType] ?? IdCard;
            return (
              <article key={item.id} className="adm-card adm-kyc-card">
                <header className="adm-kyc-head">
                  <span className="adm-kyc-doc-icon"><Icon size={18} /></span>
                  <div>
                    <strong>{item.docLabel}</strong>
                    <small>Demande #{item.id} · {formatDateTime(item.submittedAt)}</small>
                  </div>
                  {statusPill(item.status)}
                </header>

                <MemberCell name={item.member.name} avatar={item.member.avatar} email={item.member.email} />

                <div className="adm-kyc-meta">
                  <span><MapPin size={12} /> {item.member.city}, {item.member.country}</span>
                  <span><UserRound size={12} /> {item.member.age} ans</span>
                  <PlanPill plan={item.member.plan} />
                  {item.member.verified && <Pill tone="success"><BadgeCheck size={11} /> Vérifié</Pill>}
                </div>

                <div className="adm-kyc-identity">
                  <span><Hash size={12} /> {item.docNumberMasked}</span>
                  <span><Globe size={12} /> {item.issuingCountry}</span>
                </div>

                {item.status === 'rejected' && item.rejectReason && (
                  <p className="adm-kyc-reason"><AlertTriangle size={13} /> {item.rejectReason}</p>
                )}

                <footer className="adm-kyc-foot">
                  {item.status === 'pending' ? (
                    <button type="button" className="adm-btn adm-btn-primary adm-btn-sm" onClick={() => setActiveId(item.id)}>
                      <Eye size={15} /> Examiner le dossier
                    </button>
                  ) : (
                    <>
                      <span className="adm-muted">
                        <Clock3 size={12} /> {formatDate(item.reviewedAt)}{item.reviewerName ? ` · ${item.reviewerName}` : ''}
                      </span>
                      <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={() => setActiveId(item.id)}>
                        Voir le dossier
                      </button>
                    </>
                  )}
                </footer>
              </article>
            );
          })}
        </div>
      )}

      {pagination && <Pager pagination={pagination} onChange={setPage} />}

      {activeId !== null && (
        <KycDrawer
          id={activeId}
          onClose={() => setActiveId(null)}
          onDecided={() => { setActiveId(null); load(); }}
        />
      )}
    </div>
  );
}