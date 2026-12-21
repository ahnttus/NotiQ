type LogLevel = 'info' | 'warn' | 'error';

const REDACTED_KEYS = new Set([
  'token',
  'access_token',
  'secret',
  'api_key',
  'authorization',
  'password',
  'service_role',
]);

function sanitize(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(sanitize);

  const output: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    const lower = key.toLowerCase();
    const isSensitive = [...REDACTED_KEYS].some((rk) => lower.includes(rk));
    output[key] = isSensitive ? '[REDACTED]' : sanitize(val);
  }
  return output;
}

export function log(level: LogLevel, event: string, meta?: Record<string, unknown>): void {
  const entry = {
    level,
    event,
    ts: new Date().toISOString(),
    ...(meta ? { meta: sanitize(meta) } : {}),
  };
  const line = JSON.stringify(entry);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}
