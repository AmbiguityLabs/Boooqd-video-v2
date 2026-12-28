import heroDune from '../assets/images/reikai_hero_dune_1798439080875.jpg';
import heroTokyo from '../assets/images/reikai_hero_tokyo_1798439079663.jpg';
import posterAstronaut from '../assets/images/reikai_poster_astronaut_1798439081681.jpg';
import posterBlade from '../assets/images/reikai_poster_blade_1798439080721.jpg';
import posterForest from '../assets/images/reikai_poster_forest_1798439097949.jpg';
import posterMech from '../assets/images/reikai_poster_mech_1798439099027.jpg';

export interface ReikaiShowcaseCard {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  rating: string;
  year: string;
  kind: 'video' | 'image';
  image: string;
  prompt: string;
  aspectRatio: string;
}

export const REIKAI_HERO_SLIDES: ReikaiShowcaseCard[] = [
  {
    id: 'dune-horizon',
    title: 'Dune Horizon',
    subtitle: 'Monumental desert silhouette beneath a blazing golden dusk sun — anamorphic 65mm motion.',
    badge: 'NEW',
    rating: '4K',
    year: '2026',
    kind: 'video',
    image: heroDune,
    prompt:
      'Epic ultra-cinematic sci-fi desert film still at golden dusk, monumental silhouette of a cloaked wanderer gazing across towering dunes beneath a blazing giant sun, slow dolly push-in, Kodak 65mm film grain.',
    aspectRatio: '16:9',
  },
  {
    id: 'neon-shinjuku',
    title: 'Rain over Shinjuku',
    subtitle: 'Rain-slicked asphalt catching crimson and icy cyan neon reflections with slow handheld glide.',
    badge: 'LIVE',
    rating: 'HDR',
    year: '2026',
    kind: 'video',
    image: heroTokyo,
    prompt:
      'Cinematic neon night Tokyo street still, rain-slicked asphalt reflecting crimson red and icy cyan signs, solitary figure under clear umbrella in drifting mist, smooth anamorphic tracking shot.',
    aspectRatio: '16:9',
  },
];

export const REIKAI_POSTER_CARDS: ReikaiShowcaseCard[] = [
  {
    id: 'crimson-torii',
    title: 'Crimson Torii',
    subtitle: 'Ink-black fog, glowing gate & blade sparks',
    badge: 'IMG',
    rating: '9.4',
    year: 'Portrait',
    kind: 'image',
    image: posterBlade,
    prompt:
      'High-contrast vertical cinema poster of a futuristic samurai standing under a glowing crimson torii gate in drifting embers and ink-black fog, sharp red rim lighting.',
    aspectRatio: '3:4',
  },
  {
    id: 'eclipse-orbit',
    title: 'Eclipse Orbit',
    subtitle: 'Lone astronaut above a crimson ringed world',
    badge: 'IMG',
    rating: '9.2',
    year: 'Portrait',
    kind: 'image',
    image: posterAstronaut,
    prompt:
      'Vertical prestige sci-fi cinema artwork of a lone astronaut floating above a luminous crimson-lit ringed eclipse planet in deep pure-black space.',
    aspectRatio: '3:4',
  },
  {
    id: 'ridge-sunset',
    title: 'Shrine Valley',
    subtitle: 'Mossy mountain ridge & drifting golden cloud sea',
    badge: 'ANIME',
    rating: '9.1',
    year: 'Portrait',
    kind: 'image',
    image: posterForest,
    prompt:
      'Vertical anime-inspired cinematic art of a young wanderer standing on a mossy shrine ridge overlooking a golden-lit misty mountain valley at sunset.',
    aspectRatio: '3:4',
  },
  {
    id: 'obsidian-visor',
    title: 'Obsidian Visor',
    subtitle: 'Falling ash & steel-blue studio beams',
    badge: 'CGI',
    rating: '9.0',
    year: 'Portrait',
    kind: 'image',
    image: posterMech,
    prompt:
      'Vertical dark sci-fi studio still of a sleek obsidian mecha helmet glowing with thin red optics in falling ash and steel blue volumetric light beams.',
    aspectRatio: '3:4',
  },
];

export const REIKAI_CATEGORIES = [
  'Cinema',
  'Anime',
  'Sci-Fi',
  'Cyberpunk',
  'Portrait',
  'Editorial',
  '3D CGI',
  'Noir',
];

export const REIKAI_ASSETS = {
  heroDune,
  heroTokyo,
  posterBlade,
  posterAstronaut,
  posterForest,
  posterMech,
} as const;
