const config = require('../config.js');
const seed = require('../data/seed.js');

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

function request(path) {
  if (!config.apiBase) {
    return Promise.reject(new Error('请先在 config.js 配置 apiBase'));
  }
  const base = String(config.apiBase).replace(/\/$/, '');
  const separator = path.indexOf('?') >= 0 ? '&' : '?';
  const url = base + path + separator + 'guildId=' + encodeURIComponent(config.guildId || 1);
  return new Promise((resolve, reject) => {
    wx.request({
      url,
      method: 'GET',
      timeout: 10000,
      header: { 'content-type': 'application/json' },
      success(response) {
        if (response.statusCode >= 200 && response.statusCode < 300) {
          resolve(response.data || {});
          return;
        }
        const message = response.data && response.data.error
          ? String(response.data.error)
          : '请求失败（' + response.statusCode + '）';
        reject(new Error(message));
      },
      fail(error) {
        reject(new Error((error && error.errMsg) || '网络连接失败'));
      }
    });
  });
}

function getAnnouncements() {
  if (config.dataSource !== 'remote') return Promise.resolve(mockAnnouncements());
  return request('/api/miniapp/announcements').then((data) => {
    const rows = Array.isArray(data.rows) ? data.rows : [];
    return sortByDateDesc(rows).map(normalizeAnnouncement);
  });
}

function getAnnouncement(id) {
  if (config.dataSource !== 'remote') {
    const item = mockAnnouncements().find((row) => row.id === String(id));
    return item
      ? Promise.resolve(item)
      : Promise.reject(new Error('公告不存在或已被撤回'));
  }
  return request('/api/miniapp/announcements/' + encodeURIComponent(id))
    .then((data) => normalizeAnnouncement(data.row || data));
}

function getResults() {
  if (config.dataSource !== 'remote') return Promise.resolve(mockResults());
  return request('/api/miniapp/results').then((data) => {
    const rows = Array.isArray(data.rows) ? data.rows : [];
    return sortByDateDesc(rows).map(normalizeResult);
  });
}

module.exports = {
  normalizeAnnouncement,
  normalizeResult,
  getAnnouncements,
  getAnnouncement,
  getResults
};
