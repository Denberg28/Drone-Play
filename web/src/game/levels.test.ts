import { describe, expect, it } from 'vitest';
import { simulateCircuit } from '../sim/circuitEngine';
import type { Wire } from '../sim/types';
import { getLevelById, LEVELS, SHOP_ITEMS } from './levels';
import {
  createDefaultProgress,
  isLevelUnlocked,
  purchaseOrEquipShopItem,
  recordLevelCompletion,
} from './progression';

describe('Drone Build Levels & Progression', () => {
  it('awards 3 stars and coin bonus on Level 1 when Continuity + Smoke Stopper are used cleanly', () => {
    const lvl1 = getLevelById('lvl-1-power');
    const wires: Wire[] = [
      { id: '1', fromPadId: 'battery:pos', toPadId: 'esc:bat_pos', color: 'red' },
      { id: '2', fromPadId: 'battery:neg', toPadId: 'esc:bat_neg', color: 'black' },
      { id: '3', fromPadId: 'esc:vbat_out', toPadId: 'fc:vbat', color: 'red' },
      { id: '4', fromPadId: 'esc:gnd_out', toPadId: 'fc:gnd', color: 'black' },
    ];
    const report = simulateCircuit(wires, { powered: true, smokeStopperEnabled: true });
    const evalRes = lvl1.evaluate(report, {
      continuityChecked: true,
      hadMagicSmoke: false,
      smokeStopperProtected: false,
    });

    expect(evalRes.completed).toBe(true);
    expect(evalRes.stars).toBe(3);
    expect(evalRes.coinsEarned).toBe(125); // 100 base + 25% safety bonus
  });

  it('starts Level 7 Fault Finder with pre-placed electrical faults that trigger safety warnings', () => {
    const lvlRescue = getLevelById('lvl-5-rescue');
    const report = simulateCircuit(lvlRescue.starterWires, {
      powered: true,
      smokeStopperEnabled: true,
    });

    expect(report.faults.length).toBeGreaterThanOrEqual(4);
    expect(report.smokeStopperTripped).toBe(true);
    const evalRes = lvlRescue.evaluate(report, {
      continuityChecked: false,
      hadMagicSmoke: false,
      smokeStopperProtected: true,
    });
    expect(evalRes.completed).toBe(false);
  });

  it('organizes 12 exercises into Beginner, Intermediate, Advanced & Expert tiers plus Sandbox and 18 shop items', () => {
    expect(LEVELS.filter((l) => l.difficulty === 'beginner')).toHaveLength(3);
    expect(LEVELS.filter((l) => l.difficulty === 'intermediate')).toHaveLength(3);
    expect(LEVELS.filter((l) => l.difficulty === 'advanced')).toHaveLength(3);
    expect(LEVELS.filter((l) => l.difficulty === 'expert')).toHaveLength(3);
    expect(LEVELS.filter((l) => l.difficulty === 'sandbox')).toHaveLength(1);
    expect(SHOP_ITEMS).toHaveLength(18);

    // Master Certification level starts with lethal pre-placed faults
    const cert = getLevelById('lvl-12-cert');
    const certReport = simulateCircuit(cert.starterWires, {
      powered: true,
      smokeStopperEnabled: true,
    });
    expect(certReport.smokeStopperTripped).toBe(true);
    expect(certReport.faults.length).toBeGreaterThanOrEqual(5);
  });

  it('unlocks subsequent levels and handles Bench Shop coin purchases across all 4 categories', () => {
    let progress = createDefaultProgress();
    expect(isLevelUnlocked(progress, 'lvl-1-power')).toBe(true);
    expect(isLevelUnlocked(progress, 'lvl-2-motors')).toBe(false);
    expect(isLevelUnlocked(progress, 'sandbox')).toBe(true);

    const completion = recordLevelCompletion(progress, 'lvl-1-power', 3, 125);
    progress = completion.next;
    expect(progress.coins).toBe(125);
    expect(isLevelUnlocked(progress, 'lvl-2-motors')).toBe(true);

    // Afford 120-coin Blue ESD mat
    const buyBlue = purchaseOrEquipShopItem(progress, 'mat_blue');
    expect(buyBlue.ok).toBe(true);
    progress = buyBlue.next;
    expect(progress.coins).toBe(5);
    expect(progress.equippedMatId).toBe('mat_blue');

    // Cannot afford 150-coin Copper-Gold bells
    const buyGold = purchaseOrEquipShopItem(progress, 'motor_amber');
    expect(buyGold.ok).toBe(false);
    expect(buyGold.next.coins).toBe(5);

    // Grant coins and buy new stack standoff & grommet items
    progress = { ...progress, coins: 300 };
    const buyStack = purchaseOrEquipShopItem(progress, 'stack_titanium');
    expect(buyStack.ok).toBe(true);
    expect(buyStack.next.equippedStackId).toBe('stack_titanium');

    const buyGrom = purchaseOrEquipShopItem(buyStack.next, 'grom_cyan');
    expect(buyGrom.ok).toBe(true);
    expect(buyGrom.next.equippedGrommetId).toBe('grom_cyan');
  });
});
