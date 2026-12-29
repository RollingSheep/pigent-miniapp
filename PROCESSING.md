# PROCESSING

## 当前正在处理

### 1. 生产环境联调
- [x] 主后端鉴权版本已发布（`5aa31ce`），生产未登录接口返回 401。
- [x] 正式域名 `https://liulanggezi.online` 已写入 `config.js`，HTTPS 可用，健康检查返回 200。
- [x] 生产配置下微信开发者工具 CLI preview 构建成功。
- [ ] 生产 `200/403` 还需真实俱乐部账号；当前没有可用凭据，未做登录成功链路验证。
- [x] 在微信公众平台后台把 `https://liulanggezi.online` 加入 request 合法域名（用户确认）。
- [ ] 用真实 Web 账号验证：staff 看到两个 Tab，member/viewer 只看到公告。
- [ ] 确认生产 `raffle` 权限配置符合“成员是否可见名单”的预期。

### 2. 真机与审核准备
- [x] 微信开发者工具已登录、打开项目，CLI preview 构建成功。
- [x] 已生成生产配置的真机预览二维码：`.preview-screens/wechat-preview-production.png`。
- [ ] 扫描预览二维码/真机预览，确认登录页、管理员双 Tab、普通成员单 Tab、公告详情和退出登录。
- [ ] 确认 AppID `wx6d218e1527fd0cc7` 是正式还是测试号；正式上线前确保是正式 AppID。
- [ ] 准备审核测试账号（俱乐部账号密码，用于审核员登录）。
- [ ] 完成小程序备案后提交审核。

## 当前本地状态
- 本地预览：`http://127.0.0.1:4173`（由 `npm run preview` 启动）。
- 本地演示账号：`admin` / `manager` 看公告+名单；`member` / `viewer` 只看公告；密码均为 `pigent-demo`。
- 微信开发者工具：已登录、已打开项目、CLI preview 已成功。
- 主后端已发布提交 `5aa31ce`；小程序最新进度以仓库 `main` 为准。
