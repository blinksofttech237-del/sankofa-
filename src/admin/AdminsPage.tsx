import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Plus, ShieldCheck, UserCog, UserPlus, X } from 'lucide-react';
import { adminApi, type Admin } from './api';
import { useAdmin } from './AdminAuthContext';
import { EmptyState, Loading, Pill, formatDateTime, roleLabel } from './ui';
import { useToast } from '../context/ToastContext';
import { cx } from '../lib/utils';

const roles = ['superadmin', 'moderator', 'support'];

export function AdminsPage() {
  const { admin: current } = useAdmin();
  const { push } = useToast();
  const [items, setItems] = useState<Admin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState('');
  const [passwordFor, setPasswordFor] = useState<number | null>(null);
  const [password, setPassword] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [role, setRole] = useState('moderator');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await adminApi.admins();
      setItems(response.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Administrateurs · Administration Sankofa';
    load();
  }, [load]);

  if (current?.role !== 'superadmin') {
    return (
      <EmptyState
        title="Accès réservé"
        text="Seuls les super administrateurs peuvent gérer l’équipe. Contactez un super administrateur si vous avez besoin d’un accès."
        icon={ShieldCheck}
      />
    );
  }

  const create = async (event: FormEvent) => {
    event.preventDefault();
    setBusy('create');
    try {
      await adminApi.createAdmin({ name: name.trim(), email: email.trim(), password: newPassword, role });
      push('success', 'Administrateur créé.');
      setName('');
      setEmail('');
      setNewPassword('');
      setRole('moderator');
      setShowCreate(false);
      await load();
    } catch (err) {
      push('error', err instanceof Error ? err.message : 'Création impossible.');
    } finally {
      setBusy('');
    }
  };

  const patch = async (admin: Admin, payload: Record<string, unknown>, message: string) => {
    setBusy(`${admin.id}`);
    try {
      await adminApi.updateAdmin(admin.id, payload);
      push('success', message);
      await load();
    } catch (err) {
      push('error', err instanceof Error ? err.message : 'Mise à jour impossible.');
    } finally {
      setBusy('');
    }
  };

  const resetPassword = async (admin: Admin) => {
    if (password.length < 12 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      push('error', 'Le mot de passe doit contenir au moins 12 caractères, dont une lettre et un chiffre.');
      return;
    }
    await patch(admin, { password }, 'Mot de passe réinitialisé.');
    setPasswordFor(null);
    setPassword('');
  };

  return (
    <div className="adm-stack">
      <div className="adm-toolbar">
        <span className="adm-muted">{items.length} compte{items.length > 1 ? 's' : ''} administrateur{items.length > 1 ? 's' : ''}</span>
        <button type="button" className="adm-btn adm-btn-primary adm-btn-sm" onClick={() => setShowCreate((value) => !value)}>
          {showCreate ? <X size={15} /> : <Plus size={15} />} {showCreate ? 'Fermer' : 'Nouvel administrateur'}
        </button>
      </div>

      {error && <div className="adm-alert adm-alert-error">{error}</div>}

      {showCreate && (
        <section className="adm-card">
          <div className="adm-card-head">
            <div>
              <h2>Créer un accès</h2>
              <p>Choisissez le niveau de responsabilité selon les missions.</p>
            </div>
            <span className="adm-feed-icon adm-feed-icon-clay"><UserPlus size={16} /></span>
          </div>
          <form className="adm-form" onSubmit={create}>
            <div className="adm-form-row">
              <label className="adm-field">
                <span>Nom complet</span>
                <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} placeholder="Awa Diallo" />
              </label>
              <label className="adm-field">
                <span>Adresse e-mail</span>
                <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required placeholder="awa@sankofa.app" />
              </label>
            </div>
            <div className="adm-form-row">
              <label className="adm-field">
                <span>Mot de passe</span>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                  minLength={12}
                  maxLength={72}
                  placeholder="12 caractères, lettres et chiffres"
                />
              </label>
              <label className="adm-field">
                <span>Rôle</span>
                <select value={role} onChange={(event) => setRole(event.target.value)}>
                  {roles.map((value) => <option key={value} value={value}>{roleLabel(value)}</option>)}
                </select>
              </label>
            </div>
            <div className="adm-inline-fields">
              <button type="submit" className="adm-btn adm-btn-primary adm-btn-sm" disabled={busy === 'create'}>
                {busy === 'create' ? 'Création…' : 'Créer l’administrateur'}
              </button>
            </div>
          </form>
        </section>
      )}

      {loading ? (
        <Loading />
      ) : (
        <section className="adm-card adm-card-flush">
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Administrateur</th>
                  <th>Rôle</th>
                  <th>Statut</th>
                  <th>Dernière connexion</th>
                  <th>Créé le</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.map((admin) => {
                  const self = admin.id === current.id;
                  return [
                    <tr key={admin.id}>
                      <td>
                        <div className="adm-member">
                          <span className="adm-avatar">{admin.name.slice(0, 1).toUpperCase()}</span>
                          <span>
                            <strong>{admin.name}{self && <span className="adm-self">vous</span>}</strong>
                            <small>{admin.email}</small>
                          </span>
                        </div>
                      </td>
                      <td>
                        {self ? (
                          <Pill tone="plum">{roleLabel(admin.role)}</Pill>
                        ) : (
                          <select
                            className="adm-select-inline"
                            value={admin.role}
                            disabled={busy === String(admin.id)}
                            onChange={(event) => patch(admin, { role: event.target.value }, 'Rôle mis à jour.')}
                          >
                            {roles.map((value) => <option key={value} value={value}>{roleLabel(value)}</option>)}
                          </select>
                        )}
                      </td>
                      <td>{admin.active ? <Pill tone="success">Actif</Pill> : <Pill tone="danger">Désactivé</Pill>}</td>
                      <td className="adm-cell-muted">{formatDateTime(admin.lastLogin)}</td>
                      <td className="adm-cell-muted">{formatDateTime(admin.createdAt)}</td>
                      <td className="adm-cell-right">
                        <div className="adm-inline-fields">
                          <button
                            type="button"
                            className="adm-btn adm-btn-ghost adm-btn-sm"
                            onClick={() => {
                              setPasswordFor(passwordFor === admin.id ? null : admin.id);
                              setPassword('');
                            }}
                          >
                            <KeyRound size={14} /> Mot de passe
                          </button>
                          {!self && (
                            <button
                              type="button"
                              className={cx('adm-btn', 'adm-btn-sm', admin.active ? 'adm-btn-danger' : 'adm-btn-primary')}
                              disabled={busy === String(admin.id)}
                              onClick={() => patch(admin, { active: !admin.active }, admin.active ? 'Accès désactivé.' : 'Accès réactivé.')}
                            >
                              {admin.active ? 'Désactiver' : 'Réactiver'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>,
                    passwordFor === admin.id && (
                      <tr key={`${admin.id}-password`} className="adm-row-sub">
                        <td colSpan={6}>
                          <div className="adm-inline-fields">
                            <UserCog size={15} />
                            <input
                              type="password"
                              value={password}
                              onChange={(event) => setPassword(event.target.value)}
                              placeholder={`Nouveau mot de passe pour ${admin.name}`}
                              minLength={12}
                              autoFocus
                            />
                            <button type="button" className="adm-btn adm-btn-primary adm-btn-sm" onClick={() => resetPassword(admin)}>
                              Réinitialiser
                            </button>
                            <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={() => setPasswordFor(null)}>
                              Annuler
                            </button>
                          </div>
                        </td>
                      </tr>
                    ),
                  ];
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
