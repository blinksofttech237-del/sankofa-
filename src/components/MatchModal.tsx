import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import type { Profile } from '../lib/types';
import { Modal } from './Modal';
import { Avatar } from './Avatar';

interface MatchModalProps {
  open: boolean;
  profile: Profile | null;
  me: Profile | null;
  conversationId: number | null;
  onClose: () => void;
}

export function MatchModal({ open, profile, me, conversationId, onClose }: MatchModalProps) {
  if (!profile) return null;
  return (
    <Modal open={open} onClose={onClose} size="sm" hideClose className="match-modal">
      <div className="match-sparkles" aria-hidden="true">
        <span /><span /><span /><span /><span />
      </div>
      <span className="match-kicker"><Sparkles size={15} /> C’est un match</span>
      <div className="match-faces">
        {me && <Avatar src={me.avatar} name={me.firstName} size="xl" className="match-face" />}
        <span className="match-heart">♥</span>
        <Avatar src={profile.avatar} name={profile.firstName} size="xl" className="match-face" />
      </div>
      <h2>Vous vous êtes plu.</h2>
      <p>
        {profile.firstName} et vous avez envoyé un like au même moment. C’est peut-être le début d’une belle
        histoire — à vous de l’écrire.
      </p>
      <div className="match-actions">
        <Link
          to={conversationId ? `/messages/${conversationId}` : '/messages'}
          className="btn btn-primary"
          onClick={onClose}
        >
          Envoyer un message <ArrowRight size={16} />
        </Link>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Continuer à découvrir
        </button>
      </div>
    </Modal>
  );
}
