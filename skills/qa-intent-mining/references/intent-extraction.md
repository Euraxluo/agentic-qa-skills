# 意图抽取参考（Intent Extraction）

## 1. 意图陈述模板

一条合格的意图陈述包含四个要素：

> **在** `<触发条件/用户动作>` **时，** `<被测组件>` **必须** `<可观察结果>`，**并且** `<边界/异常约束>`。

示例：

- 弱：`测试 promo code`
- 强：`在购物车结算时，checkout-web 必须只应用一个互斥促销码；过期、叠加或不存在时返回明确的拒绝原因。`

## 2. 从不同来源抽取的信号

| 来源 | 要找的信号 | 常见 asset_type |
| --- | --- | --- |
| 需求 / 验收标准 | "必须 / 不允许 / 仅当 / 最多 / 至少" 等约束词 | `api`、`ui-flow`、`e2e` |
| Pull Request | 行为变更、错误码变化、幂等键、字段兼容性、开关默认值 | `contract`、`api`、`unit` |
| Issue / 缺陷 | 复现条件、触发边界、数据不一致的断言 | `e2e`、`data`、`ui-flow` |
| 事故复盘 | 影响的资金/身份/数据路径、缺失的回归网 | `data`、`security`、`api` |
| 性能 / 容量诉求 | p95 延迟、payload 大小、缓存命中率 | `performance` |
| 可访问性要求 | 键盘可达、焦点顺序、对比度 | `accessibility` |

## 3. 风险定级参考

| 维度 | critical | high | medium | low |
| --- | --- | --- | --- | --- |
| 资金/账务 | 直接记账或退款不一致 | 价格/优惠计算错误 | 展示层金额偏差 | 文案问题 |
| 身份/权限 | 绕过认证、会话劫持 | 锁死、MFA 失败 | 提示信息错误 | 样式问题 |
| 数据完整性 | 生产数据损坏 | 幂等/重试缺口 | 分页/排序偏差 | 只读视图 |
| 可恢复性 | 无法回滚 | 需人工介入 | 自动重试可恢复 | 可忽略 |

风险级别会直接影响 `qa-test-planning` 中的 `require_risk_coverage` 门禁与看板上的 `high_risk_uncovered`。

## 4. 去重检查清单

创建候选前逐项确认：

1. 在 `qa-data/assets` 中检索相同 `related_component` + 相同行为关键词。
2. 检查 `tags` 是否已存在近义资产（例如 `auth-login` 与 `login-api`）。
3. 若已有资产的 `requirements` 缺少来源编号：优先更新该资产的 `requirements` 与 `last_reviewed_at`。
4. 仅当断言对象、触发条件或风险等级本质不同时才新建资产。

## 5. 候选字段速填

```json
{
  "id": "asset-<component-short>-<intent-slug>",
  "name": "<可读标题>",
  "description": "<一句话说明断言范围>",
  "asset_type": "api | ui-flow | contract | data | e2e | unit | performance | accessibility | security",
  "tags": ["<领域>", "<是否 smoke/regression>"],
  "lifecycle_status": "proposed",
  "maturity_level": "experimental",
  "related_component": "<component>",
  "risk_level": "low | medium | high | critical",
  "owner": "<team>",
  "provenance": {
    "source": "intent-mining",
    "reference": "<REQ/PR/INC 编号>",
    "created_at": "<ISO-8601 with timezone>",
    "created_by": "qa-intent-miner"
  },
  "requirements": ["<需求编号>"]
}
```

## 6. 完成判定

- 每条新意图都有候选资产或明确的"已有资产已覆盖"结论。
- `node bin/qa.js validate` 无错误。
- 意图清单中能逐条回溯到来源编号与风险理由。
