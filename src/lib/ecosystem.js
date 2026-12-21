import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJson } from './util.js';
import { validateJsonSchema, findUnsupportedKeywords } from './json-schema.js';
import { parseYaml } from './yaml.js';

export const ECOSYSTEM_DIRS = {
  skills: 'skills',
  contracts: 'contracts',
  payloads: path.join('contracts', 'payloads'),
  registry: path.join('registry', 'skills.json'),
  workflows: 'workflows',
  harness: 'harness',
};

export const ASSET_TYPES = [
  'requirement',
  'business_rule',
  'scenario',
  'test_case',
  'test_script',
  'defect',
  'evidence',
  'test_data',
];

export const ASSET_ID_PREFIXES = {
  requirement: 'req',
  business_rule: 'rule',
  scenario: 'scn',
  test_case: 'tc',
  test_script: 'script',
  defect: 'def',
  evidence: 'evd',
  test_data: 'data',
};

export const PREFIX_TO_ASSET_TYPE = Object.fromEntries(
  Object.entries(ASSET_ID_PREFIXES).map(([type, prefix]) => [prefix, type]),
);

/** Repository root that owns this library (…/agentic-qa-skills). */
export function moduleRoot() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
}

/**
 * Find the directory that holds the skill ecosystem (skills/, contracts/,
 * registry/, workflows/). When the CLI runs inside a scaffolded project that has
 * no ecosystem directories, the repository that ships the CLI is used instead.
 */
export function resolveEcosystemRoot({ cwd = process.cwd(), dataDir } = {}) {
  const candidates = [];
  if (dataDir) candidates.push(path.dirname(path.resolve(dataDir)));
  candidates.push(path.resolve(cwd));
  candidates.push(moduleRoot());
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, ECOSYSTEM_DIRS.contracts))) return candidate;
  }
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, ECOSYSTEM_DIRS.skills))) return candidate;
  }
  return path.resolve(cwd);
}

export function ecosystemPaths(root, dataDir) {
  const resolved = path.resolve(root);
  return {
    root: resolved,
    skillsDir: path.join(resolved, ECOSYSTEM_DIRS.skills),
    contractsDir: path.join(resolved, ECOSYSTEM_DIRS.contracts),
    payloadsDir: path.join(resolved, ECOSYSTEM_DIRS.payloads),
    registryFile: path.join(resolved, ECOSYSTEM_DIRS.registry),
    workflowsDir: path.join(resolved, ECOSYSTEM_DIRS.workflows),
    harnessDir: path.join(resolved, ECOSYSTEM_DIRS.harness),
    envelopeDir: dataDir ? path.join(path.resolve(dataDir), 'envelope') : null,
  };
}

export function relative(posixPath, from = '/') {
  return path.posix.join(from, posixPath);
}

const sortedUnique = (values) => [...new Set(values.map(String))].sort();

/**
 * `contracts/skill-contract.yaml` documents the contract for humans. It is only
 * honest if it lists exactly the fields the JSON Schema enforces, so the two
 * are compared field by field.
 */
function sectionRequiredKeys(propertySchema) {
  if (!propertySchema || typeof propertySchema !== 'object') return [];
  if (Array.isArray(propertySchema.required)) return propertySchema.required;
  if (Array.isArray(propertySchema.items?.required)) return propertySchema.items.required;
  return [];
}

function checkSkillContractReference(schema, reference) {
  const problems = [];
  const label = 'contracts/skill-contract.yaml';
  const schemaTop = sortedUnique(schema.required ?? []);
  const docTop = sortedUnique(reference.required_top_level ?? []);
  if (JSON.stringify(schemaTop) !== JSON.stringify(docTop)) {
    problems.push({
      code: 'contract-reference-drift',
      path: `${label}#required_top_level`,
      message: `required_top_level does not match the schema.required list (schema: ${schemaTop.join(', ')})`,
    });
  }
  const documented = reference.required_nested ?? {};
  const schemaSections = Object.keys(schema.properties ?? {}).filter(
    (section) => sectionRequiredKeys(schema.properties?.[section]).length > 0,
  );
  for (const section of schemaSections) {
    if (!(section in documented)) {
      problems.push({
        code: 'contract-reference-drift',
        path: `${label}#required_nested.${section}`,
        message: `required_nested.${section} is missing; the schema requires ${sortedUnique(sectionRequiredKeys(schema.properties?.[section])).join(', ')}`,
      });
    }
  }
  for (const [section, listed] of Object.entries(documented)) {
    const schemaRequired = sortedUnique(sectionRequiredKeys(schema.properties?.[section]));
    const docRequired = sortedUnique(listed ?? []);
    if (JSON.stringify(schemaRequired) !== JSON.stringify(docRequired)) {
      problems.push({
        code: 'contract-reference-drift',
        path: `${label}#required_nested.${section}`,
        message: `required_nested.${section} does not match the schema (schema: ${schemaRequired.join(', ') || 'none'})`,
      });
    }
  }
  if (reference.schema !== CONTRACT_FILES.skillContract) {
    problems.push({
      code: 'contract-reference-drift',
      path: `${label}#schema`,
      message: `schema must be "${CONTRACT_FILES.skillContract}"`,
    });
  }
  return problems;
}

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

/**
 * `contracts/asset-relationship.schema.json` is the standalone relationship
 * contract; the envelope schema embeds the same shape as `$defs.relationship`.
 * They must describe exactly the same object, or a relationship valid in one
 * place would be invalid in the other.
 */
function checkRelationshipConsistency(schemas) {
  const standalone = schemas.assetRelationship;
  const embedded = schemas.assetEnvelope?.$defs?.relationship;
  if (!standalone || !embedded) {
    if (!standalone || !embedded) {
      return [
        {
          code: 'relationship-schema-drift',
          path: 'contracts/asset-relationship.schema.json',
          message:
            'asset-relationship.schema.json and asset-envelope.schema.json#/$defs/relationship must both exist',
        },
      ];
    }
  }
  const strip = (schema) => {
    const copy = { ...schema };
    for (const key of ['$schema', '$id', 'title', 'description']) delete copy[key];
    return canonical(copy);
  };
  if (strip(standalone) !== strip(embedded)) {
    return [
      {
        code: 'relationship-schema-drift',
        path: 'contracts/asset-relationship.schema.json',
        message:
          'asset-relationship.schema.json and asset-envelope.schema.json#/$defs/relationship disagree',
      },
    ];
  }
  return [];
}

const CONTRACT_FILES = {
  skillContract: 'skill-contract.schema.json',
  skillContractReference: 'skill-contract.yaml',
  assetEnvelope: 'asset-envelope.schema.json',
  assetRelationship: 'asset-relationship.schema.json',
};

/**
 * Load every contract schema. Missing files are reported as errors instead of
 * throwing, so `qa skills validate` can list all of them at once.
 */
export function loadContracts(paths) {
  const errors = [];
  const schemas = { payloads: {} };
  const contractsDir = paths.contractsDir;

  if (!fs.existsSync(contractsDir)) {
    errors.push({
      code: 'contracts-dir-missing',
      path: contractsDir,
      message: `Contracts directory not found: ${contractsDir}`,
    });
    return { ok: false, errors, schemas, contractVersion: null, payloadVersions: {} };
  }

  for (const [key, fileName] of Object.entries(CONTRACT_FILES)) {
    const filePath = path.join(contractsDir, fileName);
    if (!fs.existsSync(filePath)) {
      errors.push({
        code: 'contract-schema-missing',
        path: path.posix.join('contracts', fileName),
        message: `Contract file missing: contracts/${fileName}`,
      });
      continue;
    }
    if (fileName.endsWith('.json')) {
      try {
        schemas[key] = readJson(filePath);
      } catch (error) {
        errors.push({
          code: 'contract-schema-invalid',
          path: path.posix.join('contracts', fileName),
          message: `Could not parse contracts/${fileName}: ${error.message}`,
        });
      }
    }
  }

  const payloadVersions = {};
  for (const assetType of ASSET_TYPES) {
    const fileName = `${assetType}.schema.json`;
    const filePath = path.join(paths.payloadsDir, fileName);
    if (!fs.existsSync(filePath)) {
      errors.push({
        code: 'payload-schema-missing',
        path: path.posix.join('contracts', 'payloads', fileName),
        message: `Payload schema missing: contracts/payloads/${fileName}`,
      });
      continue;
    }
    try {
      const schema = readJson(filePath);
      schemas.payloads[assetType] = schema;
      payloadVersions[assetType] = schemaVersionOf(schema);
    } catch (error) {
      errors.push({
        code: 'payload-schema-invalid',
        path: path.posix.join('contracts', 'payloads', fileName),
        message: `Could not parse contracts/payloads/${fileName}: ${error.message}`,
      });
    }
  }

  const envelope = schemas.assetEnvelope;
  const contractVersion = envelope?.properties?.schema_version?.enum?.[0] ?? null;
  if (envelope && !Array.isArray(envelope?.properties?.schema_version?.enum)) {
    errors.push({
      code: 'contract-schema-incomplete',
      path: 'contracts/asset-envelope.schema.json',
      message: 'asset-envelope schema must enumerate the accepted schema_version values',
    });
  }
  // Every payload schema must declare a concrete version; never hand back null.
  for (const assetType of ASSET_TYPES) {
    if (!(assetType in payloadVersions)) continue;
    if (!payloadVersions[assetType]) {
      payloadVersions[assetType] = contractVersion ?? '0.0.0';
    }
  }

  // Unsupported schema keywords would be silently ignored by the validator, so
  // scan every loaded contract document and fail loudly instead.
  const loadedSchemas = [
    ['skillContract', 'contracts/skill-contract.schema.json', schemas.skillContract],
    ['assetEnvelope', 'contracts/asset-envelope.schema.json', schemas.assetEnvelope],
    ['assetRelationship', 'contracts/asset-relationship.schema.json', schemas.assetRelationship],
    ...ASSET_TYPES.map((assetType) => [
      `payloads.${assetType}`,
      `contracts/payloads/${assetType}.schema.json`,
      schemas.payloads[assetType],
    ]),
  ];
  for (const [, displayPath, schema] of loadedSchemas) {
    if (!schema) continue;
    for (const problem of findUnsupportedKeywords(schema)) {
      errors.push({
        code: 'contract-schema-unsupported-keyword',
        path: displayPath,
        message: `${problem.path}: ${problem.message}`,
      });
    }
  }

  errors.push(...checkRelationshipConsistency(schemas));

  // The YAML companion of the skill contract must agree with the JSON Schema.
  const referencePath = path.join(contractsDir, CONTRACT_FILES.skillContractReference);
  if (schemas.skillContractReference === undefined && fs.existsSync(referencePath)) {
    try {
      schemas.skillContractReference = parseYaml(fs.readFileSync(referencePath, 'utf8'));
    } catch (error) {
      errors.push({
        code: 'contract-reference-invalid',
        path: 'contracts/skill-contract.yaml',
        message: `Could not parse contracts/skill-contract.yaml: ${error.message}`,
      });
    }
  }
  if (schemas.skillContract && schemas.skillContractReference) {
    errors.push(...checkSkillContractReference(schemas.skillContract, schemas.skillContractReference));
  }


  return {
    ok: errors.length === 0,
    errors,
    schemas,
    contractVersion,
    payloadVersions,
    envelopeSchemaVersions: envelope?.properties?.schema_version?.enum ?? [],
  };
}

function schemaVersionOf(schema) {
  if (typeof schema?.['x-schema-version'] === 'string') return schema['x-schema-version'];
  const match = String(schema?.$id ?? '').match(/\.([a-z_]+)\.schema\.json$/);
  return match ? match[1] : undefined;
}

/** Validate one value against one loaded schema and return `path: message` strings. */
export function checkSchema(schema, value) {
  if (!schema) return ['schema is not loaded'];
  return validateJsonSchema(schema, value).errors.map(
    (error) => `${error.path}: ${error.message}`,
  );
}

/** Validate an asset envelope (and its payload) against the asset contract. */
export function checkAssetContract(contracts, asset) {
  const problems = [];
  if (!asset || typeof asset !== 'object' || Array.isArray(asset)) {
    return [{ code: 'asset-not-object', path: '$', message: 'Asset must be a JSON object' }];
  }
  for (const message of checkSchema(contracts.schemas.assetEnvelope, asset)) {
    problems.push({ code: 'asset-envelope-invalid', path: '$', message });
  }
  const payloadSchema = contracts.schemas.payloads[asset.asset_type];
  if (payloadSchema) {
    for (const message of checkSchema(payloadSchema, asset.payload)) {
      problems.push({ code: 'asset-payload-invalid', path: 'payload', message });
    }
  } else if (typeof asset.asset_type === 'string') {
    problems.push({
      code: 'asset-payload-schema-missing',
      path: 'asset_type',
      message: `No payload schema registered for asset_type "${asset.asset_type}"`,
    });
  }
  const expectedPrefix = ASSET_ID_PREFIXES[asset.asset_type];
  if (expectedPrefix && typeof asset.asset_id === 'string' && !asset.asset_id.startsWith(`${expectedPrefix}-`)) {
    problems.push({
      code: 'asset-id-prefix-mismatch',
      path: 'asset_id',
      message: `asset_id "${asset.asset_id}" must start with "${expectedPrefix}-" for asset_type "${asset.asset_type}"`,
    });
  }
  return problems;
}

/** Read a YAML file with a helpful error message. */
export function readYamlFile(parseYaml, filePath, displayPath) {
  try {
    const text = fs.readFileSync(filePath, 'utf8');
    return { value: parseYaml(text), text };
  } catch (error) {
    return {
      error: {
        code: 'yaml-invalid',
        path: displayPath,
        message: `Could not parse ${displayPath}: ${error.message}`,
      },
    };
  }
}

export function listDirectories(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

export function listFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}
