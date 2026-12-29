/**
 * 数据源配置：
 * - mock：使用 miniprogram/data/seed.js，适合没有后端或离线预览。
 * - remote：请求 dataSource 对应后端 /api/miniapp/*。
 *
 * 微信开发者工具联调本地预览服务时，可改成：
 * dataSource: 'remote', apiBase: 'http://127.0.0.1:4173'
 * 并在 project.config.json 保持 urlCheck: false。
 * 真机/正式版请换为已 ICP 备案的 HTTPS 生产域名。
 */
module.exports = {
  dataSource: 'mock',
  apiBase: '',
  guildId: 1
};
