import test from 'node:test';
import assert from 'node:assert/strict';
import { createHiddenQuest, hiddenQuestMarkup } from './hiddenQuest.js';
import { createZombieMission, createZombieProgress, purchaseZombieUpgrade, squadStats, upgradeCost, zombieScoreMultiplier, zombieStats } from './zombieSquadLogic.js';

test('hidden quest provides eight scenes with five real, clickable target illustrations each', () => {
  const scenes = new Set();
  for (let level = 1; level <= 8; level++) {
    const model = createHiddenQuest(level, 0, false, new Date('2026-12-12T12:00:00'));
    scenes.add(model.scene.name);
    const markup = hiddenQuestMarkup(model);
    assert.equal(model.scene.objects.length, 5);
    assert.equal((markup.match(/data-quest-object=/g) || []).length, 5);
    for (const id of model.scene.objects) assert.ok(markup.includes(`data-quest-object="${id}"`));
  }
  assert.equal(scenes.size, 8);
});

test('daily hidden quest selects the same scene throughout the day', () => {
  const early = createHiddenQuest(1, 0, true, new Date('2026-12-12T02:00:00'));
  const late = createHiddenQuest(7, 0, true, new Date('2026-12-12T22:00:00'));
  assert.equal(early.sceneIndex, late.sceneIndex);
});

test('zombie campaign adds boss rounds and scales kill targets without unbounded growth', () => {
  assert.deepEqual(createZombieMission(1), { level: 1, targetKills: 6, miniBoss: false, bossRound: false, busRound: false, totalEnemies: 6 });
  assert.equal(createZombieMission(2).miniBoss, true);
  assert.equal(createZombieMission(3).bossRound, true);
  assert.equal(createZombieMission(3).totalEnemies, createZombieMission(3).targetKills + 1);
  assert.equal(createZombieMission(4).busRound, true);
  assert.equal(createZombieMission(4).totalEnemies, createZombieMission(4).targetKills + 2);
  assert.equal(createZombieMission(100).targetKills, 18);
});

test('zombie upgrades charge supplies once and reject invalid, unaffordable, and capped purchases', () => {
  const fresh = createZombieProgress({ supplies: 30 });
  const purchase = purchaseZombieUpgrade(fresh, 'power');
  assert.equal(purchase.ok, true);
  assert.equal(purchase.progress.supplies, 12);
  assert.equal(purchase.progress.upgrades.power, 1);
  assert.equal(purchaseZombieUpgrade(fresh, 'squad').reason, 'insufficient-supplies');
  assert.equal(purchaseZombieUpgrade(fresh, 'nope').reason, 'unknown-upgrade');
  const capped = createZombieProgress({ supplies: 1000, upgrades: { power: 8 } });
  assert.equal(purchaseZombieUpgrade(capped, 'power').reason, 'max-level');
});

test('zombie supply, enemy, and squad stats are bounded and rise with progression upgrades', () => {
  assert.equal(upgradeCost('power', 2), 42);
  const stats = squadStats({ upgrades: { power: 2, fireRate: 3, magazine: 1, reload: 1, armor: 2, squad: 1 } });
  assert.equal(stats.damagePerOfficer, 3);
  assert.equal(stats.memberCount, 4);
  assert.equal(stats.magazineSize, 13);
  assert.ok(stats.fireInterval < squadStats({}).fireInterval);
  assert.ok(zombieStats('boss', 6).health > zombieStats('boss', 3).health);
  assert.equal(zombieScoreMultiplier(3), 1);
  assert.equal(zombieScoreMultiplier(4), 1.25);
  assert.equal(zombieScoreMultiplier(100), 1.75);
});
