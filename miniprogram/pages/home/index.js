const api = require('../../services/api.js');
const format = require('../../utils/format.js');
const dataView = require('../../utils/data-view.js');

const SHORTCUTS = [
  { id: 'auction', title: '拍卖排期', icon: '/assets/Gavel-orange.png', color: 'peach', url: '/pages/auction/index' },
  { id: 'rank', title: '竞技榜单', icon: '/assets/Trophy-mint.png', color: 'aqua', url: '/pages/rank/index' },
  { id: 'audit', title: '出勤核对', icon: '/assets/ClipboardCheck-blue.png', color: 'ice', url: '/pages/audit/index' },
  { id: 'allies', title: '盟友名录', icon: '/assets/Handshake-lilac.png', color: 'lav', url: '/pages/allies/index' },
];

Page({
  data: {
    loading: true,
    error: '',
    navTabs: [],
    ownName: '',
    ownPath: '',
    clubName: '廷根流浪鸽子',
    huntSessions: [],
    huntReceipt: '',
    regularSummary: '',
    shortcuts: [],
    hasActivities: false,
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
    api.requirePage('home').then((session) => {
      if (!session) return;
      this.session = session;
      const pages = Array.isArray(session.pages) ? session.pages : [];
      const tabs = Array.isArray(session.tabs) && session.tabs.length
        ? session.tabs
        : ['home', 'team', 'dragon', 'profile'].filter((id) => pages.indexOf(id) >= 0);
      this.setData({
        navTabs: tabs,
        ownName: session.user.displayName || session.user.username || '俱乐部成员',
        ownPath: format.roleLabel(session.user.role),
        hasActivities: pages.indexOf('activities') >= 0,
      });
      this.loadData();
    });
  },

  loadData(fromPullDown) {
    if (!this.data.huntSessions.length) this.setData({ loading: true, error: '' });
    else this.setData({ error: '' });

    return api.getProfile()
      .then((profile) => {
        const member = profile && profile.member ? profile.member : null;
        let ownName = (profile && profile.user && (profile.user.displayName || profile.user.username)) || this.data.ownName;
        let ownPath = this.data.ownPath;
        if (member) {
          const view = dataView.membersView({ rows: [member], ownId: member.id }).rows[0];
          ownName = view.name || ownName;
          ownPath = view.path || '未填写职业';
        }
        this.setData({
          ownName,
          ownPath,
          clubName: (profile && profile.guildName) || '廷根流浪鸽子',
        });
        return api.getDataSections();
      })
      .then((sections) => {
        const ids = (Array.isArray(sections) ? sections : []).map((item) => item.id);
        this.setData({ shortcuts: SHORTCUTS.filter((item) => ids.indexOf(item.id) >= 0) });
        if (ids.indexOf('hunt') < 0) return null;
        return api.getDataSection('hunt');
      })
      .then((raw) => {
        if (!raw) {
          this.setData({ loading: false, huntSessions: [], huntReceipt: '' });
          return;
        }
        const hunt = dataView.huntView(raw);
        const huntSessions = hunt.sessions.map((item) => {
          const parts = format.dateParts(item.date);
          return Object.assign({}, item, {
            dateShort: parts.month
              ? String(parts.month).padStart(2, '0') + '.' + String(parts.day).padStart(2, '0')
              : '--.--',
          });
        });
        this.setData({
          loading: false,
          huntSessions,
          regularSummary: hunt.ownExists
            ? hunt.sessions.map((item) => item.weekday + ' ' + item.ownRegularLabel).join(' / ')
            : '',
          huntReceipt: hunt.ownExists
            ? (hunt.hasWeeklyReply ? '本周回复已保存，下周仍按常规安排' : '本周未单独回复，按常规安排')
            : '',
        });
      })
      .catch((error) => {
        this.setData({
          loading: false,
          error: (error && error.message) || '首页数据加载失败',
          huntSessions: [],
          shortcuts: [],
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

  goProfile() {
    wx.reLaunch({ url: '/pages/profile/index' });
  },

  goActivities() {
    wx.navigateTo({ url: '/pages/activities/index' });
  },

  goShortcut(event) {
    const url = event.currentTarget.dataset.url;
    if (!url) return;
    wx.navigateTo({ url });
  },

  showRegular() {
    wx.showModal({
      title: '每周常规安排',
      content: this.data.regularSummary || '暂未设置常规安排',
      showCancel: false,
      confirmText: '知道了',
    });
  },
});
