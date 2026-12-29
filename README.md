# PIGENT 小程序

「廷根流浪鸽子」俱乐部公告与活动结果名单的**只读**微信小程序。

## 边界

- 登录后只读：不开放注册、不发布、不评论、不上传、不修改资料；账号由 Web 管理端创建和停用。
- 公告编辑、名单登记、抽奖抽取全部在 Web 管理端完成，小程序只展示最终结果。
- 不接微信支付、手机号快速验证、AI、web-view；个人主体即可。
- 当前不需要社交-社区/论坛、深度合成等类目。
- 登录用俱乐部账号（不是微信账号）；不同角色按 Web 菜单权限看到不同页面。

### 页面权限

直接复用 Web 的菜单权限设置，不另建一套权限：

| 小程序页面 | 对应 Web 权限 | 默认可见角色 |
|---|---|---|
| 公告 | `operations` | 所有登录角色 |
| 名单 | `raffle` | 管理员 / 管理（staff） |

- `superadmin / admin / manager` 默认能看到公告和名单。
- `member / viewer` 默认只能看到公告，直接点名单会看到无权限。
- 如果希望普通成员也能看名单，在 Web 后台菜单权限中把 `raffle` 改成 `member` 即可；权限在每次进入页面时刷新。
- 如果两个权限都关闭，登录后会显示“当前账号暂无可用页面”。

## 目录

```text
miniprogram/          原生微信小程序
  pages/
    login/            俱乐部账号登录
    announcements/    公告列表
    announcement/     公告详情
    results/          活动结果名单
  components/
    topbar/           品牌导航栏
    bottom-nav/       按权限动态显示的底部导航
  services/api.js     会话、mock / remote 数据适配
  data/seed.js        本地演示数据和演示账号
  assets/             品牌图片、图标
preview/              浏览器版本地预览（手机外框 + 登录 + 角色切换）
scripts/
  preview-server.mjs  本地静态资源 + 带登录/权限的只读 API
tests/                小程序纯函数与演示账号测试
project.config.json   微信开发者工具项目配置（AppID: wx818eecb58f2b3c69）
```

## 本地预览（不需要安装微信开发者工具）

要求 Node.js 22 或更高版本，没有第三方依赖。

```powershell
cd C:\Users\XRF\Documents\pigent-miniapp
npm run preview
```

打开 http://127.0.0.1:4173/ ，使用登录页的演示账号按钮进入：

| 账号 | 密码 | 角色 | 可见页面 |
|---|---|---|---|
| `admin` | `pigent-demo` | 超级管理员 | 公告、名单 |
| `manager` | `pigent-demo` | 管理 | 公告、名单 |
| `member` | `pigent-demo` | 成员 | 公告 |
| `viewer` | `pigent-demo` | 访客 | 公告 |

演示账号只存在于本地预览和手动切回 `mock` 时，生产环境不会使用。端口被占用时可换端口：

```powershell
$env:PORT=4174; npm run preview
```

当前本地服务提供：

```text
POST /api/miniapp/login
GET  /api/miniapp/session
POST /api/miniapp/logout
GET  /api/miniapp/announcements
GET  /api/miniapp/announcements/:id
GET  /api/miniapp/results
GET  /api/miniapp/demo-accounts      仅本地预览用于列出演示账号
```

数据来自 `miniprogram/data/seed.js`，只读，不写数据库。

## 用微信开发者工具打开

1. 先启动本地服务：`npm run preview`。
2. 微信开发者工具需要先登录（本机已登录并打开过项目；如重新登录，用微信扫码）。
3. 「导入项目」目录选 `C:\Users\XRF\Documents\pigent-miniapp`。
4. `project.config.json` 当前已使用正式小程序 AppID `wx818eecb58f2b3c69`。当前开发者工具登录的微信是 `Cola`，必须先由该小程序管理员把 `Cola` 加进这个 AppID 的“项目成员/开发者”，否则 CLI 会报“登录用户不是该小程序的开发者”。`wx6be8fe1fb73d0236` 是小游戏 AppID，不能使用；`wx6d218e1527fd0cc7` 是临时测试号，也不再使用。
5. 当前 `miniprogram/config.js` 已切到正式接口：

```js
module.exports = {
  dataSource: 'remote',
  apiBase: 'https://liulanggezi.online',
  guildId: 1
};
```

登录使用 Web 后台创建的真实俱乐部账号。微信开发者工具里也可以临时切到本地预览接口：

```js
module.exports = {
  dataSource: 'remote',
  apiBase: 'http://127.0.0.1:4173',
  guildId: 1
};
```

本地预览接口的演示账号与上方表格一致。若想完全离线，就把 `dataSource` 改为 `'mock'`。`project.config.json` 已设置 `urlCheck: false`，开发者工具可直接访问本地 HTTP；真机预览不能访问电脑的 `127.0.0.1`，请使用局域网 IP 或生产 HTTPS 域名；正式版必须使用已 ICP 备案的 HTTPS 域名。

正式接口域名：`https://liulanggezi.online`。上线前要在**正式小程序 `wx818eecb58f2b3c69`** 的微信公众平台后台「开发管理 → 开发设置 → 服务器域名」把 `https://liulanggezi.online` 加入 request 合法域名（需要管理员扫码），否则真机/体验版会被合法域名校验拦截。不要加到小游戏账号 `wx6be8fe1fb73d0236`。

本机已安装微信开发者工具 2.02.2612010，已扫码登录、打开本项目，CLI 已成功执行一次预览构建（约 132.9 KB）。本地 CLI 服务端口为 `55975`。启动工具前要保证进程环境里没有 `ELECTRON_RUN_AS_NODE=1`，否则它会按 Node 进程直接退出。

## 生产接口

主项目 `pigent` 提供以下接口：

| 方法 | 路径 | 内容 |
|---|---|---|
| POST | `/api/miniapp/login` | 俱乐部账号密码登录，返回 Bearer token 和可见页面 |
| GET | `/api/miniapp/session` | 校验当前 token，返回当前用户与可见页面 |
| POST | `/api/miniapp/logout` | 注销当前会话 |
| GET | `/api/miniapp/announcements` | 全员公告，按时间倒序，最多 100 条 |
| GET | `/api/miniapp/announcements/:id` | 单条公告，只允许全员公告 |
| GET | `/api/miniapp/results` | 已登记的抽奖最终名单，按时间倒序，最多 100 条 |

接口特点：

- 需要登录，数据接口都返回 401/403；token 通过 `Authorization: Bearer` 传递。
- 公告接口要求 `operations` 权限；名单接口要求 `raffle` 权限。
- 返回内容不包含用户账号、会话、随机数或抽奖范围。
- 公告只取 `club_notices` 中 `member_id IS NULL AND recipient_id IS NULL` 的全员公告；成员提醒和定向通知不会进入小程序。
- 名单只返回 `title / prize / winners / note / publishedAt`。
- 支持 `?guildId=1` 选择俱乐部，默认 1。
- 即使 Web 管理端启用了 `SITE_PASSWORD`，`/api/miniapp/*` 仍放行；接口自身要求登录并校验页面权限。

## 公告编辑约定

Web 管理端无需新增页面或数据库字段。小程序对现有公告正文做轻量排版：

- 多行公告：第一行作为卡片标题，其余行作为详情正文。
- 单行公告：整条作为标题，详情用正文样式完整显示。

例如在现有 Web 公告输入框中填写：

```text
本周活动安排

周三、周五例行活动照常进行。
请提前十分钟到场。
```

小程序列表标题就是「本周活动安排」，点进去显示完整正文。

## 视觉

按 `PIGENT_小程序体验版.html` 抽取：

- 背景 `#eaf1f3`，卡片 `#fafdfe`，主墨色 `#20394b`
- 青绿主色 `#086f69`，暖橙强调 `#a44d1c` / `#ffb071`
- 大圆角卡片、轻阴影、品牌鸽子折纸标、头图、底部导航

浏览器预览与原生小程序共用品牌素材和数据模型，但预览是独立 H5 实现，不是把 WXML 编译进浏览器。

## 测试

```powershell
npm test
```

覆盖日期格式化、权限文案、mock 数据、公告详情、不同演示账号拿到不同页面权限等。

## 后续可选项（当前未做）

- 公告置顶、分类、搜索。
- 名单按活动类型筛选、详情页。
- 后端分页；目前上限 100 条，后续数据多时再加游标分页。
- 多俱乐部选择；当前通过 `config.js` 的 `guildId` 指定。
- 微信登录/UnionID 绑定；当前仍用 Web 创建的俱乐部账号密码。

## 验收要点

- 管理员有两个 Tab（公告、名单），普通成员/访客只有公告一个 Tab。
- 成员手动访问名单页或接口应被挡住（页面跳转、接口 403）。
- 公告只展示全员公告，看到个人提醒即为 Bug。
- 名单页只有展示，不应出现「抽奖 / 开奖 / 分享 / 参与」按钮。
- 无用户发布/评论/上传入口，只有“退出登录/切换账号”。
