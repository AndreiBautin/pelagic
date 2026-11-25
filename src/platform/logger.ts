type Scalar = string | number | boolean | null;
type Level = 'info' | 'warn' | 'error';
interface RecordEntry {
  event: string;
  level: Level;
  fields: Record<string, Scalar>;
}
export function createLogger(
  minimum: Level,
  sink: (entry: RecordEntry) => void,
): (event: string, fields?: Record<string, Scalar>, level?: Level) => void {
  const rank = { info: 0, warn: 1, error: 2 };
  return (event, fields = {}, level = 'warn') => {
    if (rank[level] >= rank[minimum]) sink({ event, fields, level });
  };
}
export const log = createLogger('warn', (entry) =>
  console[entry.level](JSON.stringify(entry)),
);
