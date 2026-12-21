/**
 * Minimal, dependency-free JSON Schema (draft 2020-12 subset) validator.
 *
 * It exists so contracts (`contracts/*.schema.json`) can be enforced by the CLI
 * and the deterministic harness without adding a runtime dependency. Supported
 * keywords: type, enum, const, pattern, minLength, maxLength, minimum, maximum,
 * exclusiveMinimum, exclusiveMaximum, items, prefixItems, minItems, maxItems,
 * uniqueItems, properties, required, additionalProperties, propertyNames,
 * minProperties, maxProperties, allOf, anyOf, oneOf, not, format (date-time
 * only) and local `$ref`.
 *
 * Annotation keywords ($schema, $id, $defs, title, description, default,
 * examples, x-*) are accepted. Any other keyword is reported as an
 * `unsupported-keyword` error instead of being silently ignored, so a contract
 * cannot quietly rely on a constraint this validator does not enforce.
 */

const TYPE_CHECKS = {
  object: (value) => value !== null && typeof value === 'object' && !Array.isArray(value),
  array: (value) => Array.isArray(value),
  string: (value) => typeof value === 'string',
  number: (value) => typeof value === 'number' && Number.isFinite(value),
  integer: (value) => Number.isInteger(value),
  boolean: (value) => typeof value === 'boolean',
  null: (value) => value === null,
};

const DATE_TIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

/** Keywords this validator actually understands or intentionally annotates. */
export const SUPPORTED_SCHEMA_KEYWORDS = new Set([
  // core / annotations
  '$schema',
  '$id',
  '$defs',
  '$ref',
  '$comment',
  'title',
  'description',
  'default',
  'examples',
  'deprecated',
  'readOnly',
  'writeOnly',
  // type / arithmetic / string
  'type',
  'const',
  'enum',
  'pattern',
  'minLength',
  'maxLength',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'format',
  // arrays
  'items',
  'prefixItems',
  'minItems',
  'maxItems',
  'uniqueItems',
  // objects
  'properties',
  'required',
  'additionalProperties',
  'propertyNames',
  'minProperties',
  'maxProperties',
  // combinators
  'allOf',
  'anyOf',
  'oneOf',
  'not',
]);

const isSupportedKeyword = (key) =>
  SUPPORTED_SCHEMA_KEYWORDS.has(key) || key.startsWith('x-');

const SCHEMA_CHILD_KEYS = [
  'items',
  'contains',
  'additionalProperties',
  'propertyNames',
  'not',
  'if',
  'then',
  'else',
];

/**
 * Walk a schema document and return every keyword that this validator would
 * ignore. Used at contract load time so an unsupported assertion fails loudly
 * even before any instance is validated.
 */
export function findUnsupportedKeywords(schema, path = '$') {
  const problems = [];
  const walk = (node, nodePath) => {
    if (Array.isArray(node)) {
      node.forEach((item, index) => walk(item, `${nodePath}[${index}]`));
      return;
    }
    if (!node || typeof node !== 'object') return;
    for (const key of Object.keys(node)) {
      if (!isSupportedKeyword(key)) {
        problems.push({
          path: nodePath,
          keyword: 'unsupported-keyword',
          message: `Schema keyword "${key}" is not supported by this validator`,
        });
      }
    }
    for (const key of SCHEMA_CHILD_KEYS) {
      const child = node[key];
      if (child && typeof child === 'object') walk(child, `${nodePath}.${key}`);
    }
    for (const key of ['properties', '$defs']) {
      const map = node[key];
      if (!map || typeof map !== 'object') continue;
      for (const [name, child] of Object.entries(map)) {
        walk(child, `${nodePath}.${key}.${name}`);
      }
    }
    for (const key of ['prefixItems', 'allOf', 'anyOf', 'oneOf']) {
      const list = node[key];
      if (Array.isArray(list)) {
        list.forEach((child, index) => walk(child, `${nodePath}.${key}[${index}]`));
      }
    }
  };
  walk(schema, path);
  return problems;
}

function typeOfValue(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  return typeof value;
}

function resolveRef(rootSchema, ref) {
  if (typeof ref !== 'string' || !ref.startsWith('#')) return null;
  const segments = ref
    .slice(1)
    .split('/')
    .filter((segment) => segment !== '')
    .map((segment) => segment.replace(/~1/g, '/').replace(/~0/g, '~'));
  let node = rootSchema;
  for (const segment of segments) {
    if (node === null || typeof node !== 'object' || !(segment in node)) return null;
    node = node[segment];
  }
  return node ?? null;
}

function deepEqual(left, right) {
  if (left === right) return true;
  if (typeof left !== typeof right) return false;
  if (left === null || right === null) return false;
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right)) return false;
    if (left.length !== right.length) return false;
    return left.every((item, index) => deepEqual(item, right[index]));
  }
  if (typeof left === 'object') {
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) return false;
    return leftKeys.every((key) => key in right && deepEqual(left[key], right[key]));
  }
  return false;
}

export function formatInstancePath(base, segment) {
  if (typeof segment === 'number') return `${base}[${segment}]`;
  if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(String(segment))) {
    return base === '' ? String(segment) : `${base}.${segment}`;
  }
  return `${base}[${JSON.stringify(String(segment))}]`;
}

/**
 * Validate `value` against `schema`.
 * @returns {{ valid: boolean, errors: Array<{path: string, message: string, keyword: string}> }}
 */
export function validateJsonSchema(schema, value) {
  const errors = [];

  const push = (path, keyword, message) => {
    errors.push({ path: path === '' ? '$' : path, keyword, message });
  };

  const check = (node, current, path, depth) => {
    if (depth > 40) {
      push(path, 'depth', 'Schema validation exceeded the maximum nesting depth');
      return;
    }
    if (node === true || node === null || node === undefined) return;
    if (node === false) {
      push(path, 'false', 'No value is allowed here');
      return;
    }
    if (typeof node !== 'object') return;

    for (const key of Object.keys(node)) {
      if (!isSupportedKeyword(key)) {
        push(
          path,
          'unsupported-keyword',
          `Schema keyword "${key}" is not supported by this validator`,
        );
      }
    }

    if (typeof node.$ref === 'string') {
      const target = resolveRef(schema, node.$ref);
      if (target === null) {
        push(path, '$ref', `Unresolvable schema reference "${node.$ref}"`);
      } else {
        check(target, current, path, depth + 1);
      }
    }

    if (node.type !== undefined) {
      const allowed = Array.isArray(node.type) ? node.type : [node.type];
      const actual = typeOfValue(current);
      const matches = allowed.some((type) => {
        const predicate = TYPE_CHECKS[type];
        if (!predicate) return true;
        return predicate(current);
      });
      if (!matches) {
        push(path, 'type', `Expected ${allowed.join(' | ')} but found ${actual}`);
        return;
      }
    }

    if (node.const !== undefined && !deepEqual(node.const, current)) {
      push(path, 'const', `Must equal ${JSON.stringify(node.const)}`);
    }

    if (Array.isArray(node.enum)) {
      const found = node.enum.some((candidate) => deepEqual(candidate, current));
      if (!found) {
        push(
          path,
          'enum',
          `Must be one of ${node.enum.map((item) => JSON.stringify(item)).join(', ')}`,
        );
      }
    }

    if (typeof current === 'string') {
      if (typeof node.minLength === 'number' && current.length < node.minLength) {
        push(path, 'minLength', `Must be at least ${node.minLength} characters`);
      }
      if (typeof node.maxLength === 'number' && current.length > node.maxLength) {
        push(path, 'maxLength', `Must be at most ${node.maxLength} characters`);
      }
      if (typeof node.pattern === 'string') {
        let pattern = null;
        try {
          pattern = new RegExp(node.pattern, 'u');
        } catch {
          pattern = new RegExp(node.pattern);
        }
        if (pattern && !pattern.test(current)) {
          push(path, 'pattern', `Must match /${node.pattern}/`);
        }
      }
      if (node.format === 'date-time' && !DATE_TIME_PATTERN.test(current)) {
        push(path, 'format', 'Must be an ISO 8601 date-time with a timezone');
      }
    }

    if (typeof current === 'number') {
      if (typeof node.minimum === 'number' && current < node.minimum) {
        push(path, 'minimum', `Must be >= ${node.minimum}`);
      }
      if (typeof node.maximum === 'number' && current > node.maximum) {
        push(path, 'maximum', `Must be <= ${node.maximum}`);
      }
      if (typeof node.exclusiveMinimum === 'number' && current <= node.exclusiveMinimum) {
        push(path, 'exclusiveMinimum', `Must be > ${node.exclusiveMinimum}`);
      }
      if (typeof node.exclusiveMaximum === 'number' && current >= node.exclusiveMaximum) {
        push(path, 'exclusiveMaximum', `Must be < ${node.exclusiveMaximum}`);
      }
    }

    if (Array.isArray(current)) {
      if (typeof node.minItems === 'number' && current.length < node.minItems) {
        push(path, 'minItems', `Must contain at least ${node.minItems} items`);
      }
      if (typeof node.maxItems === 'number' && current.length > node.maxItems) {
        push(path, 'maxItems', `Must contain at most ${node.maxItems} items`);
      }
      if (node.uniqueItems === true) {
        const seen = [];
        for (const item of current) {
          if (seen.some((previous) => deepEqual(previous, item))) {
            push(path, 'uniqueItems', 'Items must be unique');
            break;
          }
          seen.push(item);
        }
      }
      if (Array.isArray(node.prefixItems)) {
        node.prefixItems.forEach((itemSchema, index) => {
          if (index < current.length) check(itemSchema, current[index], formatInstancePath(path, index), depth + 1);
        });
      }
      if (node.items !== undefined && node.items !== null) {
        const startIndex = Array.isArray(node.prefixItems) ? node.prefixItems.length : 0;
        for (let index = startIndex; index < current.length; index += 1) {
          check(node.items, current[index], formatInstancePath(path, index), depth + 1);
        }
      }
    }

    if (current !== null && typeof current === 'object' && !Array.isArray(current)) {
      const propertyCount = Object.keys(current).length;
      if (typeof node.minProperties === 'number' && propertyCount < node.minProperties) {
        push(
          path,
          'minProperties',
          `Must contain at least ${node.minProperties} propert${node.minProperties === 1 ? 'y' : 'ies'}`,
        );
      }
      if (typeof node.maxProperties === 'number' && propertyCount > node.maxProperties) {
        push(
          path,
          'maxProperties',
          `Must contain at most ${node.maxProperties} propert${node.maxProperties === 1 ? 'y' : 'ies'}`,
        );
      }
      if (Array.isArray(node.required)) {
        for (const key of node.required) {
          if (!(key in current)) {
            push(formatInstancePath(path, key), 'required', `Missing required property "${key}"`);
          }
        }
      }
      const properties = node.properties ?? {};
      for (const [key, propertySchema] of Object.entries(properties)) {
        if (key in current) check(propertySchema, current[key], formatInstancePath(path, key), depth + 1);
      }
      if (node.propertyNames) {
        for (const key of Object.keys(current)) {
          check(node.propertyNames, key, formatInstancePath(path, key), depth + 1);
        }
      }
      if (node.additionalProperties !== undefined && node.additionalProperties !== true) {
        for (const key of Object.keys(current)) {
          if (key in properties) continue;
          if (node.additionalProperties === false) {
            push(
              formatInstancePath(path, key),
              'additionalProperties',
              `Unexpected property "${key}"`,
            );
          } else {
            check(
              node.additionalProperties,
              current[key],
              formatInstancePath(path, key),
              depth + 1,
            );
          }
        }
      }
    }

    if (Array.isArray(node.allOf)) {
      for (const subSchema of node.allOf) check(subSchema, current, path, depth + 1);
    }
    if (Array.isArray(node.anyOf)) {
      const ok = node.anyOf.some((subSchema) => validateJsonSchema(subSchema, current).valid);
      if (!ok) push(path, 'anyOf', 'Must match at least one of the allowed schemas');
    }
    if (Array.isArray(node.oneOf)) {
      const matches = node.oneOf.filter(
        (subSchema) => validateJsonSchema(subSchema, current).valid,
      ).length;
      if (matches !== 1) {
        push(path, 'oneOf', `Must match exactly one of the allowed schemas (matched ${matches})`);
      }
    }
    if (node.not !== undefined) {
      const ok = validateJsonSchema(node.not, current).valid;
      if (ok) push(path, 'not', 'Must not match the forbidden schema');
    }
  };

  check(schema, value, '', 0);
  return { valid: errors.length === 0, errors };
}

/** Convenience helper: validate and return readable `path: message` strings. */
export function validateJsonSchemaMessages(schema, value) {
  return validateJsonSchema(schema, value).errors.map(
    (error) => `${error.path}: ${error.message}`,
  );
}
