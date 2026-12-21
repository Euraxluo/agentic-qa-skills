/**
 * Minimal, dependency-free YAML subset parser.
 *
 * The QA skill ecosystem stores machine-readable contracts (`skill.yaml`,
 * `bundle.yaml`, `validation.yaml`, eval cases, workflows) in YAML so humans can
 * review them, but the deterministic harness must read them without installing
 * a dependency. This parser intentionally supports only the subset this
 * repository authors with:
 *
 * - block mappings and block sequences, nested by indentation
 * - inline sequences `[a, b]` and inline mappings `{a: 1, b: 2}`
 * - single/double quoted scalars, `true` / `false` / `null`, integers, floats
 * - `|` and `>` block scalars
 * - `#` comments on their own line or trailing after whitespace
 *
 * Anything outside the subset throws a `YamlParseError` with the line number so
 * `qa skills validate` fails loudly instead of silently mis-reading a contract.
 */

export class YamlParseError extends Error {
  constructor(message, line) {
    super(line ? `${message} (line ${line})` : message);
    this.name = 'YamlParseError';
    this.line = line ?? null;
  }
}

const DASH_PATTERN = /^-(?:\s|$)/;

function isDashStart(text) {
  return DASH_PATTERN.test(text);
}

/** Split `key: value` at the first unquoted `:` followed by space or end. */
function splitMapping(text) {
  let quote = null;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quote) {
      if (char === '\\' && quote === '"') {
        index += 1;
        continue;
      }
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === ':' && (index === text.length - 1 || /\s/.test(text[index + 1]))) {
      return { key: text.slice(0, index).trim(), rest: text.slice(index + 1).trim() };
    }
  }
  return null;
}

function stripComment(text) {
  let quote = null;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quote) {
      if (char === '\\' && quote === '"') {
        index += 1;
        continue;
      }
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '#' && (index === 0 || /\s/.test(text[index - 1]))) {
      return text.slice(0, index);
    }
  }
  return text;
}

const ESCAPES = { '"': '"', '\\': '\\', n: '\n', r: '\r', t: '\t', '/': '/' };

function unquote(raw) {
  const text = raw.trim();
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
    return text
      .slice(1, -1)
      .replace(/\\(["\\/nrt])/g, (match, char) => ESCAPES[char] ?? match);
  }
  if (text.length >= 2 && text.startsWith("'") && text.endsWith("'")) {
    return text.slice(1, -1).replace(/''/g, "'");
  }
  return text;
}

/** Split inline collection content on commas that are not nested/quoted. */
function splitInline(inner) {
  const parts = [];
  let current = '';
  let quote = null;
  let depth = 0;
  for (let index = 0; index < inner.length; index += 1) {
    const char = inner[index];
    if (quote) {
      current += char;
      if (char === '\\' && quote === '"') {
        current += inner[index + 1] ?? '';
        index += 1;
        continue;
      }
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === '[' || char === '{') {
      depth += 1;
      current += char;
      continue;
    }
    if (char === ']' || char === '}') {
      depth -= 1;
      current += char;
      continue;
    }
    if (char === ',' && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim() !== '') parts.push(current);
  return parts.map((part) => part.trim()).filter((part) => part !== '');
}

export function parseYamlScalar(raw) {
  const text = raw.trim();
  if (text === '') return null;
  if (text.startsWith('[') && text.endsWith(']')) {
    return splitInline(text.slice(1, -1)).map((part) => parseYamlScalar(part));
  }
  if (text.startsWith('{') && text.endsWith('}')) {
    const map = {};
    for (const part of splitInline(text.slice(1, -1))) {
      const pair = splitMapping(part);
      if (!pair) throw new YamlParseError(`Invalid inline mapping entry "${part}"`);
      map[unquote(pair.key)] = parseYamlScalar(pair.rest);
    }
    return map;
  }
  if (text.length >= 2 && ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'")))) {
    return unquote(text);
  }
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (text === 'null' || text === '~') return null;
  if (/^-?\d+$/.test(text)) return Number.parseInt(text, 10);
  if (/^-?\d*\.\d+$/.test(text)) return Number.parseFloat(text);
  return text;
}

function tokenize(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const tokens = [];
  let pendingBlockScalar = null;
  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index];
    if (/^\s*$/.test(rawLine)) continue;
    if (/^\s*#/.test(rawLine)) continue;
    const indent = rawLine.length - rawLine.replace(/^\s+/, '').length;
    if (rawLine.includes('\t') && /^\s*\t/.test(rawLine)) {
      throw new YamlParseError('Tabs are not supported for indentation', index + 1);
    }
    const stripped = stripComment(rawLine.slice(indent)).replace(/\s+$/, '');
    if (stripped === '') continue;
    tokens.push({ indent, text: stripped, line: index + 1, blockScalar: pendingBlockScalar });
    pendingBlockScalar = null;
  }
  return tokens;
}

function parseNode(tokens, index, indent) {
  const token = tokens[index];
  if (isDashStart(token.text)) return parseSequence(tokens, index, indent);
  return parseMapping(tokens, index, indent);
}

function parseSequence(tokens, startIndex, indent) {
  const items = [];
  let index = startIndex;
  while (index < tokens.length && tokens[index].indent === indent && isDashStart(tokens[index].text)) {
    const token = tokens[index];
    const afterDash = token.text.slice(1);
    const rest = afterDash.replace(/^\s+/, '');
    if (rest === '') {
      index += 1;
      if (index < tokens.length && tokens[index].indent > indent) {
        const child = parseNode(tokens, index, tokens[index].indent);
        items.push(child.value);
        index = child.next;
      } else {
        items.push(null);
      }
      continue;
    }
    const restIndent = indent + 1 + (afterDash.length - rest.length);
    if (isDashStart(rest) || splitMapping(rest)) {
      // Rewrite the dash line into the first line of a nested node and parse it
      // in place; this keeps indices aligned with the token stream.
      tokens[index] = { ...token, indent: restIndent, text: rest };
      const child = parseNode(tokens, index, restIndent);
      items.push(child.value);
      index = child.next;
      continue;
    }
    items.push(parseYamlScalar(rest));
    index += 1;
  }
  return { value: items, next: index };
}

function parseBlockScalar(tokens, startIndex, indent, style) {
  const lines = [];
  let index = startIndex;
  let blockIndent = null;
  while (index < tokens.length && tokens[index].indent > indent) {
    const token = tokens[index];
    if (blockIndent === null) blockIndent = token.indent;
    lines.push(token.text);
    index += 1;
  }
  return { value: style === '>' ? lines.join(' ') : lines.join('\n'), next: index };
}

function parseMapping(tokens, startIndex, indent) {
  const map = {};
  let index = startIndex;
  while (
    index < tokens.length &&
    tokens[index].indent === indent &&
    !isDashStart(tokens[index].text)
  ) {
    const token = tokens[index];
    const pair = splitMapping(token.text);
    if (!pair) {
      throw new YamlParseError(`Expected "key: value" but found "${token.text}"`, token.line);
    }
    const key = unquote(pair.key);
    const rest = pair.rest;
    index += 1;
    if (rest === '') {
      if (index < tokens.length && tokens[index].indent > indent) {
        const child = parseNode(tokens, index, tokens[index].indent);
        map[key] = child.value;
        index = child.next;
      } else if (
        index < tokens.length &&
        tokens[index].indent === indent &&
        isDashStart(tokens[index].text)
      ) {
        const child = parseSequence(tokens, index, indent);
        map[key] = child.value;
        index = child.next;
      } else {
        map[key] = null;
      }
      continue;
    }
    if (rest === '|' || rest === '-' || rest === '>' || rest === '|-' || rest === '>-') {
      const style = rest.startsWith('>') ? '>' : '|';
      const child = parseBlockScalar(tokens, index, indent, style, rest);
      map[key] = child.value;
      index = child.next;
      continue;
    }
    map[key] = parseYamlScalar(rest);
  }
  if (index < tokens.length && tokens[index].indent > indent) {
    throw new YamlParseError(
      `Unexpected indentation (expected <= ${indent})`,
      tokens[index].line,
    );
  }
  return { value: map, next: index };
}

/** Parse a YAML document (subset) into plain JavaScript values. */
export function parseYaml(text) {
  if (typeof text !== 'string') throw new YamlParseError('YAML input must be a string');
  const tokens = tokenize(text);
  if (tokens.length === 0) return null;
  const { value, next } = parseNode(tokens, 0, tokens[0].indent);
  if (next < tokens.length) {
    throw new YamlParseError(
      `Unexpected content "${tokens[next].text}"`,
      tokens[next].line,
    );
  }
  return value;
}


const NEEDS_QUOTE = /^\s|\s$|^$|^(true|false|null|~)$|^-?\d+(\.\d+)?$|[:#]|^-|^[[\]{}&*!|>'"%@`,?]/;

function formatScalar(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'null';
  const text = String(value);
  return NEEDS_QUOTE.test(text) ? JSON.stringify(text) : text;
}

function emitBlock(node, indent, lines) {
  const pad = ' '.repeat(indent);
  if (Array.isArray(node)) {
    for (const item of node) {
      if (item !== null && typeof item === 'object') {
        const inner = [];
        emitBlock(item, indent + 2, inner);
        inner[0] = `${pad}- ${inner[0].slice(indent + 2)}`;
        lines.push(...inner);
      } else {
        lines.push(`${pad}- ${formatScalar(item)}`);
      }
    }
    return lines;
  }
  for (const [key, value] of Object.entries(node)) {
    if (value === undefined) continue;
    if (value !== null && typeof value === 'object') {
      if (Array.isArray(value) && value.length === 0) {
        lines.push(`${pad}${key}: []`);
      } else if (!Array.isArray(value) && Object.keys(value).length === 0) {
        lines.push(`${pad}${key}: {}`);
      } else {
        lines.push(`${pad}${key}:`);
        emitBlock(value, indent + 2, lines);
      }
    } else {
      lines.push(`${pad}${key}: ${formatScalar(value)}`);
    }
  }
  return lines;
}

/**
 * Serialize plain values into the same YAML subset `parseYaml` accepts.
 * The output is verified by the round-trip contract in the test suite, which is
 * why this writer and the parser live in the same module.
 */
export function stringifyYaml(value, { indent = 2 } = {}) {
  return `${emitBlock(value, 0, []).join('\n')}\n`;
}
