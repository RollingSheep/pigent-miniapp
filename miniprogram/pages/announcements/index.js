const api = require('../../services/api.js');
const format = require('../../utils/format.js');

Page({
  data: {
    loading: true,
    error: '',
    announcements: []
  },

  onLoad() {
    this.loadAnnouncements();
  },

  onPullDownRefresh() {
    this.loadAnnouncements(true);
  },

  onRetry() {
    this.loadAnnouncements();
  },

  loadAnnouncements(fromPullDown) {
    const hasRows = this.data.announcements.length > 0;
    if (!hasRows) {
      this.setData({ loading: true, error: '' });
    } else {
      this.setData({ error: '' });
    }

    return api.getAnnouncements()
      .then((rows) => {
        const announcements = rows.map((row) => {
          const badge = format.badgeDate(row.publishedAt);
          return Object.assign({}, row, {
            badgeMonth: badge.month,
            badgeDay: badge.day,
            dateLabel: badge.label,
            excerpt: format.excerpt(row.body || '', 68)
          });
        });
        this.setData({ announcements, loading: false, error: '' });
      })
      .catch((error) => {
        if (this.data.announcements.length) {
          wx.showToast({ title: '刷新失败，请稍后重试', icon: 'none' });
        } else {
          this.setData({
            loading: false,
            error: (error && error.message) || '公告加载失败'
          });
        }
      })
      .then(() => {
        if (fromPullDown) wx.stopPullDownRefresh();
      });
  },

  openAnnouncement(event) {
    const id = event.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({ url: '/pages/announcement/index?id=' + encodeURIComponent(id) });
  }
});
