import { SelectorError } from './errors.js';
import { canonicalStringify, isPlainObject, sha256Hex, toArray } from './util.js';

export const SELECTOR_GROUPS = ['all', 'any', 'none'];
export const CRITERION_FIELDS = [
  'id',
  'asset_type',
  'lifecycle_status',
  'maturity_level',
  'related_component',
  'provenance',
  'risk_level',
  'owner',
  'tags',
  'tags_any',
];
export const PROVENANCE_CRITERION_FIELDS = ['source', 'reference', 'created_by', 'created_at'];

const PLACEHOLDER_SOURCE = '\\{\\{\\s*([a-zA-Z0-9_.-]+)\\s*(?:\\|\\s*([^{}]*?)\\s*)?\\}\\}';
const EXACT_PLACEHOLDER_RE = new RegExp(`^${PLACEHOLDER_SOURCE}$`);

function placeholderRe() {
  return new RegExp(PLACEHOLDER_SOURCE, 'g');
}

/** Collect every {{param}} name referenced inside a selector-like value. */
export function collectPlaceholderNames(value, names = new Set()) {
  if (typeof value === 'string') {
    for (const match of value.matchAll(placeholderRe())) names.add(match[1]);
  } else if (Array.isArray(value)) {
    for (const item of value) collectPlaceholderNames(item, names);
  } else if (isPlainObject(value)) {
    for (const item of Object.values(value)) collectPlaceholderNames(item, names);
  }
  return names;
}

function resolveParamValue(name, defaultValue, params) {
  if (Object.prototype.hasOwnProperty.call(params, name) && params[name] !== undefined) {
    return params[name];
  }
  if (defaultValue !== undefined) return defaultValue;
  throw new SelectorError(`Missing selector parameter "${name}"`, {
    code: 'missing-param',
    param: name,
  });
}

/**
 * Recursively substitute {{name}} / {{name|default}} placeholders.
 * A string that is exactly one placeholder keeps the parameter's native type
 * (arrays and objects are allowed); inline placeholders only accept scalars.
 */
export function substituteParams(value, params = {}) {
  const scope = isPlainObject(params) ? params : {};
  return substituteInner(value, scope);
}

function substituteInner(value, params) {
  if (typeof value === 'string') {
    const exact = value.match(EXACT_PLACEHOLDER_RE);
    if (exact) return resolveParamValue(exact[1], exact[2], params);
    if (!value.includes('{{')) return value;
    return value.replace(placeholderRe(), (_, name, defaultValue) => {
      const resolved = resolveParamValue(name, defaultValue, params);
      if (resolved === null || ['string', 'number', 'boolean'].includes(typeof resolved)) {
        return String(resolved);
      }
      throw new SelectorError(
        `Parameter "${name}" is not a scalar and cannot be interpolated inside "${value}"`,
        { code: 'non-scalar-param', param: name },
      );
    });
  }
  if (Array.isArray(value)) return value.map((item) => substituteInner(item, params));
  if (isPlainObject(value)) {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = substituteInner(item, params);
    return out;
  }
  return value;
}

function assertScalarList(value, label) {
  const list = Array.isArray(value) ? value : [value];
  if (list.length === 0) {
    throw new SelectorError(`Criterion "${label}" needs at least one value`, {
      code: 'invalid-criterion',
    });
  }
  for (const item of list) {
    if (typeof item !== 'string' || item.trim() === '') {
      throw new SelectorError(`Criterion "${label}" values must be non-empty strings`, {
        code: 'invalid-criterion',
      });
    }
  }
  return list;
}

export function validateCriterion(criterion, label = 'criterion') {
  if (!isPlainObject(criterion)) {
    throw new SelectorError(`Selector ${label} must be an object`, { code: 'invalid-criterion' });
  }
  const keys = Object.keys(criterion);
  if (keys.length === 0) {
    throw new SelectorError(`Selector ${label} must define at least one field`, {
      code: 'invalid-criterion',
    });
  }
  for (const [field, expected] of Object.entries(criterion)) {
    if (!CRITERION_FIELDS.includes(field)) {
      throw new SelectorError(
        `Unknown selector field "${field}" in ${label}. Allowed: ${CRITERION_FIELDS.join(', ')}`,
        { code: 'unknown-field', field },
      );
    }
    if (field === 'provenance') {
      if (typeof expected === 'string' || Array.isArray(expected)) {
        assertScalarList(expected, `${label}.provenance`);
      } else if (isPlainObject(expected)) {
        for (const [key, value] of Object.entries(expected)) {
          if (!PROVENANCE_CRITERION_FIELDS.includes(key)) {
            throw new SelectorError(
              `Unknown provenance field "${key}" in ${label}. Allowed: ${PROVENANCE_CRITERION_FIELDS.join(', ')}`,
              { code: 'unknown-field', field: key },
            );
          }
          assertScalarList(value, `${label}.provenance.${key}`);
        }
      } else {
        throw new SelectorError(
          `Criterion ${label}.provenance must be a string, array, or object`,
          { code: 'invalid-criterion' },
        );
      }
    } else {
      assertScalarList(expected, `${label}.${field}`);
    }
  }
  return criterion;
}

/**
 * Normalize any accepted selector shape into { all: [], any: [], none: [] }.
 * Top-level criterion fields are shorthand for entries in `all`.
 */
export function normalizeSelector(selector) {
  if (!isPlainObject(selector)) {
    throw new SelectorError('Selector must be an object', { code: 'invalid-selector' });
  }
  const groups = { all: [], any: [], none: [] };
  for (const [key, value] of Object.entries(selector)) {
    if (SELECTOR_GROUPS.includes(key)) {
      const list = Array.isArray(value) ? value : [value];
      list.forEach((criterion, index) => {
        validateCriterion(criterion, `${key}[${index}]`);
        groups[key].push(criterion);
      });
    } else if (CRITERION_FIELDS.includes(key)) {
      validateCriterion({ [key]: value }, key);
      groups.all.push({ [key]: value });
    } else {
      throw new SelectorError(
        `Unknown selector key "${key}". Allowed keys: ${SELECTOR_GROUPS.join(', ')}, ${CRITERION_FIELDS.join(', ')}`,
        { code: 'unknown-field', field: key },
      );
    }
  }
  return groups;
}

function matchesProvenance(provenance, expected) {
  const source = isPlainObject(provenance) ? provenance : {};
  if (typeof expected === 'string' || Array.isArray(expected)) {
    return toArray(expected).includes(source.source);
  }
  return Object.entries(expected).every(([key, value]) => toArray(value).includes(source[key]));
}

export function matchesCriterion(asset, criterion) {
  return Object.entries(criterion).every(([field, expected]) => {
    switch (field) {
      case 'tags':
        return toArray(expected).every((tag) => Array.isArray(asset.tags) && asset.tags.includes(tag));
      case 'tags_any':
        return toArray(expected).some((tag) => Array.isArray(asset.tags) && asset.tags.includes(tag));
      case 'provenance':
        return matchesProvenance(asset.provenance, expected);
      case 'id':
        return toArray(expected).includes(asset.id);
      case 'asset_type':
        return toArray(expected).includes(asset.asset_type);
      case 'lifecycle_status':
        return toArray(expected).includes(asset.lifecycle_status);
      case 'maturity_level':
        return toArray(expected).includes(asset.maturity_level);
      case 'related_component':
        return toArray(expected).includes(asset.related_component);
      case 'risk_level':
        return toArray(expected).includes(asset.risk_level);
      case 'owner':
        return toArray(expected).includes(asset.owner);
      default:
        throw new SelectorError(`Unknown selector field "${field}"`, {
          code: 'unknown-field',
          field,
        });
    }
  });
}

export function matchesNormalizedSelector(asset, normalized) {
  const { all, any, none } = normalized;
  if (!all.every((criterion) => matchesCriterion(asset, criterion))) return false;
  if (any.length > 0 && !any.some((criterion) => matchesCriterion(asset, criterion))) return false;
  if (!none.every((criterion) => !matchesCriterion(asset, criterion))) return false;
  return true;
}

function formatCriterionValue(value) {
  if (Array.isArray(value)) return `[${value.join(', ')}]`;
  if (isPlainObject(value)) {
    const inner = Object.entries(value)
      .map(([key, item]) => `${key}:${Array.isArray(item) ? `[${item.join(', ')}]` : item}`)
      .join(', ');
    return `{${inner}}`;
  }
  return String(value);
}

function describeCriterion(criterion) {
  return Object.entries(criterion)
    .map(([field, expected]) => `${field}=${formatCriterionValue(expected)}`)
    .join(' & ');
}

export function describeNormalizedSelector(normalized) {
  const parts = [];
  if (normalized.all.length) parts.push(normalized.all.map(describeCriterion).join(' & '));
  if (normalized.any.length) parts.push(`any(${normalized.any.map(describeCriterion).join(' | ')})`);
  if (normalized.none.length) parts.push(`none(${normalized.none.map(describeCriterion).join(' | ')})`);
  return parts.length ? parts.join(' & ') : 'all assets';
}

export function describeSelector(selector) {
  try {
    return describeNormalizedSelector(normalizeSelector(selector));
  } catch (error) {
    return `invalid selector: ${error.message}`;
  }
}

/**
 * Deterministically resolve a selector against assets.
 * Results are always sorted by asset id ascending.
 */
export function resolveSelector(assets, selector, params = {}) {
  const substituted = substituteParams(selector, params);
  const normalized = normalizeSelector(substituted);
  const matched = [...assets]
    .filter((asset) => matchesNormalizedSelector(asset, normalized))
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return {
    selector: normalized,
    description: describeNormalizedSelector(normalized),
    digest: `sha256:${sha256Hex(canonicalStringify(normalized))}`,
    count: matched.length,
    ids: matched.map((asset) => asset.id),
    assets: matched,
  };
}
