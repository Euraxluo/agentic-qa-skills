# petrkindlmann/qa-skills 研究报告

- 仓库：https://github.com/petrkindlmann/qa-skills
- 本地快照：`agentic-qa-skills/research/sources/petrkindlmann__qa-skills`
- GitHub API 元数据：`agentic-qa-skills/research/raw/github-api/petrkindlmann__qa-skills.json`
- Main commit：`5087a3461d49da76b1e794d9b0bfbd23f38dc75b`（提交日期 `2026-11-16T14:53:15Z`；API `pushed_at=2026-11-16T14:53:19Z`；元数据：`agentic-qa-skills/research/raw/commits/petrkindlmann__qa-skills.json`）
- 下载方式：GitHub codeload main tarball
- 许可证：**MIT**，`Copyright (c) 2026 Petr Kindlmann`（`.../petrkindlmann__qa-skills/LICENSE`）

## 1. 目录结构

- `skills/`：**50 个 Skill**，按 10 类组织：Foundation(3)、Strategy(4)、Automation(8)、Specialized(7)、AI-augmented QA(6)、Infrastructure(5)、Metrics(3)、Process(8)、Production/observability(3)、Knowledge/migration(3)。
- 每个 Skill：`skills/<name>/SKILL.md` + 可选 `references/*.md`；无嵌套子 Skill。
- `evals/`：50 个 `<skill>-evals.json`，共 **526 条 case**（每条 spec 9–19 条）。
- `scripts/`：`validate_skills.py`、`run_evals.py`、`judge_evals.py`、`eval_patterns.py`、`skill_format.py`、`agent-result-gate.mjs`、`qa.mjs` 等。
- `tools/qa/`：本地 QA runner 模块（`config/discover/results/report/browser-check/run/route/privacy`）；`tools/REGISTRY.md` 是工具与 MCP 可用性登记表。
- `docs/`：`QA-RUNNER.md`、`V3-DESIGN.md`、`SKILL_TEMPLATE.md`、大量 dated evidence/stress-test/real-project 报告；`tests/`：504 个文件（examples/browser/qa/workflows）；`.github/workflows/validate-skills.yml`；`skills_index.json`；`agents/openai.yaml`；`.agents/qa-project-context.md`（项目上下文模板）。

## 2. Skill / Agent 组织方式

- 单层 `skills/<name>/SKILL.md` + `references/`；`SKILL.md` 统一要求 “Discovery Questions / Core Principles / Anti-Patterns / Done When / Related Skills” 等章节（`scripts/validate_skills.py` 检查，`qa-do`、`qa-start` 有豁免）。
- 依赖 **`.agents/qa-project-context.md`** 作为全局上下文：每个 Skill 首先读取，避免重复问项目栈/runner/风险图/ flaky 区。
- 通过 “Related Skills” 和 anti-trigger（“Not for: ... → use X”）做路由；`qa-do` 是最后兜底路由器，`qa-project-context` 是通用前置。
- 无自研多阶段 subagent 目录；`agents/openai.yaml` 只是仓库级 OpenAI 元数据。Playwright 项目可选使用 Playwright Test Agents（planner/generator/healer，`init-agents --loop=claude`）或 Playwright MCP，见 `ai-test-generation`、`agentic-browser-testing` 的 Discovery Questions 与 references。

## 3. 输入 / 输出契约

- 输入：自然语言目标 + 项目代码/测试/CI 历史/PRD/OpenAPI/PR/bug report/telemetry 等；具体在各自的 Quick Route、Discovery Questions、`references/` 中描述。
- 输出不是统一 schema，而是**每 Skill 的 Done When + Verification 证据契约**。代表性：
  - `ai-test-generation`：强制 7 步流水线，必须产出 7 类中间物：requirements document、risk & invariants、coverage matrix、scenario set、oracle definitions、test code、review notes（KEEP/MODIFY/REJECT/DEFER）；测试需 traceability comments；`Verification` 要求 typecheck + grep selectors/endpoints + 运行 + 针对 bug 的 `distinguishes` 检查。
  - `ai-qa-review`：按 6 个 smell bucket（Readability/Reliability/Diagnostic/Design/AI-Generated/Coverage）审查，输出逐文件 finding（含 severity、smell 名、行号、为什么、怎么修）；`Verification` 要求真实运行 3 次、记录 per-test timing，AI 生成套件需 mutation score。
  - `test-reliability`：输出可观测修复记录（原 locator、候选、confidence、证据、approval path、rollback、screencast）；selector stability score；quarantine 生命周期要求 ticket + ≤14 天 expiry。
  - `bug-reproduction`：输出最小可复现步骤 + deterministic repro（冻结时间/RNG/网络）+ `git bisect` 引入提交 + 先红后绿回归测试 + 7 要素 ticket evidence block；`scripts/regression-check.mjs` 可机械判定 base/candidate。
  - `agentic-browser-testing`：输出自然语言 goal、**显式 success oracle**（具体 URL/文本 + forbidden negative state）、adapter activity record、`gate-result.json`；`scripts/agent-result-gate.mjs` 独立执行项目自有 oracle，模型自报的 `{"passed": true}` 不能通过。
  - `test-suite-curation`：输出 coverage fingerprint、AST+coverage 聚类、CI 历史挖掘、逐测试 audit record（category/superseded_by/coverage_delta/approver+SHA+date/restore path）、quarantine 与 smoke/core/extended tier；删除前必须 mutation 确认 + 人工签署 + 观察窗口。
  - `observability-driven-testing`：输出 trace-based assertions、production error → test 清单、Gap-Score/error-rate 矩阵；`Done When` 要求 top-20 traffic endpoint 有 span、至少一条关键旅程 trace 断言、semantic-conventions 精确 pin、发布后复盘记录。
- QA runner（`scripts/qa.mjs`）输出：`report.html`、`result.json`、`plan.json`、`agent-handoff.md`、`minimal.log`、`verbose.log`、每检查证据；退出码 0=通过、1=失败、2=blocked/incomplete。见 `docs/QA-RUNNER.md`。

## 4. 验证 / Harness / Eval

- **结构验证**（`scripts/validate_skills.py`）：
  - 每个 Skill：SKILL.md 存在、YAML frontmatter 合法、name 与目录一致、description 非空、MIT license、author/version/category 元数据、`MAX_LINES=650`、必需章节、references 存在且无 orphan、Related Skills 真实存在。
  - 每个 eval spec：合法且至少 `MIN_EVALS=8` 条 case；`skills_index.json`/README 计数同步。
- **行为/内容评测**（`scripts/run_evals.py`、`judge_evals.py`、`eval_patterns.py`）：
  - `--static`（默认、CI-safe、无模型）：对 SKILL.md + references 文本做 pattern 覆盖检查；CI 以 `--min-pass-rate 90` 运行。**这是词面内容覆盖，不是 agent 成功率**。
  - `--baseline` / `--live`：通过 `claude -p` 在空目录、禁用自动上下文/工具下做 response-only eval，与 case 的 `expected_patterns`/`anti_patterns` 比对；模型/语义条件交由 judge。
  - `judge_evals.py`：对 semantic criteria 调用 judge；每个 “yes” 必须带能在原文找到的逐字 quote，找不到即 `unverified` 而非通过；`--from-results` 可判 live/baseline 输出。
  - 50 个 eval spec / 526 case 可追踪；`docs/EVAL-JUDGE-2026-10-21.md` 记录 judge 修复/复核及限制（一次运行、同模型家族、semantic anti-pattern 的上下文偏差）。
- **可执行回归证据**：
  - `scripts/agent-result-gate.mjs`：`schemaVersion 1`，绑定 `runId/target/buildId`、`maxSteps`、项目 oracle 命令与 `requiredChecks`；自己执行 oracle 并读 JSON 证据，超时/信号/启动错误/forcedSettlement 都是 blocked/fail，不采信模型 prose。
  - `tests/workflows/` 与 CI 的 `test:workflow-controls` / `run-matrix` 对“健康控制 + 故意破坏变体”进行检测器自测；CI 还包含 `executable-recipes`（`npm test`、`test:browser`、`test:qa`）与 `application-workflows`。
  - `bug-reproduction/scripts/regression-check.mjs`（随 Skill 提供）和 `regressionEvidence` 做 base/candidate worktree 判定；`VERSIONS.md` 记录 v3.6.1 在 250 个真实 fix commit 上的试验结果（226 红→绿，其余分类）。
- 证据文档非常充分：`docs/EVAL-JUDGE-2026-10-21.md`、`docs/REAL-PROJECT-RUNS-2026-11-16.md`、`docs/STRESS-TEST-2026-10-20.md`、`docs/evidence/`。但这些都是历史快照，非本次重新执行。

## 5. 工具与运行时集成

- 分发：Agent Skills 标准，面向 Claude Code、Codex、Cursor、Gemini CLI、VS Code 等；`npx skills add petrkindlmann/qa-skills`（README）。
- `tools/REGISTRY.md` 登记测试框架、报告工具（Allure/ReportPortal/CTRF/JUnit）、CI（GitHub/GitLab/CircleCI）、MCP（GitHub/Atlassian/Linear/Grafana）及可用性；每个 Skill 的 `references/` 给出具体 recipe。
- 本地 QA runner：`node scripts/qa.mjs plan|run|init`，Node ≥24（`package.json`）；自动发现 `package.json` 的 `scripts.test`，支持显式 `qa.config.json`、`--url/--ready-selector` 浏览器检查、budget/timeout、redacted logs；报告解释器支持 TAP、Playwright JSON、JUnit XML、CTRF JSON，`exit-code` 无法解释结果时保持 incomplete。
- 浏览器：Playwright 1.62/1.56+ agents、Playwright MCP、可选 axe-core；`playwright init-agents` 生成 planner/generator/healer；agentic 浏览器使用 accessibility tree-first，trace/screencast 作为证据。
- 运行时不调用模型：`qa.mjs` 只执行项目命令与 oracle，host agent 负责读 Skill 和授权修复；`init --wire-agent` 只向项目 `AGENTS.md` 注入有界流程，不安装后台服务。

## 6. 用户点名 Skill 检查

**精确存在的 7 个（本仓库是点名高级 Skill 的主要来源）：**
- `ai-test-generation` → `skills/ai-test-generation/SKILL.md`（+ `references/prompt-patterns.md`）
- `ai-qa-review` → `skills/ai-qa-review/SKILL.md`（+ `references/mutation-testing.md`, `smell-examples.md`, `testability-refactors.md`）
- `test-reliability` → `skills/test-reliability/SKILL.md`（+ `references/flaky-test-runbook.md`）
- `bug-reproduction` → `skills/bug-reproduction/SKILL.md`（+ 5 references + `scripts/regression-check.mjs`）
- `agentic-browser-testing` → `skills/agentic-browser-testing/SKILL.md`（+ 3 references）
- `test-suite-curation` → `skills/test-suite-curation/SKILL.md`（+ 7 references）
- `observability-driven-testing` → `skills/observability-driven-testing/SKILL.md`（+ 2 references）

不存在的 7 个精确路径：`requirements-decomposer`、`scenarios-generator`、`automation-api`、`automation-ui`、`automation-compare`、`test-debugger`、`qa-critic`。相近替代：`playwright-automation`、`ai-bug-triage`、`test-strategy`、`test-planning`、`qa-do`、`qa-project-context`。

## 7. 可借鉴点

1. **Skill 质量工程**：固定章节（Discovery/Core Principles/Anti-Patterns/Done When/Related Skills）、行数上限、references 非 orphan、Related Skills 实体解析、index 自动生成校验。
2. **分层评测契约**：static（内容覆盖）→ baseline/live（模型输出）→ judge（带 quote 验证）→ 可执行 oracle gate → workflow 控制组；明确“静态通过 ≠ 行为通过”。
3. **独立 oracle gate**：`agent-result-gate.mjs` 强制 typed evidence、runId/target/buildId 绑定、项目执行 oracle、步骤预算、失败/blocked 非零退出；适合我们做 agentic 验收。
4. **红→绿回归证据**：`regression-check.mjs` 与 revert-to-verify 流程，能把“生成测试确实抓到 bug”自动化成可检验结论。
5. **详细 Done When + Verification**：每个 Skill 的完成标准可被第三方复核（而非“看起来完成”）。
6. **覆盖等价陷阱**：`test-suite-curation` 明确 coverage equality ≠ assertion equality，必须 mutation testing/fault injection 才能删测试；这是测试精简场景的重要约束。
7. **QA runner 的证据分层**：支持多报告格式、不可解释输出保持 incomplete、区分 blocked/incomplete/passed。

## 8. 不能直接复制的内容（许可证限制）

- MIT：可复制/修改/再分发/商业使用，但须在每个副本或实质部分保留版权与许可声明（`Copyright (c) 2026 Petr Kindlmann`）。
- 文档中引用的第三方工具、产品名、协议/标准和外部链接（如 Playwright、Stryker、mutmut、Tracetest、Grafana 等）不因本仓库 MIT 而改变其自身许可/商标；使用其配置或命令时独立确认。
- 若直接复制脚本/测试/evidence 文档到其它仓库，保留 MIT notice；`VERSIONS.md`/`docs/evidence/` 的历史数据不是本次新验证结果，不应作为我们项目的实测声明。

## 9. 缺失与限制

- 无 Git 历史；提交信息来自 API 快照。
- 未运行 `validate_skills.py`、`run_evals.py`、`judge_evals.py`、`npm test`、`agent-result-gate` 或 `regression-check`；本次仅静态读取源码与配置，不能声称其测试通过。
- `README.md` 与 `VERSIONS.md` 中记录了大量真实项目试验，但属于仓库作者自报的历史证据；快照内未见对应的原始全部外部仓库数据，因此仅作参考、不作独立复现结论。
- 50 个 Skill 的完整语义内容未逐行审完；重点审阅了用户点名 7 个 Skill 的契约、验证与许可。
