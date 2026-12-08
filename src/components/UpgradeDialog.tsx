import { Link } from 'react-router-dom';
import { ArrowRight, Check, Crown, Sparkles } from 'lucide-react';
import { Modal } from './Modal';

interface UpgradeDialogProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  context?: 'likes' | 'super' | 'messaging' | 'incognito' | 'limit' | 'generic';
}

const contextText: Record<NonNullable<UpgradeDialogProps['context']>, { title: string; description: string }> = {
  likes: {
    title: 'Découvrez qui vous a déjà liké',
    description: 'Avec Gold, les likes reçus deviennent visibles. Vous pouvez répondre d’un simple geste et provoquer le match.',
  },
  super: {
    title: 'Dites-le avec un coup de cœur',
    description: 'Les coups de cœur sortent du lot et sont réservés aux membres Gold et Platinum.',
  },
  messaging: {
    title: 'Écrivez à qui vous voulez',
    description: 'La messagerie illimitée permet de contacter tous les profils, même sans match préalable.',
  },
  incognito: {
    title: 'Naviguez en toute discrétion',
    description: 'Le mode incognito masque votre visite et votre profil aux regards indiscrets. Disponible avec Platinum.',
  },
  limit: {
    title: 'Vos 15 likes du jour sont utilisés',
    description: 'Passez à Gold pour liker sans limite et découvrir tous les profils qui vous ont déjà liké.',
  },
  generic: {
    title: 'Passez à la vitesse supérieure',
    description: 'Débloquez les likes reçus, la messagerie illimitée et les filtres avancés.',
  },
};

export function UpgradeDialog({ open, onClose, context = 'generic' }: UpgradeDialogProps) {
  const copy = contextText[context];
  return (
    <Modal open={open} onClose={onClose} size="sm" className="upgrade-modal">
      <span className="upgrade-kicker"><Crown size={15} /> Sankofa Gold & Platinum</span>
      <h2>{copy.title}</h2>
      <p>{copy.description}</p>
      <ul className="upgrade-list">
        <li><Check size={16} /> Voir tous les profils qui vous ont liké</li>
        <li><Check size={16} /> Messagerie illimitée et accusés de lecture</li>
        <li><Check size={16} /> Likes illimités, filtres avancés, priorité</li>
      </ul>
      <div className="upgrade-actions">
        <Link to="/tarifs" className="btn btn-gold" onClick={onClose}>
          Voir les offres <ArrowRight size={16} />
        </Link>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Plus tard
        </button>
      </div>
      <span className="upgrade-note">
        <Sparkles size={13} /> Paiement Mobile Money sécurisé via SebPay.
      </span>
    </Modal>
  );
}
