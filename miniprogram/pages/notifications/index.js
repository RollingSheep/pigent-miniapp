const api = require('../../services/api.js');
const themeUtil = require('../../utils/theme.js');
const raffleNoticeUtil = require('../../utils/raffle-notice.js');

function pad(value) {
  return String(value).padStart(2, '0');
}

/** 统一格式化为 YYYY-MM-DD HH:MM；无时区的后端时间串直接取前缀，带时区/时间戳则按上海时间换算。 */
function dateTimeLabel(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text + ' 00:00';
  const plain = /^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})/.exec(text);
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(text);
  if (plain && !hasZone) {
    return plain[1] + '-' + pad(plain[2]) + '-' + pad(plain[3]) + ' ' + pad(plain[4]) + ':' + plain[5];
  }
  let ms = NaN;
  if (/^\d{10}$/.test(text)) ms = Number(text) * 1000;
  else if (/^\d{13}$/.test(text)) ms = Number(text);
  else ms = Date.parse(text);
  if (!Number.isFinite(ms)) return text;
  return new Date(ms + 8 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ');
}

function decorateNotification(row) {
  return Object.assign({}, row, {
    timeText: dateTimeLabel(row.createdAt),
    unread: !row.seen
  });
}

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    notifications: [],
    unread: 0,
    nextCursor: null,
    loadingMore: false,
    markingAll: false,
    // 最新一期抽奖结果（来自网页后台抽奖记录，独立于个人通知的未读/已读状态）
    raffle: { notice: null, total: 0 }
  },

  onLoad() {
    this.init();
  },

  onShow() {
    this.syncTheme();
    // 从其他页面返回时若已加载则刷新通知与抽奖结果；首次 onLoad 后的 onShow 不重复请求。
    if (this.shownOnce && this.session) {
      this.loadNotifications();
      this.loadRaffleNotice();
    }
    this.shownOnce = true;
  },

  syncTheme() {
    const value = themeUtil.read();
    this.setData({ theme: value });
    themeUtil.sync(value);
  },

  init() {
    api.requirePage('notifications').then((session) => {
      if (!session) return;
      this.session = session;
      this.setData({ navTabs: api.sessionTabs(session) });
      this.loadNotifications();
      this.loadRaffleNotice();
    });
  },

  onPullDownRefresh() {
    if (!this.session) {
      wx.stopPullDownRefresh();
      return;
    }
    // 下拉刷新同时刷新个人通知与抽奖结果；两者都结束后再收起刷新动画。
    const finish = () => wx.stopPullDownRefresh();
    Promise.all([this.loadNotifications(), this.loadRaffleNotice()]).then(finish, finish);
  },

  onRetry() {
    if (!this.session) {
      this.init();
      return;
    }
    this.loadNotifications();
    this.loadRaffleNotice();
  },

  loadNotifications() {
    const hasRows = this.data.notifications.length > 0;
    if (!hasRows) {
      this.setData({ loading: true, error: '' });
    } else {
      this.setData({ error: '' });
    }

    return api.getNotifications()
      .then((result) => {
        const rows = result && Array.isArray(result.rows) ? result.rows : [];
        this.setData({
          notifications: rows.map(decorateNotification),
          unread: result && typeof result.unread === 'number' ? result.unread : 0,
          nextCursor: result && result.nextCursor ? result.nextCursor : null,
          loading: false,
          error: ''
        });
      })
      .catch((error) => {
        if (this.data.notifications.length) {
          wx.showToast({ title: '刷新失败，请稍后重试', icon: 'none' });
        } else {
          this.setData({
            loading: false,
            error: (error && error.message) || '通知加载失败'
          });
        }
      });
  },

  /**
   * 抽奖结果通知：仅当会话有 results 权限时，读取网页后台抽奖记录的最新一期。
   * - 无权限：不请求、不显示，个人通知照常；
   * - 请求失败：静默隐藏（不 toast、不写入页面 error），不影响个人通知；
   * - 不修改 unread / notifications / 已读接口，抽奖卡片与个人通知完全独立。
   */
  loadRaffleNotice() {
    if (!raffleNoticeUtil.canViewRaffleNotice(this.session)) {
      if (this.data.raffle.notice || this.data.raffle.total) {
        this.setData({ raffle: { notice: null, total: 0 } });
      }
      return Promise.resolve();
    }
    const seq = (this.raffleSeq || 0) + 1;
    this.raffleSeq = seq;
    return api.getResults()
      .then((rows) => {
        if (seq !== this.raffleSeq) return;
        const view = raffleNoticeUtil.buildRaffleNotice(rows);
        this.setData({
          raffle: {
            notice: view.visible ? view.notice : null,
            total: view.visible ? view.total : 0
          }
        });
      })
      .catch(() => {
        if (seq !== this.raffleSeq) return;
        if (this.data.raffle.notice || this.data.raffle.total) {
          this.setData({ raffle: { notice: null, total: 0 } });
        }
      });
  },

  onNotificationTap(event) {
    const id = String(event.currentTarget.dataset.id || '');
    if (!id) return;
    const target = this.data.notifications.find((row) => row.id === id);
    if (!target || target.seen) return;
    if (this.readingId) return;
    this.readingId = id;

    api.markNotificationsRead([id])
      .then((result) => {
        const notifications = this.data.notifications.map((row) =>
          row.id === id ? Object.assign({}, row, { seen: true, unread: false }) : row
        );
        const unread = result && typeof result.unread === 'number'
          ? result.unread
          : Math.max(0, this.data.unread - 1);
        this.setData({ notifications, unread });
      })
      .catch(() => {
        wx.showToast({ title: '标记已读失败，请稍后重试', icon: 'none' });
      })
      .then(() => {
        this.readingId = '';
      });
  },

  markAllRead() {
    if (this.data.markingAll) return;
    const ids = this.data.notifications
      .filter((row) => !row.seen && row.id)
      .map((row) => row.id);
    if (!ids.length) {
      wx.showToast({ title: '暂无可标记的未读通知', icon: 'none' });
      return;
    }
    this.setData({ markingAll: true });
    api.markNotificationsRead(ids)
      .then((result) => {
        const idSet = {};
        ids.forEach((id) => { idSet[id] = true; });
        const notifications = this.data.notifications.map((row) =>
          row.seen || !idSet[row.id] ? row : Object.assign({}, row, { seen: true, unread: false })
        );
        const unread = result && typeof result.unread === 'number'
          ? result.unread
          : Math.max(0, this.data.unread - ids.length);
        this.setData({ notifications, unread, markingAll: false });
        wx.showToast({ title: '已全部标为已读', icon: 'none' });
      })
      .catch(() => {
        this.setData({ markingAll: false });
        wx.showToast({ title: '操作失败，请稍后重试', icon: 'none' });
      });
  },

  loadMore() {
    if (this.data.loadingMore || !this.data.nextCursor) return;
    this.setData({ loadingMore: true });
    api.getNotifications({ before: this.data.nextCursor })
      .then((result) => {
        const seen = {};
        this.data.notifications.forEach((row) => { seen[row.id] = true; });
        const rows = result && Array.isArray(result.rows) ? result.rows : [];
        const extra = rows
          .filter((row) => row.id && !seen[row.id])
          .map(decorateNotification);
        this.setData({
          notifications: this.data.notifications.concat(extra),
          unread: result && typeof result.unread === 'number' ? result.unread : this.data.unread,
          nextCursor: result && result.nextCursor ? result.nextCursor : null,
          loadingMore: false
        });
      })
      .catch(() => {
        this.setData({ loadingMore: false });
        wx.showToast({ title: '加载更多失败，请稍后重试', icon: 'none' });
      });
  }
});
