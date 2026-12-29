#!/usr/bin/env node
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const seed = require('../miniprogram/data/seed.js');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const PREVIEW_DIR = path.join(ROOT, 'preview');
const MINIPROGRAM_DIR = path.join(ROOT, 'miniprogram');
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 4173);
const sessions = new Map();
const activityRecords = new Map();

const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
};

function sortByDateDesc(rows) {
  return rows.slice().sort((left, right) =>
    String(right.publishedAt || '').localeCompare(String(left.publishedAt || ''))
  );
}

function announcements() {
  return sortByDateDesc(seed.announcements).map((row) => ({
    id: String(row.id),
    title: String(row.title || ''),
    body: String(row.body || ''),
    author: String(row.author || '俱乐部管理员'),
    publishedAt: String(row.publishedAt || '')
  }));
}

function results() {
  return sortByDateDesc(seed.results).map((row) => ({
    id: String(row.id),
    title: String(row.title || '活动结果'),
    prize: String(row.prize || ''),
    winners: (Array.isArray(row.winners) ? row.winners : []).map(String),
    note: String(row.note || ''),
    publishedAt: String(row.publishedAt || '')
  }));
}

function shanghaiToday() {
  return new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
}

function shiftDate(value, days) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return '';
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function activityStartsAt(date, startTime) {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(startTime || '').trim());
  const time = match ? String(Number(match[1])).padStart(2, '0') + ':' + match[2] + ':00' : '00:00:00';
  return Date.parse(`${date}T${time}+08:00`);
}

function recordsFor(account) {
  const key = account.memberId || account.username;
  if (!activityRecords.has(key)) {
    const initial = {};
    for (const template of seed.activitySessions || []) {
      initial[template.id] = {
        rolled: Boolean(template.rolled),
        checkedIn: Boolean(template.checkedIn),
        checkedAt: ''
      };
    }
    activityRecords.set(key, initial);
  }
  return activityRecords.get(key);
}

function activitiesFor(account) {
  const today = shanghaiToday();
  const records = recordsFor(account);
  return (seed.activitySessions || [])
    .map((template) => {
      const date = shiftDate(today, template.offsetDays || 0);
      if (!date || date < today) return null;
      const mode = date > today
        ? 'signup'
        : (Date.now() >= activityStartsAt(date, template.startTime) ? 'checkin' : 'signup');
      const record = records[template.id] || {};
      const checkedIn = Boolean(record.checkedIn);
      const rolled = Boolean(record.rolled);
      const sourceAllowed = template.source === 'operations' || template.source === 'auto';
      return {
        id: String(template.id),
        date,
        activity: String(template.activity || ''),
        startTime: String(template.startTime || ''),
        source: String(template.source || ''),
        mode,
        rolled,
        checkedIn,
        checkedAt: record.checkedAt || '',
        excused: false,
        signupAllowed: mode === 'signup' && sourceAllowed && !checkedIn,
        canCheckin: mode === 'checkin' && !checkedIn
      };
    })
    .filter(Boolean)
    .sort((left, right) => String(left.date + left.startTime).localeCompare(String(right.date + right.startTime)));
}

function publicUser(account) {
  return {
    id: 'demo-' + account.username,
    username: account.username,
    displayName: account.displayName,
    role: account.role,
    guildId: 1,
    memberId: account.memberId || null
  };
}

function authAccount(request) {
  const header = String(request.headers.authorization || '');
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? sessions.get(match[1]) : null;
}

function apiHeaders() {
  return {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-allow-methods': 'GET, POST, PUT, OPTIONS'
  };
}

function json(res, status, payload) {
  res.writeHead(status, apiHeaders());
  res.end(JSON.stringify(payload));
}

function requireAuth(res, request) {
  const account = authAccount(request);
  if (!account) json(res, 401, { error: '请先登录' });
  return account;
}

function requirePage(res, request, page) {
  const account = requireAuth(res, request);
  if (!account) return null;
  if (!account.pages.includes(page)) {
    const errors = {
      activities: '当前账号没有活动报名与签到权限',
      announcements: '当前账号没有公告查看权限',
      results: '当前账号没有名单查看权限'
    };
    json(res, 403, {
      error: errors[page] || '当前账号没有此模块的访问权限'
    });
    return null;
  }
  return account;
}

async function readJson(request) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 16 * 1024) throw new Error('request body too large');
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch (error) {
    return {};
  }
}

async function serveFile(res, filePath) {
  let info;
  try {
    info = await stat(filePath);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  if (!info.isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const body = await readFile(filePath);
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'content-type': MIME[ext] || 'application/octet-stream',
    'cache-control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-cache' : 'public, max-age=300'
  });
  res.end(body);
}

function safeResolve(base, pathname) {
  const relative = pathname.replace(/^\/+/, '');
  const resolved = path.resolve(base, relative);
  const rootWithSeparator = base.endsWith(path.sep) ? base : base + path.sep;
  if (resolved !== base && !resolved.startsWith(rootWithSeparator)) return null;
  return resolved;
}

const server = createServer(async (req, res) => {
  try {
    const requestUrl = new URL(req.url || '/', `http://${req.headers.host || `${HOST}:${PORT}`}`);
    const pathname = decodeURIComponent(requestUrl.pathname);
    const method = req.method || 'GET';

    if (method === 'OPTIONS') {
      res.writeHead(204, apiHeaders());
      res.end();
      return;
    }

    if (pathname === '/api/health') {
      json(res, 200, { ok: true, mode: 'local-preview' });
      return;
    }

    if (pathname === '/api/miniapp/demo-accounts' && method === 'GET') {
      json(res, 200, {
        rows: (seed.demoAccounts || []).map((account) => ({
          username: account.username,
          password: account.password,
          displayName: account.displayName,
          role: account.role,
          pages: account.pages,
          hint: account.hint
        }))
      });
      return;
    }

    if (pathname === '/api/miniapp/login' && method === 'POST') {
      const body = await readJson(req);
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      const account = (seed.demoAccounts || []).find((item) =>
        item.username === username && item.password === password
      );
      if (!account) {
        json(res, 401, { error: '账号或密码不正确' });
        return;
      }
      const token = randomUUID();
      sessions.set(token, account);
      json(res, 200, {
        ok: true,
        token,
        expiresAt: '',
        user: publicUser(account),
        pages: account.pages
      });
      return;
    }

    if (pathname === '/api/miniapp/session' && method === 'GET') {
      const account = requireAuth(res, req);
      if (!account) return;
      json(res, 200, { user: publicUser(account), pages: account.pages });
      return;
    }

    if (pathname === '/api/miniapp/logout' && method === 'POST') {
      const header = String(req.headers.authorization || '');
      const match = /^Bearer\s+(.+)$/i.exec(header.trim());
      if (match) sessions.delete(match[1]);
      json(res, 200, { ok: true });
      return;
    }

    if (pathname === '/api/miniapp/announcements' && method === 'GET') {
      const account = requirePage(res, req, 'announcements');
      if (!account) return;
      json(res, 200, { rows: announcements() });
      return;
    }

    const detailMatch = /^\/api\/miniapp\/announcements\/([^/]+)$/.exec(pathname);
    if (detailMatch && method === 'GET') {
      const account = requirePage(res, req, 'announcements');
      if (!account) return;
      const row = announcements().find((item) => item.id === detailMatch[1]);
      if (!row) {
        json(res, 404, { error: '公告不存在或已被撤回' });
        return;
      }
      json(res, 200, { row });
      return;
    }

    if (pathname === '/api/miniapp/results' && method === 'GET') {
      const account = requirePage(res, req, 'results');
      if (!account) return;
      json(res, 200, { rows: results() });
      return;
    }

    if (pathname === '/api/miniapp/activities' && method === 'GET') {
      const account = requirePage(res, req, 'activities');
      if (!account) return;
      json(res, 200, { today: shanghaiToday(), member: publicUser(account), rows: activitiesFor(account) });
      return;
    }

    const activityMatch = /^\/api\/miniapp\/activities\/([^/]+)\/(signup|check-in)$/.exec(pathname);
    if (activityMatch && ((activityMatch[2] === 'signup' && method === 'PUT') || (activityMatch[2] === 'check-in' && method === 'POST'))) {
      const account = requirePage(res, req, 'activities');
      if (!account) return;
      const body = await readJson(req);
      const row = activitiesFor(account).find((item) => item.id === activityMatch[1]);
      if (!row) {
        json(res, 404, { error: '活动不存在或已删除' });
        return;
      }
      const records = recordsFor(account);
      if (activityMatch[2] === 'signup') {
        const choice = String(body.choice || '');
        if (!['yes', 'no'].includes(choice) || row.mode !== 'signup' || !row.signupAllowed) {
          json(res, 409, { error: '已截止、已签到、已请假或不属于可报名场次' });
          return;
        }
        records[row.id] = Object.assign({}, records[row.id], { rolled: choice === 'yes' });
        json(res, 200, { ok: true, sessionId: row.id, rolled: choice === 'yes' });
        return;
      }
      if (row.date !== shanghaiToday()) {
        json(res, 400, { error: '只能签到当天的活动' });
        return;
      }
      if (row.checkedIn) {
        json(res, 200, {
          ok: true, already: true, sessionId: row.id, activity: row.activity,
          date: row.date, startTime: row.startTime, checkedIn: true, checkedAt: row.checkedAt
        });
        return;
      }
      const checkedAt = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');
      records[row.id] = Object.assign({}, records[row.id], { checkedIn: true, checkedAt });
      json(res, 200, {
        ok: true, already: false, sessionId: row.id, activity: row.activity,
        date: row.date, startTime: row.startTime, checkedIn: true, checkedAt
      });
      return;
    }

    if (pathname === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (pathname.startsWith('/assets/')) {
      const target = safeResolve(path.join(MINIPROGRAM_DIR, 'assets'), pathname.slice('/assets/'.length));
      if (!target) {
        res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
      }
      await serveFile(res, target);
      return;
    }

    const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
    const target = safeResolve(PREVIEW_DIR, relative);
    if (!target) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }
    await serveFile(res, target);
  } catch (error) {
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Preview server error');
  }
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`端口 ${PORT} 已被占用，请先关闭占用进程，或换端口启动。`);
  } else {
    console.error(error);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log('PIGENT 小程序本地预览已启动');
  console.log(`  页面：http://${HOST}:${PORT}`);
  console.log('  接口：/api/miniapp/login、/api/miniapp/session、/api/miniapp/announcements、/api/miniapp/results、/api/miniapp/activities');
  console.log('  数据：miniprogram/data/seed.js（本地演示，不会写入数据库）');
});
