# PROCESSING

## 当前正在处理

### 1. 生产环境联调
- [x] 主后端鉴权版本已发布（`5aa31ce`），生产未登录接口返回 401。
- [x] 正式域名 `https://liulanggezi.online` 已写入 `config.js`，HTTPS 可用，健康检查返回 200。
- [x] 生产配置下微信开发者工具 CLI preview 构建成功。
- [ ] 生产 `200/403` 还需真实俱乐部账号；当前没有可用凭据，未做登录成功链路验证。
- [ ] 在**正式小程序**后台把 `https://liulanggezi.online` 加入 request 合法域名；之前加在 `wx6be...` 小游戏账号下，不适用于本项目。
- [ ] 用真实 Web 账号验证：staff 看到两个 Tab，member/viewer 只看到公告。
- [ ] 确认生产 `raffle` 权限配置符合“成员是否可见名单”的预期。

### 2. 真机与审核准备
- [x] 微信开发者工具已登录、打开项目，CLI preview 构建成功。
- [x] 已生成生产配置的真机预览二维码：`.preview-screens/wechat-preview-production.png`。
- [ ] 扫描预览二维码/真机预览，确认登录页、管理员双 Tab、普通成员单 Tab、公告详情和退出登录。
- [ ] 取得正式小程序 AppID。已验证：`wx6d218e1527fd0cc7` 是小程序测试号（sandbox），`wx6be8fe1fb73d0236` 是小游戏 AppID；当前项目临时用测试号编译。
- [ ] 重新把域名、项目成员/体验成员配置到正式小程序账号下。
- [ ] 准备审核测试账号（俱乐部账号密码，用于审核员登录）。
- [ ] 完成小程序备案后提交审核。

## 当前本地状态
- 本地预览：`http://127.0.0.1:4173`（由 `npm run preview` 启动）。
- 本地演示账号：`admin` / `manager` 看公告+名单；`member` / `viewer` 只看公告；密码均为 `pigent-demo`。
- 微信开发者工具：已登录、已打开项目、CLI preview 已成功。
- 当前项目 AppID 临时为测试号 `wx6d218e1527fd0cc7`（`gameApp: false`、`isSandbox: true`）。
- 主后端已发布提交 `5aa31ce`；小程序最新进度以仓库 `main` 为准。
