# PROCESSING

> 当前主线：**以 `C:\Users\XRF\Downloads\PIGENT_小程序体验版.html` 为唯一 UI/功能规范的整体重构**。  
> 当前阶段：功能开发阶段重新进行中；旧版页面保留，不作为原型对齐完成依据。  
> 更新时间：2026-12-30

## 最新进展：伤害工具箱原生重写与成员属性面板（2026-12-30）

> 状态（2026-12-30 18:01 更新）：**用户否决 web-view / iframe「挂网页」，已改为小程序原生 UI 重写 9 模块（路线 B）+ 已上线的成员属性面板。已在 DevTools 模拟器完成 parity、连招/职业修正与界面顺序验证。连招模拟仅在学徒 + PVE 桩子测试；PVE 魔女、PVP 只做单技能；默认职业跟随成员档案，手动选择本地记忆。计算页顺序已改为：结果 → 自身属性面板 → 截图识别 → 技能配置 → 目标数据 → 高级配置（天赋/封印物）→ 计算条件摘要 → 结算拆解 → 连招构成/分段明细 → 配装建议。开发版 `0.1.5` 已上传（2026-12-30 18:00:49，TOTAL `1249211` bytes / 1219.9 KB，备注「聚合版本1.5：计算页先配置后结论，属性与截图上传上移」）；`0.1.4` 为连招/职业修正版、`0.1.3` 为 parity 版、`0.1.2`、`0.1.1`（web-view）为历史版本。待管理员设为体验版、真机验收。**

- [x] **计算页界面顺序修正（2026-12-30，用户反馈“先结论后设置属性，调整要滑到底再滑上来”）**：结果卡保持最上；紧接着「自身属性面板」（默认展开、字段立即可改）与「截图识别面板」（上传），再「技能配置」「目标数据」「高级配置 · 天赋 / 封印物」；「当前计算条件摘要」放在结论前；「结算拆解」「连招构成 / 分段明细」「配装建议」全部移到所有输入之后；配装建议从高级配置拆为独立结论卡（高级配置只剩天赋 / 封印物）。WXML 纯顺序调整，无逻辑变更；新增 `damage-native` 测试断言卡片顺序（**86/86**）。**Web 为左右两列（结果在右列），按用户要求不改。**
- [x] **界面顺序验证（2026-12-30 17:58–18:00，DevTools）**：PVE / PVP 实测标题顺序为 自身属性面板 → 截图识别 → 技能配置 → 目标数据 → 高级配置 → 当前计算条件摘要 → 结算拆解 → 连招构成 / 分段明细 → 配装建议；面板默认展开、属性字段立即可改，OCR 上传紧随其后；PVE 学徒连招构成 10 行、PVE 魔女单技能 1 段、配装建议 4 行；console 无 error。截图 `/tmp/order-pve-top.jpg`、`/tmp/order-pve-panel.jpg`、`/tmp/order-pve-ocr-skill.jpg`、`/tmp/order-pve-advanced-meta.jpg`、`/tmp/order-pve-segments-rec.jpg`（临时文件，不入库）。
- [x] **连招口径与默认职业修正（2026-12-30，用户反馈“把木桩连招放到 PVP 了、只有学徒有连招、默认职业要跟档案、本地缓存要记住、Web 是否一起改”）**：连招模拟（240 秒「三星云一键连招」）**仅在学徒 + PVE 桩子测试**提供；PVE 魔女只有「单技能」；PVP（任何职业）只有「技能」单次完整期望（基准 4,225.38），不再出现连招 / 连招构成 / 期望秒伤切换；旧缓存里 PVP / 魔女的 `metric: 'combo'` 自动归一为 `skill`。默认职业读取 `/api/miniapp/profile` 的 `member.path || cls`（学徒→学徒；魔女及刺客/刺客途径等别名→魔女；其他 / 失败→学徒）；手动选职业写 `classTouched: true` 并本地记忆（`pigent_damage_calc_v3_state`，PVE/PVP 各自保存），未手选则每次跟随档案，旧缓存无 `classTouched` 视为未手选，「恢复默认」回档案职业。结果/拆解/分段/文案不再在 PVP、魔女中展示连招；指标切换仅在多选项时显示。Web `public/damage-ui-damage.js` 同步修复（`/api/member/me`、PVP 单技能、`classTouched`；缓存版本 pve/pvp v3、materials/synthesis v2、app.js v91 / damage-calculator v7）。
- [x] **连招/职业修正验证（2026-12-30 17:41–17:46，DevTools + Node）**：成员「肉王」（魔女）进入 PVE/PVP 默认魔女单技能、无连招；PVE 切学徒出现「连招秒伤 / 单技能」并默认 67,164.4（3 行拆解 + 10 行连招构成）；PVP 学徒仍仅「技能」19,132.50、无连招；reLaunch 后保留上次职业（`classTouched: true`），PVP 未手选仍跟随档案；PVE 学徒单技能 31,919.45 正常；console 无 error。`npm test` **85/85**（新增 6 项连招/职业/缓存测试）、`node --check` **66/66**。截图在 `.preview-screens/calc-fix/`。
- [x] **需求与方案（已纠偏）**：把主项目学徒 / 魔女伤害工具箱（9 模块）同步到小程序，并支持上传自身角色「详细属性」截图（1–3 张）自动填 PVE / PVP 面板、随成员档案入库。**用户明确否决 web-view / iframe「挂网页」，要求原生 UI 重写、只复用主项目逻辑 / 数据**；因此采用**路线 B（原生重写）+ 成员属性面板**。原路线 C（web-view + 票据 SSO）已实现过一版（`0.1.1`）但**被否决并撤回**，不再作为当前方案。
- [x] **原生页面（进行中，以最终文件为准）**：`pages/damage-tools/index`（9 模块卡片 + 旧版占卜家入口，已由 web-view 页改为原生）、`pages/damage-calc/index?mode=pve|pvp`、`pages/damage-query/index?kind=skills|puppets|seals`、`pages/damage-materials/index?tab=compare|synthesis`、`pages/damage-combos/index`、`pages/damage-pity/index`；全部原生 WXML / WXSS / JS，沿用 `styles/prototype.wxss` + `app-topbar` / 主题，无 web-view / iframe / 外部资源；旧 `pages/damage/index`（占卜家）保留为旧版入口；已在 `app.json` 注册。
- [x] **共享逻辑 / 数据（CommonJS，`miniprogram/utils/`）**：`damage-engine.js`、`damage-engine-data.js`、`damage-materials-logic.js`、`damage-query-data.js`、`damage-combos-data.js`、`damage-pity-data.js`（另有 `damage-materials-view.js` 等视图辅助）；数值基准与 Web 一致（PVE 单技能 13589.21 / 连招 29001.3；PVP 4225.38 / 8657.9），由 `tests/damage-native.test.mjs` 断言；查询 46 技能 / 22 秘偶 / 48 封印物、连招 35 条（27 可复制 / 8 未公开）等数据条数同样有断言。
- [x] **成员属性面板（服务端已上线，Web + 小程序原生页共用）**：`member_damage_panels` 表（`db/schema.sql` 自动建表，无人工迁移）；`GET/PUT /api/miniapp/damage-panel`、`POST /api/miniapp/damage-panel/ocr`（1–3 张 jpeg/png/webp，单张 data URL ≤ 8MB、总 ≤ 18MB；DeepSeek 视觉只抄录可见标签→原文数值，`public/damage-panel.js` 确定性映射；AI 视觉未配置 `501` 可手填；未识别 `422` 不覆盖旧数据；未绑定成员 / 访客 `403`；节流 `429`；模型失败 `502`）。原生 `damage-calc`：提示「请进入游戏角色页面，点击右下角「详细属性」进入后再截图；屏幕大小不同可能需要 2–3 张，覆盖基础 / 攻击 / 防御」；`wx.chooseMedia` 逐次添加最多 3 张 → base64 data URL → OCR → 自动合并 PVE / PVP 并入库；手改防抖 `PUT`；打开从成员档案载入。Web 端 PVE / PVP 面板上传 / 加载 / 保存保留。
- [x] **服务端撤回 SSO 清理**：删除 `POST /api/miniapp/damage-tools/ticket` 与 `GET /api/miniapp/damage-tools/open`；`gateToken` 不再导出；`gate` / `SITE_PASSWORD` / `X-Frame-Options` 未改；`scripts/miniapp-smoke.mjs` 移除 SSO 断言，保留成员面板 PUT / attributes / OCR `501` / 权限校验。**业务域名 `liulanggezi.online` 不再需要。**
- [x] **权限**：小程序入口 `dragon`（小工具）；Web 页面 `damage-calculator` 只约束 Web 菜单；成员面板接口要求绑定当前公会的在会成员；原生方案不再依赖 Web 会话 / 票据。
- [x] **本地复跑（2026-12-30 18:01）**：`npm test` **86/86** 通过（71 + `tests/damage-native.test.mjs` **16 项**；新增计算页卡片顺序断言：结果 → 自身属性面板 → 截图识别 → 技能配置 → 目标数据 → 高级配置 → 条件摘要 → 结算拆解 → 连招构成/分段明细 → 配装建议，且高级配置不再含配装建议）；`node --check` **66/66**；JSON 校验、`git diff --check` 通过；`miniprogram/` 无 web-view/iframe/innerHTML。
- [x] **模拟器实机验证（2026-12-30 16:25–16:26，DevTools）**：`damage-tools` 原生 9 模块入口页正常；`damage-calc` PVE/PVP 均从成员档案读到「肉王」面板（攻击 13188、破防 4931/41.5%、暴伤 164.2%、怪物/途径专攻等；PVE 连招 67,164.4 / PVP 38,335.7），提示文案与截图识别区正常；`damage-query` 技能 46 / 秘偶 22 / 封印物 48 及详情正常；`damage-combos` 35 条、筛选与展开正常；`damage-pity` 16 档 + 愚者 + 恩赐正常；`damage-materials` 对比与合成两 tab 正常；console 无 error/exception。修复了 `.tiny` 与原型图标尺寸类冲突导致的文字裁切（页面级 `.tiny{width:auto;height:auto}`）。（该次为连招口径修正前的基础验收；修正后复验见上）
- [ ] **待真机 / 待人工**：原生 `wx.chooseMedia` 相册选图 → OCR → 自动填 PVE/PVP 的真实点击（选图/读文件/识别/自动保存链路由页面级 mock 与生产 OCR 实测分别覆盖，未在真机一次点通）；手动修改面板 800ms 防抖 PUT / 读取成员档案实点；长码滚动/复制、亮暗主题与 iOS/Android 布局。
- [x] **此前已确认的服务端结果（保留）**：主项目流水线 `52706709584`、`52708119569` 成功，成员面板 API 已上线；生产用用户 3 张真实「详细属性」截图（2781×1279）实测 DeepSeek 视觉 5.2s 完成，**42/42 标签（45 个 canonical 属性）全对**并自动入库、GET 回读一致（**针对服务端 OCR，不代表小程序原生页面已验证**）。
- [x] **Web parity 补齐（2026-12-30，用户反馈“功能少一点、没有结算拆解”）**：`damage-calc` 新增结算拆解卡（连招摘要 3 行 + `result.breakdown` 全部 14 项 label/note/display+unit）、连招构成（`combo.rows` 10 行：次数/均值/研习覆盖/总伤/占比）与单技能分段明细（投影名映射、条件标签、可展开）、指标切换（PVE 连招秒伤/单技能；PVP 期望秒伤/技能）+ 6 项概率/比率 + 平均段伤/冷却/战斗等级、配装建议（推荐破防固定值、91/93/95% 穿刺所需与差距）、高级配置（天赋闪现/巡逻、序列层、星空能量、各层勾选；封印物三槽；目标 12+4 属性与手动调整标记；技能高级参数 `hitTargets/fullTargets/factionBase/comboBonus/rank`）与 v3 持久化（兼容 v2）；`damage-query` 移植简化期望估算（技能/秘偶/封印物，与 Web 公式逐项一致）、筛选/搜索/选中/估算输入持久化（`pigent_damage_query_v1:<kind>`）并修复 `record_exile.panelSamples` 空白卡；`damage-combos` 补齐 6 分面（人脉/秘偶/封印物/赛季/序列/流派）+ 仅推荐/可复制/未公开筛选 + 连招码搜索；`damage-materials` 新增逐词条对比拆解（A/B 条数、数值合计、PVE/PVP 贡献、A−B 差值、领先方；特殊/非伤害词条单列）、合计/基准双口径与双目标渲染、合成概率/保底/全档位总览；`damage-pity` 新增装备保底/非凡物质保底分区、愚者 4+4 规则补全、恩赐参考。数值基准未变（PVE 13589.21 / 29001.3；PVP 4225.38 / 8657.9）。
- [x] **独立对齐审计（`parity-auditor`，只读核查）**：数据/计算/服务端字段全部 PASS，无数据/公式差异——引擎数据 17 导出逐值 deep-equal（SEALS 12 / SKILLS 47 / TARGET_PRESETS 9 / TALENT_TREES 2 等）；引擎 40 导出、853 组 state 全量 deep-equal；Query 快照 deep-equal（46 技能 / 22 秘偶 / 48 封印物 / 17 属性定义）、估算 4,869 组 deep-equal；Combos 35 条 + 筛选 99 组；Pity 210 组；Materials 63 导出 + 427 组行为；服务端面板 20 字段 = 小程序 PVE∪PVP 18+18，label/unit/step/hint 全同；WXML 绑定/事件静态扫描 0 缺失；无 web-view/iframe/外链。审计发现 2 项低危（Query 持久化、`record_exile.panelSamples` 空卡）已在本版修复。剩余仅等价/交互简化：查询保留列表+搜索（无 Web 快捷下拉）；`rank` 仅选中 `record_exile` 时显示；逐词条按类型合并对比而非逐 entry；目标字段拆 12+4 vs Web 10+6（16 字段同）；百分比小数位略异；`calculateMarginalGains` 未展示（Web 也未展示）。审计报告为临时文件 `/tmp/damage-tools-parity-audit.md`（不入库）。
- [x] **parity 模拟器验证（2026-12-30 17:03–17:15，DevTools）**：`damage-calc` PVE/PVP 结算拆解/连招构成/高级配置渲染正常，metric 切换、天赋勾选重算（67,164.4→60,527.9→恢复）、目标/封印物/技能高级参数传播均生效；`damage-query` 技能/秘偶/封印物估算与持久化（`nebula_aria` attack 4696、研习勾选重开页面恢复，期望 11239.3）、`record_exile` 面板样本两卡（28 级 · 攻击 3747 → 2771/5 段/3553；5134 → 4247）显示正常；`damage-combos` 分面筛选、`damage-materials` 拆解、`damage-pity` 分区均正常；console 无 error/exception。
- [x] **版本**：`0.1.1`（web-view + 票据 SSO）**已废弃，不要设为体验版**；`0.1.2`、`0.1.3`（parity 版）、`0.1.4`（连招/职业修正版，17:46:06，TOTAL 1248898 bytes）为历史版本；**`0.1.5`（界面顺序修正版）已上传开发版**：2026-12-30 18:00:49（HKT），TOTAL `1249211` bytes（1219.9 KB，2MB 主包内），AppID `wx818eecb58f2b3c69`，备注「聚合版本1.5：计算页先配置后结论，属性与截图上传上移」，`package.json` version 已为 `0.1.5`；exit 0（本机日志 `/tmp/miniapp-upload-0.1.5.log`）；**待管理员设为体验版**。
- [ ] **待办**：① 管理员把 **`0.1.5` 设为体验版**（`upload` 只生成开发版；`0.1.1`–`0.1.4` 不设为体验版、按需清理）；② iOS / Android 真机验收（9 模块、选图 OCR、估算输入、连招复制、主题 / 返回 / 滚动、面板跨端读取、魔女/学徒默认职业与 PVP 无连招、**计算页先配置后结论**）；③ 跟踪包体（`0.1.5` 1219.9 KB，距 2MB 主包上限仍有余量）。
- [ ] **已知限制**：原生伤害页使用自己的 `wx` 存储键（旧版 `pigent_damage_calculator_v1`、物质 `pigent_damage_materials_v1` / `pigent_damage_synthesis_v1` 等），与 Web localStorage 不互通；PVE / PVP 面板已入库所以跨端互通；其它本地存储（技能 / 目标 / 天赋 / 封印物 / 物质方案 / 保底记录 / 主题）各自独立。AI 视觉未配置时只能手填；识别是辅助、以手改与游戏内为准。

## 最新进展：0.1.0 统一版本上传与版本整理（2026-12-30）

- [x] 核对微信后台的两个开发版：`0.2.11`（10:33:57，睡觉小人）与 `0.0.2`（10:41:45，呵呵怪，默认备注）。`0.2.11` 记录来自 `21a03bb`；本机 10:41 上传 `0.0.2` 时 HEAD=`21a03bb`、工作区干净，是默认版本号的重复上传，无代码分叉；后台截图显示 0.2.11 已被设为体验版。
- [x] 以当前 `main`（`miniprogram/` 代码与 `21a03bb` 相同）为唯一版本，2026-12-30 11:05:43（HKT）首次上传开发版 **`0.1.0`**；11:29:05（HKT）按用户要求**重传同版本号覆盖**，项目备注改为 **“聚合版本1.0”**。最终有效上传 TOTAL **`555.7 KB` / `569061` bytes**，AppID `wx818eecb58f2b3c69`，exit 0；本机日志 `/tmp/miniapp-upload-0.1.0-desc.log`。`package.json` 的 `version` 同步为 `0.1.0`。
- [x] `npm test` **71/71**、`node --check` 47/47、模拟器首页 / 小工具页正常渲染、console 无 error。
- [ ] 仍待管理员：在微信公众平台把 `0.1.0` 设为体验版（CLI `upload` 只生成开发版），并删除旧的 `0.0.2` / `0.2.11`，后台只保留 `0.1.0`。
- [x] 小工具 UI 说明：0.1.0 保留 0.2.6（`d1ce56e`）的小工具精简（6 个常用工具、两列卡片，旧版 13 项列表与“更多只读查询”移除；盟友名录页面已在 0.2.7 下线，后端 `data/allies` 仍保留）；非本轮租户改动；**用户 2026-12-30 确认保留当前 UI，不恢复旧版**。
- [ ] 体验版用分会账号验证首页 / 个人中心显示分会名、数据隔离与页面权限；回归 0.2.10 / 0.2.9 功能。交接文档见主项目 `docs/miniapp-tenants-handoff.md`。

## 最新进展：0.2.11 多会租户由服务端按账号解析（2026-12-30）

- [x] `miniprogram/services/api.js`：请求不再拼接 `?guildId=` / `&guildId=`；远程模式当前公会由服务端按 Bearer token 对应账号归属决定（`users.guild_id`，缺失时按绑定成员的公会），客户端传入的 `?guildId=` / `X-Guild-Id` 会被服务端忽略；旧版小程序即使仍带 `?guildId=1`，分会账号登录后也会进入分会。
- [x] `pages/home/index.js`、`pages/profile/index.js`：`clubName` 初始值与兜底值不再写死「廷根流浪鸽子」，改为空串并在资料加载后显示 `profile.guildName`（以服务端返回为准），避免分会成员加载前闪现主会名。
- [x] `miniprogram/config.js` 注释与 `README.md` 多会租户说明更新（`guildId` 仅本地 mock；登录按账号归属落到对应公会，响应 `user.guildId` 为实际租户）；代码提交 `21a03bb fix(miniapp): let server resolve tenant from account`（5 files，+14 / −8），已推送 `origin/main`。
- [x] 验证：`npm test` **71/71**（2026-12-30 复跑，exit 0；`reports/miniapp-test-0.2.11.log`；原 52 + 抽奖通知 19）；`node --check` 47/47；上传时工作区干净、HEAD = `origin/main` = `21a03bb`。**未做真机 / 模拟器 UI 走查**。
- [x] 开发版 **0.2.11** 上传（2026-12-30 03:33:59，TOTAL **`558.0 KB` / `571412` bytes**，较 0.2.10 的 `571562` bytes 少 150 bytes；AppID `wx818eecb58f2b3c69`；`reports/miniapp-upload-0.2.11.log` 记录 `√ upload`、exit 0；`reports/miniapp-upload-0.2.11-info.json` 的 `size.total=571412` 与日志一致）；描述「修复小程序租户由服务端账号解析，首页/个人中心不再预填主会名」。日志第 2 行 `System.Management.Automation.RemoteException` 为 PowerShell 捕获原生 stderr 的包装文本，不是 CLI 报错；CLI 不回显 `--version` / `--desc`，版本号与描述以调用参数为准。详见 `reports/release-0.2.11/README.md`。
- [ ] 仍待管理员：在微信公众平台把 `0.2.11` 设为体验版（**需管理员扫码**；`upload` 只生成开发版，**0.2.11 目前不是体验版**）、提交审核、发布；`0.2.5`–`0.2.10` 为历史开发版，不要选。
- [ ] 未完成：体验版用分会账号验证首页 / 个人中心不闪现主会名、加载后显示分会名，主会账号正常；0.2.10 初版编组仍需管理员复核发布；0.2.9 报名→分组与抽奖通知回归；真机走查待办。**0.2.11 仍非合规精简版**（抽奖通知、AI 替身、UGC、隐私、备案等审核风险仍在，见 `reports/release-0.2.6-handoff.md` §四）。

## 最新进展：0.2.10 分组自行搭配提示、统战指挥与初版编组导入（2026-12-30）

- [x] 分组页：未填写的人脉/秘偶显示「自行搭配」并在页内说明（管理未安排，成员自行搭配）；空位显示预设或未配置。
- [x] 一团团长明镜魔方显示「统战指挥」（仍为团长）；全体战士职责=坦克、观众=治疗；固定团长三人不变。
- [x] 生产成员档案人脉/秘偶：非空项按表写入，空白项保留原值；最终 state rev 2601（50 人变更、13 人空白保留、8 人不动）；写前/中间/最终快照与差异报告在 `reports/roster-import-20261230/`。
- [x] Web 初版编组（2026-12-30 高原战）已保存草稿：75 行（72 成员+3 预设），职责统计 坦克12/治疗17/空46；**未发布**，等待管理员复核发布。
- [x] 开发版 **0.2.10** 上传（02:11:21，558.2 KB / 571562 bytes，`reports/miniapp-upload-0.2.10.log`、`√ upload`），代码提交 `c216517`；`npm test` 71/71。
- [ ] 仍待管理员：发布初版编组、体验版/提审/发布；0.2.10 仍非合规精简版。

## 最新进展：0.2.9 首页报名直达分组与抽奖结果通知（2026-12-30）

- [x] **口径更新**：用户最新要求为**首页不做签到、只做报名；报名成功后立刻跳转分组页**（应去一团/二团/三团、第 N 队、几号位、固定团长、职业/职责/人脉/秘偶）；早先“首页签到 + 签到后自动展示分组”方案已撤除，不随 0.2.9 发布。
- [x] 首页：可报名场次「立即报名」、已报名「查看我的分组」、已请假/已截止/不可报名只读状态；报名 `api.signupActivity(id,'yes')` 按场防抖、失败内联提示；成功后 `navigateTo` `pages/activity-group`（`from=signup`）；无 `activities` 权限不发请求；保留公告/快捷入口/底栏/0.2.8 去重；首页无签到入口。
- [x] 分组页：中文团名、第 N 队、N 号位、**固定团长**（一团 明镜魔方 / 二团 银骑士·灵 / 三团 维克托·布莱恩，默认战士）、本人职业/职责/人脉/秘偶；数据来自已发布 `activity_groups`；未发布/404 显示「报名成功，分组尚未发布」+ 刷新；无本人席位/空字段兜底；亮/暗主题与下拉刷新。
- [x] 抽奖结果通知：**只在「我的通知」顶部**（首页无卡片）；网页后台 `raffle_history` → `GET /api/miniapp/results` → `api.getResults()`；按**最新一期**聚合，生产 56 场 → 12/13 期 27 条去重 40 人（首位空明禁心，共 56 场）；无 `results` 权限/失败静默隐藏，不影响个人通知未读/已读/全部已读；「查看全部」跳结果页；未改 `app.json`、`services/api.js` 与后端。
- [x] 验证：`npm test` **71/71**（原 52 + 抽奖通知 19）；`node --check` 47/47；独立只读桩 75 项通过；模拟器实拍通知页亮/暗抽奖卡片、首页已报名与分组 pending；`reports/release-0.2.9/` 下 `home-checkin.md`、`qa-raffle.md`、`recon.md`、`ux-plan.md`、`static-audit.md` 已落盘。
- [x] 上传与推送：最终上传 **2026-12-30 01:40:27**，TOTAL **555.9 KB / 569282 bytes**，AppID `wx818eecb58f2b3c69`，`reports/miniapp-upload-0.2.9.log`（`√ upload`、exit 0）与 `-info.json`（`size.total=569282`）一致；描述「首页只做报名，报名成功跳转我的分组查看团/队/团长/技能；新增抽奖结果通知(网页后台数据)」；首次上传 01:37:14（555.8 KB / 569172 bytes）被覆盖，不作最终候选。源码已推 `origin/main`：`b8b4358`（17 files，2090+/139-）。
- [ ] 待管理员扫码：体验版 / 提审 / 发布；0.2.5–0.2.8 为历史开发版，不要选。抽奖通知「查看全部→结果页→返回」模拟器实点待补；生产无已发布编组，分组展示由注入样本验证；首页已报名态/pending 亮暗已实测，**未报名『立即报名』按钮与报名成功自动跳转仅静态+Node 桩覆盖，未在真实生产账号点报名写入**；`static-audit.md` 已按 01:40:27 二次上传更新为 PASS。
- [ ] **审核风险未整改**：0.2.9 仍非合规精简版；通知页主动展示抽奖结果使抽奖风险更突出，AI 替身、UGC 自由文本、隐私首屏告知等 P0 项仍在（见 `reports/release-0.2.9/README.md` §6）。

## 最新进展：0.2.8 个人中心「常用入口」去重（2026-12-30）

- [x] 「常用入口」12 项 → 6 项，分为「个人事务」（我的档案 / 编辑资料、我的通知、请假申请）与「公会资料」（成员名录、活动结果名单、全部公告）；移除与首页/小工具重复的活动报名、白鸽拍卖、竞技榜单、出勤核对、猎龙分线、攻略。
- [x] 模拟器亮/暗验证通过，控制台无 error，`npm test` 52/52；开发版 `0.2.8` 上传（TOTAL `529.5 KB` / `542193` bytes，`reports/miniapp-upload-0.2.8.log`）；后台体验版/提审/发布待管理员扫码。

## 最新进展：0.2.7 页面导航调整（2026-12-30）

- [x] 竞技榜单页新增「更多排行」预留区：掌上诡秘、全服务器俱乐部排行（暂为空位，待接 AppID/数据）。
- [x] 首页/我的入口替换：盟友名录 → 猎龙分线；拍卖排期 → 白鸽拍卖（四字暂定名）；`pages/allies` 删除并移出 `app.json`；工具页分线入口更名「猎龙分线」。
- [x] 猎龙分线页顶部显示「最迟进线时间 19:51」；返回箭头在两级页面栈下已由模拟器确认显示。
- [x] 模拟器亮/暗主题验证通过，无 console error；`npm test` 52/52；开发版 `0.2.7` 上传成功（TOTAL `529.4 KB` / `542091` bytes，日志 `reports/miniapp-upload-0.2.7.log`）；后台体验版/提审/发布待管理员扫码。

## 最新进展：小工具页精简、布局修复与开发版 0.2.6 上传（2026-12-30）

- [x] `pages/tools/index` 精简：由 13 个入口（5 工具 + 8 个只读查询）收敛为 6 个常用工具——伤害计算、成本计算、攻略 / 推荐配置、战斗记录、替身面板、分线查询（攻略按 `pages` 权限过滤）；移除俱乐部总榜、成员名录、出勤核对、盟友名录、活动报名 / 签到、俱乐部公告、活动结果名单 7 个查询入口，仍可从首页 /「我的」进入。
- [x] `miniprogram/assets/portrait.png` 换为黑底白标新头像（512×512 PNG，11310 bytes）；公众号头像多尺寸导出另存 `wechat-avatar/`（位于 `miniprogramRoot` 之外，不进入小程序包）。
- [x] `0.2.5`（待修版）CLI `upload` 成功（exit 0）：版本 `0.2.5`（上传参数 `--version 0.2.5`，描述「精简小工具页；更新个人中心头像」）、AppID `wx818eecb58f2b3c69`；日志 `reports/miniapp-upload-0.2.5.log` 记录 TOTAL `530.6 KB`（`543351` bytes）、`√ upload`。模拟器实测该版小工具页 6 张卡片掉成单列（各 176×122、grid 360×777），未达到预期的两列三行；疑似 50% 宽 + gap 取整后溢出导致换行。**0.2.5 为待修版。**
- [x] 修复：`pages/tools/index.wxss` 的 `.toolGrid` 改为 `justify-content: space-between` + `gap: 18rpx 0`，`.toolCard` 宽改为 `calc(50% - 12rpx)`；`pages/dragon/index.wxml` 的 `app-topbar` 增加 `back="{{true}}"`，补分线查询页返回箭头。
- [x] `0.2.6`（修复版）CLI `upload` 成功（exit 0）：版本 `0.2.6`，描述「修复小工具双列布局；补充分线页返回」、AppID `wx818eecb58f2b3c69`；日志 `reports/miniapp-upload-0.2.6.log` 记录 TOTAL `530.7 KB`（`543438` bytes）、`√ upload`；`reports/miniapp-upload-0.2.6-info.json` 的 `size.total=543438` 一致。
- [x] 上传前 0.2.5 的 CLI `preview` 退出码 0，TOTAL `530.6 KB`（`543351` bytes）（`reports/ide-ready-0.2.5.json`）；`npm test` 52/52 通过（exit 0，含 10 项雷达图测试）。
- [x] 0.2.6 模拟器亮/暗主题布局与控制台复验：`reports/tools-page-0.2.6.jpg` 与 `reports/tools-page-0.2.6-dark.jpg` 均显示两列三行、6 个入口完整显示；控制台无 error/exception/fail（仅既有性能提示）；详见 `reports/tools-visual-qa.md`。分线页返回箭头真实点按与新头像真机渲染仍待体验版复核。
- [ ] 在微信公众平台把 `0.2.6` 设为体验版、提交审核、发布（CLI 上传只生成开发版本；`0.2.5` 为待修版且未走该流程，`0.2.4` 也未走完）。
- [x] 0.2.6 改动已提交并推送 `origin/main`：`d1ce56e`、`52a9be0`、`783efba`、`9dcc1ad`（HEAD `9dcc1ad`，工作区干净）。

## 0. 首页活动日程与管理端数据接入（历史记录，均已上线）

- [x] 后端 `GET /api/miniapp/data/schedule`（提交 `f111d4f`）：`ensureAutoSessions` 补齐未来 8 天，查不早于今天的最近活动日（`attendance_sessions` 中 `operations` / `auto` 来源），返回当天全部活动与本人状态；无活动返回 `date:null`。
- [x] 小程序首页改用 `api.getSchedule()`：删除固定讨伐、常规安排 / 回复弹层、回复快捷区；展示“下一个活动日”的日期和全部活动、状态，点击进报名签到页；个人中心去掉每周常规安排死入口。
- [x] `npm test` 42 项通过；`npx tsc --noEmit` 通过；`scripts/miniapp-smoke.mjs` 增加 schedule 覆盖（最近活动日、全部活动、状态、viewer 403、未登录 401）；CLI preview 约 335.6 KB。
- [ ] 流水线 `52563426202` 成功并验证生产 `GET /api/miniapp/data/schedule`。
- [ ] 重新上传体验版（含首页日程）并做真机确认。
- [x] 最新 `schedule` 修复：只返回 `auto` / `operations` 来源，排除手动考勤场次（主项目提交 `53788da`）。
- [x] 指南只读阅读（主项目 `a878f99` + 小程序 `d4994d2`）：`GET /api/miniapp/guides` / `:id`，页面 `pages/guides`（列表）+ `pages/guide`（详情 rich-text），个人中心入口，按 recommendations 权限；smoke 覆盖 200/401/403/404，miniapp-api 17 项通过。
- [x] 首页最新公告卡片、快捷入口权限过滤（普通成员不显示 audit）。
- [ ] 验证流水线 `52565730693` 成功，生产验证 `GET /api/miniapp/data/schedule`、`GET /api/miniapp/guides`。
- [x] 成员通知/请假/成员名录后端（`fb96504`）与前端（`1369d2f`）；成员编辑后端（`37f07f7`）与前端（`b57741a`），均按功能独立提交。`npx tsc --noEmit`、miniapp-api 22 项通过；`npm test` 42 项通过；CLI preview 约 400.7 KB。
- [ ] 流水线 `52567692824` 正在发布（verify 通过、全量回归通过，deploy 排队）；成功后验证生产 `/api/miniapp/data/schedule`、`/api/miniapp/guides`、`/api/miniapp/notifications`、`/api/miniapp/leave`、`/api/miniapp/member/edit`、`/api/miniapp/admin/members/:id`。
- [x] 流水线 `52567692824` 成功；生产 `schedule`/`guides`/`notifications`/`leave` 未登录均返回 401（已上线）。模拟器验证：首页展示管理端活动“高原战 20:45 已报名”，指南/通知/请假/成员名录（79 人）/个人中心入口全部正常；成员编辑页因 `37f07f7` 尚未发布显示 Not found，流水线 `52569178097` 运行中。
- [x] 流水线 `52569178097` 成功；生产 `/api/miniapp/member/edit`、`/api/miniapp/admin/members/:id` 未登录返回 401（已上线）；模拟器本人编辑页 `pages/member-edit` 加载成功（mode=self、无错误、含 3 个封印物槽位）。
- [ ] 真实账号在体验版执行一次本人保存 / 管理员编辑他人保存（生产数据谨慎，未自动写入）。
- [x] 猎龙 Tab 改为小工具：`pages/tools` 中心 + `pages/damage`（Web 伤害计算移植，结果与 Web 一致）+ `pages/growth`（Web 秘偶培养/物质合成成本计算移植）+ `pages/battles`（只读）+ `pages/stand`（六轴替身面板）+ 按 session.pages 过滤的只读查询入口。
- [x] 后端 `src/routes/miniapp-tools.ts`（`591bc88`）：battles 权限/公会/字段映射；stand 仅本人、缓存读取/生成，AI 未配置返回 503；smoke 覆盖。
- [ ] 流水线 `52574485811` 成功后验证生产 `GET /api/miniapp/tools/battles`、`/api/miniapp/tools/stand` 与模拟器页面真实数据。
- [x] 活动独立编组：后端 `activity_groups` + 管理端 API + 小程序只读 API + `groupPublished`（提交 `8d8281c`）；Web 活动调度新增「活动编组」tab 与出勤表「查看分组」高亮弹窗；小程序新增 `pages/activity-group` 与首页/活动页按钮（`aec0665`）。
- [x] 流水线 `52575882502` 重跑发布成功；生产 `/api/miniapp/tools/battles`、`/api/miniapp/tools/stand`、`/api/miniapp/activity-groups/:id` 未登录 401 已上线；模拟器验证替身面板真实缓存“琥珀天秤”、战斗记录空态、两个计算器、小工具中心。
- [ ] 真实配置并发布一个活动编组，在 Web 与小程序验证分组查看和本人席位高亮（生产写操作需管理员在 Web 执行）。

## 1. 页面与真实数据接口（已推送 / 已上线）

- [x] `miniprogram/app.json` 注册四个主页面 `home / team / dragon / profile`，以及二级页 `auction / rank / audit / allies`；旧版 `activities / announcements / announcement / results` 保留。
- [x] 底部导航改为首页 / 队伍 / 猎龙 / 我的四 Tab，按服务端返回的 `tabs / pages` 渲染。
- [x] 首页重建分区：本周怪物讨伐、俱乐部事务（拍卖排期 / 竞技榜单 / 出勤核对 / 盟友名录）、活动报名签到入口。
- [x] 队伍、猎龙、拍卖排期、竞技榜单、出勤核对、盟友名录、个人中心页面接入真实数据读取。
- [x] 小程序 `services/api.js` 新增 `getProfile()`、`getDataSections()`、`getDataSection()`；`utils/data-view.js` 做原型数据映射。
- [x] 主项目新增 `/api/miniapp/profile`、`/api/miniapp/data`、`/api/miniapp/data/:section`；会话返回 `tabs`；栏目权限继续走 Web 菜单和成员身份，出勤核对仅 staff。
- [x] 迁移原型图标与 `miniprogram/styles/prototype.wxss` 样式基础。
- [x] 小程序 UI 已提交并推送（`adb7da3`）；主项目只读数据接口已提交（`9edeb82`）并经流水线 `52556969633` 发布成功，正式域名 `https://liulanggezi.online` 已生效。
- [x] `npm test` 35 项通过；主项目 verify 40 项单测通过；微信开发者工具 CLI preview 编译成功（约 307.2 KB）。
- [x] 模拟器以真实线上成员“肉王”进入新版首页并验证真实数据。
- [x] 主项目自动流水线已临时禁用，全部开发完成后恢复并统一跑最后一次。
- [ ] 逐页视觉核对与其余页面模拟器/真机联调尚未完成，不能把“代码已接入”写成“验收通过”。

数据查询接口保持只读；周常回复与拍卖 / 队伍反馈写接口已实现（待最终流水线发布）。出勤核对复用了讨伐回复与实到记录，但没有修改入口。

## 2. 原型交互（进行中）

- [x] 周常讨伐回复：两场联动、常规安排弹层、保存回显已实现；主项目接口 `PUT /api/miniapp/data/hunt/reply` 已提交 `62ed18e` 并随流水线 `52559964630` 上线。
- [x] 拍卖确认：确认参加 / 无法参加及回显已实现；主项目接口 `PUT /api/miniapp/data/feedback` 已提交 `c7c8e23` 并随流水线 `52559964630` 上线。
- [x] 队伍确认：确认参加 / 无法参加及回显已实现；同上写接口。
- [ ] 用真实成员账号在体验版做一次回复 / 确认 / 回显的端到端验证。
- [x] 深色外观：个人中心开关、`.theme-dark` 配色、全页面生效与持久化（42 项小程序测试通过）。
- [ ] 猎龙调线 / 队伍职责调整：原型标注为“指挥演示 / 仅保存在本机 / 调整不对外发布”，后端无数据模型，当前按真实数据只读展示，不伪造写入。
- [ ] 原型弹层、空态、错误态和细节视觉逐页对齐。

原型里的演示按钮不等于小程序已经具备对应能力；先补真实接口和权限规则，再验收交互。

## 3. 保留功能回归

- [x] 旧版页面仍保留，并在个人中心“常用入口”按权限展示活动报名 / 签到、公告、活动结果名单等入口。
- [ ] 新导航下回归微信 OpenID 首次绑定与自动登录。
- [ ] 新导航下回归报名 / 取消报名、当天签到及与 Web 的同步。
- [ ] 新导航下回归公告列表 / 详情、结果名单和权限跳转。
- 说明：此前真实账号通过的是旧版“活动 / 公告 / 名单”页面，验证结果不覆盖重构后的四 Tab UI 和原型交互。

## 4. 测试、真机与发布准备

- [x] 小程序 `npm test`（42 项，含 theme 测试）通过；主项目 verify（40 项）通过；全量回归通过。
- [x] 微信开发者工具 CLI preview 编译成功（约 327.0 KB 含深色主题）；模拟器真实首页已通过。
- [x] 交互后端改动：本地 `npx tsc --noEmit`、`scripts/miniapp-api.test.mjs` 通过；最终流水线 `52559964630` 成功（verify 40 项、全量回归含 miniapp-smoke 写接口覆盖、发布）；生产 PUT 接口未登录返回 401（已上线）。
- [ ] 逐页重测模拟器 / 真机。
- [x] 首页浅色与个人中心深色已在模拟器用真实生产账号验证（`wechat-final.png`、`wechat-profile-dark.png`）。
- [x] 到期对齐修复已完成：弹层层级、底栏激活态与返回、首页回执 / 弹层、出勤核对、榜单、队伍 / 猎龙 / 拍卖 / 我的 / 盟友文案与展示；`npm test` 42 项通过，CLI preview 约 344.5 KB（`c17caf8`）。
- [ ] 上传新的体验版并做真机确认（新 UI、真实数据、登录、报名签到、交互、深色外观）。
- [ ] 在正式小程序 `wx818eecb58f2b3c69` 后台确认 request 合法域名 `https://liulanggezi.online`。
- [ ] 如重置过 AppSecret，确认新值仍对应 `WX_APP_SECRET`；生产 AppSecret 不得写入仓库或文档。
- [ ] 把 `呵呵怪` 加进正式小程序“体验成员”（如需）。
- [ ] 准备未绑定微信的审核测试成员账号，确认其在 Web“账号管理”为“未绑定”。
- [ ] 更新用户隐私保护指引，说明微信 OpenID 与俱乐部账号的绑定用途。
- [ ] 完成小程序备案、填写审核备注、提交审核后发布。

## 当前本地状态

- 小程序仓库：`C:\Users\Tingyu Huang\Documents\deepseek-harness\default-workspace\pigent-miniapp`；`miniprogram/config.js` 为 `remote` + `https://liulanggezi.online` + `guildId: 1`；最新提交 `9dcc1ad`（0.2.6，已推 `origin/main`，工作区干净）。
- 当前 AppID：正式小程序 `wx818eecb58f2b3c69`；`wx6be8fe1fb73d0236` 是小游戏，`wx6d218e1527fd0cc7` 是临时测试号，均不可用于上线。
- 0.2.5 / 0.2.6 改动已按 4 个提交推送 `origin/main`（`d1ce56e`、`52a9be0`、`783efba`、`9dcc1ad`，HEAD `9dcc1ad`）；0.2.5 为待修版，0.2.6 已修复双列布局与分线页返回并上传为开发版本，设为体验版 / 提审 / 发布仍待管理员扫码后在公众平台操作。
- 主项目 `C:\Users\Tingyu Huang\Documents\deepseek-harness\default-workspace\pigent` 最新已发布提交为 `8152979`（活动拖拽编组板，流水线 `52592776173`）；此前 `52575882502` 上线工具接口与活动编组、`52569178097` 上线成员编辑接口。详见根目录 `LOCAL_DEV.md`。
- 旧版浏览器预览：`npm run preview` → `http://127.0.0.1:4173/`，仅旧 UI 与旧接口，不含新数据接口，不能作为重构验收依据。
- 小程序 `mock` 数据源尚未覆盖新数据栏目，会提示使用远程接口。
- 微信开发者工具 2.02.2612010 已安装并登录；本次上传使用 IDE 服务端口 `31987`；启动前清除进程中的 `ELECTRON_RUN_AS_NODE=1`。真机 / 体验版验证仍待完成。
- 生产 AppSecret 只在 GitHub Secrets 和服务器 `/opt/pigent/.env.wechat`（0600），不在仓库、文档或聊天记录中。

剩余项与优先级见 `TODO.md`；已达成的历史事项见 `DONE.md`。
