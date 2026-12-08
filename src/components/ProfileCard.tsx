import { Link } from 'react-router-dom';
import { Heart, MapPin, Star, X } from 'lucide-react';
import type { Profile } from '../lib/types';
import { lastActiveLabel, cx } from '../lib/utils';
import { CompatRing, KycVerifiedBadge, PlanBadge, VerifiedBadge } from './Badges';

interface ProfileCardProps {
  profile: Profile;
  onLike?: (profile: Profile) => void;
  onPass?: (profile: Profile) => void;
  onSuper?: (profile: Profile) => void;
  showSuper?: boolean;
  busy?: boolean;
}

export function ProfileCard({ profile, onLike, onPass, onSuper, showSuper, busy }: ProfileCardProps) {
  const photo = profile.photos?.[0] || profile.avatar;
  const liked = !!profile.likedByMe;

  return (
    <article className={cx('profile-card', profile.matched && 'is-matched', busy && 'is-busy')}>
      <Link to={`/profil/${profile.id}`} className="pc-link" aria-label={`Voir le profil de ${profile.firstName}`}>
        <div className="pc-media">
          {photo ? <img src={photo} alt={`Portrait de ${profile.firstName}`} /> : <div className="pc-placeholder" />}
          <span className="pc-gradient" aria-hidden="true" />
          <span className="pc-topline">
            {profile.compatibility != null && <CompatRing value={profile.compatibility} />}
            <span className="pc-top-badges">
              {profile.online && <span className="online-pill"><span /> En ligne</span>}
              {profile.matched && <span className="match-pill">Match</span>}
            </span>
          </span>
          <span className="pc-caption">
            <span className="pc-name">
              {profile.firstName}, {profile.age}
              {profile.kycVerified ? <KycVerifiedBadge compact /> : profile.verified && <VerifiedBadge compact />}
              <PlanBadge plan={profile.plan} />
            </span>
            <span className="pc-location">
              <MapPin size={13} /> {profile.city}, {profile.country}
            </span>
          </span>
        </div>
        <div className="pc-body">
          <p className="pc-headline">{profile.headline || `${profile.profession} · ${lastActiveLabel(profile)}`}</p>
          <div className="pc-tags">
            {profile.interests.slice(0, 3).map((interest) => (
              <span key={interest} className={cx('tag', profile.sharedInterests?.includes(interest) && 'tag-shared')}>
                {interest}
              </span>
            ))}
            {profile.interests.length > 3 && <span className="tag tag-more">+{profile.interests.length - 3}</span>}
          </div>
        </div>
      </Link>

      {(onLike || onPass) && (
        <div className="pc-actions">
          {onPass && (
            <button
              type="button"
              className="round-action round-pass"
              onClick={(event) => {
                event.preventDefault();
                onPass(profile);
              }}
              aria-label={`Passer le profil de ${profile.firstName}`}
              disabled={busy}
            >
              <X size={18} />
            </button>
          )}
          {onSuper && showSuper && (
            <button
              type="button"
              className="round-action round-super"
              onClick={(event) => {
                event.preventDefault();
                onSuper(profile);
              }}
              aria-label={`Envoyer un coup de cœur à ${profile.firstName}`}
              disabled={busy}
            >
              <Star size={16} />
            </button>
          )}
          {onLike && (
            <button
              type="button"
              className={cx('round-action round-like', liked && 'is-liked')}
              onClick={(event) => {
                event.preventDefault();
                onLike(profile);
              }}
              aria-label={liked ? `Vous avez liké ${profile.firstName}` : `Liker ${profile.firstName}`}
              disabled={busy || liked}
            >
              <Heart size={18} fill={liked ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>
      )}
    </article>
  );
}
