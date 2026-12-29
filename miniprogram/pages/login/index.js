const api = require('../../services/api.js');
const format = require('../../utils/format.js');

Page({
  data: {
    checking: true,
    loading: false,
    username: '',
    password: '',
    error: '',
    noAccess: false,
    accountName: '',
    mockMode: false,
    demoAccounts: []
  },

  onLoad() {
    this.setData({
      mockMode: api.isMockMode(),
      demoAccounts: api.getDemoAccounts()
    });
    this.bootstrap();
  },

  bootstrap() {
    if (!api.getToken()) {
      this.setData({ checking: false });
      return;
    }
    api.fetchSession()
      .then((session) => {
        this.setData({ checking: false });
        if (session.pages && session.pages.length) {
          this.enter(session);
          return;
        }
        this.showNoAccess(session.user);
      })
      .catch(() => {
        api.clearLocalSession();
        this.setData({ checking: false });
      });
  },

  showNoAccess(user) {
    this.session = null;
    this.setData({
      noAccess: true,
      accountName: format.accountLabel(user),
      password: ''
    });
  },

  enter(session) {
    const path = api.firstPagePath(session);
    if (!path) {
      this.showNoAccess(session.user);
      return;
    }
    wx.reLaunch({ url: path });
  },

  onUsernameInput(event) {
    this.setData({ username: event.detail.value, error: '' });
  },

  onPasswordInput(event) {
    this.setData({ password: event.detail.value, error: '' });
  },

  fillDemo(event) {
    const dataset = event.currentTarget.dataset || {};
    this.setData({
      username: dataset.username || '',
      password: dataset.password || '',
      error: ''
    });
  },

  submit() {
    if (this.data.loading) return;
    const username = String(this.data.username || '').trim();
    const password = String(this.data.password || '');
    if (!username || !password) {
      this.setData({ error: '请输入俱乐部账号和密码' });
      return;
    }
    this.setData({ loading: true, error: '' });
    api.login(username, password)
      .then((session) => {
        if (!session.pages || !session.pages.length) {
          this.setData({ loading: false });
          this.showNoAccess(session.user);
          return;
        }
        this.enter(session);
      })
      .catch((error) => {
        this.setData({
          loading: false,
          error: (error && error.message) || '登录失败，请稍后重试'
        });
      });
  },

  logout() {
    api.logout().then(() => {
      this.session = null;
      this.setData({
        checking: false,
        noAccess: false,
        username: '',
        password: '',
        error: '',
        accountName: ''
      });
    });
  }
});
