# PIGENT 小程序

「廷根流浪鸽子」俱乐部公告与活动结果名单的**只读**微信小程序。

## 边界

- 用户只读：不登录、不注册、不发布、不评论、不上传、不修改资料。
- 公告编辑、名单登记、抽奖抽取全部在 Web 管理端完成，小程序只展示最终结果。
- 不接微信支付、手机号快速验证、AI、web-view；个人主体即可。
- 当前不需要社交-社区/论坛、深度合成等类目。
- **公开可访问**：首版没有登录或访问口令，任何能打开小程序的人都能看到公告和名单。不要发布手机号、身份证号、住址等敏感内容；如后续需要仅成员可见，再加统一口令或登录，并同步更新隐私/审核口径。

## 目录

```text
miniprogram/          原生微信小程序
  pages/
    announcements/    公告列表
    announcement/     公告详情
    results/          活动结果名单
  components/topbar/  品牌导航栏
  services/api.js     mock / remote 数据适配
  data/seed.js        本地演示数据
  assets/             品牌图片、图标
preview/              浏览器版本地预览（手机外框 + 侧边导航）
scripts/
  preview-server.mjs  本地静态资源 + 只读 API
project.config.json   微信开发者工具项目配置（当前为 touristappid）
```

## 本地预览（不需要安装微信开发者工具）

要求 Node.js 22 或更高版本，没有第三方依赖。

```powershell
cd C:\Users\XRF\Documents\pigent-miniapp
npm run preview
```

打开：

- 公告：http://127.0.0.1:4173/
- 名单：http://127.0.0.1:4173/?page=results

预览服务同时提供与生产后端一致形状的只读接口：

```text
GET /api/miniapp/announcements
GET /api/miniapp/announcements/:id
GET /api/miniapp/results
```

数据来自 `miniprogram/data/seed.js`，只读，不写数据库。端口被占用时可换端口：

```powershell
$env:PORT=4174; npm run preview
```

## 用微信开发者工具打开

1. 确认已执行 `npm run preview`。
2. 微信开发者工具选择「导入项目」，目录选 `C:\Users\XRF\Documents\pigent-miniapp`。
3. 当前 `project.config.json` 的 `appid` 是 `touristappid`，拿到正式 AppID 后替换。
4. 默认 `miniprogram/config.js` 为 `dataSource: 'mock'`，不启动本地服务也能看界面。
5. 联调本地接口时改成：

```js
module.exports = {
  dataSource: 'remote',
  apiBase: 'http://127.0.0.1:4173',
  guildId: 1
};
```

`project.config.json` 已设置 `urlCheck: false`，开发者工具可直接访问本地 HTTP。真机预览不能访问电脑的 `127.0.0.1`，请使用局域网 IP 或生产 HTTPS 域名；正式版必须使用已 ICP 备案的 HTTPS 域名。

生产配置：

```js
module.exports = {
  dataSource: 'remote',
  apiBase: 'https://【俱乐部正式域名】',
  guildId: 1
};
```

## 生产接口

主项目 `pigent` 新增了公开只读接口：

| 方法 | 路径 | 内容 |
|---|---|---|
| GET | `/api/miniapp/announcements` | 全员公告，按时间倒序，最多 100 条 |
| GET | `/api/miniapp/announcements/:id` | 单条公告，只允许全员公告 |
| GET | `/api/miniapp/results` | 已登记的抽奖最终名单，按时间倒序，最多 100 条 |

接口特点：

- 不需要登录，不返回任何用户账号、会话或 OpenID。
- 即使 Web 管理端启用了 `SITE_PASSWORD` 访问密码，这三个只读接口也会放行，供小程序访问。
- 公告只取 `club_notices` 中 `member_id IS NULL AND recipient_id IS NULL` 的全员公告；成员提醒和定向通知不会进入小程序。
- 名单只返回 `title / prize / winners / note / publishedAt`，不返回随机数、抽奖范围等过程数据。
- 支持 `?guildId=1` 选择俱乐部，默认 1。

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
- 大圆角卡片、轻阴影、品牌鸽子折纸标、头图、底部双 Tab

浏览器预览与原生小程序共用品牌素材和数据模型，但预览是独立 H5 实现，不是把 WXML 编译进浏览器。

## 后续可选项（当前未做）

- 公告置顶、分类、搜索。
- 名单按活动类型筛选、详情页。
- 后端分页；目前上限 100 条，后续数据多时再加游标分页。
- 多俱乐部选择；当前通过 `config.js` 的 `guildId` 指定。

## 验收要点

- 两个 Tab、公告详情、返回、空态、错误重试、下拉刷新。
- 公告只展示全员公告，看到个人提醒即为 Bug。
- 名单页只有展示，不应出现「抽奖 / 开奖 / 分享 / 参与」按钮。
- 无登录入口、无用户发布/评论/上传入口。
