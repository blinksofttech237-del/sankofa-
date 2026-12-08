import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Crown,
  Heart,
  Inbox,
  LockKeyhole,
  MessageCircle,
  Send,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, ApiError } from '../lib/api';
import type { LikesReceivedResponse, MatchItem, Profile } from '../lib/types';
import { cx, formatDate, planLabel, shortDayLabel, timeAgo } from '../lib/utils';
import { Avatar } from '../components/Avatar';
import { CompatRing, KycVerifiedBadge, VerifiedBadge } from '../components/Badges';
import { EmptyState } from '../components/EmptyState';
import { MatchModal } from '../components/MatchModal';
import { UpgradeDialog } from '../components/UpgradeDialog';

type TabKey = 'recus' | 'envoyes' | 'matchs';

const tabs: { key: TabKey; label: string; icon: typeof Inbox }[] = [
  { key: 'recus', label: 'Likes reçus', icon: Inbox },
  { key: 'envoyes', label: 'Likes envoyés', icon: Send },
  { key: 'matchs', label: 'Mes matchs', icon: Heart },
];

export function MatchesPage() {
  const { me, refresh } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const tab: TabKey = requestedTab === 'envoyes' || requestedTab === 'matchs' ? requestedTab : 'recus';

  const [received, setReceived] = useState<LikesReceivedResponse | null>(null);
  const [sent, setSent] = useState<Profile[]>([]);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [upgrade, setUpgrade] = useState<'likes' | null>(null);
  const [matchInfo, setMatchInfo] = useState<{ profile: Profile; conversationId: number | null } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [receivedData, sentData, matchData] = await Promise.all([
        api.likesReceived(),
        api.likesSent(),
        api.matches(),
      ]);
      setReceived(receivedData);
      setSent(sentData.items);
      setMatches(matchData.items);
    } catch {
      push('error', 'Impossible de charger vos matchs pour le moment.');
    } finally {
      setLoading(false);
    }
  }, [push]);

  useEffect(() => {
    load();
  }, [load]);

  const setTab = (key: TabKey) => {
    setSearchParams(key === 'recus' ? {} : { tab: key }, { replace: true });
  };

  const isFree = me?.user.plan === 'free';
  const locked = isFree && (received?.locked ?? false);
  const counts = useMemo(
    () => ({
      recus: received?.count ?? 0,
      envoyes: sent.length,
      matchs: matches.length,
    }),
    [received, sent, matches],
  );

  const likeBack = async (target: Profile) => {
    setBusyId(target.id);
    try {
      const response = await api.like(target.id, 'like');
      if (response.matchedNow) {
        setMatchInfo({ profile: target, conversationId: response.conversationId });
      } else {
        push('success', `Votre like a été envoyé à ${target.firstName}.`);
      }
      await load();
      refresh();
    } catch (err) {
      push('error', err instanceof ApiError ? err.message : 'Action impossible.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="matches-page">
      <header className="page-head">
        <div>
          <span className="eyebrow"><Heart size={14} fill="currentColor" /> Votre cercle</span>
          <h1>Matchs & likes</h1>
          <p>Les personnes qui ont fait le premier pas, celles que vous avez choisies, et celles avec qui tout commence.</p>
        </div>
        <div className="matches-plan">
          <span>Formule <strong>{planLabel(me?.user.plan)}</strong></span>
          {isFree && (
            <Link to="/tarifs" className="btn btn-gold btn-sm">
              <Crown size={14} /> Débloquer
            </Link>
          )}
        </div>
      </header>

      <div className="tabs" role="tablist">
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              className={cx('tab', tab === item.key && 'active')}
              onClick={() => setTab(item.key)}
            >
              <Icon size={16} />
              {item.label}
              <span className="tab-count">{counts[item.key]}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="match-skeleton">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="skeleton-card slim">
              <span className="skeleton-media" />
              <span className="skeleton-line" />
              <span className="skeleton-line short" />
            </div>
          ))}
        </div>
      ) : (
        <>
          {tab === 'recus' && (
            <>
              {locked && (
                <div className="locked-banner">
                  <span className="locked-banner-icon"><LockKeyhole size={18} /></span>
                  <div>
                    <strong>{received?.count} personne{(received?.count ?? 0) > 1 ? 's se sont' : ' s’est'} déjà intéressée{(received?.count ?? 0) > 1 ? 's' : ''} à vous</strong>
                    <span>Avec Gold, découvrez qui vous a liké et répondez en un geste.</span>
                  </div>
                  <button type="button" className="btn btn-gold btn-sm" onClick={() => setUpgrade('likes')}>
                    Voir qui <ArrowRight size={15} />
                  </button>
                </div>
              )}

              {received && received.items.length > 0 ? (
                <div className="like-grid">
                  {received.items.map((item) => {
                    const isLocked = !!item.locked;
                    const initialsName = item.firstName || '?';
                    return (
                      <article key={item.id} className={cx('like-card', isLocked && 'is-locked')}>
                        <div className="like-card-media">
                          <img src={item.avatar} alt={isLocked ? 'Photo masquée' : `Photo de ${initialsName}`} className={isLocked ? 'blurred' : ''} />
                          {isLocked && (
                            <button type="button" className="like-lock" onClick={() => setUpgrade('likes')}>
                              <LockKeyhole size={20} />
                              <span>Débloquer</span>
                            </button>
                          )}
                          {item.kind === 'super' && (
                            <span className="like-kind"><Star size={12} fill="currentColor" /> Coup de cœur</span>
                          )}
                          {item.online && <span className="like-online" />}
                        </div>
                        <div className="like-card-body">
                          <strong>
                            {initialsName}, {item.age}
                            {item.kycVerified ? <KycVerifiedBadge compact /> : item.verified && <VerifiedBadge compact />}
                          </strong>
                          {isLocked ? (
                            <>
                              <span className="blur-text">{item.city}, {item.country}</span>
                              <span className="like-time">Il y a peu</span>
                            </>
                          ) : (
                            <>
                              <span className="like-loc">{item.city}, {item.country}</span>
                              <span className="like-time">{timeAgo(item.likedAt)}</span>
                              <div className="like-actions">
                                <Link to={`/profil/${item.id}`} className="btn btn-outline btn-sm">Voir le profil</Link>
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => likeBack(item)}
                                  disabled={busyId === item.id}
                                >
                                  <Heart size={14} /> Liker aussi
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                        {!isLocked && item.compatibility != null && (
                          <span className="like-compat"><CompatRing value={item.compatibility} size={42} /></span>
                        )}
                      </article>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  icon={Inbox}
                  title="Aucun like reçu pour l’instant"
                  text="Complétez votre profil et ajoutez une photo pour attirer l’attention. Les likes arriveront vite."
                  action={{ label: 'Compléter mon profil', to: '/parametres' }}
                />
              )}
            </>
          )}

          {tab === 'envoyes' && (
            <>
              {sent.length > 0 ? (
                <div className="like-grid">
                  {sent.map((item) => (
                    <article key={item.id} className="like-card">
                      <div className="like-card-media">
                        <img src={item.photos?.[0] || item.avatar} alt={`Photo de ${item.firstName}`} />
                        {item.kind === 'super' && <span className="like-kind"><Star size={12} fill="currentColor" /> Coup de cœur</span>}
                        {item.matched && <span className="like-matched"><Check size={12} /> Match</span>}
                      </div>
                      <div className="like-card-body">
                        <strong>
                          {item.firstName}, {item.age}
                          {item.kycVerified ? <KycVerifiedBadge compact /> : item.verified && <VerifiedBadge compact />}
                        </strong>
                        <span className="like-loc">{item.city}, {item.country}</span>
                        <span className="like-time">Liké {timeAgo(item.likedAt)}</span>
                        <div className="like-actions">
                          <Link to={`/profil/${item.id}`} className="btn btn-outline btn-sm">Voir le profil</Link>
                          {item.matched && item.conversationId && (
                            <Link to={`/messages/${item.conversationId}`} className="btn btn-primary btn-sm">
                              <MessageCircle size={14} /> Message
                            </Link>
                          )}
                        </div>
                      </div>
                      {item.compatibility != null && (
                        <span className="like-compat"><CompatRing value={item.compatibility} size={42} /></span>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={Send}
                  title="Vous n’avez encore envoyé aucun like"
                  text="Parcourez les profils et faites connaître votre intérêt. Un like peut tout changer."
                  action={{ label: 'Découvrir des profils', to: '/decouvrir' }}
                />
              )}
            </>
          )}

          {tab === 'matchs' && (
            <>
              {matches.length > 0 ? (
                <div className="match-list">
                  {matches.map((item) => (
                    <article key={item.matchId} className="match-row">
                      <Link to={`/profil/${item.profile.id}`} className="match-avatar">
                        <Avatar src={item.profile.avatar} name={item.profile.firstName} size="lg" online={item.profile.online} />
                        <span className="match-avatar-heart"><Heart size={12} fill="currentColor" /></span>
                      </Link>
                      <div className="match-row-body">
                        <Link to={`/profil/${item.profile.id}`} className="match-row-name">
                          <strong>{item.profile.firstName}, {item.profile.age}</strong>
                          {item.profile.kycVerified ? <KycVerifiedBadge compact /> : item.profile.verified && <VerifiedBadge compact />}
                        </Link>
                        <span className="match-row-meta">
                          Match il y a {formatDate(item.matchedAt, { month: 'long', year: 'numeric' })}
                          {item.profile.city ? ` · ${item.profile.city}` : ''}
                        </span>
                        <p className="match-row-message">
                          {item.lastMessage
                            ? <>
                                {item.lastMessage.mine ? 'Vous : ' : ''}{item.lastMessage.body}
                                <em>{shortDayLabel(item.lastMessage.createdAt)}</em>
                              </>
                            : <span className="muted">Vous ne vous êtes pas encore écrit. Lancez la conversation !</span>}
                        </p>
                      </div>
                      <div className="match-row-actions">
                        {item.unreadCount > 0 && <span className="unread-pill">{item.unreadCount}</span>}
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            if (item.conversationId) navigate(`/messages/${item.conversationId}`);
                            else navigate(`/messages?to=${item.profile.id}`);
                          }}
                        >
                          <MessageCircle size={15} /> Écrire
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={Users}
                  title="Pas encore de match"
                  text="Un match se crée quand deux personnes se likent. Continuez à explorer : la réciprocité n’est jamais loin."
                  action={{ label: 'Découvrir des profils', to: '/decouvrir' }}
                />
              )}
            </>
          )}
        </>
      )}

      {!loading && isFree && tab === 'matchs' && matches.length > 0 && (
        <div className="matches-upsell">
          <Sparkles size={18} />
          <span>La messagerie est incluse avec vos matchs. Gold vous permet d’écrire à tous les profils.</span>
          <Link to="/tarifs" className="btn btn-gold btn-sm">Voir Gold</Link>
        </div>
      )}

      <UpgradeDialog open={!!upgrade} context={upgrade ?? 'likes'} onClose={() => setUpgrade(null)} />
      <MatchModal
        open={!!matchInfo}
        profile={matchInfo?.profile ?? null}
        me={me?.profile ?? null}
        conversationId={matchInfo?.conversationId ?? null}
        onClose={() => setMatchInfo(null)}
      />
    </div>
  );
}
