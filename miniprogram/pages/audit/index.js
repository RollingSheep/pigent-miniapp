const api = require('../../services/api.js');
const dataView = require('../../utils/data-view.js');

Page({
  data: {
    loading: true,
    error: '',
    navTabs: [],
    audit: null,
    auditSessions: [],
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
    api.requirePage('audit').then((session) => {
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
    return api.getDataSection('audit')
      .then((raw) => {
        const audit = dataView.auditView(raw);
        this.setData({
          loading: false,
          audit,
          auditSessions: audit.sessions,
        });
      })
      .catch((error) => {
        this.setData({
          loading: false,
          error: (error && error.message) || '出勤核对加载失败',
          audit: null,
          auditSessions: [],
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

  toggleSession(event) {
    const key = String(event.currentTarget.dataset.key || '');
    const sessions = this.data.auditSessions.map((item) => (
      item.key === key ? Object.assign({}, item, { expanded: !item.expanded }) : item
    ));
    this.setData({ auditSessions: sessions });
  },
});
