const api = require('../../services/api.js');
const dataView = require('../../utils/data-view.js');

Page({
  data: {
    loading: true,
    error: '',
    navTabs: [],
    rank: null,
    summary: {},
    rows: [],
    filteredRows: [],
    rankQuery: '',
    rankScope: 'all',
    rankOnlyMine: false,
    scopes: [
      { id: 'all', label: '全部' },
      { id: 'official', label: '正式' },
      { id: 'reserve', label: '候补' },
    ],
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
    api.requirePage('rank').then((session) => {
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
    return api.getDataSection('rank')
      .then((raw) => {
        const rank = dataView.rankView(raw);
        const summary = Object.assign({}, rank.summary, {
          badgeText: rank.summary.clubRank
            ? '游戏俱乐部榜 · 第 ' + rank.summary.clubRank
            : (rank.summary.live ? '实时' : rank.summary.date),
        });
        this.setData({
          loading: false,
          rank,
          rows: rank.rows,
          summary,
          rankOnlyMine: this.data.rankOnlyMine && Boolean(rank.summary.ownRank),
        });
        this.applyFilter();
      })
      .catch((error) => {
        this.setData({
          loading: false,
          error: (error && error.message) || '竞技榜单加载失败',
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

  applyFilter() {
    const rows = dataView.filterRankRows(
      this.data.rows,
      this.data.rankQuery,
      this.data.rankScope,
      this.data.rankOnlyMine,
    );
    this.setData({ filteredRows: rows });
  },

  onRankQuery(event) {
    this.setData({ rankQuery: event.detail.value || '' });
    this.applyFilter();
  },

  onScopeTap(event) {
    const scope = event.currentTarget.dataset.scope || 'all';
    if (scope === this.data.rankScope) return;
    this.setData({ rankScope: scope });
    this.applyFilter();
  },

  toggleMine() {
    this.setData({ rankOnlyMine: !this.data.rankOnlyMine });
    this.applyFilter();
  },

  clearRank() {
    this.setData({ rankQuery: '' });
    this.applyFilter();
  },
});
