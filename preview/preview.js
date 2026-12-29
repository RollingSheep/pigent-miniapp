(function () {
  const app = document.getElementById('app');
  const state = {
    route: 'announcements',
    id: '',
    announcements: [],
    results: [],
    loadedAnnouncements: false,
    loadedResults: false,
    loading: true,
    error: '',
    resetScroll: true
  };

  const sideButtons = Array.from(document.querySelectorAll('.paths [data-route]'));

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

  async function api(path) {
    const response = await fetch('/api/miniapp' + path, { cache: 'no-store' });
    let data = {};
    try {
      data = await response.json();
    } catch (error) {
      data = {};
    }
    if (!response.ok) {
      throw new Error(data.error || '请求失败（' + response.status + '）');
    }
    return data;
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
      state.error = error.message || '公告加载失败';
    } finally {
      state.loading = false;
      render();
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
      state.error = error.message || '名单加载失败';
    } finally {
      state.loading = false;
      render();
    }
  }

  function syncSideButtons() {
    const activeRoute = state.route === 'detail' ? 'announcements' : state.route;
    sideButtons.forEach((button) => {
      button.classList.toggle('active', button.dataset.route === activeRoute);
    });
  }

  function switchRoute(route) {
    const next = route === 'results' ? 'results' : 'announcements';
    state.route = next;
    state.id = '';
    state.error = '';
    state.resetScroll = true;
    const loaded = next === 'results' ? state.loadedResults : state.loadedAnnouncements;
    state.loading = !loaded;
    render();
    if (next === 'results' && !state.loadedResults) {
      loadResults();
    } else if (next === 'announcements' && !state.loadedAnnouncements) {
      loadAnnouncements();
    }
  }

  function openAnnouncement(id) {
    state.route = 'detail';
    state.id = String(id || '');
    state.error = '';
    state.resetScroll = true;
    render();
  }

  function retry() {
    if (state.route === 'results') {
      loadResults();
      return;
    }
    if (state.route === 'detail') {
      state.route = 'announcements';
      state.error = '';
    }
    loadAnnouncements();
  }

  function navHtml() {
    if (state.route === 'detail') {
      return [
        '<header class="p-navbar">',
        '  <button type="button" class="p-back" data-action="back" aria-label="返回">',
        '    <img src="/assets/ChevronLeft-gray.png" alt="" />',
        '  </button>',
        '  <span class="p-nav-title cn">公告详情</span>',
        '</header>'
      ].join('');
    }
    const tag = state.route === 'results' ? '名单' : '公告';
    return [
      '<header class="p-navbar">',
      '  <img class="p-brand" src="/assets/mark.png" alt="" />',
      '  <span class="p-nav-title">PIGENT</span>',
      '  <span class="p-tag">' + tag + '</span>',
      '</header>'
    ].join('');
  }

  function tabbarHtml() {
    if (state.route === 'detail') return '';
    const active = state.route;
    return [
      '<nav class="p-tabbar" aria-label="底部导航">',
      '  <button type="button" class="p-tab ' + (active === 'announcements' ? 'active' : '') + '" data-route="announcements">',
      '    <img src="/assets/tab-announcements' + (active === 'announcements' ? '-active' : '') + '.png" alt="" />',
      '    <span>公告</span>',
      '  </button>',
      '  <button type="button" class="p-tab ' + (active === 'results' ? 'active' : '') + '" data-route="results">',
      '    <img src="/assets/tab-results' + (active === 'results' ? '-active' : '') + '.png" alt="" />',
      '    <span>名单</span>',
      '  </button>',
      '</nav>'
    ].join('');
  }

  function loadingHtml() {
    return [
      '<div class="p-card p-state">',
      '  <div class="p-loading"><i></i><i></i><i></i></div>',
      '  <span class="p-state-text">正在加载本地数据</span>',
      '</div>'
    ].join('');
  }

  function errorHtml(icon, title, text) {
    return [
      '<div class="p-card p-state">',
      '  <img class="p-state-icon" src="/assets/' + icon + '" alt="" />',
      '  <span class="p-state-title">' + esc(title) + '</span>',
      '  <span class="p-state-text">' + esc(text) + '</span>',
      '  <button type="button" class="p-retry" data-action="retry">重新加载</button>',
      '</div>'
    ].join('');
  }

  function emptyHtml(icon, title, text) {
    return [
      '<div class="p-card p-state">',
      '  <img class="p-state-icon" src="/assets/' + icon + '" alt="" />',
      '  <span class="p-state-title">' + esc(title) + '</span>',
      '  <span class="p-state-text">' + esc(text) + '</span>',
      '</div>'
    ].join('');
  }

  function heroHtml() {
    return [
      '<section class="p-card p-hero">',
      '  <img class="p-hero-banner" src="/assets/club.png" alt="" />',
      '  <div class="p-hero-copy">',
      '    <div class="p-hero-kicker"><img src="/assets/mark.png" alt="" /><span>PIGENT</span></div>',
      '    <span class="p-hero-title">俱乐部公告</span>',
      '    <span class="p-hero-sub">公告与活动结果，一站查看</span>',
      '  </div>',
      '</section>'
    ].join('');
  }

  function announcementCardHtml(item, index) {
    return [
      '<button type="button" class="p-card p-announcement" data-action="open" data-id="' + esc(item.id) + '">',
      '  <span class="p-date-badge ' + (index === 0 ? 'hot' : '') + '">',
      '    <span class="p-date-month">' + esc(item.month) + '</span>',
      '    <span class="p-date-day">' + esc(item.day) + '</span>',
      '  </span>',
      '  <span class="p-announcement-main">',
      '    <span class="p-title-line">',
      '      <span class="p-announcement-title">' + esc(item.title) + '</span>',
      index === 0 ? '      <span class="p-fresh-tag">最新</span>' : '',
      '    </span>',
      item.excerpt ? '    <span class="p-excerpt">' + esc(item.excerpt) + '</span>' : '',
      '    <span class="p-announcement-foot">',
      '      <span class="p-announcement-author">' + esc(item.author) + '</span>',
      '      <span class="p-foot-dot">·</span>',
      '      <span>' + esc(item.dateLabel) + '</span>',
      '      <span class="p-push"></span>',
      '      <span class="p-read-link">阅读</span>',
      '      <img class="p-chevron" src="/assets/ChevronRight-gray.png" alt="" />',
      '    </span>',
      '  </span>',
      '</button>'
    ].join('');
  }

  function announcementsBody() {
    if (state.loading) return heroHtml() + '<div class="p-section-head"><span class="p-section-title">最新公告</span><span class="p-section-note">加载中</span></div>' + loadingHtml();
    if (state.error) return heroHtml() + '<div class="p-section-head"><span class="p-section-title">最新公告</span><span class="p-section-note">加载失败</span></div>' + errorHtml('Bell-mint.png', '暂时无法加载公告', state.error);
    const list = state.announcements.length
      ? '<div class="p-list">' + state.announcements.map(announcementCardHtml).join('') + '</div>'
      : emptyHtml('Bell-mint.png', '还没有公告', '管理员发布公告后，会显示在这里。');
    return [
      heroHtml(),
      '<div class="p-section-head">',
      '  <span class="p-section-title">最新公告</span>',
      '  <span class="p-section-note">共 ' + state.announcements.length + ' 条</span>',
      '</div>',
      list,
      '<span class="p-caption">内容由 Web 管理后台维护 · 仅展示已发布公告</span>'
    ].join('');
  }

  function detailBody() {
    const item = state.announcements.find((row) => row.id === state.id);
    if (state.loading) return loadingHtml();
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
    return [
      '<section class="p-summary">',
      '  <span class="p-ring one"></span><span class="p-ring two"></span>',
      '  <div class="p-summary-kicker"><img src="/assets/Feather-mint.png" alt="" /><span>RESULT BOARD</span></div>',
      '  <span class="p-summary-title">活动结果公示</span>',
      '  <div class="p-summary-stats">',
      '    <span class="p-stat"><b class="p-stat-number">' + (state.loading ? '—' : state.results.length) + '</b><span class="p-stat-label">场公示</span></span>',
      '    <span class="p-stat-divider"></span>',
      '    <span class="p-stat"><b class="p-stat-number">' + (state.loading ? '—' : winnerCount) + '</b><span class="p-stat-label">位成员</span></span>',
      '  </div>',
      '  <span class="p-summary-note">抽取与登记均在 Web 管理端完成，本页只展示最终名单。</span>',
      '</section>'
    ].join('');
  }

  function resultCardHtml(item) {
    const chips = item.winners.map((winner) =>
      '<span class="p-winner-chip"><img src="/assets/Crown-orange.png" alt="" /><span>' + esc(winner) + '</span></span>'
    ).join('');
    return [
      '<article class="p-card p-result">',
      '  <div class="p-result-head">',
      '    <span class="p-trophy-tile"><img src="/assets/Trophy-orange.png" alt="" /></span>',
      '    <span class="p-result-heading">',
      '      <span class="p-result-title">' + esc(item.title) + '</span>',
      '      <span class="p-result-date">公示于 ' + esc(item.dateLabel) + '</span>',
      '    </span>',
      '    <span class="p-status-pill">已公示</span>',
      '  </div>',
      '  <div class="p-prize-row"><span class="p-field-label">奖品</span><span class="p-prize-text">' + esc(item.prize || '—') + '</span></div>',
      '  <div class="p-winner-box">',
      '    <div class="p-winner-head"><span class="p-field-label">名单</span><span class="p-winner-count">' + item.winners.length + ' 位</span></div>',
      '    <div class="p-winner-chips">' + chips + '</div>',
      '  </div>',
      item.note ? '  <div class="p-note">' + esc(item.note) + '</div>' : '',
      '</article>'
    ].join('');
  }

  function resultsBody() {
    if (state.loading) return summaryHtml() + '<div class="p-section-head"><span class="p-section-title">最新结果</span><span class="p-section-note">加载中</span></div>' + loadingHtml();
    if (state.error) return summaryHtml() + '<div class="p-section-head"><span class="p-section-title">最新结果</span><span class="p-section-note">加载失败</span></div>' + errorHtml('Trophy-mint.png', '暂时无法加载名单', state.error);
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
      '<span class="p-caption">结果由 Web 管理后台录入 · 小程序不参与抽取</span>'
    ].join('');
  }

  function render() {
    let body = '';
    if (state.route === 'results') {
      body = resultsBody();
    } else if (state.route === 'detail') {
      body = detailBody();
    } else {
      body = announcementsBody();
    }
    app.innerHTML = navHtml() + '<div class="p-scroll">' + body + '</div>' + tabbarHtml();
    syncSideButtons();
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
    }
  });

  sideButtons.forEach((button) => {
    button.addEventListener('click', () => switchRoute(button.dataset.route));
  });

  function fitPhone() {
    document.documentElement.style.setProperty(
      '--fit',
      String(Math.max(0.73, Math.min(1, (window.innerHeight - 30) / 842)))
    );
  }
  fitPhone();
  window.addEventListener('resize', fitPhone);

  const requested = new URLSearchParams(window.location.search).get('page');
  switchRoute(requested === 'results' ? 'results' : 'announcements');
})();
