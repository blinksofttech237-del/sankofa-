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

const person = (slug: string) => `/photos/people/${slug}.jpg`;

const heroFaces = [
  { src: person('aicha'), name: 'Aïcha', age: 29, city: 'Abidjan', compat: 94, className: 'face-a' },
  { src: person('kofi'), name: 'Kofi', age: 33, city: 'Paris', compat: 91, className: 'face-b' },
  { src: person('mei'), name: 'Mei', age: 28, city: 'Shanghai', compat: 88, className: 'face-c' },
  { src: person('mateo'), name: 'Mateo', age: 32, city: 'Mexico', compat: 86, className: 'face-d' },
];

const steps = [
  {
    icon: Search,
    title: 'Racontez qui vous êtes',
    text: 'Un profil qui vous ressemble : votre culture, votre quotidien, vos envies. Pas juste une photo et un prénom.',
  },
  {
    icon: Sparkles,
    title: 'Laissez la compatibilité parler',
    text: 'Nos affinités croisent vos centres d’intérêt, vos langues, vos projets et vos préférences — au-delà des frontières.',
  },
  {
    icon: MessageCircle,
    title: 'Écrivez la suite',
    text: 'Likez, matchez, échangez. Quand le courant passe, il n’y a plus qu’à se rencontrer, où que vous soyez.',
  },
];

const testimonials = [
  {
    quote:
      'On s’est rencontrés autour d’une recette créole et d’un plan de voyage au Mexique. Deux cultures, une même envie de construire quelque chose.',
    name: 'Camille & Mateo',
    detail: 'Paris ↔ Mexico · ensemble depuis 2024',
    src: person('camille'),
  },
  {
    quote:
      'La compatibilité sur les projets de vie m’a évité beaucoup de conversations sans issue. Ici, on va à l’essentiel avec douceur.',
    name: 'Mei & Luca',
    detail: 'Shanghai ↔ Milan · mariés en 2025',
    src: person('mei'),
  },
  {
    quote:
      'Un like reçu un mardi soir, un premier café le dimanche. Deux ans plus tard, on partage deux hémisphères et une même maison.',
    name: 'Aroha & Tunde',
    detail: 'Auckland ↔ Londres · en couple',
    src: person('aroha'),
  },
];

const faqs = [
  {
    question: 'Sankofa est-il gratuit ?',
    answer:
      'Créer un profil, parcourir les profils et recevoir des likes est gratuit. Vous pouvez envoyer jusqu’à 15 likes par jour et discuter avec vos matchs. Les abonnements Gold et Platinum débloquent les likes reçus, la messagerie illimitée et les filtres avancés.',
  },
  {
    question: 'Sankofa est-il ouvert à tous les pays ?',
    answer:
      'Oui. Sankofa est une plateforme mondiale : nos membres vivent sur les cinq continents et parlent plus de quarante langues. Les filtres de pays, de langues et de centres d’intérêt vous aident à rencontrer des personnes proches de chez vous ou à l’autre bout du monde.',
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
      'Sankofa est une démonstration produit complète : les paiements sont simulés, les profils sont fictifs et illustrés par des portraits générés par IA, et les messages reçus des membres de démonstration sont automatiques. Aucune donnée réelle n’est demandée.',
  },
];

export function HomePage() {
  return (
    <PublicLayout>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow"><Heart size={14} fill="currentColor" /> L’amour, sans frontières</span>
            <h1>
              Rencontrez quelqu’un, <em>où que vous soyez.</em>
            </h1>
            <p>
              Sankofa réunit des célibataires du monde entier — toutes les cultures, tous les continents —
              qui cherchent une relation sincère, sans frontières et sans masque. Des profils profonds,
              des affinités réelles.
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
                <Avatar src={person('aicha')} name="A" size="xs" />
                <Avatar src={person('kofi')} name="K" size="xs" />
                <Avatar src={person('priya')} name="P" size="xs" />
                <Avatar src={person('haruto')} name="H" size="xs" />
              </div>
              <span><strong>36 profils</strong> de démonstration · 31 villes · 5 continents</span>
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
                <Avatar src={person('priya')} name="Priya" size="sm" />
                <div>
                  <strong>Priya, 29</strong>
                  <span>Bengaluru · Inde</span>
                </div>
                <CompatRing value={93} size={46} />
              </div>
              <div className="hero-card-tags">
                <span>Randonnée</span><span>Lecture</span><span>Voyages</span>
              </div>
            </div>
          </div>
        </div>
        <div className="container hero-values">
          <span><BadgeCheck size={17} /> Profils vérifiés</span>
          <span><ShieldCheck size={17} /> Modération humaine</span>
          <span><Globe2 size={17} /> 5 continents</span>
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
              <li><Check size={16} /> Origines, pays de résidence et écart d’âge</li>
              <li><Check size={16} /> Vérification et activité récente</li>
            </ul>
            <Link to="/inscription" className="btn btn-dark">
              Calculer mes affinités <ArrowRight size={16} />
            </Link>
          </div>
          <div className="compat-demo">
            <div className="compat-demo-card">
              <img src={person('mei')} alt="" />
              <div className="compat-demo-body">
                <strong>Mei, 28</strong>
                <span>Shanghai · Chine</span>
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
              { src: person('priya'), name: 'Priya', city: 'Bengaluru', label: 'Ingénieure · Randonnée' },
              { src: person('haruto'), name: 'Haruto', city: 'Tokyo', label: 'Architecte · Design' },
              { src: person('aroha'), name: 'Aroha', city: 'Auckland', label: 'Graphiste · Océan' },
              { src: person('omar'), name: 'Omar', city: 'Dubaï', label: 'Entrepreneur · Voyages' },
              { src: person('ingrid'), name: 'Ingrid', city: 'Oslo', label: 'Paysagiste · Nature' },
            ].map((face) => (
              <Link to="/inscription" key={face.name} className="home-face">
                <img src={face.src} alt={`Portrait de ${face.name}`} />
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
            Portraits générés par IA pour la démonstration. Créez votre compte pour rencontrer la communauté.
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
              Sankofa est une application de démonstration complète. Les profils sont fictifs, les paiements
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
