import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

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
  const computed = calc.computeAll('pve', ui, ui.player);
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
  const pvpComputed = calc.computeAll('pvp', calc.defaultUi('pvp'), calc.defaultUi('pvp').player);
  assert.equal(Number(pvpComputed.result.totalDamage.toFixed(2)), 4225.38);
  assert.equal(Number(pvpComputed.combo.dps.toFixed(1)), 8657.9);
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
