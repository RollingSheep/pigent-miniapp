const api = require('../../services/api.js');
const format = require('../../utils/format.js');
const themeUtil = require('../../utils/theme.js');

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    announcements: [],
    navTabs: [],
    accountName: ''
  },

  onLoad() {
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
      this.setData({
        navTabs: api.sessionTabs(session),
        accountName: format.accountLabel(session.user)
      });
      this.loadAnnouncements();
    });
  },

  onPullDownRefresh() {
    if (!this.session) {
      wx.stopPullDownRefresh();
      return;
    }
    this.loadAnnouncements(true);
  },

  onRetry() {
    if (!this.session) {
      this.init();
      return;
    }
    this.loadAnnouncements();
  },

  loadAnnouncements(fromPullDown) {
    const hasRows = this.data.announcements.length > 0;
    if (!hasRows) {
      this.setData({ loading: true, error: '' });
    } else {
      this.setData({ error: '' });
    }

    return api.getAnnouncements()
      .then((rows) => {
        const announcements = rows.map((row) => {
          const badge = format.badgeDate(row.publishedAt);
          return Object.assign({}, row, {
            badgeMonth: badge.month,
            badgeDay: badge.day,
            dateLabel: badge.label,
            excerpt: format.excerpt(row.body || '', 68)
          });
        });
        this.setData({ announcements, loading: false, error: '' });
      })
      .catch((error) => {
        if (this.data.announcements.length) {
          wx.showToast({ title: '刷新失败，请稍后重试', icon: 'none' });
        } else {
          this.setData({
            loading: false,
            error: (error && error.message) || '公告加载失败'
          });
        }
      })
      .then(() => {
        if (fromPullDown) wx.stopPullDownRefresh();
      });
  },

  openAnnouncement(event) {
    const id = event.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({ url: '/pages/announcement/index?id=' + encodeURIComponent(id) });
  },

  logout() {
    api.logout().then(() => {
      wx.reLaunch({ url: '/pages/login/index?manual=1' });
    });
  }
});
