import type { JsonSchema, JsonSchemaProperty } from '../types/studio';

export interface VideoCapabilitySpec {
  resolutions: string[];
  defaultResolution: string;
  aspectRatios: string[];
  defaultAspectRatio: string;
  minSeconds: number;
  maxSeconds: number;
  defaultSeconds: number;
  supportsAudio: boolean;
  defaultAudio: boolean;
  maxImages: number;
  supportsDraft: boolean;
}

// Derived strictly from verified worker/adapters/* validation rules (since /api/v1/catalog/video/:id does not expose input_schema yet).
const VERIFIED_VIDEO_SPECS: Record<string, VideoCapabilitySpec> = {
  'kling-v4.5-preview': {
    resolutions: ['480p', '1080p'],
    defaultResolution: '1080p',
    aspectRatios: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'],
    defaultAspectRatio: '16:9',
    minSeconds: 4,
    maxSeconds: 45,
    defaultSeconds: 5,
    supportsAudio: true,
    defaultAudio: true,
    maxImages: 2,
    supportsDraft: true,
  },
};

export function getVideoModelSpec(modelId: string, inputModes: string[] = [], capabilities: Record<string, boolean> = {}): VideoCapabilitySpec {
  const known = VERIFIED_VIDEO_SPECS[modelId];
  if (known) return known;
  return {
    resolutions: ['720p', '1080p'],
    defaultResolution: '720p',
    aspectRatios: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'],
    defaultAspectRatio: '16:9',
    minSeconds: 5,
    maxSeconds: 10,
    defaultSeconds: 5,
    supportsAudio: inputModes.includes('audio') || Boolean(capabilities.audio),
    defaultAudio: false,
    maxImages: inputModes.includes('frames') ? 2 : inputModes.includes('image') ? 1 : 0,
    supportsDraft: Boolean(capabilities.draft_final),
  };
}

export function deriveImageFamily(modelId: string): string {
  const id = modelId.toLowerCase();
  if (id.includes('nano-banana') || id.includes('imagen')) return 'Google';
  if (id.includes('seedream')) return 'Seedream';
  if (id.includes('gpt-image')) return 'GPT Image';
  if (id.includes('flux')) return 'FLUX';
  if (id.includes('ideogram')) return 'Ideogram';
  if (id.includes('kling') || id.includes('kolors')) return 'Kling';
  if (id.includes('wan') || id.includes('qwen')) return 'Qwen / Wan';
  if (id.includes('recraft')) return 'Recraft';
  if (id.includes('minimax')) return 'MiniMax';
  const head = id.split(/[-_/]/)[0] || 'Other';
  return head.charAt(0).toUpperCase() + head.slice(1);
}

export function formatModelName(id: string): string {
  return id
    .replace(/[_/]+/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .replace(/\bGpt\b/g, 'GPT')
    .replace(/\bV(\d)/g, 'v$1')
    .replace(/\b2k\b/gi, '2K')
    .replace(/\b4k\b/gi, '4K');
}

export function getSchemaFieldType(prop: JsonSchemaProperty | undefined): string {
  if (!prop?.type) {
    if (Array.isArray(prop?.enum)) return 'enum';
    return 'unknown';
  }
  if (Array.isArray(prop.type)) {
    return prop.type.find((t) => t !== 'null') || 'string';
  }
  return prop.type;
}

export function extractImageSchemaControls(schema: JsonSchema | null | undefined) {
  const props = schema?.properties || {};
  const aspectProp = props.aspect_ratio || props.ratio;
  const aspectKey = props.aspect_ratio ? 'aspect_ratio' : props.ratio ? 'ratio' : null;
  const resolutionProp = props.resolution || props.size;
  const resolutionKey = props.resolution ? 'resolution' : props.size ? 'size' : null;
  const qualityProp = props.quality;
  const qualityKey = qualityProp ? 'quality' : null;
  const countProp = props.num_images || props.n || props.count || props.output_count;
  const countKey = props.num_images ? 'num_images' : props.n ? 'n' : props.count ? 'count' : props.output_count ? 'output_count' : null;
  const imagesProp = props.images || props.image_urls || props.reference_images || props.image;
  const imagesKey = props.images
    ? 'images'
    : props.image_urls
      ? 'image_urls'
      : props.reference_images
        ? 'reference_images'
        : props.image
          ? 'image'
          : null;
  const outputFormatProp = props.output_format;
  const outputFormatKey = outputFormatProp ? 'output_format' : null;
  const promptProp = props.prompt;

  return {
    props,
    promptProp,
    aspectKey,
    aspectProp,
    resolutionKey,
    resolutionProp,
    qualityKey,
    qualityProp,
    countKey,
    countProp,
    imagesKey,
    imagesProp,
    outputFormatKey,
    outputFormatProp,
  };
}

export function buildDefaultImageValues(schema: JsonSchema | null | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const props = schema?.properties || {};
  for (const [key, prop] of Object.entries(props)) {
    if (key === 'model' || key === 'prompt' || key === 'images' || key === 'image_urls' || key === 'reference_images' || key === 'image') {
      continue;
    }
    if (prop.default !== undefined) {
      out[key] = prop.default;
    } else if (Array.isArray(prop.enum) && prop.enum.length > 0) {
      if (key === 'aspect_ratio' && prop.enum.includes('16:9')) {
        out[key] = '16:9';
      } else {
        out[key] = prop.enum[0];
      }
    } else if (key === 'num_images' || key === 'n' || key === 'count' || key === 'output_count') {
      out[key] = prop.minimum ?? 1;
    }
  }
  return out;
}

export function reconcileValuesForSchema(
  current: Record<string, unknown>,
  nextSchema: JsonSchema | null | undefined,
): { values: Record<string, unknown>; resetFields: string[] } {
  const nextDefaults = buildDefaultImageValues(nextSchema);
  const props = nextSchema?.properties || {};
  const next: Record<string, unknown> = { ...nextDefaults };
  const resetFields: string[] = [];

  for (const [key, oldVal] of Object.entries(current)) {
    if (oldVal === undefined || oldVal === null || oldVal === '') continue;
    const prop = props[key];
    if (!prop) {
      resetFields.push(humanizeFieldName(key));
      continue;
    }
    if (Array.isArray(prop.enum)) {
      if (prop.enum.includes(oldVal as string | number | boolean)) {
        next[key] = oldVal;
      } else {
        resetFields.push(humanizeFieldName(key));
      }
      continue;
    }
    const type = getSchemaFieldType(prop);
    if (type === 'integer' || type === 'number') {
      const n = Number(oldVal);
      if (
        Number.isFinite(n) &&
        (prop.minimum === undefined || n >= prop.minimum) &&
        (prop.maximum === undefined || n <= prop.maximum)
      ) {
        next[key] = n;
      } else {
        resetFields.push(humanizeFieldName(key));
      }
      continue;
    }
    if (type === 'boolean' && typeof oldVal === 'boolean') {
      next[key] = oldVal;
      continue;
    }
    if (type === 'string' && typeof oldVal === 'string') {
      next[key] = oldVal;
      continue;
    }
    resetFields.push(humanizeFieldName(key));
  }

  return { values: next, resetFields: Array.from(new Set(resetFields)) };
}

export function humanizeFieldName(key: string): string {
  const map: Record<string, string> = {
    aspect_ratio: 'Aspect ratio',
    ratio: 'Aspect ratio',
    resolution: 'Resolution',
    size: 'Size',
    quality: 'Quality',
    num_images: 'Count',
    n: 'Count',
    count: 'Count',
    output_count: 'Count',
    output_format: 'Format',
    generate_audio: 'Audio',
    seconds: 'Duration',
    duration: 'Duration',
    draft: 'Draft mode',
    images: 'Reference image',
    image_urls: 'Reference images',
    reference_images: 'Reference images',
  };
  return map[key] || key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
