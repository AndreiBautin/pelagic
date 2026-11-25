type Scalar = string | number | boolean | null;
export function log(
  event: string,
  fields: Record<string, Scalar> = {},
  level: 'warn' | 'error' = 'warn',
): void {
  console[level](JSON.stringify({ level, event, ...fields }));
}
