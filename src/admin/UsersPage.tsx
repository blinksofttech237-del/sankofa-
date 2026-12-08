import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BadgeCheck,
  Ban,
  CreditCard,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import { adminApi, type AdminUserDetail, type AdminUserSummary, type Pagination } from './api';
import {
  EmptyState,
  Loading,
  MemberCell,
  Pagination as Pager,
  Pill,
  PlanPill,
  formatDateTime,
  formatUsd,
  meetUserLabel,
} from './ui';
import { useToast } from '../context/ToastContext';
import { useCan } from './AdminAuthContext';
import { cx } from '../lib/utils';

const plans = ['', 'free', 'gold', 'platinum'];
const statuses = [
  { value: '', label: 'Tous les statuts' },
  { value: 'active', label: 'Actifs' },
  { value: 'suspended', label: 'Suspendus' },
  { value: 'verified', label: 'Vérifiés' },
];

export function UsersPage() {
  const { push } = useToast();
  const [params, setParams] = useSearchParams();
  const [items, setItems] = useState<AdminUserSummary[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [selected, setSelected] = useState<number | null>(null);

  const page = Number(params.get('page') || 1);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await adminApi.users({
        q: params.get('q') ?? '',
        plan: params.get('plan') ?? '',
        status: params.get('status') ?? '',
        page,
        limit: 25,
      });
      setItems(response.items);
      setPagination(response.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }, [params, page]);

  useEffect(() => {
    document.title = 'Membres · Administration Sankofa';
    load();
  }, [load]);

  const updateParams = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([key, value]) => {
      if (value) next.set(key, value);
      else next.delete(key);
    });
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    updateParams({ q: query.trim() });
  };

  const notify = () => {
    load();
    push('success', 'Mise à jour effectuée.');
  };

  return (
    <div className="adm-stack">
      <div className="adm-filters">
        <form className="adm-search" onSubmit={onSearch}>
          <Search size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Nom, e-mail, ville…"
            aria-label="Rechercher un membre"
          />
          <button type="submit" className="adm-btn adm-btn-primary adm-btn-sm">Rechercher</button>
        </form>
        <select value={params.get('plan') ?? ''} onChange={(event) => updateParams({ plan: event.target.value })} aria-label="Filtrer par offre">
          {plans.map((plan) => (
            <option key={plan || 'all'} value={plan}>
              {plan === '' ? 'Toutes les offres' : plan === 'free' ? 'Standard' : plan === 'gold' ? 'Gold' : 'Platinum'}
            </option>
          ))}
        </select>
        <select value={params.get('status') ?? ''} onChange={(event) => updateParams({ status: event.target.value })} aria-label="Filtrer par statut">
          {statuses.map((status) => (
            <option key={status.value || 'all'} value={status.value}>{status.label}</option>
          ))}
        </select>
        <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={load} aria-label="Rafraîchir">
          <RefreshCw size={15} />
        </button>
      </div>

      {error && <div className="adm-alert adm-alert-error">{error}</div>}

      {loading ? (
        <Loading />
      ) : items.length === 0 ? (
        <EmptyState title="Aucun membre trouvé" text="Ajustez votre recherche ou vos filtres." icon={UsersRound} />
      ) : (
        <section className="adm-card adm-card-flush">
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Membre</th>
                  <th>Offre</th>
                  <th>Statut</th>
                  <th>Matchs</th>
                  <th>Signalements</th>
                  <th>Inscription</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.map((user) => (
                  <tr key={user.id} onClick={() => setSelected(user.id)} className="adm-row-click">
                    <td>
                      <MemberCell name={user.firstName} avatar={user.avatar} email={user.email} />
                      <small className="adm-cell-sub">{[user.city, user.country].filter(Boolean).join(', ') || 'Localisation inconnue'}</small>
                    </td>
                    <td><PlanPill plan={user.plan} /></td>
                    <td>
                      <div className="adm-pill-row">
                        {user.suspended ? <Pill tone="danger">Suspendu</Pill> : <Pill tone="success">Actif</Pill>}
                        {user.verified && <Pill tone="info">Vérifié</Pill>}
                      </div>
                    </td>
                    <td className="adm-cell-strong">{user.matches}</td>
                    <td>{user.openReports > 0 ? <Pill tone="warn">{user.openReports}</Pill> : '—'}</td>
                    <td className="adm-cell-muted">{formatDateTime(user.createdAt)}</td>
                    <td className="adm-cell-right"><span className="adm-link">Gérer</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pagination && <Pager pagination={pagination} onChange={(next) => updateParams({ page: String(next) })} />}
        </section>
      )}

      {selected && (
        <UserDrawer
          userId={selected}
          onClose={() => setSelected(null)}
          onChanged={notify}
          onDeleted={() => {
            setSelected(null);
            load();
          }}
        />
      )}
    </div>
  );
}

type Tab = 'overview' | 'finance' | 'relations' | 'moderation';

function UserDrawer({
  userId,
  onClose,
  onChanged,
  onDeleted,
}: {
  userId: number;
  onClose: () => void;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const { push } = useToast();
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [suspendReason, setSuspendReason] = useState('');
  const [showSuspend, setShowSuspend] = useState(false);
  const [plan, setPlan] = useState('free');
  const [months, setMonths] = useState('1');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const can = useCan();

  const load = useCallback(async () => {
    try {
      setError('');
      const response = await adminApi.user(userId);
      setDetail(response);
      setPlan(response.user.plan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fiche indisponible.');
    }
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const act = async (key: string, fn: () => Promise<unknown>, message: string) => {
    setBusy(key);
    setError('');
    try {
      await fn();
      push('success', message);
      await load();
      onChanged();
    } catch (err) {
      push('error', err instanceof Error ? err.message : 'Action impossible.');
    } finally {
      setBusy('');
    }
  };

  const user = detail?.user;
  const profile = detail?.profile;

  return (
    <div className="adm-drawer-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <aside className="adm-drawer" role="dialog" aria-modal="true" aria-label="Fiche membre">
        <header className="adm-drawer-head">
          <div>
            <span className="adm-eyebrow">Membre #{userId}</span>
            <h2>{profile?.firstName || user?.email || 'Chargement…'}</h2>
            {user && <small>{user.email}</small>}
          </div>
          <button type="button" className="adm-icon-btn" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
        </header>

        {error && <div className="adm-alert adm-alert-error">{error}</div>}
        {!detail || !user ? (
          <Loading label="Chargement de la fiche…" />
        ) : (
          <div className="adm-drawer-body">
            <div className="adm-drawer-summary">
              <MemberCell name={profile?.firstName || user.email} avatar={profile?.avatar ?? null} />
              <div className="adm-pill-row">
                <PlanPill plan={user.plan} />
                {user.suspendedAt ? <Pill tone="danger">Suspendu</Pill> : <Pill tone="success">Actif</Pill>}
                {profile?.verified && <Pill tone="info">Vérifié</Pill>}
              </div>
              <dl className="adm-mini-stats">
                <div><dt>Rencontres</dt><dd>{detail.meets.length}</dd></div>
                <div><dt>Matchs</dt><dd>{detail.stats.matches}</dd></div>
                <div><dt>Conversations</dt><dd>{detail.stats.conversations}</dd></div>
                <div><dt>Messages</dt><dd>{detail.stats.messagesSent}</dd></div>
              </dl>
            </div>

            <nav className="adm-tabs">
              {([
                ['overview', 'Profil'],
                ['finance', 'Finances'],
                ['relations', 'Relations'],
                ['moderation', 'Modération'],
              ] as Array<[Tab, string]>).map(([value, label]) => (
                <button key={value} type="button" className={cx(tab === value && 'active')} onClick={() => setTab(value)}>
                  {label}
                </button>
              ))}
            </nav>

            {tab === 'overview' && (
              <div className="adm-tab-panel">
                <dl className="adm-details">
                  <div><dt>Âge</dt><dd>{profile?.age ?? '—'} ans</dd></div>
                  <div><dt>Genre</dt><dd>{profile?.gender || '—'}</dd></div>
                  <div><dt>Recherche</dt><dd>{profile?.seeking || '—'}</dd></div>
                  <div><dt>Localisation</dt><dd>{[profile?.city, profile?.country].filter(Boolean).join(', ') || '—'}</dd></div>
                  <div><dt>Origine</dt><dd>{profile?.originCountry || '—'}</dd></div>
                  <div><dt>Profession</dt><dd>{profile?.profession || '—'}</dd></div>
                  <div><dt>Objectif</dt><dd>{profile?.relationshipGoal || '—'}</dd></div>
                  <div><dt>Inscrit le</dt><dd>{formatDateTime(user.createdAt)}</dd></div>
                  <div><dt>Dernière activité</dt><dd>{formatDateTime(user.lastSeen)}</dd></div>
                  <div><dt>Abonnement</dt><dd>{user.planExpires ? `Jusqu’au ${formatDateTime(user.planExpires)}` : '—'}</dd></div>
                </dl>
                {profile?.headline && <p className="adm-quote">« {profile.headline} »</p>}
                {profile?.bio && <p className="adm-bio">{profile.bio}</p>}
                {profile && profile.interests.length > 0 && (
                  <div className="adm-tags">
                    {profile.interests.map((interest) => <span key={interest}>{interest}</span>)}
                  </div>
                )}
              </div>
            )}

            {tab === 'finance' && (
              <div className="adm-tab-panel">
                <div className="adm-inline-kpis">
                  <div><span>Revenus abonnement</span><strong>{formatUsd(detail.billing.reduce((sum, row) => sum + row.amount, 0))}</strong></div>
                  <div><span>Paiements</span><strong>{detail.billing.length}</strong></div>
                  <div><span>Renouvellement</span><strong>Manuel</strong></div>
                </div>

                <h3 className="adm-section-title">Historique d’abonnement</h3>
                {detail.billing.length === 0 ? (
                  <EmptyState title="Aucun paiement" icon={CreditCard} />
                ) : (
                  <ul className="adm-tx-list">
                    {detail.billing.map((row) => (
                      <li key={row.id}>
                        <span className="adm-tx-icon in"><CreditCard size={15} /></span>
                        <div>
                          <PlanPill plan={row.plan} />
                          <small>{row.months} mois · {row.status}</small>
                          <small>{formatDateTime(row.createdAt)}</small>
                        </div>
                        <b>{formatUsd(row.amount)}</b>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {tab === 'relations' && (
              <div className="adm-tab-panel">
                <dl className="adm-details">
                  <div><dt>Likes envoyés</dt><dd>{detail.stats.likesSent}</dd></div>
                  <div><dt>Likes reçus</dt><dd>{detail.stats.likesReceived}</dd></div>
                  <div><dt>Conversations</dt><dd>{detail.stats.conversations}</dd></div>
                  <div><dt>Messages envoyés</dt><dd>{detail.stats.messagesSent}</dd></div>
                  <div><dt>Notifications</dt><dd>{detail.stats.notifications}</dd></div>
                  <div><dt>Blocages</dt><dd>{detail.stats.blocks}</dd></div>
                </dl>

                <h3 className="adm-section-title">Rencontres</h3>
                {detail.meets.length === 0 ? (
                  <EmptyState title="Aucune rencontre" icon={UserRound} />
                ) : (
                  <ul className="adm-feed">
                    {detail.meets.map((meet) => (
                      <li key={meet.id}>
                        <span className="adm-feed-icon adm-feed-icon-gold"><UserRound size={15} /></span>
                        <div>
                          <strong>Avec {meet.other.name}</strong>
                          <p>{meetUserLabel(meet.status)}{meet.fundedAt ? ` · financée le ${formatDateTime(meet.fundedAt)}` : ''}</p>
                          <small>{formatDateTime(meet.createdAt)}</small>
                        </div>
                        <Pill tone={meet.adminStatus === 'pending' ? 'warn' : 'success'}>{meet.adminStatus}</Pill>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {tab === 'moderation' && (
              <div className="adm-tab-panel">
                {can('users.moderate') && (<>
                <div className="adm-action-block">
                  <h3>Vérification du profil</h3>
                  <p>Le badge rassure les membres et améliore la visibilité dans la découverte.</p>
                  <button
                    type="button"
                    className="adm-btn adm-btn-ghost adm-btn-sm"
                    disabled={busy === 'verify'}
                    onClick={() =>
                      act('verify', () => adminApi.verifyUser(userId, !profile?.verified), profile?.verified ? 'Vérification retirée.' : 'Profil vérifié.')
                    }
                  >
                    <BadgeCheck size={15} /> {profile?.verified ? 'Retirer la vérification' : 'Vérifier le profil'}
                  </button>
                </div>

                <div className="adm-action-block">
                  <h3>Accès au compte</h3>
                  {user.suspendedAt ? (
                    <>
                      <p className="adm-danger-text">Suspendu le {formatDateTime(user.suspendedAt)} — {user.suspendedReason || 'aucun motif renseigné'}.</p>
                      <button
                        type="button"
                        className="adm-btn adm-btn-primary adm-btn-sm"
                        disabled={busy === 'restore'}
                        onClick={() => act('restore', () => adminApi.restoreUser(userId), 'Compte réactivé.')}
                      >
                        <ShieldCheck size={15} /> Réactiver le compte
                      </button>
                    </>
                  ) : showSuspend ? (
                    <div className="adm-inline-fields">
                      <input
                        value={suspendReason}
                        onChange={(event) => setSuspendReason(event.target.value)}
                        placeholder="Motif de la suspension"
                        autoFocus
                      />
                      <button
                        type="button"
                        className="adm-btn adm-btn-danger adm-btn-sm"
                        disabled={busy === 'suspend'}
                        onClick={() =>
                          act('suspend', () => adminApi.suspendUser(userId, suspendReason), 'Compte suspendu.').then(() => {
                            setShowSuspend(false);
                            setSuspendReason('');
                          })
                        }
                      >
                        Confirmer
                      </button>
                      <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={() => setShowSuspend(false)}>Annuler</button>
                    </div>
                  ) : (
                    <button type="button" className="adm-btn adm-btn-danger adm-btn-sm" onClick={() => setShowSuspend(true)}>
                      <Ban size={15} /> Suspendre le compte
                    </button>
                  )}
                </div>
                </>)}

                {can('users.plan') && (
                <div className="adm-action-block">
                  <h3>Offre d’abonnement</h3>
                  <div className="adm-inline-fields">
                    <select value={plan} onChange={(event) => setPlan(event.target.value)}>
                      <option value="free">Standard</option>
                      <option value="gold">Gold</option>
                      <option value="platinum">Platinum</option>
                    </select>
                    <select value={months} onChange={(event) => setMonths(event.target.value)} disabled={plan === 'free'}>
                      {[1, 3, 6, 12].map((value) => <option key={value} value={value}>{value} mois</option>)}
                    </select>
                    <button
                      type="button"
                      className="adm-btn adm-btn-ghost adm-btn-sm"
                      disabled={busy === 'plan'}
                      onClick={() => act('plan', () => adminApi.setUserPlan(userId, plan, Number(months)), 'Offre mise à jour.')}
                    >
                      <CreditCard size={15} /> Appliquer
                    </button>
                  </div>
                </div>
                )}

                <h3 className="adm-section-title">Signalements reçus</h3>
                {detail.reports.length === 0 ? (
                  <EmptyState title="Aucun signalement" text="Ce membre n’a jamais été signalé." icon={ShieldCheck} />
                ) : (
                  <ul className="adm-feed">
                    {detail.reports.map((report) => (
                      <li key={report.id}>
                        <span className="adm-feed-icon adm-feed-icon-danger"><Ban size={15} /></span>
                        <div>
                          <strong>{report.reason} · par {report.reporterName}</strong>
                          {report.details && <p>{report.details}</p>}
                          <small>{formatDateTime(report.createdAt)}</small>
                        </div>
                        <Pill tone={report.status === 'open' ? 'warn' : 'neutral'}>{report.status}</Pill>
                      </li>
                    ))}
                  </ul>
                )}

                {can('users.delete') && (
                <div className="adm-danger-zone">
                  <h3>Supprimer définitivement</h3>
                  <p>Le compte, son profil et ses données financières seront effacés. Cette action est irréversible.</p>
                  {confirmDelete ? (
                    <div className="adm-inline-fields">
                      <button
                        type="button"
                        className="adm-btn adm-btn-danger adm-btn-sm"
                        disabled={busy === 'delete'}
                        onClick={() =>
                          act('delete', () => adminApi.deleteUser(userId), 'Compte supprimé.').then(onDeleted)
                        }
                      >
                        <Trash2 size={15} /> Oui, supprimer
                      </button>
                      <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={() => setConfirmDelete(false)}>Annuler</button>
                    </div>
                  ) : (
                    <button type="button" className="adm-btn adm-btn-danger adm-btn-sm" onClick={() => setConfirmDelete(true)}>
                      <Trash2 size={15} /> Supprimer le compte
                    </button>
                  )}
                </div>
                )}
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
