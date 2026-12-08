import { useCallback, useEffect, useState } from 'react';
import { CalendarCheck, Check, Dices, HeartHandshake, RefreshCw, Send, ShieldCheck } from 'lucide-react';
import { adminApi, type AdminMeet, type Pagination } from './api';
import { useCan } from './AdminAuthContext';
import {
  EmptyState,
  Loading,
  MemberCell,
  Pagination as Pager,
  Pill,
  formatDateTime,
  meetAdminLabel,
  meetUserLabel,
} from './ui';
import { useToast } from '../context/ToastContext';
import { cx } from '../lib/utils';

const statuses = [
  { value: 'all', label: 'Toutes' },
  { value: 'pending', label: 'À traiter' },
  { value: 'contacted', label: 'Contact établi' },
  { value: 'scheduled', label: 'Planifiées' },
  { value: 'completed', label: 'Réalisées' },
  { value: 'cancelled', label: 'Annulées' },
];

const adminStatuses = statuses.filter((status) => status.value !== 'all');

const PACKAGE = [
  'Voyage aller-retour',
  'Hôtel réservé',
  'Dîner aux chandelles',
  'Sécurité assurée par Sankofa',
];

export function MeetsPage() {
  const { push } = useToast();
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<AdminMeet[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [financing, setFinancing] = useState<Record<string, number>>({});
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<AdminMeet | null>(null);
  const [drawOpen, setDrawOpen] = useState(false);
  const can = useCan();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await adminApi.meets({ status, page, limit: 20 });
      setItems(response.items);
      setCounts(response.counts);
      setFinancing(response.financingCounts);
      setPagination(response.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }, [status, page]);

  useEffect(() => {
    document.title = 'Rencontres · Administration Sankofa';
    load();
  }, [load]);

  const candidates = financing.accepted ?? 0;
  const funded = financing.funded ?? 0;

  return (
    <div className="adm-stack">
      <div className="adm-draw-banner">
        <div>
          <span className="adm-eyebrow"><Dices size={13} /> Tirage Sankofa</span>
          <strong>{candidates} couple{candidates === 1 ? '' : 's'} en attente de tirage · {funded} rencontre{funded === 1 ? '' : 's'} financée{funded === 1 ? '' : 's'}</strong>
          <p>Les couples qui confirment une rencontre participent au tirage. Les couples sélectionnés voient leur rencontre entièrement financée par la plateforme.</p>
        </div>
        {can('meets.draw') && (
          <button type="button" className="adm-btn adm-btn-primary" onClick={() => setDrawOpen(true)} disabled={candidates === 0}>
            <Dices size={16} /> Lancer le tirage
          </button>
        )}
      </div>

      <div className="adm-toolbar">
        <div className="adm-tabs adm-tabs-inline">
          {statuses.map((filter) => (
            <button
              key={filter.value}
              type="button"
              className={cx(status === filter.value && 'active')}
              onClick={() => {
                setStatus(filter.value);
                setPage(1);
              }}
            >
              {filter.label}
              {filter.value !== 'all' && (counts[filter.value] ?? 0) > 0 && (
                <span className="adm-count">{counts[filter.value]}</span>
              )}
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
        <EmptyState title="Aucune rencontre" text="Les demandes de rencontre des couples apparaîtront ici." icon={HeartHandshake} />
      ) : (
        <div className="adm-meet-grid">
          {items.map((meet) => (
            <article key={meet.id} className="adm-card adm-meet">
              <header className="adm-meet-head">
                <div className="adm-meet-pair">
                  {meet.pair.map((member) => (
                    <MemberCell key={member.id} name={member.name} avatar={member.avatar} />
                  ))}
                </div>
                <Pill tone={meet.adminStatus === 'pending' ? 'warn' : meet.adminStatus === 'cancelled' ? 'danger' : 'success'}>
                  {meetAdminLabel(meet.adminStatus)}
                </Pill>
              </header>

              <div className="adm-meet-amount">
                <strong className={cx('adm-meet-status', meet.status)}>{meetUserLabel(meet.status)}</strong>
                <span><CalendarCheck size={13} /> Proposée le {formatDateTime(meet.createdAt)}</span>
                {meet.fundedAt && (
                  <span><HeartHandshake size={13} /> Financée le {formatDateTime(meet.fundedAt)}</span>
                )}
              </div>

              <p className="adm-muted">
                Conversation #{meet.conversationId}
                {meet.decidedAt ? ` · confirmée le ${formatDateTime(meet.decidedAt)}` : ''}
              </p>
              {meet.adminNote && <p className="adm-quote">« {meet.adminNote} »</p>}

              <footer className="adm-meet-foot">
                <button type="button" className="adm-btn adm-btn-primary adm-btn-sm" onClick={() => setSelected(meet)}>
                  <Send size={14} /> Suivre la rencontre
                </button>
              </footer>
            </article>
          ))}
        </div>
      )}

      {pagination && <Pager pagination={pagination} onChange={setPage} />}

      {selected && (
        <MeetDrawer
          meet={selected}
          onClose={() => setSelected(null)}
          onSaved={() => {
            setSelected(null);
            load();
            push('success', 'Rencontre mise à jour.');
          }}
        />
      )}

      {drawOpen && (
        <DrawModal
          candidates={candidates}
          onClose={() => setDrawOpen(false)}
          onDone={(selectedCount) => {
            setDrawOpen(false);
            load();
            push('success', selectedCount ? `${selectedCount} couple${selectedCount === 1 ? '' : 's'} sélectionné${selectedCount === 1 ? '' : 's'} et financé${selectedCount === 1 ? '' : 's'}.` : 'Aucun couple à tirer au sort.');
          }}
        />
      )}
    </div>
  );
}

function DrawModal({ candidates, onClose, onDone }: { candidates: number; onClose: () => void; onDone: (count: number) => void }) {
  const { push } = useToast();
  const [count, setCount] = useState(Math.min(3, candidates));
  const [pending, setPending] = useState(false);

  const draw = async () => {
    setPending(true);
    try {
      const response = await adminApi.drawMeets(count);
      onDone(response.selected.length);
    } catch (err) {
      push('error', err instanceof Error ? err.message : 'Tirage impossible.');
      setPending(false);
    }
  };

  return (
    <div className="adm-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !pending && onClose()}>
      <div className="adm-modal" role="dialog" aria-modal="true" aria-label="Tirage Sankofa">
        <span className="adm-eyebrow"><Dices size={13} /> Tirage Sankofa</span>
        <h2>Financer des rencontres</h2>
        <p>
          {candidates} couple{candidates === 1 ? '' : 's'} confirmé{candidates === 1 ? '' : 's'} participe{candidates === 1 ? '' : 'nt'} au tirage. Combien de couples souhaitez-vous sélectionner ?
        </p>
        <div className="adm-inline-fields">
          <select value={count} onChange={(event) => setCount(Number(event.target.value))} aria-label="Nombre de couples">
            {[1, 2, 3, 4, 5].slice(0, Math.max(1, Math.min(5, candidates))).map((value) => (
              <option key={value} value={value}>{value} couple{value === 1 ? '' : 's'}</option>
            ))}
          </select>
          <button type="button" className="adm-btn adm-btn-primary" onClick={draw} disabled={pending}>
            {pending ? 'Tirage en cours…' : <><Dices size={15} /> Lancer le tirage</>}
          </button>
        </div>
        <ul className="adm-draw-package">
          {PACKAGE.map((item) => (
            <li key={item}><Check size={14} /> {item}</li>
          ))}
        </ul>
        <p className="adm-muted">Les couples tirés au sort sont notifiés immédiatement et leur rencontre passe au statut « financée ».</p>
        <div className="adm-modal-actions">
          <button type="button" className="adm-btn adm-btn-ghost" onClick={onClose} disabled={pending}>Annuler</button>
        </div>
      </div>
    </div>
  );
}

function MeetDrawer({ meet, onClose, onSaved }: { meet: AdminMeet; onClose: () => void; onSaved: () => void }) {
  const { push } = useToast();
  const [adminStatus, setAdminStatus] = useState(meet.adminStatus);
  const [note, setNote] = useState(meet.adminNote);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    adminApi
      .meet(meet.id)
      .then((response) => {
        if (!active) return;
        setAdminStatus(response.meet.adminStatus);
        setNote(response.meet.adminNote);
      })
      .catch((err) => active && setError(err instanceof Error ? err.message : 'Détails indisponibles.'))
      .finally(() => active && setLoading(false));
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [meet.id, onClose]);

  const save = async () => {
    setSaving(true);
    try {
      await adminApi.updateMeet(meet.id, adminStatus, note);
      onSaved();
    } catch (err) {
      push('error', err instanceof Error ? err.message : 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="adm-drawer-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <aside className="adm-drawer" role="dialog" aria-modal="true" aria-label="Suivi de la rencontre">
        <header className="adm-drawer-head">
          <div>
            <span className="adm-eyebrow">Rencontre #{meet.id}</span>
            <h2>{meet.pair.map((member) => member.name).join(' & ')}</h2>
            <small>
              {meetUserLabel(meet.status)}
              {meet.fundedAt ? ` · financée le ${formatDateTime(meet.fundedAt)}` : meet.decidedAt ? ` · confirmée le ${formatDateTime(meet.decidedAt)}` : ''}
            </small>
          </div>
          <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={onClose}>Fermer</button>
        </header>

        <div className="adm-drawer-body">
          {error && <div className="adm-alert adm-alert-error">{error}</div>}

          <div className="adm-timeline">
            <div className="done"><span /> Demande de rencontre</div>
            <div className={meet.decidedAt ? 'done' : 'current'}><span /> Confirmation du couple</div>
            <div className={meet.fundedAt ? 'done' : ''}><span /> Sélection au tirage Sankofa</div>
            <div className={adminStatus === 'completed' ? 'done' : ''}><span /> Rencontre réalisée</div>
          </div>

          <div className="adm-card adm-card-flat">
            <h3 className="adm-section-title"><HeartHandshake size={15} /> Prise en charge Sankofa</h3>
            <ul className="adm-draw-package">
              {PACKAGE.map((item) => (
                <li key={item}><Check size={14} /> {item}</li>
              ))}
            </ul>
            <p className="adm-muted">
              <ShieldCheck size={13} /> Voyage, hôtel, dîner aux chandelles et sécurité sont entièrement financés par la plateforme.
            </p>
          </div>

          <div className="adm-card adm-card-flat">
            <h3 className="adm-section-title">Suivi administratif</h3>
            {loading ? (
              <Loading label="Chargement du suivi…" />
            ) : (
              <>
                <div className="adm-inline-fields">
                  <select value={adminStatus} onChange={(event) => setAdminStatus(event.target.value)} aria-label="Statut de suivi">
                    {adminStatuses.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                  <button type="button" className="adm-btn adm-btn-primary adm-btn-sm" onClick={save} disabled={saving}>
                    {saving ? 'Enregistrement…' : 'Enregistrer'}
                  </button>
                </div>
                <textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  rows={3}
                  placeholder="Note interne (date prévue, lieu, contact du couple, décision plateforme…)"
                />
                <p className="adm-muted">Le couple est notifié automatiquement à chaque changement de statut.</p>
              </>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
