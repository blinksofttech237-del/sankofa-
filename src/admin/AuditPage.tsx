import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Download, RefreshCw, ScrollText, Search } from 'lucide-react';
import { adminApi, type AuditEntry, type Pagination } from './api';
import { EmptyState, Loading, Pagination as Pager, Pill, formatDateTime } from './ui';

const actionTones: Record<string, string> = {
  'user.suspend': 'danger',
  'user.delete': 'danger',
  'user.restore': 'success',
  'user.verify': 'info',
  'user.plan': 'gold',
  'report.resolve': 'success',
  'report.resolved': 'success',
  'report.dismissed': 'neutral',
  'meet.draw': 'success',
  'meet.update': 'gold',
  'broadcast.send': 'info',
  'admin.create': 'plum',
  'admin.update': 'plum',
};

export function AuditPage() {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<AuditEntry[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await adminApi.audit({ q: search, page, limit: 30 });
      setItems(response.items);
      setPagination(response.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }, [search, page]);

  useEffect(() => {
    document.title = 'Journal d’audit · Administration Sankofa';
    load();
  }, [load]);

  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    setPage(1);
    setSearch(query.trim());
  };

  const exportCsv = () => {
    const header = ['Date', 'Action', 'Administrateur', 'E-mail', 'Cible', 'Détails'];
    const lines = items.map((entry) => [
      entry.createdAt,
      entry.action,
      entry.adminName,
      entry.adminEmail,
      `${entry.targetType}${entry.targetId ? ` #${entry.targetId}` : ''}`,
      entry.details,
    ]);
    const csv = [header, ...lines]
      .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(';'))
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sankofa-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="adm-stack">
      <div className="adm-toolbar">
        <form className="adm-search" onSubmit={onSearch}>
          <Search size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Action, administrateur, détail…"
            aria-label="Rechercher dans le journal"
          />
          <button type="submit" className="adm-btn adm-btn-primary adm-btn-sm">Rechercher</button>
        </form>
        <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={load} aria-label="Rafraîchir">
          <RefreshCw size={15} />
        </button>
        <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={exportCsv} disabled={items.length === 0}>
          <Download size={15} /> Exporter la page
        </button>
      </div>

      {error && <div className="adm-alert adm-alert-error">{error}</div>}

      {loading ? (
        <Loading />
      ) : items.length === 0 ? (
        <EmptyState title="Aucune entrée" text="Les actions d’administration seront tracées ici." icon={ScrollText} />
      ) : (
        <section className="adm-card adm-card-flush">
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Action</th>
                  <th>Administrateur</th>
                  <th>Cible</th>
                  <th>Détails</th>
                </tr>
              </thead>
              <tbody>
                {items.map((entry) => (
                  <tr key={entry.id}>
                    <td className="adm-cell-muted">{formatDateTime(entry.createdAt)}</td>
                    <td><Pill tone={actionTones[entry.action] ?? 'neutral'}><code>{entry.action}</code></Pill></td>
                    <td>
                      <strong>{entry.adminName}</strong>
                      {entry.adminEmail && <small className="adm-cell-sub">{entry.adminEmail}</small>}
                    </td>
                    <td>
                      {entry.targetType
                        ? `${entry.targetType}${entry.targetId ? ` #${entry.targetId}` : ''}`
                        : '—'}
                    </td>
                    <td className="adm-cell-muted">{entry.details || '—'}</td>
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
