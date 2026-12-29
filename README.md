# PIGENT 小程序

「廷根流浪鸽子」俱乐部的原生微信小程序：成员报名、签到、公告与活动结果名单。

## 已实现

- **首次进入绑定**：`wx.login` → 服务端用 `code` 换微信 OpenID → 用户输入俱乐部账号密码完成绑定。
- **之后自动登录**：再次进入只需要 `wx.login`，服务端用 OpenID 找到成员账号并签发会话，不再输入密码。
- **活动报名**：运营/日程场次可报名、取消报名；开场前截止。
- **当天签到**：当天场次可直接签到，已报名或未报名都可以；重复签到保持第一次签到时间。
- **按权限显示菜单**：活动、公告、名单三个 Tab 由角色、在会成员身份和 Web 菜单权限共同决定。
- **公告与名单**：只展示全员公告和最终名单，公告编辑、抽奖抽取仍在 Web 管理端。
- Web 账号管理可查看“已绑定微信/未绑定”，管理员可解绑小程序微信；解绑后需要重新用账号密码绑定。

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
- AppSecret 只在服务端使用，不写进仓库，不返回小程序，也不在日志中记录。
- `WX_APPID` 必须是 `wx` 开头的 18 位 AppID；误填其他格式时服务端会回退到正式小程序 AppID 并记录一条不含配置值的警告。
- 微信接口出错时返回安全诊断码（如 `WX_APPID_INVALID`、`WX_SECRET_INVALID`、`WX_IP_NOT_ALLOWED`），不会返回 AppID/AppSecret 原值。
- 绑定票据由 `SESSION_SECRET` 签名，10 分钟有效；小程序改不动 OpenID。
- `wx.login` 的 `session_key` 不下发、不落库。

### 需要配置的环境变量

| 变量 | 说明 |
|---|---|
| `WX_APPID` | 小程序 AppID，默认 `wx818eecb58f2b3c69` |
| `WX_APP_SECRET` | 小程序 AppSecret，只放服务端或 GitHub Secret |

生产发布流水线会从 GitHub Secret 读取 `WX_APPID` 和 `WX_APP_SECRET`，写入服务器的 `/opt/pigent/.env.wechat`（权限 0600），不会进入源码包。未配置 AppSecret 时服务仍可启动，但微信登录返回“微信登录尚未配置”。

本地开发可在 `pigent/.env` 中加入这两项。

## 菜单权限

| 小程序页面 | 可见条件 | 默认可见角色 |
|---|---|---|
| 活动 | 有 `operations` 权限 + 当前公会 `in_guild` 成员 + 非访客 | 已绑定成员的 `member` 及以上角色 |
| 公告 | 有 `operations` 权限 | 所有登录角色 |
| 名单 | 有 `raffle` 权限 | 管理员 / 活动指挥（staff） |

- 没有绑定成员档案或角色是 `viewer` 时，不显示“活动”，接口也会拒绝报名签到。
- 如果希望普通成员也能看名单，在 Web 后台菜单权限中把 `raffle` 改成 `member`。
- 权限每次进入页面都会从服务端重新读取。

## 目录

```text
miniprogram/          原生微信小程序
  pages/
    login/            首次绑定俱乐部账号 / 本地演示登录
    activities/       活动报名与当天签到
    announcements/    公告列表
    announcement/     公告详情
    results/          活动结果名单
  components/
    topbar/           品牌导航栏
    bottom-nav/       按权限动态显示的底部导航
  services/api.js     微信登录、绑定、活动、公告、名单、mock / remote 适配
  data/seed.js        本地演示数据、活动模板和演示账号
  assets/             品牌图片、图标
preview/              浏览器本地预览（手机外框 + 角色演示）
scripts/
  preview-server.mjs  本地预览接口（支持活动报名签到）
tests/                小程序纯函数、权限和微信登录流程测试
```

## 本地预览

要求 Node.js 22 或更高版本，没有第三方依赖。

```powershell
cd C:\Users\XRF\Documents\pigent-miniapp
npm run preview
```

打开 http://127.0.0.1:4173/ 。浏览器预览无法调用微信的 `wx.login`，所以这里仍用演示账号模拟“已经绑定”的身份；正式小程序才使用 OpenID 自动登录。

| 账号 | 密码 | 角色 | 可见页面 |
|---|---|---|---|
| `admin` | `pigent-demo` | 超级管理员 | 活动、公告、名单 |
| `manager` | `pigent-demo` | 活动指挥 | 活动、公告、名单 |
| `member` | `pigent-demo` | 成员 | 活动、公告 |
| `viewer` | `pigent-demo` | 访客 | 公告 |

演示账号只存在于本地预览和手动切回 `mock` 时，生产环境不会使用。端口被占用时可换端口：

```powershell
$env:PORT=4174; npm run preview
```

本地服务接口：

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

数据来自 `miniprogram/data/seed.js`，本地预览不会写生产数据库。

## 用微信开发者工具打开

1. 先启动本地服务：`npm run preview`；不启动也可以，正式配置会直接访问生产域名。
2. 微信开发者工具需要登录（本机已登录 `Cola` 并成功编译本项目）。
3. 「导入项目」目录选 `C:\Users\XRF\Documents\pigent-miniapp`。
4. `project.config.json` 使用正式小程序 AppID `wx818eecb58f2b3c69`。`wx6be8fe1fb73d0236` 是小游戏 AppID，`wx6d218e1527fd0cc7` 是临时测试号，均不能用于上线。
5. `miniprogram/config.js` 当前为正式接口：

```js
module.exports = {
  dataSource: 'remote',
  apiBase: 'https://liulanggezi.online',
  guildId: 1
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

本地预览的演示账号与上表一致。完全离线演示时把 `dataSource` 改为 `'mock'`。`project.config.json` 已设置 `urlCheck: false`，开发者工具可直接访问本地 HTTP；真机预览不能访问电脑的 `127.0.0.1`。

正式接口域名：`https://liulanggezi.online`。真机/体验版要求该域名已经加入**正式小程序**后台的 request 合法域名；如果请求被拦，先在 `wx818eecb58f2b3c69` 后台「开发管理 → 开发设置 → 服务器域名」确认。

本机已安装微信开发者工具 2.02.2612010，并成功执行过 CLI `preview`。启动工具前要保证进程环境里没有 `ELECTRON_RUN_AS_NODE=1`，否则它会按 Node 进程直接退出。

## 生产接口

主项目 `pigent` 提供：

| 方法 | 路径 | 内容 |
|---|---|---|
| POST | `/api/miniapp/wx-login` | `wx.login` 的 `code` 换 OpenID；未绑定返回短时 `bindTicket`，已绑定直接签发会话 |
| POST | `/api/miniapp/bind` | 首次绑定：`bindTicket` + 俱乐部账号密码 |
| POST | `/api/miniapp/login` | 兼容旧客户端的账号密码登录（小程序正式 UI 已不再使用） |
| GET | `/api/miniapp/session` | 校验 token，返回当前用户与最新可见页面 |
| POST | `/api/miniapp/logout` | 注销当前会话 |
| GET | `/api/miniapp/activities` | 本人今天和未来可报名场次，含本人报名/签到状态 |
| PUT | `/api/miniapp/activities/:id/signup` | 报名或取消报名，`{ choice: 'yes' | 'no' }` |
| POST | `/api/miniapp/activities/:id/check-in` | 当天签到，幂等 |
| GET | `/api/miniapp/announcements` | 全员公告，按时间倒序，最多 100 条 |
| GET | `/api/miniapp/announcements/:id` | 单条公告，只允许全员公告 |
| GET | `/api/miniapp/results` | 最终名单，按时间倒序，最多 100 条 |

接口特点：

- 数据接口需要 Bearer token；活动、公告、名单会按服务端权限再次校验 401/403。
- 报名/签到要求当前账号绑定了当前公会的在会成员，访客不能操作。
- 活动接口只返回本人的报名和签到状态，不下发其他成员名单。
- 公告只取 `club_notices` 中 `member_id IS NULL AND recipient_id IS NULL` 的全员公告。
- 名单只返回 `title / prize / winners / note / publishedAt`。
- 支持 `?guildId=1` 选择俱乐部，默认 1。
- 即使 Web 管理端启用了 `SITE_PASSWORD`，`/api/miniapp/*` 仍放行；接口自身要求登录并校验权限。
- `PUT /api/miniapp/activities/:id/signup` 规则与 Web 运营中心一致：未开始场次可报名/取消，已签到不能取消，已批准请假或已截止场次拒绝。
- `POST /api/miniapp/activities/:id/check-in` 只能签到当天场次；开场前页面显示报名，开场后显示签到。

## 公告与名单约定

- 多行公告：第一行作为卡片标题，其余行作为详情正文。
- 单行公告：整条作为标题，详情用正文样式完整显示。
- 名单页只展示最终结果，不出现抽奖/开奖/分享入口。
- 这些内容仍由 Web 管理端维护。

## 测试

```powershell
npm test
```

覆盖日期格式、上海日期边界、mock 权限、活动报名/取消/签到、OpenID 首次绑定与自动登录适配、字段兼容等 12 项。

主项目对应测试：

```powershell
npx tsc --noEmit
node --test --test-isolation=none scripts/miniapp-api.test.mjs
```

主项目 CI 还会运行 `scripts/miniapp-smoke.mjs`：绑定唯一约束、访客隔离、报名/取消、当天签到幂等、管理端解绑后重新绑定。

## 上线前还需确认

- 真机/体验版登录：首次绑定 → 下次自动登录 → 不同角色菜单 → 公告/名单。
- 真机验证活动报名、取消、签到，以及 Web 管理端同步。
- 正式小程序后台的 request 合法域名和用户隐私保护指引（账号信息用于成员身份绑定）。
- 准备审核测试账号，填写小程序备案信息后提交审核。
- 生产环境首次使用时，管理员账号需要先在 Web 后台绑定成员档案，才有“活动”菜单和报名/签到权限。

## 视觉

- 背景 `#eaf1f3`，卡片 `#fafdfe`，墨色 `#20394b`
- 青绿主色 `#086f69`，暖橙强调 `#a44d1c` / `#ffb071`
- 大圆角卡片、轻阴影、品牌鸽子折纸标、头图、底部导航
- 浏览器预览是独立 H5，不是把 WXML 编译进浏览器；视觉和原生小程序保持同一套品牌变量。
