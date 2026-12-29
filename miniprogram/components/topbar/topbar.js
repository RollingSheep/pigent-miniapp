Component({
  options: {
    styleIsolation: 'isolated'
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
    },
    dark: {
      type: Boolean,
      value: false
    }
  },
  data: {
    statusBarHeight: 20,
    navHeight: 44,
    showBack: false
  },
  observers: {
    back() {
      this.syncBack();
    }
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
      this.syncBack();
    }
  },
  pageLifetimes: {
    show() {
      this.syncBack();
    }
  },
  methods: {
    syncBack() {
      const pages = getCurrentPages();
      const canBack = Array.isArray(pages) && pages.length > 1;
      const showBack = Boolean(this.data.back) && canBack;
      if (this.data.showBack !== showBack) this.setData({ showBack });
    },
    onBack() {
      const pages = getCurrentPages();
      if (Array.isArray(pages) && pages.length > 1) {
        wx.navigateBack({
          fail: () => {
            wx.reLaunch({ url: '/pages/home/index' });
          }
        });
        return;
      }
      wx.reLaunch({ url: '/pages/home/index' });
    }
  }
});
