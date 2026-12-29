const api = require('../../services/api.js');
const themeUtil = require('../../utils/theme.js');

function pad(value) {
  return String(value).padStart(2, '0');
}

/** 统一把 updatedAt 格式化为 YYYY-MM-DD（无法识别时返回空串，由页面隐藏日期）。 */
function dateLabel(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text);
  if (match) return match[1] + '-' + pad(match[2]) + '-' + pad(match[3]);
  const stamp = /^\d{10,13}$/.test(text) ? Number(text) : Date.parse(text);
  if (!Number.isFinite(stamp)) return '';
  try {
    const ms = /^\d{10}$/.test(text) ? stamp * 1000 : stamp;
    return new Date(ms + 8 * 3_600_000).toISOString().slice(0, 10);
  } catch (error) {
    return '';
  }
}

function decorateGuide(row) {
  const updatedLabel = dateLabel(row.updatedAt);
  const metaParts = [];
  if (row.author) metaParts.push(row.author);
  if (updatedLabel) metaParts.push(updatedLabel);
  return Object.assign({}, row, {
    dateLabel: updatedLabel,
    metaText: metaParts.join(' · '),
    contentHtml: String(row.contentHtml || '')
  });
}

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    item: null,
    navTabs: []
  },

  onLoad(options) {
    this.guideId = String((options && options.id) || '');
    this.init();
  },

  onShow() {
    this.syncTheme();
  },

  syncTheme() {
    const value = themeUtil.read();
    this.setData({ theme: value });
    themeUtil.sync(value);
  },

  init() {
    api.requirePage('guides').then((session) => {
      if (!session) return;
      this.session = session;
      this.setData({ navTabs: api.sessionTabs(session) });
      this.loadGuide();
    });
  },

  onRetry() {
    if (!this.session) {
      this.init();
      return;
    }
    this.loadGuide();
  },

  loadGuide() {
    if (!this.guideId) {
      this.setData({ loading: false, error: '缺少攻略编号' });
      return Promise.resolve();
    }
    this.setData({ loading: true, error: '' });
    return api.getGuide(this.guideId)
      .then((row) => {
        this.setData({ loading: false, error: '', item: decorateGuide(row || {}) });
      })
      .catch((error) => {
        this.setData({
          loading: false,
          item: null,
          error: (error && error.message) || '攻略加载失败'
        });
      });
  }
});
