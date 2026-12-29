const api = require('../../services/api.js');
const dataView = require('../../utils/data-view.js');

Page({
  data: {
    loading: true,
    error: '',
    navTabs: [],
    scope: 'local',
    dragon: null,
    groups: [],
    activeLine: '',
    group: null,
    totalPlanned: 0,
    totalActual: 0,
  },

  onLoad() {
    this.init();
  },

  onPullDownRefresh() {
    if (!this.session) {
      wx.stopPullDownRefresh();
      return;
    }
    this.loadData(true);
  },

  init() {
    api.requirePage('dragon').then((session) => {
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
    return api.getDataSection('dragon', { scope: this.data.scope })
      .then((raw) => {
        const dragon = dataView.dragonView(raw);
        const groups = dragon.groups;
        const activeLine = groups.some((item) => item.line === this.data.activeLine)
          ? this.data.activeLine
          : (groups[0] ? groups[0].line : '');
        this.setData({
          loading: false,
          dragon,
          groups,
          activeLine,
          group: groups.find((item) => item.line === activeLine) || null,
          totalPlanned: groups.reduce((sum, item) => sum + item.plannedTotal, 0),
          totalActual: groups.reduce((sum, item) => sum + item.actualTotal, 0),
        });
      })
      .catch((error) => {
        this.setData({
          loading: false,
          error: (error && error.message) || '猎龙分线加载失败',
          dragon: null,
          groups: [],
          group: null,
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
    const scope = event.currentTarget.dataset.scope === 'cross' ? 'cross' : 'local';
    if (scope === this.data.scope) return;
    this.setData({ scope, activeLine: '' });
    this.loadData();
  },

  selectLine(event) {
    const line = event.currentTarget.dataset.line;
    if (!line) return;
    this.setData({
      activeLine: line,
      group: this.data.groups.find((item) => item.line === line) || null,
    });
  },
});
