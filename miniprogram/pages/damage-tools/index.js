const api = require('../../services/api.js');
const themeUtil = require('../../utils/theme.js');

const WEB_ERROR_MESSAGE = '打开伤害工具箱失败：请确认已在微信公众平台配置业务域名 https://liulanggezi.online，然后重试';

Page({
  data: {
    theme: '',
    url: '',
    loading: true,
    error: ''
  },

  onLoad() {
    this.syncTheme();
    this.open();
  },

  onShow() {
    this.syncTheme();
  },

  syncTheme() {
    const value = themeUtil.read();
    this.setData({ theme: value });
    themeUtil.sync(value);
  },

  /** 每次打开 / 重试都现取一次性票据；过期 URL 不留在页面数据里。 */
  open() {
    this.setData({ url: '', loading: true, error: '' });
    return api.getDamageToolsUrl()
      .then((url) => {
        this.setData({ url, loading: false, error: '' });
      })
      .catch((error) => {
        this.setData({
          url: '',
          loading: false,
          error: (error && error.message) || '打开伤害工具箱失败'
        });
      });
  },

  onRetry() {
    if (this.data.loading) return;
    this.open();
  },

  onWebLoad() {
    if (this.data.error) this.setData({ error: '' });
  },

  onWebError() {
    this.setData({
      url: '',
      loading: false,
      error: WEB_ERROR_MESSAGE
    });
  }
});
