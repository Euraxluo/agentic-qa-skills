import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYaml, stringifyYaml, YamlParseError } from '../src/lib/yaml.js';
import { validateJsonSchema } from '../src/lib/json-schema.js';

test('the YAML subset parser handles nested maps, sequences, inline values and comments', () => {
  const value = parseYaml(
    [
      '# leading comment',
      'id: qa-sample/skill',
      'nested:',
      '  list:',
      '    - plain',
      '    - "quoted: with colon"',
      '    - 3',
      '  map:',
      '    flag: true',
      '    empty: null',
      '    inline: [a, b, c]',
      '    inline_map: {k: v, n: 2}',
      'items:',
      '  - name: first   # trailing comment',
      '    rest: 1',
      '  - name: second',
      '    rest: 2',
      'matrix:',
      '  - - a',
      '    - b',
      '  - - c',
      '    - d',
      'text: |',
      '  line one',
      '  line two',
      'folded: >',
      '  joined',
      '  together',
    ].join('\n'),
  );

  assert.equal(value.id, 'qa-sample/skill');
  assert.deepEqual(value.nested.list, ['plain', 'quoted: with colon', 3]);
  assert.equal(value.nested.map.flag, true);
  assert.equal(value.nested.map.empty, null);
  assert.deepEqual(value.nested.map.inline, ['a', 'b', 'c']);
  assert.deepEqual(value.nested.map.inline_map, { k: 'v', n: 2 });
  assert.deepEqual(value.items, [
    { name: 'first', rest: 1 },
    { name: 'second', rest: 2 },
  ]);
  assert.deepEqual(value.matrix, [['a', 'b'], ['c', 'd']]);
  assert.equal(value.text, 'line one\nline two');
  assert.equal(value.folded, 'joined together');
});

test('the YAML writer round-trips through the parser', () => {
  const value = {
    id: 'qa-sample',
    counts: { bundles: 9, subskills: 28, ratio: 0.5 },
    flags: [true, false, null],
    strings: ['plain', 'needs: quote', 'true', '42', '', 'trailing space ', '#hash'],
    empty_list: [],
    empty_map: {},
    nested: [{ id: 'one', values: [1, 2], child: { deep: 'value' } }],
  };
  const text = stringifyYaml(value);
  assert.deepEqual(parseYaml(text), value);
  // Deterministic: writing the parsed value again produces identical text.
  assert.equal(stringifyYaml(parseYaml(text)), text);
});

test('malformed YAML fails loudly with a line number', () => {
  assert.throws(() => parseYaml('key: value\n\ttabbed: 1'), YamlParseError);
  assert.throws(() => parseYaml('scalar at root'), YamlParseError);
  assert.throws(
    () => parseYaml('a: 1\n  b: 2'),
    (error) => error instanceof YamlParseError && /Unexpected indentation/.test(error.message),
  );
});

test('the JSON Schema subset validator enforces types, enums, patterns and required fields', () => {
  const schema = {
    $id: 'test.schema.json',
    type: 'object',
    additionalProperties: false,
    required: ['id', 'kind', 'items'],
    $defs: {
      item: {
        type: 'object',
        required: ['name'],
        properties: { name: { type: 'string', minLength: 2 }, size: { type: 'integer', minimum: 1 } },
        additionalProperties: false,
      },
    },
    properties: {
      id: { type: 'string', pattern: '^[a-z]+-[0-9]+$' },
      kind: { enum: ['a', 'b'] },
      when: { type: 'string', format: 'date-time' },
      items: { type: 'array', minItems: 1, items: { $ref: '#/$defs/item' } },
      either: { oneOf: [{ type: 'string' }, { type: 'integer' }] },
    },
  };

  assert.equal(
    validateJsonSchema(schema, {
      id: 'abc-1',
      kind: 'a',
      when: '2026-12-20T08:00:00.000Z',
      items: [{ name: 'ok', size: 2 }],
      either: 'text',
    }).valid,
    true,
  );

  const broken = validateJsonSchema(schema, {
    id: 'ABC',
    kind: 'c',
    when: '2026-12-20 08:00',
    items: [{ name: 'x', size: 0, extra: true }],
    either: 1.5,
    surprise: 1,
  });
  const messages = broken.errors.map((error) => `${error.path} ${error.keyword}`);
  assert.equal(broken.valid, false);
  assert.ok(messages.includes('id pattern'), messages.join(' | '));
  assert.ok(messages.includes('kind enum'), messages.join(' | '));
  assert.ok(messages.includes('when format'), messages.join(' | '));
  assert.ok(messages.includes('items[0].name minLength'), messages.join(' | '));
  assert.ok(messages.includes('items[0].size minimum'), messages.join(' | '));
  assert.ok(messages.includes('items[0].extra additionalProperties'), messages.join(' | '));
  assert.ok(messages.some((message) => message.startsWith('either')), messages.join(' | '));
  assert.ok(messages.includes('surprise additionalProperties'), messages.join(' | '));

  const missing = validateJsonSchema(schema, {});
  assert.equal(missing.valid, false);
  assert.ok(missing.errors.some((error) => error.keyword === 'required' && error.message.includes('"id"')));
});

test('an unresolvable $ref is reported instead of silently passing', () => {
  const result = validateJsonSchema({ $ref: '#/$defs/missing' }, {});
  assert.equal(result.valid, false);
  assert.equal(result.errors[0].keyword, '$ref');
});
