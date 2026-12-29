const api = require('../../services/api.js');
const dataView = require('../../utils/data-view.js');
const themeUtil = require('../../utils/theme.js');

/** 复用 dataView.membersView 的字段映射与格式化，同时标记等级/战力是否有原始值。 */
function decorateRows(raw) {
  const view = dataView.membersView(raw || {});
  const sourceRows = Array.isArray(raw && raw.rows) ? raw.rows : [];
  const sourceById = {};
  sourceRows.forEach((row) => {
    if (!row) return;
    sourceById[String(row.id || '')] = row;
  });
  return view.rows
    .filter((row) => row.id)
    .map((row) => {
      const source = sourceById[row.id] || {};
      const hasLevel = source.level !== null && source.level !== undefined && source.level !== '';
      const hasPower = source.power !== null && source.power !== undefined && source.power !== '';
      return Object.assign({}, row, {
        levelText: hasLevel ? row.level : '',
        powerDisplay: hasPower ? row.powerText : ''
      });
    });
}

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    rows: [],
    filteredRows: [],
    query: '',
    total: 0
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
    this.loadMembers(true);
  },

  init() {
    api.requirePage('members').then((session) => {
      if (!session) return;
      this.session = session;
      this.setData({ navTabs: api.sessionTabs(session) });
      this.loadMembers();
    });
  },

  onRetry() {
    if (!this.session) {
      this.init();
      return;
    }
    this.loadMembers();
  },

  loadMembers(fromPullDown) {
    const hasRows = this.data.rows.length > 0;
    if (!hasRows) {
      this.setData({ loading: true, error: '' });
    } else {
      this.setData({ error: '' });
    }

    return api.getDataSection('members')
      .then((raw) => {
        const rows = decorateRows(raw);
        const filteredRows = dataView.filterMemberRows(rows, this.data.query);
        this.setData({
          rows,
          filteredRows,
          total: rows.length,
          loading: false,
          error: ''
        });
      })
      .catch((error) => {
        if (this.data.rows.length) {
          wx.showToast({ title: '刷新失败，请稍后重试', icon: 'none' });
        } else {
          this.setData({
            loading: false,
            error: (error && error.message) || '成员名录加载失败'
          });
        }
      })
      .then(() => {
        if (fromPullDown) wx.stopPullDownRefresh();
      });
  },

  onQueryInput(event) {
    const query = String((event.detail && event.detail.value) || '');
    this.setData({
      query,
      filteredRows: dataView.filterMemberRows(this.data.rows, query)
    });
  },

  clearQuery() {
    this.setData({ query: '', filteredRows: this.data.rows });
  }
});
