import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const radar = require('../miniprogram/utils/stand-radar.js');

const PI = Math.PI;

function approx(actual, expected, message) {
  assert.ok(
    Math.abs(actual - expected) < 1e-6,
    message || `expected ${actual} ≈ ${expected}`
  );
}

function uniformLabels(name, meta) {
  return Array.from({ length: radar.AXIS_COUNT }, () => ({ name, meta }));
}

test('radar: six axis angles start at the top and run clockwise', () => {
  assert.equal(radar.AXIS_COUNT, 6);
  approx(radar.axisAngle(0), -PI / 2);
  approx(radar.axisAngle(1), -PI / 6);
  approx(radar.axisAngle(2), PI / 6);
  approx(radar.axisAngle(3), PI / 2);
  approx(radar.axisAngle(4), (5 * PI) / 6);
  approx(radar.axisAngle(5), (7 * PI) / 6);
  for (let i = 0; i < 5; i += 1) {
    approx(radar.axisAngle(i + 1) - radar.axisAngle(i), PI / 3, 'adjacent axes are 60° apart');
  }
  approx(radar.axisAngle(6), -PI / 2, 'index wraps around');
  approx(radar.axisAngle(-1), (7 * PI) / 6, 'negative index wraps around');
  approx(radar.axisAngle(1, 4), 0, 'custom axis count');
  approx(radar.axisAngle('bad'), -PI / 2);
});

test('radar: clampPercent contains out-of-range, numeric strings and garbage', () => {
  assert.equal(radar.clampPercent(0), 0);
  assert.equal(radar.clampPercent(63), 63);
  assert.equal(radar.clampPercent(100), 100);
  assert.equal(radar.clampPercent(120), 100);
  assert.equal(radar.clampPercent(-8), 0);
  assert.equal(radar.clampPercent('72'), 72);
  assert.equal(radar.clampPercent(''), 0);
  assert.equal(radar.clampPercent('abc'), 0);
  assert.equal(radar.clampPercent(null), 0);
  assert.equal(radar.clampPercent(undefined), 0);
  assert.equal(radar.clampPercent(NaN), 0);
  assert.equal(radar.clampPercent(Infinity), 0);
});

test('radar: polarPoint and polygonPoints scale each axis by percent', () => {
  const top = radar.polarPoint(100, 100, 50, -PI / 2);
  approx(top.x, 100);
  approx(top.y, 50);
  const right = radar.polarPoint(100, 100, 50, 0);
  approx(right.x, 150);
  approx(right.y, 100);

  const points = radar.polygonPoints(200, 150, 100, [100, 50, 0, 100, 25, 80]);
  assert.equal(points.length, 6);
  // 0: top at full radius
  approx(points[0].x, 200);
  approx(points[0].y, 50);
  // 3: bottom at full radius
  approx(points[3].x, 200);
  approx(points[3].y, 250);
  // 2: zero percent collapses to the centre
  approx(points[2].x, 200);
  approx(points[2].y, 150);
  // 1: 50% at -30° → half the outer vertex vector
  approx(points[1].x, 200 + 50 * Math.cos(-PI / 6));
  approx(points[1].y, 125);

  // Missing / out-of-range values are clamped instead of producing NaN.
  const clamped = radar.polygonPoints(0, 0, 100, [250, -20, 'oops']);
  assert.equal(clamped.length, 6);
  approx(clamped[0].x, 0);
  approx(clamped[0].y, -100);
  for (const index of [1, 2, 3, 4, 5]) {
    approx(clamped[index].x, 0);
    approx(clamped[index].y, 0);
  }
});

test('radar: rings are nested at 25/50/75/100% and spokes reach the outer ring', () => {
  assert.equal(radar.RING_COUNT, 4);
  assert.deepEqual(radar.ringRatios(), [0.25, 0.5, 0.75, 1]);
  assert.deepEqual(radar.ringRatios(4), [0.25, 0.5, 0.75, 1]);
  assert.deepEqual(radar.ringRatios(1), [1]);
  assert.deepEqual(radar.ringRatios(0), [0.25, 0.5, 0.75, 1]);
  assert.deepEqual(radar.ringRatios('bad'), [0.25, 0.5, 0.75, 1]);

  const inner = radar.ringPoints(100, 100, 80, 0.25);
  const outer = radar.ringPoints(100, 100, 80, 1);
  assert.equal(inner.length, 6);
  assert.equal(outer.length, 6);
  approx(inner[0].x, 100);
  approx(inner[0].y, 80);
  approx(outer[0].x, 100);
  approx(outer[0].y, 20);
  approx(outer[1].x, 100 + 80 * Math.cos(-PI / 6));
  approx(outer[1].y, 60);

  const spokes = radar.spokePoints(100, 100, 80);
  assert.equal(spokes.length, 6);
  for (let i = 0; i < 6; i += 1) {
    approx(spokes[i].x, outer[i].x);
    approx(spokes[i].y, outer[i].y);
  }
});

test('radar: layout draws 4 rings, 6 spokes and a percent-scaled polygon', () => {
  const width = 317;
  const height = 310;
  const percents = [63, 48, 75, 55, 82, 40];
  const layout = radar.computeRadarLayout({
    width,
    height,
    percents,
    labelWidths: uniformLabels(44, 64),
    metrics: radar.typographyForWidth(width).metrics
  });

  assert.equal(layout.rings.length, 4);
  assert.equal(layout.spokes.length, 6);
  assert.equal(layout.polygon.length, 6);
  assert.equal(layout.labels.length, 6);
  assert.equal(layout.empty, false);
  assert.equal(layout.overlaps, false);
  assert.equal(layout.fits, true);
  approx(layout.cx, width / 2);
  approx(layout.cy, height / 2);
  assert.ok(layout.radius > 70, `radius ${layout.radius} should stay readable`);

  // Every ring vertex sits at ratio * radius from the centre.
  for (const ring of layout.rings) {
    for (const point of ring.points) {
      const distance = Math.sqrt((point.x - layout.cx) ** 2 + (point.y - layout.cy) ** 2);
      approx(distance, layout.radius * ring.ratio, `ring ${ring.ratio} radius`);
    }
  }
  // Polygon vertex i lies on axis i at percent[i]% of the outer radius.
  assert.deepEqual(layout.percents, percents);
  for (let i = 0; i < 6; i += 1) {
    const vertex = layout.axes[i].vertex;
    const point = layout.polygon[i];
    const ratio = percents[i] / 100;
    approx(point.x - layout.cx, (vertex.x - layout.cx) * ratio, `axis ${i} x`);
    approx(point.y - layout.cy, (vertex.y - layout.cy) * ratio, `axis ${i} y`);
  }
  // 破坏力 is on top, 持久力 at the bottom.
  assert.ok(layout.axes[0].vertex.y < layout.cy);
  assert.ok(layout.axes[3].vertex.y > layout.cy);
  assert.ok(layout.axes[1].vertex.x > layout.cx);
  assert.ok(layout.axes[5].vertex.x < layout.cx);
});

test('radar: labels surround vertices without clipping or overlap at 375–430px phone widths', () => {
  const cases = [
    { width: 317, height: 310, name: 44, meta: 64, minRadius: 80 },
    { width: 363.5, height: 355.5, name: 50, meta: 72, minRadius: 95 }
  ];
  for (const item of cases) {
    const layout = radar.computeRadarLayout({
      width: item.width,
      height: item.height,
      percents: [63, 48, 75, 55, 82, 40],
      labelWidths: uniformLabels(item.name, item.meta),
      metrics: radar.typographyForWidth(item.width).metrics
    });
    const tag = `${item.width}px canvas`;
    assert.equal(layout.overlaps, false, `labels must not overlap at ${tag}`);
    assert.equal(layout.fits, true, `labels must fit at ${tag}`);
    assert.ok(layout.radius >= item.minRadius, `radius at ${tag} should stay readable (got ${layout.radius})`);
    assert.deepEqual(
      layout.labels.map((label) => label.align),
      ['center', 'left', 'left', 'center', 'right', 'right']
    );

    const [top, upperRight, lowerRight, bottom, lowerLeft, upperLeft] = layout.labels;
    assert.ok(top.y + top.height < layout.axes[0].vertex.y, 'top label sits above the top vertex');
    assert.ok(bottom.y > layout.axes[3].vertex.y, 'bottom label sits below the bottom vertex');
    assert.ok(upperRight.x > layout.axes[1].vertex.x, 'upper-right label sits outside its vertex');
    assert.ok(lowerRight.x > layout.axes[2].vertex.x, 'lower-right label sits outside its vertex');
    assert.ok(lowerLeft.x + lowerLeft.width < layout.axes[4].vertex.x, 'lower-left label sits outside its vertex');
    assert.ok(upperLeft.x + upperLeft.width < layout.axes[5].vertex.x, 'upper-left label sits outside its vertex');

    for (const label of layout.labels) {
      assert.ok(label.x >= 0 && label.y >= 0, 'label starts inside the canvas');
      assert.ok(label.x + label.width <= item.width + 0.01, 'label stays inside horizontally');
      assert.ok(label.y + label.height <= item.height + 0.01, 'label stays inside vertically');
      assert.ok(label.nameX >= label.x - 0.01 && label.nameX <= label.x + label.width + 0.01, 'name anchor inside box');
      assert.ok(label.metaX >= label.x - 0.01, 'meta anchor inside box');
      assert.ok(label.metaX + label.metaWidth <= label.x + label.width + 0.01, 'meta text inside box');
      assert.ok(label.nameY > label.y && label.nameY < label.y + label.height, 'name baseline inside box');
      assert.ok(label.metaY > label.y && label.metaY < label.y + label.height, 'meta baseline inside box');
    }
  }
});

test('radar: wider labels shrink the radius instead of overflowing', () => {
  const base = {
    width: 317,
    height: 310,
    percents: [60, 60, 60, 60, 60, 60],
    metrics: radar.typographyForWidth(317).metrics
  };
  const slim = radar.computeRadarLayout(Object.assign({}, base, { labelWidths: uniformLabels(40, 40) }));
  const wide = radar.computeRadarLayout(Object.assign({}, base, { labelWidths: uniformLabels(80, 90) }));
  assert.ok(wide.radius < slim.radius, 'wide labels reserve more room and shrink the chart');
  assert.equal(slim.fits, true);
  assert.equal(wide.fits, true);
  assert.equal(wide.overlaps, false);
  assert.ok(wide.radius >= 28, 'chart keeps its minimum radius');
});

test('radar: all-zero, missing and tiny-canvas inputs never produce NaN', () => {
  const empty = radar.computeRadarLayout({
    width: 317,
    height: 310,
    percents: [0, 0, 0, 0, 0, 0],
    labelWidths: uniformLabels(44, 44),
    metrics: radar.typographyForWidth(317).metrics
  });
  assert.equal(empty.empty, true);
  assert.equal(empty.overlaps, false);
  assert.equal(empty.fits, true);
  for (const point of empty.polygon) {
    approx(point.x, empty.cx);
    approx(point.y, empty.cy);
  }

  const wild = radar.computeRadarLayout({
    width: 317,
    height: 310,
    percents: [120, -5, NaN, '70', null, undefined],
    labelWidths: [],
    metrics: radar.typographyForWidth(317).metrics
  });
  assert.deepEqual(wild.percents, [100, 0, 0, 70, 0, 0]);
  assert.equal(wild.empty, false);
  assert.equal(wild.overlaps, false);
  for (const point of wild.polygon) {
    assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y));
  }

  const tiny = radar.computeRadarLayout({ width: 48, height: 48, percents: undefined, labelWidths: [] });
  assert.equal(tiny.empty, true);
  assert.equal(tiny.radius, 28, 'the radius never drops below its minimum');
  assert.equal(tiny.fits, false, 'callers can detect that labels cannot fit a tiny canvas');
  for (const point of tiny.polygon) {
    approx(point.x, tiny.cx);
    approx(point.y, tiny.cy);
  }

  const zero = radar.computeRadarLayout({ width: 0, height: 0, percents: [10, 20, 30, 40, 50, 60] });
  assert.equal(zero.radius, 28);
  for (const point of zero.polygon) {
    assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y));
  }
  assert.equal(zero.fits, false);
});

test('radar: typography scales with canvas width and stays within its clamp', () => {
  const narrow = radar.typographyForWidth(270);
  const phone = radar.typographyForWidth(317);
  const large = radar.typographyForWidth(363.5);
  const tablet = radar.typographyForWidth(700);

  assert.equal(narrow.scale, 0.85);
  assert.equal(tablet.scale, 1.35);
  assert.ok(narrow.scale < phone.scale && phone.scale < large.scale && large.scale < tablet.scale);
  assert.ok(phone.nameSize < large.nameSize);
  assert.ok(phone.metrics.labelGap < large.metrics.labelGap);
  assert.ok(phone.nameSize > phone.scoreSize, 'axis name is larger than the score text');
  assert.ok(phone.gradeSize > phone.scoreSize, 'grade is emphasised over the score text');
  assert.equal(radar.typographyForWidth(0).scale, 1, 'invalid width falls back to the 330px baseline');
  assert.equal(radar.typographyForWidth(undefined).scale, 1);
  assert.equal(radar.typographyForWidth(330).metrics.nameHeight, 18);
  for (const value of [narrow, phone, large, tablet]) {
    for (const key of ['edge', 'labelGap', 'nameHeight', 'metaHeight', 'metaGap', 'minRadius']) {
      assert.ok(Number.isFinite(value.metrics[key]) && value.metrics[key] > 0, `${key} is a positive number`);
    }
  }
});

test('radar: describeAxes builds an accessible six-axis summary', () => {
  const axes = [
    { label: '破坏力', hasScore: true, scoreText: '63', grade: 'A', percent: 63 },
    { label: '速度', hasScore: false, scoreText: '', grade: 'B', percent: 80 },
    { label: '射程', hasScore: true, scoreText: '100', grade: '—', percent: 100 },
    { label: '持久力', hasScore: false, scoreText: '', grade: '—', percent: 0 },
    { label: '精密性', hasScore: true, scoreText: '0', grade: 'D', percent: 0 },
    { label: '成长性', hasScore: false, scoreText: '', grade: '—', percent: 0 }
  ];
  assert.equal(
    radar.describeAxes(axes),
    '六维能力雷达图：破坏力 63 分，等级 A；速度 等级 B；射程 100 分；持久力 暂无评分；精密性 0 分，等级 D；成长性 暂无评分。'
  );
  assert.equal(radar.describeAxes([]), '六维能力雷达图：暂无评分数据');
  assert.equal(radar.describeAxes(null), '六维能力雷达图：暂无评分数据');
});
