import bytedanceLogo from '../assets/logos/bytedance.png';
import deepmindLogo from '../assets/logos/deepmind.png';
import fluxLogo from '../assets/logos/flux.png';
import geminiLogo from '../assets/logos/gemini.png';
import grokLogo from '../assets/logos/grok.png';
import klingLogo from '../assets/logos/kling.png';
import midjourneyLogo from '../assets/logos/midjourney.png';
import minimaxLogo from '../assets/logos/minimax.png';
import museLogo from '../assets/logos/muse.png';
import nanobananaLogo from '../assets/logos/nanobanana.png';
import openaiLogo from '../assets/logos/openai.png';
import pixverseLogo from '../assets/logos/pixverse.png';
import qwenLogo from '../assets/logos/qwen.png';
import sandaiLogo from '../assets/logos/sandai.png';
import wanLogo from '../assets/logos/wan.png';

export interface ModelLogoEntry {
  key: string;
  company: string;
  alt: string;
  src: string;
  /** Matches lowercase model id or display name. */
  test: (value: string) => boolean;
}

const MODEL_LOGO_REGISTRY: readonly ModelLogoEntry[] = [
  {
    key: 'nanobanana',
    company: 'Google Gemini',
    alt: 'Nano Banana logo',
    src: nanobananaLogo,
    test: (v) => v.includes('nano-banana') || v.includes('nano banana') || v.includes('nanobanana'),
  },
  {
    key: 'gemini',
    company: 'Google Gemini',
    alt: 'Google Gemini logo',
    src: geminiLogo,
    test: (v) => v.includes('gemini'),
  },
  {
    key: 'veo',
    company: 'Google DeepMind',
    alt: 'Google DeepMind logo',
    src: deepmindLogo,
    test: (v) => /^veo(\b|[-_.])/.test(v) || v.includes('veo ') || v.includes('deepmind'),
  },
  {
    key: 'kling',
    company: 'Kuaishou',
    alt: 'Kling AI logo',
    src: klingLogo,
    test: (v) => v.includes('kling'),
  },
  {
    key: 'seedance',
    company: 'ByteDance',
    alt: 'ByteDance logo',
    src: bytedanceLogo,
    test: (v) => v.includes('seedance') || v.includes('seedream') || v.includes('bytedance'),
  },
  {
    key: 'openai',
    company: 'OpenAI',
    alt: 'OpenAI logo',
    src: openaiLogo,
    test: (v) => v.includes('gpt-image') || v.includes('gpt image') || v.includes('openai') || v.includes('sora'),
  },
  {
    key: 'minimax',
    company: 'MiniMax',
    alt: 'MiniMax logo',
    src: minimaxLogo,
    test: (v) => v.includes('minimax') || v.includes('hailuo'),
  },
  {
    key: 'wan',
    company: 'Alibaba',
    alt: 'Alibaba Wan logo',
    src: wanLogo,
    test: (v) => v.includes('happywan') || /^wan(\b|[-_.])/.test(v) || v.includes('wan '),
  },
  {
    key: 'qwen',
    company: 'Alibaba Qwen',
    alt: 'Qwen logo',
    src: qwenLogo,
    test: (v) => v.includes('qwen'),
  },
  {
    key: 'grok',
    company: 'xAI',
    alt: 'Grok logo',
    src: grokLogo,
    test: (v) => v.includes('grok') || v.includes('xai'),
  },
  {
    key: 'pixverse',
    company: 'PixVerse',
    alt: 'PixVerse logo',
    src: pixverseLogo,
    test: (v) => v.includes('pixverse'),
  },
  {
    key: 'sandai',
    company: 'Sand AI',
    alt: 'Sand AI logo',
    src: sandaiLogo,
    test: (v) => v.includes('magi') || v.includes('sand ai') || v.includes('sandai'),
  },
  {
    key: 'muse',
    company: 'Meta',
    alt: 'Meta Muse logo',
    src: museLogo,
    test: (v) => v.includes('muse'),
  },
  {
    key: 'midjourney',
    company: 'Midjourney',
    alt: 'Midjourney logo',
    src: midjourneyLogo,
    test: (v) => /^mj(\b|[-_.])/.test(v) || v.includes('mj ') || v.includes('midjourney'),
  },
  {
    key: 'flux',
    company: 'Black Forest Labs',
    alt: 'FLUX logo',
    src: fluxLogo,
    test: (v) => v.includes('flux') || v.includes('bfl'),
  },
];

export interface ResolvedModelLogo {
  key: string;
  company: string;
  alt: string;
  src: string;
}

/**
 * Resolves the bundled official PNG brand logo for a model ID or display name.
 * Checks model ID first (canonical API key), then display name.
 */
export function resolveModelLogo(
  modelId?: string | null,
  modelName?: string | null,
): ResolvedModelLogo | null {
  const candidates = [modelId, modelName]
    .map((s) => (s || '').trim().toLowerCase())
    .filter(Boolean);

  for (const value of candidates) {
    for (const entry of MODEL_LOGO_REGISTRY) {
      if (entry.test(value)) {
        return {
          key: entry.key,
          company: entry.company,
          alt: entry.alt,
          src: entry.src,
        };
      }
    }
  }

  return null;
}
