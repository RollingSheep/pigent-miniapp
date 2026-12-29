const api = require('../../services/api.js');
const dataView = require('../../utils/data-view.js');
const themeUtil = require('../../utils/theme.js');

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    scope: 'cross',
    allies: { local: [], cross: [] },
    rows: [],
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

  onPullDownRefresh() {
    if (!this.session) {
      wx.stopPullDownRefresh();
      return;
    }
    this.loadData(true);
  },

  init() {
    api.requirePage('allies').then((session) => {
      if (!session) return;
      this.session = session;
      const pages = Array.isArray(session.pages) ? session.pages : [];
      const tabs = Array.isArray(session.tabs) && session.tabs.length
        ? session.tabs
        : ['home', 'team', 'dragon', 'profile'].filter((id) => pages.indexOf(id) >= 0);
      this.setData({ navTabs: tabs });
      this.loadData();
    });
  },

  loadData(fromPullDown) {
    this.setData({ loading: true, error: '' });
    return api.getDataSection('allies')
      .then((raw) => {
        const allies = dataView.alliesView(raw);
        this.setData({
          loading: false,
          allies,
          rows: this.data.scope === 'local' ? allies.local : allies.cross,
        });
      })
      .catch((error) => {
        this.setData({
          loading: false,
          error: (error && error.message) || '盟友名录加载失败',
        });
      })
      .then(() => {
        if (fromPullDown) wx.stopPullDownRefresh();
      });
  },

  onRetry() {
    if (!this.session) {
      this.init();
      return;
    }
    this.loadData();
  },

  changeScope(event) {
    const scope = event.currentTarget.dataset.scope === 'local' ? 'local' : 'cross';
    if (scope === this.data.scope) return;
    this.setData({
      scope,
      rows: scope === 'local' ? this.data.allies.local : this.data.allies.cross,
    });
  },
});
