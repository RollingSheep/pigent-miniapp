const api = require('../../services/api.js');
const dataView = require('../../utils/data-view.js');
const themeUtil = require('../../utils/theme.js');

const CN_NUMBERS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

function chineseNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0 || Math.floor(number) !== number) {
    return String(value == null ? '' : value);
  }
  if (number < 10) return CN_NUMBERS[number];
  if (number < 20) return '十' + (number === 10 ? '' : CN_NUMBERS[number - 10]);
  if (number < 100) {
    const tens = Math.floor(number / 10);
    const ones = number % 10;
    return CN_NUMBERS[tens] + '十' + (ones ? CN_NUMBERS[ones] : '');
  }
  return String(number);
}

function teamLabel(raid, squad) {
  return chineseNumber(raid) + '团' + chineseNumber(squad) + '队';
}

function dutyLabel(role) {
  const value = String(role || '');
  if (value === '颂歌') return '颂歌（烧尸体）';
  if (value === '圣裁') return '圣裁';
  return value;
}

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    team: null,
    group: null,
    ownSeat: null,
    ownRoleLabel: '',
    teamMeta: '',
    expandedSeat: 0,
    submitting: false,
    submittingChoice: '',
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
    api.requirePage('team').then((session) => {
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
    return api.getDataSection('team')
      .then((raw) => {
        const team = dataView.teamView(raw);
        let group = null;
        if (team.ownTeam) {
          group = team.groups.find((item) =>
            item.raid === team.ownTeam.raid && item.squad === team.ownTeam.squad) || null;
        }
        if (!group) group = team.groups[0] || null;
        if (group) {
          group = Object.assign({}, group, {
            label: teamLabel(group.raid, group.squad),
          });
        }
        const ownSeat = group && team.ownTeam
          ? group.seats.find((seat) => !seat.empty && seat.isMe) || null
          : null;
        this.setData({
          loading: false,
          team,
          group,
          ownSeat,
          ownRoleLabel: ownSeat ? dutyLabel(ownSeat.role) : '',
          teamMeta: [team.date, team.status].filter(Boolean).join('　·　'),
          expandedSeat: ownSeat ? ownSeat.seat : 0,
        });
      })
      .catch((error) => {
        this.setData({
          loading: false,
          error: (error && error.message) || '队伍安排加载失败',
          team: null,
          group: null,
          ownSeat: null,
          ownRoleLabel: '',
          teamMeta: '',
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

  toggleSeat(event) {
    const seat = Number(event.currentTarget.dataset.seat || 0);
    if (!seat) return;
    this.setData({ expandedSeat: this.data.expandedSeat === seat ? 0 : seat });
  },

  onFeedback(event) {
    if (this.data.submitting || this._feedbackPending) return;
    const choice = String((event.currentTarget.dataset || {}).choice || '');
    if (choice !== 'confirmed' && choice !== 'unavailable') return;
    const team = this.data.team;
    const ownSeat = this.data.ownSeat;
    if (!team || !ownSeat || !ownSeat.isMe) return;

    const rowIndex = ownSeat.rowIndex;
    if (typeof rowIndex !== 'number' || !Number.isFinite(rowIndex) || rowIndex < 0 || Math.floor(rowIndex) !== rowIndex) {
      this.showFeedbackError('无法定位本人所在的队伍行，请刷新后重试');
      return;
    }
    const date = team.rawDate;
    if (!date) {
      this.showFeedbackError('无法获取队伍安排日期，请刷新后重试');
      return;
    }
    if (!team.published) {
      this.showFeedbackError('当前队伍安排为草稿版本，发布后才能提交确认，请刷新后重试');
      return;
    }
    const version = team.publishedVersion;
    if (version === '' || version === null || version === undefined) {
      this.showFeedbackError('当前队伍安排缺少已发布版本号，暂时无法提交确认，请刷新后重试');
      return;
    }

    this._feedbackPending = true;
    this.setData({ submitting: true, submittingChoice: choice });
    api.submitFeedback({
      kind: 'teams',
      date,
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
        this.setData({ submitting: false, submittingChoice: '' });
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
