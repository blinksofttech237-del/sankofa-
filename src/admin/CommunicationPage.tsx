import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Megaphone, Send, Users } from 'lucide-react';
import { adminApi } from './api';
import { EmptyState, Loading, formatDateTime } from './ui';
import { useToast } from '../context/ToastContext';
import { cx } from '../lib/utils';

const audiences = [
  { value: 'all', label: 'Tous les membres', hint: 'Y compris les comptes suspendus.' },
  { value: 'active', label: 'Membres actifs', hint: 'Comptes non suspendus.' },
  { value: 'free', label: 'Offre Standard', hint: 'Membres sans abonnement premium.' },
  { value: 'gold', label: 'Offre Gold', hint: 'Abonnés Gold.' },
  { value: 'platinum', label: 'Offre Platinum', hint: 'Abonnés Platinum.' },
  { value: 'verified', label: 'Profils vérifiés', hint: 'Membres avec badge de vérification.' },
  { value: 'suspended', label: 'Comptes suspendus', hint: 'Pour informer d’une sanction ou d’une réactivation.' },
];

const links = [
  { value: '/', label: 'Accueil' },
  { value: '/decouvrir', label: 'Découvrir' },
  { value: '/matchs', label: 'Matchs' },
  { value: '/messages', label: 'Messages' },
  { value: '/tarifs', label: 'Tarifs' },
  { value: '/notifications', label: 'Notifications' },
];

interface BroadcastEntry {
  id: number;
  adminName: string;
  details: string;
  createdAt: string;
}

export function CommunicationPage() {
  const { push } = useToast();
  const [audience, setAudience] = useState('active');
  const [recipients, setRecipients] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [link, setLink] = useState('/');
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [recent, setRecent] = useState<BroadcastEntry[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(true);

  const loadRecipients = useCallback(async (value: string) => {
    setRecipients(null);
    try {
      const response = await adminApi.audience(value);
      setRecipients(response.recipients);
    } catch {
      setRecipients(null);
    }
  }, []);

  const loadRecent = useCallback(async () => {
    try {
      const response = await adminApi.audit({ q: 'broadcast.send', limit: 8 });
      setRecent(response.items as BroadcastEntry[]);
    } catch {
      setRecent([]);
    } finally {
      setLoadingRecent(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Communication · Administration Sankofa';
    loadRecent();
  }, [loadRecent]);

  useEffect(() => {
    loadRecipients(audience);
  }, [audience, loadRecipients]);

  useEffect(() => {
    setConfirming(false);
  }, [title, body, link, audience]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!title.trim() || !body.trim()) {
      setError('Le titre et le message sont obligatoires.');
      return;
    }
    setConfirming(true);
  };

  const send = async () => {
    setSending(true);
    setError('');
    try {
      const response = await adminApi.broadcast({ title: title.trim(), body: body.trim(), link, audience });
      push('success', `Notification envoyée à ${response.recipients} membre${response.recipients > 1 ? 's' : ''}.`);
      setTitle('');
      setBody('');
      setLink('/');
      setConfirming(false);
      loadRecent();
      loadRecipients(audience);
    } catch (err) {
      push('error', err instanceof Error ? err.message : 'Envoi impossible.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="adm-split adm-split-comms">
      <section className="adm-card">
        <div className="adm-card-head">
          <div>
            <h2>Nouvelle diffusion</h2>
            <p>Envoie une notification dans l’application aux membres choisis.</p>
          </div>
          <span className="adm-audience-badge"><Users size={14} /> {recipients === null ? '…' : recipients}</span>
        </div>

        <form className="adm-stack adm-form" onSubmit={onSubmit}>
          <label className="adm-field">
            <span>Audience</span>
            <select value={audience} onChange={(event) => setAudience(event.target.value)}>
              {audiences.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <small>{audiences.find((option) => option.value === audience)?.hint}</small>
          </label>

          <label className="adm-field">
            <span>Titre</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={140}
              placeholder="Ex. Les rencontres Sankofa reviennent ce week-end"
              required
            />
          </label>

          <label className="adm-field">
            <span>Message</span>
            <textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              maxLength={1000}
              rows={5}
              placeholder="Rédigez votre message…"
              required
            />
            <small>{body.length}/1000 caractères</small>
          </label>

          <label className="adm-field">
            <span>Lien d’action</span>
            <select value={link} onChange={(event) => setLink(event.target.value)}>
              {links.map((option) => (
                <option key={option.value} value={option.value}>{option.label} ({option.value})</option>
              ))}
            </select>
          </label>

          {error && <div className="adm-alert adm-alert-error">{error}</div>}

          {confirming ? (
            <div className="adm-confirm">
              <p>
                Envoyer <strong>« {title} »</strong> à <strong>{recipients ?? '…'} membre{(recipients ?? 0) > 1 ? 's' : ''}</strong> ?
                Cette action insère une notification pour chaque destinataire.
              </p>
              <div className="adm-inline-fields">
                <button type="button" className="adm-btn adm-btn-primary adm-btn-sm" onClick={send} disabled={sending}>
                  <Send size={15} /> {sending ? 'Envoi…' : 'Confirmer l’envoi'}
                </button>
                <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={() => setConfirming(false)} disabled={sending}>
                  Annuler
                </button>
              </div>
            </div>
          ) : (
            <button type="submit" className="adm-btn adm-btn-primary" disabled={recipients === 0}>
              <Send size={16} /> Préparer l’envoi
            </button>
          )}
        </form>
      </section>

      <section className="adm-card">
        <div className="adm-card-head">
          <div>
            <h2>Dernières diffusions</h2>
            <p>Historique issu du journal d’audit.</p>
          </div>
        </div>
        <div className="adm-preview">
          <span className="adm-preview-icon"><Megaphone size={18} /></span>
          <div>
            <strong>{title || 'Titre de votre notification'}</strong>
            <p>{body || 'Le message apparaîtra ici pour vous aider à visualiser le rendu dans l’application.'}</p>
          </div>
        </div>

        {loadingRecent ? (
          <Loading label="Chargement de l’historique…" />
        ) : recent.length === 0 ? (
          <EmptyState title="Aucune diffusion" text="Vos envois apparaîtront ici." icon={Megaphone} />
        ) : (
          <ul className="adm-feed">
            {recent.map((entry) => (
              <li key={entry.id}>
                <span className={cx('adm-feed-icon', 'adm-feed-icon-clay')}><Send size={14} /></span>
                <div>
                  <strong>{entry.details}</strong>
                  <small>{entry.adminName} · {formatDateTime(entry.createdAt)}</small>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
