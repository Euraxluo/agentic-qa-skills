# anthropics/skills 研究报告

- 仓库：https://github.com/anthropics/skills
- 本地快照：`agentic-qa-skills/research/sources/anthropics__skills`
- GitHub API 元数据：`agentic-qa-skills/research/raw/github-api/anthropics__skills.json`
- Main commit：`c82f95bc9d46711013adb11f692bcd915f559ce0`（API commits/main 的提交日期 `2026-12-04T17:28:56Z`；API `pushed_at=2026-12-17T21:38:31Z`；元数据：`agentic-qa-skills/research/raw/commits/anthropics__skills.json`）
- 下载方式：GitHub codeload main tarball
- 许可证：**没有根 LICENSE**；README 说明 “Many skills in this repo are open source (Apache 2.0)”。逐 Skill 检查：**19 个 Skill 目录中 18 个带 `LICENSE.txt`，文本为 Apache License 2.0**（`Copyright 2026 Anthropic, PBC`）；`skills/doc-coauthoring/` **没有 LICENSE 文件**；另根 `THIRD_PARTY_NOTICES.md` 列出第三方许可（BSD-2-Clause、GPL-3.0、MIT-CMU/HPND、SIL OFL 1.1）。

## 1. 目录结构

- `skills/`：**19 个 Skill 目录**（+ 根 `template/SKILL.md`，不应当算产品 Skill）：
  - 文档/办公：`docx`、`pdf`、`pptx`、`xlsx`（体量最大，含脚本/asset）
  - 开发/技术：`webapp-testing`（唯一直接 QA 自动化 Skill）、`mcp-builder`、`claude-api`、`skill-creator`
  - 设计/创作：`algorithmic-art`、`canvas-design`、`frontend-design`、`theme-factory`、`slack-gif-creator`、`web-artifacts-builder`
  - 其他：`brand-guidelines`、`internal-comms`、`doc-coauthoring`、`academy-guide`、`discernment-nudge`
- `.claude-plugin/marketplace.json`：Claude Code 插件市场清单，定义 5 个 plugin bundle：`document-skills`、`example-skills`、`claude-api`、`academy-guide`、`discernment-nudge`。
- `spec/agent-skills-spec.md`：仅指向 `https://agentskills.io/specification`（本地无完整规范内容）。
- `template/SKILL.md`：最小 `name/description` 模板。
- `THIRD_PARTY_NOTICES.md`：第三方组件许可文本。
- 无 `.github/` CI、无根测试套件、无 package.json 根清单。

## 2. Skill / Agent 组织方式

- 标准 Agent Skill 目录：`skills/<name>/SKILL.md`（YAML frontmatter：`name`、`description`，部分有 `license`、`allowed-tools` 等）+ 可选 `scripts/`、`references/`、`examples/`、`assets/`。
- 渐进披露：SKILL.md 作为入口，复杂脚本/示例放 `scripts/`、`examples/`；例如 `webapp-testing` 明确要求把 helper script 当黑盒、先 `--help`，不要将大脚本读入上下文。
- 没有 `agents/` subagent 集合；但 `skill-creator` 内有 `agents/analyzer.md`、`comparator.md`、`grader.md`（用于 eval 评判角色的 prompt 文件，非独立运行 agent 定义）。
- 通过 `.claude-plugin/marketplace.json` 以 plugin bundle 方式按组安装，而不是全仓库一次加载。

## 3. 输入 / 输出契约

- **`webapp-testing`**（QA 相关）：
  - 输入：本地 Web 应用 URL / 项目运行方式；支持单/多 server 启动命令与端口。
  - 输出：原生 Python Playwright 脚本；用于验证 frontend 功能、debug UI、截图、查看 browser logs；examples 输出参考代码（`element_discovery.py`、`console_logging.py`、`static_html_automation.py`）。
  - 操作契约：`scripts/with_server.py --server "<cmd>" --port <port> -- <command>` 启动一个或多个 server、轮询端口就绪、执行命令、finally 清理；浏览器代码必须 `headless=True`、`page.wait_for_load_state('networkidle')` 后再 DOM 侦察、用 `text=/role=/CSS` selector、结束关闭 browser。脚本本身不输出结构化测试报告。
  - 无严格 JSON schema / 结果枚举；主要靠脚本 examples 与文字规则。
- **`skill-creator`**（评测思路可借鉴）：
  - 输入：用户想创建的 skill、测试 prompts/queries、eval 集、迭代/预算；
  - 输出：SKILL.md、eval 结果、benchmark 统计、description 改进、打包 `.skill`（`scripts/package_skill.py`）；
  - 有 `references/schemas.md`、`assets/eval_review.html`、`eval-viewer/generate_review.py` 与 HTML viewer，支持人工查看 with_skill/without_skill 对比。
- 其他 Skills 的输出多为文档/设计/代码/API 参考，不是 QA 测试契约。

## 4. 验证 / Harness / Eval

- **没有仓库级统一验证/CI**。各 Skill 自包含脚本，质量不统一；README 明确声明这些 skills “for demonstration and educational purposes only”，且行为可能随 Claude 变化。
- `webapp-testing`：
  - 仅提供 `scripts/with_server.py` 与 3 个示例脚本；**没有自动测试、断言 harness、eval 或 schema 校验**。
- `skill-creator`（仓库内最完整的 eval/harness 工具链）：
  - `scripts/quick_validate.py`：检查 SKILL.md 存在、YAML frontmatter 可解析、允许的 frontmatter 键（`name, description, license, allowed-tools, metadata, compatibility`）等；
  - `scripts/run_eval.py`：描述触发率评估，针对 queries 检查 skill 是否被触发，输出 JSON；
  - `scripts/run_loop.py`：组合 eval + description 改写，train/test split（holdout、seed 42）防过拟合，迭代到全过或上限；
  - `scripts/aggregate_benchmark.py`：从 `grading.json` 聚合 `with_skill` vs `without_skill` 的 mean/stddev/min/max 与 delta；
  - `scripts/improve_description.py`、`generate_report.py`、`package_skill.py`；
  - `agents/{analyzer,comparator,grader}.md` 提供 LLM judge/比较角色 prompt；
  - `eval-viewer/generate_review.py` + `viewer.html` 用于人工查看；
  - **没有单个仓库级脚本统一跑所有 skill 的 eval，也没有 CI 证据**。
- 其他文档类 Skill 有迁移/校验脚本（如 `docx/scripts/office/validate.py`、`pdf/scripts/check_*`、`xlsx/scripts/recalc.py`），但属于文档格式工具，不是 QA skill eval。

## 5. 工具与运行时集成

- 分发/集成：Claude Code（`/plugin marketplace add anthropics/skills` + plugin install）、Claude.ai（付费计划内置）、Claude API（Skills API）。
- 参考实现依赖：`webapp-testing` 使用 Python Playwright（`playwright.sync_api`）与本地 Python；示例要求 headless Chromium；没有 Node/TS 测试框架或 MCP 强制依赖。
- `mcp-builder` 涉及 MCP server 构建（Python FastMCP / Node MCP SDK），有自身 `scripts/connections.py`、`evaluation.py`、`requirements.txt`；与 QA 测试无直接关系。
- 文档类 skills 依赖本地工具链（LibreOffice `soffice`、Pillow、imageio/ffmpeg 等，见脚本与 `THIRD_PARTY_NOTICES.md`）；不是轻量 QA 运行时。
- 没有 webhook/TMS/CI 集成；`webapp-testing` 只提供本地脚本 helper。

## 6. 用户点名 Skill 检查

14 个点名精确路径：**全部不存在**。仅 QA 邻近项：
- `webapp-testing`：本地 Web 应用的 Playwright 自动化/调试助手（与 `agentic-browser-testing` 不是同一层：它写 Python Playwright 脚本，不是自然语言 goal + browser agent）。
- `skill-creator`：skill 创建/描述触发 eval/benchmark 工具链（不是 ai-qa-review 等 QA 评测）。

## 7. 可借鉴点

1. **Agent Skill 最小结构 + 渐进披露**：`SKILL.md` 入口 + `scripts/references/examples/assets` 按需加载；`webapp-testing` 把大 helper 脚本当黑盒并提供 `--help` 的做法可降低上下文成本。
2. **`with_server.py` 生命周期模式**：多 server 启停、端口就绪轮询、异常清理，适合我们的本地 E2E 验证脚本。
3. **`skill-creator` 的触发评测与 benchmark 工具链**：train/test split 防过拟合、with/without skill 对比、mean/stddev/delta、human review viewer；这些是设计 Skill eval 的好参考（但不是 QA 测试输出评测）。
4. **`quick_validate.py` 的 frontmatter 白名单校验**：轻量校验上游 skills CLI 兼容性。
5. **插件市场分 bundle**：将 skills 分组安装而不是全量塞入会话，控制上下文与选择成本。

## 8. 不能直接复制的内容（许可证限制）

- **没有根 LICENSE**；不可假定整仓库统一开源。
- **18/19 个 Skill 目录带 Apache 2.0 `LICENSE.txt`**：可复制/修改/再分发/商业使用，须遵守 Apache 2.0（保留版权、许可、NOTICE/变更说明等义务）；具体以各目录 `LICENSE.txt` 为准。
- **`skills/doc-coauthoring/` 未见 LICENSE 文件**：不得复制/再分发（除非获得 Anthropic 明确许可）。
- **第三方组件**受 `THIRD_PARTY_NOTICES.md` 约束：
  - `imageio 2.37.0` / `imageio-ffmpeg 0.6.0`：BSD-2-Clause；
  - `FFmpeg 7.0.2`：**GPL-3.0**（copyleft，不能当作 Apache/MIT 直接嵌入闭源分发）；
  - `Pillow 11.3.0`：MIT-CMU/HPND；
  - 多款字体：SIL Open Font License 1.1（Reserved Font Name 等限制）。
  文档/设计类 skills 的 assets/脚本若包含/调用这些组件，须分别遵守其许可。
- 品牌相关：`brand-guidelines` 含 Anthropic 品牌色/字体规范，不能将 Anthropic 商标/品牌冒充为自己的；README 也声明仅为演示/教育用途。

## 9. 缺失与限制

- 无 Git 历史；提交信息来自 API 快照。API 的 `pushed_at` 与 `commits/main` 日期不同（`2026-12-17` vs `2026-12-04`），本报告同时记录二者，未推断原因。
- 没有根 LICENSE / CI / 测试；未运行任何 Python 脚本或 Playwright examples。
- `spec/agent-skills-spec.md` 只是外部链接，不是本地完整规范。
- 未审计 19 个 Skill 的全部脚本与 assets 许可边界；只确认了 LICENSE 文件分布和 THIRD_PARTY_NOTICES 的主要类别。
