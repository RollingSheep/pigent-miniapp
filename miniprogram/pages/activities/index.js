const api = require('../../services/api.js');
const format = require('../../utils/format.js');
const themeUtil = require('../../utils/theme.js');

function decorateActivity(row, today) {
  const badge = format.badgeDate(row.date);
  const isToday = row.date === today;
  let statusLabel = '未报名';
  let tone = 'muted';
  let action = '';
  let actionLabel = '';
  let hint = '';

  if (row.checkedIn) {
    statusLabel = '已签到';
    tone = 'ok';
    hint = '签到时间：' + (row.checkedAt || '已记录');
  } else if (row.mode === 'checkin' && row.canCheckin) {
    statusLabel = row.excused ? '已请假' : '待签到';
    tone = 'orange';
    action = 'checkin';
    actionLabel = '立即签到';
    hint = row.excused
      ? '已批准请假；如已到场仍可签到'
      : (row.rolled ? '已报名，请尽快签到' : '活动已开场，现在可以直接签到');
  } else if (row.excused) {
    statusLabel = '已请假';
    tone = 'muted';
    hint = '已批准请假，无需报名';
  } else if (row.mode === 'signup' && row.signupAllowed) {
    if (row.rolled) {
      statusLabel = '已报名';
      tone = 'teal';
      action = 'cancel';
      actionLabel = '取消报名';
      hint = '开场后在活动页签到';
    } else {
      statusLabel = '未报名';
      tone = 'muted';
      action = 'signup';
      actionLabel = '报名';
      hint = '提前报名，方便管理组准备活动';
    }
  } else {
    statusLabel = row.rolled ? '已报名' : '暂不可报名';
    tone = 'muted';
    hint = row.mode === 'signup'
      ? '该场次请在 Web 活动调度中报名'
      : '当前不可操作';
  }

  return Object.assign({}, row, {
    badgeMonth: badge.month,
    badgeDay: badge.day,
    dateLabel: badge.label,
    isToday,
    statusLabel,
    tone,
    action,
    actionLabel,
    hint,
    groupPublished: Boolean(row.groupPublished)
  });
}

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    activities: [],
    todayActivities: [],
    upcoming: [],
    summary: { today: 0, signed: 0 },
    actingId: '',
    navTabs: [],
    accountName: '',
    memberName: ''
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

  init() {
    api.requirePage('activities').then((session) => {
      if (!session) return;
      this.session = session;
      this.setData({
        navTabs: api.sessionTabs(session),
        accountName: format.accountLabel(session.user),
        memberName: session.user.displayName || ''
      });
      this.loadActivities();
    });
  },

  onPullDownRefresh() {
    if (!this.session) {
      wx.stopPullDownRefresh();
      return;
    }
    this.loadActivities(true);
  },

  onRetry() {
    if (!this.session) {
      this.init();
      return;
    }
    this.loadActivities();
  },

  loadActivities(fromPullDown) {
    const hasRows = this.data.activities.length > 0;
    if (!hasRows) {
      this.setData({ loading: true, error: '' });
    } else {
      this.setData({ error: '' });
    }

    return api.getActivities()
      .then((rows) => {
        const today = format.todayText();
        const activities = rows.map((row) => decorateActivity(row, today));
        const todayActivities = activities.filter((row) => row.isToday);
        const upcoming = activities.filter((row) => !row.isToday);
        this.setData({
          activities,
          todayActivities,
          upcoming,
          loading: false,
          error: '',
          summary: {
            today: todayActivities.length,
            signed: activities.filter((row) => row.rolled || row.checkedIn).length
          }
        });
      })
      .catch((error) => {
        if (this.data.activities.length) {
          wx.showToast({ title: '刷新失败，请稍后重试', icon: 'none' });
        } else {
          this.setData({
            loading: false,
            error: (error && error.message) || '活动加载失败'
          });
        }
      })
      .then(() => {
        if (fromPullDown) wx.stopPullDownRefresh();
      });
  },

  onAction(event) {
    if (this.data.actingId) return;
    const dataset = event.currentTarget.dataset || {};
    const id = dataset.id;
    const action = dataset.action;
    if (!id || !action) return;
    if (action === 'cancel') {
      wx.showModal({
        title: '取消报名',
        content: '确定取消这场活动的报名吗？',
        confirmText: '取消报名',
        cancelText: '保留',
        success: (result) => {
          if (result.confirm) this.performSignup(id, 'no');
        }
      });
      return;
    }
    if (action === 'signup') {
      this.performSignup(id, 'yes');
      return;
    }
    if (action === 'checkin') this.performCheckin(id);
  },

  performSignup(id, choice) {
    this.setData({ actingId: id });
    api.signupActivity(id, choice)
      .then(() => {
        wx.showToast({
          title: choice === 'yes' ? '报名成功' : '已取消报名',
          icon: 'success'
        });
        return this.loadActivities();
      })
      .catch((error) => this.showActionError(error))
      .then(() => this.setData({ actingId: '' }));
  },

  performCheckin(id) {
    this.setData({ actingId: id });
    api.checkInActivity(id)
      .then(() => {
        wx.showToast({ title: '签到成功', icon: 'success' });
        return this.loadActivities();
      })
      .catch((error) => this.showActionError(error))
      .then(() => this.setData({ actingId: '' }));
  },

  showActionError(error) {
    wx.showModal({
      title: '操作没有成功',
      content: (error && error.message) || '请稍后重试',
      showCancel: false
    });
  },

  goActivityGroup(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const id = String(dataset.id || '').trim();
    if (!id) return;
    wx.navigateTo({
      url: '/pages/activity-group/index?id=' + encodeURIComponent(id)
        + '&activity=' + encodeURIComponent(String(dataset.activity || ''))
        + '&date=' + encodeURIComponent(String(dataset.date || ''))
        + '&startTime=' + encodeURIComponent(String(dataset.startTime || ''))
    });
  },

  logout() {
    api.logout().then(() => {
      wx.reLaunch({ url: '/pages/login/index?manual=1' });
    });
  }
});
