# ramiro-sian/qa-agent-skills 研究报告

- 仓库：https://github.com/ramiro-sian/qa-agent-skills
- 本地快照：`agentic-qa-skills/research/sources/ramiro-sian__qa-agent-skills`
- GitHub API 元数据：`agentic-qa-skills/research/raw/github-api/ramiro-sian__qa-agent-skills.json`
- Main commit：`d1231a1019bda060f8c4fd0f4143979654156593`（提交日期 `2026-10-28T01:10:25Z`；API `pushed_at=2026-10-28T03:42:09Z`；元数据：`agentic-qa-skills/research/raw/commits/ramiro-sian__qa-agent-skills.json`）
- 下载方式：GitHub codeload main tarball
- 许可证：**MIT**，`Copyright (c) 2026 Ramiro Antonio Sian Buenafe`（`.../ramiro-sian__qa-agent-skills/LICENSE`）

## 1. 目录结构

- `.claude/skills/`：**3 个 Skill**
  - `gherkin-scenario-designer/SKILL.md` + `references/gherkin-style-guide.md`
  - `playwright-bdd-implementer/SKILL.md` + `references/playwright-conventions.md`
  - `failure-triage/SKILL.md`
- 示例工程/输入：`requirements/REQ-001-login.md`、`REQ-002-cart.md`；`features/login.feature`、`cart.feature`；`tests/login.spec.ts`、`cart.spec.ts`、`tests/pages/*`、`tests/fixtures.ts`；`demo-app/`（SUT）。
- 验证/脚本：`scripts/validate.mjs`（harness）、`scripts/triage.mjs`、`scripts/serve.mjs`；`docs/harness-rules.md`、`docs/defect-template.md`；`playwright.config.ts`；`.github/workflows/qa.yml`；`CLAUDE.md`；`package.json`。

## 2. Skill / Agent 组织方式

- 三个 Claude Code Skill 串行分工：`gherkin-scenario-designer`（需求→Gherkin）→ `playwright-bdd-implementer`（Gherkin→Playwright TS）→ `failure-triage`（失败分类与缺陷草稿）。
- 没有自定义 subagent；由会话主 agent 按 Skill 指令执行，强制读现有 page objects/fixtures 后实现。
- 每条 Skill 含明确 Guardrails：
  - 不得为了通过测试而改需求或 feature；
  - 不得使用 `page.waitForTimeout`、`test.only`、`force: true`；
  - 不得弱化断言；不得在未复跑通过前标记 flaky；
  - 测试失败先分类为 product defect/test defect/environment/flaky。

## 3. 输入 / 输出契约

- 输入：`requirements/REQ-###-*.md`，每条含编号 AC（`AC-###.#`）与 Test data。样例见 `requirements/REQ-001-login.md`。
- 输出 1：`features/*.feature`，tag 契约严格：
  - Feature 恰好一个 `@REQ-###`；
  - 每个 Scenario 恰好一个 `@smoke` 或 `@regression`，且至少一个 `@AC-###.#`；
  - step 是业务语言，不包含 click/button/selector/wait 等 UI 机制；
  - 每 Scenario ≤8 steps；Outline 的 Examples 覆盖所有占位符。
- 输出 2：`tests/*.spec.ts` 的 traceability 契约：
  - `test.describe('Feature: <Feature name>', { tag: '@REQ-###' })`；
  - scenario 名称对应 `test('<Scenario name>', ...)`；Outline 用 `${row.case}`；
  - Background → `test.beforeEach` 内 `test.step`；每个 Gherkin step 对应一个同字面 `test.step('<Keyword> <text>')`，顺序一致。
- 输出 3：`reports/validation.json`（harness 汇总 + issues）；`reports/triage.md`（失败 triage 表：scenario/requirement/criteria/failing step/first-pass hint/error/location）。
- `failure-triage` 输出：按 Product defect / Test defect / Environment / Flaky 分类，每行证据与下一步，附 `docs/defect-template.md` 缺陷草稿。

## 4. 验证 / Harness / Eval

- `scripts/validate.mjs` 是**零依赖确定性 harness**，规则在 `docs/harness-rules.md`：
  - R1：requirement 有 `REQ-###` id；
  - F1 well-formed Gherkin；F2 feature 有且仅有一个存在对应需求文件的 `@REQ`；F3 Scenario 名唯一；F4 恰好一个 priority tag；F5 `@AC-###.#` 属于该需求；F6 同时有 When/Then；F7 ≤8 steps；F8 禁止 UI mechanics（click/button/selector/wait 等）；F9 Outline Examples 绑定全部占位符；
  - C1 每个 AC 至少被一个 Scenario 覆盖；
  - T1 feature/scenario 在 tests 有对应 Playwright test；T2 `test.step` 标题逐字、按序镜像 Gherkin steps；T3 禁止无 scenario 的 orphan tests。
- 输出 `reports/validation.json` 让 agent 读自检；非零退出码失败。
- CI：`.github/workflows/qa.yml` 先跑 harness，再 matrix `smoke`/`regression` 跑 Playwright；失败时运行 `npm run triage` 并把 `reports/triage.md` 写入 job summary；上传 validation/playwright artifacts。
- 局限：没有针对 harness 自身的单测、没有 LLM 输出 eval、没有 schema 之外的模糊匹配；T2 依赖源码字面量解析（正则在 TS 源上匹配 `test.step` 字符串），对动态拼接步骤不可见。

## 5. 工具与运行时集成

- 运行环境：Node.js ≥20（`package.json`），Playwright 1.63、TypeScript 5.8、`@playwright/test`。
- `playwright.config.ts`：`testDir: ./tests`、`baseURL: http://localhost:${PORT:-4173}`、`webServer.command = node scripts/serve.mjs`（demo app 自动启动）；reporter list + html + json（`reports/results.json`）；trace retain-on-failure、screenshot only-on-failure。
- Skills 放在 `.claude/skills/`，Claude Code 自动加载；`CLAUDE.md` 给项目级规则。
- `npm run validate`、`npm run triage` 是核心集成入口；未发现 MCP/其他 agent runtime 适配。

## 6. 用户点名 Skill 检查

14 个点名精确路径：**全部不存在**。无 `requirements-decomposer`、`scenarios-generator`、`automation-api`、`automation-ui`、`automation-compare`、`test-debugger`、`qa-critic`、`ai-test-generation`、`ai-qa-review`、`test-reliability`、`bug-reproduction`、`agentic-browser-testing`、`test-suite-curation`、`observability-driven-testing` 目录或同名 Skill。

相近功能：`gherkin-scenario-designer` 对应场景生成；`playwright-bdd-implementer` 对应 BDD→Playwright 自动化（不是通用 automation-api/ui/compare）；`failure-triage` 对应失败分类（不是 test-debugger/qa-critic）。

## 7. 可借鉴点

1. **极小但可执行的 harness 范式**：R1/F1-F9/C1/T1-T3 每条规则可解释、可定位 file:line，0 依赖、无模型调用。
2. **Gherkin ↔ test.step 逐字镜像**：把 traceability 作为确定性检查，而不是靠约定。
3. **输入源保护 guardrail**：禁止改需求/feature 使测试变绿，防止 agent 绕过 oracle。
4. **AC 覆盖率门禁**：C1 强制每个 acceptance criterion 有 scenario；适合做我们的“需求覆盖检查”。
5. **Triage 表与 CI summary 联动**：失败步骤直接映射需求/AC，第一遍 hint 只做提示不做裁决。
6. **最小可复现 demo + Playwright 自启 server**：降低运行门槛，便于课程/演示/CI 复现。

## 8. 不能直接复制的内容（许可证限制）

- MIT：允许复制、修改、再分发、商业使用；必须在副本/实质部分保留版权声明与许可声明（`Copyright (c) 2026 Ramiro Antonio Sian Buenafe`）。
- `demo-app/` 与样例 requirements/features 是演示内容；复制时一并保留 MIT notice。
- 本仓库 README/requirements 中的产品文案、测试数据是示例，不代表真实业务数据；直接复用需替换为自己的领域内容。

## 9. 缺失与限制

- 无 Git 历史；提交信息来自 API 快照。
- 未执行 `npm install`、`npm run check` 或 `validate.mjs`；没有本地测试结果。
- 没有 LLM eval 数据集；README 的 Roadmap 明确 `LLM-output evaluation suite for testing AI features` 尚未实现。
- 仅有 2 个示例需求/feature，覆盖面小；没有 agent subagents、缺陷跟踪集成或 TMS 集成实现。
