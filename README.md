# PIGENT 小程序

「廷根流浪鸽子」俱乐部的原生微信小程序。当前主线是**以 `C:\Users\XRF\Downloads\PIGENT_小程序体验版.html` 为唯一 UI/功能规范的整体重构**，不再沿用旧版“活动 / 公告 / 名单”界面的完成度口径。

## 最新：伤害工具箱原生重写与成员属性面板（2026-12-30，已上传 0.1.5）

- **计算页界面顺序（2026-12-30）**：结果 → **自身属性面板（默认展开）→ 截图识别（上传）** → 技能配置 → 目标数据 → 高级配置（天赋 / 封印物）→ 当前计算条件摘要 → 结算拆解 → 连招构成 / 分段明细 → 配装建议。配装建议已从高级配置拆为独立结论卡；所有输入都在结论之前。Web 左右两列布局不变。
- **界面顺序验证**：模拟器 PVE/PVP 实际顺序与上一致；面板字段立即可改、OCR 紧随其后；PVE 学徒连招构成 10 行、PVE 魔女单技能 1 段、配装建议 4 行；console 无 error；`npm test` 86/86（新增卡片顺序断言）。
- **连招/职业修正（2026-12-30）**：连招模拟仅在**学徒 + PVE 桩子测试**；PVE 魔女、PVP（任何职业）只做单技能（PVP 单次完整期望基准 4,225.38）；旧缓存 PVP/魔女的 combo 指标自动回落单技能。默认职业跟随成员档案（`/api/miniapp/profile` 的 `member.path || cls`：学徒→学徒、魔女/刺客等→魔女、其他→学徒）；手动选职业写 `classTouched` 并本地记忆，未手选则跟随档案，PVE/PVP 各自保存；「恢复默认」回档案职业。Web 同步修复（`/api/member/me`、PVP 单技能、`classTouched`）。
- **连招/职业修正验证**：模拟器实测成员「肉王」（魔女）默认 PVE/PVP 单技能且无连招；PVE 切学徒出现「连招秒伤 / 单技能」并默认 67,164.4；PVP 学徒仍仅「技能」19,132.50、无连招；reLaunch 后保留上次职业；console 无 error。当时 `npm test` **85/85**（当前随界面顺序测试为 **86/86**）、`node --check` **66/66**；截图 `.preview-screens/calc-fix/`。
- **用户否决 web-view / iframe「挂网页」**：改为**小程序原生 UI 重写 9 模块（路线 B）**，只复用主项目逻辑 / 数据；不再用 web-view 打开 Web 页，原 web-view + 票据 SSO 方案（`0.1.1`）已废弃并撤回，**业务域名 `liulanggezi.online` 不再需要配置**。
- **原生页面**：`pages/damage-tools/index`（9 模块卡片 + 旧版占卜家入口）、`pages/damage-calc/index?mode=pve|pvp`（自身 PVE/PVP 面板、截图上传识别、单技能；连招仅学徒 PVE）、`pages/damage-query/index?kind=skills|puppets|seals`、`pages/damage-materials/index?tab=compare|synthesis`、`pages/damage-combos/index`、`pages/damage-pity/index`；全部原生 WXML / WXSS / JS，沿用 `styles/prototype.wxss` + `app-topbar` / 主题，无 web-view / iframe / 外部资源。旧 `pages/damage/index`（占卜家）保留为旧版入口。小工具页「伤害计算」入口仍指向 `pages/damage-tools/index`（该页已改为原生）。
- **共享逻辑 / 数据（CommonJS，`miniprogram/utils/`）**：`damage-engine.js`、`damage-engine-data.js`、`damage-materials-logic.js`、`damage-query-data.js`、`damage-combos-data.js`、`damage-pity-data.js` 等；数值基准与 Web 一致（PVE 单技能 13589.21 / 连招 29001.3；PVP 4225.38 / 8657.9），由 `tests/damage-native.test.mjs` 断言。
- **成员属性截图上传（Web + 小程序原生页共用，服务端已上线）**：`GET/PUT /api/miniapp/damage-panel`、`POST /api/miniapp/damage-panel/ocr`；表 `member_damage_panels`；DeepSeek 视觉只抄录可见标签→原文数值，`public/damage-panel.js` 确定性映射后自动填入并入库。原生 `damage-calc` 面板卡片用 `wx.chooseMedia` 逐次添加最多 3 张（提示先进入角色页面点右下角「详细属性」再截图）→ OCR → 自动合并 PVE / PVP 并入库；手改防抖 `PUT`；打开从成员档案载入。Web 端 PVE / PVP 面板的上传 / 加载 / 保存保留。面板跨端互通；其它本地记录仍不互通。
- **生产 OCR 实测（服务端）**：用户 3 张真实「详细属性」截图经 DeepSeek 视觉 5.2s 识别，42/42 标签（45 个 canonical 属性）全对并自动入库（针对服务端 OCR，不代表原生页面已验证）。
- **Web parity 补齐（2026-12-30）**：`damage-calc` 结算拆解（连招摘要 + 全部 14 项 breakdown）、连招构成（10 行）/分段明细、指标切换与 6 项比率、配装建议、天赋/封印物/目标/技能高级参数、v3 持久化；`damage-query` 简化期望估算（技能/秘偶/封印物，公式与 Web 一致）+ 持久化 + `record_exile.panelSamples` 修复；`damage-combos` 6 分面 + 可复制/推荐筛选 + 连招码搜索；`damage-materials` 逐词条拆解与双口径；`damage-pity` 分区与规则补全。基准不变（PVE 13589.21 / 29001.3；PVP 4225.38 / 8657.9）。
- **独立审计（`parity-auditor`，只读）**：数据/计算/服务端字段全 PASS，无数据或公式差异——引擎数据 17 导出逐值一致、853 组 state deep-equal；Query 估算 4,869 组、Materials 427 组、Combos 99 组、Pity 210 组全部 PASS；面板 20 字段与 Web 18+18 的 label/unit/step/hint 全同；无 web-view/iframe/外链。2 项低危（Query 持久化、`panelSamples` 空卡）已修；剩余仅交互简化（查询无快捷下拉、`rank` 仅 `record_exile` 显示、逐词条按类型合并、`calculateMarginalGains` 未展示等）。临时报告 `/tmp/damage-tools-parity-audit.md`（不入库）。
- **版本**：`0.1.1`（web-view 版）已废弃；`0.1.2`–`0.1.4` 为历史；**`0.1.5`（界面顺序修正版）已上传开发版**：2026-12-30 18:00:49（HKT），TOTAL `1249211` bytes（1219.9 KB），备注「聚合版本1.5：计算页先配置后结论，属性与截图上传上移」，AppID `wx818eecb58f2b3c69`；待管理员设为体验版、真机验收。
- **本地验证**：`npm test` **86/86**（71 + `tests/damage-native.test.mjs` 16 项，含连招/职业/缓存与卡片顺序断言）；`node --check` **66/66**；模拟器验证连招/职业修正与界面顺序（PVE/PVP 标题顺序、面板默认展开、OCR 紧随、配装建议 4 行、console 无 error）；真机选图 OCR 与手改保存实点待验。

## 当前进度

- **唯一规范**：`C:\Users\XRF\Downloads\PIGENT_小程序体验版.html`（设计稿在仓库外）。页面结构、视觉和交互均以它为准，发现差异按它改。
- **当前阶段**：功能开发阶段重新进行中；旧版页面保留，但不作为原型对齐完成依据。完成度不使用百分比表示。
- **已重建并推送**：四 Tab（首页 / 队伍 / 小工具 / 我的）原生页面，白鸽拍卖、竞技榜单、出勤核对、猎龙分线等二级页；底部导航；真实数据接口接入。
- **0.1.0 统一版本与上传（2026-12-30）**：
  - 微信后台此前同时有 `0.2.11`（10:33:57，开发者 睡觉小人，后台截图显示已带「体验版」标记）与 `0.0.2`（10:41:45，开发者 呵呵怪，默认备注）两个开发版；仓库记录显示 `0.2.11` 上传自 `21a03bb`，本机 10:41 上传 `0.0.2` 时仓库 HEAD=`21a03bb`、工作区干净，是沿用默认版本号的重复上传，**两者无代码分叉**。
  - 以当前 `main`（`miniprogram/` 代码与 `21a03bb` 相同）为唯一版本，2026-12-30 11:05:43（HKT）首次上传开发版 **`0.1.0`**；11:29:05（HKT）按用户要求**重传同版本号覆盖**，项目备注改为 **“聚合版本1.0”**。最终有效上传 TOTAL **`555.7 KB` / `569061` bytes**，AppID `wx818eecb58f2b3c69`，exit 0；本机日志 `/tmp/miniapp-upload-0.1.0-desc.log`（未入库）。`package.json` 的 `version` 同步为 `0.1.0`。
  - **后台整理（需管理员）**：CLI `upload` 只生成开发版。请在微信公众平台「版本管理」把 **`0.1.0` 设为体验版**，并删除旧的 `0.0.2`、`0.2.11`，后台只保留 `0.1.0`（先设 `0.1.0` 为体验版再删旧的）。
  - **小工具 UI 变化说明（用户已确认保留）**：`0.1.0` 含 0.2.6（`d1ce56e`）的小工具精简——6 个常用工具、两列卡片；旧版的“工具箱”介绍卡、13 项列表式入口与“更多只读查询”区块已移除（7 个查询入口改从首页 /「我的」进入；其中「盟友名录」页面在 0.2.7 下线，后端 `data/allies` 仍保留）。这是 0.2.5 / 0.2.6 的既有改动，**不是**本轮多会租户修复引入；**用户 2026-12-30 确认保留当前 UI，不恢复旧版**。
  - **验证**：`npm test` **71/71**、`node --check` 47/47、模拟器首页 / 小工具页正常渲染、console 无 error、生产接口返回正常；**多会租户交接文档**见主项目 `docs/miniapp-tenants-handoff.md`。
- **0.2.11 多会租户由服务端按账号解析（2026-12-30）**：
  - **请求不再指定租户**：`miniprogram/services/api.js` 不再向 `/api/miniapp/*` 拼接 `?guildId=`；远程模式下当前公会由服务端按 Bearer token 对应账号的归属决定（`users.guild_id`，缺失时按绑定成员的公会），客户端传入的 `?guildId=` / `X-Guild-Id` 会被服务端忽略。旧版小程序即使仍固定携带 `?guildId=1`，分会账号登录后也会进入分会。
  - **不再预填主会名**：`pages/home/index.js`、`pages/profile/index.js` 的 `clubName` 初始值与兜底值不再写死「廷根流浪鸽子」，加载后显示 `profile.guildName`（以服务端返回为准），避免分会成员在资料返回前闪现主会名称。
  - `miniprogram/config.js` 注释与 `README.md` 多会租户说明同步更新：`guildId` 仅用于本地 mock；`wx-login` / `bind` / `login` 按账号归属落到对应公会，响应 `user.guildId` 为实际租户。
  - **验证与边界**：`npm test` **71/71** 通过（2026-12-30 复跑，exit 0；`reports/miniapp-test-0.2.11.log`；原 52 项 + 抽奖结果通知 19 项）；`node --check` 47/47；上传时工作区干净、HEAD = `origin/main` = `21a03bb`。**未做真机 / 模拟器 UI 走查**：分会账号不闪现主会名、加载后显示分会名，需在体验版用分会账号验证。
  - **开发版 `0.2.11` 已上传**：2026-12-30 03:33:59（Europe/Berlin），TOTAL **`558.0 KB` / `571412` bytes**（较 0.2.10 的 `571562` bytes 少 150 bytes），AppID `wx818eecb58f2b3c69`；日志 `reports/miniapp-upload-0.2.11.log` 记录 `√ Using AppID`、TOTAL 表、`√ upload`（exit 0），`reports/miniapp-upload-0.2.11-info.json` 的 `size.total=571412` 与日志一致；描述「修复小程序租户由服务端账号解析，首页/个人中心不再预填主会名」；代码提交 `21a03bb fix(miniapp): let server resolve tenant from account`（5 files changed，+14 / −8），已推送 `origin/main`。**`upload` 只生成微信后台开发版本；0.2.11 目前不是体验版，体验版 / 提审 / 发布仍需管理员在微信公众平台扫码操作。** 日志第 2 行 `System.Management.Automation.RemoteException` 是 PowerShell 捕获原生 stderr 的包装文本，不是 CLI 报错；CLI 不回显 `--version` / `--desc`，版本号与描述以本次调用参数为准。详见 `reports/release-0.2.11/README.md`。
- **0.2.10 分组说明与统战指挥（2026-12-30）**：
  - 分组页对管理未安排（空）的人脉 / 秘偶显示 **「自行搭配」**，并在页内提示「未填写 = 由成员自行搭配（管理未作安排）」；成员档案原有的人脉/秘偶值不再因表格空白被清空。
  - 一团团长 **明镜魔方** 增加「统战指挥」头衔显示（仍是团长）；固定团长仍为 明镜魔方 / 银骑士·灵 / 维克托·布莱恩。
  - 初始编组按系统档案职业设置职责：**战士 → 坦克（12 人，含三位团长）、观众 → 治疗（17 人）**，其余留空；数据写入 Web 初版草稿（2026-12-30 高原战，75 行），**尚未发布**，管理员复核后在活动调度发布。
  - 成员档案人脉/秘偶按表写入非空项，表空白项保留成员原值（最终 state rev 2601；50 人变更、13 人空白项保留、8 名表外成员不动）；6 处表职业与档案 path 不一致仅报告未改。详见 `reports/roster-import-20261230/README.md`。
  - 开发版 **0.2.10** 已上传（2026-12-30 02:11:21，TOTAL `558.2 KB` / `571562` bytes，日志 `reports/miniapp-upload-0.2.10.log`，`√ upload`、exit 0）；代码提交 `c216517`，`npm test` 71/71。
- **0.2.9 首页报名直达分组 + 抽奖结果通知（2026-12-30）**：
  - **首页只做报名、不做签到**：可报名场次显示「立即报名」；已报名显示「已报名」+「查看我的分组」；已请假 / 已截止 / 不可报名只展示状态；报名调用 `PUT /api/miniapp/activities/:id/signup`（`api.signupActivity(id, 'yes')`），成功后**立刻跳转** `pages/activity-group`（`from=signup`），失败留在首页内联提示并可重试；无 `activities` 权限的账号只读展示、不发报名请求。活动页原有当天签到与取消报名保留。
  - **报名成功后的分组页**：展示中文团名（一团 / 二团 / 三团）、第 N 队、N 号位、**固定团长**——一团 明镜魔方、二团 银骑士·灵、三团 维克托·布莱恩（默认战士）——以及本人职业 / 职责 / 人脉 / 秘偶；数据来自 Web 后台已发布的 `activity_groups`。分组未发布（`groupPublished=false` 或接口 404）显示「报名成功，分组尚未发布」并提供刷新；已发布但无本人席位、`contact` / `puppet` 为空有明确兜底；支持下拉刷新与亮/暗主题。
  - **抽奖结果通知（只在「我的通知」顶部，首页无卡片）**：数据链路为网页后台抽奖记录（`raffle_history`）→ 现有 `GET /api/miniapp/results`（`api.getResults()`）→ 通知页独立「抽奖结果通知」卡片；按**最新一期**（同标题 + 上海发布日期）聚合。当前生产 56 场 → 12/13 期 27 条去重后 40 位中奖（首位 `空明禁心`，奖品月卡）。无 `results` 权限或接口失败时静默隐藏；不影响个人通知未读 / 已读 / 全部已读；「查看全部」跳 `/pages/results/index`。未改 `app.json`、`services/api.js` 与后端。
  - **验证与边界**：`npm test` 71/71 通过（原 52 + 抽奖通知 19），`node --check` 47/47，独立只读桩 75 项通过（首页 26 + 分组页 23 + 通知页 17 + 抽奖组件/util 9）；静态审计 PASS（`reports/release-0.2.9/static-audit.md`）。模拟器实拍通知页亮/暗抽奖卡片、首页已报名与分组 pending；控制台无 error。抽奖通知「查看全部 → 结果页 → 返回」模拟器实点未完成（行为测试覆盖）；生产当前无已发布编组（9 场全 404），分组展示由 mock / 注入样本验证；首页已报名态与 pending 亮/暗为模拟器实测，未报名「立即报名」按钮与报名成功自动跳转由静态审计 + Node 桩覆盖，未在真实生产账号点报名写入。详见 `reports/release-0.2.9/README.md`。
  - **开发版 `0.2.9` 已上传**（2026-12-30 01:40:27，TOTAL `555.9 KB` / `569282` bytes，`reports/miniapp-upload-0.2.9.log` 记录 AppID `wx818eecb58f2b3c69`、`√ upload`，exit 0；描述「首页只做报名，报名成功跳转我的分组查看团/队/团长/技能；新增抽奖结果通知(网页后台数据)」；`-info.json` 的 `size.total=569282` 与日志一致）；源码已提交并推送 `origin/main`（HEAD `b8b4358`，17 files changed，2090+ / 139-）。**后台体验版 / 提审 / 发布仍待管理员扫码**；**0.2.9 仍不是合规精简版，抽奖展示/通知、AI 替身、UGC、隐私等审核风险仍在**（见 `reports/release-0.2.6-handoff.md` §四）。
- **0.2.8 常用入口去重（2026-12-30）**：
  - 个人中心「常用入口」由 12 项精简为 6 项，分成「个人事务」（我的档案 / 编辑资料、我的通知、请假申请）与「公会资料」（成员名录、活动结果名单、全部公告）两组。
  - 从个人中心移除与首页/小工具重复的入口：活动报名 / 签到、白鸽拍卖、竞技榜单、出勤核对、猎龙分线、攻略 / 推荐配置；「俱乐部公告」改为「全部公告」。
  - 模拟器亮/暗主题验证通过，控制台无 error，`npm test` 52/52；开发版 `0.2.8` 已上传（TOTAL `529.5 KB` / `542193` bytes，日志 `reports/miniapp-upload-0.2.8.log`）；**后台体验版 / 提审 / 发布仍待管理员扫码**。
- **0.2.7 导航与页面调整（2026-12-30）**：
  - 竞技榜单页新增「更多排行」预留区，留出「掌上诡秘」与「全服务器俱乐部排行」两个位置（暂不跳转，待接入 AppID / 数据）。
  - 首页快捷入口与「我的」常用入口：移除「盟友名录」并换为「猎龙分线」；「拍卖排期」更名为四字品牌「白鸽拍卖」。
  - 猎龙分线页顶部增加「最迟进线时间 19:51」提示；工具页分线入口同步更名为「猎龙分线」。
  - 「盟友名录」页面已从 app.json 移除并删除页面文件；工具页仍保留最多 6 项，其余查询入口从首页 /「我的」进入。
  - 官方模拟器亮/暗主题逐页核对通过，控制台无 error；开发版 `0.2.7` 已上传，TOTAL `529.4 KB`（`542091` bytes），日志 `reports/miniapp-upload-0.2.7.log`；**后台体验版 / 提审 / 发布仍待管理员扫码**。
- **首页活动日程（已实现，0.2.9 继续保留）**：首页不再是固定两场讨伐示例，改为读取管理端配置的活动日程：`GET /api/miniapp/data/schedule` 返回不早于今天的最近活动日的全部活动及本人报名 / 签到 / 请假状态；0.2.9 起首页直接展示报名动作并按状态跳转分组页（不再在首页做签到；活动页原有签到保留）。不再在首页显示常规安排 / 讨伐回复弹层（`huntView` 与 `PUT /api/miniapp/data/hunt/reply` 仍保留给后端/出勤核对使用，但首页不消费）。
- **已上线接口**：`/api/miniapp/profile`、`/api/miniapp/data`、`/api/miniapp/data/:section`、`/api/miniapp/data/hunt/reply`、`/api/miniapp/data/feedback`、`/api/miniapp/data/schedule` 均已流水线发布；`schedule` 随 `f111d4f` 上线并完成生产验证（流水线 `52563426202`，后续 `52567692824` 再次发布成功）。
- **成员价值功能（已上线）**：
  - 攻略 / 推荐配置只读阅读：后端 `GET /api/miniapp/guides`（列表，摘要）与 `GET /api/miniapp/guides/:id`（详情，HTML 经清洗并移除图片/外链，避免小程序无法鉴权加载媒体）；页面 `pages/guides` + `pages/guide`，个人中心“常用入口”显示“攻略 / 推荐配置”，按 `recommendations` 菜单权限控制（默认 member）。主项目提交 `a878f99`。
  - 首页权限过滤：俱乐部事务快捷入口按会话/数据权限显示，普通成员不再看到仅 staff 可见的“出勤核对”；全部不可用时整区不渲染。
  - 首页“最新公告”卡片：有公告权限时显示最新一条（标题/日期/摘要），点击进公告详情。
- **首页日程修复**：`schedule` 接口只返回管理端日程来源（`auto` / `operations`），排除仅用于考勤记录的手动场次；主项目提交 `53788da`。
- **成员价值功能第二批（已上线，流水线 `52569178097`）**：
  - 成员编辑：本人可编辑人脉技能、秘偶技能、4 字异变、竞技/冒险评分、最多 3 个封印物；管理员（manager/admin/superadmin）可在成员名录编辑任意本会成员（与 Web 成员编辑字段一致）。接口 `GET /api/miniapp/member/edit`、`POST /api/miniapp/member/loadout`、`GET/PUT /api/miniapp/admin/members/:id`；页面 `pages/member-edit`，个人中心“我的档案 / 编辑资料”，成员名录 staff 行显示“编辑”。主项目提交 `37f07f7`。
  - 个人通知收件箱：`GET /api/miniapp/notifications`、`GET /api/miniapp/notifications/:id`、`PUT /api/miniapp/notifications/read`；页面 `pages/notifications`，个人中心“我的通知”；包含请假审批结果、催报、评分提醒等本人通知（公告仍单独保留）。
  - 请假申请：`GET/POST /api/miniapp/leave`、`DELETE /api/miniapp/leave/:id`；页面 `pages/leave`，个人中心“请假申请”；复用 Web 申请/撤回规则，只能操作本人记录。
  - 成员名录：成员名录页面 `pages/members`（数据来自已有 `/api/miniapp/data/members`），个人中心“成员名录”；staff 可进入编辑任意成员。
- **交互与深色外观**：队伍确认、拍卖排期确认 / 无法参加已上线；小程序端「深色外观」开关与全页面暗色主题已实现（`utils/theme.js`，storage key `pigent_theme`）。主项目写接口按功能拆分提交 `62ed18e`、`c7c8e23`，smoke 覆盖 `68d0d2e`，流水线 `52559964630` 成功。
- **原型中标注为本机演示的功能**：猎龙“调线 / 撤销上次调线”、队伍“调整本场职责”“确认本场配置”在 HTML 原型中明确标注为“指挥演示 / 草稿 / 仅保存在本机 / 调整不对外发布”，不是真实后端能力；小程序保留真实数据只读查看，不伪造写入。
- **已对齐修复（`c17caf8`）**：弹层层级（高于顶栏/底栏）；二级页底栏记住来源主 Tab 高亮、旧三 Tab 根页返回按钮修正；出勤核对场次切换 / 统计进度 / 搜索筛选；榜单俱乐部名、人数、我的排名、清除筛选；队伍职业与“（我）”、猎龙分线人数与排名评分、拍卖按钮层级与人员视角、我的评分文案、盟友底注。
- **验证情况**：`npm test` **71/71** 通过（2026-12-30 复跑，exit 0；`reports/miniapp-test-0.2.11.log`；原 52 项 + 抽奖结果通知 19 项）；`node --check` 47/47；独立只读桩 75 项（首页 26 + 分组页 23 + 通知页 17 + 抽奖组件/util 9）通过；静态审计 12 项 PASS、无阻断项（`reports/release-0.2.9/static-audit.md`）；模拟器实拍通知页亮/暗抽奖卡片、首页已报名与分组 pending（`reports/release-0.2.9/screenshots/`、`reports/home-0.2.9*.jpg`、`reports/group-0.2.9-*.jpg`），控制台无 error；抽奖通知「查看全部 → 结果页 → 返回」模拟器实点未完成。历史：主项目 verify 40 项单测通过；CI 全量回归含 miniapp-smoke 对写接口的覆盖；0.2.6 上传构建 TOTAL `530.7 KB`（`543438` bytes），0.2.5 上传前 CLI preview 构建 TOTAL `530.6 KB`（`543351` bytes）。
- **开发版上传（CLI `upload`，不是体验版）**：已上传开发版本 `0.2.1`、`0.2.2`、`0.2.3`（小工具中心 + 活动独立编组，约 523.1 KB）、`0.2.4`（替身面板六维雷达图，约 534.5 KB）、`0.2.5`（2026-12-30 00:24，精简小工具页 + 更新个人中心头像，TOTAL `530.6 KB` / `543351` bytes；**待修版**：模拟器实测小工具页掉成单列）、`0.2.6`（2026-12-30 00:28，修复小工具双列布局 + 补分线页返回箭头，TOTAL `530.7 KB` / `543438` bytes）、`0.2.7`（2026-12-30 01:08，导航/命名调整 + 更多排行预留位，TOTAL `529.4 KB` / `542091` bytes）、`0.2.8`（2026-12-30 01:19，个人中心常用入口去重，TOTAL `529.5 KB` / `542193` bytes）、`0.2.9`（2026-12-30 01:40:27，首页只做报名 + 报名成功跳转分组页、通知页抽奖结果通知，TOTAL `555.9 KB` / `569282` bytes）、`0.2.10`（2026-12-30 02:11:21，分组「自行搭配」提示 + 统战指挥，TOTAL `558.2 KB` / `571562` bytes）与 **`0.2.11`（2026-12-30 03:33:59，多会租户由服务端按登录账号解析、首页/个人中心不再预填主会名，TOTAL `558.0 KB` / `571412` bytes；当前最新开发版）**。0.2.11 证据：`reports/miniapp-upload-0.2.11.log` 记录 AppID `wx818eecb58f2b3c69`、TOTAL `558.0 KB` / `571412` bytes、`√ upload`（exit 0）与 `reports/miniapp-upload-0.2.11-info.json`（`size.total=571412`）；版本号与描述取自上传参数 `--version 0.2.11` / `--desc`。`0.2.9` 首次上传（01:37:14，555.8 KB / 569172 bytes）已被第二次上传覆盖，最终以 01:40:27 / 555.9 KB / 569282 bytes 为准。**`upload` 只生成微信后台开发版本**，不会自动设为体验版或公开上线；仍需管理员在微信公众平台「版本管理」把 `0.2.11` 设为体验版、提交审核并发布；`0.2.5`–`0.2.10` 均为历史开发版，不要选。
- **模拟器真实数据验证（新一批）**：首页显示管理端活动“高原战 20:45 已报名”（日期 12月30日 周三，来自生产 `GET /api/miniapp/data/schedule`）；指南页加载正常；通知、请假列表空态正常；成员名录 79 人、staff 可编辑；个人中心入口含我的档案、通知、请假、成员名录、攻略；顶部与底部深色高亮正常。
- **流水线（已上线）**：主项目 `52575882502` 上线工具接口与活动编组、`52569178097` 上线成员编辑接口、`52592776173` 上线 Web 活动拖拽编组板（生产发布成功）；生产 `GET /api/miniapp/member/edit`、`GET /api/miniapp/admin/members/:id` 未登录返回 401。模拟器本人编辑页加载成功（mode=self，无错误），包含表单字段与 3 个封印物槽位；未在真实账号上执行保存以免改动生产数据，保存逻辑由 CI smoke 覆盖。
- **尚未完成**：`0.1.0` 在微信公众平台设为体验版 / 提交审核 / 发布（**需管理员在后台操作**；CLI 上传只生成开发版；旧的 `0.0.2`、`0.2.11` 需在后台删除或忽略）；`0.1.0` 真机验证（分会账号登录后首页/个人中心不闪现主会名、加载后显示分会名；主会账号正常；0.2.10 分组「自行搭配」/统战指挥与 0.2.9 报名→分组、抽奖通知回归）；抽奖通知「查看全部 → 结果页 → 返回」模拟器实点待补；生产当前无已发布编组（分组展示由 mock / 注入状态验证），真实账号的报名写入与已发布编组展示待体验版/管理员发布后确认；旧功能在新导航下的回归。**0.1.0 仍不是合规精简版：抽奖展示/通知、AI 替身、UGC、隐私等审核风险仍在**（详见 `reports/release-0.2.6-handoff.md` §四、`reports/release-0.2.9/README.md` §6）。
- **猎龙 Tab 改为「小工具」**（提交 `fbf9017`）：
  - 小工具中心 `pages/tools/index`：精简为 6 个常用工具入口（伤害计算、成本计算、攻略 / 推荐配置、战斗记录、替身面板、分线查询），移除了原 7 个只读查询入口（俱乐部总榜、成员名录、出勤核对、盟友名录、活动报名 / 签到、俱乐部公告、活动结果名单）；其余只读查询统一走首页快捷入口和「我的」常用入口，避免和小工具页重复堆叠。**布局修复**：0.2.5 模拟器实测 6 张卡片掉成单列（各 176×122、grid 360×777；`calc(50% - 9rpx)` + 18rpx gap 取整后 361px 超出内容宽 360px）；0.2.6 将 `.toolGrid` 改为 `justify-content: space-between` + `gap: 18rpx 0`、`.toolCard` 宽改为 `calc(50% - 12rpx)`，并给分线查询页 `app-topbar` 增加 `back="{{true}}"` 返回箭头。0.2.6 模拟器亮/暗截图 `reports/tools-page-0.2.6.jpg` / `reports/tools-page-0.2.6-dark.jpg` 均显示两列三行、6 个入口完整显示；亮/暗布局与控制台 PASS，返回箭头真实点按与新头像真机渲染仍待体验版复核，详见 `reports/tools-visual-qa.md`。
  - 伤害计算：移植 Web `damage-rules` / `damage-workbook` 纯逻辑，支持 R7/V7、己方面板 C7–C19、攻击/特化位 K7–K23 / O7–O23 输入、敌方只读基准、核心结果与收益/优先级/评级；默认结果与 Web 完全一致；本地保存输入。
  - 成本计算：移植 Web 秘偶培养成本与物质合成预算逻辑（碎片需求/估价/缺口/周数、路线比较/材料与因子抵扣/逐档用料）。
  - 战斗记录（只读）与替身面板（六轴等级/分数/评语/战绩，可生成本人替身评估）。
  - 主项目新增 `GET /api/miniapp/tools/battles`、`GET /api/miniapp/tools/stand`、`POST /api/miniapp/tools/stand`（提交 `591bc88`，已随流水线 `52575882502` 上线）。
- **验证**：小程序 `npm test` 52/52 通过（2026-12-30 复跑，exit 0，含 10 项雷达图测试）；主项目 `npx tsc --noEmit` 通过；0.2.6 上传构建 TOTAL 约 530.7 KB（`543438` bytes，`reports/miniapp-upload-0.2.6.log`）；0.2.5 上传前 CLI preview 构建 TOTAL 约 530.6 KB（`543351` bytes，`reports/ide-ready-0.2.5.json`）。模拟器此前已验证小工具中心、伤害计算页、成本计算页、战斗记录（空列表无错误）、替身面板（真实缓存“琥珀天秤”）加载正常；0.2.6 小工具页双列布局已由亮/暗截图显示（两列三行 6 个入口），亮/暗布局与控制台 PASS；返回箭头真实点按与新头像真机渲染仍待体验版复核，详见 `reports/tools-visual-qa.md`（0.2.5 已实测为单列，见上）。
- **活动独立编组（新功能）**：
  - 后端：`activity_groups` 表（guild_id + session_id，草稿/已发布 payload）；管理端 `GET /api/activity-groups?date=`、`GET/PUT /api/activity-groups/:sessionId`（PUT 支持 `publish:true` 发布），支持从成员档案现有战团、当日队伍配置、其它活动编组导入；小程序 `GET /api/miniapp/activity-groups/:sessionId` 仅返回已发布版本；`schedule` 与 `activities` 活动行新增 `groupPublished`。提交 `8d8281c` 及其前序提交。
  - Web 管理端：活动调度新增「活动编组」tab（日期筛选、配置/查看编组、从已有编组导入、保存草稿、发布）；出勤表活动行新增「查看分组」按钮，弹窗按团/队/6 席展示并高亮当前管理员席位（`.my-seat`）。提交 `8d8281c`。
  - 小程序：新增 `pages/activity-group/index` 活动分组页（按团→队→6 席展示，本人席位高亮 +“我的位置”徽章/提示，深色适配、下拉刷新）；首页下一个活动日与活动报名页在 `groupPublished` 为真时显示「查看分组」按钮（catchtap 不干扰报名/签到）。
  - 0.2.9：首页改为只做报名、不做签到；可报名场次显示「立即报名」，已报名显示「已报名」+「查看我的分组」（`groupPublished` 为真且未报名时仍保留「查看分组」小标签）；报名成功后立刻 `navigateTo` 分组页（`from=signup`）。分组页展示中文团名（一团/二团/三团）、第 N 队、N 号位、固定团长（一团 明镜魔方、二团 银骑士·灵、三团 维克托·布莱恩，默认战士）、本人职业/职责/人脉/秘偶；未发布/404 显示「报名成功，分组尚未发布」可刷新，已发布但无本人席位/空字段有兜底；分组页权限改为 `api.requirePage('home')`，普通在会成员报名后可直接查看。未改 `app.json`、`services/api.js` 与后端；`package.json` 仅把 `tests/raffle-notice.test.mjs` 纳入 `npm test`。
  - 验证：后端 `npx tsc --noEmit` 通过、miniapp-api 23 项通过；小程序 `npm test` 当时 42 项通过（当前 52 项）；CLI preview 约 523.1 KB；流水线 `52575882502` 全量回归通过，发布任务首次 SSH 超时后重跑发布成功。生产 `tools/battles`、`tools/stand`、`miniapp/activity-groups/:id` 未登录均返回 401（已上线）；模拟器小工具中心、伤害计算、成本计算、战斗记录（空列表无错误）、替身面板（真实缓存“琥珀天秤”，2026-12-28 14:08）加载正常；首页活动行已带 `groupPublished` 字段（当前活动 false，无按钮）。
- **尚未验证的生产项**：尚未在真实生产活动上发布编组（0.2.9 探测今日 + 未来 9 场均 404），因此 Web 出勤表/活动调度、小程序“查看分组”与 0.2.9「报名成功→分组页」的真实发布数据展示、固定团长匹配与本人席位高亮，需在管理端发布一个活动编组后确认；CI smoke 已覆盖草稿/发布/小程序读取/ownMemberId/groupPublished 完整链路，0.2.9 分组页由 mock / 注入状态验证。
- **流水线状态**：主项目流水线已恢复启用；已确认成功的最新流水线为 `52592776173`（活动拖拽编组板，生产发布成功），此前 `52575882502`、`52569178097` 均已上线。

## 目标页面结构

以下是按 HTML 原型确定的目标结构，不代表所有交互已经完成。

### 四个主 Tab

| Tab | 路径 | 目标内容 |
|---|---|---|
| 首页 | `/pages/home/index` | 下一个活动日（管理端活动日程当天的全部活动、时间、报名 / 请假状态）；**只做报名、不做签到**：可报名显示「立即报名」、已报名显示「查看我的分组」，报名成功跳转分组页；最新公告、俱乐部事务快捷入口（白鸽拍卖 / 竞技榜单 / 出勤核对 / 猎龙分线）；不显示抽奖卡片 |
| 队伍 | `/pages/team/index` | 我的队伍：小队与席位、人脉 / 秘偶、颂歌 / 圣裁等职责、本人确认参加 / 无法参加（原型“确认本场配置 / 调整职责”为本机演示，不做伪写入） |
| 小工具 | `/pages/tools/index` | 伤害/成本计算、攻略与推荐配置、战斗记录、替身面板、猎龙分线（最多 6 项，攻略入口按权限显示）；分线页保留只读查看 |
| 我的 | `/pages/profile/index` | 个人中心、竞技评分、深色外观，以及「个人事务」「公会资料」两组常用入口（共 6 项） |

### 二级页与登录页

| 页面 | 路径 | 目标内容 |
|---|---|---|
| 白鸽拍卖 | `/pages/auction/index` | 各场白鸽拍卖的成员确认状态（确认参加 / 无法参加；未反馈显示“未反馈”，后端暂无“待确认/取消确认”写能力；四字品牌名暂定“白鸽拍卖”） |
| 竞技榜单 | `/pages/rank/index` | 榜单、筛选、本人排名 |
| 出勤核对 | `/pages/audit/index` | 战前预计与战后实到核对（当前接口只读） |
| 猎龙分线 | `/pages/dragon/index` | 本服 / 跨服分线安排、最迟进线时间 19:51（由小工具、首页、我的进入；盟友名录已下线） |
| 活动报名 / 签到 | `/pages/activities/index` | 保留的报名、取消报名、当天签到 |
| 活动分组 | `/pages/activity-group/index` | 报名成功 / 已报名后从首页进入；展示一团/二团/三团、第 N 队、N 号位、固定团长、职业/职责/人脉/秘偶；未发布 pending 可刷新、无本人席位/空字段兜底；保留按团→队→6 席总览与本人高亮 |
| 公告列表 / 详情 | `/pages/announcements/index`、`/pages/announcement/index` | 保留的俱乐部公告 |
| 活动结果名单 | `/pages/results/index` | 保留的最终结果名单 |
| 我的通知 | `/pages/notifications/index` | 个人通知（未读 / 已读 / 全部已读）；顶部独立「抽奖结果通知」卡片（仅 `results` 权限；来自网页后台抽奖记录，按最新一期聚合，可跳结果页；无权限/失败静默隐藏） |
| 登录 / 首次绑定 | `/pages/login/index` | 微信 OpenID 登录与首次绑定俱乐部账号 |

### 必须保留的能力

- 微信 OpenID 登录、首次绑定俱乐部账号、后续免密自动登录。
- 活动报名 / 取消报名、当天签到。
- 俱乐部公告、活动结果名单，以及按 Web 菜单权限显示入口。
- Web 后台仍是公告、名单、活动计划和成员数据的维护入口；小程序只按权限读取，后期交互写操作也必须复用同一套业务规则。

## 本轮已完成与未完成

### 已完成（已提交并上线）

- 原生页面壳子：`home / team / dragon / profile` 四个主页面，以及 `auction / rank / audit` 等二级页；旧版 `activities / announcements / announcement / results` 页面仍保留；`allies` 盟友名录页已下线。
- 底部导航改为首页 / 队伍 / 小工具 / 我的四 Tab，由服务端返回的 `tabs / pages` 决定显示，不再硬编码“活动 / 公告 / 名单”。
- 小程序 `services/api.js` 接入 `getProfile()`、`getDataSections()`、`getDataSection()`，新页面通过真实接口读取数据。
- 主项目新增 `/api/miniapp/profile`、`/api/miniapp/data`、`/api/miniapp/data/:section`，并在会话响应中返回 `tabs`；权限继续从 Web 菜单和成员身份读取。
- 新增原型图标资源和 `miniprogram/styles/prototype.wxss`，用于支撑新页面外壳。

### 进行中 / 未完成

- **交互已上线**：周常讨伐回复（五选项、两场联动、常规安排）、队伍本人确认 / 无法参加、拍卖本人确认 / 无法参加；写接口已随流水线 `52559964630` 发布。深色外观已实现。原型里标注“本机演示”的猎龙调线、队伍职责调整不伪造为真实写入。
- **视觉未验收**：虽然已提取并使用原型样式，但尚未逐页对照 HTML 完成视觉核对，不能声称 UI 已对齐。
- **旧功能待回归**：OpenID 登录 / 首次绑定、报名签到、公告、名单在新导航和个人中心入口下仍需回归验证。
- **新接口部署**：只读数据接口与交互写接口已上线；CI 全量回归（含 miniapp-smoke 对写接口的覆盖）通过。旧版浏览器预览仍只支持旧功能。真机、体验版、提审均未验证。

## 首次绑定与自动登录

```text
首次进入
  小程序 wx.login → code
  服务端 jscode2session → openid
  openid 未绑定 → 返回短时 bindTicket
  小程序显示“绑定俱乐部账号”
  提交账号密码 + bindTicket
  服务端校验账号密码 → 写入 miniapp_bindings → 签发 Bearer 会话

之后进入
  小程序 wx.login → code
  服务端 jscode2session → openid
  按 openid 查到账号 → 直接签发 Bearer 会话
```

规则：

- 一个微信 OpenID 只能绑定一个俱乐部账号。
- 一个俱乐部账号只能绑定一个微信（按小程序 AppID 隔离）。
- **AppSecret 只在服务端使用**，不写进仓库和文档，不返回小程序，也不在日志中记录；生产值只存在于 GitHub Secrets 和服务器 `/opt/pigent/.env.wechat`。
- `WX_APPID` 必须是 `wx` 开头的 18 位 AppID；误填其他格式时服务端会回退到正式小程序 AppID 并记录一条不含配置值的警告。
- 微信接口出错时返回安全诊断码（如 `WX_APPID_INVALID`、`WX_SECRET_INVALID`、`WX_IP_NOT_ALLOWED`），不会返回 AppID / AppSecret 原值。
- 绑定票据由 `SESSION_SECRET` 签名，10 分钟有效；小程序改不动 OpenID。
- `wx.login` 的 `session_key` 不下发、不落库。

### 需要配置的环境变量

| 变量 | 说明 |
|---|---|
| `WX_APPID` | 小程序 AppID，默认 `wx818eecb58f2b3c69` |
| `WX_APP_SECRET` | 小程序 AppSecret，只放服务端或 GitHub Secret |

生产发布流水线会从 GitHub Secret 读取 `WX_APPID` 和 `WX_APP_SECRET`，写入服务器的 `/opt/pigent/.env.wechat`（权限 0600），不会进入源码包。未配置 AppSecret 时服务仍可启动，但微信登录返回“微信登录尚未配置”。

本地开发可在 `pigent/.env` 中加入这两项。任何文档、提交和聊天记录中都不应出现生产 AppSecret。

## 权限

当前实现（工作区）继续从 Web 菜单权限和成员身份推导，每次进入页面都会重新读取服务端会话。

| 页面 / 数据 | 可见条件 |
|---|---|
| 我的 | 所有已登录账号 |
| 首页 | 非访客，且为当前公会 `in_guild` 成员或 staff |
| 队伍 / 猎龙 | 首页可见 + Web `activity-plans` 权限 |
| 白鸽拍卖 | 数据查看身份 + `activity-plans` 权限 |
| 竞技榜单 | 数据查看身份 + `club-scores` 权限 |
| 出勤核对 | 数据查看身份 + `activity-plans` 权限 + staff |
| 活动报名 / 签到 | 在会成员、非访客 + `operations` 权限 |
| 公告 | `operations` 权限 |
| 活动结果名单 | `raffle` 权限 |

- 没有绑定成员档案或角色是 `viewer` 时，不显示“活动”，接口也拒绝报名签到。非 staff 账号没有绑定成员档案或角色是 `viewer` 时，也不能访问数据栏目；staff 可免成员档案查看数据栏目。
- `/api/miniapp/data` 要求 staff，或绑定了当前公会 `in_guild` 成员档案的非访客账号；返回的栏目按 Web 菜单权限过滤。
- 如果希望普通成员也能看名单，在 Web 后台菜单权限中把 `raffle` 改成 `member`。
- 出勤核对当前为只读接口，不提供修改考勤的操作。

## 目录

```text
miniprogram/          原生微信小程序
  pages/
    login/            首次绑定俱乐部账号 / 演示登录
    home/             首页：本周怪物讨伐、俱乐部事务、报名签到入口
    team/             我的队伍
    dragon/           猎龙分线
    profile/          个人中心、常用入口
    auction/          白鸽拍卖（二级页）
    rank/             竞技榜单（二级页）
    audit/            出勤核对（二级页）
    activities/       旧版报名与签到（保留）
    announcements/    公告列表（保留）
    announcement/     公告详情（保留）
    results/          活动结果名单（保留）
  components/
    topbar/           品牌导航栏
    bottom-nav/       四 Tab 底部导航
  services/api.js     微信登录、绑定、活动、公告、名单、个人资料、数据查询适配
  utils/data-view.js  原型数据查看适配
  styles/
    prototype.wxss    原型样式
  data/seed.js        旧版本地演示数据
  assets/             品牌图片、原型图标
preview/              旧版浏览器本地预览（未对齐 HTML 原型）
scripts/
  preview-server.mjs  旧版本地预览接口
tests/                基础回归测试
```

## 本地预览（旧版）

要求 Node.js 22 或更高版本，没有第三方依赖。

```powershell
cd C:\Users\XRF\Documents\pigent-miniapp
npm run preview
```

打开 http://127.0.0.1:4173/ 。浏览器预览无法调用微信的 `wx.login`，所以这里仍用演示账号模拟“已经绑定”的身份；正式小程序才使用 OpenID 自动登录。

> `preview/` 和 `scripts/preview-server.mjs` 仍是旧版“活动 / 公告 / 名单”流程，**不是** HTML 原型，也没有实现本轮新增的 `/api/miniapp/profile`、`/api/miniapp/data` 接口。不能据此验收本次重构。

| 账号 | 密码 | 角色 | 旧预览可见页面 |
|---|---|---|---|
| `admin` | `pigent-demo` | 超级管理员 | 活动、公告、名单 |
| `manager` | `pigent-demo` | 活动指挥 | 活动、公告、名单 |
| `member` | `pigent-demo` | 成员 | 活动、公告 |
| `viewer` | `pigent-demo` | 访客 | 公告 |

演示账号只存在于本地预览和手动切回 `mock` 时，生产环境不会使用。端口被占用时可换端口：

```powershell
$env:PORT=4174; npm run preview
```

旧版本地服务接口：

```text
POST /api/miniapp/login
GET  /api/miniapp/session
POST /api/miniapp/logout
GET  /api/miniapp/announcements
GET  /api/miniapp/announcements/:id
GET  /api/miniapp/results
GET  /api/miniapp/activities
PUT  /api/miniapp/activities/:id/signup
POST /api/miniapp/activities/:id/check-in
GET  /api/miniapp/demo-accounts      仅本地预览用于列出演示账号
```

数据来自 `miniprogram/data/seed.js`，本地预览不会写生产数据库。新数据栏目在 `mock` 数据源下尚未接入，会直接提示“本地 mock 模式暂未接入数据查询，请使用远程接口”。

## 用微信开发者工具打开

1. 先启动本地服务：`npm run preview`；不启动也可以，正式配置会直接访问生产域名（但新接口需先发布）。
2. 微信开发者工具需要登录（本机已登录 `Cola` 并成功编译本项目）。
3. 「导入项目」目录选 `C:\Users\XRF\Documents\pigent-miniapp`。
4. `project.config.json` 使用正式小程序 AppID `wx818eecb58f2b3c69`。`wx6be8fe1fb73d0236` 是小游戏 AppID，`wx6d218e1527fd0cc7` 是临时测试号，均不能用于上线。
5. `miniprogram/config.js` 当前为正式接口：

```js
module.exports = {
  dataSource: 'remote',
  apiBase: 'https://liulanggezi.online',
  guildId: 1 // 仅本地 mock 使用；远程模式由登录账号归属自动决定公会
};
```

微信开发者工具里也可以临时切到本地预览接口：

```js
module.exports = {
  dataSource: 'remote',
  apiBase: 'http://127.0.0.1:4173',
  guildId: 1
};
```

注意：旧版本地预览服务没有本轮新增的数据接口，只能联调旧功能。新页面的真实数据联调需要先部署主项目工作区中的新接口，或临时指向具备新接口的联调服务。完全离线演示时把 `dataSource` 改为 `'mock'`，但新数据栏目在 mock 下不支持。`project.config.json` 已设置 `urlCheck: false`，开发者工具可直接访问本地 HTTP；真机预览不能访问电脑的 `127.0.0.1`。

正式接口域名：`https://liulanggezi.online`。真机/体验版要求该域名已经加入**正式小程序**后台的 request 合法域名；如果请求被拦，先在 `wx818eecb58f2b3c69` 后台「开发管理 → 开发设置 → 服务器域名」确认。

本机已安装微信开发者工具 2.02.2612010，旧版代码已成功执行过 CLI `preview`；重构后需要重新构建、真机验证。启动工具前要保证进程环境里没有 `ELECTRON_RUN_AS_NODE=1`，否则它会按 Node 进程直接退出。

## 生产接口

主项目 `pigent` 提供：

| 方法 | 路径 | 内容 | 状态 |
|---|---|---|---|
| POST | `/api/miniapp/wx-login` | `wx.login` 的 `code` 换 OpenID；未绑定返回短时 `bindTicket`，已绑定直接签发会话 | 已上线 |
| POST | `/api/miniapp/bind` | 首次绑定：`bindTicket` + 俱乐部账号密码 | 已上线 |
| POST | `/api/miniapp/login` | 兼容旧客户端的账号密码登录（小程序正式 UI 已不再使用） | 已上线 |
| GET | `/api/miniapp/session` | 校验 token，返回当前用户、可见页面和 `tabs` | 已上线；`tabs` 为工作区新增 |
| GET | `/api/miniapp/profile` | 当前用户、成员资料、公会名称 | 工作区新增 |
| POST | `/api/miniapp/logout` | 注销当前会话 | 已上线 |
| GET | `/api/miniapp/announcements` | 全员公告，按时间倒序，最多 100 条 | 已上线 |
| GET | `/api/miniapp/announcements/:id` | 单条公告，只允许全员公告 | 已上线 |
| GET | `/api/miniapp/results` | 最终名单，按时间倒序，最多 100 条 | 已上线 |
| GET | `/api/miniapp/activities` | 本人今天和未来可报名场次，含本人报名/签到状态 | 已上线 |
| PUT | `/api/miniapp/activities/:id/signup` | 报名或取消报名，`{ choice: 'yes' \| 'no' }` | 已上线 |
| POST | `/api/miniapp/activities/:id/check-in` | 当天签到，幂等 | 已上线 |
| GET | `/api/miniapp/data` | 当前账号可查看的数据栏目 | 工作区新增 |
| GET | `/api/miniapp/data/:section` | 读取 `team / hunt / auction / allies / dragon / rank / audit / members`；`dragon` 支持 `?scope=local\|cross` | 工作区新增 |

接口特点：

- 数据接口需要 Bearer token；页面和数据栏目都会按服务端权限再次校验 401/403。
- 报名/签到要求当前账号绑定了当前公会的在会成员，访客不能操作。
- 活动接口只返回本人的报名和签到状态，不下发其他成员名单。
- 公告只取 `club_notices` 中 `member_id IS NULL AND recipient_id IS NULL` 的全员公告。
- 名单只返回 `title / prize / winners / note / publishedAt`。
- **多会租户**：`/api/miniapp/*` 的当前公会由 Bearer token 对应账号的归属自动决定
  （`users.guild_id`，缺失时按绑定成员的公会）；客户端传来的 `?guildId=` / `X-Guild-Id` 会被忽略。
  因此旧版本小程序即使仍固定携带 `?guildId=1`，分会账号登录后也会自动进入分会，无需先发新版小程序。
  `wx-login`、`bind`、`login` 登录时按账号归属落到对应公会，响应里 `user.guildId` 就是实际租户。
  `miniprogram/config.js` 的 `guildId` 仅用于本地 mock 数据源。
- 即使 Web 管理端启用了 `SITE_PASSWORD`，`/api/miniapp/*` 仍放行；接口自身要求登录并校验权限。
- `PUT /api/miniapp/activities/:id/signup` 规则与 Web 运营中心一致：未开始场次可报名/取消，已签到不能取消，已批准请假或已截止场次拒绝。
- `POST /api/miniapp/activities/:id/check-in` 只能签到当天场次；开场前页面显示报名，开场后显示签到。
- 数据查询接口保持只读；周常讨伐回复（`PUT /api/miniapp/data/hunt/reply`）、拍卖 / 队伍确认（`PUT /api/miniapp/data/feedback`）已复用主项目 Web 业务规则实现，只允许本人操作，待最终流水线发布后联调。
- 出勤核对复用讨伐回复与实到记录，只给 staff 查看，当前不提供修改入口。

## 公告与名单约定

- 多行公告：第一行作为卡片标题，其余行作为详情正文。
- 单行公告：整条作为标题，详情用正文样式完整显示。
- 名单页只展示最终结果，不出现开奖 / 分享 / 支付入口。
- 抽奖结果数据来自 Web 后台「抽奖」页写入的 `raffle_history`（经现有 `GET /api/miniapp/results` 只读下发）；0.2.9 起「我的通知」顶部新增「抽奖结果通知」卡片，按最新一期（同标题 + 上海发布日期）聚合展示，**页面会出现「抽奖结果通知」字样与中奖名单 / 奖品**。
- ⚠️ 抽奖结果展示 / 通知属于既有审核高风险项；提审前请管理员评估是否保留或按 `reports/release-0.2.7/review-options.md` 方案 A 下线，**提审备注不得写“无抽奖”**。详见 `reports/release-0.2.6-handoff.md` §四与 `reports/release-0.2.9/README.md` §6。
- 这些内容仍由 Web 管理端维护；小程序只读展示，不参与抽取 / 发奖。

## 测试

```powershell
npm test
```

当前 `npm test` 71 项通过（2026-12-30）：覆盖日期格式、mock 权限、活动报名/取消/签到、OpenID 首次绑定与自动登录适配、字段兼容、深色主题、替身六维雷达（10 项）与抽奖结果通知（`tests/raffle-notice.test.mjs`，19 项：最新一期聚合与去重、跨日/跨年、空值/长文本与日期格式化等）。**不覆盖**首页报名跳转、分组页渲染、通知页 UI 与模拟器/真机交互；这些由 `reports/release-0.2.9/` 下的只读桩、模拟器 QA 与静态审计覆盖（部分为 mock / 注入状态，详见各报告边界）。

主项目对应测试（其本轮新增用例在工作区，合并前需实际运行通过）：

```powershell
npx tsc --noEmit
node --test --test-isolation=none scripts/miniapp-api.test.mjs
```

主项目 CI 还会运行 `scripts/miniapp-smoke.mjs`：绑定唯一约束、访客隔离、报名/取消、当天签到幂等、管理端解绑后重新绑定。旧版测试通过不能替代本轮原型验收。

## 上线前还需确认

- 本轮工作区改动完成代码评审、测试并部署：小程序新页面依赖主项目的 `/api/miniapp/profile`、`/api/miniapp/data*` 和会话 `tabs`，未发布前正式域名无法支持重构后的页面。
- 按 HTML 原型完成并验证周常讨伐回复、拍卖确认、队伍确认、深色外观等交互，以及逐页视觉核对。
- 回归 OpenID 首次绑定、自动登录、报名签到、公告和名单。
- 正式小程序后台的 request 合法域名和用户隐私保护指引（账号信息用于成员身份绑定）。
- **0.1.0** 已通过 CLI 上传为开发版本（首次 2026-12-30 11:05:43；11:29:05 按用户要求重传覆盖，项目备注 **“聚合版本1.0”**；TOTAL `555.7 KB` / `569061` bytes；本机日志 `/tmp/miniapp-upload-0.1.0-desc.log`）。**尚未设为体验版/提审/发布**：体验版需管理员在微信公众平台「版本管理」设置（CLI 的 `upload` 只生成开发版，无设置体验版/删除开发版命令），之后仍需提交审核并发布；旧的 `0.0.2`（默认版本号重复上传）与 `0.2.11`（曾为体验版）请在后台删除，后台统一保留 `0.1.0`。真机重点确认分会账号首页/个人中心不闪现主会名、加载后显示分会名，并回归首页报名→分组页、通知页抽奖卡片与亮/暗主题。
- **0.1.0 仍不是合规精简版**：抽奖结果展示/通知（`raffle_history` → `/api/miniapp/results`，且通知页主动展示）、AI 替身、UGC 自由文本、隐私首屏告知、备案 / request 合法域名 / 测试账号等阻断项仍在；抽奖展示与通知会提高审核风险。详见 `reports/release-0.2.6-handoff.md` §四与 `reports/release-0.2.9/README.md` §6。
- 准备一个未绑定微信的审核测试账号，填写小程序备案信息后提交审核。
- 生产环境首次使用时，管理员账号需要先在 Web 后台绑定成员档案，才有“活动”菜单和报名/签到权限。

## 视觉

- 唯一视觉规范是 `C:\Users\XRF\Downloads\PIGENT_小程序体验版.html`，当前尚未完成逐页对齐验收。
- 本轮已向 `miniprogram/styles/prototype.wxss` 和 `miniprogram/assets/` 迁移原型所需样式与图标，但四 Tab 和二级页的细节、弹层、空态、暗色主题仍需对照 HTML 检查。
- 旧版品牌变量仍保留用于旧页面；不要用旧版 `preview/` 页面或旧截图证明新 UI 已与 HTML 一致。
