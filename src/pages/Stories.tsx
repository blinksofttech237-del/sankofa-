import { Link } from 'react-router-dom';
import { ArrowRight, Heart, MapPin, Quote, Sparkles } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { Avatar } from '../components/Avatar';
import { defaultAvatar } from '../lib/utils';

const stories = [
  {
    couple: 'Awa & Julien',
    cities: 'Dakar ↔ Lyon',
    since: 'Ensemble depuis 2024',
    src: defaultAvatar('Femme', 4),
    quote:
      'Nos premiers messages parlaient de cuisine et de foot. Au troisième, on a découvert qu’on avait grandi à deux rues d’écart sans jamais se croiser. Le hasard fait parfois très bien les choses.',
    tags: ['Cuisine', 'Football', 'Famille'],
  },
  {
    couple: 'Chidi & Sarah',
    cities: 'Lagos ↔ Londres',
    since: 'Mariés en 2025',
    src: defaultAvatar('Homme', 5),
    quote:
      'On cherchait tous les deux une relation sérieuse, sans jeux. Sankofa nous a épargné des mois de malentendus. Six mois après le premier appel, je demandais sa main.',
    tags: ['Mariage', 'Gospel', 'Voyages'],
  },
  {
    couple: 'Nadia & Kwabena',
    cities: 'Accra ↔ Montréal',
    since: 'En couple, bientôt à Accra',
    src: defaultAvatar('Femme', 8),
    quote:
      'La distance nous a appris à parler vraiment. Deux fusceaux horaires, mille messages, et l’envie d’un même avenir. Nous construisons notre maison et notre vie.',
    tags: ['Architecture', 'Lecture', 'Entrepreneuriat'],
  },
  {
    couple: 'Selam & Thomas',
    cities: 'Nairobi ↔ Paris',
    since: 'Premier rendez-vous à Rome',
    src: defaultAvatar('Homme', 3),
    quote:
      'Le hasard d’un like, puis une conversation sur les cafés éthiopiens. On s’est retrouvés à Rome pour un week-end. C’était il y a un an, et on ne s’est plus quittés.',
    tags: ['Café', 'Photographie', 'Italie'],
  },
];

export function StoriesPage() {
  return (
    <PublicLayout>
      <section className="editorial-hero">
        <div className="container">
          <span className="eyebrow"><Heart size={14} fill="currentColor" /> Histoires de rencontres</span>
          <h1>Derrières les profils, <em>des vies qui se rencontrent.</em></h1>
          <p>
            Des premières conversations aux premiers billets d’avion, voici des histoires fictives qui illustrent
            ce que Sankofa cherche à rendre possible : des liens sincères, par-delà les frontières.
          </p>
        </div>
      </section>

      <section className="section stories-editorial">
        <div className="container story-grid">
          {stories.map((story, index) => (
            <article key={story.couple} className={index % 2 === 0 ? 'story-card' : 'story-card reversed'}>
              <div className="story-visual">
                <img src={story.src} alt={`Illustration de ${story.couple}`} />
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
            Toutes les histoires et tous les profils présentés sont fictifs. Sankofa est une démonstration produit
            conçue pour illustrer une plateforme de rencontres complète.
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
