const api = require('../../services/api.js');
const format = require('../../utils/format.js');
const dataView = require('../../utils/data-view.js');
const themeUtil = require('../../utils/theme.js');

const ENTRIES = [
  { id: 'profile', title: '我的档案 / 编辑资料', icon: '/assets/UserRound-gray.png', color: 'lav', url: '/pages/member-edit/index' },
  { id: 'activities', title: '活动报名 / 签到', icon: '/assets/CalendarDays-blue.png', color: 'ice', url: '/pages/activities/index' },
  { id: 'announcements', title: '俱乐部公告', icon: '/assets/Bell-mint.png', color: 'aqua', url: '/pages/announcements/index' },
  { id: 'notifications', title: '我的通知', icon: '/assets/Bell-orange.png', color: 'peach', url: '/pages/notifications/index' },
  { id: 'leave', title: '请假申请', icon: '/assets/CalendarDays-blue.png', color: 'ice', url: '/pages/leave/index' },
  { id: 'results', title: '活动结果名单', icon: '/assets/Trophy-orange.png', color: 'peach', url: '/pages/results/index' },
  { id: 'members', title: '成员名录', icon: '/assets/Users-mint.png', color: 'aqua', url: '/pages/members/index' },
  { id: 'auction', title: '拍卖排期', icon: '/assets/Gavel-orange.png', color: 'peach', url: '/pages/auction/index' },
  { id: 'rank', title: '竞技榜单', icon: '/assets/Trophy-mint.png', color: 'aqua', url: '/pages/rank/index' },
  { id: 'audit', title: '出勤核对', icon: '/assets/ClipboardCheck-blue.png', color: 'ice', url: '/pages/audit/index' },
  { id: 'allies', title: '盟友名录', icon: '/assets/Handshake-lilac.png', color: 'lav', url: '/pages/allies/index' },
  { id: 'guides', title: '攻略 / 推荐配置', icon: '/assets/Route-mint.png', color: 'aqua', url: '/pages/guides/index' },
];

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    accountName: '',
    ownName: '',
    ownPath: '',
    membershipLabel: '成员',
    clubName: '廷根流浪鸽子',
    powerText: '—',
    rankLabel: '',
    rankAllowed: false,
    commonEntries: [],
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

  toggleTheme() {
    const value = themeUtil.save(themeUtil.next(this.data.theme));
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
    api.requirePage('profile').then((session) => {
      if (!session) return;
      this.session = session;
      const pages = Array.isArray(session.pages) ? session.pages : [];
      const tabs = Array.isArray(session.tabs) && session.tabs.length
        ? session.tabs
        : ['home', 'team', 'dragon', 'profile'].filter((id) => pages.indexOf(id) >= 0);
      this.setData({
        navTabs: tabs,
        accountName: format.accountLabel(session.user),
        ownName: session.user.displayName || session.user.username || '俱乐部成员',
        ownPath: format.roleLabel(session.user.role),
      });
      this.loadData();
    });
  },

  loadData(fromPullDown) {
    this.setData({ loading: true, error: '' });
    let sections = [];
    let profile = null;
    let rank = null;
    api.getProfile()
      .then((data) => {
        profile = data;
        return api.getDataSections().catch(() => []);
      })
      .then((list) => {
        sections = Array.isArray(list) ? list : [];
        const ids = sections.map((item) => item.id);
        return ids.indexOf('rank') >= 0 ? api.getDataSection('rank').catch(() => null) : null;
      })
      .then((result) => {
        rank = result;
        const member = profile && profile.member ? profile.member : null;
        const memberView = member
          ? dataView.membersView({ rows: [member], ownId: member.id }).rows[0]
          : null;
        const pageIds = this.session && Array.isArray(this.session.pages) ? this.session.pages : [];
        const sectionIds = sections.map((item) => item.id);
        const allowed = pageIds.concat(sectionIds);
        const rankView = rank ? dataView.rankView(rank) : null;
        let rankLabel = '';
        if (rankView && rankView.summary && rankView.summary.ownRank) {
          const ownRow = rankView.rows.find((row) => row.isMe);
          rankLabel = (ownRow ? ownRow.scoreText : '—') + ' · 第 ' + rankView.summary.ownRank + ' 名';
        }
        this.setData({
          loading: false,
          clubName: (profile && profile.guildName) || '廷根流浪鸽子',
          ownName: memberView ? (memberView.name || this.data.ownName) : ((profile && profile.user && (profile.user.displayName || profile.user.username)) || this.data.ownName),
          ownPath: memberView ? (memberView.path || '未填写职业') : this.data.ownPath,
          membershipLabel: memberView ? memberView.membershipLabel : format.roleLabel(profile && profile.user && profile.user.role),
          powerText: memberView ? memberView.powerText : '—',
          rankAllowed: sectionIds.indexOf('rank') >= 0,
          rankLabel,
          commonEntries: ENTRIES.filter((item) => allowed.indexOf(item.id) >= 0),
        });
      })
      .catch((error) => {
        this.setData({
          loading: false,
          error: (error && error.message) || '个人资料加载失败',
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

  goRank() {
    if (!this.data.rankAllowed) return;
    wx.navigateTo({ url: '/pages/rank/index' });
  },

  goEntry(event) {
    const url = event.currentTarget.dataset.url;
    if (!url) return;
    wx.navigateTo({ url });
  },

  logout() {
    api.logout().then(() => {
      wx.reLaunch({ url: '/pages/login/index?manual=1' });
    });
  },
});
