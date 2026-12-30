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
