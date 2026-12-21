import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter, validateSkillsDirectory } from '../src/lib/skills.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS_DIR = path.join(ROOT, 'skills');

function writeSkill(baseDir, name, content) {
  const dir = path.join(baseDir, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'SKILL.md'), content);
  return dir;
}

const VALID_FRONTMATTER = `---
name: qa-sample
version: 1.0.0
license: MIT
description: Sample skill used to exercise the frontmatter parser and validator.
triggers:
  - first trigger
  - second trigger
inputs:
  - qa-data/assets/*.json
outputs:
  - updated assets
---

# Sample
`;

test('repository skills validate with one-level-deep references and examples', () => {
  const report = validateSkillsDirectory(SKILLS_DIR);
  assert.equal(report.ok, true, JSON.stringify(report.errors, null, 2));
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.equal(report.skills.length, 9);
  assert.deepEqual(
    report.skills.map((skill) => skill.name),
    [
      'qa-asset-governance',
      'qa-dashboard',
      'qa-exploratory-testing',
      'qa-failure-intelligence',
      'qa-requirement-intelligence',
      'qa-scenario-engineering',
      'qa-test-automation',
      'qa-test-design',
      'qa-test-intelligence',
    ],
  );
  for (const skill of report.skills) {
    assert.equal(skill.valid, true, skill.name);
    assert.ok(skill.references.length > 0, `${skill.name} needs references`);
    assert.ok(skill.examples.length > 0, `${skill.name} needs examples`);
    const content = fs.readFileSync(path.join(skill.dir, 'SKILL.md'), 'utf8');
    assert.match(content, /## 触发条件/);
    assert.match(content, /## 工作流/);
    assert.match(content, /## 质量约束/);
    const parsed = parseFrontmatter(content);
    assert.equal(parsed.data.name, skill.name);
    assert.ok(Array.isArray(parsed.data.triggers) && parsed.data.triggers.length > 0);
    assert.ok(Array.isArray(parsed.data.inputs) && parsed.data.inputs.length > 0);
    assert.ok(Array.isArray(parsed.data.outputs) && parsed.data.outputs.length > 0);
    assert.match(parsed.data.version, /^\d+\.\d+\.\d+$/);
  }
});

test('frontmatter parser handles inline arrays, quotes and block lists', () => {
  const { data, body } = parseFrontmatter(
    [
      '---',
      'name: "qa-inline"',
      'version: 2.1.0',
      'enabled: true',
      'tags: [alpha, "beta gamma"]',
      'triggers:',
      '  - one',
      '  - two',
      '---',
      '',
      '# Body',
      'text',
    ].join('\n'),
  );
  assert.equal(data.name, 'qa-inline');
  assert.equal(data.version, '2.1.0');
  assert.equal(data.enabled, true);
  assert.deepEqual(data.tags, ['alpha', 'beta gamma']);
  assert.deepEqual(data.triggers, ['one', 'two']);
  assert.match(body, /# Body/);

  assert.throws(() => parseFrontmatter('# no frontmatter'), /must start with YAML frontmatter/);
  assert.throws(
    () => parseFrontmatter('---\nname: x\nno closing'),
    /missing the closing/,
  );
});

test('broken skills produce precise validation errors', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-skills-'));

  writeSkill(dir, 'bad-frontmatter', '# no frontmatter here\n');

  writeSkill(
    dir,
    'name-mismatch',
    [
      '---',
      'name: qa-other-name',
      'version: 1.0',
      'description: short',
      'triggers: []',
      'inputs: [one]',
      'outputs: [two]',
      '---',
      'body',
    ].join('\n'),
  );

  const validDir = writeSkill(dir, 'resources', VALID_FRONTMATTER.replace('qa-sample', 'resources'));
  fs.mkdirSync(path.join(validDir, 'references', 'nested'), { recursive: true });
  fs.writeFileSync(path.join(validDir, 'references', 'linked.md'), '# linked\n');
  fs.writeFileSync(path.join(validDir, 'references', 'unlinked.md'), '# not referenced\n');
  fs.mkdirSync(path.join(validDir, 'examples'), { recursive: true });
  fs.writeFileSync(path.join(validDir, 'examples', 'sample.json'), '{}\n');

  const report = validateSkillsDirectory(dir);
  assert.equal(report.ok, false);
  const codes = new Set(report.errors.map((error) => error.code));
  for (const code of [
    'skill-frontmatter-invalid',
    'skill-name-mismatch',
    'skill-version-invalid',
    'skill-description-short',
    'skill-frontmatter-invalid',
    'skill-resource-nested',
    'skill-resource-unlinked',
  ]) {
    assert.ok(codes.has(code), `expected ${code}, got ${[...codes].join(',')}`);
  }
  assert.ok(
    report.errors.some(
      (error) => error.code === 'skill-resource-unlinked' && error.path.includes('unlinked.md'),
    ),
  );
  assert.ok(
    report.errors.some(
      (error) => error.code === 'skill-resource-nested' && error.path.includes('nested'),
    ),
  );
  // The linked example is fine, but the sample skill's references/linked.md + examples/sample.json
  // are not mentioned in its SKILL.md either.
  assert.ok(
    report.errors.some(
      (error) => error.code === 'skill-resource-unlinked' && error.path.includes('sample.json'),
    ),
  );
});

test('missing skills directory is a warning, not an error', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-skills-empty-'));
  const report = validateSkillsDirectory(path.join(dir, 'skills'));
  assert.equal(report.ok, true);
  assert.deepEqual(report.errors, []);
  assert.equal(report.warnings[0].code, 'skills-dir-missing');
});
