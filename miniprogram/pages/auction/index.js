const api = require('../../services/api.js');
const dataView = require('../../utils/data-view.js');
const themeUtil = require('../../utils/theme.js');

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    auction: null,
    rows: [],
    actingKey: '',
    actingChoice: '',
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
          error: (error && error.message) || '白鸽拍卖加载失败',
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

  onFeedback(event) {
    if (this.data.actingKey || this._feedbackPending) return;
    const dataset = event.currentTarget.dataset || {};
    const key = String(dataset.key || '');
    const choice = String(dataset.choice || '');
    if (!key || (choice !== 'confirmed' && choice !== 'unavailable')) return;
    const auction = this.data.auction;
    const row = this.data.rows.find((item) => item.key === key) || null;
    if (!auction || !row || !row.isMine) return;

    const rowIndex = row.rowIndex;
    if (typeof rowIndex !== 'number' || !Number.isFinite(rowIndex) || rowIndex < 0 || Math.floor(rowIndex) !== rowIndex) {
      this.showFeedbackError('无法定位本人所在的拍卖场次，请刷新后重试');
      return;
    }
    if (!row.date) {
      this.showFeedbackError('无法获取拍卖场次日期，请刷新后重试');
      return;
    }
    if (!auction.published) {
      this.showFeedbackError('当前拍卖场次为草稿版本，发布后才能提交确认，请刷新后重试');
      return;
    }
    const version = auction.publishedVersion;
    if (version === '' || version === null || version === undefined) {
      this.showFeedbackError('当前拍卖场次缺少已发布版本号，暂时无法提交确认，请刷新后重试');
      return;
    }

    this._feedbackPending = true;
    this.setData({ actingKey: key, actingChoice: choice });
    api.submitFeedback({
      kind: 'auction',
      date: row.date,
      index: rowIndex,
      choice,
      version,
    })
      .then(() => {
        wx.showToast({
          title: choice === 'confirmed' ? '已确认参加' : '已反馈无法参加',
          icon: 'success',
        });
        return this.loadData();
      })
      .catch((error) => this.showFeedbackError(error))
      .then(() => {
        this._feedbackPending = false;
        this.setData({ actingKey: '', actingChoice: '' });
      });
  },

  showFeedbackError(error) {
    wx.showModal({
      title: '操作没有成功',
      content: (error && error.message) || (typeof error === 'string' && error) || '反馈提交失败，请稍后重试',
      showCancel: false,
    });
  },
});
