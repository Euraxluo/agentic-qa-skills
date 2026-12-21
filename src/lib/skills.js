import fs from 'node:fs';
import path from 'node:path';

const REQUIRED_FRONTMATTER = ['name', 'description', 'version', 'triggers', 'inputs', 'outputs'];
const REQUIRED_ARRAY_FIELDS = ['triggers', 'inputs', 'outputs'];

function stripQuotes(value) {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseScalarOrInline(rawValue) {
  const value = rawValue.trim();
  if (value.startsWith('[') && value.endsWith(']')) {
    const inner = value.slice(1, -1).trim();
    if (!inner) return [];
    return inner
      .split(',')
      .map((item) => stripQuotes(item))
      .filter((item) => item.length > 0);
  }
  if (value === 'true') return true;
  if (value === 'false') return false;
  return stripQuotes(value);
}

/**
 * Lightweight YAML-subset frontmatter parser (no external dependencies).
 * Supports `key: value`, inline arrays `[a, b]` and block lists `- item`.
 */
export function parseFrontmatter(markdown) {
  if (typeof markdown !== 'string') throw new Error('SKILL.md must be text');
  const normalized = markdown.replace(/^\uFEFF/, '');
  if (!normalized.startsWith('---')) {
    throw new Error('SKILL.md must start with YAML frontmatter delimited by "---"');
  }
  const lines = normalized.split(/\r?\n/);
  const endIndex = lines.findIndex((line, index) => index > 0 && line.trim() === '---');
  if (endIndex === -1) {
    throw new Error('SKILL.md frontmatter is missing the closing "---" delimiter');
  }
  const data = {};
  let currentKey = null;
  for (const line of lines.slice(1, endIndex)) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    const listMatch = line.match(/^\s+-\s+(.*)$/);
    if (listMatch) {
      if (!currentKey) throw new Error('Frontmatter list item found before any key');
      if (!Array.isArray(data[currentKey])) data[currentKey] = [];
      data[currentKey].push(stripQuotes(listMatch[1].trim()));
      continue;
    }
    const keyMatch = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!keyMatch) throw new Error(`Unsupported frontmatter line: ${line}`);
    currentKey = keyMatch[1];
    const rawValue = keyMatch[2].trim();
    data[currentKey] = rawValue === '' ? [] : parseScalarOrInline(rawValue);
  }
  const body = lines.slice(endIndex + 1).join('\n');
  return { data, body };
}

/**
 * Validate a skills directory:
 * - every skill directory has a SKILL.md with required frontmatter
 * - `name` matches the directory name, `version` is semver
 * - references/ and examples/ are at most one level deep and every file is
 *   linked from SKILL.md
 */
export function validateSkillsDirectory(skillsDir) {
  const errors = [];
  const warnings = [];
  const skills = [];
  const resolvedDir = skillsDir ? path.resolve(skillsDir) : null;
  if (!resolvedDir || !fs.existsSync(resolvedDir) || !fs.statSync(resolvedDir).isDirectory()) {
    warnings.push({
      code: 'skills-dir-missing',
      path: resolvedDir ?? 'skills',
      message: 'Skills directory not found; skipping skill validation',
    });
    return { ok: true, errors, warnings, skills, skillsDir: resolvedDir };
  }

  const entries = fs
    .readdirSync(resolvedDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name));

  if (entries.length === 0) {
    warnings.push({ code: 'skills-empty', path: resolvedDir, message: 'No skill directories found' });
  }

  for (const entry of entries) {
    const name = entry.name;
    const skillDir = path.join(resolvedDir, name);
    const skillFile = path.join(skillDir, 'SKILL.md');
    const relSkill = path.posix.join('skills', name, 'SKILL.md');
    const record = { name, dir: skillDir, references: [], examples: [], valid: true };

    if (!fs.existsSync(skillFile)) {
      errors.push({
        code: 'skill-missing-skill-md',
        path: relSkill,
        message: `Skill directory "${name}" has no SKILL.md`,
      });
      record.valid = false;
      skills.push(record);
      continue;
    }

    const markdown = fs.readFileSync(skillFile, 'utf8');
    let parsed;
    try {
      parsed = parseFrontmatter(markdown);
    } catch (error) {
      errors.push({ code: 'skill-frontmatter-invalid', path: relSkill, message: error.message });
      record.valid = false;
      skills.push(record);
      continue;
    }
    const fm = parsed.data;

    for (const field of REQUIRED_FRONTMATTER) {
      if (!(field in fm)) {
        errors.push({
          code: 'skill-frontmatter-missing',
          path: `${relSkill}#${field}`,
          message: `Frontmatter is missing required field "${field}"`,
        });
        record.valid = false;
      }
    }
    if (typeof fm.name !== 'string' || fm.name !== name) {
      errors.push({
        code: 'skill-name-mismatch',
        path: `${relSkill}#name`,
        message: `Frontmatter name "${fm.name}" must match directory name "${name}"`,
      });
      record.valid = false;
    }
    if (typeof fm.description !== 'string' || fm.description.trim().length < 20) {
      errors.push({
        code: 'skill-description-short',
        path: `${relSkill}#description`,
        message: 'Frontmatter description must be a sentence of at least 20 characters',
      });
      record.valid = false;
    }
    if (typeof fm.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(fm.version)) {
      errors.push({
        code: 'skill-version-invalid',
        path: `${relSkill}#version`,
        message: 'Frontmatter version must be semver, e.g. 1.0.0',
      });
      record.valid = false;
    }
    for (const field of REQUIRED_ARRAY_FIELDS) {
      const value = fm[field];
      if (
        !Array.isArray(value) ||
        value.length === 0 ||
        value.some((item) => typeof item !== 'string' || item.trim() === '')
      ) {
        errors.push({
          code: 'skill-frontmatter-invalid',
          path: `${relSkill}#${field}`,
          message: `Frontmatter "${field}" must be a non-empty list of strings`,
        });
        record.valid = false;
      }
    }

    for (const sub of ['references', 'examples']) {
      const subDir = path.join(skillDir, sub);
      if (!fs.existsSync(subDir)) {
        warnings.push({
          code: 'skill-resource-missing',
          path: path.posix.join('skills', name, sub),
          message: `Skill "${name}" has no ${sub}/ directory`,
        });
        continue;
      }
      const subEntries = fs
        .readdirSync(subDir, { withFileTypes: true })
        .filter((subEntry) => !subEntry.name.startsWith('.'))
        .sort((a, b) => a.name.localeCompare(b.name));
      for (const subEntry of subEntries) {
        const rel = path.posix.join('skills', name, sub, subEntry.name);
        if (subEntry.isDirectory()) {
          errors.push({
            code: 'skill-resource-nested',
            path: rel,
            message: `Nested directories are not allowed under ${sub}/ (one level deep only)`,
          });
          record.valid = false;
          continue;
        }
        record[sub].push(subEntry.name);
        const needle = `${sub}/${subEntry.name}`;
        if (!markdown.includes(needle)) {
          errors.push({
            code: 'skill-resource-unlinked',
            path: rel,
            message: `SKILL.md must reference "${needle}" so the resource is discoverable`,
          });
          record.valid = false;
        }
      }
    }

    skills.push(record);
  }

  return { ok: errors.length === 0, errors, warnings, skills, skillsDir: resolvedDir };
}
