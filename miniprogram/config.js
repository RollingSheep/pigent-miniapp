/**
 * 数据源配置：
 * - mock：使用 miniprogram/data/seed.js，适合没有后端或离线预览。
 * - remote：请求正式后端 /api/miniapp/*。
 *
 * 当前已切到正式 HTTPS 域名。临时做离线演示时，可把 dataSource 改回
 * 'mock'（演示账号见 data/seed.js）；本地预览服务仍由 npm run preview 提供。
 * 微信开发者工具联调本地预览服务时，也可暂时把 apiBase 改为
 * 'http://127.0.0.1:4173'（project.config.json 需保持 urlCheck: false）。
 *
 * 远程模式下登录后进入哪个会由服务端按成员账号归属决定，guildId 仅用于本地 mock。
 */
module.exports = {
  dataSource: 'remote',
  apiBase: 'https://liulanggezi.online',
  guildId: 1
};
