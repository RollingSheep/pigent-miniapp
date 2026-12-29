const api = require('../../services/api.js');
const format = require('../../utils/format.js');
const dataView = require('../../utils/data-view.js');
const themeUtil = require('../../utils/theme.js');

const SHORTCUTS = [
  { id: 'auction', title: '拍卖排期', icon: '/assets/Gavel-orange.png', color: 'peach', url: '/pages/auction/index' },
  { id: 'rank', title: '竞技榜单', icon: '/assets/Trophy-mint.png', color: 'aqua', url: '/pages/rank/index' },
  { id: 'audit', title: '出勤核对', icon: '/assets/ClipboardCheck-blue.png', color: 'ice', url: '/pages/audit/index' },
  { id: 'allies', title: '盟友名录', icon: '/assets/Handshake-lilac.png', color: 'lav', url: '/pages/allies/index' },
];

// 常规安排只允许四个确定选项，不能把 pending 写进常规。
const REGULAR_OPTIONS = [
  { value: 'both', label: '两场都来', choices: ['yes', 'yes'] },
  { value: 'wed', label: '只周三', choices: ['yes', 'no'] },
  { value: 'fri', label: '只周五', choices: ['no', 'yes'] },
  { value: 'none', label: '两场都不参加', choices: ['no', 'no'] },
];

// 本周回复保留“暂不确定”，与常规安排弹层区分。
const WEEK_OPTIONS = [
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

const SHEET_COPY = {
  regular: {
    title: '每周常规安排',
    subtitle: '每周按常规安排预排。临时有变化，只需在首页修改当周回复。已提交的回复会保留。',
    saveLabel: '保存常规安排',
  },
  week: {
    title: '回复本周',
    subtitle: '选择本周两场的安排，仅提交本人回复',
    saveLabel: '保存本周回复',
  },
};

const WEEKLY_RECEIPTS = {
  'yes,yes': '本周两场都参加',
  'no,no': '本周两场已请假',
  'pending,pending': '本周暂不确定',
};

const CHOICE_WORDS = { yes: '参加', no: '请假', pending: '待定' };
const REGULAR_WORDS = { yes: '预计参加', no: '常规不参加', pending: '待定' };

function optionFromChoices(first, second) {
  return OPTION_BY_CHOICES[String(first) + ',' + String(second)] || 'unknown';
}

function optionFromSessions(sessions, field) {
  if (!Array.isArray(sessions) || sessions.length < 2) return 'unknown';
  return optionFromChoices(sessions[0] && sessions[0][field], sessions[1] && sessions[1][field]);
}

function sheetOptions(list) {
  return list.map((item) => ({ value: item.value, label: item.label }));
}

function slotName(session, index) {
  if (session && session.weekday) return session.weekday;
  if (index === 0) return '第一场';
  if (index === 1) return '第二场';
  return '第' + (index + 1) + '场';
}

// 根据本周已保存的 ownChoice 生成具体回执（原型 receipts 文案）。
function weeklyReceipt(sessions) {
  const list = Array.isArray(sessions) ? sessions : [];
  const choices = list.map((item) => (item && item.ownChoice ? String(item.ownChoice) : ''));
  if (!choices.some(Boolean)) return '';
  if (list.length === 2 && choices[0] && choices[1]) {
    const key = choices[0] + ',' + choices[1];
    if (WEEKLY_RECEIPTS[key]) return WEEKLY_RECEIPTS[key];
    if (key === 'yes,no') return '本周只参加' + (list[0].weekday || '周三');
    if (key === 'no,yes') return '本周只参加' + (list[1].weekday || '周五');
  }
  const parts = list.map((item, index) => {
    const choice = choices[index];
    const label = choice ? (CHOICE_WORDS[choice] || choice) : '未回复';
    return slotName(item, index) + ' ' + label;
  });
  return '本周回复：' + parts.join('、');
}

// 本周没有单独回复时，按常规安排展示预计，不使用“已保存”措辞。
function regularExpected(sessions) {
  const list = Array.isArray(sessions) ? sessions : [];
  const parts = list.map((item, index) => {
    const value = item && item.ownRegular ? String(item.ownRegular) : '';
    if (!value) return '';
    const label = REGULAR_WORDS[value] || '';
    if (!label) return '';
    return slotName(item, index) + ' ' + label;
  }).filter(Boolean);
  return parts.length ? '按常规：' + parts.join(' / ') : '';
}

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    ownName: '',
    ownPath: '',
    clubName: '廷根流浪鸽子',
    huntSessions: [],
    huntReceipt: '',
    huntExpected: '',
    hasWeeklyReply: false,
    regularSummary: '',
    huntWeek: '',
    canReply: false,
    showReply: false,
    replyMode: 'week',
    replyOption: 'unknown',
    replyOptions: sheetOptions(WEEK_OPTIONS),
    quickOptions: sheetOptions(WEEK_OPTIONS),
    replyTitle: SHEET_COPY.week.title,
    replySubtitle: SHEET_COPY.week.subtitle,
    replySaveLabel: SHEET_COPY.week.saveLabel,
    replySaving: false,
    shortcuts: [],
    hasActivities: false,
  },

  onLoad(options) {
    const query = options || {};
    this.openRoutineOnLoad = query.openRoutine === '1'
      || query.openRoutine === 'true'
      || query.openRoutine === true;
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
            huntExpected: '',
            hasWeeklyReply: false,
            huntWeek: '',
            regularSummary: '',
            canReply: false,
            showReply: this.data.replyMode === 'regular' ? this.data.showReply : false,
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
        const hasWeeklyReply = Boolean(hunt.hasWeeklyReply);
        const huntReceipt = hasWeeklyReply
          ? (weeklyReceipt(huntSessions) || '本周已提交回复')
          : '';
        const huntExpected = !hasWeeklyReply && hunt.ownExists
          ? regularExpected(huntSessions)
          : '';
        this.setData({
          loading: false,
          huntSessions,
          huntWeek: hunt.week || '',
          canReply,
          showReply: this.data.showReply && (this.data.replyMode === 'regular' || canReply),
          hasWeeklyReply,
          huntReceipt,
          huntExpected,
          regularSummary: hunt.ownExists
            ? hunt.sessions.map((item) => item.weekday + ' ' + item.ownRegularLabel).join(' / ')
            : '',
        });
        if (this.openRoutineOnLoad) {
          this.openRoutineOnLoad = false;
          this.openSheet('regular');
        }
      })
      .catch((error) => {
        this.setData({
          loading: false,
          error: (error && error.message) || '首页数据加载失败',
          huntSessions: [],
          huntWeek: '',
          canReply: false,
          showReply: false,
          huntReceipt: '',
          huntExpected: '',
          hasWeeklyReply: false,
          regularSummary: '',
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

  goTeam() {
    wx.reLaunch({ url: '/pages/team/index' });
  },

  goActivities() {
    wx.navigateTo({ url: '/pages/activities/index' });
  },

  goShortcut(event) {
    const url = event.currentTarget.dataset.url;
    if (!url) return;
    wx.navigateTo({ url });
  },

  goAudit(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    if (dataset.date === undefined || dataset.date === null) return;
    const slot = dataset.slot === undefined || dataset.slot === null ? '' : dataset.slot;
    wx.navigateTo({
      url: '/pages/audit/index?date=' + encodeURIComponent(dataset.date) + '&slot=' + encodeURIComponent(slot),
    });
  },

  openReply(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    this.openSheet(dataset.mode === 'regular' ? 'regular' : 'week', dataset.value);
  },

  openWeekReply() {
    this.openSheet('week');
  },

  quickReply(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    this.openSheet('week', dataset.value);
  },

  openSheet(mode, presetOption) {
    const options = mode === 'regular' ? REGULAR_OPTIONS : WEEK_OPTIONS;
    const sessions = this.data.huntSessions || [];
    if (mode === 'week' && sessions.length < 2) {
      wx.showToast({ title: '本周讨伐不足两场，暂无法回复', icon: 'none' });
      return;
    }
    let option = presetOption && options.some((item) => item.value === presetOption) ? presetOption : '';
    if (!option) {
      if (mode === 'regular') {
        // 常规数据若含 pending（旧数据/无法表示），回显默认 both，绝不提交未选择的 pending。
        option = optionFromSessions(sessions, 'ownRegular');
      } else if (sessions.some((item) => Boolean(item.ownChoice))) {
        option = optionFromSessions(sessions, 'ownChoice');
      } else {
        option = optionFromSessions(sessions, 'ownRegular');
      }
    }
    if (!options.some((item) => item.value === option)) {
      option = mode === 'regular' ? 'both' : 'unknown';
    }
    const copy = SHEET_COPY[mode];
    this.setData({
      showReply: true,
      replyMode: mode,
      replyOption: option,
      replyOptions: sheetOptions(options),
      replyTitle: copy.title,
      replySubtitle: copy.subtitle,
      replySaveLabel: copy.saveLabel,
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
    const isRegular = this.data.replyMode === 'regular';
    if (!isRegular && sessions.length < 2) {
      wx.showToast({ title: '本周讨伐不足两场，暂无法回复', icon: 'none' });
      return;
    }
    const options = isRegular ? REGULAR_OPTIONS : WEEK_OPTIONS;
    const selected = options.find((item) => item.value === this.data.replyOption);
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
    const input = {
      week: this.data.huntWeek,
      choices: selected.choices.slice(),
      regular: isRegular,
      // 常规保存后端不校验版本，但仍传与 choices 对齐的完整两场结构。
      versions: [0, 1].map((index) => (sessions[index] && sessions[index].version) || ''),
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
