const api = require('../../services/api.js');
const dataView = require('../../utils/data-view.js');

Page({
  data: {
    loading: true,
    error: '',
    navTabs: [],
    auction: null,
    rows: [],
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
    api.requirePage('auction').then((session) => {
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
    return api.getDataSection('auction')
      .then((raw) => {
        const auction = dataView.auctionView(raw);
        const rows = auction.staff ? auction.rows : auction.rows.filter((row) => row.isMine);
        this.setData({ loading: false, auction, rows });
      })
      .catch((error) => {
        this.setData({
          loading: false,
          error: (error && error.message) || '拍卖排期加载失败',
          auction: null,
          rows: [],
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
});
