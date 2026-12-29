const api = require('../../services/api.js');
const dataView = require('../../utils/data-view.js');
const themeUtil = require('../../utils/theme.js');

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    rank: null,
    summary: {},
    rows: [],
    filteredRows: [],
    guildName: '',
    groupLabel: '成员竞技榜',
    hasFilters: false,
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
    // 俱乐部名与榜单并行请求；档案请求失败只回退标题，不影响榜单主体。
    this.loadGuildName();
    return api.getDataSection('rank')
      .then((raw) => {
        const rank = dataView.rankView(raw);
        const clubRank = Number(rank.summary.clubRank);
        const summary = Object.assign({}, rank.summary, {
          badgeText: Number.isFinite(clubRank) && clubRank > 0
            ? '游戏俱乐部榜 · 第 ' + clubRank
            : '暂无俱乐部排名',
        });
        this.setData({
          loading: false,
          rank,
          rows: rank.rows,
          summary,
          rankOnlyMine: this.data.rankOnlyMine && Boolean(rank.summary.ownRank),
        });
        this.refreshGroupLabel();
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

  loadGuildName() {
    const requestId = (this.profileRequestId || 0) + 1;
    this.profileRequestId = requestId;
    return api.getProfile()
      .then((profile) => {
        if (requestId !== this.profileRequestId) return;
        const guildName = profile && profile.guildName ? String(profile.guildName).trim() : '';
        if (guildName && guildName !== this.data.guildName) {
          this.setData({ guildName });
          this.refreshGroupLabel();
        }
      })
      .catch(() => {
        // 档案获取失败时静默回退到 region / 成员竞技榜文案。
      });
  },

  refreshGroupLabel() {
    const summary = this.data.summary || {};
    const region = summary.region ? String(summary.region) : '';
    const groupLabel = this.data.guildName
      || (region ? '成员竞技榜 · ' + region : '成员竞技榜');
    if (groupLabel !== this.data.groupLabel) {
      this.setData({ groupLabel });
    }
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
    const hasFilters = Boolean(String(this.data.rankQuery || '').trim())
      || this.data.rankScope !== 'all'
      || this.data.rankOnlyMine;
    this.setData({ filteredRows: rows, hasFilters });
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
    if (this.data.rankOnlyMine) {
      this.clearFilters();
      return;
    }
    this.setData({ rankOnlyMine: true });
    this.applyFilter();
  },

  clearFilters() {
    this.setData({
      rankQuery: '',
      rankScope: 'all',
      rankOnlyMine: false,
    });
    this.applyFilter();
  },

  clearRank() {
    this.setData({ rankQuery: '' });
    this.applyFilter();
  },
});
