# YevheniiaQA/qa-agent-toolkit 研究报告

- 仓库：https://github.com/YevheniiaQA/qa-agent-toolkit
- 本地快照：`agentic-qa-skills/research/sources/YevheniiaQA__qa-agent-toolkit`
- GitHub API 元数据：`agentic-qa-skills/research/raw/github-api/YevheniiaQA__qa-agent-toolkit.json`
- Main commit：`929e79fb64e4ae6ede51f8f533f1ecdfe61a991f`（提交日期 `2026-11-13T16:31:10Z`；API `pushed_at=2026-11-13T16:31:12Z`；元数据：`agentic-qa-skills/research/raw/commits/YevheniiaQA__qa-agent-toolkit.json`）
- 下载方式：GitHub codeload main tarball
- 许可证：**MIT**，`Copyright (c) 2026 YevheniiaQA`（`agentic-qa-skills/research/sources/YevheniiaQA__qa-agent-toolkit/LICENSE`）

## 1. 目录结构

- `skills/`：**35 个 Skill 目录**，每个含 `SKILL.md`，部分有 `references/`。覆盖需求拆解、场景生成、自动化生成、调试、对比、指标、人工/合同/性能/安全测试等。
- `agents/`：**14 个阶段 subagent 源文件**（`qa-*.md`）+ `agents/_partials/`（共享片段 `gate-file.md`、`how-you-run.md`）。`qa-build-agents` 生成 Claude / Cursor 两套 agent 构建。
- `bin/`：`qa-gate`、`qa-pipeline`、`qa-critic`、`qa-guard`、`qa-build-agents`、`skill-lint`、`qa-metrics`、`qa-event`、`qa-prune`、`qa-env.sh`、`qa-check-*` 等脚本（Python 标准库 + shell）。
- `hooks/`：`qa-guard`（集成边界）、`qa-test-lint`（写测试文件时检查）、`qa-stage-gate`（subagent/会话停止时强制 gate）、`qa-path`、`register.py`、`integrations.json`、`prices.json`。
- `schemas/`：`requirements-index.schema.json`、`scenario-suite.schema.json`、`gate-file.schema.json`、`pipeline.schema.json`、`critic.schema.json`、`metric-event.schema.json`。
- `rubrics/`：`requirements.md`、`code.md`；`metrics/catalog.json`：29 项 QA 指标定义；`rules/*.mdc`；`templates/AGENTS.md`、`CLAUDE.md`；`install.sh`；`githooks/pre-commit`；`.github/workflows/ci.yml`。

## 2. Skill / Agent 组织方式

- 分层：
  - `qa-orchestrator` 只做编排和门禁，不亲自执行阶段任务；按票据驱动 `ticket-fetch → requirements-decomposer → scenarios-generator → selectors-collector → automation-api / automation-ui → test-debugger → automation-compare → test-report`。
  - 重任务委托给阶段 agent（14 个，独立上下文），agent 只预加载对应 Skill；Claude 保留 frontmatter 的 `skills` / `disallowedTools`，Cursor 构建改为读取 `~/.cursor/skills/<name>/SKILL.md`。
  - 独立评审 `agents/qa-critic.md` + `critic-review` Skill：冷读产物与源文件，对照 `rubrics/*.md`，输出 `agree/disagree/n/a` 与带问题的 disagreement，不直接改产物；记录模型独立性（`cross-vendor` / `local` / `same-vendor`）。
- 安装隔离：`install.sh --project <dir>` 只写入项目的 `.claude/...`（skills、agents、settings.json 四个 hook），不污染用户全局；全局模式使用符号链接到 `~/.claude` / `~/.cursor`。`qa-check-isolation` 前后指纹校验。见 `README.md` 与 `install.sh`。

## 3. 输入 / 输出契约

- 票据工作区约定：`02-analysis/<TICKET>/requirements/_index.json`、`02-analysis/<TICKET>/scenarios/<suite>.json`、`02-analysis/<TICKET>/_gates/<STAGE>.json`、`02-analysis/<TICKET>/_pipeline.json`、`03-tests/...`、`04-results/<TICKET>/REPORT.html`、`05-metrics/events.jsonl`。
- `requirements-decomposer`：
  - 输入原始 ticket 文本；输出 `US-###.md`、`TASK-###.md`、`OPEN_QUESTIONS.md`、`_index.json`。
  - 稳定 ID：`F-<TICKET>-<LAYER>-NN`、`NF-...`、`AC-<TICKET>-NN`；`requirements-index.schema.json` 要求 `ticket`、`requirements`、`acceptanceCriteria`，每条 requirement 必填 `id,text,source`，每个 AC 必填 `id,given,when,then`。
- `scenarios-generator`：
  - 输入 requirements index；输出 `02-analysis/<TICKET>/scenarios/<suite>.json` + `RTM.md`。
  - `scenario-suite.schema.json` 要求 `testSuite`，其下必填 `name,testCases`；case 必填 `id,name,priority,technique,status,testSteps,traceability`；状态枚举含 `ready/known-defect/undecided/unprobed/needs-verification`，仅 `ready`/`known-defect` 可进入自动化。
  - 数据占位符采用 `{{TEST_DATA:...}}`，未知期望值不得交给自动化。
- `automation-api` / `automation-ui`：
  - 输入 scenario JSON（UI 还需 validated page objects），输出 TypeScript + Playwright 测试项目与 `TRACEABILITY.json`（API 另有 `DEBUG_REPORT.md`）。
  - API 项目按产品一个项目，`src/` 放 typed clients、Zod schema、fixtures；UI 按 target 一个项目，要求 web-first assertions、禁止 `waitForTimeout`/条件断言/共享可变状态。
- `automation-compare`：输入 scenario JSON + 实现代码，输出 `COMPARISON_REPORT.md` 与 `GAPS.json`；衡量每步 action/input/expected 是否落到真实断言，报告 `step coverage`、`case coverage`、加权 `suite match`，低于 90% 回退给 automation skill 定向补生成；并重算 code-side RTM 与 scenario-side RTM 对比。规则见 `skills/automation-compare/SKILL.md`。
- `test-debugger`：两阶段执行契约：
  - 功能 pass：逐项分类 `test bug / product defect / environment / data / flakiness`；已知缺陷用 `test.fail()` 保留检查，不删除/弱化断言。
  - mutation pass：反转主要断言确认测试会失败，记录 mutation score；要求还原工作树、不要 mutate 已预期失败测试。
- `qa-critic`（agent，不是同名 Skill）：
  - 输入 ticket + stage + `rubrics/*.md`；输出 `_gates/<STAGE>.critic.json`（schema 必填 `ticket,stage,rubric,critic,independence,finishedAt,verdict,items,disagreements`），每个 disagreement 必填 finding/question/proposedDefault/evidence。
  - `qa-critic record` 会校验 rubric 项是否答全，并把 open disagreement 复制到 stage gate 的 `needsEngineer`。

## 4. 验证 / Harness / Eval

- **确定性门禁（核心强项）**：
  - `qa-gate` 子命令：`reqs`、`scenarios`、`code`、`manual`、`execution`、`report`、`schema`、`check-stage`、`check-pipeline`。`--write` 写入 gate 结果并追加 `gate` event。
  - `qa-pipeline set <TICKET> <STAGE> <status>` 只允许合法状态；标记 `passed` 前强制 `qa-gate check-stage --require-passed`，否则拒绝；维护 `_pipeline.json` 并校验 `pipeline.schema.json`。
  - `skill-lint`：frontmatter 名与目录一致、description 非空且 ≤1024 字符、SKILL.md 行数上限（400；有 references/ 时核心 200）、引用存在、代码围栏闭合、self-check 连续编号、共享约定不复制（指向 `qa-conventions`）。
  - `qa-build-agents --check`：检查 agent 源与构建产物同步；`githooks/pre-commit` 与 CI（`.github/workflows/ci.yml`）运行 `skill-lint` + `qa-build-agents`。
- **运行时 hooks**：
  - `qa-test-lint` 在每次写文件后标出 `.only`、`waitForTimeout`、状态范围、弱化断言。
  - `qa-stage-gate` 在阶段 agent 停止/会话停止时检查 gate file，不完整则最多退回 3 次。
  - 初始校验器与校验 schema 文件见 `bin/qa-gate`、`schemas/*.json`。
- **自检与质量度量**：
  - 每个 Skill 有 “Self-check before reporting completion”，gate file 的 `selfCheck` 要与条目一一对应；`check-stage` 检查机械 gate 存在与状态一致。
  - `metrics/catalog.json` 定义 29 项指标（如 escaped defects、DDP、flakiness、mutation score、stage cost、human edit rate 等），`bin/qa-metrics` + `qa_metric_values.py` 计算，`qa-event` 记录 `run/gate/mutation/triage/defect/decision/session/counts`。
- **Eval 缺口**：仓库快照没有 LLM eval 数据集或模型行为基准；CI 只做 lint/build，不运行生成式端到端评测。这里的“验证”主要是确定性文件/状态/指标门禁与 prompt 自检，不是模型输出准确率。

## 5. 工具与运行时集成

- 目标 IDE/Agent：**Claude Code + Cursor**；安装器同时支持 per-project 隔离与全局。
- hooks 注册：`hooks/register.py` 将 4 个 hook 写入 Claude `settings.json`（`PreToolUse`、`PostToolUse`、`SubagentStop`、`Stop` + 项目 `SessionStart`）及 Cursor `hooks.json`（`beforeShellExecution`、`beforeMCPExecution`、`postToolUse`、`subagentStop`、`stop`）。
- 集成边界：`qa-guard` 读取 profile 的 `INTEGRATIONS`，限制 shell/fetch/MCP 只能访问已声明系统与本地；`hooks/integrations.json` 登记系统 host/CLI/关键词，`prices.json` 估算模型成本。
- 脚本主要 Python 3 标准库，无 `package.json`；生成物是 Playwright/TypeScript 项目，要求 Node/Playwright；k6 等工具仅在对应 Skill 的运行时约定中出现。`qa-env.sh` 提供 profile 环境变量。GitHub CI 为 Python 3.12。

## 6. 用户点名 Skill 检查

精确存在（7 个）：
- `requirements-decomposer`：`skills/requirements-decomposer/SKILL.md`
- `scenarios-generator`：`skills/scenarios-generator/SKILL.md`（+3 个 references）
- `automation-api`：`skills/automation-api/SKILL.md`（+3 个 references）
- `automation-ui`：`skills/automation-ui/SKILL.md`
- `automation-compare`：`skills/automation-compare/SKILL.md`
- `test-debugger`：`skills/test-debugger/SKILL.md`
- `qa-critic`：**不是 `skills/qa-critic`**；对应 `agents/qa-critic.md`（stage agent）和 `skills/critic-review/SKILL.md`（Skill），`bin/qa-critic` 是记录/查询工具。

不存在（7 个精确路径）：`ai-test-generation`、`ai-qa-review`、`test-reliability`、`bug-reproduction`、`agentic-browser-testing`、`test-suite-curation`、`observability-driven-testing`。

## 7. 可借鉴点

1. **阶段 agent + gate file + pipeline 状态机**：`passed` 只能由机械 gate 验证后写入，避免 agent 自报完成。
2. **严格 JSON Schema + 稳定 ID 体系**：requirements/scenarios/AC 跨阶段可追踪；scenario 状态机明确区分“可自动化 / 已知缺陷 / 未决 / 未探测”。
3. **独立 critic 设计**：固定 rubric、模型独立性记录、每个 disagreement 必须带问题/默认建议/证据；只提问不直接改产物，适合人机协作边界。
4. **自动化对比闭环**：`automation-compare` 从代码侧重算 RTM，把“有步骤但无断言”作为主要漏洞，输出 `GAPS.json` 给生成阶段补丁。
5. **测试变异的双 pass 调试**：功能分类 + mutation check，防止“永远通过”的空断言测试。
6. **安装隔离与 integration guard**：per-project 安装不改全局，`qa-guard` 用 allowlist 约束外部系统访问。
7. **Skill 结构 lint**：控制 SKILL.md 体量、references 引用完整性、共享规则不复制，适合规模化维护。

## 8. 不能直接复制的内容（许可证限制）

- MIT：允许复制、修改、再分发与商业使用，但必须在所有副本/实质部分保留版权声明与许可声明（`LICENSE` 中 `Copyright (c) 2026 YevheniiaQA`），并按 MIT “AS IS” 无担保条款使用。
- 可以借鉴实现思路；若直接复制脚本、schema、SKILL 文本或 agent prompt，需要保留 MIT notice。代码中若引用第三方系统/工具，其自身许可仍需单独确认。

## 9. 缺失与限制

- 无 Git 历史；提交信息来自 API 快照。
- 未运行 `install.sh`、`skill-lint`、`qa-build-agents --check`、`qa-gate` 或 hooks；因此“通过/失败”未在本地复现，仅依据源码与 CI 配置做静态分析。
- 没有模型级 eval/benchmark 数据；`metrics/catalog.json` 中的指标依赖真实 workspace 事件与运行数据，快照本身没有生产级指标证据。
- `bin/` 下的脚本未做完整执行测试；仅核对了帮助信息/代码契约。
