export type StudioRoute = 'landing' | 'explore' | 'video' | 'image' | 'history' | 'wallet' | 'checkout';

export interface VideoModelSummary {
  id: string;
  family: string;
  name: string;
  enabled: boolean;
  input_modes: string[];
  capabilities?: Record<string, boolean>;
}

export interface JsonSchemaProperty {
  type?: string | string[];
  title?: string;
  description?: string;
  enum?: (string | number | boolean)[];
  default?: unknown;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  items?: JsonSchemaProperty;
  format?: string;
  const?: unknown;
}

export interface JsonSchema {
  type?: string;
  properties?: Record<string, JsonSchemaProperty>;
  required?: string[];
  additionalProperties?: boolean;
}

export interface CatalogModelPricingRange {
  min_credits: number | null;
  max_credits: number | null;
  min_bdt: number | null;
  max_bdt: number | null;
  spec_count: number;
}

export interface CatalogImageModel {
  id: string;
  category: 'image' | 'audio';
  enabled: boolean;
  availability: string | null;
  pricing: CatalogModelPricingRange;
  input_schema?: JsonSchema | null;
}

export interface CatalogAllResponse {
  counts: {
    video: number;
    image: number;
    audio: number;
    text: number;
    workflows: number;
    total_models: number;
  };
  dynamic_generations_enabled: boolean;
  credits_per_bdt: number;
  data: {
    video: VideoModelSummary[];
    image: CatalogImageModel[];
    audio: CatalogImageModel[];
  };
}

export interface ImagePricingSpec {
  id: string;
  spec: Record<string, unknown>;
  cost_credits: number | null;
  estimated_bdt: number | null;
}

export interface CatalogModelDetail {
  id: string;
  category: 'image' | 'audio';
  enabled: boolean;
  availability: string | null;
  input_schema: JsonSchema | null;
  pricing_specs: ImagePricingSpec[];
}

export interface EstimateResult {
  valid: boolean;
  enabled: boolean;
  model: string;
  cost_credits: number | null;
  credits_per_bdt: number | null;
  estimated_bdt: number | null;
  note?: string;
}

export interface ShowcaseItem {
  id: string;
  title: string;
  video_url: string;
  created_at: string;
  prompt?: string | null;
  aspect_ratio?: string | null;
}

export interface WalletData {
  user_id?: string;
  balance: number;
  currency: string;
  credits_per_bdt: number;
  balance_bdt: number;
}

export interface LedgerEntry {
  id: number;
  delta: number;
  balance_after: number;
  reason: string;
  ref: string;
  created_at: string;
}

export interface OrderEntry {
  id: string;
  amount_bdt: number;
  credit: number;
  status: string;
  trx_id: string | null;
  failure_reason: string | null;
  created_at: string;
}

export type MfsId = 'BKASH' | 'NAGAD' | 'ROCKET';

export interface MfsMethodConfig {
  id: MfsId;
  label: string;
  number: string;
  account_type: 'personal' | 'merchant' | 'agent';
  action: 'Send Money' | 'Payment' | 'Cash Out';
  dial_code: string;
  supports_phone_verify: boolean;
}

export interface TopupMethodsResponse {
  ok: boolean;
  min_topup_bdt: number;
  max_topup_bdt: number;
  credits_per_bdt: number;
  direct_verify_available: boolean;
  hosted_checkout_available: boolean;
  methods: MfsMethodConfig[];
}

export interface TopupOrderResponse {
  ok: boolean;
  order_id: string;
  amount_bdt: number;
  credit: number;
  status: 'pending' | 'paid' | 'failed';
  expires_in_seconds: number;
  created_at: string;
  methods: MfsMethodConfig[];
}

export interface TopupVerifyResponse {
  ok: boolean;
  status: 'paid';
  already_paid?: boolean;
  order_id: string;
  amount_bdt: number;
  credits_added: number;
  trx_id: string;
  mfs_type: MfsId;
  balance: number | null;
}

export interface VideoJobItem {
  id: string;
  model: string | null;
  mode: string | null;
  status: 'queued' | 'sending' | 'running' | 'done' | 'failed';
  seconds: number;
  resolution: string;
  aspect_ratio: string | null;
  cost: number;
  actual_billable_seconds?: number | null;
  refunded_credits?: number | null;
  video_key?: string | null;
  review?: boolean;
  created_at: string;
  status_at?: string;
  draft_task_id?: string | null;
  last_frame_key?: string | null;
}

export interface GenerationItem {
  id: string;
  category: 'image' | 'audio' | 'text';
  model: string;
  status: 'queued' | 'sending' | 'running' | 'done' | 'failed';
  cost: number;
  refunded_credits?: number | null;
  output?: Record<string, unknown> | null;
  has_asset?: boolean;
  asset_url?: string | null;
  review?: boolean;
  created_at: string | null;
  status_at?: string | null;
}

export interface UploadedRef {
  key: string;
  name: string;
  kind: 'image' | 'video' | 'audio';
  mime: string;
  previewUrl: string;
}

export interface VideoDraft {
  model: string;
  prompt: string;
  seconds: number;
  resolution: string;
  aspect_ratio: string;
  generate_audio: boolean;
  draft: boolean;
  draft_task_id: string;
  uploads: UploadedRef[];
}

export interface ImageDraft {
  model: string;
  prompt: string;
  values: Record<string, unknown>;
  uploads: UploadedRef[];
}

export interface ActiveTrackedJob {
  id: string;
  kind: 'video' | 'image';
  model: string;
  status: 'queued' | 'sending' | 'running' | 'done' | 'failed';
  createdAt: number;
  cost: number | null;
  refundedCredits: number | null;
  aspectRatio: string;
  prompt: string;
  errorMessage?: string | null;
}

export interface PromptCacheEntry {
  prompt: string;
  model: string;
  aspectRatio?: string;
  settings?: Record<string, unknown>;
}
