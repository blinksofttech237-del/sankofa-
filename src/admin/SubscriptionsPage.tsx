import { useCallback, useEffect, useState } from 'react';
import { CreditCard, Crown, Smartphone, TrendingUp, Users } from 'lucide-react';
import { adminApi, type Pagination } from './api';
import { formatMoney } from '../lib/utils';
import {
  EmptyState,
  Kpi,
  Loading,
  MemberCell,
  Pagination as Pager,
  Pill,
  PlanPill,
  formatDateTime,
  formatUsd,
} from './ui';

type Subscriptions = Awaited<ReturnType<typeof adminApi.subscriptions>>;

const STATUS_LABELS: Record<string, string> = {
  paid: 'Payé',
  pending: 'En attente',
  rejected: 'Refusé',
  expired: 'Expiré',
};

export function SubscriptionsPage() {
  const [data, setData] = useState<Subscriptions | null>(null);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await adminApi.subscriptions({ page, limit: 25 });
      setData(response);
      setPagination(response.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    document.title = 'Abonnements · Administration Sankofa';
    load();
  }, [load]);

  const stats = data?.stats;
  const planMax = Math.max(1, ...(stats?.byPlan.map((row) => row.revenue) ?? [1]));

  return (
    <div className="adm-stack">
      {stats && (
        <section className="adm-kpi-grid adm-kpi-grid-4">
          <Kpi label="Revenus cumulés" value={formatUsd(stats.revenue)} hint={`${stats.payments} paiements`} icon={TrendingUp} tone="forest" />
          <Kpi label="Membres premium" value={String(stats.premium)} hint="Gold & Platinum actifs" icon={Crown} tone="gold" />
          <Kpi
            label="Paiements Mobile Money"
            value={String(stats.sebpayPayments)}
            hint={`${stats.pendingCheckouts} session${stats.pendingCheckouts > 1 ? 's' : ''} en attente`}
            icon={Smartphone}
            tone="clay"
          />
          <Kpi
            label="Panier moyen"
            value={formatUsd(stats.payments ? stats.revenue / stats.payments : 0)}
            hint="Par paiement"
            icon={CreditCard}
            tone="plum"
          />
        </section>
      )}

      {stats && stats.byPlan.length > 0 && (
        <section className="adm-card">
          <div className="adm-card-head">
            <div>
              <h2>Revenus par offre</h2>
              <p>Répartition des paiements encaissés.</p>
            </div>
          </div>
          <div className="adm-plan-list">
            {stats.byPlan.map((row) => (
              <div key={row.plan} className="adm-plan-row">
                <div className="adm-plan-row-head">
                  <PlanPill plan={row.plan} />
                  <strong>{formatUsd(row.revenue)}</strong>
                  <span>{row.count} paiement{row.count > 1 ? 's' : ''}</span>
                </div>
                <div className="adm-meter">
                  <span className={`adm-meter-fill adm-meter-${row.plan}`} style={{ width: `${(row.revenue / planMax) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {error && <div className="adm-alert adm-alert-error">{error}</div>}

      {loading ? (
        <Loading />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="Aucun paiement" text="Les abonnements premium apparaîtront ici." icon={Users} />
      ) : (
        <section className="adm-card adm-card-flush">
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Membre</th>
                  <th>Offre</th>
                  <th>Durée</th>
                  <th>Montant</th>
                  <th>Statut</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((row) => (
                  <tr key={row.id}>
                    <td><MemberCell name={row.user.name} avatar={row.user.avatar} email={row.user.email} /></td>
                    <td><PlanPill plan={row.plan} /></td>
                    <td>{row.months} mois</td>
                    <td className="adm-cell-strong">
                      {row.providerAmount != null && row.providerCurrency
                        ? formatMoney(row.providerAmount, row.providerCurrency)
                        : formatUsd(row.amount)}
                    </td>
                    <td>
                      <Pill
                        tone={row.status === 'paid' ? 'success' : row.status === 'pending' ? 'warn' : 'danger'}
                      >
                        {STATUS_LABELS[row.status] ?? row.status}
                      </Pill>
                    </td>
                    <td className="adm-cell-muted">{formatDateTime(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pagination && <Pager pagination={pagination} onChange={setPage} />}
        </section>
      )}
    </div>
  );
}
