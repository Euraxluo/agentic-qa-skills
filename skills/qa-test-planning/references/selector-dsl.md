# Selector DSL 参考

`qa` 的测试集合选择器是声明式、确定性、可参数化的 JSON。解析逻辑位于 `src/lib/selector.js`，`qa validate` 与 `qa plans resolve` 使用同一实现。

## 1. 顶层结构

```json
{
  "all": [ { "criterion": "..." } ],
  "any": [ { "criterion": "..." } ],
  "none": [ { "criterion": "..." } ],
  "tags": ["regression"],
  "related_component": "checkout-web"
}
```

- `all`：数组中**每条** criterion 都必须匹配。
- `any`：数组中**至少一条** criterion 匹配；缺省或空数组表示不限制。
- `none`：数组中**任意一条**匹配则排除该资产（等价于全部取反）。
- 顶层直接写 criterion 字段是 `all` 的语法糖（等价于 `{ "all": [{ "tags": [...] }] }`），可与 `all/any/none` 混用。
- 顶层只允许上述组合键与 criterion 字段；未知键会报 `unknown-field`。

## 2. Criterion 字段

| 字段 | 值类型 | 语义 |
| --- | --- | --- |
| `id` | string 或 string[] | 资产 id 属于列表（any-of） |
| `asset_type` | string 或 string[] | 资产类型 any-of：`unit`、`api`、`ui-flow`、`e2e`、`contract`、`security`、`data`、`performance`、`accessibility` |
| `lifecycle_status` | string 或 string[] | `proposed`、`active`、`deprecated`、`archived` 之一 |
| `maturity_level` | string 或 string[] | `experimental`、`developing`、`stable`、`hardened` 之一 |
| `related_component` | string 或 string[] | 组件名 any-of |
| `risk_level` | string 或 string[] | `low`、`medium`、`high`、`critical` 之一 |
| `owner` | string 或 string[] | 负责人/团队 any-of |
| `tags` | string 或 string[] | 资产 tags 必须**包含所有**列出的标签 |
| `tags_any` | string 或 string[] | 资产 tags **至少包含一个**列出的标签 |
| `provenance` | string / string[] / object | 字符串或数组匹配 `provenance.source`；对象对 `source`、`reference`、`created_at`、`created_by` 逐键匹配（任一值可为数组） |

匹配默认精确、大小写敏感。空字符串、空数组、未知字段都会在解析/校验时报错。

### 示例

```json
{ "all": [{ "tags": ["smoke"] }, { "lifecycle_status": "active" }] }
```

```json
{
  "any": [{ "risk_level": "critical" }, { "risk_level": "high" }],
  "none": [{ "provenance": { "source": "manual" } }, { "lifecycle_status": "deprecated" }]
}
```

```json
{ "all": [{ "provenance": { "source": "incident" } }, { "lifecycle_status": "active" }] }
```

## 3. 参数替换

占位符语法：`{{name}}`，可带默认值 `{{name|default}}`。

- 整值占位符（字符串**只包含**一个占位符）保留参数的原生类型：数组、对象、数字、布尔都可以。
- 内嵌占位符（如 `"svc-{{component}}"`）会把参数转为字符串；非标量参数在内嵌位置会报 `non-scalar-param`。
- 未提供且无默认值的参数会报 `missing-param`。

示例：

```json
{
  "params": { "component": "checkout-web", "requiredTags": ["contract", "smoke"] },
  "selector": {
    "all": [{ "related_component": "{{component}}" }, { "tags": "{{requiredTags}}" }]
  }
}
```

## 4. 参数优先级

从低到高：`test_set.params < plan.params < target.params < CLI --param`（`qa plans resolve --param`）。

- `qa plans resolve plan-x --param component=auth-service --json` 会用 CLI 参数覆盖计划与测试集的默认值。
- 计划级 `params` 对计划内所有 target 生效；`target.params` 仅覆盖该 target（其值是字面量，不会再次展开计划参数）。
- 未传属性名时，测试集自身 `params` 作为默认值。

## 5. 确定性保证

- 匹配结果始终按 `asset.id` 升序排序（`localeCompare`）。
- Selector 归一化为 `{ all, any, none }` 后计算 `sha256` 摘要（键排序规范化），作为 `selector_digest` 写入快照。
- 同一资产集合 + 同一 selector + 同一参数 → 相同 `ids`、相同 `digest`、相同计划解析结果。
- 快照保存 `resolved_test_sets` 与 `resolved_plans`，`qa validate` 会重新计算并对比。

## 6. 常见错误

| 现象 | 原因 | 修复 |
| --- | --- | --- |
| `missing-param` | `{{component}}` 在测试集与计划参数中都没有 | 在 `test_set.params` 或 `plan.params` 提供，或加默认值 |
| `unknown-field` | 使用了 `tag`（单数）或 `component` 等非 DSL 字段 | 使用 `tags` / `related_component` |
| `invalid-criterion` | criterion 为空对象或值不是非空字符串 | 至少一个字段且值非空 |
| 空集合 | 多个 `all` 条件互相冲突（如同时要求 `active` 与 `archived`） | 拆分集合或改用 `any` |
| 快照漂移 | 修改了资产标签/计划后未重建快照 | `node bin/qa.js snapshot create` |
