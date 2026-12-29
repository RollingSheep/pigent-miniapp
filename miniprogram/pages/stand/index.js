const api = require('../../services/api.js');
const themeUtil = require('../../utils/theme.js');
const radar = require('../../utils/stand-radar.js');

const RADAR_CANVAS_ID = '#standRadar';
const RADAR_MAX_DPR = 3;
/** 微信 Canvas 2D 文档给出的单边缓冲区上限，超限时降 DPR 而不是让画布空白。 */
const RADAR_MAX_CANVAS_SIDE = 1365;

/** 与 Web 替身面板 STAND_AXES 保持一致。 */
const STAND_AXES = [
  { key: 'destructive', label: '破坏力' },
  { key: 'speed', label: '速度' },
  { key: 'range', label: '射程' },
  { key: 'durability', label: '持久力' },
  { key: 'precision', label: '精密性' },
  { key: 'growth', label: '成长性' }
];

/** 没有分数时按等级回退：与 Web 面板 A–E 的基值（5/4/3/2/1）一致。 */
const GRADE_PERCENT = { A: 100, B: 80, C: 60, D: 40, E: 20 };

/** 雷达图画布配色；与 prototype.wxss 的亮/暗色板保持一致（canvas 内不能直接用 CSS 变量）。 */
const RADAR_PALETTES = {
  light: {
    plate: 'rgba(8, 111, 105, 0.035)',
    grid: 'rgba(32, 57, 75, 0.13)',
    gridStrong: 'rgba(32, 57, 75, 0.26)',
    fillTop: 'rgba(8, 111, 105, 0.30)',
    fillBottom: 'rgba(8, 111, 105, 0.10)',
    stroke: '#086f69',
    dotHalo: '#fafdfe',
    dotCore: '#086f69',
    ink: '#20394b',
    sub: '#607686',
    teal: '#086f69'
  },
  dark: {
    plate: 'rgba(128, 222, 203, 0.05)',
    grid: 'rgba(228, 237, 242, 0.14)',
    gridStrong: 'rgba(228, 237, 242, 0.26)',
    fillTop: 'rgba(128, 222, 203, 0.30)',
    fillBottom: 'rgba(128, 222, 203, 0.09)',
    stroke: '#80decb',
    dotHalo: '#2a3c4d',
    dotCore: '#80decb',
    ink: '#e4edf2',
    sub: '#b1c3ce',
    teal: '#80decb'
  }
};

function pad(value) {
  return String(value).padStart(2, '0');
}

/** 统一显示为 YYYY-MM-DD HH:mm；无时区的后端时间串保持原值，带时区的换算为北京时间。 */
function timeLabel(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const plain = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(text);
  if (plain && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(text)) {
    return plain[1] + '-' + plain[2] + '-' + plain[3] + ' ' + plain[4] + ':' + plain[5];
  }
  const ms = /^\d{10}$/.test(text)
    ? Number(text) * 1000
    : (/^\d{13}$/.test(text) ? Number(text) : Date.parse(text));
  if (!Number.isFinite(ms)) return text;
  return new Date(ms + 8 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ');
}

function clampPercent(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(100, Math.round(number)));
}

function buildAxes(stand) {
  const scores = stand && stand.scores && typeof stand.scores === 'object' ? stand.scores : {};
  return STAND_AXES.map((axis) => {
    const rawGrade = stand ? stand[axis.key] : '';
    const grade = rawGrade === null || rawGrade === undefined ? '' : String(rawGrade).trim().toUpperCase();
    const knownGrade = Object.prototype.hasOwnProperty.call(GRADE_PERCENT, grade);
    const rawScore = scores[axis.key];
    const hasScore = rawScore !== null
      && rawScore !== undefined
      && rawScore !== ''
      && Number.isFinite(Number(rawScore));
    return {
      key: axis.key,
      label: axis.label,
      grade: grade || '—',
      hasScore,
      scoreText: hasScore ? String(Math.round(Number(rawScore))) : '',
      percent: hasScore ? clampPercent(rawScore) : (knownGrade ? GRADE_PERCENT[grade] : 0)
    };
  });
}

/** 没有具体分数时给出温和提示：说明等级回退或数据缺失。 */
function buildRadarNote(axes) {
  const list = Array.isArray(axes) ? axes : [];
  if (!list.length) return '';
  const scored = list.filter((axis) => axis && axis.hasScore).length;
  if (scored === list.length) return '';
  const fallback = list.some((axis) => axis && !axis.hasScore && axis.percent > 0);
  if (scored === 0) {
    return fallback ? '暂无具体分数，当前按等级回退展示' : '暂无评分数据';
  }
  return fallback ? '部分维度暂无分数，按等级回退展示' : '部分维度暂无评分数据';
}

/** 对齐 Web paintStand 实际读取的字段：stand、quote、comment、battles、at、各轴等级与 scores。 */
function standView(payload) {
  const data = payload || {};
  const stand = data.stand && typeof data.stand === 'object' ? data.stand : null;
  const axes = stand ? buildAxes(stand) : [];
  return {
    memberId: data.memberId ? String(data.memberId) : '',
    name: String(data.name || ''),
    path: String(data.path || ''),
    hasStand: Boolean(stand),
    stand,
    standName: stand && stand.stand ? String(stand.stand) : '',
    quote: stand && stand.quote ? String(stand.quote) : '',
    comment: stand && stand.comment ? String(stand.comment) : '',
    battlesText: stand && stand.battles ? String(stand.battles) + ' 场战绩' : '',
    standTimeText: stand ? timeLabel(stand.at) : '',
    axes,
    radarAriaLabel: stand ? radar.describeAxes(axes) : '',
    radarNote: stand ? buildRadarNote(axes) : ''
  };
}

function getPixelRatio() {
  try {
    if (typeof wx === 'undefined' || !wx) return 1;
    let info = null;
    if (typeof wx.getWindowInfo === 'function') info = wx.getWindowInfo();
    else if (typeof wx.getSystemInfoSync === 'function') info = wx.getSystemInfoSync();
    const ratio = info ? Number(info.pixelRatio) : 1;
    if (!Number.isFinite(ratio) || ratio <= 0) return 1;
    return Math.min(Math.max(ratio, 1), RADAR_MAX_DPR);
  } catch (error) {
    return 1;
  }
}

/** 把纯几何工具给出的字号/排版尺寸转成 canvas 字体与度量。 */
function radarTypography(width) {
  const type = radar.typographyForWidth(width);
  return {
    scale: type.scale,
    nameFont: '600 ' + type.nameSize + 'px "PingFang SC", "Microsoft YaHei", sans-serif',
    scoreFont: type.scoreSize + 'px "PingFang SC", "Microsoft YaHei", sans-serif',
    gradeFont: '700 ' + type.gradeSize + 'px Arial, "PingFang SC", sans-serif',
    hintFont: type.hintSize + 'px "PingFang SC", "Microsoft YaHei", sans-serif',
    metrics: type.metrics
  };
}

/** 标签第二行：有分数读“63 分”，有等级读等级，两者都有时用“·”连接。 */
function radarMetaSegments(axis, typo) {
  const item = axis || {};
  const rawGrade = item.grade === null || item.grade === undefined ? '' : String(item.grade).trim();
  const hasGrade = Boolean(rawGrade) && rawGrade !== '—';
  const segments = [];
  if (item.hasScore) {
    const scoreText = item.scoreText === null || item.scoreText === undefined || item.scoreText === ''
      ? String(Math.round(Number(item.percent) || 0))
      : String(item.scoreText);
    segments.push({ text: scoreText + ' 分', font: typo.scoreFont, color: 'sub' });
  }
  if (item.hasScore && hasGrade) {
    segments.push({ text: ' · ', font: typo.scoreFont, color: 'sub' });
  }
  if (hasGrade) {
    segments.push({ text: rawGrade, font: typo.gradeFont, color: 'teal' });
  }
  if (!segments.length) {
    segments.push({ text: '—', font: typo.scoreFont, color: 'sub' });
  }
  return segments;
}

function measureTextWidth(ctx, text) {
  if (typeof ctx.measureText !== 'function') return 0;
  const metrics = ctx.measureText(text);
  const width = metrics && Number(metrics.width);
  return Number.isFinite(width) ? width : 0;
}

/** 用实际字体测量每个标签两行文字的宽度，供布局收缩半径、避免出界。 */
function measureRadarLabels(ctx, axes, typo) {
  const widths = [];
  for (let i = 0; i < radar.AXIS_COUNT; i += 1) {
    const axis = (axes && axes[i]) || {};
    const label = axis.label ? String(axis.label) : '';
    ctx.font = typo.nameFont;
    const name = label ? measureTextWidth(ctx, label) : 0;
    let meta = 0;
    const segments = radarMetaSegments(axis, typo);
    for (let s = 0; s < segments.length; s += 1) {
      ctx.font = segments[s].font;
      meta += measureTextWidth(ctx, segments[s].text);
    }
    widths.push({ name, meta });
  }
  return widths;
}

function tracePolygon(ctx, points) {
  if (!points || !points.length) return false;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  return true;
}

function drawVertexDot(ctx, point, palette, scale) {
  const halo = 5.2 * scale;
  ctx.beginPath();
  ctx.arc(point.x, point.y, halo, 0, Math.PI * 2);
  ctx.fillStyle = palette.dotHalo;
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, 1.8 * scale);
  ctx.strokeStyle = palette.stroke;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(point.x, point.y, 2.6 * scale, 0, Math.PI * 2);
  ctx.fillStyle = palette.dotCore;
  ctx.fill();
}

/**
 * 用 canvas 2D API 绘制六维雷达图：
 * 六边形网格（4 环）+ 辐条 + 半透明青色填充多边形 + 描边 + 顶点圆点 + 六组标签。
 * 每次绘制都按 devicePixelRatio 重设缓冲区，坐标均使用 CSS 像素。
 */
function drawStandRadar(canvas, ctx, options) {
  const opts = options || {};
  const width = Number(opts.width);
  const height = Number(opts.height);
  if (!canvas || !ctx || !(width > 0) || !(height > 0)) return null;

  const axes = Array.isArray(opts.axes) ? opts.axes : [];
  const palette = RADAR_PALETTES[opts.theme === 'dark' ? 'dark' : 'light'];
  const dpr = Math.min(getPixelRatio(), RADAR_MAX_CANVAS_SIDE / Math.max(width, height));

  // 重设画布缓冲区：既清空上一帧，也重置变换矩阵，然后按 DPR 缩放上下文。
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  if (typeof ctx.setTransform === 'function') ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  else if (typeof ctx.scale === 'function') ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, width, height);

  const typo = radarTypography(width);
  const layout = radar.computeRadarLayout({
    width,
    height,
    percents: axes.map((axis) => (axis && axis.percent)),
    labelWidths: measureRadarLabels(ctx, axes, typo),
    metrics: typo.metrics
  });
  const radius = layout.radius;

  // 六边形底板与网格环：内圈细线，最外圈略深。
  const outerRing = layout.rings[layout.rings.length - 1];
  if (outerRing && tracePolygon(ctx, outerRing.points)) {
    ctx.fillStyle = palette.plate;
    ctx.fill();
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (let i = 0; i < layout.rings.length; i += 1) {
    if (!tracePolygon(ctx, layout.rings[i].points)) continue;
    const isOuter = i === layout.rings.length - 1;
    ctx.strokeStyle = isOuter ? palette.gridStrong : palette.grid;
    ctx.lineWidth = isOuter ? 1.2 : 1;
    ctx.stroke();
  }

  // 六根辐条。
  ctx.beginPath();
  for (let i = 0; i < layout.spokes.length; i += 1) {
    ctx.moveTo(layout.cx, layout.cy);
    ctx.lineTo(layout.spokes[i].x, layout.spokes[i].y);
  }
  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  ctx.stroke();

  // 数值多边形：半透明青色纵向渐变填充 + 实色描边；全 0 时不画退化的点。
  const hasShape = layout.percents.some((value) => value > 0);
  if (hasShape && tracePolygon(ctx, layout.polygon)) {
    if (typeof ctx.createLinearGradient === 'function') {
      const gradient = ctx.createLinearGradient(0, layout.cy - radius, 0, layout.cy + radius);
      gradient.addColorStop(0, palette.fillTop);
      gradient.addColorStop(1, palette.fillBottom);
      ctx.fillStyle = gradient;
    } else {
      ctx.fillStyle = palette.fillTop;
    }
    ctx.fill();
    tracePolygon(ctx, layout.polygon);
    ctx.strokeStyle = palette.stroke;
    ctx.lineWidth = Math.max(1.8, 2 * typo.scale);
    ctx.stroke();
  }

  // 顶点圆点；多个 0 分维度会重合在圆心，只画一次。全空数据在圆心给出提示。
  const hasAnyScore = axes.some((axis) => axis && axis.hasScore);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (layout.empty && !hasAnyScore) {
    ctx.font = typo.hintFont;
    ctx.fillStyle = palette.sub;
    ctx.fillText('暂无评分', layout.cx, layout.cy);
  } else {
    const drawn = {};
    for (let i = 0; i < layout.axes.length; i += 1) {
      const point = layout.axes[i].point;
      const key = Math.round(point.x * 2) + ':' + Math.round(point.y * 2);
      if (drawn[key]) continue;
      drawn[key] = true;
      drawVertexDot(ctx, point, palette, typo.scale);
    }
  }

  // 六个标签：第一行维度名（加粗 ink），第二行分数（sub）+ 等级（teal 加粗）。
  for (let i = 0; i < layout.labels.length; i += 1) {
    const label = layout.labels[i];
    const axis = axes[label.index] || {};
    const name = axis.label ? String(axis.label) : '';
    if (name) {
      ctx.font = typo.nameFont;
      ctx.fillStyle = palette.ink;
      ctx.textAlign = label.align;
      ctx.textBaseline = 'middle';
      ctx.fillText(name, label.nameX, label.nameY);
    }
    const segments = radarMetaSegments(axis, typo);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let x = label.metaX;
    for (let s = 0; s < segments.length; s += 1) {
      const segment = segments[s];
      ctx.font = segment.font;
      ctx.fillStyle = segment.color === 'teal' ? palette.teal : palette.sub;
      ctx.fillText(segment.text, x, label.metaY);
      x += measureTextWidth(ctx, segment.text);
    }
  }

  return layout;
}

Page({
  data: {
    theme: '',
    loading: true,
    error: '',
    navTabs: [],
    loaded: false,
    name: '',
    path: '',
    hasStand: false,
    stand: null,
    standName: '',
    quote: '',
    comment: '',
    battlesText: '',
    standTimeText: '',
    axes: [],
    radarAriaLabel: '',
    radarNote: '',
    refreshing: false,
    actionError: ''
  },

  onLoad() {
    this._radarUnloaded = false;
    this._radarSeq = 0;
    this._radarPending = false;
    this.init();
  },

  onReady() {
    // 首屏数据通常晚于 onReady 到达；若缓存已先渲染，这里补画一次。
    if (this.data.hasStand) this.scheduleRadarDraw();
  },

  onUnload() {
    // 页面卸载后让所有在途的节点查询/延时重试失效，避免向已销毁的画布绘制。
    this._radarUnloaded = true;
    this._radarSeq = (this._radarSeq || 0) + 1;
    this._radarPending = false;
    if (this._radarRetryTimer) {
      clearTimeout(this._radarRetryTimer);
      this._radarRetryTimer = null;
    }
  },

  onShow() {
    this.syncTheme();
    if (this.data.hasStand) this.scheduleRadarDraw();
    if (this.session && !this.data.refreshing && !this.loadingStand) {
      // 已有缓存时静默刷新；首次加载/加载失败后仍走完整加载态。
      this.loadStand({ silent: this.data.loaded });
    }
  },

  syncTheme() {
    const value = themeUtil.read();
    const changed = value !== this.data.theme;
    this.setData({ theme: value }, () => {
      if (changed && this.data.hasStand) this.scheduleRadarDraw();
    });
    themeUtil.sync(value);
  },

  /** 合并同一轮事件循环内的多次重绘请求（setData 回调、onShow、主题切换）。 */
  scheduleRadarDraw() {
    if (this._radarUnloaded || this._radarPending) return;
    this._radarPending = true;
    const flush = () => {
      this._radarPending = false;
      if (this._radarUnloaded) return;
      this.drawRadar();
    };
    if (typeof wx !== 'undefined' && wx && typeof wx.nextTick === 'function') wx.nextTick(flush);
    else setTimeout(flush, 0);
  },

  /** 查询 canvas 节点与尺寸，再按当前数据/主题绘制；节点缺失时安静重试后放弃。 */
  drawRadar() {
    if (this._radarUnloaded || !this.data.hasStand) return;
    if (typeof wx === 'undefined' || !wx || typeof wx.createSelectorQuery !== 'function') return;

    const seq = (this._radarSeq || 0) + 1;
    this._radarSeq = seq;
    if (this._radarRetryTimer) {
      clearTimeout(this._radarRetryTimer);
      this._radarRetryTimer = null;
    }

    const queryOnce = (attempt) => {
      if (this._radarUnloaded || this._radarSeq !== seq) return;
      let query = null;
      try {
        query = wx.createSelectorQuery().in(this);
      } catch (error) {
        return;
      }
      if (!query || typeof query.select !== 'function') return;
      query.select(RADAR_CANVAS_ID).fields({ node: true, size: true }).exec((result) => {
        if (this._radarUnloaded || this._radarSeq !== seq) return;
        const target = result && result[0];
        const node = target && target.node;
        const width = target ? Number(target.width) : 0;
        const height = target ? Number(target.height) : 0;
        if (!node || !(width > 0) || !(height > 0)) {
          // 节点尚未挂载或尺寸为 0（例如仍在渲染）：短暂重试，仍缺失则放弃，不抛错。
          if (attempt < 2) {
            this._radarRetryTimer = setTimeout(() => {
              this._radarRetryTimer = null;
              queryOnce(attempt + 1);
            }, 60 + attempt * 60);
          }
          return;
        }
        if (typeof node.getContext !== 'function') return;
        let ctx = null;
        try {
          ctx = node.getContext('2d');
        } catch (error) {
          ctx = null;
        }
        if (!ctx) return;
        try {
          drawStandRadar(node, ctx, {
            width,
            height,
            axes: this.data.axes,
            theme: this.data.theme === 'dark' ? 'dark' : 'light'
          });
        } catch (error) {
          // 画布绘制异常不应影响页面其余功能（加载、重新生成、返回等）。
        }
      });
    };
    queryOnce(0);
  },

  onPullDownRefresh() {
    if (!this.session || this.data.refreshing) {
      wx.stopPullDownRefresh();
      return;
    }
    this.loadStand({ fromPullDown: true });
  },

  init() {
    api.requirePage('dragon').then((session) => {
      if (!session) return;
      this.session = session;
      this.setData({ navTabs: api.sessionTabs(session) });
      this.loadStand();
    });
  },

  onRetry() {
    if (!this.session) {
      this.init();
      return;
    }
    this.loadStand();
  },

  /** 读取缓存（不使用 AI）；返回 Promise 便于外部串联。 */
  loadStand(options) {
    const opts = options || {};
    if (this.loadingStand) {
      if (opts.fromPullDown) wx.stopPullDownRefresh();
      return Promise.resolve();
    }

    const token = (this.standToken || 0) + 1;
    this.standToken = token;
    this.loadingStand = true;

    if (this.data.loaded) {
      this.setData({ error: '' });
    } else {
      this.setData({ loading: true, error: '' });
    }

    return api.getMyStand()
      .then((data) => {
        if (this.standToken !== token) return;
        this.setData(Object.assign({
          loading: false,
          loaded: true,
          error: '',
          actionError: ''
        }, standView(data)), () => {
          this.scheduleRadarDraw();
        });
      })
      .catch((error) => {
        if (this.standToken !== token) return;
        const message = (error && error.message) || '替身面板加载失败，请稍后重试';
        if (this.data.loaded) {
          this.setData({ loading: false });
          if (!opts.silent) wx.showToast({ title: '刷新失败，请稍后重试', icon: 'none' });
        } else {
          this.setData({ loading: false, error: message });
        }
      })
      .then(() => {
        if (this.standToken === token) this.loadingStand = false;
        if (opts.fromPullDown) wx.stopPullDownRefresh();
      });
  },

  /** 生成/重新生成本人替身评估（会调用 AI）。 */
  onRefresh() {
    if (this.data.refreshing) return;
    if (!this.session) {
      this.init();
      return;
    }

    const hadStand = this.data.hasStand;
    const token = (this.standToken || 0) + 1;
    this.standToken = token;
    this.loadingStand = false;
    this.setData({ refreshing: true, actionError: '' });

    return api.refreshMyStand()
      .then((data) => {
        if (this.standToken !== token) return;
        const view = standView(data);
        if (!view.hasStand) {
          if (hadStand) {
            this.setData({ refreshing: false });
            wx.showModal({
              title: '重新生成失败',
              content: '未获取到新的替身评估，已保留原数据',
              showCancel: false,
              confirmText: '知道了'
            });
          } else {
            this.setData({ refreshing: false, actionError: '未获取到替身评估，请稍后重试' });
          }
          return;
        }
        this.setData(Object.assign({
          refreshing: false,
          loading: false,
          loaded: true,
          error: '',
          actionError: ''
        }, view), () => {
          this.scheduleRadarDraw();
        });
        wx.showToast({ title: hadStand ? '已重新生成' : '替身评估已生成', icon: 'success' });
      })
      .catch((error) => {
        if (this.standToken !== token) return;
        const message = (error && error.message) || '替身评估生成失败，请稍后重试';
        if (hadStand) {
          this.setData({ refreshing: false });
          wx.showModal({
            title: '重新生成失败',
            content: message,
            showCancel: false,
            confirmText: '知道了'
          });
        } else {
          this.setData({ refreshing: false, actionError: message });
        }
      });
  }
});
