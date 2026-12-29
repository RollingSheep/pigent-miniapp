const api = require('../../services/api.js');
const format = require('../../utils/format.js');
const themeUtil = require('../../utils/theme.js');

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    item: null
  },

  onLoad(options) {
    this.announcementId = String((options && options.id) || '');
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
    api.requirePage('announcements').then((session) => {
      if (!session) return;
      this.session = session;
      this.loadAnnouncement();
    });
  },

  onRetry() {
    if (!this.session) {
      this.init();
      return;
    }
    this.loadAnnouncement();
  },

  loadAnnouncement() {
    if (!this.announcementId) {
      this.setData({ loading: false, error: '缺少公告编号' });
      return Promise.resolve();
    }
    this.setData({ loading: true, error: '' });
    return api.getAnnouncement(this.announcementId)
      .then((row) => {
        const badge = format.badgeDate(row.publishedAt);
        this.setData({
          loading: false,
          error: '',
          item: Object.assign({}, row, {
            badgeMonth: badge.month,
            badgeDay: badge.day,
            dateLabel: format.fullDate(row.publishedAt)
          })
        });
      })
      .catch((error) => {
        this.setData({
          loading: false,
          item: null,
          error: (error && error.message) || '公告加载失败'
        });
      });
  }
});
