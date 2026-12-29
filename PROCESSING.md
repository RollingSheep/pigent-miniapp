# PROCESSING

## 当前正在处理

### 1. OpenID 自动登录与报名签到
- [x] 主后端新增 `miniapp_bindings` 表（AppID + OpenID 唯一、账号唯一）。
- [x] 新增 `/api/miniapp/wx-login`、`/api/miniapp/bind`，支持首次绑定和后续 OpenID 自动登录。
- [x] 新增 `/api/miniapp/activities`、报名/取消报名、当天签到接口。
- [x] 小程序新增“活动”页并放在首位；登录页改为微信自动登录 + 首次绑定表单。
- [x] 菜单按 `operations` / `raffle` 权限和在会成员身份显示。
- [x] Web 账号管理显示小程序绑定状态并支持解绑。
- [x] 本地小程序测试 12 项通过；主后端 typecheck 通过，纯函数/权限测试 11 项通过。
- [x] GitHub Secrets 已配置 `WX_APPID`、`WX_APP_SECRET`，流水线会把密钥写入服务器 `.env.wechat`。
- [x] 主项目 CI 通过（类型检查、全量回归、`miniapp-smoke`、发布）。
- [x] 生产确认 AppSecret 注入生效：错误 code 返回 401 `WX_CODE_INVALID`，不再是 503/502。
- [x] 微信开发者工具模拟器真实 `wx.login` 成功，停在首次绑定页。
- [x] 用户确认真实账号测试通过：首次绑定、后续自动登录、报名/签到和权限菜单。

### 2. 生产环境联调
- [x] 正式域名 `https://liulanggezi.online` 已写入 `config.js`，HTTPS 可用，健康检查返回 200。
- [x] 正式 AppID `wx818eecb58f2b3c69` 已通过微信开发者工具 CLI `preview` 构建，产物约 159.5 KB。
- [x] 模拟器真实 `wx.login` 已验证到“首次使用，绑定俱乐部账号”页面。
- [ ] 在正式小程序 `wx818eecb58f2b3c69` 后台确认 request 合法域名 `https://liulanggezi.online`。
- [x] 真实账号权限菜单验证通过：有成员档案的普通成员看到“活动 + 公告”，访客只看到公告，staff 看到“活动 + 公告 + 名单”（用户确认）。
- [x] 真实账号报名/取消报名/签到会同步到 Web 管理端（用户确认）。

### 3. 真机与审核准备
- [x] 微信开发者工具已登录、打开项目，CLI preview 构建成功。
- [x] 已生成生产配置的真机预览二维码：`.preview-screens/wechat-preview-production.png`。
- [x] 管理员已把当前开发者工具微信 `Cola` 加入正式小程序项目成员（用户确认）。
- [ ] 把要扫码体验的 `呵呵怪` 加进正式小程序“体验成员”（如需体验版）。
- [x] 微信登录、首次绑定、后续自动登录、权限菜单、公告详情、报名签到已验证（用户确认）。

### 4. 发布准备
- [ ] 上传体验版。
- [ ] 准备一个未绑定微信的审核测试成员账号，并在 Web 账号管理确认状态为“未绑定”。
- [ ] 更新用户隐私保护指引，说明微信 OpenID 与俱乐部账号的绑定用途。
- [ ] 完成小程序备案、填写审核备注、提交审核后发布。

## 当前本地状态
- 本地预览：`http://127.0.0.1:4173`（由 `npm run preview` 启动）。
- 本地演示账号：`admin` / `manager` 看活动+公告+名单；`member` 看活动+公告；`viewer` 只看公告；密码均为 `pigent-demo`。
- 浏览器预览无法调用 `wx.login`，仍用演示账号模拟“已绑定身份”；正式小程序才使用 OpenID 自动登录。
- 微信开发者工具：已登录、已打开项目、CLI preview 已成功。
- 当前项目 AppID 为正式小程序 `wx818eecb58f2b3c69`。
- 主后端最新已发布提交为 `f568df1`；OpenID/报名签到/管理端解绑均已上线。
- 本地预览服务后台任务：`pwsh-91ce6f2915b04c0f`。
