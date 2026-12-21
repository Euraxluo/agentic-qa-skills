# Agentic QA Skills 公开参考仓库分析

- 生成时间：`2026-12-21T03:20:26Z`
- 分析范围：用户点名的 6 个公开 GitHub 仓库，只下载/阅读，不修改任何仓库核心实现。
- 工作区：`/Users/echo/Library/Application Support/alma/workspaces/default`
- 研究目录：`agentic-qa-skills/research/`
- 结构化清单：`agentic-qa-skills/research/manifest.json`
- 逐仓库报告：`agentic-qa-skills/research/reports/`

## 1. 结论摘要

1. **6 个仓库全部可访问**，均成功下载 main 分支快照并保存元数据；**0 个仓库不可访问**。GitHub API 对六个仓库均返回 HTTP 200。初始 `git clone` 遇到网络 `sideband` 断开，改用 GitHub codeload tarball，全部成功。
2. **点名 Skill 分成两组，恰好互补**：
   - `YevheniiaQA/qa-agent-toolkit` 精确拥有管线核心 6 个 Skill：`requirements-decomposer`、`scenarios-generator`、`automation-api`、`automation-ui`、`automation-compare`、`test-debugger`；`qa-critic` 是其 **agent + critic-review Skill + bin/qa-critic 工具**，不是 `skills/qa-critic/` 目录。
   - `petrkindlmann/qa-skills` 精确拥有另外 7 个 AI/生产向 Skill：`ai-test-generation`、`ai-qa-review`、`test-reliability`、`bug-reproduction`、`agentic-browser-testing`、`test-suite-curation`、`observability-driven-testing`。
   - 其余 4 个仓库对 14 个点名项没有精确同名 Skill；`naodeng/awesome-qa-skills` 只有 `ai-test-generation-*` 相近族和 `requirement-to-test` 工作流；`joaogdfaero/ai-tester-explorer` 仅在正文出现 “bug-reproduction” 词组。
3. **许可证差异是最大的复用约束**：
   - **禁止当作普通开源直接复制**：`naodeng/awesome-qa-skills` 为 **PolyForm Noncommercial 1.0.0**（不可商用/直接复制进商业产品）。
   - 可复制但须保留 notice：`YevheniiaQA/qa-agent-toolkit`、`petrkindlmann/qa-skills`、`ramiro-sian/qa-agent-skills` 均为 MIT。
   - `joaogdfaero/ai-tester-explorer` 元数据冲突：根 LICENSE=MIT（含上游 MIT notice），`package.json`=ISC，GitHub API=NOASSERTION；复用前应先澄清。
   - `anthropics/skills` **无根 LICENSE**；18/19 Skill 目录为 Apache 2.0，`skills/doc-coauthoring/` 无许可文件；`THIRD_PARTY_NOTICES.md` 含 **GPL-3.0（FFmpeg）**、BSD-2、HPND、SIL OFL 字体等第三方条款。
4. **验证/评测成熟度排序（针对 QA Skill 工程，而非通用软件）**：
   - `petrkindlmann/qa-skills`：最完整（结构 validator + 50 eval spec/526 case + static/live/baseline/judge + 独立 oracle gate + 可执行回归测试 + 真实项目证据记录）。
   - `YevheniiaQA/qa-agent-toolkit`：最强确定性门禁与阶段/状态治理（6 个 JSON Schema、`qa-gate`、`qa-pipeline`、critic rubric、hooks、阶段 agent 隔离），但缺 LLM eval 数据集。
   - `naodeng/awesome-qa-skills`：规模最大、静态治理最强（614 Skill，全部有 eval.yaml），但行为评测依赖外部 `skill-up` 且可跳过；许可证不可商用。
   - `ramiro-sian/qa-agent-skills`：小而精的单 harness（Gherkin↔test.step 逐字追踪），无 LLM eval。
   - `anthropics/skills`：QA 直接相关只有 `webapp-testing`（无 harness）；通用 `skill-creator` 提供很好的描述触发/benchmark 工具链。
   - `joaogdfaero/ai-tester-explorer`：探索式测试流程与知识库/缺陷模板丰富，但**没有确定性 harness/eval**，且内部有断链引用。
5. **对我们最有价值的组合**：用 `YevheniiaQA` 的“阶段 agent + gate file + pipeline 状态机 + JSON Schema + 独立 critic”做骨架；用 `petrkindlmann` 的“Skill 结构规范 + 分层 eval + 独立 oracle gate + Done When/Verification + red→green 回归证据”做质量层；用 `ramiro-sian` 的“最小确定性 harness 规则”做低成本模板；用 `joaogdfaero` 的探索阶段/缺陷业务影响模板/反注入规则做体验层。

## 2. 访问与快照方法

| 项目 | 仓库 URL | 可访问 | 本地快照路径 | Main commit (UTC) | 下载方式 |
| --- | --- | --- | --- | --- | --- |
| awesome-qa-skills | https://github.com/naodeng/awesome-qa-skills | 是（API 200） | `agentic-qa-skills/research/sources/naodeng__awesome-qa-skills` | `3a724fb` / 2026-12-19T12:42:17Z | codeload main tar.gz |
| qa-agent-toolkit | https://github.com/YevheniiaQA/qa-agent-toolkit | 是（API 200） | `agentic-qa-skills/research/sources/YevheniiaQA__qa-agent-toolkit` | `929e79f` / 2026-11-13T16:31:10Z | codeload main tar.gz |
| qa-skills | https://github.com/petrkindlmann/qa-skills | 是（API 200） | `agentic-qa-skills/research/sources/petrkindlmann__qa-skills` | `5087a34` / 2026-11-16T14:53:15Z | codeload main tar.gz |
| qa-agent-skills | https://github.com/ramiro-sian/qa-agent-skills | 是（API 200） | `agentic-qa-skills/research/sources/ramiro-sian__qa-agent-skills` | `d1231a1` / 2026-10-28T01:10:25Z | codeload main tar.gz |
| ai-tester-explorer | https://github.com/joaogdfaero/ai-tester-explorer | 是（API 200） | `agentic-qa-skills/research/sources/joaogdfaero__ai-tester-explorer` | `e75d1d6` / 2026-06-11T13:07:30Z | codeload main tar.gz |
| skills | https://github.com/anthropics/skills | 是（API 200） | `agentic-qa-skills/research/sources/anthropics__skills` | `c82f95b` / 2026-12-04T17:28:56Z | codeload main tar.gz |

- 完整 SHA、API `pushed_at`、默认分支、star/fork 数、许可证探测值见 `agentic-qa-skills/research/manifest.json`；原始 API JSON 在 `agentic-qa-skills/research/raw/github-api/` 与 `agentic-qa-skills/research/raw/commits/`。
- 说明：快照为 tarball（非 `.git`），因此 `git log` 本地不可用；commit SHA/日期来自 GitHub API `commits/main`。`anthropics/skills` 的 API `pushed_at=2026-12-17T21:38:31Z` 与 `commits/main` 日期 `2026-12-04T17:28:56Z` 不同，两个值均保留，不推断原因。
- 未修改任何下载仓库文件，仅写入 `agentic-qa-skills/research/` 下报告/清单/原始元数据。

## 3. 仓库总览与结构对比

| 维度 | naodeng/awesome-qa-skills | YevheniiaQA/qa-agent-toolkit | petrkindlmann/qa-skills | ramiro-sian/qa-agent-skills | joaogdfaero/ai-tester-explorer | anthropics/skills |
| --- | --- | --- | --- | --- | --- | --- |
| 许可证 | PolyForm Noncommercial 1.0.0 | MIT | MIT | MIT | 根 LICENSE MIT + package ISC 冲突 | 无根许可；18/19 Apache 2.0；1 无许可；第三方 GPL/BSD/HPND/OFL |
| 规模 | 614 有效 Skill（307×zh/en） | 35 Skill + 14 stage agents | 50 Skill + 50 eval spec | 3 Skill | 10 Skill（9 QA + playwright-cli） | 19 Skill + template |
| 组织单位 | `skills/{zh,en}/{category}/<name>/`；每 Skill 4 件套 + 可选资源 | `skills/` + `agents/` + `bin/` + `hooks/` + `schemas/` | `skills/<name>/SKILL.md` + `references/`；category 元数据 | `.claude/skills/<name>/SKILL.md` | `.claude/skills/<name>/` + data + output | `skills/<name>/SKILL.md` + scripts/references/examples |
| 主流程 | 语言分区技能库 + workflow.yaml + prompts | `qa-orchestrator` 多阶段 agent 管线 | 50 领域 Skill，按任务/路由选择 | 3 步 BDD 流水线 | 探索式 session 阶段流 | 独立通用 skill bundle；仅 webapp-testing 属 QA |
| 输入/输出契约 | 工作流 DAG + 每 Skill Markdown 契约 + finding ID + 证据状态 | 强 schema：requirements/scenario/gate/pipeline/critic/metric | Done When + Verification + 各 Skill 特定 artifact | 严格 Gherkin/AC/test.step 文本契约 | Markdown 模板 + session 目录 + stats.json | 轻量 SKILL 描述 + 脚本输入输出；webapp-testing 无结构化报告 |
| Harness/Eval | 11 项静态 gate + eval.yaml + 可选 skill-up/trace 20 rules | qa-gate/qa-pipeline/skill-lint/hooks/critic；无 LLM eval | validate_skills + static/live/judge + oracle gate + tests | 单零依赖 validate.mjs（R1/F1-F9/C1/T1-T3） | 无 harness/eval；仅示例 Playwright test | webapp-testing 无 harness；skill-creator 有触发 eval/benchmark 工具链 |
| 运行时/工具 | npx skills CLI、6 种 IDE 安装器、agents/openai.yaml | Claude Code + Cursor，hooks，隔离安装，integration guard | 任意 Agent Skills host；Node 24 QA runner；多报告格式 | Claude Code；Node 20/Playwright；CI matrix | Claude Code + playwright-cli；GitHub Actions | Claude Code plugin/marketplace、Claude.ai、API；Python Playwright |
| 最适合借鉴 | Skill 包规范、workflow DAG、证据状态机 | 阶段治理、schema、critic、gate/pipeline | 完整 eval/验证工程、oracle gate、回归证据 | 最小 harness 与 BDD 追踪 | 探索流程、缺陷模板、知识库、反注入 | 渐进披露、server helper、skill-creator eval 工具 |

## 4. 用户点名 Skill 存在矩阵

图例：`✅` = 精确同名 Skill 目录；`◐` = 同名但不是 Skill 目录（agent/工具）；`○` = 仅有相近命名/内容提及；`—` = 不存在。

| 点名 Skill | awesome-qa-skills | qa-agent-toolkit | petr qa-skills | ramiro qa-agent-skills | ai-tester-explorer | anthropics/skills |
| --- | --- | --- | --- | --- | --- | --- |
| requirements-decomposer | — | ✅ | — | — | — | — |
| scenarios-generator | — | ✅ | — | — | — | — |
| automation-api | — | ✅ | — | — | — | — |
| automation-ui | — | ✅ | — | — | — | — |
| automation-compare | — | ✅ | — | — | — | — |
| test-debugger | — | ✅ | — | — | — | — |
| qa-critic | — | ◐（agent + critic-review + bin） | — | — | — | — |
| ai-test-generation | ○（`ai-test-generation-strategy` 等相近名） | — | ✅ | — | — | — |
| ai-qa-review | — | — | ✅ | — | — | — |
| test-reliability | — | — | ✅ | — | — | — |
| bug-reproduction | — | — | ✅ | — | ○（正文提及） | — |
| agentic-browser-testing | — | — | ✅ | — | — | — |
| test-suite-curation | — | — | ✅ | — | — | — |
| observability-driven-testing | — | — | ✅ | — | — | — |

### 精确路径核对（不存在/等价路径）

- `YevheniiaQA/qa-agent-toolkit`：
  - 存在 `skills/requirements-decomposer/SKILL.md`、`skills/scenarios-generator/SKILL.md`、`skills/automation-api/SKILL.md`、`skills/automation-ui/SKILL.md`、`skills/automation-compare/SKILL.md`、`skills/test-debugger/SKILL.md`。
  - **不存在 `skills/qa-critic/`**；等价入口是 `agents/qa-critic.md`、`skills/critic-review/SKILL.md`、`bin/qa-critic`。
  - 其余 7 个 AI/生产向 Skill 路径均不存在。
- `petrkindlmann/qa-skills`：
  - 存在 `skills/{ai-test-generation,ai-qa-review,test-reliability,bug-reproduction,agentic-browser-testing,test-suite-curation,observability-driven-testing}/SKILL.md`。
  - 前 7 个管线核心名称（`requirements-decomposer` 等）均无同名目录；对应能力分散在 `playwright-automation`、`api-testing`、`ai-bug-triage`、`test-strategy`、`test-planning`、`qa-do` 等。
- `naodeng/awesome-qa-skills`：
  - 14 个点名精确目录全部不存在。
  - 相近项：`skills/{zh,en}/testing-types/ai-test-generation-strategy/`、`ai-test-generation-benchmarking/`、`ai-test-scenario-generation/`、`ai-test-repair/`、`ai-test-failure-triage/`、`fake-test-detection/`；工作流 `skills/{zh,en}/testing-workflows/requirement-to-test/`、`discover-testing/`。
- `ramiro-sian/qa-agent-skills`：14 个均不存在；仅有 3 个不同名 Skill。
- `joaogdfaero/ai-tester-explorer`：14 个均不存在；`bug-reproduction` 仅出现在 `.claude/skills/qa-explore/phases/03-discovery.md` 正文。
- `anthropics/skills`：14 个均不存在；QA 最近接为 `skills/webapp-testing`（脚本化 Python Playwright helper），其次 `skills/skill-creator`（Skill 评测工具链）。

## 5. 许可证、可复制边界与风险

| 仓库 | 本地许可证据 | 可复制/商业使用 | 不能直接复制或必须先处理 |
| --- | --- | --- | --- |
| naodeng/awesome-qa-skills | `.../naodeng__awesome-qa-skills/LICENSE`（PolyForm Noncommercial 1.0.0） | **不可商用**（非商业/个人研究允许；需保留条款/Notice） | 不得把 Skill prompt、SKILL.md、模板、脚本、eval case 复制进商业产品或商业内部流程；需单独授权 |
| YevheniiaQA/qa-agent-toolkit | `.../YevheniiaQA__qa-agent-toolkit/LICENSE`（MIT） | 可，保留版权+许可声明 | 复制脚本/schema/SKILL/prompt 时保留 MIT notice；第三方工具另行确认 |
| petrkindlmann/qa-skills | `.../petrkindlmann__qa-skills/LICENSE`（MIT） | 可，保留版权+许可声明 | 保留 MIT notice；引用的外部工具/产品/商标独立；历史 evidence 不可冒充本项目实测 |
| ramiro-sian/qa-agent-skills | `.../ramiro-sian__qa-agent-skills/LICENSE`（MIT） | 可，保留版权+许可声明 | 保留 MIT notice；demo 文案/数据应替换 |
| joaogdfaero/ai-tester-explorer | `.../joaogdfaero__ai-tester-explorer/LICENSE`（MIT + upstream MIT）；`package.json` = ISC；API = NOASSERTION | **先澄清冲突**；若根 LICENSE 为准则可，须保留本仓库+上游 notice | 不得忽略 `package.json` 的 ISC 冲突与 `SECURITY-POLICY.md` 中的 proprietary 声明；商用前向作者确认 |
| anthropics/skills | 无根 LICENSE；18 个 `skills/*/LICENSE.txt`（Apache 2.0）；`doc-coauthoring` 无；`THIRD_PARTY_NOTICES.md` | 按 Skill 区分：Apache-2.0 者可（保留 NOTICE/变更说明）；`doc-coauthoring` 不可复制 | 不得假定全仓库开源；不得复制 `doc-coauthoring`；GPL-3.0 FFmpeg / OFL 字体 / BSD-2 imageio / HPND Pillow 需各自遵守；Anthropic 品牌/商标不可冒用 |

补充：
- `anthropics/skills` 18/19 Skill 具体为：除 `doc-coauthoring` 外均有 `LICENSE.txt`；`skill-creator` 有 `LICENSE.txt`，但 frontmatter 未写 license 字段。
- `naodeng/awesome-qa-skills` 每个 SKILL.md frontmatter 也声明 `license: PolyForm-Noncommercial-1.0.0`，与根 LICENSE 一致。
- 本次分析本身是对公开仓库的本地研究记录；若未来把任何代码/文本迁入本项目，应逐文件保留 attribution 并检查许可证兼容性。

## 6. 输入/输出契约与验证方式横向比较

### 6.1 强契约（可直接工程化）
- **YevheniiaQA/qa-agent-toolkit**：唯一同时具备完整 JSON Schema 群（requirements-index、scenario-suite、gate-file、pipeline、critic、metric-event）+ 阶段状态机 + 独立 critic 的仓库。输入输出明确到字段、枚举、稳定 ID、artifact 路径。
- **petrkindlmann/qa-skills**：契约以 “Done When + Verification” 文本为主，但可执行 helper（agent-result-gate、regression-check、qa.mjs report schema）把关键部分机械化。强在“完成证据”的定义而非统一 JSON。
- **ramiro-sian/qa-agent-skills**：用正则/文本规则把 Gherkin 标签与 `test.step` 标题逐字绑定，适合小团队快速落地，但扩展性受字面匹配限制。
- **naodeng/awesome-qa-skills**：workflow.yaml 有结构化输入/输出/权限/checkpoint/handoff，但每个 Skill 的输出仍是 Markdown 契约 + finding ID；缺少跨 Skill 的统一执行状态机。
- **joaogdfaero/ai-tester-explorer**：模板化 Markdown/JSON 输出，无 schema 校验；依赖 agent 遵守模板。
- **anthropics/skills**：通用 SKILL 规范 + 脚本；`webapp-testing` 只有脚本文本契约，不输出结构化测试结论；`skill-creator` 有评测文件 schema。

### 6.2 验证/评测层次
| 层 | 代表仓库 | 可复用做法 |
| --- | --- | --- |
| 静态结构校验 | petr `validate_skills.py`；Yevh `skill-lint`；naodeng `check_skills_quality.sh`；anthropics `quick_validate.py`；ramiro `validate.mjs` | frontmatter/目录/references/行数/章节/跨引用/独立安装/索引同步 |
| 内容覆盖（非行为） | petr `run_evals.py --static`；naodeng eval.yaml 校验 | expected/anti-pattern 词面检查；必须明示“不等于行为通过” |
| 模型行为 eval | petr `--live/--baseline` + `judge_evals.py`；naodeng 可选 `skill-up`；anthropics `skill-creator/run_eval.py` | 无 skill 基线、with/without 对比、语义 judge、quote 验证、train/test split |
| 独立 oracle/证据 gate | petr `agent-result-gate.mjs`；Yevh `qa-gate` + gate-file + `--require-passed` | 绑定 runId/target/buildId、步骤预算、schema/字段齐全、未执行=blocked 非通过 |
| 回归/红绿验证 | petr `bug-reproduction/scripts/regression-check.mjs`；ramiro `validate.mjs` T1-T3 | base vs candidate、revert-to-verify、scenario↔test 逐字追踪 |
| 运行时 hooks | Yevh `qa-guard`/`qa-test-lint`/`qa-stage-gate`/`qa-path`；naodeng 无 hooks；joao 无 | 写入即 lint、停止即 gate、外部系统 allowlist |
| 仓库自测/控制组 | petr `tests/` + workflow controls；naodeng `scripts/tests/` | 故意破坏变体检测器自测；避免只测 happy path |

## 7. 针对本项目的可借鉴清单（按优先级）

### P0：直接提升可靠性与可审计性
1. **阶段 gate + pipeline 状态机**（YevheniiaQA，MIT）：每个阶段输出 gate file，状态迁移只能经工具校验；`passed` 必须由 schema + 机械 gate + 自检项完整性支持。对应本地证据：`.../YevheniiaQA__qa-agent-toolkit/bin/qa-gate`、`bin/qa-pipeline`、`schemas/gate-file.schema.json`、`schemas/pipeline.schema.json`。
2. **独立 oracle gate / 不采信模型自报通过**（petrkindlmann，MIT）：验收时执行项目自有 oracle，绑定 runId/target/buildId/steps；无证据/blocked 不算通过。对应 `.../petrkindlmann__qa-skills/scripts/agent-result-gate.mjs`、`skills/agentic-browser-testing/references/gate-contract.md`。
3. **分层评测，显式标注证据等级**（petr + naodeng + Yevh）：静态结构检查 / 词面内容覆盖 / live 行为 / semantic judge / 可执行回归 分开报告；`NOT_RUN/BLOCKED/INSUFFICIENT_EVIDENCE` 不得写成 PASS。对应 `.../petrkindlmann__qa-skills/docs/EVAL-JUDGE-2026-10-21.md`、`docs/governance/SKILL_EVALUATION_CONTRACT.md`（naodeng，仅借概念，不复制文本）。
4. **需求→场景→自动化→代码对比的可追踪契约**（YevheniiaQA，MIT）：稳定 ID、scenario JSON schema、`automation-compare` 的 step/assertion 覆盖和 `GAPS.json`，以及“高优先级用例加权”。对应 `.../YevheniiaQA__qa-agent-toolkit/skills/automation-compare/SKILL.md`。
5. **Done When + Verification**（petrkindlmann，MIT）：每个 QA Skill 不只写操作步骤，还要写可检查的完成条件与验证命令；适合补齐我们现有 skill 的验收标准。参考 `skills/ai-test-generation/SKILL.md`、`skills/test-suite-curation/SKILL.md`。

### P1：提升测试质量与体验
6. **红→绿回归证据**（petr，MIT）：生成测试必须在未修复版本失败、修复后通过；`regression-check.mjs` 可作为设计参考（但需按 MIT 保留 notice）。
7. **零依赖最小 harness**（ramiro，MIT）：R1/F1-F9/C1/T1-T3 规则集；尤其 Gherkin→test.step 逐字追踪、AC 覆盖率、反向禁止 UI mechanics。
8. **独立 critic + rubric**（YevheniiaQA，MIT）：不同阶段固定 rubric、每个 disagreement 输出给工程师决策、记录模型独立性；比让生成 agent 自查更可信。
9. **Skill 结构 lint**（Yevh + petr + naodeng 思路）：控制 SKILL.md 行数、references 存在且非 orphan、仓内 Skill 名引用可解析、索引与目录同步。
10. **探索式测试知识与缺陷模板**（joaogdfaero；但先澄清许可）：45 分钟阶段流、风险分级、强制 Business Impact、Risk matrix、learned patterns 反馈闭环、反 prompt-injection 规则。**如复用原文需先解决 LICENSE/ISC 冲突**。
11. **`with_server.py` 生命周期 helper**（anthropics `webapp-testing`，Apache-2.0，复制该文件需保留许可）：多服务启动、端口就绪轮询、finally 清理；适合本地 E2E/验证脚本。注意不要连带复制未许可的 `doc-coauthoring` 或 GPL 组件。

### P2：生态/分发与评测工具
12. **独立安装与分发兼容性 gate**（Yevh + naodeng 思路）：项目级隔离安装、skills CLI 固定版本兼容性校验；naodeng 文本不可复制，仅借结构思想。
13. **`skill-creator` 触发评测/ benchmark 机制**（anthropics，Apache-2.0 需查对应 LICENSE）：with/without skill、train/test split、mean/stddev/delta、人工 viewer；适合我们后续评估 skill 触发质量，而非 QA 行为正确性。

## 8. 不应直接复制的内容

- `naodeng/awesome-qa-skills`：全部内容（PolyForm Noncommercial 1.0.0）不得直接商用复制；仅可借鉴不受版权保护的流程/结构想法。
- `anthropics/skills`：`skills/doc-coauthoring/`（无许可文件）；任何包含 GPL-3.0 FFmpeg、OFL 字体、BSD-2 imageio、HPND Pillow 的资产/脚本；Anthropic 品牌/商标素材。其他 Apache-2.0 Skill 复制时需带 `LICENSE.txt` 并遵守 NOTICE/修改说明。
- `joaogdfaero/ai-tester-explorer`：在许可冲突澄清前，不复制其 SKILL 文案、安全政策、模板、知识 YAML；特别是 `SECURITY-POLICY.md` 自述 “proprietary” 的内容。
- 所有仓库的 `docs/evidence/`、`VERSIONS.md`、真实项目报告与测试数据：即使代码许可允许，也不应把作者的历史实测结论/第三方项目名称当作我们自己的验证结果；引用时必须标注来源与“仓库自报/本次未复现”。
- 第三方工具/命令/配置：Playwright、Cypress、Stryker、mutmut、Tracetest、Grafana、Jira 等有各自许可/商标/服务条款，不因参考仓库许可而自动可用。

## 9. 缺失路径与元数据异常（明确记录）

1. `joaogdfaero/ai-tester-explorer` 技能正文引用了但快照中**不存在**的路径：
   - `data/knowledge/manifest.yml`（被 `qa-explore/phases/00-setup.md`、`qa-knowledge-list/SKILL.md` 引用）
   - `data/knowledge/changelog.yml`（被 `qa-knowledge-list/SKILL.md` 引用）
   - `data/scope/`（被 `qa-explore/phases/00-setup.md` 的 `data/scope/<scope-file>.md` 引用）
   - 这些是仓库自身缺失/断链，不属于本次下载失败。
2. `anthropics/skills`：
   - 根目录无 `LICENSE`；`skills/doc-coauthoring/` 无 `LICENSE.txt`。
   - `spec/agent-skills-spec.md` 仅包含外部 URL，不是本地完整 spec。
   - 无 `.github/` CI、无根测试套件。
3. `YevheniiaQA/qa-agent-toolkit`：
   - `skills/qa-critic/` 不存在；同名对象在 `agents/qa-critic.md`、`skills/critic-review/`、`bin/qa-critic`。
4. `petrkindlmann/qa-skills`：
   - 不含 `requirements-decomposer`、`scenarios-generator`、`automation-api`、`automation-ui`、`automation-compare`、`test-debugger`、`qa-critic` 这些精确路径；不要因为其有 50 Skill 就误以为包含全套。
5. `naodeng/awesome-qa-skills`：
   - 14 个点名精确路径均不存在；`skills/{zh,en}/...` 为 614 个有效 Skill，`docs/reviews/.../frozen-packages/` 中还有历史冻结副本（不计入有效技能）。
6. `ramiro-sian/qa-agent-skills`：
   - 14 个点名精确路径均不存在；仅 3 个非同名 Skill。
7. 许可证元数据异常：
   - `joaogdfaero/ai-tester-explorer`：根 LICENSE MIT vs `package.json` ISC vs API `NOASSERTION`。
   - `anthropics/skills`：API license 为 null，无根 LICENSE，仅逐 Skill 文件。
   - `naodeng/awesome-qa-skills`：API 为 `NOASSERTION`（自定义 PolyForm 非 SPDX 标准识别）。
8. 数据来源限制：无 `.git` 历史于本地快照，无法本地 `git log`/`git bisect`；所有 commit 日期/metadata 来自 GitHub API，可能受 API 时点影响。

## 10. 本次未验证事项

- 未执行任何外部仓库的安装、测试、lint、eval、Playwright 用例或 QA runner；所有“验证能力”结论来自对源码/配置/文档的静态阅读。因此不能声称这些仓库“本地测试通过”或“eval 分数为 X”。
- 未对全部 Skill 的文档做逐行语义审计（尤其 naodeng 614 个、anthropics 19 个、petr 50 个）；已重点核对用户点名 Skill 的路径、结构、契约、验证方式与许可证。
- 未调用任何 LLM/judge，也未复现 petr `docs/REAL-PROJECT-RUNS-2026-11-16.md` 或 `docs/EVAL-JUDGE-2026-10-21.md` 中的历史数据。
- 未下载或核验仓库外链资源（例如 agentskills.io 规范、第三方工具文档、CI 运行日志）。

## 11. 证据索引（本地文件）

- 结构化清单：`agentic-qa-skills/research/manifest.json`
- 原始 API 元数据：`agentic-qa-skills/research/raw/github-api/<owner>__<repo>.json`
- Main commit 原始元数据：`agentic-qa-skills/research/raw/commits/<owner>__<repo>.json`
- 逐仓库报告：
  - `agentic-qa-skills/research/reports/awesome-qa-skills.md`
  - `agentic-qa-skills/research/reports/qa-agent-toolkit.md`
  - `agentic-qa-skills/research/reports/petrkindlmann-qa-skills.md`
  - `agentic-qa-skills/research/reports/ramiro-qa-agent-skills.md`
  - `agentic-qa-skills/research/reports/ai-tester-explorer.md`
  - `agentic-qa-skills/research/reports/anthropics-skills.md`
- 本地快照根：`agentic-qa-skills/research/sources/`
  - `agentic-qa-skills/research/sources/naodeng__awesome-qa-skills/`
  - `agentic-qa-skills/research/sources/YevheniiaQA__qa-agent-toolkit/`
  - `agentic-qa-skills/research/sources/petrkindlmann__qa-skills/`
  - `agentic-qa-skills/research/sources/ramiro-sian__qa-agent-skills/`
  - `agentic-qa-skills/research/sources/joaogdfaero__ai-tester-explorer/`
  - `agentic-qa-skills/research/sources/anthropics__skills/`
- 关键点证据示例：
  - Yevh：`.../YevheniiaQA__qa-agent-toolkit/skills/automation-compare/SKILL.md`、`skills/test-debugger/SKILL.md`、`schemas/scenario-suite.schema.json`、`bin/qa-gate`、`agents/qa-critic.md`
  - Petr：`.../petrkindlmann__qa-skills/scripts/run_evals.py`、`scripts/judge_evals.py`、`scripts/agent-result-gate.mjs`、`skills/bug-reproduction/scripts/regression-check.mjs`、`docs/EVAL-JUDGE-2026-10-21.md`
  - Ramiro：`.../ramiro-sian__qa-agent-skills/docs/harness-rules.md`、`scripts/validate.mjs`、`scripts/triage.mjs`
  - Naodeng：`.../naodeng__awesome-qa-skills/LICENSE`、`scripts/check_skills_quality.sh`、`docs/governance/SKILL_EVALUATION_CONTRACT.md`、`skills/en/testing-workflows/requirement-to-test/workflow.yaml`
  - Joao：`.../joaogdfaero__ai-tester-explorer/LICENSE`、`package.json`、`data/security/SECURITY-POLICY.md`、`.claude/skills/qa-explore/SKILL.md`
  - Anthropics：`.../anthropics__skills/skills/webapp-testing/LICENSE.txt`、`skills/webapp-testing/scripts/with_server.py`、`skills/skill-creator/scripts/run_eval.py`、`THIRD_PARTY_NOTICES.md`
