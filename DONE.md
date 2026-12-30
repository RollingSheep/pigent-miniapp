# DONE

> **当前结论：功能开发阶段重新进行中。旧版页面保留，但不作为原型对齐完成依据。**
>
> 当前主线是以 `C:\Users\XRF\Downloads\PIGENT_小程序体验版.html` 为唯一 UI/功能规范的整体重构。完成度不再用百分比表示；本轮页面和真实只读数据接口已推送并上线，但交互、视觉验收、真机与提审尚未全部完成。

## 最新进展：伤害工具箱原生重写与成员属性面板（2026-12-30）

> 状态（2026-12-30 17:46 更新）：**用户否决 web-view / iframe「挂网页」，已改为小程序原生 UI 重写 9 模块（路线 B）+ 已上线的成员属性面板。已在 DevTools 模拟器完成 parity 与连招/职业修正验证。连招模拟（240 秒「三星云一键连招」）仅在学徒 + PVE 桩子测试提供；PVE 魔女、PVP 只做单技能；默认职业跟随成员档案（学徒/魔女，其他默认学徒），手动选择写 `classTouched` 本地记忆。开发版 `0.1.4` 已上传（2026-12-30 17:46:06，TOTAL `1248898` bytes / 1219.6 KB，备注「聚合版本1.4：连招仅学徒PVE，默认职业跟随档案并记住选择」）；`0.1.3` 为 parity 版、`0.1.2` 为 parity 前版本、`0.1.1`（web-view 版）已废弃。待管理员设为体验版、真机验收。**

- [x] **连招口径与默认职业修正（2026-12-30，用户反馈“把木桩连招放到 PVP 了、只有学徒有连招、默认职业要跟档案、本地缓存要记住、Web 是否一起改”）**：连招模拟（240 秒「三星云一键连招」）**仅在学徒 + PVE 桩子测试**提供；PVE 魔女只有「单技能」；PVP（任何职业）只有「技能」单次完整期望（基准 4,225.38），不再出现连招 / 连招构成 / 期望秒伤切换；旧缓存里 PVP / 魔女的 `metric: 'combo'` 自动归一为 `skill`。默认职业读取 `/api/miniapp/profile` 的 `member.path || cls`（学徒→学徒；魔女及刺客/刺客途径等别名→魔女；其他 / 失败→学徒）；手动选职业写 `classTouched: true` 并本地记忆（`pigent_damage_calc_v3_state`，PVE/PVP 各自保存），未手选则每次跟随档案，旧缓存无 `classTouched` 视为未手选，「恢复默认」回档案职业。结果/拆解/分段/文案不再在 PVP、魔女中展示连招；指标切换仅在多选项时显示。Web `public/damage-ui-damage.js` 同步修复（`/api/member/me`、PVP 单技能、`classTouched`；缓存版本 pve/pvp v3、materials/synthesis v2、app.js v91 / damage-calculator v7）。
- [x] **连招/职业修正验证（2026-12-30 17:41–17:46，DevTools + Node）**：成员「肉王」（魔女）进入 PVE/PVP 默认魔女单技能、无连招；PVE 切学徒出现「连招秒伤 / 单技能」并默认 67,164.4（3 行拆解 + 10 行连招构成）；PVP 学徒仍仅「技能」19,132.50、无连招；reLaunch 后保留上次职业（`classTouched: true`），PVP 未手选仍跟随档案；PVE 学徒单技能 31,919.45 正常；console 无 error。`npm test` **85/85**（新增 6 项连招/职业/缓存测试）、`node --check` **66/66**。截图在 `.preview-screens/calc-fix/`。
- [x] **方案纠偏（用户明确要求）**：不再用 web-view 打开 Web 伤害计算页；改为原生 WXML / WXSS / JS 重写 9 模块，只复用主项目逻辑 / 数据。原路线 C 的 `ticket` / `open` 票据 SSO 已撤回（服务端删除接口、`gateToken` 不再导出、`miniapp-smoke` 移除 SSO 断言）；业务域名 `liulanggezi.online` 不再需要。
- [x] **原生页面（进行中，以最终文件为准）**：`pages/damage-tools/index`（9 模块卡片 + 旧版占卜家入口，已由 web-view 页改为原生）；`pages/damage-calc/index?mode=pve|pvp`（桩子测试 / PVP属性分析，含自身 PVE/PVP 面板、截图上传识别、单技能 / 连招计算）；`pages/damage-query/index?kind=skills|puppets|seals`；`pages/damage-materials/index?tab=compare|synthesis`；`pages/damage-combos/index`；`pages/damage-pity/index`。全部原生 + `styles/prototype.wxss` / `app-topbar` / 主题，无 web-view / iframe / 外部资源；旧 `pages/damage/index`（占卜家）保留为旧版入口。
- [x] **共享逻辑 / 数据（CommonJS，`miniprogram/utils/`）**：`damage-engine.js`、`damage-engine-data.js`、`damage-materials-logic.js`、`damage-query-data.js`、`damage-combos-data.js`、`damage-pity-data.js`（另有 `damage-materials-view.js` 等视图辅助）；数值基准与 Web 一致（PVE 单技能 13589.21 / 连招 29001.3；PVP 4225.38 / 8657.9），由新增 `tests/damage-native.test.mjs` 断言。
- [x] **成员属性面板（已上线，Web + 小程序原生页共用）**：服务端 API / 表不变：`GET/PUT /api/miniapp/damage-panel`、`POST /api/miniapp/damage-panel/ocr`，表 `member_damage_panels`，DeepSeek 视觉只抄录可见标签→原文数值 + `public/damage-panel.js` 确定性映射。原生 `damage-calc` 面板卡片：提示「请进入游戏角色页面，点击右下角「详细属性」进入后再截图；屏幕大小不同可能需要 2–3 张，覆盖基础 / 攻击 / 防御」；`wx.chooseMedia` 逐次添加最多 3 张 → base64 data URL → OCR → 自动合并 PVE / PVP 并入库；手改防抖 `PUT`；打开从成员档案载入。Web 端 PVE / PVP 面板上传 / 加载 / 保存保留。
- [x] **生产 OCR 实测（服务端）**：用户 3 张真实「详细属性」截图经 DeepSeek 视觉 5.2s 识别，42/42 标签（45 个 canonical 属性）全对并自动入库，GET 回读一致（针对服务端 OCR，不等于小程序原生页面已验证）。主项目流水线 `52706709584`、`52708119569` 成功，面板 API 已上线。
- [x] **Web parity 补齐（2026-12-30，用户反馈“功能少一点、没有结算拆解”）**：`damage-calc` 新增结算拆解卡（连招摘要 3 行 + `result.breakdown` 全部 14 项 label/note/display+unit）、连招构成（`combo.rows` 10 行：次数/均值/研习覆盖/总伤/占比）与单技能分段明细（投影名映射、条件标签、可展开）、指标切换（PVE 连招秒伤/单技能；PVP 期望秒伤/技能）+ 6 项概率/比率 + 平均段伤/冷却/战斗等级、配装建议（推荐破防固定值、91/93/95% 穿刺所需与差距）、高级配置（天赋闪现/巡逻、序列层、星空能量、各层勾选；封印物三槽；目标 12+4 属性与手动调整标记；技能高级参数 `hitTargets/fullTargets/factionBase/comboBonus/rank`）与 v3 持久化（兼容 v2）；`damage-query` 移植简化期望估算（技能/秘偶/封印物，与 Web 公式逐项一致）、筛选/搜索/选中/估算输入持久化（`pigent_damage_query_v1:<kind>`）并修复 `record_exile.panelSamples` 空白卡；`damage-combos` 补齐 6 分面（人脉/秘偶/封印物/赛季/序列/流派）+ 仅推荐/可复制/未公开筛选 + 连招码搜索；`damage-materials` 新增逐词条对比拆解（A/B 条数、数值合计、PVE/PVP 贡献、A−B 差值、领先方；特殊/非伤害词条单列）、合计/基准双口径与双目标渲染、合成概率/保底/全档位总览；`damage-pity` 新增装备保底/非凡物质保底分区、愚者 4+4 规则补全、恩赐参考。数值基准未变（PVE 13589.21 / 29001.3；PVP 4225.38 / 8657.9）。
- [x] **独立对齐审计（`parity-auditor`，只读核查）**：数据/计算/服务端字段全部 PASS，无数据/公式差异——引擎数据 17 导出逐值 deep-equal（SEALS 12 / SKILLS 47 / TARGET_PRESETS 9 / TALENT_TREES 2 等）；引擎 40 导出、853 组 state 全量 deep-equal；Query 快照 deep-equal（46 技能 / 22 秘偶 / 48 封印物 / 17 属性定义）、估算 4,869 组 deep-equal；Combos 35 条 + 筛选 99 组；Pity 210 组；Materials 63 导出 + 427 组行为；服务端面板 20 字段 = 小程序 PVE∪PVP 18+18，label/unit/step/hint 全同；WXML 绑定/事件静态扫描 0 缺失；无 web-view/iframe/外链。审计发现 2 项低危（Query 持久化、`record_exile.panelSamples` 空卡）已在本版修复。剩余仅等价/交互简化：查询保留列表+搜索（无 Web 快捷下拉）；`rank` 仅选中 `record_exile` 时显示；逐词条按类型合并对比而非逐 entry；目标字段拆 12+4 vs Web 10+6（16 字段同）；百分比小数位略异；`calculateMarginalGains` 未展示（Web 也未展示）。审计报告为临时文件 `/tmp/damage-tools-parity-audit.md`（不入库）。
- [x] **parity 模拟器验证（2026-12-30 17:03–17:15，DevTools）**：`damage-calc` PVE/PVP 结算拆解/连招构成/高级配置渲染正常，metric 切换、天赋勾选重算（67,164.4→60,527.9→恢复）、目标/封印物/技能高级参数传播均生效；`damage-query` 技能/秘偶/封印物估算与持久化（`nebula_aria` attack 4696、研习勾选重开页面恢复，期望 11239.3）、`record_exile` 面板样本两卡（28 级 · 攻击 3747 → 2771/5 段/3553；5134 → 4247）显示正常；`damage-combos` 分面筛选、`damage-materials` 拆解、`damage-pity` 分区均正常；console 无 error/exception。
- [x] **版本**：`0.1.1`（web-view + 票据 SSO）**已废弃，不要设为体验版**；`0.1.2`（原生初版）、`0.1.3`（parity 版，17:15:25，TOTAL 1245939 bytes）为历史版本；**`0.1.4`（连招/职业修正版）已上传开发版**：2026-12-30 17:46:06（HKT），TOTAL `1248898` bytes（1219.6 KB，2MB 主包内），AppID `wx818eecb58f2b3c69`，备注「聚合版本1.4：连招仅学徒PVE，默认职业跟随档案并记住选择」，`package.json` version 已为 `0.1.4`；exit 0（本机日志 `/tmp/miniapp-upload-0.1.4.log`）；**待管理员设为体验版**。
- [x] **本地复跑（2026-12-30 17:46）**：`npm test` **85/85** 通过（71 + `tests/damage-native.test.mjs` **15 项**；新增连招/职业/缓存测试：classFromPath / comboAvailable / metricOptions、档案职业默认与 `classTouched` 持久化、旧 combo 归一、PVE 学徒基准 13589.21 / 29001.3、PVE 魔女与 PVP 不计算连招、PVP/魔女输出无连招文案）；`node --check` **66/66**；JSON 校验、`git diff --check` 通过；`miniprogram/` 无 web-view/iframe/innerHTML。
- [x] **模拟器实机验证（2026-12-30 16:25–16:26，DevTools）**：`damage-tools` 原生 9 模块入口页正常；`damage-calc` PVE/PVP 均从成员档案读到「肉王」面板（攻击 13188、破防 4931/41.5%、暴伤 164.2%、怪物/途径专攻等；PVE 连招 67,164.4 / PVP 38,335.7），提示文案与截图识别区正常；`damage-query` 技能 46 / 秘偶 22 / 封印物 48 及详情正常；`damage-combos` 35 条、筛选与展开正常；`damage-pity` 16 档 + 愚者 + 恩赐正常；`damage-materials` 对比与合成两 tab 正常；console 无 error/exception。修复了 `.tiny` 与原型图标尺寸类冲突导致的文字裁切（页面级 `.tiny{width:auto;height:auto}`）。（该次为连招口径修正前的基础验收；修正后复验见上）
- [ ] **待真机 / 待人工**：原生 `wx.chooseMedia` 相册选图 → OCR → 自动填 PVE/PVP 的真实点击（选图/读文件/识别/自动保存链路由页面级 mock 与生产 OCR 实测分别覆盖，未在真机一次点通）；手动修改面板 800ms 防抖 PUT / 读取成员档案实点；长码滚动/复制、亮暗主题与 iOS/Android 布局。
- [ ] **待办**：① 管理员在微信公众平台把 **`0.1.4` 设为体验版**；`0.1.1` / `0.1.2` / `0.1.3` 不要设为体验版、按需删除；② iOS / Android 真机验收（9 模块、选图 OCR、估算输入、连招复制、主题 / 返回 / 滚动、面板跨端读取、**魔女/学徒默认职业与 PVP 无连招**）；③ 业务域名不再需要。
- [ ] **已知限制**：原生伤害页使用自己的 `wx` 存储键，与 Web localStorage 不互通；PVE / PVP 自身面板已入库所以跨端互通；其它本地存储（技能 / 目标 / 天赋 / 封印物 / 物质方案 / 保底记录 / 主题）各自独立。AI 视觉未配置时 OCR 返回 `501`（可手填）；识别失败 / 无字段 `422` 且不覆盖旧数据。包体随原生逻辑 / 数据增大，需跟踪实际上传报告。

## 最新进展：0.1.0 统一版本上传与版本整理（2026-12-30）

- [x] **版本整理背景**：微信后台曾同时出现两个开发版本：`0.2.11`（2026-12-30 10:33:57，开发者 睡觉小人，描述“修复小程序租户由服务端账号解析，首页/个人中心不再预填主会名”；11:00 的后台截图显示其已被管理员设为**体验版**）与 `0.0.2`（10:41:45，开发者 呵呵怪，默认备注）。仓库记录显示 `0.2.11` 上传自 `21a03bb`；本机 10:41 上传 `0.0.2` 时仓库 HEAD=`21a03bb`、工作区干净，是沿用默认版本号的重复上传，**不是另一套代码**，两者无代码分叉。
- [x] **统一版本**：以当前 `main`（`miniprogram/` 代码与 `21a03bb` 相同）为唯一基线，2026-12-30 11:05:43（HKT）首次上传开发版 **`0.1.0`**；11:29:05（HKT）按用户要求**重传同一版本号 `0.1.0` 覆盖**，项目备注改为 **“聚合版本1.0”**（此前描述“统一版本 0.1.0：多会租户按登录账号归属；含 0.2.1–0.2.11 全部改动”被覆盖）。最终有效上传：AppID `wx818eecb58f2b3c69`，TOTAL **`555.7 KB` / `569061` bytes**（`--file-size true`），exit 0；本机日志 `/tmp/miniapp-upload-0.1.0-desc.log`（未入库）。`package.json` 的 `version` 同步为 `0.1.0`。
- [x] **验证**：`npm test` **71/71** 通过；`node --check` 47/47；模拟器首页 / 小工具页正常渲染，console 无 error；生产接口返回正常。
- [ ] **后台整理（需管理员）**：CLI `upload` 只生成开发版。请在微信公众平台「版本管理」把 **`0.1.0` 设为体验版**，并删除旧的 `0.0.2`、`0.2.11`（开发版本的下拉菜单有“删除”；先设 `0.1.0` 为体验版再删旧的），整理后只保留 `0.1.0`。
- [x] **小工具 UI 变化说明（用户已确认保留）**：当前 `0.1.0` 的小工具页是 0.2.6（`d1ce56e`）起的两列卡片 + 6 个常用工具（伤害计算、成本计算、攻略 / 推荐配置、战斗记录、替身面板、猎龙分线），去掉了旧版“工具箱”介绍卡、13 项列表式入口与“更多只读查询”区块（7 个查询入口改从首页 /「我的」进入；其中「盟友名录」页面在 0.2.7 已下线，后端 `data/allies` 仍保留）。这是 0.2.5 / 0.2.6 的小工具精简改动，**不是**本轮多会租户修复引入；**用户 2026-12-30 确认保留当前 UI，不恢复旧版**。
- [ ] **体验版验收**：用分会账号登录，确认首页 / 个人中心显示分会名（不闪现主会名）、成员 / 榜单 / 页面权限均为分会数据；主会账号正常；回归 0.2.10 分组提示、0.2.9 报名→分组与抽奖卡片。
- **交接文档**：主项目 `docs/miniapp-tenants-handoff.md`（多会租户设计、兼容性、验证、发布与后续事项）。

## 最新进展：0.2.11 多会租户由服务端按账号解析（2026-12-30）

- [x] **请求不再指定租户**（`miniprogram/services/api.js`）：移除请求 URL 上的 `?guildId=` / `&guildId=` 拼接；`/api/miniapp/*` 当前公会由服务端按 Bearer token 对应账号的归属决定（`users.guild_id`，缺失时按绑定成员的公会），客户端传入的 `?guildId=` / `X-Guild-Id` 会被服务端忽略。旧版小程序即使仍固定携带 `?guildId=1`，分会账号登录后也会进入分会。
- [x] **首页 / 个人中心不再预填主会名**（`pages/home/index.js`、`pages/profile/index.js`）：`clubName` 初始值与兜底值由硬编码「廷根流浪鸽子」改为空串，加载后显示 `profile.guildName`（以服务端返回为准），避免分会成员在资料返回前闪现主会名称。
- [x] **配置与文档**：`miniprogram/config.js` 注释与 `README.md` 多会租户说明同步更新——远程模式由登录账号归属决定公会，`guildId` 仅用于本地 mock；`wx-login` / `bind` / `login` 按账号归属落到对应公会，响应 `user.guildId` 为实际租户。代码提交 `21a03bb fix(miniapp): let server resolve tenant from account`（5 files changed，+14 / −8），已推送 `origin/main`。
- [x] **验证**：`npm test` **71/71** 通过（2026-12-30 复跑，exit 0；`reports/miniapp-test-0.2.11.log`；原 52 项 + 抽奖结果通知 19 项）；`node --check` 47/47；上传时工作区干净、HEAD = `origin/main` = `21a03bb`。**未做真机 / 模拟器 UI 走查**。
- [x] **开发版 `0.2.11` 上传成功**：2026-12-30 03:33:59（Europe/Berlin），TOTAL **`558.0 KB` / `571412` bytes**（较 0.2.10 的 `571562` bytes 少 150 bytes），AppID `wx818eecb58f2b3c69`；日志 `reports/miniapp-upload-0.2.11.log` 记录 `√ Using AppID`、TOTAL 表、`√ upload`（exit 0），`reports/miniapp-upload-0.2.11-info.json` 的 `size.total=571412` 与日志一致；描述「修复小程序租户由服务端账号解析，首页/个人中心不再预填主会名」；代码提交 `21a03bb`（5 files，+14 / −8）。日志第 2 行 `System.Management.Automation.RemoteException` 是 PowerShell 捕获原生 stderr 的包装文本，不是 CLI 报错；CLI 不回显 `--version` / `--desc`，版本号与描述以本次调用参数为准。详见 `reports/release-0.2.11/README.md`。
- [ ] **体验版 / 提审 / 发布仍待管理员扫码**：CLI `upload` 只生成微信后台开发版本，**0.2.11 目前不是体验版**；`0.2.5`–`0.2.10` 均为历史开发版，不要选。
- [ ] **未完成 / 边界**：需在体验版用分会账号验证首页 / 个人中心不闪现主会名、加载后显示分会名，主会账号正常；0.2.10 的分组「自行搭配」/ 统战指挥与初版编组发布仍需管理员复核，0.2.9 报名→分组、抽奖通知需回归；真机走查待办。**0.2.11 仍非合规精简版**（抽奖通知、AI 替身、UGC、隐私、备案等审核风险仍在，见 `reports/release-0.2.6-handoff.md` §四）。

## 最新进展：0.2.10 分组自行搭配提示、统战指挥与初版编组导入（2026-12-30）

- [x] 分组页：管理未安排的人脉 / 秘偶显示「自行搭配」，新增说明「以下席位中人脉 / 秘偶未填写 = 由成员自行搭配（管理未作安排）」；空位仍显示预设或「未配置」。
- [x] 明镜魔方显示为「团长 + 统战指挥」（仍是一团团长，不替代团长）；银骑士·灵、维克托·布莱恩仍为二团/三团团长；全部显示战士。
- [x] 成员档案人脉/秘偶：按表写入非空字段，表空白保留原值（最终 state rev 2601；50 人变更、13 人空白项保留、8 名表外成员不动；写前/中间/最终快照已保存）；表中 6 处职业与档案不一致仅报告未改。
- [x] Web 初版编组（2026-12-30 高原战 20:45）：已保存草稿 75 行（72 成员 + 3 空位预设），战士→坦克 12 人、观众→治疗 17 人，其余留空，三位团长均在位；**未发布**，等待管理员复核。详见 `reports/roster-import-20261230/README.md`。
- [x] 开发版 **0.2.10** 上传成功：2026-12-30 02:11:21，TOTAL `558.2 KB` / `571562` bytes，AppID `wx818eecb58f2b3c69`，`√ upload`、exit 0；代码提交 `c216517`；`npm test` 71/71、`node --check` 通过；模拟器验证自行搭配、职责、统战指挥展示。
- [ ] 体验版 / 提审 / 发布仍待管理员扫码；初版编组需管理员确认后在 Web 活动调度点发布。**0.2.10 仍非合规精简版**。

## 最新进展：0.2.9 首页报名直达分组与抽奖结果通知（2026-12-30）

> 需求口径（以用户最新要求为准）：**首页不做签到、只做报名**；报名成功后立刻跳转分组页，展示应去一团/二团/三团、第 N 队、几号位、固定团长、职业/职责/人脉/秘偶。早先的“首页直接签到 + 签到后自动展示分组”方案已撤除，不在 0.2.9 中发布。

- [x] **首页只做报名**（`pages/home/index.{js,wxml,wxss}`）：状态映射为已请假 / 已报名 / 未报名可报名 / 已截止 / 不可报名；可报名场次显示「立即报名」，已报名显示「已报名」+「查看我的分组」；报名调用 `api.signupActivity(id, 'yes')`（`PUT /api/miniapp/activities/:id/signup`），按活动独立防抖、失败内联提示可重试；成功后**立刻跳转** `/pages/activity-group/index?...&from=signup`；无 `activities` 权限只读展示、不发报名请求；首页无签到入口/签到文案；保留活动日程、最新公告、快捷入口、底栏与 0.2.8 入口去重。
- [x] **分组页展示**（`pages/activity-group/index.{js,wxml,wxss}`）：展示中文团名（一团/二团/三团）、第 N 队、N 号位、**固定团长**（一团 明镜魔方、二团 银骑士·灵、三团 维克托·布莱恩，默认战士）与本人职业 / 职责 / 人脉 / 秘偶；数据来自 Web 后台**已发布**的 `activity_groups`；未发布（`groupPublished=false` 或接口 404）显示「报名成功，分组尚未发布」+ 刷新；已发布但无本人席位、`contact`/`puppet` 为空有明确兜底；保留下拉刷新、亮/暗主题与按团→队→6 席总览；从首页进入改用 `api.requirePage('home')`，普通在会成员报名后可直接查看。
- [x] **抽奖结果通知**（新增 `components/raffle-notice/`、`utils/raffle-notice.js`、`tests/raffle-notice.test.mjs`；改 `pages/notifications/*`）：**只在「我的通知」顶部**显示独立卡片，首页无抽奖卡片；数据来自网页后台抽奖记录（`raffle_history`）→ 现有 `GET /api/miniapp/results`（`api.getResults()`），按**最新一期**（同标题 + 上海发布日期）聚合；当前生产 56 场 → 12/13 期 27 条去重后 **40 位**中奖（首位 `空明禁心`，奖品月卡，共 56 场）；无 `results` 权限或接口失败时静默隐藏，不影响个人通知未读数 / 已读 / 全部已读；「查看全部」跳 `/pages/results/index`。未改 `app.json`、`services/api.js` 与后端。
- [x] **验证**：`npm test` **71/71** 通过（exit 0；原 52 + 抽奖通知 19）；`node --check` 47/47；独立只读桩 75 项（首页 26 + 分组页 23 + 通知页 17 + 抽奖组件/util 9）通过；模拟器实拍通知页亮/暗抽奖卡片、首页已报名与分组 pending，控制台无 error；`reports/release-0.2.9/home-checkin.md`、`qa-raffle.md`、`recon.md`、`ux-plan.md`、`static-audit.md` 已落盘。
- [x] **上传与推送**：开发版 `0.2.9` 上传成功（**最终以第二次上传为准**：2026-12-30 01:40:27，TOTAL **555.9 KB** / **569282** bytes，AppID `wx818eecb58f2b3c69`，日志 `reports/miniapp-upload-0.2.9.log` 记录 `√ upload`、exit 0；`-info.json` 的 `size.total=569282` 一致；描述「首页只做报名，报名成功跳转我的分组查看团/队/团长/技能；新增抽奖结果通知(网页后台数据)」）。首次上传（01:37:14，555.8 KB / 569172 bytes）已修补后被覆盖，不作为最终候选。源码已提交并推送 `origin/main`：`b8b4358 feat: home signup routing to own group and raffle result notice`（17 files changed，2090+ / 139-）。
- [ ] **后台体验版 / 提审 / 发布仍待管理员扫码**（CLI 上传只生成开发版；`0.2.5`–`0.2.8` 均为历史开发版，不要选）。
- [ ] **未完成 / 边界**：抽奖通知「查看全部 → 结果页 → 返回」模拟器实点未完成（行为测试 C1/B9 与代码覆盖）；生产当前无已发布编组（9 场全 404），分组展示由 mock / 注入样本验证；首页已报名态与分组 pending 为模拟器实测，**未报名『立即报名』按钮与报名成功自动跳转由静态审计 + Node 桩覆盖，未在真实生产账号点报名写入**；`static-audit.md` 已按 01:40:27 二次上传口径更新为 PASS；真机走查待办。
- [ ] **审核风险仍在**：0.2.9 仍不是合规精简版——通知页主动展示抽奖结果（来自 `raffle_history` 的奖品 / 中奖名单）使抽奖风险更突出；AI 替身、UGC 自由文本、隐私首屏告知、备案 / 域名 / 测试账号等 P0 项均未整改；详见 `reports/release-0.2.9/README.md` §6 与 `reports/release-0.2.6-handoff.md` §四。

## 最新进展：0.2.8 个人中心「常用入口」去重（2026-12-30）

- [x] 「常用入口」由 12 项精简为 6 项：个人事务（我的档案 / 编辑资料、我的通知、请假申请）+ 公会资料（成员名录、活动结果名单、全部公告）；从个人中心移除与首页/小工具重复的活动报名 / 签到、白鸽拍卖、竞技榜单、出勤核对、猎龙分线、攻略 / 推荐配置。
- [x] 模拟器亮/暗主题验证通过，控制台无 error，`npm test` 52/52；开发版 `0.2.8` 上传（TOTAL `529.5 KB` / `542193` bytes，日志 `reports/miniapp-upload-0.2.8.log`）；后台体验版/提审/发布仍待管理员扫码。

## 最新进展：0.2.7 页面导航调整（2026-12-30）

- [x] 竞技榜单页新增「更多排行」预留区：**掌上诡秘** 与 **全服务器俱乐部排行** 两个预留位（暂不跳转/不展示数据，待接入 AppID 与全服榜数据）。
- [x] 首页快捷入口与「我的」常用入口：**盟友名录 → 猎龙分线**；**拍卖排期 → 白鸽拍卖**（四字品牌名暂定）；`pages/allies` 页面文件与 `app.json` 注册已移除，工具页分线入口同步更名「猎龙分线」。
- [x] 猎龙分线页顶部增加 **最迟进线时间 19:51** 高亮提示；正常从工具/首页/我的进入时顶栏显示返回箭头（模拟器实测）。
- [x] 模拟器亮/暗主题逐页验证通过，控制台无 error；`npm test` 52/52 通过。开发版 `0.2.7` 已上传（TOTAL `529.4 KB` / `542091` bytes，日志 `reports/miniapp-upload-0.2.7.log`）；后台体验版/提审/发布仍待管理员微信扫码。
- [ ] 0.2.7 真机新页面、新头像与返回箭头点按验收；后台提审/发布。

## 最新进展：小工具页精简、头像替换与开发版 0.2.6 上传（2026-12-30）

- [x] 小工具页精简：`pages/tools/index` 由 13 个入口（5 工具 + 8 个只读查询）收敛为 6 个常用工具——伤害计算、成本计算、攻略 / 推荐配置、战斗记录、替身面板、分线查询（攻略按 `pages` 权限过滤）；移除俱乐部总榜、成员名录、出勤核对、盟友名录、活动报名 / 签到、俱乐部公告、活动结果名单 7 个查询入口（仍可从首页 /「我的」进入）。
- [x] 个人中心头像替换：`miniprogram/assets/portrait.png` 换为用户提供的黑底白标头像（512×512 PNG，11310 bytes），适配个人中心圆形显示；公众号头像多尺寸导出另存 `wechat-avatar/`（位于 `miniprogramRoot` 之外，不进入小程序包）。
- [x] `0.2.5`（待修版）：2026-12-30 00:24（Europe/Berlin）CLI `upload` 成功（exit 0），版本 `0.2.5`（上传参数 `--version 0.2.5`，描述「精简小工具页；更新个人中心头像」），AppID `wx818eecb58f2b3c69`；日志 `reports/miniapp-upload-0.2.5.log` 记录 `√ upload`、TOTAL `530.6 KB`（`543351` bytes）。但模拟器实测小工具页 6 张卡片掉成单列纵向排列（各 176×122、grid 360×777），未达预期的两列三行；疑似 `calc(50% - 9rpx)` 加 18rpx gap 取整后总宽 361px 超出内容宽 360px 触发换行。**0.2.5 为待修版，不要当作最终版。**
- [x] 修复：`miniprogram/pages/tools/index.wxss` 的 `.toolGrid` 改为 `justify-content: space-between` + `gap: 18rpx 0`，`.toolCard` 宽改为 `calc(50% - 12rpx)`；`miniprogram/pages/dragon/index.wxml` 的 `app-topbar` 增加 `back="{{true}}"`，补上分线查询页返回箭头。
- [x] `0.2.6`（修复版）：2026-12-30 00:28 CLI `upload` 成功（exit 0），版本 `0.2.6`，描述「修复小工具双列布局；补充分线页返回」，AppID `wx818eecb58f2b3c69`；日志 `reports/miniapp-upload-0.2.6.log` 记录 `√ upload`、TOTAL `530.7 KB`（`543438` bytes）；`reports/miniapp-upload-0.2.6-info.json` 的 `size.total=543438` 与之一致。本次只生成微信后台**开发版本**。
- [x] 上传前 0.2.5 的 CLI `preview` 退出码 0，TOTAL `530.6 KB`（`543351` bytes），与上传日志一致（`reports/ide-ready-0.2.5.json`）；`npm test` 52/52 通过（exit 0，含 10 项雷达图测试）。
- [x] 0.2.6 模拟器亮/暗主题布局与控制台复验：`reports/tools-page-0.2.6.jpg` 与 `reports/tools-page-0.2.6-dark.jpg` 均显示两列三行、6 个入口完整显示；控制台无 error/exception/fail（仅既有性能提示）；详见 `reports/tools-visual-qa.md`。分线页返回箭头真实点按与新头像真机渲染仍待体验版复核。
- [ ] 在微信公众平台把 `0.2.6` 设为体验版、提交审核、发布：CLI 上传不会自动完成，仍需管理员操作；`0.2.5` 为待修版且未走该流程，`0.2.4` 也未走完。
- [x] 0.2.6 改动已提交并推送 `origin/main`：`d1ce56e`（tools 精简+双列）、`52a9be0`（dragon 返回）、`783efba`（头像+`wechat-avatar/`）、`9dcc1ad`（文档），HEAD `9dcc1ad`，工作区干净。
- [x] 补记：上一开发版本 `0.2.4`（替身面板六维雷达图，提交 `3422d6f`，约 534.5 KB，见 `LOCAL_DEV.md`）此前已上传，但未写入本文件；其体验版 / 提审 / 发布也未完成。

## 最新需求：首页活动日程（2026-12-30）

- [x] 后端新增 `GET /api/miniapp/data/schedule`：从管理端活动日程返回下一个活动日的全部活动及本人报名 / 签到 / 请假状态（不再固定讨伐示例）；提交 `f111d4f`，已推送触发流水线 `52563426202`。
- [x] 首页改为“下一个活动日”列表，删除固定讨伐 / 常规安排 / 回复弹层；个人中心去掉旧常规安排入口；`npm test` 42 项通过；CLI preview 约 335.6 KB。
- [ ] 流水线成功后验证生产接口；重新上传体验版并真机确认。
- [x] `schedule` 接口修复只返回管理端日程来源（`auto`/`operations`），排除手动考勤场次（`53788da`）。
- [x] 新增攻略 / 推荐配置只读阅读（`GET /api/miniapp/guides`、`GET /api/miniapp/guides/:id`；页面 `pages/guides`、`pages/guide`；个人中心入口；按 recommendations 权限）——后端 `a878f99`、小程序 `d4994d2`，流水线 `52565730693` 运行中。
- [x] 首页最新公告卡片、快捷入口按权限过滤（普通成员不显示仅 staff 的出勤核对）；CLI preview 约 347.0 KB。
- [x] 产品调研完成（只读）：成员个人通知/请假申请（P0 候选）、成员名录页（低成本）、周报感谢、资料库（需可见性与媒体鉴权）、结果名单权限解耦等，详见 TODO 候选列表。
- [x] 成员自助编辑与管理员编辑成员：`GET /api/miniapp/member/edit`、`POST /api/miniapp/member/loadout`、`GET/PUT /api/miniapp/admin/members/:id`；页面 `pages/member-edit`；本人只能改自己的技能/评分/封印物，管理员可改任意本会成员（同 Web 字段）；主项目 `37f07f7`、小程序 `b57741a`。
- [x] 个人通知收件箱、请假申请/撤回、成员名录页上线代码：`pages/notifications`、`pages/leave`、`pages/members`；接口 `fb96504`；`pages` 权限同步扩展并更新 miniapp-api 测试（22 项通过）。
- [x] 流水线 `52567692824` 成功并上线 guides/notifications/leave/schedule；模拟器实测首页管理端活动“高原战 20:45 已报名”，指南、通知、请假、成员名录（79 人）、个人中心 12 个入口正常。成员编辑等待 `52569178097` 发布。
- [x] 流水线 `52569178097` 成功：成员自助编辑与管理员编辑成员接口上线；模拟器本人编辑页加载成功（mode=self，无错误），生产接口未登录 401 验证通过。
- [x] 体验版 `0.2.2` 已通过微信开发者工具 CLI 上传（最终构建约 400.7 KB）。
- [x] 猎龙 Tab 替换为「小工具」：伤害计算（移植 Web 规则/工作簿，核心结果 `1,571.84 / 30.54× / 2,590.28 / 18.53×` 与 Web 一致）、成本计算（秘偶培养 + 物质合成预算）、攻略、战斗记录、替身面板，以及 8 个只读查询工具入口（`fbf9017`）。
- [x] 主项目小工具接口：战斗记录只读、替身面板本人缓存读取/生成（`591bc88`，流水线 `52574485811`）；CLI preview 约 505.4 KB；模拟器验证工具中心与两个计算器加载正常。
- [x] 每活动独立编组：管理端可对每个活动配置编组、从现有战团/当日队伍/其它活动编组导入微调、保存草稿与发布；Web 出勤表与活动调度页可查看分组并高亮本人席位；小程序首页/活动页在已发布活动上显示“查看分组”，进入漂亮的分组页并高亮“我的位置”（`8d8281c` / `aec0665`）。
- [x] 流水线 `52575882502` 全量回归通过、重跑发布成功；模拟器实测：小工具中心、伤害计算、成本计算、战斗记录、替身面板（真实缓存“琥珀天秤”）、首页活动 `groupPublished` 字段均正常。
- [x] 体验版 `0.2.3` 已上传（523.1 KB，含小工具中心与活动编组查看）。

## 本轮已完成（已提交并上线）

### 页面与导航
- [x] 四个主 Tab 原生页面壳子：首页 / 队伍 / 猎龙 / 我的（`home / team / dragon / profile`）。
- [x] 二级页壳子：拍卖排期、竞技榜单、出勤核对、盟友名录（`auction / rank / audit / allies`）。
- [x] 首页按原型重建分区：本周怪物讨伐、俱乐部事务四个入口、活动报名 / 签到入口。
- [x] 底部导航改为四 Tab，由服务端 `tabs / pages` 驱动；旧版报名签到、公告列表 / 详情、活动结果名单页面保留，并作为常用入口接入个人中心。
- [x] 迁移原型图标与 `miniprogram/styles/prototype.wxss` 样式基础；新增 `utils/data-view.js` 做数据映射。

### 数据与接口
- [x] 小程序 `services/api.js` 接入 `/api/miniapp/profile`、`/api/miniapp/data`、`/api/miniapp/data/:section`。
- [x] 主项目新增上述只读接口；`/api/miniapp/session` 返回 `tabs`，页面权限继续由 Web 菜单与成员身份决定。
- [x] 数据栏目 `team / hunt / auction / allies / dragon / rank / audit / members` 按权限提供；`audit` 仅 staff，且当前只读。
- [x] 保留 OpenID 登录、首次绑定、自动登录、报名签到、公告、名单原有实现。
- [x] 主项目只读数据接口提交 `9edeb82` 经流水线 `52556969633`（类型检查 + 单测、全量回归、发布）成功上线；生产 `/api/miniapp/profile`、`/api/miniapp/data*` 已可用（未登录 401）。
- [x] 小程序 UI 提交 `adb7da3` 已推送。
- [x] `npm test` 35 项通过（data-view 23 项 + 原 miniapp-data 12 项）；主项目 verify 40 项单测通过。
- [x] 微信开发者工具 CLI preview 编译成功（约 307.2 KB）；模拟器以真实线上成员身份进入新版首页并验证真实数据。
- [x] 主项目自动流水线已临时禁用，全部开发完成后恢复并统一跑最后一次。

### 文档
- [x] `README.md`、`TODO.md`、`PROCESSING.md`、`DONE.md` 改为以 HTML 为唯一规范的重构口径，去掉旧版不实的百分比完成度结论，并区分已完成、进行中和未完成项。

## 正在进行 / 未完成

- [x] 周常讨伐回复（两场联动 + 常规安排弹层）、拍卖排期确认、队伍确认已实现并通过本地测试与 CLI 编译；主项目写接口按功能拆分提交 `62ed18e`、`c7c8e23` + smoke `68d0d2e`，流水线 `52559964630` 全部成功并上线（生产 PUT 接口返回 401 已生效）。
- [x] 深色外观：个人中心开关、全页面 `.theme-dark` 配色（对齐原型 `.night` 变量）、storage 持久化；`npm test` 42 项通过；CLI preview 编译成功（约 327.0 KB）。
- [x] 原型中“猎龙调线 / 撤销调线 / 调整本场职责 / 确认本场配置”已核实为原型明确标注的本机演示（“指挥演示 / 草稿 / 仅保存在本机 / 调整不对外发布”），不是真实后端能力，小程序不伪造写入。
- [x] 按只读对照审查修复：弹层层级、二级页底栏来源高亮、旧三 Tab 返回、首页场次进出勤 / 回执 / 修改回复 / 查看我的队伍 / 两套弹层、出勤核对场次与筛选统计、榜单俱乐部名与人数、队伍职业与（我）、猎龙排名评分与主指标、拍卖按钮层级、我的评分与常规入口、盟友底注（提交 `c17caf8`）。
- [x] 模拟器真实生产账号验证：新版首页（浅色）与个人中心深色外观；CLI preview 编译成功约 344.5 KB。
- [ ] 逐页深色 / 浅色视觉核对与真机验证。
- [ ] 尚未对照 HTML 逐页完成视觉、弹层、空态、错误态和暗色主题验收。
- [ ] 尚未在新导航下回归 OpenID 绑定、登录、报名签到、公告和名单。
- [x] 只读数据接口已上线并完成模拟器真实账号联调；写接口待最终流水线发布后联调。
- [x] 小程序 `npm test` 42 项通过（含队伍/拍卖 rowIndex、published 版本回归测试与 theme 测试）；CLI preview 编译成功。
- [ ] 尚未完成重构后的体验版 / 真机验证、request 域名最终确认、隐私指引、审核测试账号、备案和提审。

以下“旧版基线”中的测试与上线记录只证明旧版“活动 / 公告 / 名单”功能曾经可用，**不证明新四 Tab UI 已与原型对齐，也不构成提审完成度依据**。

## 旧版基线（历史完成，保留）

### 设计与工程
- [x] 从 `PIGENT_小程序体验版.html` 抽取过配色、圆角、阴影、字体和品牌素材（仅素材基础，不等于整页对齐）。
- [x] 建立原生微信小程序工程（JS / WXML / WXSS / JSON）。
- [x] 旧版页面：登录 / 首次绑定、活动报名与签到、公告列表、公告详情、活动结果名单。
- [x] 公告首行作标题、其余作正文的兼容排版；单行公告可作为标题全文展示。
- [x] 旧版活动页：今日待签到、未来报名、取消报名、已签到时间、已请假提示。
- [x] 旧版底部导航曾按权限显示“活动 / 公告 / 名单”。
- [x] 首次进入显示“绑定俱乐部账号”；之后通过微信 OpenID 自动登录，不再输入密码。
- [x] 无权限页面自动跳第一个可用页面；无可用页面或无权限时给出明确提示。

### 数据与后端
- [x] 小程序 `mock` / `remote` 双数据源；`remote` 使用 Bearer Token。
- [x] 主项目新增 `miniapp_bindings` 绑定表，AppID + OpenID 唯一、AppID + userId 唯一。
- [x] 新增 `/api/miniapp/wx-login`：服务端调用微信 `jscode2session`，`session_key` 不下发 / 不落库。
- [x] 新增 `/api/miniapp/bind`：10 分钟短时签名票据 + 俱乐部账号密码绑定。
- [x] 新增 `/api/miniapp/activities`、报名 / 取消报名、当天签到接口。
- [x] 报名 / 签到复用 Web 规则：已签到不能取消、已请假 / 已截止不能报名、只能签到当天场次。
- [x] 活动接口只返回本人状态，不下发整份成员名单。
- [x] 旧版菜单权限映射：活动 / 公告跟随 `operations` 权限，名单跟随 `raffle` 权限；活动额外要求在会成员身份且非访客。
- [x] Web 账号管理显示小程序绑定状态，并提供管理员“解绑微信”入口；解绑后旧会话失效。
- [x] 主项目 GitHub Secrets 已添加 `WX_APPID`、`WX_APP_SECRET`；发布流水线自动写入服务器 `/opt/pigent/.env.wechat`（0600）。
- [x] 主后端 `3980588`（OpenID / 报名签到 / 管理端解绑）和 `f568df1`（安全诊断修复）已通过 CI 并发布。
- [x] 主项目 CI 曾跑过 `miniapp-smoke` 并通过（旧接口范围）。
- [x] 生产 AppID / AppSecret 已被微信接受：无效 code 返回 401 `WX_CODE_INVALID`，不再是配置缺失 / 无效。
- [x] 微信开发者工具模拟器真实 `wx.login` 成功进入首次绑定页。
- [x] 发现 `WX_APPID` 曾误填为 32 位十六进制值；已移除会返回配置值的公开诊断接口，并加入 AppID 格式校验与默认回退。

### 本地预览、测试与环境
- [x] 旧版浏览器本地预览包含活动页、活动操作、演示账号权限分流和首次绑定文案；本地预览服务仅使用内存演示数据。
- [x] 旧版真实账号验证通过：首次绑定、后续自动登录、权限菜单、活动报名 / 签到与 Web 管理端同步（仅旧页面）。
- [x] 旧版小程序测试通过；主后端 typecheck 通过，旧版权限 / 逻辑测试通过。本轮新增四 Tab、数据栏目和原型的测试与验收不在其中。
- [x] 正式域名 `https://liulanggezi.online` 已接入：HTTPS 可用，健康检查 200，未登录接口 401，错误账号登录 401（旧接口）。
- [x] `miniprogram/config.js` 已切到生产 `dataSource: 'remote'` 和 `https://liulanggezi.online`。
- [x] 正式 AppID `wx818eecb58f2b3c69` 下微信开发者工具 CLI `preview` 曾构建成功（旧版产物约 159.5 KB）。
- [x] 安装微信开发者工具 2.02.2612010（`C:\Program Files (x86)\Tencent\微信web开发者工具`），启用 IDE 本地服务端口 `55975`。
- [x] 完成微信开发者工具扫码登录，CLI `open` 成功打开项目。
- [x] 已确认账号类型：`wx818eecb58f2b3c69` 是正式**小程序** AppID；`wx6d218e1527fd0cc7` 是小程序测试号；`wx6be8fe1fb73d0236` 是小游戏 AppID。
- [x] 项目已切换到正式小程序 AppID `wx818eecb58f2b3c69`；用户确认开发者 `Cola` 已加入。

## 当前完成度

- **功能开发阶段重新进行中；旧版页面保留，不作为原型对齐完成依据。**
- 已完成的是原型四 Tab 页面、真实数据接口接入、周常回复与队伍 / 拍卖确认交互（写接口待最终流水线发布）；未完成的是猎龙调线、深色外观、逐页视觉验收、旧功能回归、真机 / 体验版 / 提审。
- 剩余项与下一步见 `PROCESSING.md` 和 `TODO.md`。
