const raffleNoticeUtil = require('../../utils/raffle-notice.js');

/**
 * 抽奖结果通知展示组件（只读展示，不参与个人通知未读逻辑）。
 *
 * 用法：
 *   <raffle-notice notice="{{raffle.notice}}" total="{{raffle.total}}" theme="{{theme}}" />
 * - notice：最新一期抽奖结果（buildRaffleNotice(rows).notice，或单条原始记录）；
 * - total：全部抽奖记录条数，用于“共 N 场”；
 * - theme：页面主题，'dark' 时切换暗色配色（组件样式隔离，配色自洽）。
 * 点击「查看全部」「查看全部名单」跳转 /pages/results/index。
 */
Component({
  options: {
    styleIsolation: 'isolated'
  },
  properties: {
    notice: {
      type: Object,
      value: null
    },
    total: {
      type: Number,
      value: 0
    },
    theme: {
      type: String,
      value: 'light'
    }
  },
  data: {
    view: {
      visible: false,
      notice: null,
      total: 0,
      totalText: ''
    },
    dark: false
  },
  observers: {
    'notice, total, theme': function onNoticeChange(notice, total, theme) {
      this.refresh(notice, total, theme);
    }
  },
  lifetimes: {
    attached() {
      this.refresh();
    }
  },
  methods: {
    refresh(notice, total, theme) {
      const data = this.data || {};
      const noticeValue = notice === undefined ? data.notice : notice;
      const totalValue = total === undefined ? data.total : total;
      const themeValue = theme === undefined ? data.theme : theme;
      const view = raffleNoticeUtil.buildRaffleNotice(noticeValue, { total: totalValue });
      this.setData({
        view,
        dark: themeValue === 'dark'
      });
    },
    onViewAll() {
      wx.navigateTo({
        url: '/pages/results/index',
        fail() {
          wx.redirectTo({ url: '/pages/results/index' });
        }
      });
    }
  }
});
