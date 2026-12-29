# PROCESSING

## 当前正在处理

### 1. 微信开发者工具登录与项目编译
- [ ] 微信开发者工具已启动到项目列表，但 CLI 检测到 `login: false`，需要管理员微信扫码登录一次。
- [ ] 当前 `project.config.json` 还是 `touristappid`，CLI `open` 报 code 10（不存在此 AppID）。
- [ ] 登录后在 IDE 导入项目，或提供真实 AppID 后替换；没有 AppID 时可在导入界面用测试号/游客模式。
- [ ] 在微信开发者工具内实际编译、点击角色流程、检查 WXML/WXSS 真机渲染。

### 2. 主后端鉴权版本发布
- [ ] 主项目 `pigent` 的登录/权限改动需要提交并推送，等待本次流水线。
- [ ] 发布后验证生产 `/api/miniapp/login`、`session`、`announcements`、`results` 的 401/200/403。
- [ ] 本次之后若只改小程序前端，不再等待主项目全量回归。

### 3. 生产环境联调
- [ ] 将正式 HTTPS 域名写入 `miniprogram/config.js` 的 `apiBase`，并改为 `dataSource: 'remote'`。
- [ ] 用真实 Web 账号验证：staff 看到两个 Tab，member/viewer 只看到公告。
- [ ] 确认生产 `raffle` 权限配置符合“成员是否可见名单”的预期。

## 当前本地状态
- 本地预览：`http://127.0.0.1:4173`（由 `npm run preview` 启动）。
- 本地演示账号：`admin` / `manager` 看公告+名单；`member` / `viewer` 只看公告；密码均为 `pigent-demo`。
- 微信开发者工具：已安装并运行到项目列表，未登录。
