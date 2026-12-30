const api = require('../../services/api.js');
const format = require('../../utils/format.js');
const dataView = require('../../utils/data-view.js');
const themeUtil = require('../../utils/theme.js');

const SHORTCUTS = [
  { id: 'auction', title: '白鸽拍卖', icon: '/assets/Gavel-orange.png', color: 'peach', url: '/pages/auction/index' },
  { id: 'rank', title: '竞技榜单', icon: '/assets/Trophy-mint.png', color: 'aqua', url: '/pages/rank/index' },
  { id: 'audit', title: '出勤核对', icon: '/assets/ClipboardCheck-blue.png', color: 'ice', url: '/pages/audit/index' },
  { id: 'dragon', title: '猎龙分线', icon: '/assets/Compass-gray.png', color: 'lav', url: '/pages/dragon/index' },
];

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const GROUP_PAGE = '/pages/activity-group/index';

function idList(value) {
  return (Array.isArray(value) ? value : [])
    .map((item) => (item && typeof item === 'object' ? item.id : item))
    .map((id) => String(id || ''))
    .filter(Boolean);
}

// 首页快捷入口按会话页面权限与数据栏目可用性过滤；audit 仅 staff 的后端页面权限可见。
function filterShortcuts(pages, sections) {
  const pageIds = idList(pages);
  const sectionIds = idList(sections);
  return SHORTCUTS.filter((item) => {
    if (item.id === 'audit') return pageIds.indexOf('audit') >= 0;
    return pageIds.indexOf(item.id) >= 0 || sectionIds.indexOf(item.id) >= 0;
  });
}

// 用中午时间解析日期，避免时区把日期/星期算偏。
function dateLabel(date) {
  const textValue = String(date || '').trim();
  if (!textValue) return '';
  const parsed = new Date(textValue + 'T12:00:00');
  if (Number.isNaN(parsed.getTime())) return textValue;
  return (parsed.getMonth() + 1) + '月' + parsed.getDate() + '日 · ' + WEEKDAYS[parsed.getDay()];
}

function text(value) {
  return String(value === null || value === undefined ? '' : value).trim();
}

/**
 * 拼接分组页地址。报名成功后 from=signup，便于分组页展示「报名成功 / 待发布」状态；
 * 已报名用户从首页查看分组时 from=home。参数与分组页 onLoad 读取的 query 保持一致。
 */
function buildGroupPageUrl(activity, from) {
  const source = activity || {};
  const id = text(source.id);
  if (!id) return '';
  const startTime = text(source.startTime) || text(source.timeLabel);
  return GROUP_PAGE
    + '?id=' + encodeURIComponent(id)
    + '&activity=' + encodeURIComponent(text(source.activity))
    + '&date=' + encodeURIComponent(text(source.date))
    + '&startTime=' + encodeURIComponent(startTime)
    + '&from=' + encodeURIComponent(text(from) || 'home');
}

/**
 * 首页报名状态机（纯函数）：
 * - 已请假：只展示，不报名、不展示分组入口；
 * - 已报名（rolled）：显示「已报名」+「查看我的分组」；
 * - signupAllowed 且未报名：显示「立即报名」；
 * - 其余（已开场 / 已截止 / 手动场次等）：只展示状态与说明，不出现报名按钮。
 * 注意：前端不根据开始时刻自行推断，完全以后端 signupAllowed（活动当天开场前或未来场次）为准。
 */
function signupStatus(item) {
  const row = item || {};
  if (row.excused) {
    return {
      label: '已请假',
      tone: 'idle',
      signedUp: false,
      canSignup: false,
      note: '已批准请假，无需报名。',
    };
  }
  if (row.rolled) {
    return { label: '已报名', tone: 'ok', signedUp: true, canSignup: false, note: '' };
  }
  if (row.signupAllowed) {
    return { label: '未报名', tone: 'plan', signedUp: false, canSignup: true, note: '' };
  }
  if (row.mode === 'closed') {
    return {
      label: '已截止',
      tone: 'off',
      signedUp: false,
      canSignup: false,
      note: '该场次已截止。',
    };
  }
  if (row.mode === 'signup') {
    return {
      label: '不可报名',
      tone: 'off',
      signedUp: false,
      canSignup: false,
      note: row.source === 'manual' ? '该场次仅展示，不支持在线报名。' : '该场次暂不可在线报名，请联系管理组。',
    };
  }
  // 已开场等后端不再开放报名的场次：不提供报名按钮，仅展示状态。
  return { label: '已截止', tone: 'off', signedUp: false, canSignup: false, note: '报名已截止，当前不可在线报名。' };
}

function signupHint(row, isToday) {
  if (isToday) return '活动尚未开始，现在可以直接报名。';
  return '提前报名，方便管理组安排编组。';
}

function mapSchedule(schedule) {
  const payload = schedule || {};
  const date = payload.date ? String(payload.date) : '';
  // 以接口返回的今天（上海时区）判断是否当天场次，避免设备时区导致提示语误判。
  const today = payload.today ? String(payload.today) : '';
  const rows = Array.isArray(payload.activities) ? payload.activities : [];
  const seen = {};
  const activities = [];
  rows.forEach((row) => {
    if (!row) return;
    const id = String(row.id || '');
    if (!id || seen[id]) return;
    seen[id] = true;
    const rowDate = String(row.date || date);
    const isToday = Boolean(today && rowDate === today);
    const status = signupStatus(row);
    const timeLabel = String(row.startTime || '').trim() || '时间待定';
    activities.push({
      id,
      activity: String(row.activity || '').trim() || '未命名活动',
      date: rowDate,
      timeLabel,
      startTime: String(row.startTime || '').trim() || timeLabel,
      isToday,
      groupPublished: Boolean(row.groupPublished),
      rolled: Boolean(row.rolled),
      excused: Boolean(row.excused),
      signupAllowed: Boolean(row.signupAllowed),
      signedUp: status.signedUp,
      canSignup: status.canSignup,
      label: status.label,
      tone: status.tone,
      note: status.note,
      signupHint: status.canSignup ? signupHint(row, isToday) : '',
      justSignedUp: false,
      submitting: false,
      actionError: '',
    });
  });
  return { date, today, dateLabel: dateLabel(date), activities };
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
    shortcuts: [],
    hasActivities: false,
    scheduleDate: '',
    scheduleDateLabel: '',
    scheduleActivities: [],
    latestAnnouncement: null,
  },

  onLoad() {
    this.init();
  },

  onShow() {
    this.syncTheme();
    // 从活动页 / 分组页返回时刷新本人报名状态；首次 onLoad 后的 onShow 不重复请求。
    if (this.shownOnce && this.session) this.loadData();
    this.shownOnce = true;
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
    this.loadSections();
    this.loadAnnouncement();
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
        shortcuts: filterShortcuts(pages, []),
      });
      this.loadData();
      this.loadSections();
      this.loadAnnouncement();
    });
  },

  // 数据栏目可能对访客等账号 403；失败时保留按页面权限得到的快捷入口，不影响首页主内容。
  loadSections() {
    return Promise.resolve()
      .then(() => api.getDataSections())
      .catch(() => [])
      .then((sections) => {
        const pages = this.session && Array.isArray(this.session.pages) ? this.session.pages : [];
        this.setData({ shortcuts: filterShortcuts(pages, sections) });
      })
      .catch(() => {});
  },

  // 仅公告权限账号请求；失败或为空时静默隐藏卡片，不设置页面 error。
  loadAnnouncement() {
    const pages = this.session && Array.isArray(this.session.pages) ? this.session.pages : [];
    if (pages.indexOf('announcements') < 0) {
      if (this.data.latestAnnouncement) this.setData({ latestAnnouncement: null });
      return Promise.resolve();
    }
    return Promise.resolve()
      .then(() => api.getAnnouncements())
      .then((rows) => {
        const row = Array.isArray(rows) && rows.length ? rows[0] : null;
        if (!row) {
          this.setData({ latestAnnouncement: null });
          return;
        }
        this.setData({
          latestAnnouncement: {
            id: String(row.id || ''),
            title: String(row.title || '').trim() || '未命名公告',
            excerpt: format.excerpt(row.body || '', 56),
            dateLabel: format.badgeDate(row.publishedAt).label,
            author: String(row.author || '').trim(),
          },
        });
      })
      .catch(() => {
        this.setData({ latestAnnouncement: null });
      });
  },

  findScheduleItem(id) {
    const key = String(id || '');
    if (!key) return null;
    return (this.data.scheduleActivities || []).find((item) => item.id === key) || null;
  },

  updateScheduleActivity(id, patch) {
    let updated = null;
    const list = (this.data.scheduleActivities || []).map((item) => {
      if (item.id !== id) return item;
      const next = typeof patch === 'function' ? patch(item) : Object.assign({}, item, patch);
      updated = next;
      return next;
    });
    this.setData({ scheduleActivities: list });
    return updated;
  },

  loadData(fromPullDown) {
    const hasSchedule = Boolean(this.data.scheduleDate || this.data.scheduleActivities.length);
    if (!hasSchedule) this.setData({ loading: true, error: '' });
    else this.setData({ error: '' });
    this.scheduleSeq = (this.scheduleSeq || 0) + 1;
    const seq = this.scheduleSeq;

    return api.getProfile()
      .then((profile) => {
        if (seq !== this.scheduleSeq) return null;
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
        return api.getSchedule();
      })
      .then((schedule) => {
        if (seq !== this.scheduleSeq || !schedule) return null;
        const next = mapSchedule(schedule);
        this.setData({
          loading: false,
          error: '',
          scheduleDate: next.date,
          scheduleDateLabel: next.dateLabel,
          scheduleActivities: next.activities,
        });
        return null;
      })
      .catch((error) => {
        if (seq !== this.scheduleSeq) return;
        this.setData({
          loading: false,
          error: (error && error.message) || '首页数据加载失败',
          scheduleDate: '',
          scheduleDateLabel: '',
          scheduleActivities: [],
        });
      })
      .then(() => {
        if (fromPullDown) wx.stopPullDownRefresh();
      });
  },

  // 跳转分组页；短时间内的重复点击只放行第一次，避免连续压入多个分组页。
  openGroupPage(activity, from) {
    const url = buildGroupPageUrl(activity, from);
    if (!url) return false;
    if (this.openingGroup) return false;
    this.openingGroup = true;
    const release = () => {
      this.openingGroup = false;
    };
    try {
      wx.navigateTo({
        url,
        fail: () => {
          release();
          wx.showToast({ title: '分组页打开失败，请重试', icon: 'none' });
        },
        complete: release,
      });
    } catch (error) {
      release();
      wx.showToast({ title: '分组页打开失败，请重试', icon: 'none' });
      return false;
    }
    return true;
  },

  // 报名成功后（或查看已报名场次）统一走分组页；分组未发布也照常跳转，由分组页展示待发布状态。
  goMyGroup(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const id = text(dataset.id);
    const item = this.findScheduleItem(id);
    if (!item || !item.signedUp) return false;
    return this.openGroupPage(item, 'home');
  },

  /**
   * 立即报名：调用 api.signupActivity(id, 'yes')。
   * - 每场活动各自防抖（锁按活动 id 存放、提交态也存在各自活动项上），不同场次互不阻塞；
   * - 无 activities 页面权限（如未绑定成员的 staff）不触发必然 403 的报名请求；
   * - 报名成功后立刻跳转分组页（from=signup），失败则留在首页展示可重试的错误信息。
   */
  onSignup(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const id = text(dataset.id);
    if (!id) return Promise.resolve(null);
    if (!this.data.hasActivities) return Promise.resolve(null);
    const item = this.findScheduleItem(id);
    if (!item || !item.canSignup || item.signedUp) return Promise.resolve(null);
    this.signupLocks = this.signupLocks || {};
    if (this.signupLocks[id]) return this.signupLocks[id];
    if (item.submitting) return Promise.resolve(null);

    this.updateScheduleActivity(id, { submitting: true, actionError: '' });
    const request = Promise.resolve()
      .then(() => api.signupActivity(id, 'yes'))
      .then(
        (result) => {
          const payload = result || {};
          if (payload.ok === false || payload.rolled === false) {
            const message = '报名未成功，请稍后重试';
            this.updateScheduleActivity(id, { submitting: false, actionError: message });
            delete this.signupLocks[id];
            return null;
          }
          this.updateScheduleActivity(id, (row) => Object.assign({}, row, {
            rolled: true,
            signedUp: true,
            canSignup: false,
            label: '已报名',
            tone: 'ok',
            note: '',
            justSignedUp: true,
            submitting: false,
            actionError: '',
          }));
          delete this.signupLocks[id];
          // 报名成功立即自动跳转到分组页；跳转失败时首页已切换为「已报名 / 查看我的分组」，可手动重试。
          this.openGroupPage(this.findScheduleItem(id) || item, 'signup');
          return true;
        },
        (error) => {
          const message = text(error && error.message) || '报名失败，请稍后重试';
          this.updateScheduleActivity(id, { submitting: false, actionError: message });
          delete this.signupLocks[id];
          return null;
        },
      );
    this.signupLocks[id] = request;
    return request;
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
    const pages = this.session && Array.isArray(this.session.pages) ? this.session.pages : [];
    if (pages.indexOf('activities') < 0) {
      wx.showToast({ title: '活动报名暂不可用', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: '/pages/activities/index' });
  },

  goShortcut(event) {
    const url = event.currentTarget.dataset.url;
    if (!url) return;
    wx.navigateTo({ url });
  },

  // 活动日程行上的「查看分组」小标签：仅未报名且分组已发布时出现，跳转分组页。
  goActivityGroup(event) {
    const dataset = (event && event.currentTarget && event.currentTarget.dataset) || {};
    const id = text(dataset.id);
    if (!id) return;
    this.openGroupPage({
      id,
      activity: dataset.activity,
      date: dataset.date,
      startTime: dataset.startTime,
    }, 'home');
  },

  goAnnouncement() {
    const pages = this.session && Array.isArray(this.session.pages) ? this.session.pages : [];
    if (pages.indexOf('announcements') < 0) {
      wx.showToast({ title: '公告暂不可用', icon: 'none' });
      return;
    }
    const item = this.data.latestAnnouncement;
    if (item && item.id) {
      wx.navigateTo({ url: '/pages/announcement/index?id=' + encodeURIComponent(item.id) });
      return;
    }
    wx.navigateTo({ url: '/pages/announcements/index' });
  },
});

// 只读校验入口：供 Node 单测 / static-verify 直接 require 纯函数，小程序运行时不使用这些导出。
module.exports = {
  text,
  dateLabel,
  buildGroupPageUrl,
  signupStatus,
  signupHint,
  mapSchedule,
};
