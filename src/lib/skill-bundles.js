import fs from 'node:fs';
import path from 'node:path';
import { readJson, isPlainObject } from './util.js';
import { parseFrontmatter } from './skills.js';
import { parseYaml } from './yaml.js';
import {
  checkSchema,
  listDirectories,
  listFiles,
  ASSET_ID_PREFIXES,
  moduleRoot,
} from './ecosystem.js';
import { SUPPORTED_CHECKS } from './eval-check-types.js';

const REQUIRED_EVAL_FIELDS = [
  'id',
  'input',
  'expected',
  'anti_patterns',
  'checks',
  'oracle',
  'status',
];

const REQUIRED_FRONTMATTER = ['name', 'description', 'version', 'triggers', 'inputs', 'outputs'];

const SUBKILL_REQUIRED_FILES = [
  'SKILL.md',
  'skill.yaml',
  'input.schema.json',
  'output.schema.json',
  'validation.yaml',
];

const SUBKILL_REQUIRED_DIRS = ['evals', 'references', 'examples'];

const stable = (value) => {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stable(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value ?? null);
};

function readYamlValue(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  return { value: parseYaml(text), text };
}

function buildPackage(skillDir, displayPath, problems) {
  const record = {
    dir: skillDir,
    path: displayPath,
    markdown: null,
    frontmatter: null,
    contract: null,
    contractText: null,
    evalFiles: [],
    evalCases: [],
    references: [],
    examples: [],
    scripts: [],
    hasScriptsReadme: false,
    problems,
  };
  const skillMdPath = path.join(skillDir, 'SKILL.md');
  if (fs.existsSync(skillMdPath)) {
    record.markdown = fs.readFileSync(skillMdPath, 'utf8');
    try {
      record.frontmatter = parseFrontmatter(record.markdown).data;
    } catch (error) {
      problems.push({
        code: 'skill-frontmatter-invalid',
        path: `${displayPath}/SKILL.md`,
        message: error.message,
      });
    }
  } else {
    problems.push({
      code: 'skill-md-missing',
      path: `${displayPath}/SKILL.md`,
      message: 'SKILL.md is missing',
    });
  }

  record.references = listFiles(path.join(skillDir, 'references'));
  record.examples = listFiles(path.join(skillDir, 'examples'));
  record.scripts = listFiles(path.join(skillDir, 'scripts'));
  record.hasScriptsReadme = record.scripts.includes('README.md');

  const evalsDir = path.join(skillDir, 'evals');
  record.evalFiles = listFiles(evalsDir);
  for (const fileName of record.evalFiles) {
    const evalPath = path.join(evalsDir, fileName);
    const display = `${displayPath}/evals/${fileName}`;
    try {
      const { value } = readYamlValue(evalPath);
      record.evalCases.push({ file: fileName, path: display, data: value });
    } catch (error) {
      problems.push({
        code: 'eval-parse-error',
        path: display,
        message: `Could not parse eval case: ${error.message}`,
      });
    }
  }
  return record;
}

function readContract(packageDir, fileName, displayPath, problems) {
  const filePath = path.join(packageDir, fileName);
  if (!fs.existsSync(filePath)) {
    problems.push({
      code: 'skill-contract-missing',
      path: `${displayPath}/${fileName}`,
      message: `Machine-readable contract ${fileName} is missing (Markdown alone is not a contract)`,
    });
    return null;
  }
  try {
    const { value, text } = readYamlValue(filePath);
    if (!isPlainObject(value)) {
      problems.push({
        code: 'skill-contract-invalid',
        path: `${displayPath}/${fileName}`,
        message: 'Contract must be a YAML mapping',
      });
      return null;
    }
    return { value, text };
  } catch (error) {
    problems.push({
      code: 'skill-contract-parse-error',
      path: `${displayPath}/${fileName}`,
      message: `Could not parse ${fileName}: ${error.message}`,
    });
    return null;
  }
}

/**
 * Load and structurally validate every bundle and sub-skill under `skills/`.
 * Contract schema validation and cross-reference checks happen in
 * `validateSkillTree` so callers can report everything in one pass.
 */
export function loadSkillTree(paths) {
  const errors = [];
  const warnings = [];
  const bundles = [];
  const skillsDir = paths.skillsDir;

  if (!fs.existsSync(skillsDir)) {
    return { exists: false, bundles: [], skills: [], errors, warnings, skillsDir, root: paths.root };
  }

  for (const bundleId of listDirectories(skillsDir)) {
    const bundleDir = path.join(skillsDir, bundleId);
    const display = path.posix.join('skills', bundleId);
    const pkg = buildPackage(bundleDir, display, errors);
    const contract = readContract(bundleDir, 'bundle.yaml', display, errors);
    const subskills = [];

    const subskillsDir = path.join(bundleDir, 'subskills');
    const subskillIds = listDirectories(subskillsDir);
    if (subskillIds.length === 0) {
      errors.push({
        code: 'bundle-without-subskills',
        path: `${display}/subskills`,
        message: `Bundle "${bundleId}" has no sub-skills (a bundle without sub-skills is not an ecosystem bundle)`,
      });
    }
    for (const subId of subskillIds) {
      const subDir = path.join(subskillsDir, subId);
      const subDisplay = `${display}/subskills/${subId}`;
      const subPackage = buildPackage(subDir, subDisplay, errors);
      const subContract = readContract(subDir, 'skill.yaml', subDisplay, errors);
      for (const required of SUBKILL_REQUIRED_FILES) {
        if (!fs.existsSync(path.join(subDir, required))) {
          errors.push({
            code: 'subskill-package-incomplete',
            path: `${subDisplay}/${required}`,
            message: `Sub-skill package is missing ${required}`,
          });
        }
      }
      for (const requiredDir of SUBKILL_REQUIRED_DIRS) {
        const dirPath = path.join(subDir, requiredDir);
        if (!fs.existsSync(dirPath) || listFiles(dirPath).length === 0) {
          errors.push({
            code: 'subskill-package-incomplete',
            path: `${subDisplay}/${requiredDir}`,
            message: `Sub-skill package needs at least one file under ${requiredDir}/`,
          });
        }
      }
      if (subPackage.scripts.length === 0 && !subPackage.hasScriptsReadme) {
        errors.push({
          code: 'subskill-package-incomplete',
          path: `${subDisplay}/scripts`,
          message: 'Sub-skill package needs a deterministic script or an explicit scripts/README.md',
        });
      }
      for (const key of ['input.schema.json', 'output.schema.json']) {
        const schemaPath = path.join(subDir, key);
        if (!fs.existsSync(schemaPath)) continue;
        try {
          const schema = readJson(schemaPath);
          if (!isPlainObject(schema) || typeof schema.$schema !== 'string' || !schema.type) {
            throw new Error('must be a JSON Schema document with $schema and type');
          }
        } catch (error) {
          errors.push({
            code: 'subskill-schema-invalid',
            path: `${subDisplay}/${key}`,
            message: `Invalid schema: ${error.message}`,
          });
        }
      }
      let validation = null;
      const validationPath = path.join(subDir, 'validation.yaml');
      if (fs.existsSync(validationPath)) {
        try {
          validation = readYamlValue(validationPath).value;
        } catch (error) {
          errors.push({
            code: 'validation-yaml-invalid',
            path: `${subDisplay}/validation.yaml`,
            message: `Could not parse validation.yaml: ${error.message}`,
          });
        }
      }
      subskills.push({
        ...subPackage,
        id: subId,
        skillId: `${bundleId}/${subId}`,
        bundleId,
        contract: subContract?.value ?? null,
        contractText: subContract?.text ?? null,
        validation,
        problems: [],
      });
    }

    const bundle = {
      ...pkg,
      id: bundleId,
      skillId: bundleId,
      contract: contract?.value ?? null,
      contractText: contract?.text ?? null,
      subskills,
    };
    bundles.push(bundle);
  }

  const skills = bundles.flatMap((bundle) => [bundle, ...bundle.subskills]);
  return { exists: true, bundles, skills, errors, warnings, skillsDir, root: paths.root };
}

const SUBKILL_FORBIDDEN_SIDE_EFFECTS_MIN = 1;

function checkResourceLinks(pkg, displayPath, errors) {
  if (!pkg.markdown) return;
  for (const [dirName, files] of [
    ['references', pkg.references],
    ['examples', pkg.examples],
  ]) {
    for (const fileName of files) {
      const needle = `${dirName}/${fileName}`;
      if (!pkg.markdown.includes(needle)) {
        errors.push({
          code: 'skill-resource-unlinked',
          path: `${displayPath}/${needle}`,
          message: `SKILL.md must link "${needle}" so the resource is discoverable`,
        });
      }
    }
  }
}

function checkEvalCases(pkg, displayPath, errors) {
  const seenIds = new Set();
  for (const evalCase of pkg.evalCases) {
    const data = evalCase.data;
    if (!isPlainObject(data)) {
      errors.push({
        code: 'eval-case-invalid',
        path: evalCase.path,
        message: 'Eval case must be a YAML mapping',
      });
      continue;
    }
    for (const field of REQUIRED_EVAL_FIELDS) {
      if (!(field in data) || data[field] === null) {
        errors.push({
          code: 'eval-case-invalid',
          path: `${evalCase.path}#${field}`,
          message: `Eval case is missing required field "${field}"`,
        });
      }
    }
    if (typeof data.id === 'string') {
      if (seenIds.has(data.id)) {
        errors.push({
          code: 'eval-case-duplicate-id',
          path: evalCase.path,
          message: `Duplicate eval case id "${data.id}"`,
        });
      }
      seenIds.add(data.id);
    }
    if (Array.isArray(data.checks)) {
      if (data.checks.length === 0) {
        errors.push({
          code: 'eval-case-no-checks',
          path: `${evalCase.path}#checks`,
          message: 'Eval case must declare at least one executable check',
        });
      }
      const checkIds = new Set();
      for (const check of data.checks) {
        if (!isPlainObject(check) || typeof check.id !== 'string' || typeof check.type !== 'string') {
          errors.push({
            code: 'eval-case-check-invalid',
            path: `${evalCase.path}#checks`,
            message: 'Every check needs a string id and type',
          });
          continue;
        }
        if (checkIds.has(check.id)) {
          errors.push({
            code: 'eval-case-check-duplicate-id',
            path: `${evalCase.path}#checks`,
            message: `Duplicate check id "${check.id}"`,
          });
        }
        checkIds.add(check.id);
        if (!SUPPORTED_CHECKS.has(check.type)) {
          errors.push({
            code: 'eval-check-type-unsupported',
            path: `${evalCase.path}#checks.${check.id}`,
            message: `Check type "${check.type}" has no deterministic implementation in this harness`,
          });
        }
      }
    }
    if (typeof data.status !== 'string' || data.status !== 'static') {
      errors.push({
        code: 'eval-case-status-invalid',
        path: `${evalCase.path}#status`,
        message: `Eval case status must be "static" in a static_only repository (got ${JSON.stringify(data.status)})`,
      });
    }
    if (typeof data.oracle !== 'string' || data.oracle !== 'static_only') {
      const code =
        typeof data.oracle === 'string' && /live|model|llm/i.test(data.oracle)
          ? 'eval-case-oracle-unsupported'
          : 'eval-case-oracle-invalid';
      errors.push({
        code,
        path: `${evalCase.path}#oracle`,
        message: `Eval oracle ${JSON.stringify(data.oracle)} is not executable in this repository; use static_only`,
      });
    }
  }
}

const RULE_ID_PATTERN = /^[A-Z][A-Z0-9_]*$/;

function normalizeEnforceableBy(value) {
  if (Array.isArray(value)) {
    return value
      .filter((item) => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(/\s*(?:,| and )\s*/i)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function resolveRuleReference(ref, { packageDir, repoRoot, displayPath, errors, label }) {
  const [filePart, anchor] = ref.split('#');
  let base = packageDir;
  if (filePart.startsWith('harness/')) {
    // A partial fixture may ship skills/contracts without harness/; when the
    // project has no harness directory at all, resolve against this package's
    // own harness. When it does have one, the file must exist there.
    base = fs.existsSync(path.join(repoRoot, 'harness')) ? repoRoot : moduleRoot();
  } else if (filePart.startsWith('skills/') || filePart.startsWith('contracts/')) {
    base = repoRoot;
  }
  const filePath = path.resolve(base, filePart);
  if (!fs.existsSync(filePath)) {
    errors.push({
      code: 'validation-rule-reference-missing',
      path: `${label}.enforceable_by`,
      message: `Rule reference "${ref}" does not resolve to a real file (${path.relative(repoRoot, filePath)})`,
    });
    return false;
  }
  if (!anchor) return true;
  if (!/\.ya?ml$/.test(filePath)) return true;
  try {
    const data = parseYaml(fs.readFileSync(filePath, 'utf8'));
    const ids = new Set(
      (Array.isArray(data?.checks) ? data.checks : [])
        .map((check) => check?.id)
        .filter((id) => typeof id === 'string'),
    );
    if (!ids.has(anchor)) {
      errors.push({
        code: 'validation-rule-reference-missing',
        path: `${label}.enforceable_by`,
        message: `Rule reference "${ref}" anchors check "${anchor}" which does not exist in ${path.relative(repoRoot, filePath)}`,
      });
      return false;
    }
    return true;
  } catch (error) {
    errors.push({
      code: 'validation-rule-reference-missing',
      path: `${label}.enforceable_by`,
      message: `Rule reference "${ref}" could not be parsed: ${error.message}`,
    });
    return false;
  }
}

/**
 * `validation.yaml` is the machine-readable rule set. It must agree with
 * `skill.yaml` statement by statement (not just by count), every
 * `enforceable_by` reference must resolve to a real script/eval check, and any
 * rule that is not actually executable must say `declaration_only` instead of
 * pretending to be enforced.
 */
function checkValidationRules(pkg, displayPath, contract, errors, repoRoot) {
  const yaml = pkg.validation;
  if (!yaml) return;
  if (!Array.isArray(yaml.static_rules)) {
    errors.push({
      code: 'validation-yaml-incomplete',
      path: `${displayPath}/validation.yaml`,
      message: 'validation.yaml must declare a static_rules list',
    });
    return;
  }
  const label = `${displayPath}/validation.yaml`;
  const seenIds = new Set();
  let bound = false;
  for (const [index, rule] of yaml.static_rules.entries()) {
    if (!isPlainObject(rule)) {
      errors.push({
        code: 'validation-rule-invalid',
        path: `${label}#static_rules[${index}]`,
        message: 'Every static rule must be a YAML mapping',
      });
      continue;
    }
    if (typeof rule.id !== 'string' || !RULE_ID_PATTERN.test(rule.id)) {
      errors.push({
        code: 'validation-rule-id-invalid',
        path: `${label}#static_rules[${index}].id`,
        message: `Rule id ${JSON.stringify(rule.id)} must be upper-case snake case`,
      });
    } else if (seenIds.has(rule.id)) {
      errors.push({
        code: 'validation-rule-id-duplicate',
        path: `${label}#static_rules[${index}].id`,
        message: `Duplicate static rule id "${rule.id}"`,
      });
    } else {
      seenIds.add(rule.id);
    }
    if (typeof rule.statement !== 'string' || rule.statement.trim() === '') {
      errors.push({
        code: 'validation-rule-statement-missing',
        path: `${label}#static_rules[${index}].statement`,
        message: `Rule "${rule.id ?? index}" must declare a statement`,
      });
    }
    const refs = normalizeEnforceableBy(rule.enforceable_by);
    const enforcement = rule.enforcement;
    if (enforcement === 'declaration_only' && refs.length > 0) {
      errors.push({
        code: 'validation-rule-mislabeled',
        path: `${label}#static_rules[${index}].enforcement`,
        message: `Rule "${rule.id}" is marked declaration_only but still declares enforceable_by references`,
      });
    }
    if (refs.length === 0) {
      if (enforcement !== 'declaration_only') {
        errors.push({
          code: 'validation-rule-unenforced-claim',
          path: `${label}#static_rules[${index}].enforcement`,
          message: `Rule "${rule.id}" is not executable; mark it enforcement: declaration_only instead of implying static enforcement`,
        });
      }
      continue;
    }
    if (enforcement !== 'static_check') {
      errors.push({
        code: 'validation-rule-enforcement-invalid',
        path: `${label}#static_rules[${index}].enforcement`,
        message: `Rule "${rule.id}" declares enforceable_by refs so enforcement must be "static_check"`,
      });
    }
    let resolvedAny = false;
    for (const ref of refs) {
      if (
        resolveRuleReference(ref, {
          packageDir: pkg.dir,
          repoRoot,
          displayPath,
          errors,
          label: `${label}#static_rules[${index}]`,
        })
      ) {
        resolvedAny = true;
      }
    }
    if (resolvedAny) bound = true;
  }

  const contractStatements = (Array.isArray(contract.validation?.static_rules)
    ? contract.validation.static_rules
    : []
  )
    .map((statement) => String(statement).trim())
    .sort();
  const yamlStatements = yaml.static_rules
    .map((rule) => String(rule?.statement ?? '').trim())
    .sort();
  if (JSON.stringify(contractStatements) !== JSON.stringify(yamlStatements)) {
    const missing = contractStatements.filter((item) => !yamlStatements.includes(item));
    const extra = yamlStatements.filter((item) => !contractStatements.includes(item));
    errors.push({
      code: 'validation-rules-drift',
      path: label,
      message:
        `validation.yaml statements do not match skill.yaml static_rules` +
        `${missing.length ? `; missing: ${missing.join(' | ')}` : ''}` +
        `${extra.length ? `; extra: ${extra.join(' | ')}` : ''}`,
    });
  }
  if (!bound) {
    errors.push({
      code: 'validation-rule-binding-missing',
      path: label,
      message: 'validation.yaml must bind at least one rule to an existing script or eval check',
    });
  }
}

function checkEvaluationDatasets(pkg, displayPath, contract, errors) {
  const datasets = contract.evaluation?.datasets;
  if (!Array.isArray(datasets)) return;
  const onDisk = new Set(pkg.evalFiles ?? []);
  const declared = new Set();
  for (const entry of datasets) {
    if (typeof entry !== 'string') continue;
    const baseName = path.basename(entry);
    declared.add(baseName);
    if (!fs.existsSync(path.join(pkg.dir, entry))) {
      errors.push({
        code: 'evaluation-dataset-missing',
        path: `${displayPath}/skill.yaml#evaluation.datasets`,
        message: `Declared eval dataset "${entry}" does not exist in the package`,
      });
    }
  }
  for (const file of onDisk) {
    if (!declared.has(file)) {
      errors.push({
        code: 'evaluation-dataset-drift',
        path: `${displayPath}/evals/${file}`,
        message: `Eval file "evals/${file}" exists on disk but is not listed in evaluation.datasets`,
      });
    }
  }
  for (const baseName of declared) {
    if (!onDisk.has(baseName)) {
      errors.push({
        code: 'evaluation-dataset-drift',
        path: `${displayPath}/skill.yaml#evaluation.datasets`,
        message: `evaluation.datasets lists "evals/${baseName}" which is not on disk`,
      });
    }
  }
}

function checkAdapters(pkg, displayPath, contract, errors, contractFile) {
  for (const [index, adapter] of (contract.adapters ?? []).entries()) {
    if (!isPlainObject(adapter)) continue;
    const label = `${displayPath}/${contractFile}#adapters[${index}]`;
    if (typeof adapter.entry !== 'string' || adapter.entry.trim() === '') {
      errors.push({
        code: 'adapter-entry-unverified',
        path: `${label}.entry`,
        message: `Adapter "${adapter.id}" must declare an entry path that exists on disk`,
      });
      continue;
    }
    const entryPath = path.join(pkg.dir, adapter.entry);
    if (!fs.existsSync(entryPath)) {
      errors.push({
        code: 'adapter-entry-missing',
        path: `${label}.entry`,
        message: `Adapter "${adapter.id}" entry "${adapter.entry}" does not exist`,
      });
      continue;
    }
    const extension = path.extname(entryPath).toLowerCase();
    const isDocumentation = ['.md', '.txt', '.json', '.yaml', '.yml'].includes(extension);
    if (isDocumentation && adapter.metadata_only !== true) {
      errors.push({
        code: 'adapter-metadata-claimed',
        path: `${label}.metadata_only`,
        message: `Adapter "${adapter.id}" points at documentation "${adapter.entry}" but does not declare metadata_only: true`,
      });
    }
  }
}

function checkPermissionSubset(bundle, displayPath, kind, contract, errors) {
  const bundlePermissions = bundle.contract?.permissions ?? {};
  const owner = contract.identity?.skill_id ?? displayPath;
  for (const scope of ['read', 'propose', 'write', 'promote']) {
    const granted = new Set(bundlePermissions[scope] ?? []);
    for (const value of contract.permissions?.[scope] ?? []) {
      if (!granted.has(value)) {
        errors.push({
          code: 'permission-subskill-exceeds-bundle',
          path: `${displayPath}/${kind === 'bundle' ? 'bundle.yaml' : 'skill.yaml'}#permissions.${scope}`,
          message: `${kind} "${owner}" declares ${scope} "${value}" which bundle "${bundle.id}" does not grant`,
        });
      }
    }
  }
  if ((contract.permissions?.promote ?? []).length > 0 && bundle.id !== 'qa-asset-governance') {
    errors.push({
      code: 'permission-promote-forbidden',
      path: `${displayPath}/${kind === 'bundle' ? 'bundle.yaml' : 'skill.yaml'}#permissions.promote`,
      message: `Only qa-asset-governance may promote assets; "${bundle.id}" must not declare promote permissions`,
    });
  }
}

function checkPermissions(contract, displayPath, errors) {
  const permissions = contract.permissions;
  const outputs = new Set(contract.outputs?.asset_types ?? []);
  const inputs = new Set(contract.inputs?.asset_types ?? []);
  const readable = new Set([...outputs, ...inputs]);
  for (const assetType of permissions.write) {
    if (!readable.has(assetType)) {
      errors.push({
        code: 'permission-write-unbounded',
        path: `${displayPath}#permissions.write`,
        message: `Skill writes "${assetType}" which it neither reads nor produces`,
      });
    }
  }
  for (const assetType of permissions.propose) {
    if (!readable.has(assetType)) {
      errors.push({
        code: 'permission-propose-unbounded',
        path: `${displayPath}#permissions.propose`,
        message: `Skill proposes "${assetType}" which it neither reads nor produces`,
      });
    }
  }
  const promotable = new Set([...permissions.write, ...permissions.propose, ...outputs]);
  for (const assetType of permissions.promote) {
    if (!promotable.has(assetType)) {
      errors.push({
        code: 'permission-promote-unbounded',
        path: `${displayPath}#permissions.promote`,
        message: `Skill promotes "${assetType}" which it cannot write, propose or produce`,
      });
    }
  }
  if (permissions.forbidden_side_effects.length < SUBKILL_FORBIDDEN_SIDE_EFFECTS_MIN) {
    errors.push({
      code: 'permission-side-effects-undeclared',
      path: `${displayPath}#permissions.forbidden_side_effects`,
      message: 'Every skill must declare forbidden side effects',
    });
  }
}

/**
 * Validate loaded bundles/sub-skills against the skill contract, the package
 * layout and the permission model.
 */
export function validateSkillTree(tree, contracts) {
  const errors = [...tree.errors];
  const warnings = [...tree.warnings];
  if (!tree.exists) return { ok: false, errors, warnings, bundles: [], skills: [] };

  const skillIds = new Set(tree.skills.map((skill) => skill.skillId));
  const repoRoot = tree.root ?? path.resolve(tree.skillsDir ?? '.', '..');

  for (const bundle of tree.bundles) {
    const packages = [
      { pkg: bundle, displayPath: bundle.path, kind: 'bundle', contractFile: 'bundle.yaml' },
      ...bundle.subskills.map((sub) => ({
        pkg: sub,
        displayPath: sub.path,
        kind: 'subskill',
        contractFile: 'skill.yaml',
      })),
    ];
    for (const entry of packages) {
      const { pkg, displayPath, kind, contractFile } = entry;
      const contract = pkg.contract;
      if (pkg.frontmatter) {
        for (const field of REQUIRED_FRONTMATTER) {
          if (!(field in pkg.frontmatter)) {
            errors.push({
              code: 'skill-frontmatter-missing',
              path: `${displayPath}/SKILL.md#${field}`,
              message: `Frontmatter is missing required field "${field}"`,
            });
          }
        }
        for (const field of ['triggers', 'inputs', 'outputs']) {
          const value = pkg.frontmatter[field];
          if (!Array.isArray(value) || value.length === 0) {
            errors.push({
              code: 'skill-frontmatter-invalid',
              path: `${displayPath}/SKILL.md#${field}`,
              message: `Frontmatter "${field}" must be a non-empty list`,
            });
          }
        }
      }
      checkResourceLinks(pkg, displayPath, errors);
      checkEvalCases(pkg, displayPath, errors);

      if (!contract) continue;
      if (contracts.schemas.skillContract) {
        for (const message of checkSchema(contracts.schemas.skillContract, contract)) {
          errors.push({
            code: 'skill-contract-invalid',
            path: `${displayPath}/${contractFile}`,
            message,
          });
        }
      }
      const expectedId = kind === 'bundle' ? bundle.id : `${bundle.id}/${pkg.id}`;
      if (contract.identity?.skill_id !== expectedId) {
        errors.push({
          code: 'skill-id-mismatch',
          path: `${displayPath}/${contractFile}#identity.skill_id`,
          message: `skill_id "${contract.identity?.skill_id}" must equal "${expectedId}"`,
        });
      }
      if (contract.identity?.kind !== kind) {
        errors.push({
          code: 'skill-kind-mismatch',
          path: `${displayPath}/${contractFile}#identity.kind`,
          message: `kind must be "${kind}" for ${displayPath}`,
        });
      }
      if (kind === 'subskill' && contract.identity?.bundle !== bundle.id) {
        errors.push({
          code: 'skill-bundle-mismatch',
          path: `${displayPath}/${contractFile}#identity.bundle`,
          message: `identity.bundle must be "${bundle.id}"`,
        });
      }
      if (pkg.frontmatter && contract.identity && pkg.frontmatter.version !== contract.identity.version) {
        errors.push({
          code: 'skill-version-mismatch',
          path: `${displayPath}/SKILL.md#version`,
          message: `Frontmatter version "${pkg.frontmatter.version}" must match ${contractFile} version "${contract.identity.version}"`,
        });
      }
      if (contract.identity?.source !== 'original') {
        warnings.push({
          code: 'skill-source-not-original',
          path: `${displayPath}/${contractFile}#identity.source`,
          message: `Skill source is "${contract.identity?.source}"; ensure attribution is recorded`,
        });
      }
      if (Array.isArray(contract.outputs?.asset_types)) {
        for (const assetType of contract.outputs.asset_types) {
          const prefix = contract.traceability_policy?.asset_id_prefixes?.[assetType];
          if (prefix !== ASSET_ID_PREFIXES[assetType]) {
            errors.push({
              code: 'traceability-prefix-mismatch',
              path: `${displayPath}/${contractFile}#traceability_policy.asset_id_prefixes.${assetType}`,
              message: `Declared id prefix "${prefix}" must be "${ASSET_ID_PREFIXES[assetType]}" for asset_type "${assetType}"`,
            });
          }
        }
      }
      if (isPlainObject(contract.permissions)) {
        checkPermissions(contract, `${displayPath}/${contractFile}`, errors);
        checkPermissionSubset(bundle, displayPath, kind, contract, errors);
      }
      checkEvaluationDatasets(pkg, displayPath, contract, errors);
      checkAdapters(pkg, displayPath, contract, errors, contractFile);

      const metrics = new Set(contract.evaluation?.metrics ?? []);
      for (const metric of Object.keys(contract.evaluation?.minimums ?? {})) {
        if (!metrics.has(metric)) {
          errors.push({
            code: 'evaluation-minimum-undeclared',
            path: `${displayPath}/${contractFile}#evaluation.minimums.${metric}`,
            message: `minimums declares "${metric}" which is not in evaluation.metrics`,
          });
        }
      }
      for (const dependency of contract.dependencies?.skills ?? []) {
        if (dependency === expectedId) continue;
        if (!skillIds.has(dependency)) {
          errors.push({
            code: 'dependency-unresolved',
            path: `${displayPath}/${contractFile}#dependencies.skills`,
            message: `Dependency "${dependency}" is not a skill in this repository`,
          });
        }
      }
      const stepIds = new Set();
      for (const step of contract.procedure?.steps ?? []) {
        if (stepIds.has(step.id)) {
          errors.push({
            code: 'procedure-step-duplicate',
            path: `${displayPath}/${contractFile}#procedure.steps`,
            message: `Duplicate step id "${step.id}"`,
          });
        }
        stepIds.add(step.id);
      }
      if (kind === 'subskill') {
        if (!pkg.contract?.outputs?.asset_types?.length) {
          errors.push({
            code: 'subskill-no-output',
            path: `${displayPath}/${contractFile}#outputs.asset_types`,
            message: 'Sub-skill must declare at least one output asset type',
          });
        }
        if (!pkg.evalFiles?.length) {
          errors.push({
            code: 'subskill-no-evals',
            path: `${displayPath}/evals`,
            message: 'Sub-skill must ship at least one eval case',
          });
        }
        if (pkg.validation && !Array.isArray(pkg.validation.static_rules)) {
          errors.push({
            code: 'validation-yaml-incomplete',
            path: `${displayPath}/validation.yaml`,
            message: 'validation.yaml must declare a static_rules list',
          });
        }
        checkValidationRules(pkg, displayPath, contract, errors, repoRoot);
        const validatesInput = pkg.evalCases.some((evalCase) =>
          (evalCase.data?.checks ?? []).some((check) => check?.type === 'eval_input_schema'),
        );
        if (!validatesInput) {
          errors.push({
            code: 'subskill-input-schema-unused',
            path: `${displayPath}/evals`,
            message:
              'At least one eval case must validate an input sample against input.schema.json',
          });
        }
      }
    }

    // Bundle SKILL.md must point at every sub-skill package.
    if (bundle.markdown) {
      for (const sub of bundle.subskills) {
        if (!bundle.markdown.includes(`subskills/${sub.id}/SKILL.md`)) {
          errors.push({
            code: 'bundle-subskill-unlinked',
            path: `${bundle.path}/SKILL.md`,
            message: `Bundle SKILL.md must link subskills/${sub.id}/SKILL.md`,
          });
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    bundles: tree.bundles,
    skills: tree.skills,
  };
}

/* ------------------------------------------------------------------ */
/* Registry                                                            */
/* ------------------------------------------------------------------ */

function permissionSummary(contract) {
  return {
    read: contract.permissions.read,
    propose: contract.permissions.propose,
    write: contract.permissions.write,
    promote: contract.permissions.promote,
  };
}

function dependencySummary(contract) {
  return {
    skills: contract.dependencies.skills,
    assets: contract.dependencies.assets,
  };
}

/** Build the registry document from the on-disk skill tree. */
export function buildRegistry(tree, { generatedAt } = {}) {
  const bundles = tree.bundles.map((bundle) => ({
    bundle_id: bundle.id,
    name: bundle.contract?.identity?.name ?? bundle.id,
    version: bundle.contract?.identity?.version ?? null,
    category: bundle.contract?.identity?.category ?? null,
    status: bundle.contract?.identity?.status ?? null,
    license: bundle.contract?.identity?.license ?? null,
    source: bundle.contract?.identity?.source ?? null,
    path: bundle.path,
    subskill_count: bundle.subskills.length,
    eval_cases: bundle.evalCases.length,
    permissions: bundle.contract ? permissionSummary(bundle.contract) : null,
    dependencies: bundle.contract ? dependencySummary(bundle.contract) : null,
    adapters: (bundle.contract?.adapters ?? []).map((adapter) => adapter.id),
    subskills: bundle.subskills.map((sub) => ({
      skill_id: sub.skillId,
      id: sub.id,
      name: sub.contract?.identity?.name ?? sub.id,
      version: sub.contract?.identity?.version ?? null,
      status: sub.contract?.identity?.status ?? null,
      category: sub.contract?.identity?.category ?? null,
      path: sub.path,
      license: sub.contract?.identity?.license ?? null,
      source: sub.contract?.identity?.source ?? null,
      permissions: sub.contract ? permissionSummary(sub.contract) : null,
      dependencies: sub.contract ? dependencySummary(sub.contract) : null,
      adapters: (sub.contract?.adapters ?? []).map((adapter) => adapter.id),
      eval_cases: sub.evalCases.length,
      eval_ids: sub.evalCases.map((evalCase) => evalCase.data?.id).filter(Boolean).sort(),
    })),
  }));
  const subskills = bundles.flatMap((bundle) => bundle.subskills);
  return {
    registry_version: '1.0.0',
    generated_at: generatedAt ?? new Date().toISOString(),
    contract_schema: 'contracts/skill-contract.schema.json',
    counts: {
      bundles: bundles.length,
      subskills: subskills.length,
      eval_cases:
        bundles.reduce((total, bundle) => total + bundle.eval_cases, 0) +
        subskills.reduce((total, sub) => total + sub.eval_cases, 0),
      bundle_eval_cases: bundles.reduce((total, bundle) => total + bundle.eval_cases, 0),
      subskill_eval_cases: subskills.reduce((total, sub) => total + sub.eval_cases, 0),
    },
    license_boundary: {
      project_license: 'MIT',
      skill_source: 'original',
      upstream_copies: 0,
      note: 'Every bundle and sub-skill in this repository is original work authored for this project. Research snapshots under research/ are read-only references: no text, prompts, templates or eval data were copied, and no PolyForm Noncommercial content is reproduced here.',
    },
    bundles,
  };
}

export function loadRegistry(paths) {
  if (!fs.existsSync(paths.registryFile)) {
    return {
      exists: false,
      data: null,
      errors: [
        {
          code: 'registry-missing',
          path: 'registry/skills.json',
          message: 'Skill registry not found; run "node harness/sync-registry.mjs --write"',
        },
      ],
    };
  }
  try {
    const data = readJson(paths.registryFile);
    if (!isPlainObject(data) || !Array.isArray(data.bundles)) {
      throw new Error('registry must be an object with a bundles array');
    }
    return { exists: true, data, errors: [] };
  } catch (error) {
    return {
      exists: true,
      data: null,
      errors: [
        {
          code: 'registry-invalid',
          path: 'registry/skills.json',
          message: `Could not read registry: ${error.message}`,
        },
      ],
    };
  }
}

/** Compare the committed registry with what is actually on disk. */
export function compareRegistry(registry, tree) {
  const errors = [];
  if (!registry) return { errors, drift: [] };
  const expected = buildRegistry(tree, { generatedAt: registry.generated_at });
  const drift = [];

  const registryBundleIds = registry.bundles.map((bundle) => bundle.bundle_id);
  const diskBundleIds = expected.bundles.map((bundle) => bundle.bundle_id);
  for (const id of diskBundleIds) {
    if (!registryBundleIds.includes(id)) {
      errors.push({
        code: 'registry-missing-bundle',
        path: 'registry/skills.json',
        message: `Bundle "${id}" exists on disk but is not registered`,
      });
    }
  }
  for (const id of registryBundleIds) {
    if (!diskBundleIds.includes(id)) {
      errors.push({
        code: 'registry-unknown-bundle',
        path: 'registry/skills.json',
        message: `Registry lists bundle "${id}" which does not exist on disk`,
      });
    }
  }

  const registrySubs = new Map(
    registry.bundles.flatMap((bundle) =>
      (bundle.subskills ?? []).map((sub) => [sub.skill_id, sub]),
    ),
  );
  const diskSubs = new Map(
    expected.bundles.flatMap((bundle) => bundle.subskills.map((sub) => [sub.skill_id, sub])),
  );
  for (const [skillId] of diskSubs) {
    if (!registrySubs.has(skillId)) {
      errors.push({
        code: 'registry-missing-skill',
        path: 'registry/skills.json',
        message: `Sub-skill "${skillId}" exists on disk but is not registered`,
      });
    }
  }
  for (const [skillId] of registrySubs) {
    if (!diskSubs.has(skillId)) {
      errors.push({
        code: 'registry-unknown-skill',
        path: 'registry/skills.json',
        message: `Registry lists sub-skill "${skillId}" which does not exist on disk`,
      });
    }
  }

  const fields = [
    'version',
    'status',
    'category',
    'license',
    'source',
    'path',
    'permissions',
    'dependencies',
    'adapters',
    'eval_cases',
    'eval_ids',
  ];
  for (const [skillId, diskSub] of diskSubs) {
    const registered = registrySubs.get(skillId);
    if (!registered) continue;
    for (const field of fields) {
      if (stable(diskSub[field]) !== stable(registered[field])) {
        const message = `Registry entry for "${skillId}" has stale ${field}`;
        drift.push(message);
        errors.push({
          code: 'registry-drift',
          path: `registry/skills.json#${skillId}.${field}`,
          message,
        });
      }
    }
  }
  for (const diskBundle of expected.bundles) {
    const registered = registry.bundles.find((bundle) => bundle.bundle_id === diskBundle.bundle_id);
    if (!registered) continue;
    for (const field of ['version', 'status', 'category', 'license', 'source', 'path', 'subskill_count', 'eval_cases', 'permissions', 'dependencies', 'adapters']) {
      if (stable(diskBundle[field]) !== stable(registered[field])) {
        const message = `Registry entry for bundle "${diskBundle.bundle_id}" has stale ${field}`;
        drift.push(message);
        errors.push({
          code: 'registry-drift',
          path: `registry/skills.json#${diskBundle.bundle_id}.${field}`,
          message,
        });
      }
    }
  }
  const expectedCounts = expected.counts;
  if (stable(expectedCounts) !== stable(registry.counts)) {
    errors.push({
      code: 'registry-count-drift',
      path: 'registry/skills.json#counts',
      message: `Registry counts ${stable(registry.counts)} do not match disk ${stable(expectedCounts)}`,
    });
  }
  if (!registry.license_boundary || typeof registry.license_boundary.note !== 'string') {
    errors.push({
      code: 'registry-license-boundary-missing',
      path: 'registry/skills.json#license_boundary',
      message: 'Registry must document the license and source boundary',
    });
  }
  return { errors, drift };
}

export function listEvalCases(tree) {
  const cases = [];
  for (const bundle of tree.bundles) {
    for (const evalCase of bundle.evalCases ?? []) {
      cases.push({
        ownerKind: 'bundle',
        ownerId: bundle.skillId,
        owner: bundle,
        ...evalCase,
      });
    }
    for (const sub of bundle.subskills) {
      for (const evalCase of sub.evalCases ?? []) {
        cases.push({
          ownerKind: 'subskill',
          ownerId: sub.skillId,
          owner: sub,
          ...evalCase,
        });
      }
    }
  }
  return cases;
}
