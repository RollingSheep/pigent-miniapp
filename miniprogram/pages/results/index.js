const api = require('../../services/api.js');
const format = require('../../utils/format.js');
const themeUtil = require('../../utils/theme.js');

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    results: [],
    summary: {
      count: 0,
      winnerCount: 0
    },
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
    api.requirePage('results').then((session) => {
      if (!session) return;
      this.session = session;
      this.setData({
        navTabs: api.sessionTabs(session),
        accountName: format.accountLabel(session.user)
      });
      this.loadResults();
    });
  },

  onPullDownRefresh() {
    if (!this.session) {
      wx.stopPullDownRefresh();
      return;
    }
    this.loadResults(true);
  },

  onRetry() {
    if (!this.session) {
      this.init();
      return;
    }
    this.loadResults();
  },

  loadResults(fromPullDown) {
    const hasRows = this.data.results.length > 0;
    if (!hasRows) {
      this.setData({ loading: true, error: '' });
    } else {
      this.setData({ error: '' });
    }

    return api.getResults()
      .then((rows) => {
        const results = rows.map((row) => {
          const badge = format.badgeDate(row.publishedAt);
          return Object.assign({}, row, {
            dateLabel: badge.label
          });
        });
        const winnerCount = results.reduce((total, row) => total + row.winners.length, 0);
        this.setData({
          results,
          loading: false,
          error: '',
          summary: { count: results.length, winnerCount }
        });
      })
      .catch((error) => {
        if (this.data.results.length) {
          wx.showToast({ title: '刷新失败，请稍后重试', icon: 'none' });
        } else {
          this.setData({
            loading: false,
            error: (error && error.message) || '名单加载失败'
          });
        }
      })
      .then(() => {
        if (fromPullDown) wx.stopPullDownRefresh();
      });
  },

  logout() {
    api.logout().then(() => {
      wx.reLaunch({ url: '/pages/login/index?manual=1' });
    });
  }
});
