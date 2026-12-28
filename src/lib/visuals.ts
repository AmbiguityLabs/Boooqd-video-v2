import exploreArmorPortrait from '../assets/images/explore_armor_portrait_1798378576638.jpg';
import exploreLimeStreet from '../assets/images/explore_lime_street_1798378576553.jpg';
import landingDustArena from '../assets/images/landing_dust_arena_1798378578961.jpg';
import studioNightTrails from '../assets/images/studio_night_trails_1798378578466.jpg';
import studioPresetCrimson from '../assets/images/studio_preset_crimson_1798378576267.jpg';
import studioPresetForest from '../assets/images/studio_preset_forest_1798378573495.jpg';

export const STUDIO_VISUALS = {
  armorPortrait: exploreArmorPortrait,
  limeStreet: exploreLimeStreet,
  dustArena: landingDustArena,
  nightTrails: studioNightTrails,
  presetCrimson: studioPresetCrimson,
  presetForest: studioPresetForest,
} as const;

export interface VideoStylePreset {
  id: string;
  label: string;
  subtitle: string;
  image: string;
  aspectRatio: string;
  seconds: number;
  resolution: string;
  prompt: string;
}

export const VIDEO_STYLE_PRESETS: VideoStylePreset[] = [
  {
    id: 'general',
    label: 'GENERAL',
    subtitle: 'Full manual control for camera & lighting',
    image: studioPresetCrimson,
    aspectRatio: '16:9',
    seconds: 5,
    resolution: '480p',
    prompt:
      'Dramatic portrait illuminated by deep crimson neon tube light in a dark studio, slow dolly push-in, subtle film grain, shallow depth of field.',
  },
  {
    id: 'lime-street',
    label: 'STREET TRACK',
    subtitle: 'Dynamic twilight urban editorial tracking shot',
    image: exploreLimeStreet,
    aspectRatio: '16:9',
    seconds: 5,
    resolution: '1080p',
    prompt:
      'Fashion editorial subject in an electric lime technical jacket walking across wet asphalt at blue hour, smooth gimbal tracking shot, sodium street reflections.',
  },
  {
    id: 'forest-still',
    label: 'MOSS CINEMA',
    subtitle: 'Misty atmospheric portrait in quiet woodland',
    image: studioPresetForest,
    aspectRatio: '9:16',
    seconds: 5,
    resolution: '1080p',
    prompt:
      'Ethereal subject resting against a mossy ancient branch inside a misty temperate forest, drifting fog, gentle vertical crane drift, natural overcast light.',
  },
  {
    id: 'night-trails',
    label: 'NIGHT TRAILS',
    subtitle: 'Fast neon car streaks & handheld energy',
    image: studioNightTrails,
    aspectRatio: '16:9',
    seconds: 5,
    resolution: '480p',
    prompt:
      'Denim-jacketed traveler standing on a city crosswalk at night while streaking neon car headlights blur past in long-exposure motion trails, slight handheld sway.',
  },
  {
    id: 'armor-reveal',
    label: 'ARMOR REVEAL',
    subtitle: 'Sci-fi metallic rim-lit hero closeup',
    image: exploreArmorPortrait,
    aspectRatio: '16:9',
    seconds: 5,
    resolution: '1080p',
    prompt:
      'Close-up cinematic reveal of matte obsidian and brushed titanium armor plates catching sharp acid-lime rim light, subtle steam rising in dark hangar.',
  },
  {
    id: 'arena-wide',
    label: 'ARENA WIDE',
    subtitle: 'Backlit dust plumes and epic wide framing',
    image: landingDustArena,
    aspectRatio: '16:9',
    seconds: 8,
    resolution: '1080p',
    prompt:
      'Wide anamorphic shot inside a cavernous timber arena backlit by golden rays piercing thick swirling dust, horse rider silhouette in slow motion.',
  },
];

export const EXPLORE_SHOWCASE_CARDS = [
  {
    id: 'exp-armor',
    title: 'CINEMA VIDEO STUDIO',
    description: 'Text, image, and reference-frame motion with live parameter control',
    image: exploreArmorPortrait,
    route: 'video' as const,
    accentLabel: 'VIDEO',
    prompt: VIDEO_STYLE_PRESETS[4].prompt,
  },
  {
    id: 'exp-lime',
    title: 'EDITORIAL IMAGE ENGINE',
    description: 'High-contrast portraits, fashion stills, and product visuals',
    image: exploreLimeStreet,
    route: 'image' as const,
    accentLabel: 'IMAGE',
    prompt:
      'Editorial twilight street portrait in sharp electric lime technical outerwear, wet asphalt reflections, 50mm lens, crisp shadows.',
  },
  {
    id: 'exp-crimson',
    title: 'NEON PORTRAIT MOTION',
    description: 'Moody crimson studio lighting with smooth camera push-in',
    image: studioPresetCrimson,
    route: 'video' as const,
    accentLabel: 'PRESET',
    prompt: VIDEO_STYLE_PRESETS[0].prompt,
  },
  {
    id: 'exp-trails',
    title: 'LONG-EXPOSURE STREET',
    description: 'City night streaks and handheld documentary energy',
    image: studioNightTrails,
    route: 'video' as const,
    accentLabel: 'FRAME',
    prompt: VIDEO_STYLE_PRESETS[3].prompt,
  },
];

export const AUTH_PREVIEW_SLIDES = [
  {
    id: 'video',
    tab: 'Video Studio',
    badge: 'Live Studio',
    title: 'MAKE VIDEOS FAST',
    subtitle: 'Generate cinematic clips from text prompts or reference frames.',
    image: landingDustArena,
  },
  {
    id: 'image',
    tab: 'Image Models',
    badge: '35+ Models',
    title: 'PRO IMAGE ENGINE',
    subtitle: 'Switch seamlessly between models with dynamic aspect & quality controls.',
    image: exploreArmorPortrait,
  },
  {
    id: 'presets',
    tab: 'Style Presets',
    badge: 'One Click',
    title: 'VISUAL PRESETS',
    subtitle: 'Load lighting, camera direction, and aspect ratios in one click.',
    image: exploreLimeStreet,
  },
  {
    id: 'credits',
    tab: 'BDT Credits',
    badge: 'No Lock-In',
    title: 'PAY PER CREATE',
    subtitle: 'Simple prepaid credits in BDT via bKash, Nagad, or Rocket.',
    image: studioPresetCrimson,
  },
];
