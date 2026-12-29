import homeHeroCinema from '../assets/images/home_hero_cinema_1798542987394.jpg';
import moodPortraitWarm from '../assets/images/mood_portrait_warm_1798542987296.jpg';
import moodMonsoonStreet from '../assets/images/mood_monsoon_street_1798542988352.jpg';
import moodCeramicLight from '../assets/images/mood_ceramic_light_1798542989842.jpg';
import moodDuneHorizon from '../assets/images/mood_dune_horizon_1798542988454.jpg';
import moodBotanicalGlass from '../assets/images/mood_botanical_glass_1798542988327.jpg';
import screenVideoStudio from '../assets/images/screen_video_studio_1798543424488.jpg';
import screenImageStudio from '../assets/images/screen_image_studio_1798543422840.jpg';
import screenLibraryArchive from '../assets/images/screen_library_archive_1798543423640.jpg';
import screenWalletVault from '../assets/images/screen_wallet_vault_1798543423615.jpg';
import screenAuthThreshold from '../assets/images/screen_auth_threshold_1798543425151.jpg';
import screenLibraryCanvas from '../assets/images/screen_library_canvas_1798543425354.jpg';

export interface ScreenArt {
  src: string;
  alt: string;
  title: string;
  /** Short evocative line capturing why this image belongs on this screen */
  significance: string;
  /** Focal point for object-position so key subject stays framed across viewports */
  position?: string;
}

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

/**
 * Every screen carries its own distinct, non-repeating photograph chosen for
 * its symbolic relationship to that space.
 */
export const SCREEN_ART = {
  homeHeroVideo: {
    src: homeHeroCinema,
    alt: 'Traveler standing on a misty dusk rooftop overlooking warm glowing city lights',
    title: 'Horizon',
    significance: 'Where every story begins — overlooking a city of warm lights at dusk',
    position: '50% 42%',
  },
  homeHeroImage: {
    src: moodPortraitWarm,
    alt: 'Translucent warm apricot silk drifting softly against a deep obsidian backdrop',
    title: 'Floating silk',
    significance: 'Weightless light, texture, and stillness shaped into one frame',
    position: '50% 46%',
  },
  videoStudio: {
    src: screenVideoStudio,
    alt: 'Vintage anamorphic cinema lens resting in dark studio haze with warm amber dust beams',
    title: 'Optics & motion',
    significance: 'A cinema lens catching drifting light — framing time and movement',
    position: '52% 48%',
  },
  imageStudio: {
    src: screenImageStudio,
    alt: 'Frosted crystal prism on dark volcanic slate refracting warm golden light streaks',
    title: 'Refraction & stillness',
    significance: 'Bending imagination through clear glass into a single still frame',
    position: '50% 50%',
  },
  libraryArchive: {
    src: screenLibraryArchive,
    alt: 'Minimalist dark film archive with a warm backlit glass light-table of 35mm contact sheets',
    title: 'The archive',
    significance: 'A warm light-table where every finished frame waits for inspection',
    position: '56% 52%',
  },
  libraryEmpty: {
    src: screenLibraryCanvas,
    alt: 'Overlapping translucent vellum sheets with soft fern shadows resting on wet basalt stone',
    title: 'Fresh vellum',
    significance: 'Layered translucent sheets waiting for their first impression',
    position: '50% 48%',
  },
  walletVault: {
    src: screenWalletVault,
    alt: 'Layered smoked amber glass slabs and brushed dark bronze plates in warm rim light',
    title: 'Quiet clarity',
    significance: 'Smoked glass and bronze — transparent balance with zero clutter',
    position: '50% 50%',
  },
  authThreshold: {
    src: screenAuthThreshold,
    alt: 'Arched stone doorway framed by billowing sheer linen curtains opening into golden dusk',
    title: 'The threshold',
    significance: 'Stepping from quiet shadow into a private studio bathed in warm dusk',
    position: '50% 44%',
  },
} as const satisfies Record<string, ScreenArt>;

export const STUDIO_BACKDROPS = {
  homeHeroVideo: SCREEN_ART.homeHeroVideo.src,
  homeHeroImage: SCREEN_ART.homeHeroImage.src,
  videoIdle: SCREEN_ART.videoStudio.src,
  imageIdle: SCREEN_ART.imageStudio.src,
  authVisual: SCREEN_ART.authThreshold.src,
  authMobileBanner: SCREEN_ART.authThreshold.src,
  walletBanner: SCREEN_ART.walletVault.src,
  librarySignedOut: SCREEN_ART.libraryArchive.src,
  libraryEmpty: SCREEN_ART.libraryEmpty.src,
} as const;

export const CREATIVE_MOODS: CreativeMood[] = [
  {
    id: 'monsoon-lanterns',
    title: 'Lantern rain',
    subtitle: 'Video · Atmosphere & reflection',
    kind: 'video',
    image: moodMonsoonStreet,
    alt: 'Rain-lit alleyway reflecting warm paper lanterns in wet cobblestones at night',
    prompt:
      'Slow dolly shot down a rain-kissed evening lane lit by warm paper lanterns, soft ripples across dark wet cobblestones, shallow depth of field, gentle falling rain, 35mm film grain.',
    spanClass: 'sm:col-span-2 lg:col-span-7',
    aspectClass: 'aspect-[16/10] lg:aspect-auto lg:h-[340px]',
  },
  {
    id: 'magnolia-glass',
    title: 'Magnolia light',
    subtitle: 'Image · Glass & translucency',
    kind: 'image',
    image: moodBotanicalGlass,
    alt: 'Soft ivory magnolia petals glowing behind curved fluted smoked glass with dew drops',
    prompt:
      'Dreamy macro still life of soft ivory and blush magnolia petals behind curved fluted smoked glass catching late-afternoon amber sunlight, delicate dew droplets, dark velvet backdrop.',
    spanClass: 'sm:col-span-1 lg:col-span-5',
    aspectClass: 'aspect-[4/5] sm:aspect-auto sm:h-[320px] lg:h-[340px]',
  },
  {
    id: 'terracotta-morning',
    title: 'Quiet clay',
    subtitle: 'Image · Form & tactile light',
    kind: 'image',
    image: moodCeramicLight,
    alt: 'Rounded handmade matte cream and warm terracotta ceramic vases in golden hour sunlight',
    prompt:
      'Minimalist studio photograph of rounded handmade matte cream and terracotta ceramic vessels on dark stone, soft ribbon of golden hour window light, calm organic curves, editorial film look.',
    spanClass: 'sm:col-span-1 lg:col-span-4',
    aspectClass: 'aspect-[4/3] lg:aspect-auto lg:h-[272px]',
  },
  {
    id: 'twilight-dunes',
    title: 'Copper dusk',
    subtitle: 'Video · Scale & wide glide',
    kind: 'video',
    image: moodDuneHorizon,
    alt: 'Sweeping desert sand dunes traced by warm copper twilight rim light beneath a dark starry sky',
    prompt:
      'Slow aerial glide over curving desert sand dunes at twilight, soft copper sunset rim light tracing fine wind ripples under a calm midnight sky, serene atmospheric mist.',
    spanClass: 'sm:col-span-1 lg:col-span-5',
    aspectClass: 'aspect-[16/10] lg:aspect-auto lg:h-[272px]',
  },
  {
    id: 'ember-silk',
    title: 'Floating silk',
    subtitle: 'Image · Weightless motion',
    kind: 'image',
    image: moodPortraitWarm,
    alt: 'Translucent warm apricot silk fabric floating softly against a deep matte black studio background',
    prompt:
      'Editorial fine-art photograph of translucent warm apricot silk drifting weightlessly against deep matte charcoal, sculpted side light illuminating delicate folds, serene minimalist mood.',
    spanClass: 'sm:col-span-1 lg:col-span-3',
    aspectClass: 'aspect-[3/4] sm:aspect-auto sm:h-[272px]',
  },
];
