import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const format = require('../miniprogram/utils/format.js');
const config = require('../miniprogram/config.js');
const api = require('../miniprogram/services/api.js');
const seed = require('../miniprogram/data/seed.js');

// Unit tests exercise the built-in mock feeds; production config is remote.
config.dataSource = 'mock';

test('format: builds Chinese date badges without relying on local timezone parsing', () => {
  assert.deepEqual(format.badgeDate('2026-12-29T09:30:00+08:00'), {
    month: '12月',
    day: '29',
    label: '12月29日'
  });
  assert.equal(format.fullDate('2026-12-29T09:30:00+08:00'), '2026年12月29日');
  assert.deepEqual(format.badgeDate(''), { month: '--', day: '--', label: '日期待定' });
});

test('format: excerpts collapse whitespace and append an ellipsis only when truncated', () => {
  assert.equal(format.excerpt('a\n b  c', 20), 'a b c');
  assert.equal(format.excerpt('abcdefghij', 4), 'abcd…');
});

test('format: role labels follow the existing Web role names', () => {
  assert.equal(format.roleLabel('superadmin'), '超级管理员');
  assert.equal(format.roleLabel('member'), '成员');
  assert.equal(format.accountLabel({ displayName: '秦东君', role: 'member' }), '秦东君 · 成员');
});

test('format: Shanghai date helpers stay calendar-safe across offsets', () => {
  assert.equal(format.shiftDate('2026-12-30', 2), '2027-01-01');
  assert.equal(format.shiftDate('2026-12-30', -1), '2026-12-29');
  assert.match(format.todayText(), /^\d{4}-\d{2}-\d{2}$/);
});

test('mock feeds: expose read-only announcement and result lists in newest-first order', async () => {
  const announcements = await api.getAnnouncements();
  const results = await api.getResults();
  assert.equal(announcements.length, seed.announcements.length);
  assert.equal(results.length, seed.results.length);
  assert.equal(announcements[0].title, '本周活动安排');
  assert.ok(announcements[0].publishedAt >= announcements[1].publishedAt);
  assert.ok(results[0].publishedAt >= results[1].publishedAt);
  assert.ok(results.every((row) => Array.isArray(row.winners) && row.winners.length > 0));
});

test('mock detail: returns one announcement and rejects unknown ids', async () => {
  const detail = await api.getAnnouncement('ann-1');
  assert.equal(detail.title, '本周活动安排');
  assert.match(detail.body, /月末总结/);
  await assert.rejects(() => api.getAnnouncement('missing'), /公告不存在/);
});

test('normalizers: tolerate legacy rows without optional display fields', () => {
  assert.deepEqual(api.normalizeResult({ id: 3, winners: ['A', '', null, { name: 'B' }] }), {
    id: '3',
    title: '活动结果',
    prize: '',
    winners: ['A', 'B'],
    note: '',
    publishedAt: ''
  });
});

test('mock login: different demo accounts receive different page permissions', async () => {
  const store = new Map();
  globalThis.wx = {
    getStorageSync: (key) => store.get(key) || '',
    setStorageSync: (key, value) => store.set(key, value),
    removeStorageSync: (key) => store.delete(key)
  };
  try {
    const admin = await api.login('admin', 'pigent-demo');
    assert.deepEqual(admin.pages, ['activities', 'announcements', 'results']);
    api.clearLocalSession();

    const member = await api.login('member', 'pigent-demo');
    assert.deepEqual(member.pages, ['activities', 'announcements']);
    assert.equal(api.firstPagePath(member), '/pages/activities/index');

    await assert.rejects(() => api.login('member', 'wrong'), /账号或密码不正确/);
  } finally {
    delete globalThis.wx;
  }
});

test('mock activities: signup, cancel, check-in and viewer isolation', async () => {
  const store = new Map();
  globalThis.wx = {
    getStorageSync: (key) => store.get(key) || '',
    setStorageSync: (key, value) => store.set(key, value),
    removeStorageSync: (key) => store.delete(key)
  };
  try {
    await api.login('member', 'pigent-demo');
    let rows = await api.getActivities();
    const upcoming = rows.find((row) => row.id === 'act-signup');
    assert.equal(upcoming.mode, 'signup');
    assert.equal(upcoming.signupAllowed, true);
    assert.equal(upcoming.rolled, false);

    await api.signupActivity(upcoming.id, 'yes');
    rows = await api.getActivities();
    assert.equal(rows.find((row) => row.id === upcoming.id).rolled, true);
    await api.signupActivity(upcoming.id, 'no');
    rows = await api.getActivities();
    assert.equal(rows.find((row) => row.id === upcoming.id).rolled, false);

    const today = rows.find((row) => row.id === 'act-checkin');
    assert.equal(today.mode, 'checkin');
    assert.equal(today.canCheckin, true);
    await api.checkInActivity(today.id);
    rows = await api.getActivities();
    assert.equal(rows.find((row) => row.id === today.id).checkedIn, true);

    api.clearLocalSession();
    await api.login('viewer', 'pigent-demo');
    rows = await api.getActivities();
    assert.equal(rows.length, 0, '访客没有在会成员身份，不应得到可操作活动');
  } finally {
    delete globalThis.wx;
  }
});

test('activity normalizer: tolerates missing display fields', () => {
  assert.deepEqual(api.normalizeActivity({ id: 7 }), {
    id: '7',
    date: '',
    activity: '',
    startTime: '',
    source: '',
    mode: 'signup',
    rolled: false,
    checkedIn: false,
    checkedAt: '',
    excused: false,
    signupAllowed: false,
    canCheckin: false,
    groupPublished: false
  });
});

test('remote WeChat login: first entry returns bind ticket, bind stores the session', async () => {
  const store = new Map();
  const calls = [];
  const saved = { dataSource: config.dataSource, apiBase: config.apiBase };
  globalThis.wx = {
    getStorageSync: (key) => store.get(key) || '',
    setStorageSync: (key, value) => store.set(key, value),
    removeStorageSync: (key) => store.delete(key),
    login: ({ success }) => success({ code: 'wx-code-1' }),
    request: (options) => {
      calls.push(options);
      const path = new URL(options.url).pathname;
      const responses = {
        '/api/miniapp/wx-login': { ok: true, needBind: true, bindTicket: 'signed-ticket' },
        '/api/miniapp/bind': {
          ok: true,
          token: 'session-token',
          expiresAt: '2027-01-05T00:00:00.000Z',
          user: { id: 'u1', username: 'member', displayName: '成员', role: 'member', memberId: 'm1' },
          pages: ['activities', 'announcements']
        }
      };
      const body = responses[path];
      setTimeout(() => options.success({ statusCode: body ? 200 : 404, data: body || { error: 'not found' } }), 0);
    }
  };
  config.dataSource = 'remote';
  config.apiBase = 'https://example.test';
  try {
    api.clearLocalSession();
    const first = await api.wechatLogin();
    assert.equal(first.needBind, true);
    assert.equal(first.bindTicket, 'signed-ticket');
    assert.equal(api.getToken(), '');
    assert.equal(calls[0].data.code, 'wx-code-1');
    assert.equal(new URL(calls[0].url).pathname, '/api/miniapp/wx-login');

    const bound = await api.bindAccount(first.bindTicket, 'member', 'member-pass');
    assert.deepEqual(bound.pages, ['activities', 'announcements']);
    assert.equal(api.getToken(), 'session-token');
    assert.equal(calls[1].data.ticket, 'signed-ticket');
    assert.equal(calls[1].data.username, 'member');
    assert.equal(calls[1].data.password, 'member-pass');
    assert.equal(new URL(calls[1].url).pathname, '/api/miniapp/bind');
  } finally {
    config.dataSource = saved.dataSource;
    config.apiBase = saved.apiBase;
    delete globalThis.wx;
  }
});

test('remote WeChat login: an already bound WeChat enters without a password', async () => {
  const store = new Map();
  const saved = { dataSource: config.dataSource, apiBase: config.apiBase };
  globalThis.wx = {
    getStorageSync: (key) => store.get(key) || '',
    setStorageSync: (key, value) => store.set(key, value),
    removeStorageSync: (key) => store.delete(key),
    login: ({ success }) => success({ code: 'wx-code-2' }),
    request: (options) => {
      const path = new URL(options.url).pathname;
      const data = path === '/api/miniapp/wx-login'
        ? {
            ok: true,
            needBind: false,
            token: 'auto-token',
            user: { id: 'u2', username: 'member2', displayName: '成员二', role: 'member', memberId: 'm2' },
            pages: ['activities', 'announcements']
          }
        : { error: 'not found' };
      setTimeout(() => options.success({ statusCode: path === '/api/miniapp/wx-login' ? 200 : 404, data }), 0);
    }
  };
  config.dataSource = 'remote';
  config.apiBase = 'https://example.test';
  try {
    api.clearLocalSession();
    const session = await api.wechatLogin();
    assert.equal(session.needBind, false);
    assert.equal(session.token, 'auto-token');
    assert.equal(api.getToken(), 'auto-token');
    assert.deepEqual(session.pages, ['activities', 'announcements']);
    assert.equal(api.firstPagePath(session), '/pages/activities/index');
  } finally {
    config.dataSource = saved.dataSource;
    config.apiBase = saved.apiBase;
    delete globalThis.wx;
  }
});
