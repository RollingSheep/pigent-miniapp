# DONE

> **当前结论：功能开发阶段重新进行中。旧版页面保留，但不作为原型对齐完成依据。**
>
> 当前主线是以 `C:\Users\XRF\Downloads\PIGENT_小程序体验版.html` 为唯一 UI/功能规范的整体重构。完成度不再用百分比表示；本轮页面和真实只读数据接口已推送并上线，但交互、视觉验收、真机与提审尚未全部完成。

## 最新进展：伤害工具箱小程序 web-view 与成员属性面板（2026-12-30）

> 状态（2026-12-30 16:02 更新）：**主项目已发布生产并验证；开发版 `0.1.1` 已上传，待管理员设为体验版、配置业务域名与真机验收**。生产实测三张真实截图经 DeepSeek 视觉识别 45 项属性并入库；DevTools 模拟器 web-view 已打开生产 9 模块页并自动登录。

- [x] **开发版 `0.1.1` 上传**：2026-12-30 16:02:02（HKT），备注「聚合版本1.1：伤害工具箱 web-view 与属性截图面板」，TOTAL `573111` bytes（559.7 KB），AppID `wx818eecb58f2b3c69`，exit 0；本机日志 `/tmp/miniapp-upload-0.1.1.log`。仍待管理员设为体验版、配置业务域名 `liulanggezi.online` 并真机验收。
- [x] **小工具页「伤害计算」入口改造**（`miniprogram/pages/tools/index.js`）：由 `/pages/damage/index` 改为 `/pages/damage-tools/index`，副标题更新为「学徒 / 魔女 9 模块 · 旧版占卜家」；旧原生 `pages/damage/index` 保留（占卜家计算器不再是小工具主入口，Web 页内仍可切换旧版）。
- [x] **新增 web-view 页面**（`miniprogram/pages/damage-tools/index.{js,json,wxml,wxss}`，已在 `miniprogram/app.json` 注册）：用 `web-view` 打开主站 `https://liulanggezi.online/#damage-calculator`；首屏先取一次性票据再加载 Web 页，含加载中 / 失败重试状态与主题同步；失败文案提示检查业务域名后重试。
- [x] **短时效票据 SSO**（`miniprogram/services/api.js` 新增 `getDamageToolsUrl()`）：每次 `onLoad` / 重试调用 `POST /api/miniapp/damage-tools/ticket`（Bearer，`redirect:false` 避免误跳登录页），返回 `path` 拼到 `config.apiBase` 作为 web-view 地址；不缓存 URL、不把 Web 会话或站点密码暴露到小程序。本地 mock 模式直接报错提示切远程数据源。后端 `GET /api/miniapp/damage-tools/open` 校验约 5 分钟有效的 HMAC 票据（`u` + `exp` + `sig`）后重新校验 active 用户与权限，建 Web 会话（`pigent_sid`，配置了 `SITE_PASSWORD` 时同时写 `pigent_gate`，并写 `pigent_guild`）并 302 到 `/#damage-calculator`，成员在 web-view 内免二次登录 / 免输入站点密码。**安全边界**：服务端未存 nonce，票据在 5 分钟有效期内可重复兑换（非严格一次消费），依赖短 TTL + 权限复核 + HTTPS。
- [x] **主项目同步（本仓库外，见主项目 `docs/damage-tools-miniapp-handoff.md`）**：① 后台 API（均在 `/api/miniapp/`，gate 放行、租户按账号归属）：`POST /api/miniapp/damage-tools/ticket`（校验 Web `damage-calculator` 页面权限）、`GET /api/miniapp/damage-tools/open`、`GET/PUT /api/miniapp/damage-panel`、`POST /api/miniapp/damage-panel/ocr`；② 新表 `member_damage_panels`（`db/schema.sql` 自动建表，`guild_id + member_id` 主键，`pve` / `pvp` / `attributes` / `updated_at` / `updated_by`，无人工迁移、向后兼容）；③ Web 伤害页 PVE / PVP「自身面板」新增**上传自身角色「详细属性」截图（1–3 张，随屏幕大小）**，DeepSeek 视觉只抄录可见标签 → 原文数值，`public/damage-panel.js` 确定性映射后自动填入并入库；界面提示先进入角色页面点右下角「详细属性」再截图；也可手改，防抖 `PUT` 自动保存；④ 面板随成员档案走，Web 与小程序 web-view 跨端互通，其余本地记录仍在浏览器 localStorage。
- [x] **权限与安全边界**：小程序入口仍校验 `dragon`（小工具）；Web 页面为 `damage-calculator`，**ticket 端校验后者**，无权限时票据签发失败、页面展示错误与重试。不放宽 `SITE_PASSWORD`、不改 `X-Frame-Options DENY`（web-view 为顶层打开，不受该头影响）。
- [x] **验证结果**：小程序 `npm test` **71/71** 通过（2026-12-30 复跑，exit 0）；`node --check` **48/48**（42 个 `miniprogram/**/*.js` + 6 个 `tests` / `scripts` 的 `.mjs`，全部通过）。主项目：`npx tsc --noEmit` 通过；新单测 `scripts/damage-panel.test.mjs` **10/10** 通过；`scripts/damage-browser.mjs` 全绿（exit 0，299 个本地请求全部成功；该脚本未新增面板断言，新面板行为另由未入库的临时 headless 定向冒烟覆盖）。**全量回归（`test-all` / `miniapp-smoke` 新增的面板 / OCR / 票据 SSO 断言）与流水线已随流水线 `52706709584` 全部成功；本地 `node scripts/test-all.mjs miniapp` 通过**，由 lead / 服务端侧验证；生产部署后做接口 / mock 验证。**真机验收仍未做（需业务域名与体验版）。**
- [ ] **待办（发布与管理员）**：① 主项目提交 / 推送 / 流水线与生产部署，验证线上接口；② 小程序版本上传并设为体验版（`upload` 只生成开发版，需管理员在微信公众平台操作）；③ 微信公众平台配置**业务域名** `liulanggezi.online`（域名根放置校验文件，未配置时真机 web-view 无法打开）；④ iOS / Android 真机验收：web-view 打开、免登 SSO、旧版占卜家切换、连招复制、滚动 / 返回 / 软键盘、320 / 390 宽度、面板跨端读取、截图上传与手改保存。
- [ ] **已知限制**：web-view 和小程序旧版页的本地记录不互通（`pigent_damage_calculator_v1` vs Web localStorage）；**PVE / PVP 自身面板已入库所以跨端互通**，其它本地存储（技能 / 目标 / 天赋 / 封印物 / 物质方案 / 保底记录 / 主题）仍在浏览器 / web-view；DeepSeek 视觉未配置时 OCR 返回 `501`（页面可手填）；截图识别失败 / 无字段返回 `422` 且不覆盖旧数据。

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
