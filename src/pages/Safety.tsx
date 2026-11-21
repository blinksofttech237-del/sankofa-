import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Ban,
  EyeOff,
  HeartHandshake,
  LockKeyhole,
  MessageCircleWarning,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';

const principles = [
  {
    icon: HeartHandshake,
    title: 'Respect avant tout',
    text: 'Chaque message doit rester courtois. Le harcèlement, les insultes, le racisme et les propos dégradants entraînent la suspension immédiate du compte.',
  },
  {
    icon: UserCheck,
    title: 'Des profils authentiques',
    text: 'Une personne, un profil. Les photos doivent vous représenter et les informations doivent être exactes. Les faux profils sont retirés.',
  },
  {
    icon: LockKeyhole,
    title: 'Votre vie privée',
    text: 'Votre adresse e-mail n’est jamais affichée. Vous choisissez ce que vous partagez et pouvez masquer votre activité avec l’option incognito.',
  },
  {
    icon: ShieldCheck,
    title: 'Aucune demande d’argent',
    text: 'Personne ne doit vous demander d’argent, de cryptomonnaie ou vos informations bancaires. Signalez systématiquement ce comportement.',
  },
];

const safetyTips = [
  'Discutez d’abord dans la messagerie Sankofa, le temps d’apprendre à connaître la personne.',
  'Méfiez-vous des déclarations d’amour rapides et des demandes financières, même déguisées.',
  'Choisissez un lieu public et fréquenté pour un premier rendez-vous, et prévenez un proche.',
  'Ne partagez jamais vos mots de passe, vos codes ou vos coordonnées bancaires.',
  'Si vous vous sentez en danger, interrompez la conversation et contactez les autorités locales.',
  'Signalez les comportements suspects : notre équipe examine chaque signalement.',
];

export function SafetyPage() {
  return (
    <PublicLayout>
      <section className="editorial-hero safety-hero">
        <div className="container">
          <span className="eyebrow"><ShieldCheck size={14} /> Sécurité & confiance</span>
          <h1>Rencontrer en confiance, <em>c’est notre priorité.</em></h1>
          <p>
            Sankofa est une démonstration, mais elle applique les principes d’une vraie plateforme de rencontres :
            des règles claires, des outils de signalement, une vérification des profils et des conseils concrets.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">Notre charte</span>
            <h2>Quatre engagements pour une communauté saine.</h2>
          </div>
          <div className="principle-grid">
            {principles.map((item) => {
              const Icon = item.icon;
              return (
                <article key={item.title} className="principle-card">
                  <span className="principle-icon"><Icon size={20} /></span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section safety-tools" id="verification">
        <div className="container safety-grid">
          <div>
            <span className="eyebrow"><BadgeCheck size={14} /> Outils intégrés</span>
            <h2>Des fonctionnalités pensées pour votre tranquillité.</h2>
            <p>
              Sur chaque profil, vous pouvez agir en un geste. Les outils de sécurité sont accessibles à tous les
              membres, y compris en formule gratuite.
            </p>
            <div className="safety-actions">
              <div className="safety-action">
                <MessageCircleWarning size={18} />
                <div><strong>Signaler un profil</strong><span>Motif + description, transmis à la modération.</span></div>
              </div>
              <div className="safety-action">
                <Ban size={18} />
                <div><strong>Bloquer un membre</strong><span>La personne disparaît de vos recherches et ne peut plus vous écrire.</span></div>
              </div>
              <div className="safety-action">
                <EyeOff size={18} />
                <div><strong>Navigation incognito</strong><span>Option Platinum pour masquer votre passage et votre statut.</span></div>
              </div>
              <div className="safety-action">
                <LockKeyhole size={18} />
                <div><strong>Mot de passe robuste</strong><span>Chiffrement côté serveur et modification à tout moment.</span></div>
              </div>
            </div>
          </div>
          <div className="safety-tips" id="signaler">
            <h3>Les bons réflexes</h3>
            <ol>
              {safetyTips.map((tip) => <li key={tip}>{tip}</li>)}
            </ol>
            <p className="safety-tips-note">
              Dans une démonstration, les signalements sont enregistrés localement et n’alertent aucune équipe
              réelle.
            </p>
          </div>
        </div>
      </section>

      <section className="section safety-bottom">
        <div className="container safety-bottom-inner">
          <div>
            <h2>Un doute, une question ?</h2>
            <p>
              Consultez les questions fréquentes ou créez un compte pour tester directement les outils de
              signalement et de blocage.
            </p>
          </div>
          <div className="safety-buttons">
            <Link to="/#faq" className="btn btn-outline">Questions fréquentes</Link>
            <Link to="/inscription" className="btn btn-primary">
              Rejoindre Sankofa <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
