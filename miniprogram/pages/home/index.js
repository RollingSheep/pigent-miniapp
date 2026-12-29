const api = require('../../services/api.js');
const format = require('../../utils/format.js');
const dataView = require('../../utils/data-view.js');

const SHORTCUTS = [
  { id: 'auction', title: '拍卖排期', icon: '/assets/Gavel-orange.png', color: 'peach', url: '/pages/auction/index' },
  { id: 'rank', title: '竞技榜单', icon: '/assets/Trophy-mint.png', color: 'aqua', url: '/pages/rank/index' },
  { id: 'audit', title: '出勤核对', icon: '/assets/ClipboardCheck-blue.png', color: 'ice', url: '/pages/audit/index' },
  { id: 'allies', title: '盟友名录', icon: '/assets/Handshake-lilac.png', color: 'lav', url: '/pages/allies/index' },
];

const REPLY_OPTIONS = [
  { value: 'both', label: '两场都来', choices: ['yes', 'yes'] },
  { value: 'wed', label: '只周三', choices: ['yes', 'no'] },
  { value: 'fri', label: '只周五', choices: ['no', 'yes'] },
  { value: 'none', label: '两场请假', choices: ['no', 'no'] },
  { value: 'unknown', label: '暂不确定', choices: ['pending', 'pending'] },
];

const OPTION_BY_CHOICES = {
  'yes,yes': 'both',
  'yes,no': 'wed',
  'no,yes': 'fri',
  'no,no': 'none',
  'pending,pending': 'unknown',
};

function optionFromChoices(first, second) {
  return OPTION_BY_CHOICES[String(first) + ',' + String(second)] || 'unknown';
}

function optionFromSessions(sessions, field) {
  if (!Array.isArray(sessions) || sessions.length < 2) return 'unknown';
  return optionFromChoices(sessions[0] && sessions[0][field], sessions[1] && sessions[1][field]);
}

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
    huntWeek: '',
    canReply: false,
    showReply: false,
    replyMode: 'week',
    replyOption: 'unknown',
    replyOptions: REPLY_OPTIONS.map((item) => ({ value: item.value, label: item.label })),
    replySaving: false,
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
          this.setData({
            loading: false,
            huntSessions: [],
            huntReceipt: '',
            huntWeek: '',
            regularSummary: '',
            canReply: false,
            showReply: false,
          });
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
        const canReply = huntSessions.length >= 2;
        this.setData({
          loading: false,
          huntSessions,
          huntWeek: hunt.week || '',
          canReply,
          showReply: canReply ? this.data.showReply : false,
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
          huntWeek: '',
          canReply: false,
          showReply: false,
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

  openReply(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const mode = dataset.mode === 'regular' ? 'regular' : 'week';
    const sessions = this.data.huntSessions || [];
    if (sessions.length < 2) {
      wx.showToast({ title: '本周讨伐不足两场，暂无法回复', icon: 'none' });
      return;
    }
    let option = 'unknown';
    if (mode === 'regular') {
      option = optionFromSessions(sessions, 'ownRegular');
    } else if (sessions.some((item) => Boolean(item.ownChoice))) {
      option = optionFromSessions(sessions, 'ownChoice');
    } else {
      option = optionFromSessions(sessions, 'ownRegular');
    }
    this.setData({
      showReply: true,
      replyMode: mode,
      replyOption: option,
    });
  },

  closeReply() {
    if (this.data.replySaving) return;
    this.setData({ showReply: false });
  },

  chooseReply(event) {
    if (this.data.replySaving) return;
    const value = event.currentTarget.dataset.value;
    if (!value) return;
    this.setData({ replyOption: value });
  },

  submitReply() {
    if (this.data.replySaving || this.savingReply) return;
    const sessions = this.data.huntSessions || [];
    if (sessions.length < 2) {
      wx.showToast({ title: '本周讨伐不足两场，暂无法回复', icon: 'none' });
      return;
    }
    const selected = REPLY_OPTIONS.find((item) => item.value === this.data.replyOption);
    if (!selected) {
      wx.showToast({ title: '请选择回复选项', icon: 'none' });
      return;
    }
    if (!this.data.huntWeek) {
      wx.showModal({
        title: '无法保存',
        content: '缺少本周周次信息，请下拉刷新后重试',
        showCancel: false,
        confirmText: '知道了',
      });
      return;
    }
    const isRegular = this.data.replyMode === 'regular';
    const input = {
      week: this.data.huntWeek,
      choices: selected.choices.slice(),
      regular: isRegular,
      versions: sessions.map((item) => item.version || ''),
    };
    this.savingReply = true;
    this.setData({ replySaving: true });
    api.replyHunt(input)
      .then(() => {
        this.savingReply = false;
        this.setData({ showReply: false, replySaving: false });
        wx.showToast({
          title: isRegular ? '常规安排已保存' : '本周回复已保存',
          icon: 'success',
        });
        this.loadData();
      })
      .catch((error) => {
        this.savingReply = false;
        this.setData({ replySaving: false });
        wx.showModal({
          title: '保存失败',
          content: (error && error.message) || '保存失败，请稍后重试',
          showCancel: false,
          confirmText: '知道了',
        });
      });
  },

  noop() {},
});
