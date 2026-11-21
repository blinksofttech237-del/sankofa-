import { Link } from 'react-router-dom';
import { ArrowRight, Heart, MapPin, Quote, Sparkles } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';

const stories = [
  {
    couple: 'Camille & Mateo',
    cities: 'Paris ↔ Mexico',
    since: 'Ensemble depuis 2024',
    src: '/photos/stories/camille-mateo.jpg',
    quote:
      'Nos premiers messages parlaient de cuisine créole et de marchés mexicains. Au troisième, on avait déjà réservé un billet d’avion. Deux cultures, deux cuisines, et l’envie de n’en faire qu’une.',
    tags: ['Cuisine', 'Voyages', 'Famille'],
  },
  {
    couple: 'Mei & Luca',
    cities: 'Shanghai ↔ Milan',
    since: 'Mariés en 2025',
    src: '/photos/stories/mei-luca.jpg',
    quote:
      'On cherchait tous les deux une relation sérieuse, sans jeux. Sankofa nous a épargné des mois de malentendus. Six mois après le premier appel, je demandais sa main — en italien, avec un accent shanghaien.',
    tags: ['Design', 'Thé', 'Art'],
  },
  {
    couple: 'Aroha & Tunde',
    cities: 'Auckland ↔ Londres',
    since: 'En couple, deux hémisphères',
    src: '/photos/stories/aroha-tunde.jpg',
    quote:
      'La distance nous a appris à parler vraiment. Douze heures de décalage, mille messages, et l’envie d’un même avenir. Nous partageons aujourd’hui deux hémisphères et une même maison.',
    tags: ['Océan', 'Podcasts', 'Voyages'],
  },
  {
    couple: 'Priya & Sofía',
    cities: 'Bengaluru ↔ Bogotá',
    since: 'Premier rendez-vous à Lisbonne',
    src: '/photos/stories/priya-sofia.jpg',
    quote:
      'Le hasard d’un like, puis une conversation sur la randonnée et le cinéma. On s’est retrouvées à Lisbonne, à mi-chemin de nos deux vies. C’était il y a un an, et on ne s’est plus quittées.',
    tags: ['Danse', 'Randonnée', 'Cinéma'],
  },
];

export function StoriesPage() {
  return (
    <PublicLayout>
      <section className="editorial-hero">
        <div className="container">
          <span className="eyebrow"><Heart size={14} fill="currentColor" /> Histoires de rencontres</span>
          <h1>Derrière les profils, <em>des vies qui se rencontrent.</em></h1>
          <p>
            Des premières conversations aux premiers billets d’avion, voici des histoires fictives qui illustrent
            ce que Sankofa cherche à rendre possible : des liens sincères, par-delà les frontières, les langues
            et les cultures.
          </p>
        </div>
      </section>

      <section className="section stories-editorial">
        <div className="container story-grid">
          {stories.map((story, index) => (
            <article key={story.couple} className={index % 2 === 0 ? 'story-card' : 'story-card reversed'}>
              <div className="story-visual">
                <img src={story.src} alt={`Photo de ${story.couple}`} />
                <span className="story-heart"><Heart size={18} fill="currentColor" /></span>
              </div>
              <div className="story-copy">
                <span className="story-meta"><MapPin size={13} /> {story.cities} · {story.since}</span>
                <h2>{story.couple}</h2>
                <Quote size={22} />
                <p>{story.quote}</p>
                <div className="story-tags">
                  {story.tags.map((tag) => <span key={tag} className="tag">{tag}</span>)}
                </div>
                <Link to="/inscription" className="text-link">
                  Écrire votre propre histoire <ArrowRight size={15} />
                </Link>
              </div>
            </article>
          ))}
        </div>

        <div className="container story-note">
          <Sparkles size={17} />
          <p>
            Toutes les histoires et tous les profils présentés sont fictifs, illustrés par des photos générées
            par IA. Sankofa est une démonstration produit conçue pour illustrer une plateforme de rencontres
            mondiale complète.
          </p>
        </div>
      </section>

      <section className="final-cta">
        <div className="container final-cta-inner">
          <span className="eyebrow light"><Heart size={14} fill="currentColor" /> À vous de jouer</span>
          <h2>La prochaine histoire pourrait être la vôtre.</h2>
          <Link to="/inscription" className="btn btn-light btn-lg">
            Créer mon profil gratuit <ArrowRight size={18} />
          </Link>
        </div>
      </section>
    </PublicLayout>
  );
}
