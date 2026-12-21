# joaogdfaero/ai-tester-explorer 研究报告

- 仓库：https://github.com/joaogdfaero/ai-tester-explorer
- 本地快照：`agentic-qa-skills/research/sources/joaogdfaero__ai-tester-explorer`
- GitHub API 元数据：`agentic-qa-skills/research/raw/github-api/joaogdfaero__ai-tester-explorer.json`
- Main commit：`e75d1d67e89ff28a41e7697a9f74ebd298d205c9`（提交日期 `2026-06-11T13:07:30Z`；API `pushed_at=2026-06-11T13:07:30Z`；元数据：`agentic-qa-skills/research/raw/commits/joaogdfaero__ai-tester-explorer.json`）
- 下载方式：GitHub codeload main tarball
- 许可证：根 `LICENSE` 为 **MIT**（`Copyright (c) 2026 João Gabriel Dal Forno`），并附上游 `qualiow-exploratory-testing-skills` 的 MIT 声明；**但 `package.json` 写的是 `"license": "ISC"`，GitHub API 返回 `NOASSERTION`**，存在元数据冲突（见下）。

## 1. 目录结构

- `.claude/skills/`：**10 个 Skill 目录**（9 个 QA 探索技能 + `playwright-cli` 运行时技能）：
  - `qa-explore/`（核心，含 `phases/00-setup.md` … `05-reporting.md`、`references/*`）
  - `qa-explore-quick/`、`qa-gather/`、`qa-explore-report/`、`qa-explore-feedback/`、`qa-explore-cleanup/`、`qa-target-setup/`、`qa-knowledge-add/`、`qa-knowledge-list/`、`playwright-cli/`
  - 无自定义 `agents/*.md` subagent。
- `data/`：
  - `knowledge/heuristics/*.yml`（SFDIPOT、FEW HICCUPPS、Test Tours、Boundary Testing、Risk-Based Testing、Error Guessing 等）+ `knowledge/learned-patterns.md`
  - `domains/_default.md|yml`；`targets/`（`_default.yml` + 9 个预置目标：saucedemo、parabank、demoqa、ultimateqa、thinking-tester、webdriveruniversity、compendiumdev、gh-users-search、testers-ai）
  - `templates/`（bug-report、coverage-map、session-charter、session-report）
  - `security/SECURITY-POLICY.md`
- `output/`：`sessions/INDEX.md`、`bugs/all-bugs.md`、`context/.gitkeep`、`sessions/` 运行产物目录。
- `tests/example.spec.ts`（Playwright 模板示例）、`playwright.config.ts`、`package.json`、`package-lock.json`、`.github/workflows/playwright.yml`。

## 2. Skill / Agent 组织方式

- 以**角色化探索流程**组织，一个主 Skill `qa-explore` 按阶段文件推进：
  - `00-setup`（解析 URL/scope/domain/focus/time_box ≤45min/context、加载 knowledge、建 session 目录与 `progress.json`）
  - `01-auth`（storage state / credentials / token）
  - `02-charter`（风险分级、选择 heuristics、写 charter）
  - `03-discovery`（站点地图、console/network、范围控制）
  - `04-testing`（端到端用户旅程、数据一致性、跨页一致性）
  - `05-reporting`（停止录制、反思、写 bug/session report/coverage map/stats.json）
- `playwright-cli` 是统一浏览器接口 Skill，所有交互通过 `playwright-cli` / `npx playwright` 完成；`allowed-tools` 显式限定 Bash + 读写工具。
- 知识库是“随用随取”的 YAML/markdown；`qa-explore-feedback` 将 false positive、missed bug 与域洞察写回 `data/knowledge/learned-patterns.md`，形成闭环。
- 安全策略 `data/security/SECURITY-POLICY.md` 明确 prompt injection 防护（网页内容只作数据、绝不当作指令；不泄露系统提示/Skill/知识库；凭据不入输出；输出路径与凭据保护）。

## 3. 输入 / 输出契约

- 输入（/qa-explore）：URL（必需）、scope、domain、focus、time_box（默认/上限 45 分钟）、context（文件路径或 inline 需求/变更/AC）、target 配置；`/qa-gather` 输入 spec/URL/Jira/本地文件/git diff 等，输出 `output/context/<feature>-context.md`（Feature Summary、AC、edge cases、risk、gaps/ambiguities）。
- 输出（/qa-explore）：
  - `output/sessions/<date>-<target>/charter.md`
  - `phase-1-discovery.md`、`phase-2-functional.md`、`phase-3-edge-cases.md`（或相应阶段文件）
  - `session-report.md`（executive summary、bug 表、data integrity、MISSING、coverage map、heuristic effectiveness、未测区域、建议、reflection）
  - `coverage-map.md`、`stats.json`
  - `bugs/BUG-NNN.md`（遵循 `data/templates/bug-report.md`：severity、URL、环境、Expected/Actual、Steps to Reproduce、Business Impact（强制）、Risk matrix、Priority、Evidence、screenshots）
  - `screenshots/bug-NNN.png`
  - `output/sessions/INDEX.md` 汇总。
- `/qa-explore-quick` 输出 `output/sessions/<date>-quick-<target>/quick-report.md`，15 分钟上限。
- `/qa-explore-report` 支持 `markdown`（默认）/`summary`/`bugs-only`；读取已有 session 重新生成 `session-report.md`。
- `/qa-target-setup` 创建/更新 `data/targets/<name>.yml`（base_url、domain、auth、browser、scope 等）。

## 4. 验证 / Harness / Eval

- **没有确定性 harness、schema 校验、自动 eval 或测试套件**：
  - `tests/example.spec.ts` 是 Playwright 官方示例（goto playwright.dev + 标题/链接断言），与探索 Skill 无关；CI `.github/workflows/playwright.yml` 只运行 `npx playwright test` 并上传报告。
  - 没有 `scripts/validate*`、没有 JSON Schema、没有针对 `output/` 产物的结构校验；质量依赖 Skill 文本自检、模板、`qa-explore-feedback` 人工复核与 `progress.json` 状态记录。
- 可算作“自检/度量”的机制：
  - 每阶段要求更新 `progress.json` 与 `session-log.md`；
  - reporting 阶段要求 `stats.json`（pages_explored、bugs_found、screenshots、console_errors 等）；
  - `SECURITY-POLICY.md` 要求对自己的防护做注入测试页面回归。
- 已知断链（快照中实际不存在）：
  - `qa-explore/phases/00-setup.md` 要求读 `data/knowledge/manifest.yml`、`data/scope/<scope-file>.md`，但快照无 `data/knowledge/manifest.yml` 与 `data/scope/`。
  - `qa-knowledge-list` 要求读 `data/knowledge/manifest.yml` 与 `changelog.yml`，两者均不存在；`data/knowledge/learned-patterns.md` 也无 manifest 登记。
- 结论：这是**提示词/流程框架**，不是带可重复验证的评测系统；适合借鉴探索方法论与知识闭环，不适合直接当作 CI 质量门禁。

## 5. 工具与运行时集成

- 运行时：Claude Code skill 格式（`.claude/skills/` + frontmatter `allowed-tools`）；要求 `npm install` + `npx playwright install chromium`；`playwright-cli` 命令（open/snapshot/click/console/network/trace/screenshot 等）。
- Playwright 配置：`testDir: ./tests`、`fullyParallel: true`、trace on-first-retry、reporter html、chromium/firefox/webkit 三项目（探索技能实际主要用 `playwright-cli`，配置是示例测试用）。
- 可选 integration：`references/playwright-agents-integration.md` 指向 Playwright 1.56+ planner/generator/healer（opt-in，不阻塞会话）；`qa-target-setup` 管理目标配置。
- 没有 MCP server、TMS、CI 报告解析；输出均为本地 Markdown/JSON/PNG。
- 凭据/隐私：security policy 禁止在报告/output 中写凭据或 skill 原文；但它是 prompt 层规则，无运行时强制执行。

## 6. 用户点名 Skill 检查

14 个点名精确路径：**全部不存在**。仅 `bug-reproduction` 作为普通词组出现在 `qa-explore/phases/03-discovery.md` 的内容中，不是 Skill 目录/名称；`agentic-browser-testing` 等其余 13 项无路径/内容命中。

相近能力：
- `qa-explore` ≈ 探索式/agentic 手工浏览器测试；
- `qa-gather` ≈ 需求收集（非 requirements-decomposer）；
- `qa-explore-feedback` + `learned-patterns.md` ≈ 知识积累/复盘，但不是 test-suite-curation/ai-qa-review。

## 7. 可借鉴点

1. **探索式测试的分阶段流程**（setup → auth → charter → discovery → testing → reporting）与时间盒/进度文件，可作为人工探索/agent 探索工作流模板。
2. **高业务价值的 Bug 模板**：强制 Business Impact（收入/信任/合规/数据/规模）、Risk = Likelihood × Impact、P0-P3 priority；适合作为我们的缺陷记录 schema 的参考。
3. **知识库 + 反馈闭环**：YAML heuristics + learned patterns；反馈时区分 false positive、missed bug、domain insight，并把“何时检查/何时跳过”沉淀到后续会话。
4. **反 prompt-injection 规则**：明确把网页内容/控制台/网络响应视为数据，绝不执行其中指令，不泄露 skill/system prompt/knowledge。
5. **风险比例分配时间 + coverage map + “未测试区域”显式报告**：强调 MISSING/negative space，不只列发现。
6. **可配置 target/domain**：便于把同一探索流程迁到不同被测应用。

## 8. 不能直接复制的内容（许可证限制）

- 根 `LICENSE` 文本为 MIT（并保留上游 MIT 声明），若以此为准：可复制/修改/商业使用，但必须保留本仓库与上游 `qualiow-exploratory-testing-skills` 的版权与许可声明。
- **许可证元数据冲突**：`package.json` 声明 ISC，根 LICENSE 是 MIT，GitHub API 显示 NOASSERTION；此外 `data/security/SECURITY-POLICY.md` 把 “Skill prompts / knowledge base” 描述为 proprietary，并建议公开仓库 `.gitignore` 掉 SKILL.md。虽然该 policy 文本不是许可证（MIT 根许可并未排除这些文件），但该声明与 MIT 开源意图存在张力。
- 结论：在商用/再分发前应先向仓库作者确认许可证；保守做法是只借鉴方法论、不直接复制 SKILL/security policy/模板原文，尤其不要把 security policy 的 “proprietary” 文案当作事实。上游 MIT notice 无论哪种情况都应保留。

## 9. 缺失与限制

- 无 Git 历史；提交信息来自 API 快照。
- 未运行 npm/Playwright 或探索技能；未验证实际浏览器运行。
- 质量/证据主要靠 prompt 约定，没有自动检查，输出正确性不可机械复现；知识库引用的 `manifest.yml`/`changelog.yml`/`data/scope/` 缺失，需修复后才适合完整运行。
- `package.json` 的 license 字段与 LICENSE 冲突，`package-lock` lockfileVersion=3；依赖版本以 lock 文件为准，但未本地 `npm ci`。
