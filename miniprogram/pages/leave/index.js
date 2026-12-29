const api = require('../../services/api.js');
const format = require('../../utils/format.js');
const themeUtil = require('../../utils/theme.js');

const STATUS = {
  pending: { label: '待审批', tone: 'plan' },
  approved: { label: '已通过', tone: 'ok' },
  declined: { label: '未通过', tone: 'danger' },
  cancelled: { label: '已撤回', tone: 'off' }
};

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

function decorateLeave(row) {
  const status = STATUS[row.status] || { label: row.status || '未知状态', tone: 'off' };
  const starts = String(row.starts || '');
  const ends = String(row.ends || '');
  return Object.assign({}, row, {
    starts,
    ends,
    statusLabel: status.label,
    statusTone: status.tone,
    dateRangeText: !starts && !ends ? '日期未记录' : (starts === ends ? starts : starts + ' 至 ' + ends),
    timeText: dateTimeLabel(row.createdAt)
  });
}

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    today: '',
    records: [],
    starts: '',
    ends: '',
    reason: '',
    submitting: false,
    cancellingId: ''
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
    api.requirePage('leave').then((session) => {
      if (!session) return;
      this.session = session;
      this.setData({ navTabs: api.sessionTabs(session) });
      this.loadLeave();
    });
  },

  onPullDownRefresh() {
    if (!this.session) {
      wx.stopPullDownRefresh();
      return;
    }
    this.loadLeave(true);
  },

  onRetry() {
    if (!this.session) {
      this.init();
      return;
    }
    this.loadLeave();
  },

  loadLeave(fromPullDown) {
    const hasRows = this.data.records.length > 0;
    if (!hasRows) {
      this.setData({ loading: true, error: '' });
    } else {
      this.setData({ error: '' });
    }

    return api.getLeaveRecords()
      .then((result) => {
        const today = (result && result.today) || format.todayText();
        const rows = result && Array.isArray(result.rows) ? result.rows : [];
        const updates = {
          loading: false,
          error: '',
          today,
          records: rows.map(decorateLeave)
        };
        // 首次加载默认从今天起请一天假；刷新时保留用户正在填写的日期，仅修正已过期/非法值。
        if (!this.data.starts || this.data.starts < today) {
          updates.starts = today;
          updates.ends = today;
        } else if (!this.data.ends || this.data.ends < this.data.starts) {
          updates.ends = this.data.starts;
        }
        this.setData(updates);
      })
      .catch((error) => {
        if (this.data.records.length) {
          wx.showToast({ title: '刷新失败，请稍后重试', icon: 'none' });
        } else {
          this.setData({
            loading: false,
            error: (error && error.message) || '请假记录加载失败'
          });
        }
      })
      .then(() => {
        if (fromPullDown) wx.stopPullDownRefresh();
      });
  },

  onStartsChange(event) {
    const starts = String((event.detail && event.detail.value) || '');
    if (!starts) return;
    const updates = { starts };
    if (!this.data.ends || this.data.ends < starts) updates.ends = starts;
    this.setData(updates);
  },

  onEndsChange(event) {
    const ends = String((event.detail && event.detail.value) || '');
    if (!ends) return;
    this.setData({ ends });
  },

  onReasonInput(event) {
    const reason = String((event.detail && event.detail.value) || '').slice(0, 300);
    this.setData({ reason });
  },

  validateLeave(starts, ends, reason) {
    if (!starts || !ends) return '请选择开始和结束日期';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(starts) || !/^\d{4}-\d{2}-\d{2}$/.test(ends)) {
      return '日期格式不正确';
    }
    if (ends < starts) return '结束日期不能早于开始日期';
    if (this.data.today && starts < this.data.today) return '开始日期不能早于今天';
    if (!reason) return '请填写请假原因';
    if (reason.length > 300) return '请假原因不能超过 300 字';
    return '';
  },

  submitLeave() {
    if (this.data.submitting) return;
    const starts = String(this.data.starts || '');
    const ends = String(this.data.ends || '');
    const reason = String(this.data.reason || '').trim();
    const invalid = this.validateLeave(starts, ends, reason);
    if (invalid) {
      wx.showToast({ title: invalid, icon: 'none' });
      return;
    }

    this.setData({ submitting: true });
    api.createLeave({ starts, ends, reason })
      .then(() => {
        wx.showToast({ title: '提交成功', icon: 'success' });
        this.setData({ reason: '' });
        return this.loadLeave();
      })
      .catch((error) => {
        wx.showModal({
          title: '提交失败',
          content: (error && error.message) || '请假申请提交失败，请稍后重试',
          showCancel: false,
          confirmText: '知道了'
        });
      })
      .then(() => {
        this.setData({ submitting: false });
      });
  },

  cancelLeave(event) {
    const id = String(event.currentTarget.dataset.id || '');
    if (!id || this.data.cancellingId) return;
    const target = this.data.records.find((row) => row.id === id);
    if (!target || !target.cancellable) return;

    this.setData({ cancellingId: id });
    api.cancelLeave(id)
      .then(() => {
        wx.showToast({ title: '已撤回申请', icon: 'success' });
        return this.loadLeave();
      })
      .catch((error) => {
        wx.showModal({
          title: '撤回失败',
          content: (error && error.message) || '撤回申请失败，请稍后重试',
          showCancel: false,
          confirmText: '知道了'
        });
      })
      .then(() => {
        this.setData({ cancellingId: '' });
      });
  }
});
