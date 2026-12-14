# 开发与复现

使用 Node.js 24 和 npm。在本目录执行以下命令。只体验游戏时直接打开上一级的 index.html 即可。

```sh
npm ci
npm run check
npm run lint
npm test
npm run build
```

开发时可用 `npm run dev`。构建通过后，postbuild 将 dist/index.html 同步至项目根目录的 index.html。根目录网页是打包产物，功能修改请编辑 src 下的源码。

## 代码入口

| 位置 | 用途 |
| --- | --- |
| src/core/GameContext.tsx、useGame.ts | 界面状态、存档读写和操作分发 |
| src/core/GameReducer.ts、GameAction.ts | 玩家操作、前置条件、费用与预测更新 |
| src/core/GameEngine.ts、RandomEngine.ts | 单周结算顺序、通关和失败检查、可复现的随机事件 |
| src/config、src/core/constants.ts | 商品、渠道、经济参数、事件和初始状态 |
| src/systems/DemandSystem.ts、OrderSystem.ts | 价格、需求波动、完整商品组合、备货量、分配优先级 |
| src/config/edition.ts | 经营目标、客群、同行、活动和新版状态定义 |
| src/systems/Operations.ts | 保本测算、整改、自动采购、店长与经营历史 |
| src/systems/MarketSystem.ts | 各渠道有限客流、顾客偏好和同行动态 |
| src/systems/Experiments.ts | 试卖开始与归档、分组收入和贡献核对 |
| src/systems/InventorySystem.ts、ProductionSystem.ts | 批次成本、隔离、产能分配与实际交付 |
| src/systems/FinanceSystem.ts | 记账入口、计提和付款、借款、资产负债及每周校验 |
| src/systems/SaveManager.ts、SaveMigration.ts | 存档格式校验、旧档转换、读写和备份 |
| src/components/screens | 页面、操作控件和财务报表 |
| tests | 账务、订单、员工、经营、存档和通关测试。fixtures 含原版与 V2.0 网页的第 3 周测试存档 |

## 对照实验

```sh
npm run simulate -- 100 1 results.json
npm run simulate -- 10 1 acquisition.json acquisition
npm run summary -- results.json
npm run openings -- 100 openings.json
npm run routes -- 3 routes.json
npm run scenarios -- samples
```

参数依次为种子数、首个种子、输出文件名与可选模式。标准模式对每个种子运行 6 个策略，收购模式运行私域策略。每局只通过游戏动作推进，最迟在第 144 周停止采样。使用 `npm run simulate -- 1 1 trace.json trace` 可查看每月进度。用 `npm run summary` 可直接查看随包基准。

benchmarks/results.json、benchmarks/acquisition.json 为交付版本的原始记录。每条记录的 months 依次保存每个完整月的营收和净利润。profit 是截至结束时的累计净利润，minCash 是每周采购后、周末结算后的最低现金采样，recovery 为累计净利润首次达到 15 万元的周次，0 代表未达到。loss 和 purchased 是原料份数。demand 和 sold 为实际需求与交付。result 中 playing 表示观察窗口结束时仍在经营，reason 记录停业原因。rescues 为资金耗尽触发破产处理的计数，扩张贷款单独记账。

策略之间有多项操作差异。要判断某一项价格调整的影响，请固定策略和种子后调整单一配置，再按相同口径比较。请在新文件中保存实验，以便保留基准。


## 版本说明

- 存档 JSON 的内部格式编号为 3，对应游戏 V2.2。loadGame 与导入按钮共用校验入口，支持无版本号的原版存档和格式编号为 2 的 V2.0 存档。
- benchmarks/baseline-v2.json 摘录原 V2.0 基准中每局的策略、种子、周数、结果、原因、品牌和利润，便于与本版 600 局一一匹配。results 中的 lastWait 仅用于连锁目标，指通关前其余四项条件已达标、仍在等待品牌或连盈要求的连续周数。
- openings 脚本比较七组开局。标准店运行 12 周，社区店最多 80 周，record 为每月净利润取整序列。routes 脚本逐条验证供应链、外卖、人气、财务自由与十年老店，观察上限依次为 180、180、220、640、540 周。长线局每 48 周及通关时执行一次存档往返，供应链每月执行一次。
- scenarios 脚本执行 18 个种子的促销压力测试，并可在指定目录生成三份试玩存档。不给目录参数时仅验证。执行命令时先确认目标目录适合写入这三个同名文件。
- 生产页不依赖外部脚本、字体或网络服务。字段、目标和数值的修改完成后，建议一并复测单周账本恒等、存档往返、试卖归档和固定种子策略。
