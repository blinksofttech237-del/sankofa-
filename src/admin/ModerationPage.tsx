import { useCallback, useEffect, useState } from 'react';
import { Check, Clock3, RefreshCw, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { adminApi, type AdminReport, type Pagination } from './api';
import {
  EmptyState,
  Loading,
  MemberCell,
  Pagination as Pager,
  Pill,
  formatDateTime,
  reportStatusLabel,
} from './ui';
import { useToast } from '../context/ToastContext';
import { cx } from '../lib/utils';

const filters = [
  { value: 'open', label: 'Ouverts' },
  { value: 'resolved', label: 'Traités' },
  { value: 'dismissed', label: 'Classés' },
  { value: 'all', label: 'Tous' },
] as const;

export function ModerationPage() {
  const { push } = useToast();
  const [status, setStatus] = useState('open');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<AdminReport[]>([]);
  const [counts, setCounts] = useState({ open: 0, resolved: 0, dismissed: 0 });
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeId, setActiveId] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await adminApi.reports({ status, page, limit: 20 });
      setItems(response.items);
      setCounts(response.counts);
      setPagination(response.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }, [status, page]);

  useEffect(() => {
    document.title = 'Modération · Administration Sankofa';
    load();
  }, [load]);

  const openCase = (report: AdminReport) => {
    setActiveId(report.id);
    setNote('');
  };

  const resolve = async (report: AdminReport, decision: 'resolved' | 'dismissed') => {
    setBusy(`${report.id}:${decision}`);
    try {
      await adminApi.resolveReport(report.id, decision, note.trim());
      push('success', decision === 'resolved' ? 'Signalement traité.' : 'Signalement classé sans suite.');
      setActiveId(null);
      setNote('');
      await load();
    } catch (err) {
      push('error', err instanceof Error ? err.message : 'Action impossible.');
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="adm-stack">
      <div className="adm-toolbar">
        <div className="adm-tabs adm-tabs-inline">
          {filters.map((filter) => (
            <button
              key={filter.value}
              type="button"
              className={cx(status === filter.value && 'active')}
              onClick={() => {
                setStatus(filter.value);
                setPage(1);
                setActiveId(null);
              }}
            >
              {filter.label}
              {filter.value === 'open' && counts.open > 0 && <span className="adm-count">{counts.open}</span>}
            </button>
          ))}
        </div>
        <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={load} aria-label="Rafraîchir">
          <RefreshCw size={15} />
        </button>
      </div>

      {error && <div className="adm-alert adm-alert-error">{error}</div>}

      {loading ? (
        <Loading />
      ) : items.length === 0 ? (
        <EmptyState
          title="Aucun signalement"
          text={status === 'open' ? 'La file de modération est vide. Beau travail.' : 'Rien à afficher pour ce filtre.'}
          icon={ShieldCheck}
        />
      ) : (
        <div className="adm-report-grid">
          {items.map((report) => {
            const active = activeId === report.id;
            return (
              <article key={report.id} className={cx('adm-card adm-report', active && 'active')}>
                <header className="adm-report-head">
                  <span className="adm-report-icon"><ShieldAlert size={17} /></span>
                  <div>
                    <strong>{report.reason}</strong>
                    <small>Signalement #{report.id} · {formatDateTime(report.createdAt)}</small>
                  </div>
                  <Pill tone={report.status === 'open' ? 'warn' : report.status === 'resolved' ? 'success' : 'neutral'}>
                    {reportStatusLabel(report.status)}
                  </Pill>
                </header>

                <div className="adm-report-parties">
                  <div>
                    <span className="adm-eyebrow">Signalé par</span>
                    <MemberCell name={report.reporter.name} avatar={report.reporter.avatar} />
                  </div>
                  <span className="adm-report-arrow">→</span>
                  <div>
                    <span className="adm-eyebrow">Mis en cause</span>
                    <MemberCell name={report.reported.name} avatar={report.reported.avatar} />
                  </div>
                </div>

                {report.details && <p className="adm-report-details">{report.details}</p>}

                {report.status === 'open' ? (
                  active ? (
                    <div className="adm-report-resolve">
                      <textarea
                        value={note}
                        onChange={(event) => setNote(event.target.value)}
                        placeholder="Note de résolution (motif, décision, suivi…)"
                        rows={3}
                        autoFocus
                      />
                      <div className="adm-inline-fields">
                        <button
                          type="button"
                          className="adm-btn adm-btn-primary adm-btn-sm"
                          disabled={busy === `${report.id}:resolved`}
                          onClick={() => resolve(report, 'resolved')}
                        >
                          <Check size={15} /> Marquer comme traité
                        </button>
                        <button
                          type="button"
                          className="adm-btn adm-btn-ghost adm-btn-sm"
                          disabled={busy === `${report.id}:dismissed`}
                          onClick={() => resolve(report, 'dismissed')}
                        >
                          <X size={15} /> Classer sans suite
                        </button>
                        <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={() => setActiveId(null)}>
                          Annuler
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="adm-report-foot">
                      <button type="button" className="adm-btn adm-btn-primary adm-btn-sm" onClick={() => openCase(report)}>
                        Traiter le signalement
                      </button>
                    </div>
                  )
                ) : (
                  <div className="adm-report-foot">
                    <span className="adm-muted">
                      <Clock3 size={13} /> Clos le {formatDateTime(report.resolvedAt)}
                      {report.resolutionNote ? ` — ${report.resolutionNote}` : ''}
                    </span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {pagination && <Pager pagination={pagination} onChange={setPage} />}
    </div>
  );
}
