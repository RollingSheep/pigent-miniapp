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
    assert.deepEqual(admin.pages, ['announcements', 'results']);
    api.clearLocalSession();

    const member = await api.login('member', 'pigent-demo');
    assert.deepEqual(member.pages, ['announcements']);
    assert.equal(api.firstPagePath(member), '/pages/announcements/index');

    await assert.rejects(() => api.login('member', 'wrong'), /账号或密码不正确/);
  } finally {
    delete globalThis.wx;
  }
});
