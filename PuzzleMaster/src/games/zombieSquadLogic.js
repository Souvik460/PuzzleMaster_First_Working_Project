export const UPGRADE_DEFINITIONS = Object.freeze({
  power: { label: 'Weapon power', detail: 'Deal more damage with every hit.', baseCost: 18, stepCost: 12, max: 8 },
  fireRate: { label: 'Fire control', detail: 'Shorten the time between volleys.', baseCost: 22, stepCost: 15, max: 8 },
  magazine: { label: 'Extended magazine', detail: 'Carry more rounds before reloading.', baseCost: 16, stepCost: 11, max: 8 },
  reload: { label: 'Quick reload', detail: 'Get back into the fight sooner.', baseCost: 18, stepCost: 12, max: 8 },
  armor: { label: 'Squad armor', detail: 'Increase squad health and reduce incoming damage.', baseCost: 24, stepCost: 16, max: 8 },
  squad: { label: 'Squad recruit', detail: 'Add another officer to each firing volley.', baseCost: 38, stepCost: 24, max: 3 }
});

export function createZombieProgress(value = {}) {
  const upgrades = {};
  for (const [id, definition] of Object.entries(UPGRADE_DEFINITIONS)) {
    const level = Number(value?.upgrades?.[id]);
    upgrades[id] = Number.isFinite(level) ? Math.min(definition.max, Math.max(0, Math.floor(level))) : 0;
  }
  const supplies = Number(value?.supplies);
  const missionsCompleted = Number(value?.missionsCompleted);
  return {
    supplies: Number.isFinite(supplies) ? Math.max(0, Math.floor(supplies)) : 0,
    missionsCompleted: Number.isFinite(missionsCompleted) ? Math.max(0, Math.floor(missionsCompleted)) : 0,
    upgrades
  };
}

export function upgradeCost(id, level = 0) {
  const definition = UPGRADE_DEFINITIONS[id];
  if (!definition) return null;
  const safeLevel = Number.isFinite(Number(level)) ? Math.max(0, Math.floor(Number(level))) : 0;
  return definition.baseCost + definition.stepCost * safeLevel;
}

export function purchaseZombieUpgrade(progress, id) {
  const current = createZombieProgress(progress);
  const definition = UPGRADE_DEFINITIONS[id];
  if (!definition) return { ok: false, reason: 'unknown-upgrade', progress: current, cost: null };
  const level = current.upgrades[id];
  const cost = upgradeCost(id, level);
  if (level >= definition.max) return { ok: false, reason: 'max-level', progress: current, cost };
  if (current.supplies < cost) return { ok: false, reason: 'insufficient-supplies', progress: current, cost };
  return {
    ok: true,
    reason: null,
    cost,
    progress: {
      ...current,
      supplies: current.supplies - cost,
      upgrades: { ...current.upgrades, [id]: level + 1 }
    }
  };
}

export function createZombieMission(level = 1) {
  const safeLevel = Number.isFinite(Number(level)) ? Math.max(1, Math.floor(Number(level))) : 1;
  const bossRound = safeLevel >= 3 && safeLevel % 3 === 0;
  const miniBoss = safeLevel >= 2 && safeLevel % 2 === 0;
  const busRound = safeLevel % 4 === 0;
  const targetKills = Math.min(18, 6 + Math.floor((safeLevel - 1) * 1.15));
  return {
    level: safeLevel,
    targetKills,
    miniBoss,
    bossRound,
    busRound,
    totalEnemies: targetKills + (miniBoss ? 1 : 0) + (bossRound || busRound ? 1 : 0)
  };
}

export function zombieStats(type, level = 1) {
  const safeLevel = Number.isFinite(Number(level)) ? Math.max(1, Math.floor(Number(level))) : 1;
  const scale = Math.floor((safeLevel - 1) / 3);
  const profiles = {
    walker: { health: 3 + scale, speed: 1.45 + Math.min(.6, safeLevel * .025), damage: 9 + scale, points: 50, supplies: 2 },
    runner: { health: 2 + scale, speed: 2.35 + Math.min(.8, safeLevel * .035), damage: 6 + scale, points: 65, supplies: 2 },
    brute: { health: 8 + scale * 2, speed: .85 + Math.min(.35, safeLevel * .015), damage: 17 + scale * 2, points: 110, supplies: 4 },
    boss: { health: 42 + safeLevel * 7, speed: .75 + Math.min(.25, safeLevel * .01), damage: 24 + scale * 3, points: 500, supplies: 14 },
    siegeBus: { health: 110 + safeLevel * 16, speed: .62 + Math.min(.18, safeLevel * .008), damage: 32 + scale * 4, points: 900, supplies: 28 }
  };
  return { ...(profiles[type] || profiles.walker), type };
}

export function squadStats(progress) {
  const { upgrades } = createZombieProgress(progress);
  return {
    damagePerOfficer: 1 + upgrades.power,
    fireInterval: Math.max(190, 620 - upgrades.fireRate * 48),
    magazineSize: 10 + upgrades.magazine * 3,
    reloadDuration: Math.max(550, 1850 - upgrades.reload * 135),
    memberCount: 3 + upgrades.squad,
    maxHealth: 100 + upgrades.armor * 14,
    damageReduction: Math.min(.42, upgrades.armor * .045)
  };
}

export function zombieScoreMultiplier(streak) {
  const safeStreak = Number.isFinite(Number(streak)) ? Math.max(0, Math.floor(Number(streak))) : 0;
  return 1 + Math.min(3, Math.floor(Math.max(0, safeStreak - 1) / 3)) * .25;
}
