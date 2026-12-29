const config = require('../config.js');
const seed = require('../data/seed.js');

const TOKEN_KEY = 'pigent_token';
const SESSION_KEY = 'pigent_session';
const PAGE_PATHS = {
  announcements: '/pages/announcements/index',
  results: '/pages/results/index'
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function sortByDateDesc(rows) {
  return rows.slice().sort((left, right) =>
    String(right.publishedAt || '').localeCompare(String(left.publishedAt || ''))
  );
}

function normalizeAnnouncement(row) {
  return {
    id: String(row.id || ''),
    title: String(row.title || '').trim(),
    body: String(row.body || '').trim(),
    author: String(row.author || '俱乐部管理员').trim(),
    publishedAt: String(row.publishedAt || '')
  };
}

function normalizeResult(row) {
  const winners = Array.isArray(row.winners) ? row.winners : [];
  return {
    id: String(row.id || ''),
    title: String(row.title || '活动结果').trim(),
    prize: String(row.prize || '').trim(),
    winners: winners
      .map((winner) => (typeof winner === 'string' ? winner : winner && winner.name))
      .map((winner) => String(winner || '').trim())
      .filter(Boolean),
    note: String(row.note || '').trim(),
    publishedAt: String(row.publishedAt || '')
  };
}

function mockAnnouncements() {
  return sortByDateDesc(clone(seed.announcements)).map(normalizeAnnouncement);
}

function mockResults() {
  return sortByDateDesc(clone(seed.results)).map(normalizeResult);
}

function isMockMode() {
  return config.dataSource !== 'remote';
}

function storageGet(key) {
  try {
    return wx.getStorageSync(key) || '';
  } catch (error) {
    return '';
  }
}

function storageSet(key, value) {
  try {
    wx.setStorageSync(key, value);
  } catch (error) {
    // 存储失败时仍允许当前会话继续使用；重新打开小程序后需重新登录。
  }
}

function storageRemove(key) {
  try {
    wx.removeStorageSync(key);
  } catch (error) {
    // 忽略清理失败。
  }
}

function getToken() {
  return String(storageGet(TOKEN_KEY) || '');
}

function getStoredSession() {
  try {
    const value = wx.getStorageSync(SESSION_KEY);
    return value && typeof value === 'object' ? value : null;
  } catch (error) {
    return null;
  }
}

function saveSession(token, session) {
  if (token) storageSet(TOKEN_KEY, token);
  storageSet(SESSION_KEY, {
    user: session.user || null,
    pages: Array.isArray(session.pages) ? session.pages : [],
    expiresAt: session.expiresAt || ''
  });
}

function clearLocalSession() {
  storageRemove(TOKEN_KEY);
  storageRemove(SESSION_KEY);
}

function firstPagePath(session) {
  const pages = session && Array.isArray(session.pages) ? session.pages : [];
  const page = pages.find((id) => PAGE_PATHS[id]);
  return page ? PAGE_PATHS[page] : '';
}

function currentRoute() {
  try {
    const pages = getCurrentPages();
    const current = pages[pages.length - 1];
    return (current && current.route) || '';
  } catch (error) {
    return '';
  }
}

function goLogin(clearToken) {
  if (clearToken) clearLocalSession();
  if (currentRoute() === 'pages/login/index') return;
  wx.reLaunch({ url: '/pages/login/index' });
}

function request(path, options) {
  const settings = options || {};
  if (!config.apiBase) {
    return Promise.reject(new Error('请先在 config.js 配置 apiBase'));
  }
  const base = String(config.apiBase).replace(/\/$/, '');
  const separator = path.indexOf('?') >= 0 ? '&' : '?';
  const url = base + path + separator + 'guildId=' + encodeURIComponent(config.guildId || 1);
  const header = { 'content-type': 'application/json' };
  const token = getToken();
  if (settings.token !== false && token) header.Authorization = 'Bearer ' + token;

  return new Promise((resolve, reject) => {
    wx.request({
      url,
      method: settings.method || 'GET',
      data: settings.data,
      header,
      timeout: 10000,
      success(response) {
        if (response.statusCode >= 200 && response.statusCode < 300) {
          resolve(response.data || {});
          return;
        }
        const message = response.data && response.data.error
          ? String(response.data.error)
          : '请求失败（' + response.statusCode + '）';
        if (response.statusCode === 401 && settings.token !== false && settings.redirect !== false) {
          goLogin(true);
        }
        reject(new Error(message));
      },
      fail(error) {
        reject(new Error((error && error.errMsg) || '网络连接失败'));
      }
    });
  });
}

function mockAccount(username) {
  return (seed.demoAccounts || []).find((account) => account.username === String(username || ''));
}

function mockLogin(username, password) {
  const account = mockAccount(username);
  if (!account || account.password !== password) throw new Error('账号或密码不正确');
  const token = 'mock:' + encodeURIComponent(account.username);
  const session = {
    user: {
      id: 'demo-' + account.username,
      username: account.username,
      displayName: account.displayName,
      role: account.role,
      guildId: config.guildId || 1,
      memberId: null
    },
    pages: account.pages.slice(),
    expiresAt: ''
  };
  saveSession(token, session);
  return Object.assign({ token }, session);
}

function mockSession() {
  const token = getToken();
  const match = /^mock:(.+)$/.exec(token);
  if (!match) throw new Error('登录已失效，请重新登录');
  const account = mockAccount(decodeURIComponent(match[1]));
  if (!account) throw new Error('登录已失效，请重新登录');
  return {
    token,
    user: {
      id: 'demo-' + account.username,
      username: account.username,
      displayName: account.displayName,
      role: account.role,
      guildId: config.guildId || 1,
      memberId: null
    },
    pages: account.pages.slice(),
    expiresAt: ''
  };
}

function login(username, password) {
  if (isMockMode()) {
    try {
      return Promise.resolve(mockLogin(username, password));
    } catch (error) {
      return Promise.reject(error);
    }
  }
  return request('/api/miniapp/login', {
    method: 'POST',
    data: { username, password },
    token: false,
    redirect: false
  }).then((data) => {
    if (!data.token || !data.user) throw new Error('登录响应异常');
    const session = {
      user: data.user,
      pages: Array.isArray(data.pages) ? data.pages : [],
      expiresAt: data.expiresAt || ''
    };
    saveSession(data.token, session);
    return Object.assign({ token: data.token }, session);
  });
}

function fetchSession() {
  if (isMockMode()) {
    try {
      return Promise.resolve(mockSession());
    } catch (error) {
      return Promise.reject(error);
    }
  }
  return request('/api/miniapp/session', { redirect: false }).then((data) => {
    const session = {
      user: data.user,
      pages: Array.isArray(data.pages) ? data.pages : [],
      expiresAt: ''
    };
    saveSession(getToken(), session);
    return Object.assign({ token: getToken() }, session);
  });
}

function requirePage(page) {
  if (!getToken()) {
    goLogin(false);
    return Promise.resolve(null);
  }
  return fetchSession()
    .then((session) => {
      if (session.pages.indexOf(page) !== -1) return session;
      const next = firstPagePath(session);
      if (next) {
        wx.reLaunch({ url: next });
      } else {
        goLogin(false);
      }
      return null;
    })
    .catch(() => {
      goLogin(true);
      return null;
    });
}

function logout() {
  if (isMockMode()) {
    clearLocalSession();
    return Promise.resolve();
  }
  return request('/api/miniapp/logout', {
    method: 'POST',
    data: {},
    redirect: false
  }).catch(() => undefined).then(() => clearLocalSession());
}

function getDemoAccounts() {
  if (!isMockMode()) return [];
  return (seed.demoAccounts || []).map((account) => ({
    username: account.username,
    password: account.password,
    label: account.displayName,
    role: account.role,
    hint: account.hint
  }));
}

function getAnnouncements() {
  if (isMockMode()) return Promise.resolve(mockAnnouncements());
  return request('/api/miniapp/announcements').then((data) => {
    const rows = Array.isArray(data.rows) ? data.rows : [];
    return sortByDateDesc(rows).map(normalizeAnnouncement);
  });
}

function getAnnouncement(id) {
  if (isMockMode()) {
    const item = mockAnnouncements().find((row) => row.id === String(id));
    return item
      ? Promise.resolve(item)
      : Promise.reject(new Error('公告不存在或已被撤回'));
  }
  return request('/api/miniapp/announcements/' + encodeURIComponent(id))
    .then((data) => normalizeAnnouncement(data.row || data));
}

function getResults() {
  if (isMockMode()) return Promise.resolve(mockResults());
  return request('/api/miniapp/results').then((data) => {
    const rows = Array.isArray(data.rows) ? data.rows : [];
    return sortByDateDesc(rows).map(normalizeResult);
  });
}

module.exports = {
  PAGE_PATHS,
  normalizeAnnouncement,
  normalizeResult,
  getAnnouncements,
  getAnnouncement,
  getResults,
  login,
  fetchSession,
  logout,
  requirePage,
  getToken,
  getStoredSession,
  clearLocalSession,
  firstPagePath,
  getDemoAccounts,
  isMockMode
};
