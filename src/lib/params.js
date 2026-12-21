import { QaError } from './errors.js';
import { toArray } from './util.js';

/** Parse a CLI/query parameter literal: JSON-ish scalars, arrays and objects. */
export function parseParamValue(raw) {
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed === 'null') return null;
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (
    (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
    (trimmed.startsWith('{') && trimmed.endsWith('}'))
  ) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return raw;
    }
  }
  return raw;
}

/** Parse repeated `--param key=value` flags into an object. */
export function parseParamAssignments(rawFlags) {
  const out = {};
  for (const entry of toArray(rawFlags)) {
    const text = String(entry);
    const index = text.indexOf('=');
    if (index <= 0) {
      throw new QaError(`Invalid --param "${text}"; expected key=value`, {
        code: 'invalid-param',
        hint: 'Example: --param component=auth-service or --param \'requiredTags=["contract","smoke"]\'',
      });
    }
    const key = text.slice(0, index).trim();
    if (!key) throw new QaError(`Invalid --param "${text}"; key must not be empty`, { code: 'invalid-param' });
    out[key] = parseParamValue(text.slice(index + 1));
  }
  return out;
}

export function parseQueryParams(searchParams) {
  const out = {};
  for (const [key, value] of searchParams.entries()) out[key] = parseParamValue(value);
  return out;
}
