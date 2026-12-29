import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const theme = require('../miniprogram/utils/theme.js');

test('theme: normalize keeps only dark/light and defaults to light', () => {
  assert.equal(theme.normalize('dark'), 'dark');
  assert.equal(theme.normalize('light'), 'light');
  assert.equal(theme.normalize(''), 'light');
  assert.equal(theme.normalize(undefined), 'light');
  assert.equal(theme.normalize(null), 'light');
  assert.equal(theme.normalize('DARK'), 'light');
  assert.equal(theme.normalize('system'), 'light');
});

test('theme: isDark/next follow normalized state', () => {
  assert.equal(theme.isDark('dark'), true);
  assert.equal(theme.isDark('light'), false);
  assert.equal(theme.isDark(''), false);
  assert.equal(theme.next('light'), 'dark');
  assert.equal(theme.next('dark'), 'light');
  assert.equal(theme.next(undefined), 'dark');
  assert.equal(theme.next('invalid'), 'dark');
});

test('theme: read falls back to light without wx', () => {
  delete globalThis.wx;
  assert.equal(theme.read(), 'light');
  assert.equal(theme.save('dark'), 'dark');
  assert.equal(theme.read(), 'light');
});

test('theme: persists under pigent_theme and ignores invalid stored values', () => {
  const store = {};
  globalThis.wx = {
    getStorageSync(key) { return store[key]; },
    setStorageSync(key, value) { store[key] = value; },
  };
  try {
    assert.equal(theme.STORAGE_KEY, 'pigent_theme');
    assert.equal(theme.read(), 'light');
    assert.equal(theme.save('dark'), 'dark');
    assert.equal(store.pigent_theme, 'dark');
    assert.equal(theme.read(), 'dark');
    assert.equal(theme.isDark(theme.read()), true);
    assert.equal(theme.next(theme.read()), 'light');
    assert.equal(theme.save('bogus'), 'light');
    assert.equal(store.pigent_theme, 'light');
    store.pigent_theme = 'bogus';
    assert.equal(theme.read(), 'light');
  } finally {
    delete globalThis.wx;
  }
});

test('theme: storage failures are contained', () => {
  const store = {};
  globalThis.wx = {
    getStorageSync() { throw new Error('denied'); },
    setStorageSync(key, value) { store[key] = value; throw new Error('quota'); },
  };
  try {
    assert.equal(theme.read(), 'light');
    assert.equal(theme.save('dark'), 'dark');
    assert.equal(store.pigent_theme, 'dark');
  } finally {
    delete globalThis.wx;
  }
});

test('theme: sync mirrors prototype navigation colors and global state', () => {
  const app = { globalData: {} };
  const calls = [];
  globalThis.getApp = () => app;
  globalThis.wx = {
    setNavigationBarColor(options) { calls.push(options); },
  };
  try {
    assert.equal(theme.sync('dark'), 'dark');
    assert.equal(app.globalData.theme, 'dark');
    assert.equal(calls[0].frontColor, '#ffffff');
    assert.equal(calls[0].backgroundColor, '#1e2c39');
    assert.equal(theme.sync('light'), 'light');
    assert.equal(app.globalData.theme, 'light');
    assert.equal(calls[1].frontColor, '#000000');
    assert.equal(calls[1].backgroundColor, '#eaf1f3');
  } finally {
    delete globalThis.getApp;
    delete globalThis.wx;
  }
});
