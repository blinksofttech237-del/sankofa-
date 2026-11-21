import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Filter,
  Heart,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, ApiError, type ProfileFilters } from '../lib/api';
import type { AppConfig, Profile, ProfileListResponse } from '../lib/types';
import { cx } from '../lib/utils';
import { ProfileCard } from '../components/ProfileCard';
import { MatchModal } from '../components/MatchModal';
import { UpgradeDialog } from '../components/UpgradeDialog';
import { EmptyState } from '../components/EmptyState';
import { Avatar } from '../components/Avatar';

interface Filters {
  q: string;
  gender: string;
  ageMin: number;
  ageMax: number;
  country: string;
  goals: string;
  interests: string[];
  online: boolean;
  verified: boolean;
  hideLiked: boolean;
  sort: 'compat' | 'recent' | 'active' | 'age';
}

interface MatchState {
  profile: Profile;
  conversationId: number | null;
}

export function DiscoverPage() {
  const { me, refresh } = useAuth();
  const { push } = useToast();
  const [searchParams] = useSearchParams();
  const urlQuery = searchParams.get('q') ?? '';
  const profile = me?.profile;

  const [config, setConfig] = useState<AppConfig | null>(null);
  const [data, setData] = useState<ProfileListResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  const [match, setMatch] = useState<MatchState | null>(null);
  const [upgrade, setUpgrade] = useState<'super' | 'limit' | null>(null);
  const resultsRef = useRef<HTMLElement | null>(null);

  const [filters, setFilters] = useState<Filters>({
    q: urlQuery,
    gender: '',
    ageMin: profile?.prefAgeMin ?? 22,
    ageMax: profile?.prefAgeMax ?? 45,
    country: '',
    goals: '',
    interests: [],
    online: false,
    verified: false,
    hideLiked: false,
    sort: 'compat',
  });

  useEffect(() => {
    api.config().then(setConfig).catch(() => undefined);
  }, []);

  useEffect(() => {
    setFilters((current) => (current.q === urlQuery ? current : { ...current, q: urlQuery }));
    setPage(1);
  }, [urlQuery]);

  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  const filtersKey = JSON.stringify(filters);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const payload: ProfileFilters = {
      q: filters.q,
      gender: filters.gender,
      ageMin: filters.ageMin,
      ageMax: filters.ageMax,
      country: filters.country,
      goal: filters.goals,
      interests: filters.interests.join(','),
      online: filters.online ? 1 : 0,
      verified: filters.verified ? 1 : 0,
      hideLiked: filters.hideLiked ? 1 : 0,
      sort: filters.sort,
      page,
      limit: 12,
    };
    api
      .profiles(payload)
      .then((response) => {
        if (active) setData(response);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : 'Impossible de charger les profils.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filtersKey, page]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.gender) count += 1;
    if (filters.country) count += 1;
    if (filters.goals) count += 1;
    if (filters.interests.length) count += 1;
    if (filters.online) count += 1;
    if (filters.verified) count += 1;
    if (filters.hideLiked) count += 1;
    if (filters.q) count += 1;
    return count;
  }, [filters]);

  const resetFilters = () => {
    setFilters({
      q: '',
      gender: '',
      ageMin: 18,
      ageMax: 99,
      country: '',
      goals: '',
      interests: [],
      online: false,
      verified: false,
      hideLiked: false,
      sort: 'compat',
    });
    setPage(1);
  };

  const showResults = () => {
    setFiltersOpen(false);
    window.setTimeout(() => {
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handleLike = async (target: Profile, kind: 'like' | 'super' = 'like') => {
    if (!data) return;
    setBusyId(target.id);
    try {
      const response = await api.like(target.id, kind);
      setData((current) =>
        current
          ? {
              ...current,
              likesRemaining: response.likesRemaining,
              profiles: current.profiles.map((item) =>
                item.id === target.id
                  ? { ...item, likedByMe: kind, matched: item.matched || response.matchedNow }
                  : item,
              ),
            }
          : current,
      );
      if (response.matchedNow) {
        setMatch({ profile: { ...target, matched: true }, conversationId: response.conversationId });
      } else {
        push('success', kind === 'super' ? `Coup de cœur envoyé à ${target.firstName}.` : `Like envoyé à ${target.firstName}.`);
      }
      refresh();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'LIKE_LIMIT') {
        setUpgrade('limit');
      } else if (err instanceof ApiError && err.code === 'PREMIUM_REQUIRED') {
        setUpgrade('super');
      } else {
        push('error', err instanceof ApiError ? err.message : 'Action impossible pour le moment.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handlePass = async (target: Profile) => {
    setBusyId(target.id);
    try {
      await api.pass(target.id);
      setData((current) =>
        current
          ? { ...current, profiles: current.profiles.filter((item) => item.id !== target.id), total: Math.max(0, current.total - 1) }
          : current,
      );
      push('info', `${target.firstName} a été passé.`);
    } catch {
      push('error', 'Impossible de passer ce profil.');
    } finally {
      setBusyId(null);
    }
  };

  const toggleInterest = (interest: string) => {
    setFilters((current) => {
      const exists = current.interests.includes(interest);
      if (exists) return { ...current, interests: current.interests.filter((item) => item !== interest) };
      if (current.interests.length >= 3) return current;
      return { ...current, interests: [...current.interests, interest] };
    });
    setPage(1);
  };

  const canSuper = profile?.plan !== 'free';

  return (
    <div className="discover-page">
      <header className="page-head">
        <div>
          <span className="eyebrow"><Sparkles size={14} /> Découvrir</span>
          <h1>Des profils qui vous ressemblent</h1>
          <p>
            {loading && !data
              ? 'Recherche des affinités…'
              : `${data?.total ?? 0} profil${(data?.total ?? 0) > 1 ? 's' : ''} correspondant à vos critères.`}
          </p>
        </div>
        <span className="like-counter">
          <Heart size={15} fill="currentColor" />
          {data?.likesRemaining == null ? 'Likes illimités' : `${data.likesRemaining} like${data.likesRemaining > 1 ? 's' : ''} restant${data.likesRemaining > 1 ? 's' : ''}`}
        </span>
      </header>

      <div className="discover-toolbar">
        <form
          className="filters-search toolbar-search"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
          }}
        >
          <Search size={16} />
          <input
            value={filters.q}
            onChange={(event) => setFilter('q', event.target.value)}
            placeholder="Prénom, ville, métier…"
            aria-label="Rechercher un profil"
          />
          {filters.q && (
            <button type="button" onClick={() => setFilter('q', '')} aria-label="Effacer la recherche">
              <X size={14} />
            </button>
          )}
        </form>

        <div className="toolbar-controls">
          <label className="sort-select">
            <SlidersHorizontal size={15} />
            <select
              value={filters.sort}
              onChange={(event) => setFilter('sort', event.target.value as Filters['sort'])}
              aria-label="Trier les profils"
            >
              <option value="compat">Compatibilité</option>
              <option value="active">En ligne d’abord</option>
              <option value="recent">Nouveaux profils</option>
              <option value="age">Plus jeunes</option>
            </select>
          </label>
          <button
            type="button"
            className={cx('btn btn-outline btn-sm filter-toggle', filtersOpen && 'is-active')}
            onClick={() => setFiltersOpen((value) => !value)}
            aria-expanded={filtersOpen}
            aria-controls="discover-filters"
          >
            <Filter size={15} /> Filtres
            {activeFilterCount > 0 && <span className="filter-count">{activeFilterCount}</span>}
            <ChevronDown size={14} className={cx('filter-chevron', filtersOpen && 'is-open')} />
          </button>
          {activeFilterCount > 0 && (
            <button type="button" className="link-btn toolbar-reset" onClick={resetFilters}>
              <RotateCcw size={13} /> Réinitialiser
            </button>
          )}
        </div>
      </div>

      {filtersOpen && (
        <div className="filters-panel" id="discover-filters">
          <div className="filters-head">
            <h2><Filter size={16} /> Affiner les résultats</h2>
            <button type="button" className="filters-close" onClick={() => setFiltersOpen(false)} aria-label="Fermer les filtres">
              <X size={17} />
            </button>
          </div>

          <div className="filters-grid">
            <div className="filter-group filter-gender">
              <span className="filter-label">Je recherche</span>
              <div className="segmented">
                {['', 'Femme', 'Homme', 'Non-binaire'].map((gender) => (
                  <button
                    key={gender || 'all'}
                    type="button"
                    className={cx(filters.gender === gender && 'active')}
                    onClick={() => setFilter('gender', gender)}
                  >
                    {gender || 'Tous'}
                  </button>
                ))}
              </div>
            </div>

            <div className="filter-group">
              <span className="filter-label">Âge <small>{filters.ageMin} – {filters.ageMax} ans</small></span>
              <div className="range-row">
                <label className="field">
                  <input
                    type="range"
                    min={18}
                    max={80}
                    value={filters.ageMin}
                    aria-label="Âge minimum"
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      setFilters((current) => ({
                        ...current,
                        ageMin: value,
                        ageMax: Math.max(value + 1, current.ageMax),
                      }));
                      setPage(1);
                    }}
                  />
                </label>
                <label className="field">
                  <input
                    type="range"
                    min={19}
                    max={99}
                    value={filters.ageMax}
                    aria-label="Âge maximum"
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      setFilters((current) => ({
                        ...current,
                        ageMax: value,
                        ageMin: Math.min(value - 1, current.ageMin),
                      }));
                      setPage(1);
                    }}
                  />
                </label>
              </div>
            </div>

            <label className="field">
              <span className="filter-label">Pays de résidence</span>
              <select value={filters.country} onChange={(event) => setFilter('country', event.target.value)}>
                <option value="">Tous les pays</option>
                {(config?.countries || []).map((country) => (
                  <option key={country} value={country}>{country}</option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="filter-label">Projet de relation</span>
              <select value={filters.goals} onChange={(event) => setFilter('goals', event.target.value)}>
                <option value="">Tous les projets</option>
                {(config?.goals || []).map((goal) => (
                  <option key={goal} value={goal}>{goal}</option>
                ))}
              </select>
            </label>

            <div className="filter-group filter-interests">
              <span className="filter-label">Centres d’intérêt <small>({filters.interests.length}/3)</small></span>
              <div className="chip-grid chip-grid-scroll">
                {(config?.interests || []).map((interest) => (
                  <button
                    key={interest}
                    type="button"
                    className={cx('chip chip-sm', filters.interests.includes(interest) && 'selected')}
                    onClick={() => toggleInterest(interest)}
                  >
                    {interest}
                  </button>
                ))}
              </div>
            </div>

            <div className="filter-toggles">
              <label className="switch-row">
                <span><span className="online-dot" /> En ligne uniquement</span>
                <input type="checkbox" checked={filters.online} onChange={(event) => setFilter('online', event.target.checked)} />
                <span className="switch" />
              </label>
              <label className="switch-row">
                <span>Profils vérifiés</span>
                <input type="checkbox" checked={filters.verified} onChange={(event) => setFilter('verified', event.target.checked)} />
                <span className="switch" />
              </label>
              <label className="switch-row">
                <span>Masquer les profils déjà likés</span>
                <input type="checkbox" checked={filters.hideLiked} onChange={(event) => setFilter('hideLiked', event.target.checked)} />
                <span className="switch" />
              </label>
            </div>
          </div>

          <button type="button" className="btn btn-dark btn-block btn-sm filters-apply" onClick={showResults}>
            Voir les résultats
          </button>
        </div>
      )}

      <section className="discover-results" ref={resultsRef}>
        {error && <div className="form-alert" role="alert">{error}</div>}

        {loading ? (
          <div className="profile-grid">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="skeleton-card" aria-hidden="true">
                <span className="skeleton-media" />
                <span className="skeleton-line" />
                <span className="skeleton-line short" />
              </div>
            ))}
          </div>
        ) : data && data.profiles.length > 0 ? (
          <>
            <div className="profile-grid">
              {data.profiles.map((item) => (
                <ProfileCard
                  key={item.id}
                  profile={item}
                  busy={busyId === item.id}
                  showSuper
                  onLike={(target) => handleLike(target, 'like')}
                  onSuper={(target) => handleLike(target, 'super')}
                  onPass={handlePass}
                />
              ))}
            </div>

            {data.pages > 1 && (
              <nav className="pagination" aria-label="Pagination">
                <button
                  type="button"
                  className="page-btn"
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                  disabled={page <= 1}
                >
                  <ChevronLeft size={16} /> Précédent
                </button>
                <div className="page-numbers">
                  {Array.from({ length: data.pages }, (_, index) => index + 1)
                    .filter((number) => Math.abs(number - page) <= 1 || number === 1 || number === data.pages)
                    .map((number, index, list) => (
                      <span key={number} className="page-number-wrap">
                        {index > 0 && number - list[index - 1] > 1 && <span className="page-ellipsis">…</span>}
                        <button
                          type="button"
                          className={cx('page-number', number === page && 'active')}
                          onClick={() => setPage(number)}
                        >
                          {number}
                        </button>
                      </span>
                    ))}
                </div>
                <button
                  type="button"
                  className="page-btn"
                  onClick={() => setPage((value) => Math.min(data.pages, value + 1))}
                  disabled={page >= data.pages}
                >
                  Suivant <ChevronRight size={16} />
                </button>
              </nav>
            )}
          </>
        ) : (
          <EmptyState
            icon={Users}
            title="Aucun profil ne correspond"
            text="Élargissez votre tranche d’âge, retirez un filtre ou explorez tous les pays pour découvrir d’autres membres."
            action={{ label: 'Réinitialiser les filtres', onClick: resetFilters }}
          />
        )}

        {!loading && data && data.profiles.length > 0 && profile && !canSuper && (
          <div className="discover-upsell">
            <div className="discover-upsell-faces">
              <Avatar src={profile.avatar} name={profile.firstName} size="sm" />
              <span className="discover-upsell-lock"><Heart size={14} /></span>
            </div>
            <div>
              <strong>Envie d’aller plus loin ?</strong>
              <span>Avec Gold, voyez qui vous a liké et envoyez des coups de cœur.</span>
            </div>
            <button type="button" className="btn btn-gold btn-sm" onClick={() => setUpgrade('limit')}>
              Découvrir Gold
            </button>
          </div>
        )}
      </section>

      <MatchModal
        open={!!match}
        profile={match?.profile ?? null}
        me={profile ?? null}
        conversationId={match?.conversationId ?? null}
        onClose={() => setMatch(null)}
      />
      <UpgradeDialog open={!!upgrade} context={upgrade ?? 'generic'} onClose={() => setUpgrade(null)} />
    </div>
  );
}