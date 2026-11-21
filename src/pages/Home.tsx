import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Crown,
  Globe2,
  Heart,
  LockKeyhole,
  MessageCircle,
  Quote,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { Avatar } from '../components/Avatar';
import { CompatRing } from '../components/Badges';
import { defaultAvatar } from '../lib/utils';

const heroFaces = [
  { src: defaultAvatar('Femme', 2), name: 'Aminata', age: 29, city: 'Dakar', compat: 94, className: 'face-a' },
  { src: defaultAvatar('Homme', 3), name: 'Kofi', age: 33, city: 'Paris', compat: 91, className: 'face-b' },
  { src: defaultAvatar('Femme', 6), name: 'Léa', age: 27, city: 'Abidjan', compat: 88, className: 'face-c' },
  { src: defaultAvatar('Homme', 7), name: 'Youssef', age: 31, city: 'Casablanca', compat: 86, className: 'face-d' },
];

const steps = [
  {
    icon: Search,
    title: 'Racontez qui vous êtes',
    text: 'Un profil qui vous ressemble : vos racines, votre quotidien, vos envies. Pas juste une photo et un prénom.',
  },
  {
    icon: Sparkles,
    title: 'Laissez la compatibilité parler',
    text: 'Nos affinités croisent vos centres d’intérêt, vos langues, vos projets et vos préférences — au-delà des frontières.',
  },
  {
    icon: MessageCircle,
    title: 'Écrivez la suite',
    text: 'Likez, matchez, échangez. Quand le courant passe, il n’y a plus qu’à se rencontrer.',
  },
];

const testimonials = [
  {
    quote:
      'Je cherchais quelqu’un qui comprenne à la fois mon accent et mes racines. Sur Sankofa, je n’ai pas eu besoin de traduire qui je suis.',
    name: 'Awa & Julien',
    detail: 'Lyon · ensemble depuis 2024',
    src: defaultAvatar('Femme', 4),
  },
  {
    quote:
      'La compatibilité sur les projets de vie m’a évité beaucoup de conversations sans issue. Ici, on va à l’essentiel avec douceur.',
    name: 'Chidi & Sarah',
    detail: 'Londres · mariés en 2025',
    src: defaultAvatar('Homme', 5),
  },
  {
    quote:
      'Un like reçu un mardi soir, un premier café le dimanche. Deux ans plus tard, on construit une maison à Accra.',
    name: 'Nadia & Kwabena',
    detail: 'Accra · en couple',
    src: defaultAvatar('Femme', 8),
  },
];

const faqs = [
  {
    question: 'Sankofa est-il gratuit ?',
    answer:
      'Créer un profil, parcourir les profils et recevoir des likes est gratuit. Vous pouvez envoyer jusqu’à 15 likes par jour et discuter avec vos matchs. Les abonnements Gold et Platinum débloquent les likes reçus, la messagerie illimitée et les filtres avancés.',
  },
  {
    question: 'Comment fonctionne la compatibilité ?',
    answer:
      'Elle se base sur les centres d’intérêt et langues communs, le projet de relation, les pays d’origine et de résidence, l’écart d’âge et la vérification du profil. Elle s’affiche en pourcentage sur chaque carte et évolue avec votre profil.',
  },
  {
    question: 'Mes informations sont-elles publiques ?',
    answer:
      'Votre adresse e-mail n’est jamais visible. Seules les informations de votre profil sont montrées aux membres. Vous pouvez activer la navigation discrète ou bloquer un membre à tout moment.',
  },
  {
    question: 'Les profils sont-ils vérifiés ?',
    answer:
      'Les membres peuvent obtenir le badge « Vérifié ». Un profil vérifié a confirmé son identité et apparaît plus haut dans les résultats. Notre charte interdit les faux profils, le harcèlement et toute demande d’argent.',
  },
  {
    question: 'S’agit-il d’un vrai site de rencontres ?',
    answer:
      'Sankofa est une démonstration produit complète : les paiements sont simulés, les profils sont générés et les messages reçus des membres de démonstration sont automatiques. Aucune donnée réelle n’est demandée.',
  },
];

export function HomePage() {
  return (
    <PublicLayout>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow"><Heart size={14} fill="currentColor" /> L’amour a des racines</span>
            <h1>
              Rencontrez quelqu’un qui comprend <em>d’où vous venez.</em>
            </h1>
            <p>
              Sankofa réunit des célibataires africains et de la diaspora qui cherchent une relation sincère,
              sans frontières et sans masque. Des profils profonds, des affinités réelles.
            </p>
            <div className="hero-cta">
              <Link to="/inscription" className="btn btn-primary btn-lg">
                Créer mon profil gratuit <ArrowRight size={18} />
              </Link>
              <Link to="/decouvrir" className="btn btn-outline btn-lg">
                Découvrir des profils
              </Link>
            </div>
            <div className="hero-trust">
              <div className="trust-faces">
                <Avatar src={defaultAvatar('Femme', 1)} name="A" size="xs" />
                <Avatar src={defaultAvatar('Homme', 2)} name="K" size="xs" />
                <Avatar src={defaultAvatar('Femme', 5)} name="L" size="xs" />
                <Avatar src={defaultAvatar('Homme', 8)} name="Y" size="xs" />
              </div>
              <span><strong>61 profils</strong> de démonstration · 24 villes · 3 continents</span>
            </div>
          </div>

          <div className="hero-visual" aria-hidden="true">
            <div className="hero-orbit" />
            {heroFaces.map((face) => (
              <div key={face.name} className={`hero-face ${face.className}`}>
                <img src={face.src} alt="" />
                <div className="hero-face-meta">
                  <strong>{face.name}, {face.age}</strong>
                  <span>{face.city}</span>
                </div>
                <span className="hero-face-compat">{face.compat}%</span>
              </div>
            ))}
            <div className="hero-card">
              <span className="hero-card-kicker"><Sparkles size={13} /> Affinité du jour</span>
              <div className="hero-card-row">
                <Avatar src={defaultAvatar('Femme', 3)} name="Maya" size="sm" />
                <div>
                  <strong>Maya, 30</strong>
                  <span>Montréal · orig. Côte d’Ivoire</span>
                </div>
                <CompatRing value={93} size={46} />
              </div>
              <div className="hero-card-tags">
                <span>Cuisine</span><span>Voyages</span><span>Famille</span>
              </div>
            </div>
          </div>
        </div>
        <div className="container hero-values">
          <span><BadgeCheck size={17} /> Profils vérifiés</span>
          <span><ShieldCheck size={17} /> Modération humaine</span>
          <span><Globe2 size={17} /> Afrique & diaspora</span>
          <span><LockKeyhole size={17} /> Vie privée maîtrisée</span>
        </div>
      </section>

      <section className="section how-section">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">Comment ça marche</span>
            <h2>Trois étapes, une histoire à écrire.</h2>
            <p>Pas de swipe mécanique. Ici, on prend le temps de se présenter et de se choisir.</p>
          </div>
          <div className="how-grid">
            {steps.map((step, index) => {
              const Icon = step.icon;
              return (
                <article key={step.title} className="how-card">
                  <span className="how-number">0{index + 1}</span>
                  <span className="how-icon"><Icon size={22} /></span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section compat-section">
        <div className="container compat-grid">
          <div className="compat-copy">
            <span className="eyebrow">Compatibilité Sankofa</span>
            <h2>Des rencontres qui ont du sens, pas seulement des profils qui défilent.</h2>
            <p>
              Chaque profil reçoit un score d’affinité calculé en temps réel. Il ne remplace pas l’intuition :
              il vous aide à prêter attention aux personnes avec qui tout peut vraiment commencer.
            </p>
            <ul className="compat-list">
              <li><Check size={16} /> Centres d’intérêt et langues en commun</li>
              <li><Check size={16} /> Même projet de relation</li>
              <li><Check size={16} /> Racines, pays de résidence et écart d’âge</li>
              <li><Check size={16} /> Vérification et activité récente</li>
            </ul>
            <Link to="/inscription" className="btn btn-dark">
              Calculer mes affinités <ArrowRight size={16} />
            </Link>
          </div>
          <div className="compat-demo">
            <div className="compat-demo-card">
              <img src={defaultAvatar('Femme', 7)} alt="" />
              <div className="compat-demo-body">
                <strong>Selam, 28</strong>
                <span>Nairobi · orig. Éthiopie</span>
                <CompatRing value={96} size={64} />
              </div>
            </div>
            <div className="compat-reasons">
              <span><Sparkles size={14} /> 5 centres d’intérêt communs</span>
              <span><Globe2 size={14} /> 2 langues partagées</span>
              <span><Heart size={14} /> Même projet : relation sérieuse</span>
            </div>
          </div>
        </div>
      </section>

      <section className="section profiles-section">
        <div className="container">
          <div className="section-head split">
            <div>
              <span className="eyebrow">La communauté</span>
              <h2>Des visages, des histoires, des ailleurs.</h2>
            </div>
            <Link to="/decouvrir" className="text-link">
              Explorer les profils <ArrowRight size={15} />
            </Link>
          </div>
          <div className="home-faces">
            {[
              { src: defaultAvatar('Femme', 2), name: 'Aminata', city: 'Dakar', label: 'Photographie · Cuisine' },
              { src: defaultAvatar('Homme', 4), name: 'Tunde', city: 'Lagos', label: 'Entrepreneur · Musique' },
              { src: defaultAvatar('Femme', 6), name: 'Léa', city: 'Abidjan', label: 'Architecte · Voyages' },
              { src: defaultAvatar('Homme', 7), name: 'Youssef', city: 'Casablanca', label: 'Ingénieur · Randonnée' },
              { src: defaultAvatar('Femme', 8), name: 'Nadia', city: 'Accra', label: 'Médecin · Lecture' },
            ].map((face) => (
              <Link to="/inscription" key={face.name} className="home-face">
                <img src={face.src} alt={`Portrait illustré de ${face.name}`} />
                <span className="home-face-shade" />
                <span className="home-face-info">
                  <strong>{face.name}</strong>
                  <span>{face.city}</span>
                  <em>{face.label}</em>
                </span>
              </Link>
            ))}
          </div>
          <p className="home-faces-note">
            Portraits illustrés de profils de démonstration. Créez votre compte pour rencontrer la communauté.
          </p>
        </div>
      </section>

      <section className="section stories-section">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">Ils ont osé le premier message</span>
            <h2>Des histoires qui traversent les océans.</h2>
          </div>
          <div className="testimonial-grid">
            {testimonials.map((item) => (
              <article key={item.name} className="testimonial">
                <Quote size={26} />
                <p>« {item.quote} »</p>
                <footer>
                  <Avatar src={item.src} name={item.name} size="sm" />
                  <div>
                    <strong>{item.name}</strong>
                    <span>{item.detail}</span>
                  </div>
                </footer>
              </article>
            ))}
          </div>
          <p className="testimonial-note">Témoignages fictifs, rédigés pour la démonstration.</p>
        </div>
      </section>

      <section className="section membership-section">
        <div className="container membership">
          <div>
            <span className="eyebrow"><Crown size={14} /> Gold & Platinum</span>
            <h2>Allez plus loin, sans changer qui vous êtes.</h2>
            <p>
              Voyez qui vous a liké, écrivez sans attendre un match, utilisez des filtres avancés et passez en
              navigation discrète. Deux formules, un seul objectif : des rencontres plus justes.
            </p>
            <div className="membership-actions">
              <Link to="/tarifs" className="btn btn-gold">
                Découvrir les formules <ArrowRight size={16} />
              </Link>
              <span className="membership-note">Dès 2 $ / mois · débit automatique mensuel</span>
            </div>
          </div>
          <div className="membership-cards">
            <div className="mini-plan">
              <span className="mini-plan-name"><Star size={15} /> Gold</span>
              <strong>2 $<small>/mois</small></strong>
              <ul>
                <li><Check size={14} /> Likes reçus visibles</li>
                <li><Check size={14} /> Messagerie illimitée</li>
                <li><Check size={14} /> Filtres avancés</li>
              </ul>
            </div>
            <div className="mini-plan featured">
              <span className="mini-plan-name"><Crown size={15} /> Platinum</span>
              <strong>3 $<small>/mois</small></strong>
              <ul>
                <li><Check size={14} /> Tout Gold, plus :</li>
                <li><Check size={14} /> Navigation incognito</li>
                <li><Check size={14} /> Accusés de lecture</li>
                <li><Check size={14} /> Mise en avant VIP</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="section faq-section">
        <div className="container faq-grid">
          <div>
            <span className="eyebrow">Questions fréquentes</span>
            <h2>Vous vous demandez peut-être…</h2>
            <p>
              Sankofa est une application de démonstration complète. Les profils sont générés, les paiements
              simulés, et toutes les fonctionnalités sont explorables.
            </p>
            <Link to="/securite" className="text-link">Notre approche de la sécurité <ArrowRight size={15} /></Link>
          </div>
          <div className="faq-list">
            {faqs.map((faq) => (
              <details key={faq.question} className="faq-item">
                <summary>{faq.question}<span>+</span></summary>
                <p>{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="final-cta">
        <div className="container final-cta-inner">
          <span className="eyebrow light"><Heart size={14} fill="currentColor" /> Et si c’était ici ?</span>
          <h2>Votre prochaine belle histoire n’attend que vous.</h2>
          <p>Créez votre profil gratuitement et découvrez les affinités qui vous attendent déjà.</p>
          <Link to="/inscription" className="btn btn-light btn-lg">
            Rejoindre Sankofa <ArrowRight size={18} />
          </Link>
          <span className="final-cta-note">Gratuit · sans engagement · 18 ans et plus</span>
        </div>
      </section>
    </PublicLayout>
  );
}
