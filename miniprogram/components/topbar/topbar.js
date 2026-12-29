Component({
  options: {
    styleIsolation: 'apply-shared'
  },
  properties: {
    title: {
      type: String,
      value: 'PIGENT'
    },
    tag: {
      type: String,
      value: ''
    },
    back: {
      type: Boolean,
      value: false
    }
  },
  data: {
    statusBarHeight: 20,
    navHeight: 44
  },
  lifetimes: {
    attached() {
      let statusBarHeight = 20;
      let navHeight = 44;
      try {
        const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        const menu = wx.getMenuButtonBoundingClientRect();
        statusBarHeight = info.statusBarHeight || 20;
        if (menu && menu.height && menu.top >= statusBarHeight) {
          navHeight = Math.max(44, Math.min(62, menu.height + (menu.top - statusBarHeight) * 2));
        }
      } catch (error) {
        // 保留默认导航高度。
      }
      this.setData({ statusBarHeight, navHeight });
    }
  },
  methods: {
    onBack() {
      const pages = getCurrentPages();
      if (pages.length > 1) {
        wx.navigateBack();
        return;
      }
      wx.switchTab({ url: '/pages/announcements/index' });
    }
  }
});
