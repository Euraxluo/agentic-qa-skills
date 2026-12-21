# naodeng/awesome-qa-skills 研究报告

- 仓库：https://github.com/naodeng/awesome-qa-skills
- 本地快照：`agentic-qa-skills/research/sources/naodeng__awesome-qa-skills`
- GitHub API 元数据：`agentic-qa-skills/research/raw/github-api/naodeng__awesome-qa-skills.json`
- Main commit：`3a724fbf8cfc1bbc64049e960f7d4817fbd8bdbc`（提交日期 `2026-12-19T12:42:17Z`；API `pushed_at=2026-12-19T12:47:15Z`；元数据：`agentic-qa-skills/research/raw/commits/naodeng__awesome-qa-skills.json`）
- 下载方式：`codeload.github.com/naodeng/awesome-qa-skills/tar.gz/refs/heads/main`，本地为非 Git 的 main 快照
- 许可证：**PolyForm Noncommercial 1.0.0**（`LICENSE`；GitHub API 识别为 `NOASSERTION`，原因是 SPDX 自定义许可）

## 1. 目录结构

- `skills/zh/`、`skills/en/`：两个语言分区，目录名一一对应，不设 `-en` 后缀。
  - `testing-workflows/`：每语言 15 个。
  - `testing-types/`：每语言 286 个。
  - `skill-engineering/`：每语言 6 个。
  - 合计 **614 个有效 Skill 目录（307 × 2 语言）**；另有 `docs/reviews/.../frozen-packages/` 中的冻结副本，因此直接 `find -name SKILL.md` 会看到 680 个。
- `skills/{zh,en}/.../<skill>/` 统一结构：
  - 必需：`SKILL.md`、`prompts/<name>.md`、`agents/openai.yaml`、`evals/eval.yaml` + `evals/cases/*.yaml`。
  - 可选：`output-formats.md`、`quick-start.md`、`reference.md`、`references/`、`examples/`、`scripts/`。
  - 实测 614/614 个有效 Skill 同时具备 `SKILL.md`、`prompts/`、`agents/openai.yaml`、`evals/eval.yaml`。
- 根级：`AGENTS.md`、`README.md`/`README_EN.md`、`scripts/`、`installers/`、`resources/`、`legacy-prompts/`、`docs/catalog/`、`docs/governance/`、`evals/`、`evidence/`、`tests/`。
- 证据：`agentic-qa-skills/research/sources/naodeng__awesome-qa-skills/README.md`、`skills/DIRECTORY_GUIDE.md`、`AGENTS.md`。

## 2. Skill / Agent 组织方式

- 以**独立可安装的 leaf Skill** 为基本单位；规则明确禁止 Skill A 的 Markdown 链接指向 Skill B 的内部文件，跨 Skill 只允许文案推荐。见 `AGENTS.md` 的 “Independence & linking rules”。
- 没有自研多阶段 subagent 集合；每个 Skill 用 `agents/openai.yaml` 提供 OpenAI/Codex 风格元数据（`metadata.key`、`interface.*`、`policy.allow_implicit_invocation`）。
- 工作流型 Skill 另有 `workflow.yaml`，声明步骤、`skill_ids`、`prompt`、`depends_on`、`on_failure`、`permission`、`approval_required`、`failure_policy`、`permission_policy`、`checkpoint_policy` 和 handoff 字段。示例：`skills/en/testing-workflows/requirement-to-test/workflow.yaml`（5 步流水线，默认 `read_only`）。
- `SKILL.md` 是轻量入口，完整执行规范在 `prompts/`，长资料在 `references/`，体现渐进披露。

## 3. 输入 / 输出契约

- 输入：自然语言任务/代码库/文档/工单等；具体字段由各 Skill 的 `prompts/*.md` 与 `workflow.yaml` 定义。工作流声明输入（如 `requirement-to-test` 的 `user_request`）。
- 输出：
  - 默认 Markdown；需要 CSV/XLSX/JSON/Word 时由 `output-formats.md` 定义。
  - 每个 Skill 有自己的编号发现契约（例如 `ai-test-generation-strategy` 的 `ATS-##`）和判定枚举（`SOUND` / `PARTIAL` / `UNSOUND` / `INCONCLUSIVE`；未执行时用 `NOT_RUN` / `UNAUTHORIZED`）。见 `skills/en/testing-types/ai-test-generation-strategy/SKILL.md`。
  - `workflow.yaml` 把输出区分为 `fact` / `inference` / `plan`，要求 handoff 携带 `workflow_id`、`source`、`status`、`open_gaps`、`next_step`，并声明 `checkpoint_policy` 基于输入/commit SHA 失效。
- 优点：把“事实 / 推断 / 计划 / 执行结果”分开，且显式要求缺证据时不得升级为通过。

## 4. 验证 / Harness / Eval

- 主质量门禁：`scripts/check_skills_quality.sh`，串联 11 类检查：
  - 目录组织、agents 元数据、skills CLI 兼容性、治理 inventory、workflow/evidence/run-state 契约、Skill composition、independence、integrity、外部快照卫生、eval YAML 校验、评测质量契约、双语文档、本地 eval 规则、profile 校验、脚本单测。
- 静态校验脚本：`scripts/validate_skills_integrity.py`、`validate_skills_independence.py`、`validate_workflow_contracts.py`、`validate_agents_metadata.py`、`check_skills_cli_compatibility.py` 等。
- Eval：
  - 每个 Skill 有 `evals/eval.yaml` 和 `evals/cases/*.yaml`（如 `ai-test-generation-strategy` 的成功/信息不完整/边界用例）。
  - `scripts/validate_skill_evals.sh` 调用外部 `skill-up validate`；**未安装 `skill-up` 时默认跳过并 exit 0**（仅 `REQUIRE_SKILL_UP=1` 才强制失败），因此不能把该步当成已执行行为评测。
  - `scripts/run_skill_trace_eval.py` + `scripts/grade_skill_trace.py` 可对 `codex exec --json` 的 JSONL trace 做本地确定性规则检查；`docs/SKILL_EVAL_RULES.md` 列出 20 条规则（TRIGGER/TRACE/PROCESS/OUTCOME/ARTIFACT/ENV/RUNTIME/SAFETY/PERMISSION/REPRO），`BLOCKED` 不等于通过，需显式 `--run` 才会调用 Codex。
  - `docs/governance/SKILL_EVALUATION_CONTRACT.md` 定义证据状态（`PASS/FAIL/BLOCKED/NOT_RUN/NOT_SCORED/UNASSESSED/INSUFFICIENT_EVIDENCE`）及证据层级；`evals/README.md` 明确“配置可通过静态检查不代表模型/目标环境/业务已验证”。
- 结论：**强在静态结构/独立性/分发兼容性/证据状态约束**；行为评测依赖外部 `skill-up` 与真实运行，快照本身没有附带可离线复核的运行时成绩。

## 5. 工具与运行时集成

- 分发目标：Codex、Cursor、Claude Code、Kiro、OpenCode、Trae。
- 安装方式：
  - `npx skills add ...`（仓库兼容性固定验证 `skills@1.11.0`，见 `scripts/INSTALL_SKILLS_EN.md`）。
  - `scripts/install-skills-mac.sh` / `install-skills-windows.ps1` 以及 `installers/{zh,en}/<skill>/{mac,windows}/<tool>` 生成式快捷脚本。
- 无应用构建步骤、无运行时依赖（`AGENTS.md` 明确“不是可执行应用”）；PyYAML 仅是仓库校验开发依赖；安装器只分发文件，不自动执行 Skill 内脚本。

## 6. 用户点名 Skill 检查

精确同名目录：**0/14**。当前仓库没有以下精确路径：`requirements-decomposer`、`scenarios-generator`、`automation-api`、`automation-ui`、`automation-compare`、`test-debugger`、`qa-critic`、`ai-test-generation`、`ai-qa-review`、`test-reliability`、`bug-reproduction`、`agentic-browser-testing`、`test-suite-curation`、`observability-driven-testing`。

相近但不相同（不能误记为用户点名 Skill）：
- `skills/{zh,en}/testing-types/ai-test-generation-strategy/`
- `skills/{zh,en}/testing-types/ai-test-generation-benchmarking/`
- `skills/{zh,en}/testing-types/ai-test-scenario-generation/`
- `skills/{zh,en}/testing-types/ai-test-repair/`
- `skills/{zh,en}/testing-types/ai-test-failure-triage/`
- `skills/{zh,en}/testing-types/fake-test-detection/`
- 工作流 `skills/{zh,en}/testing-workflows/requirement-to-test/`（最接近 requirements/scenarios 编排）
- 工作流技能 `skills/{zh,en}/testing-workflows/discover-testing/`（路由）

## 7. 可借鉴点

1. **Skill 包契约**：`SKILL.md` + `prompts/` + `agents/openai.yaml` + `evals/` 四件套，且每个目录可独立复制。
2. **工作流 DAG 契约**：`workflow.yaml` 明确依赖、失败策略、权限、审批、checkpoint 失效、handoff 必填字段。
3. **证据状态机**：把 `NOT_RUN/BLOCKED/INSUFFICIENT_EVIDENCE` 与 `PASS` 严格区分，适合我们做 QA skill 验收。
4. **双语同构目录 + 独立性校验**：禁止跨 Skill 内部硬链接，避免安装后断链。
5. **分发兼容性 gate**：固定 CLI 版本验证 discovery/install 元数据。
6. **本地 trace 规则引擎**：20 条规则把“触发、命令、产物、权限、安全”拆成可执行断言。

## 8. 不能直接复制的内容（许可证限制）

- **全仓库为 PolyForm Noncommercial 1.0.0**（`LICENSE`）。允许非商业用途、个人研究/实验等；**不得用于商业目的**，不得把 Skill 文本、prompt、脚本、模板或 eval 用例直接复制进商业产品、商业内部流程或再分发商业包，除非另行取得许可。
- 如分发副本，必须附带许可条款/URL 与 `Required Notice:` 行（见 `LICENSE` 的 Notices / Distribution License）；不得移除版权与许可声明。
- 仅可借鉴不受版权保护的方法/结构思想；不要复制具体 prompt 文案、模板、脚本实现到我们的 MIT/商业仓库。

## 9. 缺失与限制

- 无 `.git` 历史；提交信息来自 GitHub API 与下载快照。未执行仓库的 `check_skills_quality.sh`、`skill-up` 或 Codex trace eval；未安装其 Python/Node 依赖。
- `docs/reviews/.../frozen-packages/` 内含历史冻结副本，不应视为当前可安装 Skill；当前有效源在 `skills/{zh,en}/`。
- 本次未核验所有 614 个 Skill 的语义质量，仅核验结构、契约和点名关键词。
