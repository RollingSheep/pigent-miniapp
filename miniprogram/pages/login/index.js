const api = require('../../services/api.js');
const format = require('../../utils/format.js');
const themeUtil = require('../../utils/theme.js');

Page({
  data: {
    theme: '',
    checking: true,
    loading: false,
    username: '',
    password: '',
    error: '',
    autoError: '',
    noAccess: false,
    needBind: false,
    manual: false,
    accountName: '',
    mockMode: false,
    demoAccounts: []
  },

  onLoad(options) {
    const mockMode = api.isMockMode();
    const manual = String((options && options.manual) || '') === '1';
    this.setData({
      mockMode,
      demoAccounts: api.getDemoAccounts(),
      manual: !mockMode && manual
    });
    if (mockMode) {
      this.bootstrapMock();
      return;
    }
    if (manual) {
      this.setData({ checking: false });
      return;
    }
    this.bootstrap();
  },

  onShow() {
    this.syncTheme();
  },

  syncTheme() {
    const value = themeUtil.read();
    this.setData({ theme: value });
    themeUtil.sync(value);
  },

  bootstrapMock() {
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

  /** 每次进入先 wx.login → 服务端按 OpenID 找绑定；首次未绑定才展示账号密码。 */
  bootstrap() {
    this.setData({
      checking: true,
      error: '',
      autoError: '',
      needBind: false,
      noAccess: false,
      manual: false
    });
    api.wechatLogin()
      .then((result) => {
        if (result.needBind) {
          this.session = null;
          this.bindTicket = result.bindTicket || '';
          this.setData({ checking: false, needBind: true });
          return;
        }
        this.session = result;
        this.bindTicket = '';
        this.setData({ checking: false });
        if (result.pages && result.pages.length) {
          this.enter(result);
          return;
        }
        this.showNoAccess(result.user);
      })
      .catch((error) => {
        this.setData({ checking: false });
        this.tryStoredSession(error);
      });
  },

  /** 微信接口临时波动时，若本地已有会话，先用它兜底；主流程仍是 OpenID 自动登录。 */
  tryStoredSession(error) {
    const message = (error && error.message) || '微信登录失败，请稍后重试';
    if (this.data.mockMode || !api.getToken()) {
      this.setData({ autoError: message });
      return;
    }
    api.fetchSession()
      .then((session) => {
        this.setData({ autoError: '' });
        if (session.pages && session.pages.length) {
          this.enter(session);
          return;
        }
        this.showNoAccess(session.user);
      })
      .catch(() => {
        api.clearLocalSession();
        this.setData({ autoError: message });
      });
  },

  showNoAccess(user) {
    this.session = null;
    this.setData({
      noAccess: true,
      checking: false,
      needBind: false,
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

  /** 仅本地 mock 模式使用演示账号登录。 */
  submitAccount() {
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

  /** 首次使用：把当前微信与一个俱乐部账号绑定，成功后之后自动登录。 */
  submitBind() {
    if (this.data.loading) return;
    const username = String(this.data.username || '').trim();
    const password = String(this.data.password || '');
    if (!username || !password) {
      this.setData({ error: '请输入俱乐部账号和密码' });
      return;
    }
    if (!this.bindTicket) {
      this.refreshWechat();
      return;
    }
    this.setData({ loading: true, error: '' });
    api.bindAccount(this.bindTicket, username, password)
      .then((session) => {
        this.setData({ loading: false, password: '' });
        if (!session.pages || !session.pages.length) {
          this.showNoAccess(session.user);
          return;
        }
        this.enter(session);
      })
      .catch((error) => {
        if (error && error.code === 'BIND_EXPIRED') {
          this.setData({ loading: false });
          this.refreshWechat();
          return;
        }
        this.setData({
          loading: false,
          error: (error && error.message) || '绑定失败，请稍后重试'
        });
      });
  },

  refreshWechat() {
    this.bindTicket = '';
    this.bootstrap();
  },

  logout() {
    api.logout().then(() => {
      this.session = null;
      this.bindTicket = '';
      if (this.data.mockMode) {
        this.setData({
          checking: false,
          noAccess: false,
          needBind: false,
          username: '',
          password: '',
          error: '',
          accountName: ''
        });
        return;
      }
      this.setData({
        checking: false,
        noAccess: false,
        needBind: false,
        manual: true,
        username: '',
        password: '',
        error: '',
        autoError: '',
        accountName: ''
      });
    });
  }
});
