(function () {
  const app = document.getElementById('app');
  const sideButtons = Array.from(document.querySelectorAll('.paths [data-route]'));
  const sessionCard = document.getElementById('sessionCard');
  const sessionNameEl = document.getElementById('sessionName');
  const logoutButton = document.getElementById('logoutButton');
  const TOKEN_KEY = 'pigent.preview.token';
  const ROLE_LABELS = {
    superadmin: '超级管理员',
    admin: '管理员',
    manager: '管理',
    member: '成员',
    viewer: '访客'
  };
  const PAGE_META = {
    activities: {
      label: '活动',
      tag: '活动',
      icon: '/assets/tab-activities.png',
      activeIcon: '/assets/tab-activities-active.png'
    },
    announcements: {
      label: '公告',
      tag: '公告',
      icon: '/assets/tab-announcements.png',
      activeIcon: '/assets/tab-announcements-active.png'
    },
    results: {
      label: '名单',
      tag: '名单',
      icon: '/assets/tab-results.png',
      activeIcon: '/assets/tab-results-active.png'
    }
  };

  const state = {
    booting: true,
    route: 'login',
    id: '',
    activities: [],
    announcements: [],
    results: [],
    loadedActivities: false,
    loadedAnnouncements: false,
    loadedResults: false,
    actingId: '',
    loading: false,
    error: '',
    resetScroll: true,
    session: null,
    demoAccounts: [],
    loginUsername: '',
    loginPassword: '',
    loginError: ''
  };

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function dateParts(value) {
    const match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(value || ''));
    if (!match) return { year: '', month: '', day: '', monthDay: '日期待定' };
    return {
      year: match[1],
      month: String(Number(match[2])),
      day: String(Number(match[3])),
      monthDay: Number(match[2]) + '月' + Number(match[3]) + '日'
    };
  }

  function fullDate(value) {
    const parts = dateParts(value);
    return parts.year ? parts.year + '年' + parts.monthDay : '日期待定';
  }

  function excerpt(value, max) {
    const text = String(value || '').replace(/\s+/g, ' ').trim();
    if (text.length <= max) return text;
    return text.slice(0, max).trim() + '…';
  }

  function roleLabel(role) {
    return ROLE_LABELS[String(role || '')] || '成员';
  }

  function accountLabel(user) {
    if (!user) return '俱乐部账号';
    return (user.displayName || user.username || '俱乐部账号') + ' · ' + roleLabel(user.role);
  }

  function sortByDateDesc(rows) {
    return rows.slice().sort((left, right) =>
      String(right.publishedAt || '').localeCompare(String(left.publishedAt || ''))
    );
  }

  function normalizeAnnouncement(row) {
    const badge = dateParts(row.publishedAt);
    const body = String(row.body || '').trim();
    return {
      id: String(row.id || ''),
      title: String(row.title || ''),
      body,
      excerpt: excerpt(body, 68),
      author: String(row.author || '俱乐部管理员'),
      publishedAt: String(row.publishedAt || ''),
      month: badge.month + '月',
      day: badge.day,
      dateLabel: badge.monthDay
    };
  }

  function normalizeResult(row) {
    const badge = dateParts(row.publishedAt);
    return {
      id: String(row.id || ''),
      title: String(row.title || '活动结果'),
      prize: String(row.prize || ''),
      winners: (Array.isArray(row.winners) ? row.winners : [])
        .map((winner) => String(winner || '').trim())
        .filter(Boolean),
      note: String(row.note || '').trim(),
      publishedAt: String(row.publishedAt || ''),
      dateLabel: badge.monthDay
    };
  }

  function todayText() {
    return new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
  }

  function normalizeActivity(row, today) {
    const badge = dateParts(row.date);
    const isToday = String(row.date || '') === today;
    const checkedIn = Boolean(row.checkedIn);
    const rolled = Boolean(row.rolled);
    const excused = Boolean(row.excused);
    let statusLabel = '未报名';
    let tone = 'muted';
    let action = '';
    let actionLabel = '';
    let hint = '';
    if (checkedIn) {
      statusLabel = '已签到';
      tone = 'ok';
      hint = '签到时间：' + (row.checkedAt || '已记录');
    } else if (row.mode === 'checkin' && row.canCheckin) {
      statusLabel = excused ? '已请假' : '待签到';
      tone = 'orange';
      action = 'checkin';
      actionLabel = '立即签到';
      hint = excused
        ? '已批准请假；如已到场仍可签到'
        : (rolled ? '已报名，请尽快签到' : '活动已开场，现在可以直接签到');
    } else if (excused) {
      statusLabel = '已请假';
      hint = '已批准请假，无需报名';
    } else if (row.mode === 'signup' && row.signupAllowed) {
      if (rolled) {
        statusLabel = '已报名';
        tone = 'teal';
        action = 'cancel';
        actionLabel = '取消报名';
        hint = '开场后在活动页签到';
      } else {
        statusLabel = '未报名';
        action = 'signup';
        actionLabel = '报名';
        hint = '提前报名，方便管理组准备活动';
      }
    } else {
      statusLabel = rolled ? '已报名' : '暂不可报名';
      hint = row.mode === 'signup' ? '该场次请在 Web 活动调度中报名' : '当前不可操作';
    }
    return Object.assign({}, row, {
      month: badge.month + '月',
      day: badge.day,
      dateLabel: badge.monthDay,
      isToday,
      checkedIn,
      rolled,
      excused,
      statusLabel,
      tone,
      action,
      actionLabel,
      hint
    });
  }

  function getToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || '';
    } catch (error) {
      return '';
    }
  }

  function setToken(token) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch (error) {
      // 本地预览忽略存储失败。
    }
  }

  function firstPage(session) {
    if (!session || !Array.isArray(session.pages)) return '';
    return session.pages.find((id) => PAGE_META[id]) || '';
  }

  async function api(path, options) {
    const settings = options || {};
    const headers = { 'content-type': 'application/json' };
    const token = getToken();
    if (token && settings.token !== false) headers.Authorization = 'Bearer ' + token;
    const response = await fetch('/api/miniapp' + path, {
      method: settings.method || 'GET',
      headers,
      body: settings.body ? JSON.stringify(settings.body) : undefined,
      cache: 'no-store'
    });
    let data = {};
    try {
      data = await response.json();
    } catch (error) {
      data = {};
    }
    if (!response.ok) {
      const error = new Error(data.error || '请求失败（' + response.status + '）');
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function clearToLogin(message) {
    setToken('');
    state.session = null;
    state.route = 'login';
    state.id = '';
    state.activities = [];
    state.announcements = [];
    state.results = [];
    state.loadedActivities = false;
    state.loadedAnnouncements = false;
    state.loadedResults = false;
    state.actingId = '';
    state.loading = false;
    state.error = '';
    state.loginPassword = '';
    state.loginError = message || '';
    state.resetScroll = true;
    render();
  }

  async function loadAnnouncements() {
    state.loading = true;
    state.error = '';
    render();
    try {
      const data = await api('/announcements');
      state.announcements = sortByDateDesc(Array.isArray(data.rows) ? data.rows : []).map(normalizeAnnouncement);
      state.loadedAnnouncements = true;
    } catch (error) {
      if (error.status === 401) {
        clearToLogin('登录已失效，请重新登录');
        return;
      }
      state.error = error.message || '公告加载失败';
    } finally {
      if (state.route !== 'login') {
        state.loading = false;
        render();
      }
    }
  }

  async function loadResults() {
    state.loading = true;
    state.error = '';
    render();
    try {
      const data = await api('/results');
      state.results = sortByDateDesc(Array.isArray(data.rows) ? data.rows : []).map(normalizeResult);
      state.loadedResults = true;
    } catch (error) {
      if (error.status === 401) {
        clearToLogin('登录已失效，请重新登录');
        return;
      }
      state.error = error.message || '名单加载失败';
    } finally {
      if (state.route !== 'login') {
        state.loading = false;
        render();
      }
    }
  }

  async function loadActivities(options) {
    const quiet = options && options.quiet;
    if (!quiet) {
      state.loading = true;
      state.error = '';
      render();
    }
    try {
      const data = await api('/activities');
      const today = todayText();
      state.activities = (Array.isArray(data.rows) ? data.rows : [])
        .map((row) => normalizeActivity(row, today));
      state.loadedActivities = true;
    } catch (error) {
      if (error.status === 401) {
        clearToLogin('登录已失效，请重新登录');
        return;
      }
      state.error = error.message || '活动加载失败';
    } finally {
      if (state.route !== 'login') {
        state.loading = false;
        render();
      }
    }
  }

  async function actActivity(id, action) {
    if (state.actingId || !id || !action) return;
    if (action === 'cancel' && !window.confirm('确定取消这场活动的报名吗？')) return;
    state.actingId = String(id);
    render();
    try {
      if (action === 'checkin') {
        await api('/activities/' + encodeURIComponent(id) + '/check-in', { method: 'POST', body: {} });
      } else {
        await api('/activities/' + encodeURIComponent(id) + '/signup', {
          method: 'PUT',
          body: { choice: action === 'signup' ? 'yes' : 'no' }
        });
      }
      state.actingId = '';
      await loadActivities({ quiet: true });
    } catch (error) {
      state.actingId = '';
      window.alert(error.message || '操作没有成功，请稍后重试');
      render();
    }
  }

  function loadRoute(route) {
    if (route === 'activities') return loadActivities();
    if (route === 'results') return loadResults();
    return loadAnnouncements();
  }

  function switchRoute(requested) {
    if (!state.session) {
      state.route = 'login';
      render();
      return;
    }
    let next = PAGE_META[requested] ? requested : 'announcements';
    if (!state.session.pages.includes(next)) {
      next = firstPage(state.session) || '';
      if (!next) {
        state.route = 'login';
        render();
        return;
      }
    }
    state.route = next;
    state.id = '';
    state.error = '';
    state.resetScroll = true;
    const loaded = next === 'activities'
      ? state.loadedActivities
      : (next === 'results' ? state.loadedResults : state.loadedAnnouncements);
    state.loading = !loaded;
    render();
    if (!loaded) loadRoute(next);
  }

  function openAnnouncement(id) {
    if (!state.session || !state.session.pages.includes('announcements')) return;
    state.route = 'detail';
    state.id = String(id || '');
    state.error = '';
    state.resetScroll = true;
    render();
  }

  async function loginAs(username, password) {
    if (state.loading) return;
    state.loginUsername = username;
    state.loginPassword = password;
    state.loginError = '';
    state.loading = true;
    render();
    try {
      const data = await api('/login', {
        method: 'POST',
        token: false,
        body: { username, password }
      });
      setToken(data.token);
      state.session = {
        user: data.user,
        pages: Array.isArray(data.pages) ? data.pages : []
      };
      state.loginPassword = '';
      state.loading = false;
      state.activities = [];
      state.announcements = [];
      state.results = [];
      state.loadedActivities = false;
      state.loadedAnnouncements = false;
      state.loadedResults = false;
      const first = firstPage(state.session);
      if (!first) {
        state.route = 'login';
        state.resetScroll = true;
        render();
        return;
      }
      state.route = first;
      state.resetScroll = true;
      state.booting = false;
      await loadRoute(first);
    } catch (error) {
      state.loading = false;
      state.loginPassword = '';
      state.loginError = error.message || '登录失败，请稍后重试';
      render();
    }
  }

  async function logout() {
    const token = getToken();
    if (token) {
      try {
        await api('/logout', { method: 'POST', body: {} });
      } catch (error) {
        // 本地会话失效时也允许直接回到登录页。
      }
    }
    clearToLogin('');
  }

  function retry() {
    if (state.route === 'activities') {
      loadActivities();
      return;
    }
    if (state.route === 'results') {
      loadResults();
      return;
    }
    if (state.route === 'announcements') {
      loadAnnouncements();
    }
  }

  function loadingHtml(text) {
    return `
      <div class="p-card p-state">
        <div class="p-loading"><i></i><i></i><i></i></div>
        <span class="p-state-text">${esc(text || '正在加载本地数据')}</span>
      </div>`;
  }

  function errorHtml(icon, title, text) {
    return `
      <div class="p-card p-state">
        <img class="p-state-icon" src="/assets/${icon}" alt="" />
        <span class="p-state-title">${esc(title)}</span>
        <span class="p-state-text">${esc(text)}</span>
        <button type="button" class="p-retry" data-action="retry">重新加载</button>
      </div>`;
  }

  function emptyHtml(icon, title, text) {
    return `
      <div class="p-card p-state">
        <img class="p-state-icon" src="/assets/${icon}" alt="" />
        <span class="p-state-title">${esc(title)}</span>
        <span class="p-state-text">${esc(text)}</span>
      </div>`;
  }

  function navHtml() {
    if (state.route === 'detail') {
      return `
        <header class="p-navbar">
          <button type="button" class="p-back" data-action="back" aria-label="返回">
            <img src="/assets/ChevronLeft-gray.png" alt="" />
          </button>
          <span class="p-nav-title cn">公告详情</span>
        </header>`;
    }
    const tag = state.route === 'login' ? '成员端' : (PAGE_META[state.route] && PAGE_META[state.route].tag) || '公告';
    return `
      <header class="p-navbar">
        <img class="p-brand" src="/assets/mark.png" alt="" />
        <span class="p-nav-title">PIGENT</span>
        <span class="p-tag">${tag}</span>
      </header>`;
  }

  function tabbarHtml() {
    if (!state.session || !state.session.pages.length) return '';
    if (state.route === 'login' || state.route === 'detail') return '';
    const items = state.session.pages
      .filter((id) => PAGE_META[id])
      .map((id) => {
        const active = state.route === id;
        return `
          <button type="button" class="p-tab ${active ? 'active' : ''}" data-route="${id}">
            <img src="${active ? PAGE_META[id].activeIcon : PAGE_META[id].icon}" alt="" />
            <span>${PAGE_META[id].label}</span>
          </button>`;
      })
      .join('');
    return `<nav class="p-tabbar" aria-label="底部导航">${items}</nav>`;
  }

  function accountLineHtml() {
    if (!state.session) return '';
    return `
      <div class="p-account-line">
        <span>${esc(accountLabel(state.session.user))}</span>
        <button type="button" data-action="logout">退出登录</button>
      </div>`;
  }

  function heroHtml(title, subtitle) {
    return `
      <section class="p-card p-hero">
        <img class="p-hero-banner" src="/assets/club.png" alt="" />
        <div class="p-hero-copy">
          <div class="p-hero-kicker"><img src="/assets/mark.png" alt="" /><span>PIGENT</span></div>
          <span class="p-hero-title">${esc(title || '俱乐部助手')}</span>
          <span class="p-hero-sub">${esc(subtitle || '报名、签到与公告，用微信直接进入')}</span>
        </div>
      </section>`;
  }

  function announcementCardHtml(item, index) {
    return `
      <button type="button" class="p-card p-announcement" data-action="open" data-id="${esc(item.id)}">
        <span class="p-date-badge ${index === 0 ? 'hot' : ''}">
          <span class="p-date-month">${esc(item.month)}</span>
          <span class="p-date-day">${esc(item.day)}</span>
        </span>
        <span class="p-announcement-main">
          <span class="p-title-line">
            <span class="p-announcement-title">${esc(item.title)}</span>
            ${index === 0 ? '<span class="p-fresh-tag">最新</span>' : ''}
          </span>
          ${item.excerpt ? `<span class="p-excerpt">${esc(item.excerpt)}</span>` : ''}
          <span class="p-announcement-foot">
            <span class="p-announcement-author">${esc(item.author)}</span>
            <span class="p-foot-dot">·</span>
            <span>${esc(item.dateLabel)}</span>
            <span class="p-push"></span>
            <span class="p-read-link">阅读</span>
            <img class="p-chevron" src="/assets/ChevronRight-gray.png" alt="" />
          </span>
        </span>
      </button>`;
  }

  function announcementsBody() {
    if (state.loading) {
      return heroHtml('俱乐部公告', '活动、公告与结果，一站查看') +
        '<div class="p-section-head"><span class="p-section-title">最新公告</span><span class="p-section-note">加载中</span></div>' +
        loadingHtml();
    }
    if (state.error) {
      return heroHtml('俱乐部公告', '活动、公告与结果，一站查看') +
        '<div class="p-section-head"><span class="p-section-title">最新公告</span><span class="p-section-note">加载失败</span></div>' +
        errorHtml('Bell-mint.png', '暂时无法加载公告', state.error);
    }
    const list = state.announcements.length
      ? '<div class="p-list">' + state.announcements.map(announcementCardHtml).join('') + '</div>'
      : emptyHtml('Bell-mint.png', '还没有公告', '管理员发布公告后，会显示在这里。');
    return [
      heroHtml('俱乐部公告', '活动、公告与结果，一站查看'),
      '<div class="p-section-head">',
      '  <span class="p-section-title">最新公告</span>',
      '  <span class="p-section-note">共 ' + state.announcements.length + ' 条</span>',
      '</div>',
      list,
      '<span class="p-caption">内容由 Web 管理后台维护 · 仅展示已发布公告</span>',
      accountLineHtml()
    ].join('');
  }

  function detailBody() {
    const item = state.announcements.find((row) => row.id === state.id);
    if (state.loading) return loadingHtml('正在打开公告');
    if (!item) return errorHtml('Bell-mint.png', '无法打开这条公告', '公告不存在、已被撤回，或尚未加载完成。');
    return [
      '<article class="p-card p-article">',
      '  <div class="p-article-top">',
      '    <span class="p-date-badge hot">',
      '      <span class="p-date-month">' + esc(item.month) + '</span>',
      '      <span class="p-date-day">' + esc(item.day) + '</span>',
      '    </span>',
      '    <span>',
      '      <span class="p-article-kicker">俱乐部公告</span>',
      '      <span class="p-article-meta">' + esc(item.author) + ' · ' + esc(fullDate(item.publishedAt)) + '</span>',
      '    </span>',
      '  </div>',
      '  <span class="p-article-title ' + (item.body ? '' : 'single') + '">' + esc(item.title) + '</span>',
      item.body ? '  <div class="p-article-divider"></div>' : '',
      item.body ? '  <span class="p-article-body">' + esc(item.body) + '</span>' : '',
      '  <div class="p-article-footer">',
      '    <img src="/assets/mark.png" alt="" />',
      '    <span>PIGENT · 内容由 Web 管理后台维护</span>',
      '  </div>',
      '</article>',
      '<span class="p-caption">小程序仅展示，不支持发布或修改</span>'
    ].join('');
  }

  function summaryHtml() {
    const winnerCount = state.results.reduce((total, row) => total + row.winners.length, 0);
    return `
      <section class="p-summary">
        <span class="p-ring one"></span><span class="p-ring two"></span>
        <div class="p-summary-kicker"><img src="/assets/Feather-mint.png" alt="" /><span>RESULT BOARD</span></div>
        <span class="p-summary-title">活动结果公示</span>
        <div class="p-summary-stats">
          <span class="p-stat"><b class="p-stat-number">${state.loading ? '—' : state.results.length}</b><span class="p-stat-label">场公示</span></span>
          <span class="p-stat-divider"></span>
          <span class="p-stat"><b class="p-stat-number">${state.loading ? '—' : winnerCount}</b><span class="p-stat-label">位成员</span></span>
        </div>
        <span class="p-summary-note">抽取与登记均在 Web 管理端完成，本页只展示最终名单。</span>
      </section>`;
  }

  function resultCardHtml(item) {
    const chips = item.winners.map((winner) =>
      '<span class="p-winner-chip"><img src="/assets/Crown-orange.png" alt="" /><span>' + esc(winner) + '</span></span>'
    ).join('');
    return `
      <article class="p-card p-result">
        <div class="p-result-head">
          <span class="p-trophy-tile"><img src="/assets/Trophy-orange.png" alt="" /></span>
          <span class="p-result-heading">
            <span class="p-result-title">${esc(item.title)}</span>
            <span class="p-result-date">公示于 ${esc(item.dateLabel)}</span>
          </span>
          <span class="p-status-pill">已公示</span>
        </div>
        <div class="p-prize-row"><span class="p-field-label">奖品</span><span class="p-prize-text">${esc(item.prize || '—')}</span></div>
        <div class="p-winner-box">
          <div class="p-winner-head"><span class="p-field-label">名单</span><span class="p-winner-count">${item.winners.length} 位</span></div>
          <div class="p-winner-chips">${chips}</div>
        </div>
        ${item.note ? `<div class="p-note">${esc(item.note)}</div>` : ''}
      </article>`;
  }

  function resultsBody() {
    if (state.loading) {
      return summaryHtml() +
        '<div class="p-section-head"><span class="p-section-title">最新结果</span><span class="p-section-note">加载中</span></div>' +
        loadingHtml('正在读取已公示名单');
    }
    if (state.error) {
      return summaryHtml() +
        '<div class="p-section-head"><span class="p-section-title">最新结果</span><span class="p-section-note">加载失败</span></div>' +
        errorHtml('Trophy-mint.png', '暂时无法加载名单', state.error);
    }
    const list = state.results.length
      ? '<div class="p-list">' + state.results.map(resultCardHtml).join('') + '</div>'
      : emptyHtml('Trophy-mint.png', '还没有公示结果', '管理端发布结果后，会显示在这里。');
    return [
      summaryHtml(),
      '<div class="p-section-head">',
      '  <span class="p-section-title">最新结果</span>',
      '  <span class="p-section-note">共 ' + state.results.length + ' 场</span>',
      '</div>',
      list,
      '<span class="p-caption">结果由 Web 管理后台录入 · 小程序不参与抽取</span>',
      accountLineHtml()
    ].join('');
  }

  function activitySummaryHtml() {
    const today = todayText();
    const todayCount = state.activities.filter((row) => row.date === today).length;
    const signedCount = state.activities.filter((row) => row.rolled || row.checkedIn).length;
    return `
      <section class="p-summary p-activity-summary">
        <span class="p-ring one"></span><span class="p-ring two"></span>
        <div class="p-summary-kicker"><img src="/assets/Feather-mint.png" alt="" /><span>ACTIVITY DESK</span></div>
        <span class="p-summary-title">我的活动</span>
        <div class="p-summary-stats">
          <span class="p-stat"><b class="p-stat-number">${state.loading ? '—' : todayCount}</b><span class="p-stat-label">今日场次</span></span>
          <span class="p-stat-divider"></span>
          <span class="p-stat"><b class="p-stat-number">${state.loading ? '—' : signedCount}</b><span class="p-stat-label">已报名/签到</span></span>
        </div>
        <span class="p-summary-note">开场前可报名或取消；开场后可直接签到。结果会同步到 Web 管理端。</span>
      </section>`;
  }

  function activityCardHtml(item) {
    const action = item.action
      ? `<button type="button" class="p-activity-action p-action-${item.action}" data-action="activity"
           data-id="${esc(item.id)}" data-op="${item.action}" ${state.actingId === item.id ? 'disabled' : ''}>
           ${state.actingId === item.id ? '处理中…' : esc(item.actionLabel)}
         </button>`
      : '';
    return `
      <article class="p-card p-activity ${item.checkedIn ? 'done' : ''}">
        <div class="p-activity-head">
          <span class="p-activity-date ${item.isToday ? 'today' : ''}">
            <span class="p-activity-month">${esc(item.month)}</span>
            <span class="p-activity-day">${esc(item.day)}</span>
          </span>
          <span class="p-activity-heading">
            <span class="p-activity-title-row">
              <span class="p-activity-title">${esc(item.activity)}</span>
              <span class="p-activity-status tone-${esc(item.tone)}">${esc(item.statusLabel)}</span>
            </span>
            <span class="p-activity-meta">
              <img src="/assets/Clock3-gray.png" alt="" />
              <span>${esc(item.startTime || '时间待定')}</span>
              <span>·</span>
              <span>${item.isToday ? '今天' : esc(item.dateLabel)}</span>
            </span>
          </span>
        </div>
        <div class="p-activity-foot">
          <span class="p-activity-hint">${esc(item.hint)}</span>
          ${action}
        </div>
      </article>`;
  }

  function activitiesBody() {
    if (state.loading) {
      return activitySummaryHtml() +
        '<div class="p-section-head"><span class="p-section-title">今日活动</span><span class="p-section-note">加载中</span></div>' +
        loadingHtml('正在读取活动安排');
    }
    if (state.error) {
      return activitySummaryHtml() +
        '<div class="p-section-head"><span class="p-section-title">今日活动</span><span class="p-section-note">加载失败</span></div>' +
        errorHtml('CalendarDays-blue.png', '暂时无法加载活动', state.error);
    }
    const today = todayText();
    const todays = state.activities.filter((row) => row.date === today);
    const upcoming = state.activities.filter((row) => row.date !== today);
    const section = (title, rows) => rows.length
      ? '<div class="p-section-head"><span class="p-section-title">' + title + '</span><span class="p-section-note">' + rows.length + ' 场</span></div>' +
        '<div class="p-list">' + rows.map(activityCardHtml).join('') + '</div>'
      : '';
    const content = state.activities.length
      ? section('今日活动', todays) + section('即将开始', upcoming)
      : emptyHtml('CalendarDays-blue.png', '暂时没有活动安排', '管理员在 Web 发布活动或配置运营日程后，会显示在这里。');
    return [
      activitySummaryHtml(),
      content,
      '<span class="p-caption">活动安排由 Web 管理端维护 · 报名和签到实时同步</span>',
      accountLineHtml()
    ].join('');
  }

  function noAccessHtml() {
    return `
      <div class="p-card p-state">
        <img class="p-state-icon" src="/assets/Bell-mint.png" alt="" />
        <span class="p-state-title">当前账号暂无可用页面</span>
        <span class="p-state-text">${esc(accountLabel(state.session && state.session.user))}</span>
        <span class="p-state-text">请联系管理员在 Web 权限设置中开启活动、公告或名单访问权限。</span>
        <button type="button" class="p-retry" data-action="logout">切换账号</button>
      </div>`;
  }

  function loginBody() {
    if (state.booting) {
      return heroHtml('俱乐部助手', '报名、签到与公告，用微信直接进入') + loadingHtml('正在确认登录状态');
    }
    if (state.session && !state.session.pages.length) {
      return heroHtml('俱乐部助手', '报名、签到与公告，用微信直接进入') + noAccessHtml();
    }
    const demos = state.demoAccounts.map((account) => `
      <button type="button" class="p-demo-item" data-action="demo-login"
        data-username="${esc(account.username)}" data-password="${esc(account.password)}">
        <span>
          <b>${esc(account.displayName)}</b>
          <small>${esc(account.username)} · ${esc(account.hint || '')}</small>
        </span>
        <em>以此身份登录</em>
      </button>`).join('');
    const error = state.loginError
      ? `<div class="p-login-error">${esc(state.loginError)}</div>`
      : '';
    return [
      heroHtml('俱乐部助手', '报名、签到与公告，用微信直接进入'),
      '<section class="p-card p-login-card">',
      '  <span class="p-login-title">本地演示登录</span>',
      '  <span class="p-login-sub">浏览器预览无法调用微信登录，使用演示账号模拟绑定后的权限菜单</span>',
      '  <form id="loginForm" autocomplete="off">',
      '    <label class="p-field"><span>账号</span><input id="login-username" maxlength="64" placeholder="请输入俱乐部账号" value="' + esc(state.loginUsername) + '" /></label>',
      '    <label class="p-field"><span>密码</span><input id="login-password" maxlength="128" type="password" placeholder="请输入密码" value="' + esc(state.loginPassword) + '" /></label>',
      error,
      '    <button type="submit" class="p-login-button" ' + (state.loading ? 'disabled' : '') + '>' + (state.loading ? '登录中…' : '登录') + '</button>',
      '  </form>',
      '  <span class="p-login-note">正式小程序首次进入绑定俱乐部账号，之后微信自动登录</span>',
      '</section>',
      '<section class="p-card p-demo-card">',
      '  <span class="p-demo-title">演示账号</span>',
      '  <span class="p-demo-copy">密码均为 pigent-demo。管理员/管理：活动+公告+名单；成员：活动+公告；访客：仅公告。</span>',
      '  <div class="p-demo-list">' + demos + '</div>',
      '</section>',
      '<span class="p-caption">本地演示模式 · 正式小程序使用微信 OpenID 自动登录</span>'
    ].join('');
  }

  function syncSide() {
    const pages = state.session && Array.isArray(state.session.pages) ? state.session.pages : [];
    const visible = Boolean(state.session) && state.route !== 'login';
    sideButtons.forEach((button) => {
      const allowed = visible && pages.includes(button.dataset.route);
      button.hidden = !allowed;
      button.classList.toggle('active', allowed && button.dataset.route === state.route);
    });
    if (sessionCard) {
      const show = visible && pages.length > 0;
      sessionCard.hidden = !show;
      if (show) sessionNameEl.textContent = accountLabel(state.session.user);
    }
  }

  function render() {
    let body = '';
    if (state.route === 'login') {
      body = loginBody();
    } else if (state.route === 'activities') {
      body = activitiesBody();
    } else if (state.route === 'results') {
      body = resultsBody();
    } else if (state.route === 'detail') {
      body = detailBody();
    } else {
      body = announcementsBody();
    }
    app.innerHTML = navHtml() + '<div class="p-scroll">' + body + '</div>' + tabbarHtml();
    syncSide();
    if (state.resetScroll) {
      const scroller = app.querySelector('.p-scroll');
      if (scroller) scroller.scrollTop = 0;
      state.resetScroll = false;
    }
  }

  app.addEventListener('click', (event) => {
    const target = event.target.closest('[data-route], [data-action]');
    if (!target) return;
    if (target.dataset.route) {
      switchRoute(target.dataset.route);
      return;
    }
    if (target.dataset.action === 'open') {
      openAnnouncement(target.dataset.id);
    } else if (target.dataset.action === 'back') {
      switchRoute('announcements');
    } else if (target.dataset.action === 'retry') {
      retry();
    } else if (target.dataset.action === 'logout') {
      logout();
    } else if (target.dataset.action === 'demo-login') {
      loginAs(target.dataset.username, target.dataset.password);
    } else if (target.dataset.action === 'activity') {
      actActivity(target.dataset.id, target.dataset.op);
    }
  });

  app.addEventListener('submit', (event) => {
    if (!event.target || event.target.id !== 'loginForm') return;
    event.preventDefault();
    const usernameEl = document.getElementById('login-username');
    const passwordEl = document.getElementById('login-password');
    loginAs(
      usernameEl ? usernameEl.value.trim() : '',
      passwordEl ? passwordEl.value : ''
    );
  });

  logoutButton.addEventListener('click', logout);

  sideButtons.forEach((button) => {
    button.addEventListener('click', () => switchRoute(button.dataset.route));
  });

  function fitPhone() {
    document.documentElement.style.setProperty(
      '--fit',
      String(Math.max(0.73, Math.min(1, (window.innerHeight - 30) / 842)))
    );
  }

  async function boot() {
    fitPhone();
    window.addEventListener('resize', fitPhone);
    render();
    try {
      const data = await fetch('/api/miniapp/demo-accounts', { cache: 'no-store' }).then((response) => response.json());
      state.demoAccounts = Array.isArray(data.rows) ? data.rows : [];
    } catch (error) {
      state.demoAccounts = [];
    }

    const token = getToken();
    if (token) {
      try {
        const data = await api('/session');
        state.session = { user: data.user, pages: Array.isArray(data.pages) ? data.pages : [] };
        const first = firstPage(state.session);
        if (first) {
          state.booting = false;
          state.route = first;
          await loadRoute(first);
          return;
        }
      } catch (error) {
        setToken('');
      }
    }
    state.booting = false;
    state.route = 'login';
    render();
  }

  boot();
})();
