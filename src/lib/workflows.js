import fs from 'node:fs';
import path from 'node:path';
import { isPlainObject } from './util.js';
import { parseYaml } from './yaml.js';
import { listFiles, moduleRoot } from './ecosystem.js';

const GATE_TYPES = ['deterministic', 'hybrid', 'manual'];

/**
 * Load and validate workflow definitions.
 *
 * Every stage must declare inputs, outputs, skills, a gate and an explicit
 * failure/return path, so a workflow can neither dead-end nor loop silently.
 */
export function loadWorkflows(paths, { tree } = {}) {
  const errors = [];
  const warnings = [];
  const workflows = [];
  const dir = paths.workflowsDir;

  if (!fs.existsSync(dir)) {
    return {
      exists: false,
      workflows,
      errors,
      warnings,
      files: [],
    };
  }

  const files = listFiles(dir).filter((name) => name.endsWith('.yaml') || name.endsWith('.yml'));
  if (files.length === 0) {
    warnings.push({
      code: 'workflows-empty',
      path: 'workflows',
      message: 'No workflow definitions found under workflows/',
    });
  }

  const skillIds = new Set((tree?.skills ?? []).map((skill) => skill.skillId));
  const skillOutputs = new Map(
    (tree?.skills ?? []).map((skill) => [
      skill.skillId,
      new Set(skill.contract?.outputs?.asset_types ?? []),
    ]),
  );

  for (const fileName of files) {
    const filePath = path.join(dir, fileName);
    const display = path.posix.join('workflows', fileName);
    let data;
    try {
      data = parseYaml(fs.readFileSync(filePath, 'utf8'));
    } catch (error) {
      errors.push({
        code: 'workflow-parse-error',
        path: display,
        message: `Could not parse ${display}: ${error.message}`,
      });
      continue;
    }
    if (!isPlainObject(data)) {
      errors.push({
        code: 'workflow-invalid',
        path: display,
        message: 'Workflow must be a YAML mapping',
      });
      continue;
    }
    if (data.id !== path.basename(fileName).replace(/\.ya?ml$/, '')) {
      errors.push({
        code: 'workflow-id-mismatch',
        path: `${display}#id`,
        message: `Workflow id "${data.id}" must match the file name`,
      });
    }
    for (const field of ['id', 'name', 'version', 'description', 'entry_criteria', 'exit_criteria', 'artifact_contracts', 'stages']) {
      if (!(field in data)) {
        errors.push({
          code: 'workflow-field-missing',
          path: `${display}#${field}`,
          message: `Workflow is missing required field "${field}"`,
        });
      }
    }
    if (!Array.isArray(data.stages) || data.stages.length === 0) {
      errors.push({
        code: 'workflow-invalid',
        path: `${display}#stages`,
        message: 'Workflow must declare at least one stage',
      });
      workflows.push({ id: data.id, file: display, data, errors: [] });
      continue;
    }
    if (typeof data.version === 'string' && !/^\d+\.\d+\.\d+$/.test(data.version)) {
      errors.push({
        code: 'workflow-version-invalid',
        path: `${display}#version`,
        message: 'Workflow version must be semver',
      });
    }
    for (const contractPath of data.artifact_contracts ?? []) {
      const resolved = path.join(paths.root, String(contractPath));
      if (!fs.existsSync(resolved)) {
        errors.push({
          code: 'workflow-artifact-contract-missing',
          path: `${display}#artifact_contracts`,
          message: `Declared artifact contract "${contractPath}" does not exist`,
        });
      }
    }

    const stageIds = [];
    const allStageIds = data.stages.map((stage) => stage?.id).filter(Boolean);
    let deterministicGates = 0;
    const availableAssets = new Set(
      Array.isArray(data.stages[0]?.inputs?.asset_types) ? data.stages[0].inputs.asset_types : [],
    );
    const availableArtifacts = new Set(
      Array.isArray(data.stages[0]?.inputs?.artifacts) ? data.stages[0].inputs.artifacts : [],
    );
    data.stages.forEach((stage, index) => {
      const stagePath = `${display}#stages[${index}]`;
      if (!isPlainObject(stage)) {
        errors.push({
          code: 'stage-invalid',
          path: stagePath,
          message: 'Stage must be a mapping',
        });
        return;
      }
      for (const field of ['id', 'name', 'actor', 'skills', 'inputs', 'outputs', 'gate', 'on_fail']) {
        if (!(field in stage)) {
          errors.push({
            code: 'stage-field-missing',
            path: `${stagePath}.${field}`,
            message: `Stage "${stage.id ?? index}" is missing "${field}"`,
          });
        }
      }
      if (!stage.id) return;
      if (stageIds.includes(stage.id)) {
        errors.push({
          code: 'stage-duplicate-id',
          path: stagePath,
          message: `Duplicate stage id "${stage.id}"`,
        });
      }

      for (const skillId of stage.skills ?? []) {
        if (skillIds.size > 0 && !skillIds.has(skillId)) {
          errors.push({
            code: 'stage-skill-unresolved',
            path: `${stagePath}.skills`,
            message: `Stage "${stage.id}" references unknown skill "${skillId}"`,
          });
        }
      }

      const produced = new Set();
      for (const skillId of stage.skills ?? []) {
        for (const assetType of skillOutputs.get(skillId) ?? []) produced.add(assetType);
      }
      for (const assetType of stage.outputs?.asset_types ?? []) {
        if (skillIds.size > 0 && !produced.has(assetType)) {
          errors.push({
            code: 'stage-output-unproduced',
            path: `${stagePath}.outputs.asset_types`,
            message: `Stage "${stage.id}" declares output "${assetType}" that none of its skills produce`,
          });
        }
      }

      if (index > 0) {
        for (const assetType of stage.inputs?.asset_types ?? []) {
          if (!availableAssets.has(assetType)) {
            errors.push({
              code: 'stage-input-unprovided',
              path: `${stagePath}.inputs.asset_types`,
              message: `Stage "${stage.id}" reads "${assetType}" which no earlier stage output or workflow entry input provides`,
            });
          }
        }
        for (const artifact of stage.inputs?.artifacts ?? []) {
          if (!availableArtifacts.has(artifact)) {
            errors.push({
              code: 'stage-input-unprovided',
              path: `${stagePath}.inputs.artifacts`,
              message: `Stage "${stage.id}" reads artifact "${artifact}" which no earlier stage output provides`,
            });
          }
        }
      }
      for (const assetType of stage.outputs?.asset_types ?? []) availableAssets.add(assetType);
      for (const artifact of stage.outputs?.artifacts ?? []) availableArtifacts.add(artifact);

      const gate = stage.gate;
      if (isPlainObject(gate)) {
        for (const field of ['id', 'type', 'enforced_by', 'checks', 'on_violation']) {
          if (!(field in gate)) {
            errors.push({
              code: 'gate-field-missing',
              path: `${stagePath}.gate.${field}`,
              message: `Gate of stage "${stage.id}" is missing "${field}"`,
            });
          }
        }
        if (gate.type && !GATE_TYPES.includes(gate.type)) {
          errors.push({
            code: 'gate-type-invalid',
            path: `${stagePath}.gate.type`,
            message: `Gate type "${gate.type}" must be one of ${GATE_TYPES.join(', ')}`,
          });
        }
        if (gate.type === 'deterministic') deterministicGates += 1;
        if (!Array.isArray(gate.checks) || gate.checks.length === 0) {
          errors.push({
            code: 'gate-no-checks',
            path: `${stagePath}.gate.checks`,
            message: `Gate of stage "${stage.id}" must declare at least one check`,
          });
        }
        if (typeof gate.enforced_by !== 'string' || gate.enforced_by.trim() === '') {
          errors.push({
            code: 'gate-field-missing',
            path: `${stagePath}.gate.enforced_by`,
            message: `Gate of stage "${stage.id}" must name the script that enforces it`,
          });
        } else {
          const baseRoot = fs.existsSync(path.join(paths.root, 'harness'))
            ? paths.root
            : moduleRoot();
          const enforcedPath = path.join(baseRoot, gate.enforced_by);
          if (!fs.existsSync(enforcedPath)) {
            errors.push({
              code: 'gate-enforcement-missing',
              path: `${stagePath}.gate.enforced_by`,
              message: `Gate "${gate.id ?? stage.id}" is enforced by "${gate.enforced_by}" which does not exist in this repository`,
            });
          }
        }
      }

      const onFail = stage.on_fail;
      if (isPlainObject(onFail)) {
        if (!('return_to' in onFail)) {
          errors.push({
            code: 'stage-return-path-missing',
            path: `${stagePath}.on_fail.return_to`,
            message: `Stage "${stage.id}" must declare on_fail.return_to (a previous stage id or null)`,
          });
        } else if (onFail.return_to !== null) {
          const targetIndex = allStageIds.indexOf(onFail.return_to);
          if (targetIndex === -1) {
            errors.push({
              code: 'stage-return-target-invalid',
              path: `${stagePath}.on_fail.return_to`,
              message: `Stage "${stage.id}" returns to "${onFail.return_to}", which is not a stage in this workflow`,
            });
          } else if (targetIndex >= index) {
            errors.push({
              code: 'stage-return-target-forward',
              path: `${stagePath}.on_fail.return_to`,
              message: `Stage "${stage.id}" cannot return forward to "${onFail.return_to}"`,
            });
          }
        }
        if (!Array.isArray(onFail.conditions) || onFail.conditions.length === 0) {
          errors.push({
            code: 'stage-return-conditions-missing',
            path: `${stagePath}.on_fail.conditions`,
            message: `Stage "${stage.id}" must declare the conditions that trigger a return`,
          });
        }
        if (!Array.isArray(onFail.rework_actions) || onFail.rework_actions.length === 0) {
          errors.push({
            code: 'stage-rework-missing',
            path: `${stagePath}.on_fail.rework_actions`,
            message: `Stage "${stage.id}" must declare rework actions`,
          });
        }
      }
      stageIds.push(stage.id);
    });

    if (stageIds.length > 0 && deterministicGates === 0) {
      errors.push({
        code: 'workflow-without-deterministic-gate',
        path: display,
        message: 'A workflow must declare at least one deterministic gate',
      });
    }

    workflows.push({ id: data.id, file: display, data, stageIds });
  }

  // A stage may not reference a skill that only exists in another workflow's graph: n/a here,
  // but duplicate workflow ids across files are an error.
  const seen = new Set();
  for (const workflow of workflows) {
    if (seen.has(workflow.id)) {
      errors.push({
        code: 'workflow-duplicate-id',
        path: workflow.file,
        message: `Duplicate workflow id "${workflow.id}"`,
      });
    }
    seen.add(workflow.id);
  }

  return { exists: true, workflows, errors, warnings, files };
}
