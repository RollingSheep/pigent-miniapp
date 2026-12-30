const api = require('../../services/api.js');
const dataView = require('../../utils/data-view.js');
const themeUtil = require('../../utils/theme.js');

const LATEST_ENTRY_TIME = '19:51';

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    latestEntryTime: LATEST_ENTRY_TIME,
    scope: 'local',
    dragon: null,
    groups: [],
    activeLine: '',
    group: null,
    totalPlanned: 0,
    totalActual: 0,
    unknownPlanned: 0,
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
        const groups = dragon.groups.map((item) => Object.assign({}, item, {
          clubs: item.clubs.map((club) => Object.assign({}, club, {
            rankText: club.rank && club.score
              ? '排名 ' + club.rank + '　·　' + club.score
              : '排名与评分待补',
            countText: club.planned === null ? '待定' : club.planned + ' 人',
          })),
        }));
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
          unknownPlanned: groups.reduce((sum, item) => sum + item.unknownPlanned, 0),
        });
      })
      .catch((error) => {
        this.setData({
          loading: false,
          error: (error && error.message) || '猎龙分线加载失败',
          dragon: null,
          groups: [],
          group: null,
          totalPlanned: 0,
          totalActual: 0,
          unknownPlanned: 0,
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
