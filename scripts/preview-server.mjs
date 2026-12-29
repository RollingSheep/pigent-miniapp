#!/usr/bin/env node
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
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

function json(res, status, payload) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': '*'
  });
  res.end(JSON.stringify(payload));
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

    if (pathname === '/api/health') {
      json(res, 200, { ok: true, mode: 'local-preview' });
      return;
    }

    if (pathname === '/api/miniapp/announcements') {
      json(res, 200, { rows: announcements() });
      return;
    }

    const detailMatch = /^\/api\/miniapp\/announcements\/([^/]+)$/.exec(pathname);
    if (detailMatch) {
      const row = announcements().find((item) => item.id === detailMatch[1]);
      if (!row) {
        json(res, 404, { error: '公告不存在或已被撤回' });
        return;
      }
      json(res, 200, { row });
      return;
    }

    if (pathname === '/api/miniapp/results') {
      json(res, 200, { rows: results() });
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
    console.error(`端口 ${PORT} 已被占用，请先关闭占用进程，或使用 PORT=4174 npm run preview。`);
  } else {
    console.error(error);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log('PIGENT 小程序本地预览已启动');
  console.log(`  页面：http://${HOST}:${PORT}`);
  console.log('  接口：/api/miniapp/announcements、/api/miniapp/results');
  console.log('  数据：miniprogram/data/seed.js（本地演示，不会写入数据库）');
});
