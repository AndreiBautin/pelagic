export interface Config {
  pixelRatio: number;
  reducedMotion: boolean;
}
export function parseConfig(
  input: unknown,
  warn: (event: string) => void,
): Config {
  const source = typeof input === 'object' && input !== null ? input : {};
  const ratio = 'pixelRatio' in source ? source.pixelRatio : 1.5;
  const reduced = 'reducedMotion' in source ? source.reducedMotion : false;
  if (
    typeof ratio !== 'number' ||
    !Number.isFinite(ratio) ||
    ratio < 0.5 ||
    ratio > 2
  )
    warn('config.pixel_ratio_defaulted');
  if (typeof reduced !== 'boolean') warn('config.motion_defaulted');
  return {
    pixelRatio:
      typeof ratio === 'number' &&
      Number.isFinite(ratio) &&
      ratio >= 0.5 &&
      ratio <= 2
        ? ratio
        : 1.5,
    reducedMotion: typeof reduced === 'boolean' ? reduced : false,
  };
}
