import { describe, expect, it } from 'vitest';
import { runContinuityCheck, simulateCircuit } from '../sim/circuitEngine';
import type { Wire } from '../sim/types';
import { FULL_BUILD_REFERENCE_WIRES, getLevelById, LEVELS, SHOP_ITEMS } from './levels';
import {
  areAllExercisesCompleted,
  createDefaultProgress,
  getExamLevels,
  getStructuredExercises,
  isLevelUnlocked,
  purchaseOrEquipShopItem,
  recordExamResult,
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

  it('starts Diagnostics Rescue with pre-placed electrical faults that trigger safety warnings', () => {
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

  it('organizes 14 structured exercises across Beginner–Expert tiers plus Master Reference, Sandbox & 18 shop items', () => {
    expect(getStructuredExercises()).toHaveLength(14);
    expect(LEVELS.filter((l) => l.difficulty === 'beginner')).toHaveLength(3);
    expect(LEVELS.filter((l) => l.difficulty === 'intermediate')).toHaveLength(4);
    expect(LEVELS.filter((l) => l.difficulty === 'advanced')).toHaveLength(4);
    expect(LEVELS.filter((l) => l.difficulty === 'expert')).toHaveLength(3);
    expect(LEVELS.filter((l) => l.difficulty === 'reference')).toHaveLength(1);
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

  it('validates RC Transmitter Bind & Dual Transmitter Control exercises', () => {
    const txBind = getLevelById('lvl-tx-bind');
    const wires: Wire[] = [
      ...txBind.starterWires,
      { id: 'e1', fromPadId: 'fc:5v_u1', toPadId: 'elrs:5v', color: 'red' },
      { id: 'e2', fromPadId: 'fc:gnd_u1', toPadId: 'elrs:gnd', color: 'black' },
      { id: 'e3', fromPadId: 'fc:tx1', toPadId: 'elrs:rx', color: 'yellow' },
      { id: 'e4', fromPadId: 'fc:rx1', toPadId: 'elrs:tx', color: 'green' },
    ];
    const rep = simulateCircuit(wires, {
      powered: true,
      smokeStopperEnabled: true,
      txState: { bound: true, armed: true, throttlePct: 35 },
    });
    const ev = txBind.evaluate(rep, {
      continuityChecked: true,
      hadMagicSmoke: false,
      smokeStopperProtected: false,
      txThrottleTested: true,
    });
    expect(ev.completed).toBe(true);
    expect(ev.stars).toBe(3);
  });

  it('keeps Full Connection Reference Sample locked until all 14 exercises are completed, and verifies its zero-fault master wiring', () => {
    // Master Reference sample itself must pass continuity & simulate with 0 faults across all 12 subsystems + T/C
    expect(runContinuityCheck(FULL_BUILD_REFERENCE_WIRES).passed).toBe(true);
    const refReport = simulateCircuit(FULL_BUILD_REFERENCE_WIRES, {
      powered: true,
      smokeStopperEnabled: true,
      txState: { bound: true, armed: true, throttlePct: 25 },
    });
    expect(refReport.faults).toHaveLength(0);
    expect(refReport.subsystems.readyForBenchHover).toBe(true);
    expect(refReport.subsystems.analogFpvLive).toBe(true);
    expect(refReport.subsystems.vtxSmartAudioLinked).toBe(true);
    expect(refReport.subsystems.servoActive).toBe(true);
    expect(refReport.subsystems.escTelemetryLinked).toBe(true);
    expect(refReport.subsystems.currentSensorLinked).toBe(true);

    // Locked until EVERY structured exercise is cleared
    let progress = createDefaultProgress();
    expect(areAllExercisesCompleted(progress)).toBe(false);
    expect(isLevelUnlocked(progress, 'ref-full-build')).toBe(false);

    const structured = getStructuredExercises();
    for (let i = 0; i < structured.length - 1; i++) {
      progress = recordLevelCompletion(progress, structured[i].id, 3, structured[i].coinReward).next;
      expect(isLevelUnlocked(progress, 'ref-full-build')).toBe(false);
    }

    const last = structured[structured.length - 1];
    progress = recordLevelCompletion(progress, last.id, 3, last.coinReward).next;
    expect(areAllExercisesCompleted(progress)).toBe(true);
    expect(isLevelUnlocked(progress, 'ref-full-build')).toBe(true);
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

    const buyBlue = purchaseOrEquipShopItem(progress, 'mat_blue');
    expect(buyBlue.ok).toBe(true);
    progress = buyBlue.next;
    expect(progress.coins).toBe(5);
    expect(progress.equippedMatId).toBe('mat_blue');

    const buyGold = purchaseOrEquipShopItem(progress, 'motor_amber');
    expect(buyGold.ok).toBe(false);
    expect(buyGold.next.coins).toBe(5);

    progress = { ...progress, coins: 300 };
    const buyStack = purchaseOrEquipShopItem(progress, 'stack_titanium');
    expect(buyStack.ok).toBe(true);
    expect(buyStack.next.equippedStackId).toBe('stack_titanium');

    const buyGrom = purchaseOrEquipShopItem(buyStack.next, 'grom_cyan');
    expect(buyGrom.ok).toBe(true);
    expect(buyGrom.next.equippedGrommetId).toBe('grom_cyan');
  });

  it('provides 3 Blind Certification Exams with hidden faults, 6S/Betaflight setup, and sequential exam unlock', () => {
    const exams = getExamLevels();
    expect(exams).toHaveLength(3);
    expect(exams.every((e) => e.blindExam && e.isExam)).toBe(true);

    // Exam I unlocked immediately; Exam II & III unlock sequentially on passing prior exam
    let progress = createDefaultProgress();
    expect(isLevelUnlocked(progress, 'exam-1-blind-short')).toBe(true);
    expect(isLevelUnlocked(progress, 'exam-2-blind-bf-motors')).toBe(false);
    expect(isLevelUnlocked(progress, 'exam-3-pro-6s-cert')).toBe(false);

    // Exam I starts with hidden short, reversed cap & 28 AWG battery wire
    const ex1 = getLevelById('exam-1-blind-short');
    const ex1Start = simulateCircuit(ex1.starterWires, { powered: true, smokeStopperEnabled: true });
    expect(ex1Start.smokeStopperTripped).toBe(true);
    expect(ex1Start.faults.some((f) => f.code === 'SHORT_CIRCUIT')).toBe(true);
    expect(ex1Start.faults.some((f) => f.code === 'WIRE_UNDERSIZED')).toBe(true);

    // Exam III starts on 6S with missing cap, 9V camera overvoltage, swapped I2C, and 28 AWG motor phase
    const ex3 = getLevelById('exam-3-pro-6s-cert');
    expect(ex3.defaultPackCells).toBe(6);
    const ex3Start = simulateCircuit(ex3.starterWires, {
      powered: true,
      smokeStopperEnabled: true,
      packCells: 6,
    });
    expect(ex3Start.faults.some((f) => f.code === 'CAPACITOR_MISSING')).toBe(true);
    expect(ex3Start.faults.some((f) => f.code === 'OVERVOLTAGE')).toBe(true);
    expect(ex3Start.faults.some((f) => f.code === 'WIRE_UNDERSIZED')).toBe(true);

    // Passing Exam I unlocks Exam II and records score & coins
    const pass1 = recordExamResult(progress, 'exam-1-blind-short', 95, 72, true, 400);
    progress = pass1.next;
    expect(progress.examResults['exam-1-blind-short']?.passed).toBe(true);
    expect(progress.examResults['exam-1-blind-short']?.score).toBe(95);
    expect(isLevelUnlocked(progress, 'exam-2-blind-bf-motors')).toBe(true);
    expect(isLevelUnlocked(progress, 'exam-3-pro-6s-cert')).toBe(false);
  });
});
