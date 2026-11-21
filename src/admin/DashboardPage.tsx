import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BadgeCheck,
  CreditCard,
  Heart,
  HeartHandshake,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  UsersRound,
} from 'lucide-react';
import { adminApi, type AdminDashboard } from './api';
import {
  EmptyState,
  Kpi,
  Loading,
  Pill,
  PlanPill,
  formatDateTime,
  formatUsd,
  meetAdminLabel,
  reportStatusLabel,
} from './ui';

export function DashboardPage() {
  const [data, setData] = useState<AdminDashboard | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setError('');
      setData(await adminApi.dashboard());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger le tableau de bord.');
    }
  }, []);

  useEffect(() => {
    document.title = 'Tableau de bord · Administration Sankofa';
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  if (!data && !error) return <Loading label="Calcul des indicateurs…" />;

  if (!data) {
    return (
      <EmptyState title="Tableau de bord indisponible" text={error} icon={ShieldAlert} />
    );
  }

  const { stats, plans, countries, series } = data;
  const maxSeries = Math.max(1, ...series.map((point) => Math.max(point.users, point.messages)));
  const premium = plans.gold + plans.platinum;
  const planTotal = Math.max(1, premium + plans.free);
  const countryMax = Math.max(1, ...countries.map((c) => c.count));

  return (
    <div className="adm-stack">
      <div className="adm-toolbar">
        <span className="adm-muted">
          Dernière synchronisation : {formatDateTime(data.generatedAt)}
        </span>
        <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={refresh} disabled={refreshing}>
          <RefreshCw size={15} className={refreshing ? 'adm-spin' : undefined} /> Actualiser
        </button>
      </div>

      {error && <div className="adm-alert adm-alert-error">{error}</div>}

      <section className="adm-kpi-grid">
        <Kpi label="Membres" value={String(stats.users)} hint={`${stats.active} actifs · ${stats.suspended} suspendus`} icon={UsersRound} tone="forest" />
        <Kpi label="Matchs" value={String(stats.matches)} hint={`${stats.likes} likes échangés`} icon={Heart} tone="clay" />
        <Kpi label="Messages" value={String(stats.messages)} hint={`${stats.conversations} conversations`} icon={MessageSquare} tone="plum" />
        <Kpi label="Rencontres" value={String(stats.meets)} hint={`${stats.acceptedMeets} en tirage · ${stats.fundedMeets} financée${stats.fundedMeets > 1 ? 's' : ''}`} icon={HeartHandshake} tone="gold" />
        <Kpi label="Signalements ouverts" value={String(stats.openReports)} hint="À traiter par la modération" icon={ShieldAlert} tone={stats.openReports > 0 ? 'danger' : 'forest'} />
        <Kpi label="Abonnés premium" value={String(premium)} hint={`${formatUsd(stats.revenue)} de revenus`} icon={CreditCard} tone="gold" />
        <Kpi label="Système" value="Sankofa" hint="Rencontres financées par la plateforme" icon={BadgeCheck} tone="forest" />
        <Kpi label="Administrateurs" value={String(stats.admins)} hint="Accès back-office" icon={BadgeCheck} tone="clay" />
      </section>

      <div className="adm-split">
        <section className="adm-card adm-card-wide">
          <div className="adm-card-head">
            <div>
              <h2>Activité des 14 derniers jours</h2>
              <p>Inscriptions et messages échangés par jour.</p>
            </div>
            <div className="adm-legend">
              <span><i className="adm-dot adm-dot-clay" /> Membres</span>
              <span><i className="adm-dot adm-dot-forest" /> Messages</span>
            </div>
          </div>
          <div className="adm-chart">
            {series.map((point) => (
              <div key={point.day} className="adm-chart-col" title={`${point.label} · ${point.users} membres · ${point.messages} messages`}>
                <div className="adm-chart-bars">
                  <span className="adm-bar adm-bar-clay" style={{ height: `${Math.max(3, (point.users / maxSeries) * 100)}%` }} />
                  <span className="adm-bar adm-bar-forest" style={{ height: `${Math.max(3, (point.messages / maxSeries) * 100)}%` }} />
                </div>
                <small>{point.label}</small>
              </div>
            ))}
          </div>
        </section>

        <section className="adm-card">
          <div className="adm-card-head">
            <div>
              <h2>Répartition des offres</h2>
              <p>{planTotal} membres au total.</p>
            </div>
          </div>
          <div className="adm-plan-list">
            {(['free', 'gold', 'platinum'] as const).map((plan) => {
              const count = plans[plan];
              const pct = Math.round((count / planTotal) * 100);
              return (
                <div key={plan} className="adm-plan-row">
                  <div className="adm-plan-row-head">
                    <PlanPill plan={plan} />
                    <strong>{count}</strong>
                    <span>{pct}%</span>
                  </div>
                  <div className="adm-meter"><span className={`adm-meter-fill adm-meter-${plan}`} style={{ width: `${pct}%` }} /></div>
                </div>
              );
            })}
          </div>
          <div className="adm-mini-divider" />
          <div className="adm-card-head">
            <div>
              <h2>Principaux pays</h2>
              <p>Répartition géographique des membres.</p>
            </div>
          </div>
          <ul className="adm-country-list">
            {countries.slice(0, 5).map((row) => (
              <li key={row.country}>
                <span>{row.country || 'Non renseigné'}</span>
                <div className="adm-meter"><span className="adm-meter-fill adm-meter-forest" style={{ width: `${(row.count / countryMax) * 100}%` }} /></div>
                <strong>{row.count}</strong>
              </li>
            ))}
            {countries.length === 0 && <li className="adm-muted">Aucune donnée géographique.</li>}
          </ul>
        </section>
      </div>

      <div className="adm-split">
        <section className="adm-card">
          <div className="adm-card-head">
            <div>
              <h2>Signalements récents</h2>
              <p>Les 5 derniers signalements reçus.</p>
            </div>
            <Link to="/admin/moderation" className="adm-link">Tout voir</Link>
          </div>
          {data.recentReports.length === 0 ? (
            <EmptyState title="Aucun signalement" text="La communauté est calme pour l’instant." icon={ShieldAlert} />
          ) : (
            <ul className="adm-feed">
              {data.recentReports.map((report) => (
                <li key={report.id}>
                  <span className="adm-feed-icon adm-feed-icon-danger"><ShieldAlert size={15} /></span>
                  <div>
                    <strong>{report.reporter_name} → {report.reported_name}</strong>
                    <p>{report.reason}</p>
                    <small>{formatDateTime(report.created_at)}</small>
                  </div>
                  <Pill tone={report.status === 'open' ? 'warn' : report.status === 'resolved' ? 'success' : 'neutral'}>
                    {reportStatusLabel(report.status)}
                  </Pill>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="adm-card">
          <div className="adm-card-head">
            <div>
              <h2>Rencontres à suivre</h2>
              <p>Dernières rencontres de couple.</p>
            </div>
            <Link to="/admin/rencontres" className="adm-link">Tout voir</Link>
          </div>
          {data.recentMeets.length === 0 ? (
            <EmptyState title="Aucune rencontre" text="Les rencontres apparaîtront ici." icon={HeartHandshake} />
          ) : (
            <ul className="adm-feed">
              {data.recentMeets.map((meet) => (
                <li key={meet.id}>
                  <span className="adm-feed-icon adm-feed-icon-gold"><HeartHandshake size={15} /></span>
                  <div>
                    <strong>{meet.pair.map((member) => member.name).join(' & ') || `Rencontre #${meet.id}`}</strong>
                    <p>Rencontre {meet.status === 'funded' ? 'financée par Sankofa' : meet.status === 'accepted' ? 'en tirage' : 'proposée'}</p>
                    <small>{formatDateTime(meet.createdAt)}</small>
                  </div>
                  <Pill tone={meet.adminStatus === 'pending' ? 'warn' : 'success'}>{meetAdminLabel(meet.adminStatus)}</Pill>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="adm-card">
        <div className="adm-card-head">
          <div>
            <h2>Dernières actions d’administration</h2>
            <p>Traçabilité des opérations sensibles.</p>
          </div>
          <Link to="/admin/journal" className="adm-link">Journal complet</Link>
        </div>
        {data.recentAudit.length === 0 ? (
          <EmptyState title="Journal vide" text="Les actions des administrateurs seront listées ici." icon={Activity} />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Administrateur</th>
                  <th>Cible</th>
                  <th>Détails</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {data.recentAudit.map((entry) => (
                  <tr key={entry.id}>
                    <td><code className="adm-code">{entry.action}</code></td>
                    <td>{entry.adminName || '—'}</td>
                    <td>{entry.targetType ? `${entry.targetType}${entry.targetId ? ` #${entry.targetId}` : ''}` : '—'}</td>
                    <td className="adm-cell-muted">{entry.details || '—'}</td>
                    <td className="adm-cell-muted">{formatDateTime(entry.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
