const api = require('../../services/api.js');
const themeUtil = require('../../utils/theme.js');

function pad(value) {
  return String(value).padStart(2, '0');
}

/** 统一把 updatedAt 格式化为 YYYY-MM-DD（无法识别时返回空串，由页面隐藏日期）。 */
function dateLabel(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text);
  if (match) return match[1] + '-' + pad(match[2]) + '-' + pad(match[3]);
  const stamp = /^\d{10,13}$/.test(text) ? Number(text) : Date.parse(text);
  if (!Number.isFinite(stamp)) return '';
  try {
    const ms = /^\d{10}$/.test(text) ? stamp * 1000 : stamp;
    return new Date(ms + 8 * 3_600_000).toISOString().slice(0, 10);
  } catch (error) {
    return '';
  }
}

function decorateGuide(row) {
  const updatedLabel = dateLabel(row.updatedAt);
  const metaParts = [];
  if (row.author) metaParts.push(row.author);
  if (updatedLabel) metaParts.push(updatedLabel);
  const stats = [];
  if (row.likeCount > 0) stats.push('赞 ' + row.likeCount);
  if (row.commentCount > 0) stats.push('评论 ' + row.commentCount);
  return Object.assign({}, row, {
    dateLabel: updatedLabel,
    metaText: metaParts.join(' · '),
    statsText: stats.join(' · ')
  });
}

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    guides: []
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
    this.loadGuides(true);
  },

  init() {
    api.requirePage('guides').then((session) => {
      if (!session) return;
      this.session = session;
      this.setData({ navTabs: api.sessionTabs(session) });
      this.loadGuides();
    });
  },

  loadGuides(fromPullDown) {
    const hasRows = this.data.guides.length > 0;
    if (!hasRows) {
      this.setData({ loading: true, error: '' });
    } else {
      this.setData({ error: '' });
    }

    return api.getGuides()
      .then((rows) => {
        const guides = (Array.isArray(rows) ? rows : []).map(decorateGuide);
        this.setData({ guides, loading: false, error: '' });
      })
      .catch((error) => {
        if (this.data.guides.length) {
          wx.showToast({ title: '刷新失败，请稍后重试', icon: 'none' });
        } else {
          this.setData({
            loading: false,
            error: (error && error.message) || '攻略加载失败'
          });
        }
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
    this.loadGuides();
  },

  openGuide(event) {
    const id = event.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({ url: '/pages/guide/index?id=' + encodeURIComponent(id) });
  }
});
