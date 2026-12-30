const config = require('../config.js');
const seed = require('../data/seed.js');
const format = require('../utils/format.js');

const TOKEN_KEY = 'pigent_token';
const SESSION_KEY = 'pigent_session';
const MOCK_ACTIVITY_PREFIX = 'pigent_activity_state_';
const MAIN_TABS = ['home', 'team', 'dragon', 'profile'];
const LEGACY_TABS = ['activities', 'announcements', 'results'];
const PAGE_PATHS = {
  home: '/pages/home/index',
  team: '/pages/team/index',
  dragon: '/pages/tools/index',
  profile: '/pages/profile/index',
  activities: '/pages/activities/index',
  auction: '/pages/auction/index',
  rank: '/pages/rank/index',
  audit: '/pages/audit/index',
  announcements: '/pages/announcements/index',
  guides: '/pages/guides/index',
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

function normalizeActivity(row) {
  const mode = ['signup', 'checkin', 'closed'].indexOf(row.mode) >= 0 ? row.mode : 'signup';
  return {
    id: String(row.id || ''),
    date: String(row.date || ''),
    activity: String(row.activity || '').trim(),
    startTime: String(row.startTime || '').trim(),
    source: String(row.source || ''),
    mode,
    rolled: Boolean(row.rolled),
    checkedIn: Boolean(row.checkedIn),
    checkedAt: String(row.checkedAt || ''),
    excused: Boolean(row.excused),
    signupAllowed: Boolean(row.signupAllowed),
    canCheckin: Boolean(row.canCheckin),
    groupPublished: Boolean(row.groupPublished)
  };
}

function normalizeActivityGroupRow(row) {
  const source = row || {};
  return {
    raid: normalizeCount(source.raid),
    squad: normalizeCount(source.squad),
    seat: normalizeCount(source.seat),
    member: String(source.member === null || source.member === undefined ? '' : source.member),
    memberName: String(source.memberName || '').trim(),
    role: String(source.role || '').trim(),
    contact: String(source.contact || '').trim(),
    puppet: String(source.puppet || '').trim(),
    presetContact: String(source.presetContact || '').trim(),
    presetPuppet: String(source.presetPuppet || '').trim()
  };
}

/** 活动编组详情：字段全部做安全默认，行按团/队/席位保留，由页面负责补齐空位。 */
function normalizeActivityGroup(data) {
  const payload = data || {};
  return {
    sessionId: String(payload.sessionId || ''),
    date: String(payload.date || ''),
    activity: String(payload.activity || '').trim(),
    startTime: String(payload.startTime || '').trim(),
    publishedAt: String(payload.publishedAt || ''),
    ownMemberId: String(payload.ownMemberId === null || payload.ownMemberId === undefined ? '' : payload.ownMemberId),
    rows: (Array.isArray(payload.rows) ? payload.rows : []).map(normalizeActivityGroupRow)
  };
}

function normalizeGuideBase(row) {
  const source = row || {};
  return {
    id: String(source.id || ''),
    title: String(source.title || '').trim(),
    path: String(source.path || '').trim(),
    summary: String(source.summary || '').trim(),
    author: String(source.author || '').trim(),
    updatedAt: String(source.updatedAt || '')
  };
}

function normalizeCount(value) {
  const count = Number(value);
  return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
}

function normalizeGuide(row) {
  const source = row || {};
  return Object.assign(normalizeGuideBase(source), {
    likeCount: normalizeCount(source.likeCount),
    commentCount: normalizeCount(source.commentCount)
  });
}

function normalizeGuideDetail(row) {
  const source = row || {};
  return Object.assign(normalizeGuideBase(source), {
    contentHtml: String(source.contentHtml || '')
  });
}

function mockAnnouncements() {
  return sortByDateDesc(clone(seed.announcements)).map(normalizeAnnouncement);
}

function mockResults() {
  return sortByDateDesc(clone(seed.results)).map(normalizeResult);
}

function mockCurrentAccount() {
  const token = getToken();
  const match = /^mock:(.+)$/.exec(token);
  return match ? mockAccount(decodeURIComponent(match[1])) : null;
}

function readMockActivityState(account) {
  const key = MOCK_ACTIVITY_PREFIX + (account.memberId || account.username);
  const value = storageGet(key);
  return value && typeof value === 'object' ? value : {};
}

function writeMockActivityState(account, value) {
  storageSet(MOCK_ACTIVITY_PREFIX + (account.memberId || account.username), value);
}

function mockActivityStartsAt(date, startTime) {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(startTime || '').trim());
  const time = match
    ? String(Number(match[1])).padStart(2, '0') + ':' + match[2] + ':00'
    : '00:00:00';
  return Date.parse(date + 'T' + time + '+08:00');
}

function mockActivitiesFor(account) {
  if (!account) return [];
  const today = format.todayText();
  const state = readMockActivityState(account);
  return (seed.activitySessions || [])
    .map((template) => {
      const date = format.shiftDate(today, template.offsetDays || 0);
      if (!date || date < today) return null;
      const mode = date > today
        ? 'signup'
        : (Date.now() >= mockActivityStartsAt(date, template.startTime) ? 'checkin' : 'signup');
      const saved = state[template.id] || {};
      const rolled = saved.rolled === undefined ? Boolean(template.rolled) : Boolean(saved.rolled);
      const checkedIn = saved.checkedIn === undefined ? Boolean(template.checkedIn) : Boolean(saved.checkedIn);
      const sourceAllowed = template.source === 'operations' || template.source === 'auto';
      return normalizeActivity({
        id: template.id,
        date,
        activity: template.activity,
        startTime: template.startTime,
        source: template.source,
        mode,
        rolled,
        checkedIn,
        checkedAt: saved.checkedAt || '',
        excused: false,
        signupAllowed: mode === 'signup' && sourceAllowed && !checkedIn,
        canCheckin: mode === 'checkin' && !checkedIn
      });
    })
    .filter(Boolean)
    .sort((left, right) =>
      String(left.date + left.startTime).localeCompare(String(right.date + right.startTime))
    );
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
    tabs: Array.isArray(session.tabs) ? session.tabs : [],
    expiresAt: session.expiresAt || ''
  });
}

function clearLocalSession() {
  storageRemove(TOKEN_KEY);
  storageRemove(SESSION_KEY);
}

function firstPagePath(session) {
  const pages = session && Array.isArray(session.pages) ? session.pages : [];
  const tabs = session && Array.isArray(session.tabs) ? session.tabs : [];
  const page = (tabs.length ? tabs : pages).find((id) => PAGE_PATHS[id] && pages.indexOf(id) >= 0)
    || pages.find((id) => PAGE_PATHS[id]);
  return page ? PAGE_PATHS[page] : '';
}

/** 新四 Tab 优先；本地 mock/旧后端没有 tabs 时，回退到旧版三页导航，避免底栏消失。 */
function sessionTabs(session) {
  const tabs = session && Array.isArray(session.tabs) ? session.tabs.filter((id) => MAIN_TABS.indexOf(id) >= 0) : [];
  if (tabs.length) return tabs;
  const pages = session && Array.isArray(session.pages) ? session.pages : [];
  const main = MAIN_TABS.filter((id) => pages.indexOf(id) >= 0);
  if (main.length) return main;
  return LEGACY_TABS.filter((id) => pages.indexOf(id) >= 0);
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
  // 远端模式下租户由登录 Token 对应的成员账号归属决定，服务端不接受客户端指定 guildId。
  const url = base + path;
  const header = { 'content-type': 'application/json' };
  const token = getToken();
  if (settings.token !== false && token) header.Authorization = 'Bearer ' + token;

  return new Promise((resolve, reject) => {
    wx.request({
      url,
      method: settings.method || 'GET',
      data: settings.data,
      header,
      timeout: Number(settings.timeout) > 0 ? Number(settings.timeout) : 10000,
      success(response) {
        if (response.statusCode >= 200 && response.statusCode < 300) {
          resolve(response.data || {});
          return;
        }
        const payload = response.data || {};
        const message = payload.error
          ? String(payload.error)
          : '请求失败（' + response.statusCode + '）';
        const failure = new Error(message);
        failure.statusCode = response.statusCode;
        failure.code = payload.code ? String(payload.code) : '';
        if (response.statusCode === 401 && settings.token !== false && settings.redirect !== false) {
          goLogin(true);
        }
        reject(failure);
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
      memberId: account.memberId || null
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
      memberId: account.memberId || null
    },
    pages: account.pages.slice(),
    expiresAt: ''
  };
}

function sessionPayload(data) {
  if (!data || !data.user) throw new Error('登录响应异常');
  return {
    user: data.user,
    pages: Array.isArray(data.pages) ? data.pages : [],
    tabs: Array.isArray(data.tabs) ? data.tabs : [],
    expiresAt: data.expiresAt || ''
  };
}

function saveRemoteAuth(data) {
  if (!data || !data.token || !data.user) throw new Error('登录响应异常');
  const session = sessionPayload(data);
  saveSession(data.token, session);
  return Object.assign({ token: data.token }, session);
}

function wechatLoginCode() {
  return new Promise((resolve, reject) => {
    if (typeof wx === 'undefined' || typeof wx.login !== 'function') {
      reject(new Error('当前环境不支持微信登录'));
      return;
    }
    wx.login({
      success(result) {
        if (result && result.code) {
          resolve(String(result.code));
        } else {
          reject(new Error('未取得微信登录凭证'));
        }
      },
      fail() {
        reject(new Error('微信登录调用失败，请稍后重试'));
      }
    });
  });
}

/**
 * 首次进入时换取 OpenID：
 * - needBind=true：服务端没有绑定，返回短时 bindTicket，由登录页收集俱乐部账号；
 * - 否则直接拿到 Bearer 会话，之后每次进入都不再输入账号密码。
 */
function wechatLogin() {
  if (isMockMode()) {
    try {
      return Promise.resolve(Object.assign({ needBind: false }, mockSession()));
    } catch (error) {
      return Promise.resolve({ needBind: true, bindTicket: 'mock-bind-ticket' });
    }
  }
  return wechatLoginCode().then((code) =>
    request('/api/miniapp/wx-login', {
      method: 'POST',
      data: { code },
      token: false,
      redirect: false
    })
  ).then((data) => {
    if (data && data.needBind) {
      return {
        needBind: true,
        bindTicket: String(data.bindTicket || '')
      };
    }
    return Object.assign({ needBind: false }, saveRemoteAuth(data));
  });
}

function bindAccount(ticket, username, password) {
  if (isMockMode()) return login(username, password);
  return request('/api/miniapp/bind', {
    method: 'POST',
    data: { ticket, username, password },
    token: false,
    redirect: false
  }).then((data) => saveRemoteAuth(data));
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
  }).then((data) => saveRemoteAuth(data));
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
    const session = sessionPayload(data);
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

function getGuides() {
  if (isMockMode()) return Promise.resolve([]);
  return request('/api/miniapp/guides').then((data) => {
    const rows = Array.isArray(data.rows) ? data.rows : [];
    return rows.map(normalizeGuide).filter((row) => row.id);
  });
}

function getGuide(id) {
  if (isMockMode()) {
    return Promise.reject(new Error('本地 mock 模式暂未接入攻略'));
  }
  return request('/api/miniapp/guides/' + encodeURIComponent(id)).then((data) => {
    const row = data && data.row ? data.row : data;
    return normalizeGuideDetail(row);
  });
}

function normalizeNotification(row) {
  const source = row || {};
  return {
    id: String(source.id || ''),
    content: String(source.content || '').replace(/\r\n/g, '\n').trim(),
    author: String(source.author || '').trim(),
    createdAt: String(source.createdAt || ''),
    seen: Boolean(source.seen),
    personal: Boolean(source.personal)
  };
}

function normalizeLeaveRecord(row) {
  const source = row || {};
  return {
    id: String(source.id || ''),
    starts: String(source.starts || ''),
    ends: String(source.ends || ''),
    reason: String(source.reason || '').trim(),
    status: String(source.status || 'pending'),
    createdAt: String(source.createdAt || ''),
    cancellable: Boolean(source.cancellable)
  };
}

function normalizeMemberNumber(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function normalizeMemberStringList(value) {
  return (Array.isArray(value) ? value : [])
    .map((item) => String(item === null || item === undefined ? '' : item).trim())
    .filter(Boolean);
}

function normalizeMemberSeal(row) {
  const source = row || {};
  const materials = Array.isArray(source.materials) ? source.materials : [];
  return {
    type: source.type === '防御' ? '防御' : '攻击',
    name: String(source.name === null || source.name === undefined ? '' : source.name).trim(),
    materials: [
      String(materials[0] === null || materials[0] === undefined ? '' : materials[0]).trim(),
      String(materials[1] === null || materials[1] === undefined ? '' : materials[1]).trim()
    ]
  };
}

/** 编辑页固定展示 3 个封印物槽位；不足 3 个时补空槽位，空项不提交。 */
function normalizeMemberSeals(value) {
  const list = Array.isArray(value) ? value.slice(0, 3) : [];
  const seals = [];
  for (let index = 0; index < 3; index += 1) seals.push(normalizeMemberSeal(list[index]));
  return seals;
}

function submittedMemberSeals(value) {
  return (Array.isArray(value) ? value.slice(0, 3) : [])
    .map(normalizeMemberSeal)
    .filter((seal) => seal.name || seal.materials[0] || seal.materials[1]);
}

function normalizeMemberBase(row) {
  const source = row || {};
  const membership = source.membership === 'reserve' || source.membership === 'trial'
    ? source.membership
    : 'official';
  const contactSkill = source.contactSkill !== undefined ? source.contactSkill : source.contact_skill;
  const puppetSkill = source.puppetSkill !== undefined ? source.puppetSkill : source.puppet_skill;
  const adventurePower = source.adventurePower !== undefined ? source.adventurePower : source.adventure_power;
  const joinedDays = source.joinedDays !== undefined ? source.joinedDays : source.joined_days;
  return {
    id: String(source.id || ''),
    name: String(source.name === null || source.name === undefined ? '' : source.name).trim(),
    path: String(source.path === null || source.path === undefined ? '' : source.path).trim(),
    cls: String(source.cls === null || source.cls === undefined ? '' : source.cls).trim(),
    role: String(source.role === null || source.role === undefined ? '' : source.role).trim(),
    membership,
    level: normalizeMemberNumber(source.level, null),
    power: normalizeMemberNumber(source.power, 0),
    adventurePower: normalizeMemberNumber(adventurePower, null),
    style: normalizeMemberNumber(source.style, 0),
    activity: normalizeMemberNumber(source.activity, 0),
    joinedDays: normalizeMemberNumber(joinedDays, 0),
    contactSkill: String(contactSkill === null || contactSkill === undefined ? '' : contactSkill).trim(),
    puppetSkill: String(puppetSkill === null || puppetSkill === undefined ? '' : puppetSkill).trim(),
    mutation: String(source.mutation === null || source.mutation === undefined ? '' : source.mutation).trim(),
    seals: normalizeMemberSeals(source.seals),
    tags: normalizeMemberStringList(source.tags)
  };
}

function normalizeMemberEdit(row) {
  return normalizeMemberBase(row);
}

function normalizeMemberAdmin(row) {
  const source = row || {};
  return Object.assign(normalizeMemberBase(source), {
    group: String(source.group === null || source.group === undefined ? '' : source.group).trim(),
    adminNote: String(source.adminNote === null || source.adminNote === undefined ? '' : source.adminNote).trim(),
    branch: String(source.branch === null || source.branch === undefined ? '' : source.branch).trim(),
    formerNames: normalizeMemberStringList(source.formerNames),
    guildId: source.guildId === null || source.guildId === undefined || source.guildId === ''
      ? null
      : String(source.guildId),
    inGuild: source.inGuild === undefined ? true : Boolean(source.inGuild)
  });
}

/**
 * 本人通知列表：按时间倒序，支持 limit + before 游标分页。
 * mock 模式返回空列表，不抛出异常，避免未接入时阻塞页面。
 */
function getNotifications(options) {
  if (isMockMode()) {
    return Promise.resolve({ rows: [], unread: 0, nextCursor: null });
  }
  const settings = options || {};
  const rawLimit = Number(settings.limit);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : 30;
  let query = '?limit=' + encodeURIComponent(limit);
  if (settings.before !== undefined && settings.before !== null && String(settings.before) !== '') {
    query += '&before=' + encodeURIComponent(String(settings.before));
  }
  return request('/api/miniapp/notifications' + query).then((data) => {
    const payload = data || {};
    return {
      rows: (Array.isArray(payload.rows) ? payload.rows : [])
        .map(normalizeNotification)
        .filter((row) => row.id),
      unread: normalizeCount(payload.unread),
      nextCursor: payload.nextCursor === null || payload.nextCursor === undefined || payload.nextCursor === ''
        ? null
        : String(payload.nextCursor)
    };
  });
}

/** 批量标记本人通知已读（幂等）；空 ids 不发请求，避免误标全部。 */
function markNotificationsRead(ids) {
  const list = (Array.isArray(ids) ? ids : [])
    .map((id) => String(id === null || id === undefined ? '' : id))
    .filter(Boolean);
  if (isMockMode()) return Promise.resolve({ ok: true, unread: 0 });
  if (!list.length) return Promise.resolve({ ok: true });
  return request('/api/miniapp/notifications/read', {
    method: 'PUT',
    data: { ids: list }
  }).then((data) => ({
    ok: true,
    unread: normalizeCount(data && data.unread)
  }));
}

function getLeaveRecords() {
  if (isMockMode()) return Promise.reject(new Error('本地 mock 模式暂未接入请假'));
  return request('/api/miniapp/leave').then((data) => {
    const payload = data || {};
    return {
      today: String(payload.today || ''),
      rows: (Array.isArray(payload.rows) ? payload.rows : [])
        .map(normalizeLeaveRecord)
        .filter((row) => row.id)
    };
  });
}

function createLeave(input) {
  if (isMockMode()) return Promise.reject(new Error('本地 mock 模式暂未接入请假'));
  const payload = input || {};
  return request('/api/miniapp/leave', {
    method: 'POST',
    data: {
      starts: String(payload.starts || ''),
      ends: String(payload.ends || ''),
      reason: String(payload.reason || '')
    }
  }).then((data) => ({ id: String((data && data.id) || '') }));
}

function cancelLeave(id) {
  if (isMockMode()) return Promise.reject(new Error('本地 mock 模式暂未接入请假'));
  return request('/api/miniapp/leave/' + encodeURIComponent(String(id)), {
    method: 'DELETE'
  }).then((data) => ({ ok: !(data && data.ok === false) }));
}

function getActivities() {
  if (isMockMode()) {
    const account = mockCurrentAccount();
    if (!account || account.pages.indexOf('activities') === -1) return Promise.resolve([]);
    return Promise.resolve(mockActivitiesFor(account));
  }
  return request('/api/miniapp/activities').then((data) => {
    const rows = Array.isArray(data.rows) ? data.rows : [];
    return rows.map(normalizeActivity).filter((row) => row.mode !== 'closed');
  });
}

/** 查看单场活动的编组；未发布/不存在由后端返回中文 error。 */
function getActivityGroup(sessionId) {
  if (isMockMode()) {
    return Promise.reject(new Error('本地 mock 模式暂未接入活动编组'));
  }
  const id = String(sessionId === null || sessionId === undefined ? '' : sessionId).trim();
  if (!id) return Promise.reject(new Error('缺少活动编号'));
  return request('/api/miniapp/activity-groups/' + encodeURIComponent(id))
    .then(normalizeActivityGroup);
}

/**
 * 首页“下一个活动日”：管理端配置日程中最早一个 >= 今天且有活动的日期，
 * 返回该日全部场次（由后端按开始时间排序，前端按 id 去重后原样展示）。
 */
function getSchedule() {
  if (isMockMode()) {
    return Promise.resolve({ today: format.todayText(), date: null, activities: [] });
  }
  return request('/api/miniapp/data/schedule').then((data) => {
    const payload = data || {};
    const seen = {};
    const activities = [];
    (Array.isArray(payload.activities) ? payload.activities : []).forEach((row) => {
      if (!row) return;
      const item = normalizeActivity(row);
      if (!item.id || seen[item.id]) return;
      seen[item.id] = true;
      activities.push(item);
    });
    return {
      today: String(payload.today || ''),
      date: payload.date ? String(payload.date) : null,
      activities
    };
  });
}

function getDataSections() {
  if (isMockMode()) return Promise.resolve([]);
  return request('/api/miniapp/data').then((data) =>
    (Array.isArray(data.sections) ? data.sections : [])
      .filter((item) => item && item.id)
      .map((item) => ({ id: String(item.id), label: String(item.label || item.id) }))
  );
}

function getProfile() {
  if (isMockMode()) {
    try {
      return Promise.resolve(Object.assign({ member: null, guildName: '廷根流浪鸽子' }, mockSession()));
    } catch (error) {
      return Promise.reject(error);
    }
  }
  return request('/api/miniapp/profile');
}

/** 本人编辑页：读取自己的完整档案（只含本人可改字段与只读展示字段）。 */
function getMyMemberEdit() {
  if (isMockMode()) {
    return Promise.reject(new Error('本地 mock 模式暂未接入成员编辑'));
  }
  return request('/api/miniapp/member/edit').then((data) => {
    const payload = data || {};
    return {
      member: payload.member ? normalizeMemberEdit(payload.member) : null,
      staff: Boolean(payload.staff)
    };
  });
}

/** 本人保存技能/异变/评分/封印物；后端仍会校验仅本人可改。 */
function saveMyLoadout(input) {
  if (isMockMode()) {
    return Promise.reject(new Error('本地 mock 模式暂未接入成员编辑'));
  }
  const payload = input || {};
  return request('/api/miniapp/member/loadout', {
    method: 'POST',
    data: {
      contactSkill: String(payload.contactSkill === null || payload.contactSkill === undefined ? '' : payload.contactSkill).trim(),
      puppetSkill: String(payload.puppetSkill === null || payload.puppetSkill === undefined ? '' : payload.puppetSkill).trim(),
      mutation: String(payload.mutation === null || payload.mutation === undefined ? '' : payload.mutation).trim(),
      seals: submittedMemberSeals(payload.seals),
      power: Number(payload.power),
      adventurePower: payload.adventurePower === null || payload.adventurePower === undefined || payload.adventurePower === ''
        ? null
        : Number(payload.adventurePower)
    }
  });
}

/** 管理员编辑页：读取指定成员的完整档案（含管理员字段）。 */
function getMemberForAdmin(id) {
  if (isMockMode()) {
    return Promise.reject(new Error('本地 mock 模式暂未接入成员编辑'));
  }
  if (!id) return Promise.reject(new Error('缺少成员 ID'));
  return request('/api/miniapp/admin/members/' + encodeURIComponent(String(id))).then((data) => {
    const payload = data || {};
    return { member: payload.member ? normalizeMemberAdmin(payload.member) : null };
  });
}

function optionalMemberNumber(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  return Number(value);
}

/** 管理员保存指定成员档案；权限与字段校验均由后端兜底。 */
function saveMemberAsAdmin(id, input) {
  if (isMockMode()) {
    return Promise.reject(new Error('本地 mock 模式暂未接入成员编辑'));
  }
  if (!id) return Promise.reject(new Error('缺少成员 ID'));
  const payload = input || {};
  return request('/api/miniapp/admin/members/' + encodeURIComponent(String(id)), {
    method: 'PUT',
    data: {
      name: String(payload.name === null || payload.name === undefined ? '' : payload.name).trim(),
      membership: payload.membership === 'reserve' || payload.membership === 'trial'
        ? payload.membership
        : 'official',
      role: String(payload.role === null || payload.role === undefined ? '' : payload.role).trim(),
      path: String(payload.path === null || payload.path === undefined ? '' : payload.path).trim(),
      cls: String(payload.cls === null || payload.cls === undefined ? '' : payload.cls).trim(),
      branch: String(payload.branch === null || payload.branch === undefined ? '' : payload.branch).trim(),
      level: optionalMemberNumber(payload.level, null),
      power: optionalMemberNumber(payload.power, 0),
      adventurePower: optionalMemberNumber(payload.adventurePower, null),
      style: optionalMemberNumber(payload.style, 0),
      activity: optionalMemberNumber(payload.activity, 0),
      group: String(payload.group === null || payload.group === undefined ? '' : payload.group).trim(),
      joinedDays: optionalMemberNumber(payload.joinedDays, 0),
      contactSkill: String(payload.contactSkill === null || payload.contactSkill === undefined ? '' : payload.contactSkill).trim(),
      puppetSkill: String(payload.puppetSkill === null || payload.puppetSkill === undefined ? '' : payload.puppetSkill).trim(),
      mutation: String(payload.mutation === null || payload.mutation === undefined ? '' : payload.mutation).trim(),
      tags: normalizeMemberStringList(payload.tags),
      seals: submittedMemberSeals(payload.seals),
      adminNote: String(payload.adminNote === null || payload.adminNote === undefined ? '' : payload.adminNote).trim(),
      formerNames: normalizeMemberStringList(payload.formerNames)
    }
  });
}

function getDataSection(section, options) {
  if (isMockMode()) {
    return Promise.reject(new Error('本地 mock 模式暂未接入数据查询，请使用远程接口'));
  }
  const scope = options && options.scope;
  const query = scope ? '?scope=' + encodeURIComponent(scope) : '';
  return request('/api/miniapp/data/' + encodeURIComponent(section) + query);
}

function replyHunt(input) {
  if (isMockMode()) return Promise.reject(new Error('本地 mock 模式暂不支持周常回复'));
  return request('/api/miniapp/data/hunt/reply', { method: 'PUT', data: input });
}

function submitFeedback(input) {
  if (isMockMode()) return Promise.reject(new Error('本地 mock 模式暂不支持反馈'));
  return request('/api/miniapp/data/feedback', { method: 'PUT', data: input });
}

function signupActivity(id, choice) {
  if (isMockMode()) {
    const account = mockCurrentAccount();
    if (!account) return Promise.reject(new Error('请先登录'));
    const row = mockActivitiesFor(account).find((item) => item.id === String(id));
    if (!row || commandInvalid(row, choice)) {
      return Promise.reject(new Error('已截止、已签到或已请假，无法报名/取消'));
    }
    const state = readMockActivityState(account);
    state[row.id] = Object.assign({}, state[row.id], { rolled: choice === 'yes' });
    writeMockActivityState(account, state);
    return Promise.resolve({ ok: true, sessionId: row.id, rolled: choice === 'yes' });
  }
  return request('/api/miniapp/activities/' + encodeURIComponent(id) + '/signup', {
    method: 'PUT',
    data: { choice }
  });
}

function commandInvalid(row, choice) {
  return row.mode !== 'signup' || !row.signupAllowed || !['yes', 'no'].includes(choice);
}

function checkInActivity(id) {
  if (isMockMode()) {
    const account = mockCurrentAccount();
    if (!account) return Promise.reject(new Error('请先登录'));
    const row = mockActivitiesFor(account).find((item) => item.id === String(id));
    if (!row) return Promise.reject(new Error('活动不存在或已删除'));
    if (row.checkedIn) {
      return Promise.resolve({
        ok: true, already: true, sessionId: row.id, activity: row.activity,
        date: row.date, startTime: row.startTime, checkedIn: true, checkedAt: row.checkedAt
      });
    }
    if (!row.canCheckin) return Promise.reject(new Error('只能签到当天的活动'));
    const checkedAt = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');
    const state = readMockActivityState(account);
    state[row.id] = Object.assign({}, state[row.id], { checkedIn: true, checkedAt });
    writeMockActivityState(account, state);
    return Promise.resolve({
      ok: true, already: false, sessionId: row.id, activity: row.activity,
      date: row.date, startTime: row.startTime, checkedIn: true, checkedAt
    });
  }
  return request('/api/miniapp/activities/' + encodeURIComponent(id) + '/check-in', {
    method: 'POST',
    data: {}
  });
}

function getBattleRecords() {
  if (isMockMode()) return Promise.resolve([]);
  return request('/api/miniapp/tools/battles').then((data) => {
    const rows = Array.isArray(data && data.rows) ? data.rows : [];
    return rows.map((row) => ({
      id: String(row.id || ''),
      name: String(row.name || ''),
      type: String(row.type || ''),
      date: String(row.date || ''),
      opponent: String(row.opponent || ''),
      result: String(row.result || ''),
      note: String(row.note || '')
    })).filter((row) => row.id);
  });
}

function normalizeStand(data) {
  const payload = data || {};
  const stand = payload.stand && typeof payload.stand === 'object' ? payload.stand : null;
  return {
    memberId: payload.memberId ? String(payload.memberId) : '',
    name: String(payload.name || ''),
    path: String(payload.path || ''),
    stand
  };
}

function getMyStand() {
  if (isMockMode()) return Promise.resolve({ memberId: '', name: '', path: '', stand: null });
  return request('/api/miniapp/tools/stand').then(normalizeStand);
}

function refreshMyStand() {
  if (isMockMode()) return Promise.reject(new Error('本地 mock 模式暂未接入替身面板'));
  return request('/api/miniapp/tools/stand', { method: 'POST', data: {} }).then(normalizeStand);
}

/**
 * 成员伤害面板（原生计算页）：读取本人已保存的 PVE / PVP 面板。
 * 返回 data.panel（{ pve, pvp, attributes, ... }）或整个 data；无成员 / 失败由后端 error 透出。
 */
function getDamagePanel() {
  if (isMockMode()) {
    return Promise.reject(new Error('本地 mock 不支持成员属性面板'));
  }
  return request('/api/miniapp/damage-panel').then((data) => {
    if (data && data.panel && typeof data.panel === 'object' && !Array.isArray(data.panel)) {
      return data.panel;
    }
    return data || {};
  });
}

/**
 * 保存单模式面板（手改 800ms 防抖 / 主动保存），body { mode, panel }。
 * 后端返回 { ok, panel }；失败 reject，由调用方决定静默或提示。
 */
function saveDamagePanel(mode, panel) {
  if (isMockMode()) {
    return Promise.reject(new Error('本地 mock 不支持成员属性面板'));
  }
  const targetMode = mode === 'pvp' ? 'pvp' : 'pve';
  const payload = panel && typeof panel === 'object' && !Array.isArray(panel) ? panel : {};
  return request('/api/miniapp/damage-panel', {
    method: 'PUT',
    data: { mode: targetMode, panel: payload }
  });
}

/**
 * 上传 1–3 张属性截图（data URL 数组）识别并合并入成员面板；后端自动入库。
 * 视觉识别耗时较长，单独放宽超时；403 / 422 / 429 / 501 / 502 等后端 error 原样 reject。
 */
function recognizeDamagePanel(images) {
  if (isMockMode()) {
    return Promise.reject(new Error('本地 mock 不支持成员属性面板'));
  }
  const list = (Array.isArray(images) ? images : [])
    .map((item) => String(item === null || item === undefined ? '' : item))
    .filter((item) => item.indexOf('data:image/') === 0);
  if (!list.length) return Promise.reject(new Error('请上传 1-3 张属性截图'));
  if (list.length > 3) return Promise.reject(new Error('请上传 1-3 张属性截图'));
  return request('/api/miniapp/damage-panel/ocr', {
    method: 'POST',
    data: { images: list },
    timeout: 60000
  });
}

module.exports = {
  PAGE_PATHS,
  normalizeAnnouncement,
  normalizeResult,
  normalizeActivity,
  getAnnouncements,
  getAnnouncement,
  getResults,
  normalizeGuide,
  normalizeGuideDetail,
  getGuides,
  getGuide,
  getBattleRecords,
  getMyStand,
  refreshMyStand,
  getDamagePanel,
  saveDamagePanel,
  recognizeDamagePanel,
  normalizeNotification,
  normalizeLeaveRecord,
  normalizeMemberEdit,
  normalizeMemberAdmin,
  getNotifications,
  markNotificationsRead,
  getLeaveRecords,
  createLeave,
  cancelLeave,
  getActivities,
  getActivityGroup,
  getSchedule,
  getDataSections,
  getDataSection,
  getProfile,
  getMyMemberEdit,
  saveMyLoadout,
  getMemberForAdmin,
  saveMemberAsAdmin,
  replyHunt,
  submitFeedback,
  signupActivity,
  checkInActivity,
  wechatLogin,
  bindAccount,
  login,
  fetchSession,
  logout,
  requirePage,
  getToken,
  getStoredSession,
  clearLocalSession,
  firstPagePath,
  sessionTabs,
  getDemoAccounts,
  isMockMode
};
