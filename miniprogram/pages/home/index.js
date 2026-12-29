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

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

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
  const text = String(date || '').trim();
  if (!text) return '';
  const parsed = new Date(text + 'T12:00:00');
  if (Number.isNaN(parsed.getTime())) return text;
  return (parsed.getMonth() + 1) + '月' + parsed.getDate() + '日 · ' + WEEKDAYS[parsed.getDay()];
}

// 签到时间 "YYYY-MM-DD HH:MM:SS" -> "MM-DD HH:MM"，便于在状态标签旁简写展示。
function shortCheckedAt(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const match = /^\d{4}-(\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(text);
  return match ? match[1] + ' ' + match[2] : text;
}

// 本人状态标签：请假 > 已签到 > 已报名 > 未报名/可签到/已截止/不可报名。
function activityStatus(item) {
  if (item.excused) {
    return { label: '已请假', tone: 'idle', hint: '', hintTone: '' };
  }
  if (item.checkedIn) {
    return {
      label: '已签到',
      tone: 'ok',
      hint: shortCheckedAt(item.checkedAt),
      hintTone: 'off',
    };
  }
  if (item.rolled) {
    const canCheckin = Boolean(item.canCheckin) || item.mode === 'checkin';
    return {
      label: '已报名',
      tone: 'ok',
      hint: canCheckin ? '可签到' : '',
      hintTone: 'plan',
    };
  }
  if (item.mode === 'checkin') {
    return { label: '可签到', tone: 'plan', hint: '', hintTone: '' };
  }
  if (item.mode === 'closed') {
    return { label: '已截止', tone: 'off', hint: '', hintTone: '' };
  }
  if (item.mode === 'signup') {
    if (item.signupAllowed) {
      return { label: '未报名', tone: 'plan', hint: '', hintTone: '' };
    }
    // manual 等不可报名场次只做展示，避免误导为可报名。
    return {
      label: '不可报名',
      tone: 'off',
      hint: item.source === 'manual' ? '仅展示' : '',
      hintTone: 'off',
    };
  }
  return { label: '不可报名', tone: 'off', hint: '', hintTone: '' };
}

function mapSchedule(schedule) {
  const payload = schedule || {};
  const date = payload.date ? String(payload.date) : '';
  const rows = Array.isArray(payload.activities) ? payload.activities : [];
  const seen = {};
  const activities = [];
  rows.forEach((row) => {
    if (!row) return;
    const id = String(row.id || '');
    if (!id || seen[id]) return;
    seen[id] = true;
    const status = activityStatus(row);
    activities.push({
      id,
      activity: String(row.activity || '').trim() || '未命名活动',
      date: String(row.date || date),
      timeLabel: String(row.startTime || '').trim() || '时间待定',
      label: status.label,
      tone: status.tone,
      hint: status.hint,
      hintTone: status.hintTone,
      groupPublished: Boolean(row.groupPublished),
    });
  });
  return { date, dateLabel: dateLabel(date), activities };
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
    // 从活动报名/签到页返回时刷新本人状态；首次 onLoad 后的 onShow 不重复请求。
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

  loadData(fromPullDown) {
    const hasSchedule = Boolean(this.data.scheduleDate || this.data.scheduleActivities.length);
    if (!hasSchedule) this.setData({ loading: true, error: '' });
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
        return api.getSchedule();
      })
      .then((schedule) => {
        const next = mapSchedule(schedule);
        this.setData({
          loading: false,
          error: '',
          scheduleDate: next.date,
          scheduleDateLabel: next.dateLabel,
          scheduleActivities: next.activities,
        });
      })
      .catch((error) => {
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
      wx.showToast({ title: '活动报名 / 签到暂不可用', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: '/pages/activities/index' });
  },

  goShortcut(event) {
    const url = event.currentTarget.dataset.url;
    if (!url) return;
    wx.navigateTo({ url });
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
