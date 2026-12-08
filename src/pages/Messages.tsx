import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Crown,
  HandCoins,
  LockKeyhole,
  MessageCircle,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, ApiError } from '../lib/api';
import type { Conversation, Message, MessagesResponse } from '../lib/types';
import { cx, dayLabel, formatTime, isPremium, shortDayLabel, timeAgo } from '../lib/utils';
import { containsContact } from '../lib/contacts';
import { Avatar } from '../components/Avatar';
import { KycVerifiedBadge, VerifiedBadge } from '../components/Badges';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { UpgradeDialog } from '../components/UpgradeDialog';

export function MessagesPage() {
  const { id } = useParams();
  const conversationId = id ? Number(id) : null;
  const { me, refresh } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [thread, setThread] = useState<MessagesResponse | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState('');
  const [upgrade, setUpgrade] = useState<'messaging' | null>(null);
  const [meetModal, setMeetModal] = useState(false);
  const [meetPending, setMeetPending] = useState<'propose' | 'accept' | 'decline' | null>(null);

  const lastTsRef = useRef<string | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const startedRef = useRef(false);
  const messageCountRef = useRef(0);

  const loadList = useCallback(
    async (initial = false) => {
      if (initial) setLoadingList(true);
      try {
        const response = await api.conversations();
        setConversations(response.items);
      } catch {
        if (initial) push('error', 'Impossible de charger vos conversations.');
      } finally {
        if (initial) setLoadingList(false);
      }
    },
    [push],
  );

  useEffect(() => {
    loadList(true);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') loadList(false);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [loadList]);

  useEffect(() => {
    if (!conversationId || Number.isNaN(conversationId)) {
      setThread(null);
      return;
    }
    let active = true;
    lastTsRef.current = null;
    messageCountRef.current = 0;
    setThread(null);
    setLoadingThread(true);

    const fetchThread = async (initial: boolean) => {
      try {
        const response = await api.messages(conversationId, initial ? undefined : lastTsRef.current ?? undefined);
        if (!active) return;
        setThread((current) => {
          const applyReceipts = (messages: Message[]) => {
            const readUpTo = response.readUpTo;
            if (!readUpTo) return messages;
            // Accusés de lecture : tous mes messages jusqu'à cette date sont lus.
            return messages.map((message) =>
              message.mine && !message.readAt && message.createdAt <= readUpTo
                ? { ...message, readAt: readUpTo }
                : message,
            );
          };
          if (initial || !current) return { ...response, messages: applyReceipts(response.messages) };
          if (!response.messages.length) {
            return {
              ...current,
              messages: applyReceipts(current.messages),
              other: response.other,
              matched: response.matched,
              canMessage: response.canMessage,
              meet: response.meet,
            };
          }
          const known = new Set(current.messages.map((item) => item.id));
          const merged = [...current.messages, ...response.messages.filter((message) => !known.has(message.id))];
          merged.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
          return { ...current, ...response, messages: applyReceipts(merged) };
        });
        if (response.messages.length) {
          lastTsRef.current = response.messages[response.messages.length - 1].createdAt;
        }
        const hasIncoming = response.messages.some((message) => !message.mine);
        if (initial || hasIncoming) {
          await api.readConversation(conversationId);
          refresh();
          loadList(false);
        }
      } catch (err) {
        if (active && initial) {
          push('error', err instanceof ApiError ? err.message : 'Conversation indisponible.');
        }
      } finally {
        if (active) setLoadingThread(false);
      }
    };

    fetchThread(true);
    // Rafraîchissement rapide quand la conversation est visible, aucun en arrière-plan.
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') fetchThread(false);
    }, 4000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') fetchThread(false);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [conversationId, push, refresh, loadList]);

  useEffect(() => {
    const count = thread?.messages.length ?? 0;
    if (count > messageCountRef.current) {
      endRef.current?.scrollIntoView({ behavior: messageCountRef.current === 0 ? 'auto' : 'smooth', block: 'end' });
    }
    messageCountRef.current = count;
  }, [thread]);

  const to = searchParams.get('to');
  useEffect(() => {
    if (!to || conversationId || startedRef.current) return;
    startedRef.current = true;
    api
      .startConversation(Number(to))
      .then((response) => navigate(`/messages/${response.conversationId}`, { replace: true }))
      .catch((err) => {
        startedRef.current = false;
        if (err instanceof ApiError && err.code === 'PREMIUM_REQUIRED') setUpgrade('messaging');
        else push('error', err instanceof ApiError ? err.message : 'Impossible d’ouvrir la conversation.');
      });
  }, [to, conversationId, navigate, push]);

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    const text = draft.trim();
    if (!conversationId || !text || sending) return;
    setSending(true);
    // Le brouillon est vidé tout de suite (sensation d'instantané) et restauré en cas d'échec.
    setDraft('');
    try {
      const response = await api.sendMessage(conversationId, text);
      if (response.message.contactMasked) {
        push('info', 'Coordonnées masquées : elles ne seront visibles que lorsque vous serez tous les deux Gold ou Platinum.');
      }
      setThread((current) => {
        if (!current) return current;
        if (current.messages.some((message) => message.id === response.message.id)) return current;
        return { ...current, messages: [...current.messages, response.message] };
      });
      lastTsRef.current = response.message.createdAt;
      messageCountRef.current += 1;
      loadList(false);
    } catch (err) {
      setDraft((current) => current || text);
      if (err instanceof ApiError && err.code === 'PREMIUM_REQUIRED') setUpgrade('messaging');
      else push('error', err instanceof ApiError ? err.message : 'Message non envoyé.');
    } finally {
      setSending(false);
      composerRef.current?.focus();
    }
  };

  const proposeMeet = async () => {
    if (!conversationId || meetPending) return;
    setMeetPending('propose');
    try {
      const response = await api.proposeMeet(conversationId);
      setThread((current) => (current ? { ...current, meet: response.meet } : current));
      setMeetModal(false);
      push('success', `Demande de rencontre envoyée à ${other?.firstName ?? 'votre match'}.`);
    } catch (err) {
      push('error', err instanceof ApiError ? err.message : 'Demande impossible pour le moment.');
    } finally {
      setMeetPending(null);
    }
  };

  const respondMeet = async (action: 'accept' | 'decline') => {
    const meet = thread?.meet;
    if (!meet || meetPending) return;
    setMeetPending(action);
    try {
      if (action === 'accept') {
        const response = await api.acceptMeet(meet.id);
        setThread((current) => (current ? { ...current, meet: response.meet } : current));
        push('success', 'Rencontre confirmée : votre couple participe au tirage Sankofa.');
        loadList(false);
      } else {
        const response = await api.declineMeet(meet.id);
        setThread((current) => (current ? { ...current, meet: response.meet } : current));
        push('info', 'Demande de rencontre déclinée.');
      }
    } catch (err) {
      push('error', err instanceof ApiError ? err.message : 'Action impossible pour le moment.');
    } finally {
      setMeetPending(null);
    }
  };

  useEffect(() => {
    const element = composerRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`;
  }, [draft]);

  const filtered = conversations.filter((conversation) => {
    if (!search.trim()) return true;
    const haystack = `${conversation.other.firstName} ${conversation.other.city} ${conversation.other.country}`.toLowerCase();
    return haystack.includes(search.trim().toLowerCase());
  });

  const other = thread?.other ?? null;
  const meet = thread?.meet ?? null;
  const canProposeMeet = !!thread?.matched && (!meet || meet.status === 'declined');
  const premium = isPremium(me?.user.plan);

  return (
    <div className="messages-page">
      <header className="page-head messages-head">
        <div>
          <span className="eyebrow"><MessageCircle size={14} /> Messagerie</span>
          <h1>Vos conversations</h1>
          <p>Les mots justes, au bon moment. Vos échanges restent privés.</p>
        </div>
        <span className="messages-secure"><ShieldCheck size={15} /> Chiffré en transit</span>
      </header>

      <div className={cx('messages-layout', !!conversationId && 'thread-open')}>
        <aside className="thread-list">
          <div className="thread-search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Rechercher une conversation"
              aria-label="Rechercher une conversation"
            />
          </div>

          {loadingList ? (
            <div className="thread-list-loading">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="thread-item skeleton-row">
                  <span className="skeleton-avatar" />
                  <div><span className="skeleton-line" /><span className="skeleton-line short" /></div>
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="thread-empty">
              <MessageCircle size={22} />
              <strong>{conversations.length ? 'Aucun résultat' : 'Pas encore de conversation'}</strong>
              <p>{conversations.length ? 'Essayez un autre prénom ou une autre ville.' : 'Quand vous matchez, la conversation apparaît ici.'}</p>
              {!conversations.length && <Link to="/decouvrir" className="btn btn-outline btn-sm">Découvrir des profils</Link>}
            </div>
          ) : (
            <ul className="thread-items">
              {filtered.map((conversation) => (
                <li key={conversation.id}>
                  <Link
                    to={`/messages/${conversation.id}`}
                    className={cx('thread-item', conversation.id === conversationId && 'active')}
                  >
                    <Avatar
                      src={conversation.other.avatar}
                      name={conversation.other.firstName}
                      size="md"
                      online={conversation.other.online}
                    />
                    <div className="thread-item-body">
                      <div className="thread-item-top">
                        <strong>{conversation.other.firstName}</strong>
                        <span>{conversation.lastMessage ? shortDayLabel(conversation.lastMessage.createdAt) : timeAgo(conversation.createdAt)}</span>
                      </div>
                      <div className="thread-item-bottom">
                        <span className={cx(!conversation.lastMessage && 'muted')}>
                          {conversation.lastMessage
                            ? <>
                                {conversation.lastMessage.senderId === me?.user.id ? 'Vous : ' : ''}
                                {conversation.lastMessage.body}
                              </>
                            : conversation.matched
                              ? 'Vous vous êtes plu ! Dites bonjour.'
                              : 'Démarrez la conversation.'}
                        </span>
                        {conversation.unreadCount > 0 && <span className="unread-pill">{conversation.unreadCount}</span>}
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section className="thread">
          {!conversationId ? (
            <div className="thread-placeholder">
              <span className="thread-placeholder-icon"><MessageCircle size={26} /></span>
              <h2>Sélectionnez une conversation</h2>
              <p>Vos échanges avec vos matchs s’affichent ici. Choisissez une conversation pour continuer.</p>
              {!conversations.length && (
                <Link to="/decouvrir" className="btn btn-primary btn-sm">Trouver des profils</Link>
              )}
            </div>
          ) : loadingThread && !thread ? (
            <div className="thread-loading">Ouverture de la conversation…</div>
          ) : !thread || !other ? (
            <EmptyState
              icon={MessageCircle}
              title="Conversation introuvable"
              text="Cette conversation n’existe plus ou ne vous est pas accessible."
              action={{ label: 'Retour à la messagerie', to: '/messages' }}
            />
          ) : (
            <>
              <header className="thread-head">
                <Link to="/messages" className="thread-back" aria-label="Retour aux conversations"><ArrowLeft size={18} /></Link>
                <Link to={`/profil/${other.id}`} className="thread-head-profile">
                  <Avatar src={other.avatar} name={other.firstName} size="sm" online={other.online} />
                  <div>
                    <strong>
                      {other.firstName}{other.age ? `, ${other.age}` : ''}{' '}
                      {other.kycVerified ? <KycVerifiedBadge compact /> : other.verified && <VerifiedBadge compact />}
                    </strong>
                    <span>{other.online ? 'En ligne' : lastSeen(other.lastActive)} · {other.city}</span>
                  </div>
                </Link>
                <div className="thread-head-actions">
                  {thread.matched && <span className="match-chip"><Sparkles size={13} /> Match</span>}
                  {canProposeMeet && (
                    <button type="button" className="btn btn-outline btn-sm meet-cta" onClick={() => setMeetModal(true)}>
                      <HandCoins size={15} /> Se rencontrer
                    </button>
                  )}
                  <Link to={`/profil/${other.id}`} className="btn btn-ghost btn-sm">Voir le profil</Link>
                </div>
              </header>

              {meet && meet.status !== 'declined' && (
                <div className={cx('meet-banner', meet.status)}>
                  <span className="meet-banner-icon">
                    {meet.status === 'funded' ? <Users size={19} /> : <HandCoins size={19} />}
                  </span>
                  <div className="meet-banner-body">
                    {meet.status === 'funded' ? (
                      <>
                        <strong>Votre rencontre est financée par Sankofa.</strong>
                        <p>
                          Voyage, hôtel, dîner aux chandelles et sécurité : tout est pris en charge par la plateforme.
                          L’équipe Sankofa vous contacte pour organiser ce moment.
                        </p>
                      </>
                    ) : meet.status === 'accepted' ? (
                      <>
                        <strong>Rencontre confirmée : vous participez au tirage Sankofa.</strong>
                        <p>
                          Chaque mois, plusieurs couples sont tirés au sort et voient leur rencontre entièrement
                          financée : voyage, hôtel, dîner aux chandelles et sécurité.
                        </p>
                      </>
                    ) : meet.mine ? (
                      <>
                        <strong>Demande de rencontre envoyée à {other.firstName}.</strong>
                        <p>Dès sa confirmation, votre rencontre entre dans le tirage Sankofa.</p>
                      </>
                    ) : (
                      <>
                        <strong>{other.firstName} vous propose de vous rencontrer.</strong>
                        <p>
                          En confirmant, votre couple entre dans le tirage Sankofa : voyage, hôtel, dîner aux chandelles
                          et sécurité financés par la plateforme.
                        </p>
                      </>
                    )}
                  </div>
                  <div className="meet-banner-actions">
                    {meet.status === 'funded' ? (
                      <span className="meet-funded-badge"><Check size={13} /> Prise en charge validée</span>
                    ) : meet.status === 'accepted' ? (
                      <span className="meet-funded-badge"><Sparkles size={13} /> Dans le tirage</span>
                    ) : meet.mine ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => respondMeet('decline')}
                        disabled={!!meetPending}
                      >
                        {meetPending === 'decline' ? 'Annulation…' : 'Annuler'}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => respondMeet('accept')}
                          disabled={!!meetPending}
                        >
                          {meetPending === 'accept' ? 'Confirmation…' : 'Confirmer'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => respondMeet('decline')}
                          disabled={!!meetPending}
                        >
                          Refuser
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              <div className="thread-messages" role="log" aria-live="polite" aria-label={`Conversation avec ${other.firstName}`}>
                {thread.messages.length === 0 && (
                  <div className="thread-start">
                    <Avatar src={other.avatar} name={other.firstName} size="lg" />
                    <h3>Dites bonjour à {other.firstName}</h3>
                    <p>Un premier message simple et sincère fait toujours plaisir.</p>
                    {thread.canMessage && (
                      <div className="thread-suggestions">
                        {[`Bonjour ${other.firstName}, ravi(e) de vous rencontrer ici.`, `Salut ${other.firstName} ! Qu’est-ce qui vous fait sourire aujourd’hui ?`].map((suggestion) => (
                          <button key={suggestion} type="button" className="chip" onClick={() => setDraft(suggestion)}>
                            {suggestion}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {thread.messages.map((message, index) => {
                  const previous = thread.messages[index - 1];
                  const newDay = !previous || dayLabel(previous.createdAt) !== dayLabel(message.createdAt);
                  return (
                    <div key={message.id}>
                      {newDay && <div className="message-day"><span>{dayLabel(message.createdAt)}</span></div>}
                      <MessageBubble message={message} premium={premium} onUpgrade={() => setUpgrade('messaging')} />
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>

              {thread.canMessage ? (
                <form className="composer" onSubmit={send}>
                  {!thread.contactsAllowed && containsContact(draft) && (
                    <div className="composer-contact-warning" role="status">
                      <LockKeyhole size={15} aria-hidden="true" />
                      <span>
                        Ce numéro ou cette adresse sera <strong>masqué</strong> : l’échange de coordonnées est réservé
                        aux conversations où vous êtes <strong>tous les deux Gold ou Platinum</strong>.
                        {!premium && (
                          <> <button type="button" className="text-link" onClick={() => setUpgrade('messaging')}>Passer Gold</button></>
                        )}
                      </span>
                    </div>
                  )}
                  <textarea
                    ref={composerRef}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    aria-label={`Message pour ${other.firstName}`}
                    onKeyDown={(event) => {
                      // Pas d'envoi pendant une composition IME (accents, claviers asiatiques, mobile).
                      if (event.nativeEvent.isComposing) return;
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault();
                        send();
                      }
                    }}
                    placeholder={`Écrire à ${other.firstName}…`}
                    rows={1}
                    maxLength={2000}
                  />
                  <div className="composer-foot">
                    <span className={cx(draft.length > 1800 && 'composer-count-warn')}>
                      {draft.length}/2000 · Entrée pour envoyer, Maj+Entrée pour aller à la ligne
                    </span>
                    <button type="submit" className="composer-send" disabled={!draft.trim() || sending} aria-label="Envoyer">
                      <Send size={17} />
                    </button>
                  </div>
                </form>
              ) : (
                <div className="composer-locked">
                  <LockKeyhole size={18} />
                  <div>
                    <strong>La messagerie est réservée à vos matchs</strong>
                    <span>Passez Gold pour écrire à tous les profils, même sans match.</span>
                  </div>
                  <button type="button" className="btn btn-gold btn-sm" onClick={() => setUpgrade('messaging')}>
                    <Crown size={14} /> Débloquer
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      <Modal open={meetModal && !!other} onClose={meetPending ? () => undefined : () => setMeetModal(false)} size="sm">
        <div className="meet-modal">
          <span className="meet-modal-icon"><HandCoins size={24} /></span>
          <h2>Organiser votre rencontre</h2>
          <p>
            Sankofa croit aux rencontres qui deviennent réelles. Chaque mois, plusieurs couples sont tirés au sort et
            leur rencontre est entièrement financée par la plateforme.
          </p>
          <ul className="meet-modal-list">
            <li><Check size={15} /> <span><strong>Voyage, hôtel, dîner aux chandelles et sécurité</strong> entièrement financés par Sankofa.</span></li>
            <li><Check size={15} /> <span>Chaque mois, plusieurs couples confirmés sont tirés au sort.</span></li>
            <li><Check size={15} /> <span>Si votre couple est sélectionné, notre équipe organise tout avec vous.</span></li>
          </ul>
          <p className="meet-modal-note">
            Votre partenaire devra confirmer. Vous pouvez annuler la demande tant qu’elle est en attente.
          </p>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setMeetModal(false)} disabled={!!meetPending}>
              Plus tard
            </button>
            <button type="button" className="btn btn-primary" onClick={proposeMeet} disabled={!!meetPending}>
              {meetPending === 'propose' ? 'Envoi…' : 'Proposer la rencontre'}
            </button>
          </div>
        </div>
      </Modal>

      <UpgradeDialog open={!!upgrade} context={upgrade ?? 'messaging'} onClose={() => setUpgrade(null)} />
    </div>
  );
}

function lastSeen(value: string | null | undefined): string {
  return value ? `Vu ${timeAgo(value)}` : 'Récemment actif';
}

function MessageBubble({ message, premium, onUpgrade }: { message: Message; premium: boolean; onUpgrade: () => void }) {
  return (
    <div className={cx('message-row', message.mine ? 'mine' : 'theirs')}>
      <div className="message-bubble">
        <p>{message.body}</p>
        {message.contactMasked && (
          <button type="button" className="message-masked-note" onClick={onUpgrade}>
            <LockKeyhole size={12} aria-hidden="true" />
            Coordonnées visibles quand vous serez tous les deux Gold
          </button>
        )}
        <span className="message-meta">
          {formatTime(message.createdAt)}
          {message.mine && premium && (
            <span className={cx('read-meta', message.readAt && 'is-read')}>
              {message.readAt ? <><CheckCheck size={13} aria-hidden="true" /> Lu</> : <><Check size={13} aria-hidden="true" /> Envoyé</>}
            </span>
          )}
        </span>
      </div>
    </div>
  );
}
