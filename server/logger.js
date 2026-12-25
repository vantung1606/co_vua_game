const REDACT_RE = /(password|token|secret|authorization|cookie|hash|database_url)/i;

function redact(value, depth = 0) {
  if (depth > 4 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = REDACT_RE.test(k) ? '[REDACTED]' : redact(v, depth + 1);
  }
  return out;
}

export function createLogger(moduleName = 'server') {
  const write = (level, event, meta = {}) => {
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      module: moduleName,
      event,
      ...redact(meta),
    };
    const line = JSON.stringify(entry);
    if (level === 'error') console.error(line);
    else if (level === 'warn') console.warn(line);
    else console.info(line);
  };

  return {
    info: (event, meta) => write('info', event, meta),
    warn: (event, meta) => write('warn', event, meta),
    error: (event, meta) => write('error', event, meta),
  };
}
