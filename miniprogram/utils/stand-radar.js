/**
 * 替身六维雷达图纯几何工具。
 *
 * 本文件不依赖 wx / canvas，可直接在 Node 中 require 并测试。
 * 约定：
 * - 六轴从正上方（-90°）开始顺时针排列：破坏力、速度、射程、持久力、精密性、成长性；
 * - 各轴数值按 0–100 的百分位处理，非数字或越界值会被钳制；
 * - 所有坐标均为 canvas 的 CSS 像素坐标（调用方需自行按 devicePixelRatio 缩放上下文）。
 */

const AXIS_COUNT = 6;
const RING_COUNT = 4;
const START_ANGLE = -Math.PI / 2;
const FULL_CIRCLE = Math.PI * 2;

/** 默认标签排版尺寸（CSS px）。页面会按画布宽度缩放后传入。 */
const DEFAULT_METRICS = Object.freeze({
  edge: 6,
  labelGap: 9,
  nameHeight: 18,
  metaHeight: 15,
  metaGap: 2,
  minRadius: 28
});

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function positive(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
}

/** 把任意输入钳制为 0–100 的数值；非数字（含 NaN / Infinity / 空串 / undefined）回退为 0。 */
function clampPercent(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return clamp(number, 0, 100);
}

function safeCount(count) {
  const number = Number(count);
  if (!Number.isFinite(number) || number < 1) return AXIS_COUNT;
  return Math.max(1, Math.floor(number));
}

/** 第 index 个轴的角度（弧度）：0 在正上方，顺时针递增；超出范围的下标按环形回绕。 */
function axisAngle(index, count) {
  const total = safeCount(count);
  const number = Number(index);
  const safeIndex = Number.isFinite(number) ? Math.floor(number) : 0;
  const wrapped = ((safeIndex % total) + total) % total;
  return START_ANGLE + (FULL_CIRCLE * wrapped) / total;
}

/** 极坐标转直角坐标；radius 非法或为负时按 0 处理。 */
function polarPoint(cx, cy, radius, angle) {
  const originX = Number.isFinite(Number(cx)) ? Number(cx) : 0;
  const originY = Number.isFinite(Number(cy)) ? Number(cy) : 0;
  const rawRadius = Number(radius);
  const safeRadius = Number.isFinite(rawRadius) && rawRadius > 0 ? rawRadius : 0;
  const rawAngle = Number(angle);
  const theta = Number.isFinite(rawAngle) ? rawAngle : 0;
  return {
    x: originX + Math.cos(theta) * safeRadius,
    y: originY + Math.sin(theta) * safeRadius
  };
}

/** 各环的比例；默认 4 环，依次为 25%、50%、75%、100%。 */
function ringRatios(count) {
  const raw = Number(count);
  const total = Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : RING_COUNT;
  const ratios = [];
  for (let i = 1; i <= total; i += 1) ratios.push(i / total);
  return ratios;
}

/** 某一环（ratio 0–1）的六边形顶点；ratio 越界会被钳制到 0–1。 */
function ringPoints(cx, cy, radius, ratio, count) {
  const total = safeCount(count);
  const rawRatio = Number(ratio);
  const safeRatio = Number.isFinite(rawRatio) ? clamp(rawRatio, 0, 1) : 1;
  const rawRadius = Number(radius);
  const base = Number.isFinite(rawRadius) && rawRadius > 0 ? rawRadius : 0;
  const points = [];
  for (let i = 0; i < total; i += 1) {
    points.push(polarPoint(cx, cy, base * safeRatio, axisAngle(i, total)));
  }
  return points;
}

/** 各轴从圆心到最外圈的辐条端点。 */
function spokePoints(cx, cy, radius, count) {
  return ringPoints(cx, cy, radius, 1, count);
}

/**
 * 根据各轴 percent（0–100）生成数值多边形顶点。
 * 缺失的轴、非数字与越界值按 0 / 100 钳制，保证不会出现 NaN 坐标。
 */
function polygonPoints(cx, cy, radius, percents, count) {
  const total = safeCount(count);
  const values = Array.isArray(percents) ? percents : [];
  const rawRadius = Number(radius);
  const base = Number.isFinite(rawRadius) && rawRadius > 0 ? rawRadius : 0;
  const points = [];
  for (let i = 0; i < total; i += 1) {
    const value = clampPercent(values[i]);
    points.push(polarPoint(cx, cy, (base * value) / 100, axisAngle(i, total)));
  }
  return points;
}

/**
 * 按画布宽度给出标签字号与排版尺寸（CSS px）。
 * 画布越宽字越大，但限制在 0.85–1.35 倍之间，避免小屏挤压、大屏过小。
 */
function typographyForWidth(width) {
  const raw = Number(width);
  const scale = clamp((Number.isFinite(raw) && raw > 0 ? raw : 330) / 330, 0.85, 1.35);
  const px = (value) => Math.round(value * scale * 100) / 100;
  return {
    scale,
    nameSize: px(13),
    scoreSize: px(11.5),
    gradeSize: px(12.5),
    hintSize: px(12),
    metrics: {
      edge: px(DEFAULT_METRICS.edge),
      labelGap: px(DEFAULT_METRICS.labelGap),
      nameHeight: px(DEFAULT_METRICS.nameHeight),
      metaHeight: px(DEFAULT_METRICS.metaHeight),
      metaGap: px(DEFAULT_METRICS.metaGap),
      minRadius: DEFAULT_METRICS.minRadius
    }
  };
}

function labelBoxWidth(widths) {
  if (!widths) return 0;
  return Math.max(positive(widths.name, 0), positive(widths.meta, 0));
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.width
    && b.x < a.x + a.width
    && a.y < b.y + b.height
    && b.y < a.y + a.height;
}

/**
 * 计算整张雷达图的布局：
 * - 六边形网格（默认 4 环）、辐条、数值多边形与顶点坐标；
 * - 六个标签的位置、对齐方式与文字锚点；
 * - 半径根据画布尺寸与实测标签宽度自动收缩，尽量保证标签不出界、不重叠。
 *
 * @param {object} options
 * @param {number} options.width 画布 CSS 宽度
 * @param {number} options.height 画布 CSS 高度
 * @param {number[]} options.percents 六个轴的 0–100 数值
 * @param {{name:number, meta:number}[]} [options.labelWidths] 各标签两行文字的实测宽度
 * @param {object} [options.metrics] 标签排版尺寸，默认 DEFAULT_METRICS
 * @returns {object} 布局；fits 表示标签是否全部在画布内且互不重叠。
 */
function computeRadarLayout(options) {
  const opt = options || {};
  const width = positive(opt.width, 0);
  const height = positive(opt.height, 0);

  const rawPercents = Array.isArray(opt.percents) ? opt.percents : [];
  const percents = [];
  for (let i = 0; i < AXIS_COUNT; i += 1) percents.push(clampPercent(rawPercents[i]));

  const rawMetrics = opt.metrics || {};
  const edge = positive(rawMetrics.edge, DEFAULT_METRICS.edge);
  const labelGap = positive(rawMetrics.labelGap, DEFAULT_METRICS.labelGap);
  const nameHeight = positive(rawMetrics.nameHeight, DEFAULT_METRICS.nameHeight);
  const metaHeight = positive(rawMetrics.metaHeight, DEFAULT_METRICS.metaHeight);
  const metaGap = positive(rawMetrics.metaGap, DEFAULT_METRICS.metaGap);
  const minRadius = positive(rawMetrics.minRadius, DEFAULT_METRICS.minRadius);
  const labelHeight = nameHeight + metaGap + metaHeight;

  const rawWidths = Array.isArray(opt.labelWidths) ? opt.labelWidths : [];
  const widths = [];
  for (let i = 0; i < AXIS_COUNT; i += 1) {
    const item = rawWidths[i] || {};
    widths.push({ name: positive(item.name, 0), meta: positive(item.meta, 0) });
  }

  // 左右两侧的标签（速度/射程/精密性/成长性）决定水平方向的半径上限。
  // 为保持图形居中，左右统一按较宽的一侧预留空间。
  let sideWidth = 0;
  for (const index of [1, 2, 4, 5]) sideWidth = Math.max(sideWidth, labelBoxWidth(widths[index]));
  const cos30 = Math.cos(Math.PI / 6);
  const horizontalLimit = (width / 2 - edge - labelGap - sideWidth) / cos30;
  const verticalLimit = height / 2 - edge - labelGap - labelHeight;
  let radius = Math.min(horizontalLimit, verticalLimit);
  if (!Number.isFinite(radius) || radius < minRadius) radius = minRadius;

  const cx = width / 2;
  const cy = height / 2;
  // 0 顶部、1 右上、2 右下、3 底部、4 左下、5 左上。
  const alignments = ['center', 'left', 'left', 'center', 'right', 'right'];

  const axes = [];
  for (let i = 0; i < AXIS_COUNT; i += 1) {
    const angle = axisAngle(i);
    const vertex = polarPoint(cx, cy, radius, angle);
    const point = polarPoint(cx, cy, (radius * percents[i]) / 100, angle);
    axes.push({ index: i, angle, percent: percents[i], vertex, point });
  }

  const labels = axes.map((axis) => {
    const index = axis.index;
    const align = alignments[index];
    const boxWidth = labelBoxWidth(widths[index]);
    let x;
    let y;
    if (align === 'center') {
      x = cx - boxWidth / 2;
      y = index === 0 ? axis.vertex.y - labelGap - labelHeight : axis.vertex.y + labelGap;
    } else if (align === 'left') {
      x = axis.vertex.x + labelGap;
      y = axis.vertex.y - labelHeight / 2;
    } else {
      x = axis.vertex.x - labelGap - boxWidth;
      y = axis.vertex.y - labelHeight / 2;
    }

    const metaWidth = widths[index].meta;
    let nameX;
    let metaX;
    if (align === 'left') {
      nameX = x;
      metaX = x;
    } else if (align === 'right') {
      nameX = x + boxWidth;
      metaX = x + boxWidth - metaWidth;
    } else {
      nameX = x + boxWidth / 2;
      metaX = x + (boxWidth - metaWidth) / 2;
    }

    return {
      index,
      align,
      x,
      y,
      width: boxWidth,
      height: labelHeight,
      nameWidth: widths[index].name,
      metaWidth,
      nameX,
      metaX,
      nameY: y + nameHeight / 2,
      metaY: y + nameHeight + metaGap + metaHeight / 2
    };
  });

  let inside = true;
  for (const label of labels) {
    if (label.x < -0.01 || label.y < -0.01
      || label.x + label.width > width + 0.01
      || label.y + label.height > height + 0.01) {
      inside = false;
      break;
    }
  }
  let overlaps = false;
  for (let i = 0; i < labels.length && !overlaps; i += 1) {
    for (let j = i + 1; j < labels.length; j += 1) {
      if (rectsOverlap(labels[i], labels[j])) {
        overlaps = true;
        break;
      }
    }
  }

  const rings = ringRatios(RING_COUNT).map((ratio) => ({
    ratio,
    points: ringPoints(cx, cy, radius, ratio)
  }));
  const spokes = axes.map((axis) => ({
    index: axis.index,
    x: axis.vertex.x,
    y: axis.vertex.y
  }));
  const polygon = axes.map((axis) => ({ x: axis.point.x, y: axis.point.y }));

  return {
    width,
    height,
    cx,
    cy,
    radius,
    percents,
    axes,
    rings,
    spokes,
    polygon,
    labels,
    empty: percents.every((value) => value === 0),
    fits: inside && !overlaps,
    overlaps
  };
}

/**
 * 生成供无障碍朗读的六维摘要。
 * 有分数读分数；仅有等级时读等级；两者都没有时读“暂无评分”。
 */
function describeAxes(axes) {
  const list = Array.isArray(axes) ? axes : [];
  if (!list.length) return '六维能力雷达图：暂无评分数据';
  const items = list.map((axis) => {
    const item = axis || {};
    const label = item.label ? String(item.label) : '维度';
    const parts = [];
    if (item.hasScore) {
      const scoreText = item.scoreText === null || item.scoreText === undefined || item.scoreText === ''
        ? String(Math.round(clampPercent(item.percent)))
        : String(item.scoreText);
      parts.push(scoreText + ' 分');
    }
    const grade = item.grade === null || item.grade === undefined ? '' : String(item.grade).trim();
    if (grade && grade !== '—') parts.push('等级 ' + grade);
    if (!parts.length) parts.push('暂无评分');
    return label + ' ' + parts.join('，');
  });
  return '六维能力雷达图：' + items.join('；') + '。';
}

module.exports = {
  AXIS_COUNT,
  RING_COUNT,
  DEFAULT_METRICS,
  clampPercent,
  axisAngle,
  polarPoint,
  ringRatios,
  ringPoints,
  spokePoints,
  polygonPoints,
  typographyForWidth,
  computeRadarLayout,
  describeAxes
};
