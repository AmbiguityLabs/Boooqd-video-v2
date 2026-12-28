export function aspectRatioToCss(ratio: unknown, fallback = '16 / 9'): string {
  if (typeof ratio !== 'string') return fallback;
  const cleaned = ratio.trim().toLowerCase();
  if (!cleaned || cleaned === 'auto' || cleaned === 'adaptive' || cleaned === 'match_input_image') {
    return fallback;
  }
  const match = cleaned.match(/^(\d+(?:\.\d+)?)\s*[:/x]\s*(\d+(?:\.\d+)?)$/);
  if (!match) return fallback;
  const w = Number(match[1]);
  const h = Number(match[2]);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return fallback;
  return `${w} / ${h}`;
}

export function formatRatioLabel(ratio: unknown): string {
  if (typeof ratio !== 'string') return 'Auto';
  const cleaned = ratio.trim();
  if (!cleaned || cleaned.toLowerCase() === 'auto' || cleaned.toLowerCase() === 'adaptive') {
    return 'Auto';
  }
  return cleaned;
}
