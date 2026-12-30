import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);

test('damage native: engine defaults match the Web toolbox baselines', () => {
  const engine = require('../miniprogram/utils/damage-engine.js');
  assert.equal(Number(engine.calculateDamageState(engine.createDamageState('pve')).totalDamage.toFixed(2)), 13589.21);
  assert.equal(Number(engine.calculateDamageState(engine.createDamageState('pvp')).totalDamage.toFixed(2)), 4225.38);
  assert.equal(Number(engine.calculateComboSimulation(engine.createDamageState('pve')).dps.toFixed(1)), 29001.3);
  assert.equal(Number(engine.calculateComboSimulation(engine.createDamageState('pvp')).dps.toFixed(1)), 8657.9);
});

test('damage native: player panel edits change PVE/PVP results independently', () => {
  const engine = require('../miniprogram/utils/damage-engine.js');
  const basePve = engine.calculateDamageState(engine.createDamageState('pve')).totalDamage;
  const basePvp = engine.calculateDamageState(engine.createDamageState('pvp')).totalDamage;
  const highCrit = engine.createDamageState('pve', { player: { crit: 5000 } });
  assert.ok(engine.calculateDamageState(highCrit).totalDamage > basePve);
  const pvpPlayer = engine.createDamageState('pvp', { player: { attackMin: 13188, attackMax: 13188, pathSpecialAttack: 5340 } });
  assert.ok(engine.calculateDamageState(pvpPlayer).totalDamage > basePvp);
  // PVE / PVP 状态互不共享面板对象
  const pve = engine.createDamageState('pve', { player: { attackMin: 1, attackMax: 1 } });
  const pvp = engine.createDamageState('pvp');
  assert.notEqual(pve.player.attackMin, pvp.player.attackMin);
});

test('damage native: query snapshot has the full skill / puppet / seal data', () => {
  const data = require('../miniprogram/utils/damage-query-data.js');
  assert.equal(data.skills.list.length, 46);
  assert.equal(data.puppets.list.length, 22);
  assert.equal(data.seals.length, 48);
  assert.ok(data.skills.list.some((row) => row.id === 'nebula_aria'));
  assert.ok(data.seals.every((row) => row.id && row.name && Array.isArray(row.effects)));
});

test('damage native: combo data keeps 35 entries including 27 copyable and 8 locked', () => {
  const combos = require('../miniprogram/utils/damage-combos-data.js');
  assert.equal(combos.length, 35);
  assert.equal(combos.filter((row) => row.locked).length, 8);
  assert.equal(combos.filter((row) => !row.locked && row.code).length, 27);
  assert.ok(combos.every((row) => row.id && row.title && row.mode && row.classId));
});

test('damage native: pity data exposes groups, blessings and fool fields', () => {
  const pity = require('../miniprogram/utils/damage-pity-data.js');
  assert.deepEqual(pity.PITY_GROUPS.map((group) => group.id), ['equip-words', 'mythic-weapon', 'seal-words']);
  assert.deepEqual(Object.keys(pity.BLESSINGS), ['武器', '胸针', '帽子', '护甲']);
  assert.equal(pity.FOOL_FIELDS.length, 4);
  assert.equal(pity.FOOL_LIMIT, 105);
  assert.equal(pity.FOOL_RATE, '1.12%');
});

test('damage native: materials compare and synthesis pure logic run on default states', () => {
  const logic = require('../miniprogram/utils/damage-materials-logic.js');
  const compare = logic.createCompareState();
  const result = logic.compareMaterials(compare);
  assert.ok(result && result.left && result.right);
  const synth = logic.createSynthState();
  const tier = logic.SYNTH_TIERS[0];
  const rates = logic.getSynthRates(tier.id);
  assert.ok(rates.effectiveRate > 0 && rates.effectiveRate < 1);
  assert.ok(rates.pity > 0);
  const summary = logic.pitySummary(tier.id, 0);
  assert.ok(summary && Number.isFinite(Number(summary.effectiveRate ?? summary.rate ?? rates.effectiveRate)));
  assert.ok(synth.inventory && typeof synth.inventory === 'object');
});

test('damage native parity: calc view exposes breakdown, combo rows and metric/state changes', () => {
  const calc = require('../miniprogram/utils/damage-calc-view.js');
  const ui = calc.defaultUi('pve');
  assert.equal(ui.classId, 'apprentice');
  assert.equal(ui.metric, 'combo');
  const computed = calc.computeAll('pve', ui, ui.player);
  assert.equal(computed.classId, 'apprentice');
  assert.equal(computed.metric, 'combo');
  assert.equal(computed.comboAvailable, true);
  assert.equal(Number(computed.result.totalDamage.toFixed(2)), 13589.21);
  assert.equal(Number(computed.combo.dps.toFixed(1)), 29001.3);
  assert.equal(computed.result.breakdown.length, 14);
  assert.ok(computed.result.breakdown.every((row) => row.label && row.display !== undefined));
  assert.equal(computed.combo.rows.length, 10);
  assert.ok(computed.result.segments.length >= 1);
  const skillOnly = calc.computeAll('pve', { ...ui, metric: 'skill' }, ui.player);
  assert.equal(skillOnly.combo, null);
  const stronger = calc.computeAll('pve', { ...ui, target: { ...ui.target, armor: Number(ui.target.armor) + 1000 } }, ui.player);
  assert.notEqual(stronger.result.totalDamage, computed.result.totalDamage);
  const pvpUi = calc.defaultUi('pvp');
  assert.equal(pvpUi.metric, 'skill');
  const pvpComputed = calc.computeAll('pvp', pvpUi, pvpUi.player);
  assert.equal(pvpComputed.metric, 'skill');
  assert.equal(pvpComputed.comboAvailable, false);
  assert.equal(pvpComputed.combo, null);
  assert.equal(Number(pvpComputed.result.totalDamage.toFixed(2)), 4225.38);
});

test('damage native: class and metric helpers restrict combo to apprentice PVE', () => {
  const calc = require('../miniprogram/utils/damage-calc-view.js');
  assert.equal(calc.classFromPath('学徒'), 'apprentice');
  ['魔女', '刺客', '魔女途径', '刺客途径', '刺客（魔女）', '刺客(魔女)'].forEach((path) => {
    assert.equal(calc.classFromPath(path), 'witch', path);
  });
  assert.equal(calc.classFromPath(' 学徒 '), 'apprentice');
  assert.equal(calc.classFromPath(''), '');
  assert.equal(calc.classFromPath('未知职业'), '');
  assert.equal(calc.classFromPath(null), '');
  assert.equal(calc.classFromPath(undefined), '');

  assert.equal(calc.comboAvailable('pve', 'apprentice'), true);
  assert.equal(calc.comboAvailable('pve', 'witch'), false);
  assert.equal(calc.comboAvailable('pvp', 'apprentice'), false);
  assert.equal(calc.comboAvailable('pvp', 'witch'), false);
  assert.equal(calc.defaultMetric('pve', 'apprentice'), 'combo');
  assert.equal(calc.defaultMetric('pve', 'witch'), 'skill');
  assert.equal(calc.defaultMetric('pvp', 'apprentice'), 'skill');
  assert.equal(calc.defaultMetric('pvp', 'witch'), 'skill');

  assert.deepEqual(calc.metricOptions('pve', 'apprentice').map((item) => item.id), ['combo', 'skill']);
  assert.deepEqual(calc.metricOptions('pve', 'apprentice').map((item) => item.label), ['连招秒伤', '单技能']);
  assert.deepEqual(calc.metricOptions('pve', 'witch').map((item) => item.id), ['skill']);
  assert.deepEqual(calc.metricOptions('pve', 'witch').map((item) => item.label), ['单技能']);
  assert.deepEqual(calc.metricOptions('pvp', 'apprentice').map((item) => item.id), ['skill']);
  assert.deepEqual(calc.metricOptions('pvp', 'apprentice').map((item) => item.label), ['技能']);
  assert.deepEqual(calc.metricOptions('pvp', 'witch').map((item) => item.id), ['skill']);
  assert.deepEqual(calc.metricOptions('pvp', 'witch').map((item) => item.label), ['技能']);

  assert.equal(calc.normalizeMetric('pve', 'apprentice', 'combo'), 'combo');
  assert.equal(calc.normalizeMetric('pve', 'apprentice', 'skill'), 'skill');
  assert.equal(calc.normalizeMetric('pve', 'apprentice', 'unknown'), 'combo');
  assert.equal(calc.normalizeMetric('pve', 'witch', 'combo'), 'skill');
  assert.equal(calc.normalizeMetric('pve', 'witch', 'unknown'), 'skill');
  assert.equal(calc.normalizeMetric('pvp', 'apprentice', 'combo'), 'skill');
  assert.equal(calc.normalizeMetric('pvp', 'witch', 'combo'), 'skill');

  const pveDefault = calc.defaultUi('pve');
  assert.equal(pveDefault.classId, 'apprentice');
  assert.equal(pveDefault.metric, 'combo');
  assert.equal(pveDefault.classTouched, false);
  assert.equal(pveDefault.skillId, 'nebula_aria');
  const pveWitch = calc.defaultUi('pve', 'witch');
  assert.equal(pveWitch.classId, 'witch');
  assert.equal(pveWitch.metric, 'skill');
  assert.equal(pveWitch.classTouched, false);
  assert.equal(pveWitch.skillId, calc.defaultSkillForClass('witch').id);
  assert.deepEqual(pveWitch.skillFlags, calc.defaultSkillFlags(calc.defaultSkillForClass('witch')));
  const pvpDefault = calc.defaultUi('pvp');
  assert.equal(pvpDefault.classId, 'apprentice');
  assert.equal(pvpDefault.metric, 'skill');
  assert.equal(pvpDefault.classTouched, false);
});

test('damage native: profile class default and persistent explicit class choice', () => {
  const calc = require('../miniprogram/utils/damage-calc-view.js');
  const apprenticeSkill = calc.skillLookup('nebula_aria');
  const legacyUntouched = {
    v: 3,
    mode: 'pve',
    classId: 'apprentice',
    metric: 'combo',
    skillId: 'nebula_aria',
    skillFlags: Object.assign(calc.defaultSkillFlags(apprenticeSkill), { level: 77, studyBuff: true }),
  };
  // 旧 v3 缓存（classId apprentice 且无 classTouched）在档案职业为魔女时：打开即魔女 / 单技能 / 魔女默认技能与 flags。
  const fromProfile = calc.loadControls('pve', legacyUntouched, { profileClass: 'witch' });
  assert.equal(fromProfile.classId, 'witch');
  assert.equal(fromProfile.classTouched, false);
  assert.equal(fromProfile.metric, 'skill');
  const witchSkill = calc.defaultSkillForClass('witch');
  assert.equal(fromProfile.skillId, witchSkill.id);
  assert.deepEqual(fromProfile.skillFlags, calc.defaultSkillFlags(witchSkill));

  // 显式选择过职业：本地选择优先于档案职业，并保留技能 / flags / 指标。
  const touched = calc.loadControls('pve', Object.assign({}, legacyUntouched, { classTouched: true }), { profileClass: 'witch' });
  assert.equal(touched.classId, 'apprentice');
  assert.equal(touched.classTouched, true);
  assert.equal(touched.metric, 'combo');
  assert.equal(touched.skillId, 'nebula_aria');
  assert.equal(touched.skillFlags.level, 77);
  assert.equal(touched.skillFlags.studyBuff, true);

  // classTouched:false 仍视为默认，档案职业优先。
  const profileWins = calc.loadControls('pve', Object.assign({}, legacyUntouched, { classTouched: false }), { profileClass: 'witch' });
  assert.equal(profileWins.classId, 'witch');
  assert.equal(profileWins.classTouched, false);

  // 无档案：未显式选择时沿用上次保存职业；没有保存职业时回退学徒。
  const noProfile = calc.loadControls('pve', { classId: 'witch', metric: 'skill' });
  assert.equal(noProfile.classId, 'witch');
  assert.equal(noProfile.metric, 'skill');
  const empty = calc.loadControls('pve', { metric: 'skill' });
  assert.equal(empty.classId, 'apprentice');
  assert.equal(empty.classTouched, false);

  // options.profileClass 既接受职业 id，也接受档案原始职业文本。
  assert.equal(calc.loadControls('pve', legacyUntouched, { profileClass: '刺客（魔女）' }).classId, 'witch');
  assert.equal(calc.loadControls('pve', legacyUntouched, { profileClass: 'apprentice' }).classId, 'apprentice');
  assert.equal(calc.loadControls('pve', null, { profileClass: 'witch' }).classId, 'witch');

  // classTouched 持久化：显式选择写 true；档案默认 / 重置写 false。
  const explicit = calc.serializeControls('pve', Object.assign({}, calc.defaultUi('pve'), { classTouched: true }));
  assert.equal(explicit.classTouched, true);
  const profileDefault = calc.serializeControls('pve', Object.assign({}, calc.defaultUi('pve', 'witch'), { classTouched: false }));
  assert.equal(profileDefault.classTouched, false);
  assert.equal(profileDefault.classId, 'witch');
  assert.equal(profileDefault.metric, 'skill');
  const resetDefault = calc.serializeControls('pve', calc.defaultUi('pve'));
  assert.equal(resetDefault.classTouched, false);
  assert.equal(resetDefault.metric, 'combo');

  // 序列化后重新加载（已显式选学徒）保持学徒 / 连招，不被档案魔女覆盖。
  const reloaded = calc.loadControls('pve', explicit, { profileClass: 'witch' });
  assert.equal(reloaded.classId, 'apprentice');
  assert.equal(reloaded.classTouched, true);
  assert.equal(reloaded.metric, 'combo');
});

test('damage native: legacy PVP/witch combo metric and invalid metric normalize to skill', () => {
  const calc = require('../miniprogram/utils/damage-calc-view.js');
  const pvpLegacy = calc.loadControls('pvp', { classId: 'apprentice', metric: 'combo', classTouched: true });
  assert.equal(pvpLegacy.metric, 'skill');
  assert.equal(pvpLegacy.classTouched, true);
  const witchLegacy = calc.loadControls('pve', { classId: 'witch', metric: 'combo', classTouched: true });
  assert.equal(witchLegacy.classId, 'witch');
  assert.equal(witchLegacy.metric, 'skill');
  // PVE 学徒非法指标回落该职业默认（连招）；PVE 魔女非法指标回落单技能。
  assert.equal(calc.loadControls('pve', { classId: 'apprentice', metric: 'bogus' }).metric, 'combo');
  assert.equal(calc.loadControls('pve', { classId: 'witch', metric: 'bogus' }).metric, 'skill');
  // 写入旧缓存时同样不会把 PVP / 魔女写成 combo。
  assert.equal(calc.serializeControls('pvp', Object.assign({}, calc.defaultUi('pvp'), { classTouched: true, metric: 'combo' })).metric, 'skill');
  assert.equal(calc.serializeControls('pve', Object.assign({}, calc.defaultUi('pve', 'witch'), { metric: 'combo' })).metric, 'skill');
});

test('damage native: PVE apprentice keeps baselines; PVE witch and PVP never compute combo', () => {
  const calc = require('../miniprogram/utils/damage-calc-view.js');
  const appUi = calc.defaultUi('pve', 'apprentice');
  assert.equal(appUi.metric, 'combo');
  const app = calc.computeAll('pve', appUi, appUi.player);
  assert.equal(app.classId, 'apprentice');
  assert.equal(app.metric, 'combo');
  assert.equal(app.comboAvailable, true);
  assert.equal(Number(app.result.totalDamage.toFixed(2)), 13589.21);
  assert.equal(Number(app.combo.dps.toFixed(1)), 29001.3);
  // PVE 学徒单技能：仍可用，只是不计算连招。
  const appSkill = calc.computeAll('pve', Object.assign({}, appUi, { metric: 'skill' }), appUi.player);
  assert.equal(appSkill.metric, 'skill');
  assert.equal(appSkill.comboAvailable, true);
  assert.equal(appSkill.combo, null);
  assert.equal(Number(appSkill.result.totalDamage.toFixed(2)), 13589.21);

  // PVE 魔女：仅单技能；即使强制 metric=combo 也不计算连招，指标归一为 skill。
  const witchUi = calc.defaultUi('pve', 'witch');
  assert.equal(witchUi.metric, 'skill');
  const witch = calc.computeAll('pve', Object.assign({}, witchUi, { metric: 'combo' }), witchUi.player);
  assert.equal(witch.classId, 'witch');
  assert.equal(witch.metric, 'skill');
  assert.equal(witch.comboAvailable, false);
  assert.equal(witch.combo, null);
  assert.equal(witch.result.valid, true);
  assert.ok(witch.result.totalDamage > 0);
  assert.equal(witch.state.skill.id, calc.defaultSkillForClass('witch').id);

  // PVP：学徒也不套用连招。
  const pvpUi = calc.defaultUi('pvp', 'apprentice');
  const pvp = calc.computeAll('pvp', Object.assign({}, pvpUi, { metric: 'combo' }), pvpUi.player);
  assert.equal(pvp.classId, 'apprentice');
  assert.equal(pvp.metric, 'skill');
  assert.equal(pvp.comboAvailable, false);
  assert.equal(pvp.combo, null);
  assert.equal(Number(pvp.result.totalDamage.toFixed(2)), 4225.38);
  // PVP 魔女同样只做单技能。
  const pvpWitchUi = calc.defaultUi('pvp', 'witch');
  const pvpWitch = calc.computeAll('pvp', Object.assign({}, pvpWitchUi, { metric: 'combo' }), pvpWitchUi.player);
  assert.equal(pvpWitch.metric, 'skill');
  assert.equal(pvpWitch.comboAvailable, false);
  assert.equal(pvpWitch.combo, null);
  assert.equal(pvpWitch.result.valid, true);
});

test('damage native: PVP and witch outputs never present combo rows or 连招 copy', () => {
  const calc = require('../miniprogram/utils/damage-calc-view.js');
  const checkNoCombo = (mode, classId) => {
    const ui = calc.defaultUi(mode, classId);
    const computed = calc.computeAll(mode, Object.assign({}, ui, { metric: 'combo' }), ui.player);
    const out = calc.buildOutputs(mode, computed);
    assert.equal(out.metric, 'skill');
    assert.equal(out.metricLabel, mode === 'pvp' ? '技能' : '单技能');
    assert.equal(out.metricOptions.some((item) => item.id === 'combo'), false);
    assert.equal(out.comboAvailable, false);
    assert.equal(out.hasCombo, false);
    assert.equal(out.useCombo, false);
    assert.equal(out.rawComboDps, null);
    assert.equal(out.rawComboTotal, null);
    assert.ok(out.rawSingle > 0);
    assert.deepEqual(out.breakdown.comboRows, []);
    assert.equal(out.breakdown.hasCombo, false);
    assert.equal(out.segmentsCard.useCombo, false);
    assert.deepEqual(out.segmentsCard.comboRows, []);
    assert.equal(out.comboName, '');
    const texts = [
      out.heroLabel, out.heroUnit, out.heroSub, out.heroTag,
      out.breakdown.title, out.breakdown.desc,
      out.segmentsCard.title, out.segmentsCard.desc, out.segmentsCard.comboEmpty,
      out.comboName, JSON.stringify(out.metricOptions),
    ];
    texts.forEach((text) => assert.equal(String(text).includes('连招'), false, `${mode}/${classId} leaks 连招: ${text}`));
    assert.ok(out.resultFootnote.includes('单技能完整期望'));
    assert.ok(out.resultFootnote.includes('连招模拟仅适用于学徒 PVE 桩子测试，PVP 与魔女不套用'));
  };
  checkNoCombo('pvp', 'apprentice');
  checkNoCombo('pvp', 'witch');
  checkNoCombo('pve', 'witch');

  // PVE 学徒单技能：保留连招入口提示与 toggle，但不展示连招数据。
  const appUi = calc.defaultUi('pve', 'apprentice');
  const appSingle = calc.computeAll('pve', Object.assign({}, appUi, { metric: 'skill' }), appUi.player);
  const singleOut = calc.buildOutputs('pve', appSingle);
  assert.equal(singleOut.metric, 'skill');
  assert.equal(singleOut.metricLabel, '单技能');
  assert.equal(singleOut.metricOptions.length, 2);
  assert.equal(singleOut.hasCombo, false);
  assert.equal(singleOut.useCombo, false);
  assert.equal(singleOut.comboName, '');
  assert.deepEqual(singleOut.breakdown.comboRows, []);
  assert.equal(singleOut.segmentsCard.useCombo, false);
  assert.ok(singleOut.resultFootnote.includes('单技能完整期望'));
  assert.ok(singleOut.resultFootnote.includes('连招请切换'));

  // PVE 学徒连招：指标选项与连招数据正常，基线不变。
  const appCombo = calc.computeAll('pve', appUi, appUi.player);
  const comboOut = calc.buildOutputs('pve', appCombo);
  assert.equal(comboOut.metric, 'combo');
  assert.equal(comboOut.metricLabel, '连招秒伤');
  assert.equal(comboOut.metricOptions.length, 2);
  assert.equal(comboOut.hasCombo, true);
  assert.equal(comboOut.useCombo, true);
  assert.equal(comboOut.heroKind, 'combo');
  assert.equal(Number(comboOut.rawComboDps.toFixed(1)), 29001.3);
  assert.equal(comboOut.breakdown.hasCombo, true);
  assert.equal(comboOut.breakdown.comboRows.length, 3);
  assert.equal(comboOut.segmentsCard.useCombo, true);
  assert.equal(comboOut.segmentsCard.comboRows.length, 10);
  assert.ok(comboOut.resultFootnote.includes('240 秒连招模拟'));
});

test('damage native parity: query estimators match Web simplified baselines', () => {
  const view = require('../miniprogram/utils/damage-query-view.js');
  const data = require('../miniprogram/utils/damage-query-data.js');
  const nebula = data.skills.list.find((row) => row.id === 'nebula_aria');
  const estimate = view.dqSkillCompute(nebula, {
    attack: 4696, level: 49, energy: 3, study: false, footprint: false, talent: false, mode: 'pve', maxLevel: 100,
  });
  assert.equal(estimate.expected.toFixed(6), '8217.056188');
  assert.equal(Number(estimate.baseTotal.toFixed(2)), 4567.65);
  const puppet = data.puppets.list.find((row) => row.id === 'star_worm_cornerstone');
  const damage = view.dqPuppetDamage(puppet, 3747, 50);
  assert.ok(damage && damage.current && damage.full);
  assert.ok(Math.abs(Number(damage.current.total) - 30042.86) < 0.05);
  assert.ok(Number(damage.full.total) >= Number(damage.current.total));
});

test('damage native parity: combos facets and materials/pity view models stay consistent', () => {
  const combos = require('../miniprogram/utils/damage-combos-view.js');
  assert.equal(combos.filteredRecords(combos.emptyFilters()).length, 35);
  assert.equal(combos.filteredRecords({ ...combos.emptyFilters(), access: 'locked' }).length, 8);
  assert.equal(combos.filteredRecords({ ...combos.emptyFilters(), access: 'copyable' }).length, 27);
  const materialsView = require('../miniprogram/utils/damage-materials-view.js');
  const logic = require('../miniprogram/utils/damage-materials-logic.js');
  const compare = materialsView.buildCompareView(logic.createCompareState());
  assert.ok(compare.breakdown && Array.isArray(compare.breakdown.groups) && compare.breakdown.groups.length > 0);
  assert.ok(Array.isArray(compare.modes) && compare.modes.length === 2);
  const synthesis = materialsView.buildSynthesisView(logic.createSynthState());
  assert.ok(synthesis.metrics && Array.isArray(synthesis.distribution));
  const pity = require('../miniprogram/utils/damage-pity-view.js');
  assert.equal(pity.foolRemaining(pity.foolProgress({ 'fool-44': 5 })), 100);
});

test('damage native calc: result -> inputs (panel/OCR/skill/target/advanced) -> conclusions order', () => {
  const wxml = readFileSync(new URL('../miniprogram/pages/damage-calc/index.wxml', import.meta.url), 'utf8');
  const order = [
    '<!-- 结果 -->',
    '<!-- 自身属性面板 -->',
    '<!-- 截图识别 -->',
    '<!-- 技能与计算条件 -->',
    '<!-- 目标 -->',
    '<!-- 高级配置：天赋 / 封印物（设置） -->',
    '<!-- 当前计算条件摘要 -->',
    '<!-- 结算拆解 -->',
    '<!-- 连招构成 / 分段明细 -->',
    '<!-- 配装建议（结论） -->',
  ];
  const positions = order.map((marker) => {
    const index = wxml.indexOf(marker);
    assert.notEqual(index, -1, `缺少区块 ${marker}`);
    return index;
  });
  for (let i = 1; i < positions.length; i += 1) {
    assert.ok(positions[i] > positions[i - 1], `${order[i]} 应在 ${order[i - 1]} 之后`);
  }
  // 结论区必须位于所有输入区之后；结果卡保持在最上面。
  assert.ok(wxml.indexOf('自身属性面板') < wxml.indexOf('结算拆解'));
  assert.ok(wxml.indexOf('目标数据') < wxml.indexOf('结算拆解'));
  // 配装建议已从高级配置拆出，作为结论卡；高级配置只保留天赋 / 封印物设置。
  const advancedStart = wxml.indexOf('<!-- 高级配置：天赋 / 封印物（设置） -->');
  const advancedEnd = wxml.indexOf('<!-- 当前计算条件摘要 -->');
  const advancedBlock = wxml.slice(advancedStart, advancedEnd);
  assert.equal(advancedBlock.includes('recommendations.rows'), false, '高级配置不应再包含配装建议');
  const recStart = wxml.indexOf('<!-- 配装建议（结论） -->');
  assert.ok(wxml.slice(recStart).includes('recommendations.rows'), '配装建议卡应渲染 recommendations.rows');
});
