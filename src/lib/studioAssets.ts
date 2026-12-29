import homeHeroCinema from '../assets/images/home_hero_cinema_1798542987394.jpg';
import moodPortraitWarm from '../assets/images/mood_portrait_warm_1798542987296.jpg';
import moodMonsoonStreet from '../assets/images/mood_monsoon_street_1798542988352.jpg';
import moodCeramicLight from '../assets/images/mood_ceramic_light_1798542989842.jpg';
import moodDuneHorizon from '../assets/images/mood_dune_horizon_1798542988454.jpg';
import moodBotanicalGlass from '../assets/images/mood_botanical_glass_1798542988327.jpg';

export interface CreativeMood {
  id: string;
  title: string;
  subtitle: string;
  kind: 'video' | 'image';
  image: string;
  alt: string;
  prompt: string;
  /** Desktop 12-column bento span classes */
  spanClass: string;
  /** Responsive card aspect classes */
  aspectClass: string;
}

export const STUDIO_BACKDROPS = {
  homeHeroVideo: homeHeroCinema,
  homeHeroImage: moodPortraitWarm,
  videoIdle: moodDuneHorizon,
  imageIdle: moodCeramicLight,
  authVisual: moodPortraitWarm,
  authMobileBanner: moodDuneHorizon,
  walletBanner: moodDuneHorizon,
  librarySignedOut: moodCeramicLight,
  libraryEmpty: moodBotanicalGlass,
} as const;

export const CREATIVE_MOODS: CreativeMood[] = [
  {
    id: 'monsoon-lanterns',
    title: 'Lantern rain',
    subtitle: 'Video · Atmospheric',
    kind: 'video',
    image: moodMonsoonStreet,
    alt: 'Rain-lit alleyway reflecting warm paper lanterns in wet cobblestones at night',
    prompt:
      'Slow dolly shot down a rain-kissed evening lane lit by warm paper lanterns, soft ripples across dark wet cobblestones, shallow depth of field, gentle falling rain, 35mm film grain.',
    spanClass: 'sm:col-span-2 lg:col-span-7',
    aspectClass: 'aspect-[16/10] lg:aspect-auto lg:h-[320px]',
  },
  {
    id: 'magnolia-glass',
    title: 'Magnolia light',
    subtitle: 'Image · Macro',
    kind: 'image',
    image: moodBotanicalGlass,
    alt: 'Soft ivory magnolia petals glowing behind curved fluted smoked glass with dew drops',
    prompt:
      'Dreamy macro still life of soft ivory and blush magnolia petals behind curved fluted smoked glass catching late-afternoon amber sunlight, delicate dew droplets, dark velvet backdrop.',
    spanClass: 'sm:col-span-1 lg:col-span-5',
    aspectClass: 'aspect-[4/5] sm:aspect-auto sm:h-[300px] lg:h-[320px]',
  },
  {
    id: 'terracotta-morning',
    title: 'Quiet clay',
    subtitle: 'Image · Still life',
    kind: 'image',
    image: moodCeramicLight,
    alt: 'Rounded handmade matte cream and warm terracotta ceramic vases in golden hour sunlight',
    prompt:
      'Minimalist studio photograph of rounded handmade matte cream and terracotta ceramic vessels on dark stone, soft ribbon of golden hour window light, calm organic curves, editorial film look.',
    spanClass: 'sm:col-span-1 lg:col-span-4',
    aspectClass: 'aspect-[4/3] lg:aspect-auto lg:h-[260px]',
  },
  {
    id: 'twilight-dunes',
    title: 'Copper dusk',
    subtitle: 'Video · Wide',
    kind: 'video',
    image: moodDuneHorizon,
    alt: 'Sweeping desert sand dunes traced by warm copper twilight rim light beneath a dark starry sky',
    prompt:
      'Slow aerial glide over curving desert sand dunes at twilight, soft copper sunset rim light tracing fine wind ripples under a calm midnight sky, serene atmospheric mist.',
    spanClass: 'sm:col-span-1 lg:col-span-5',
    aspectClass: 'aspect-[16/10] lg:aspect-auto lg:h-[260px]',
  },
  {
    id: 'ember-silk',
    title: 'Floating silk',
    subtitle: 'Image · Editorial',
    kind: 'image',
    image: moodPortraitWarm,
    alt: 'Translucent warm apricot silk fabric floating softly against a deep matte black studio background',
    prompt:
      'Editorial fine-art photograph of translucent warm apricot silk drifting weightlessly against deep matte charcoal, sculpted side light illuminating delicate folds, serene minimalist mood.',
    spanClass: 'sm:col-span-1 lg:col-span-3',
    aspectClass: 'aspect-[3/4] sm:aspect-auto sm:h-[260px]',
  },
];
