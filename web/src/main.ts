import './styles/main.css';
import { benchAudio } from './audio/benchAudio';
import { androidBridge } from './bridge/androidBridge';
import {
  getLevelById,
  LEVELS,
  SHOP_ITEMS,
  type LevelDef,
  type LevelSessionTelemetry,
} from './game/levels';
import {
  getTechnicianRank,
  isLevelUnlocked,
  loadProgress,
  purchaseOrEquipShopItem,
  recordLevelCompletion,
  saveProgress,
  type PlayerProgress,
} from './game/progression';
import { getNextWireHint } from './game/wireHints';
import { runContinuityCheck, simulateCircuit } from './sim/circuitEngine';
import {
  PAD_BY_ID,
  WIRE_COLOR_HEX,
  WIRE_COLOR_LABELS,
} from './sim/hardwareCatalog';
import type { SimulationReport, Wire, WireColor } from './sim/types';
import {
  DroneWorkbench3D,
  type BenchToolMode,
  type ViewLayout,
} from './scene/DroneWorkbench3D';

/* App — Main interactive workbench state and UI controller
   Owns active level session, wire undo stack, power/smoke-stopper state,
   offline progression persistence, and synchronization with DroneWorkbench3D. */

const WIRE_COLORS: WireColor[] = ['red', 'black', 'yellow', 'green', 'blue', 'white', 'orange'];

class DronePlayApp {
  private workbench: DroneWorkbench3D;
  private progress: PlayerProgress = loadProgress();
  private activeLevel: LevelDef = LEVELS[0];
  private wires: Wire[] = [];
  private undoStack: Wire[][] = [];
  private wireCounter = 1;

  private toolMode: BenchToolMode = 'wire';
  private selectedColor: WireColor = 'red';
  private activeFromPadId: string | null = null;
  private selectedWireId: string | null = null;

  private powered = false;
  private smokeStopperEnabled = true;
  private telemetry: LevelSessionTelemetry = {
    continuityChecked: false,
    hadMagicSmoke: false,
    smokeStopperProtected: false,
  };
  private levelCompletedShown = false;
  private panelCollapsed = false;
  private toastTimer: number | null = null;

  // Cached DOM references
  private elLevelLabel = document.getElementById('hud-level-label')!;
  private elProgressChip = document.getElementById('hud-progress-chip')!;
  private elCoins = document.getElementById('hud-coins')!;
  private elRank = document.getElementById('hud-rank')!;
  private elMissionTitle = document.getElementById('mission-title')!;
  private elMissionSubtitle = document.getElementById('mission-subtitle')!;
  private elMissionBody = document.getElementById('mission-body')!;
  private elTeleVolts = document.getElementById('tele-volts')!;
  private elTeleAmps = document.getElementById('tele-amps')!;
  private elTeleState = document.getElementById('tele-state')!;
  private elContinuityBanner = document.getElementById('continuity-banner')!;
  private elProbeBanner = document.getElementById('probe-banner')!;
  private elFaultSection = document.getElementById('fault-section')!;
  private elFaultList = document.getElementById('fault-list')!;
  private elObjectiveList = document.getElementById('objective-list')!;
  private elHintBox = document.getElementById('hint-box')!;
  private elRealWorldTip = document.getElementById('real-world-tip')!;
  private elToast = document.getElementById('bench-toast')!;

  private btnPower = document.getElementById('btn-power')!;
  private elPowerLabel = document.getElementById('power-label')!;
  private btnSmokeStopper = document.getElementById('btn-smoke-stopper')!;
  private elStopperLabel = document.getElementById('stopper-label')!;

  private modalBackdrop = document.getElementById('modal-backdrop')!;
  private modalLevels = document.getElementById('modal-levels')!;
  private modalShop = document.getElementById('modal-shop')!;
  private modalComplete = document.getElementById('modal-complete')!;

  constructor() {
    const viewport = document.getElementById('viewport-canvas')!;
    this.workbench = new DroneWorkbench3D(viewport, {
      onPadTap: (padId) => this.handlePadTap(padId),
      onWireTap: (wireId) => this.handleWireTap(wireId),
      onEmptyTap: () => this.clearSelection(),
    });

    // Expose lifecycle pause hook for Android Activity onPause/onResume
    window.__dronePlaySetPaused = (paused: boolean) => {
      this.workbench.setPaused(paused);
    };
    document.addEventListener('visibilitychange', () => {
      this.workbench.setPaused(document.hidden);
    });

    this.buildColorSwatches();
    this.bindUiEvents();
    this.applyShopCosmetics();
    this.loadLevel(LEVELS[0].id);
  }

  private buildColorSwatches(): void {
    const container = document.getElementById('color-swatches')!;
    container.innerHTML = '';
    for (const color of WIRE_COLORS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `swatch-btn${color === this.selectedColor ? ' active' : ''}`;
      btn.style.backgroundColor = WIRE_COLOR_HEX[color];
      btn.dataset.color = color;
      btn.title = WIRE_COLOR_LABELS[color];
      btn.setAttribute('aria-label', WIRE_COLOR_LABELS[color]);
      btn.addEventListener('click', () => this.selectWireColor(color));
      container.appendChild(btn);
    }
  }

  private selectWireColor(color: WireColor): void {
    this.selectedColor = color;
    const buttons = document.querySelectorAll<HTMLButtonElement>('#color-swatches .swatch-btn');
    buttons.forEach((b) => b.classList.toggle('active', b.dataset.color === color));
    if (this.activeFromPadId) {
      this.workbench.setActiveFromPad(this.activeFromPadId, color);
    }
  }

  private bindUiEvents(): void {
    document.getElementById('btn-levels')!.addEventListener('click', () => this.openLevelsModal());
    document.getElementById('btn-shop')!.addEventListener('click', () => this.openShopModal());

    document.getElementById('btn-view-spread')!.addEventListener('click', () => this.setLayout('spread'));
    document.getElementById('btn-view-stack')!.addEventListener('click', () => this.setLayout('stack'));
    document.getElementById('btn-cam-top')!.addEventListener('click', () => {
      this.workbench.setCameraPreset('top');
      this.showToast('Top-down soldering camera');
    });

    const btnMute = document.getElementById('btn-mute')!;
    btnMute.addEventListener('click', () => {
      const next = !benchAudio.isMuted();
      benchAudio.setMuted(next);
      btnMute.textContent = next ? '🔇' : '🔊';
    });

    const btnTogglePanel = document.getElementById('btn-toggle-panel')!;
    btnTogglePanel.addEventListener('click', () => {
      this.panelCollapsed = !this.panelCollapsed;
      this.elMissionBody.classList.toggle('hidden', this.panelCollapsed);
      btnTogglePanel.textContent = this.panelCollapsed ? '+' : '−';
    });

    document.getElementById('tool-wire')!.addEventListener('click', () => this.setToolMode('wire'));
    document.getElementById('tool-cut')!.addEventListener('click', () => this.setToolMode('cut'));
    document.getElementById('tool-probe')!.addEventListener('click', () => this.setToolMode('probe'));

    document.getElementById('btn-undo')!.addEventListener('click', () => this.undoWireEdit());
    document.getElementById('btn-reset-level')!.addEventListener('click', () => {
      this.loadLevel(this.activeLevel.id);
      this.showToast('Bench reset to level start');
    });

    document.getElementById('btn-hint')!.addEventListener('click', () => this.triggerGuideHint());
    document.getElementById('btn-continuity')!.addEventListener('click', () => this.handleContinuityCheck());
    this.btnSmokeStopper.addEventListener('click', () => this.toggleSmokeStopper());
    this.btnPower.addEventListener('click', () => this.togglePower());

    // Modal closers
    document.querySelectorAll('.modal-close').forEach((btn) =>
      btn.addEventListener('click', () => this.closeModals()),
    );
    this.modalBackdrop.addEventListener('click', (ev) => {
      if (ev.target === this.modalBackdrop) this.closeModals();
    });
    document.getElementById('btn-complete-stay')!.addEventListener('click', () => this.closeModals());
    document.getElementById('btn-complete-next')!.addEventListener('click', () => {
      this.closeModals();
      const next = LEVELS.find((l) => l.number === this.activeLevel.number + 1);
      if (next) this.loadLevel(next.id);
    });
  }

  private setLayout(layout: ViewLayout): void {
    this.workbench.setLayout(layout);
    document.getElementById('btn-view-spread')!.classList.toggle('active', layout === 'spread');
    document.getElementById('btn-view-stack')!.classList.toggle('active', layout === 'stack');
    this.workbench.setCameraPreset('iso');
  }

  private setToolMode(mode: BenchToolMode): void {
    this.toolMode = mode;
    this.activeFromPadId = null;
    this.selectedWireId = null;
    this.workbench.setToolMode(mode);
    this.workbench.setSelectedWire(null);
    document.getElementById('tool-wire')!.classList.toggle('active', mode === 'wire');
    document.getElementById('tool-cut')!.classList.toggle('active', mode === 'cut');
    document.getElementById('tool-probe')!.classList.toggle('active', mode === 'probe');
    if (mode !== 'probe') {
      this.elProbeBanner.classList.add('hidden');
    }
    this.showToast(
      mode === 'wire'
        ? 'Wire Mode: Tap two pads to solder a silicone wire'
        : mode === 'cut'
          ? 'Cut Mode: Tap any wire in 3D to strip it'
          : 'Probe Mode: Tap any pad or wire to inspect voltage & role',
    );
  }

  private loadLevel(levelId: string): void {
    this.activeLevel = getLevelById(levelId);
    this.wires = this.activeLevel.starterWires.map((w) => ({ ...w }));
    this.undoStack = [];
    this.powered = false;
    this.activeFromPadId = null;
    this.selectedWireId = null;
    this.levelCompletedShown = false;
    this.telemetry = {
      continuityChecked: false,
      hadMagicSmoke: false,
      smokeStopperProtected: false,
    };

    this.elContinuityBanner.classList.add('hidden');
    this.elProbeBanner.classList.add('hidden');
    this.elHintBox.classList.add('hidden');

    this.workbench.setVisibleComponents(this.activeLevel.visibleComponents);
    this.workbench.setActiveFromPad(null, this.selectedColor);
    this.workbench.setHintPads([]);
    this.workbench.setSelectedWire(null);

    this.recomputeAndRender();
  }

  private pushUndoSnapshot(): void {
    this.undoStack.push(this.wires.map((w) => ({ ...w })));
    if (this.undoStack.length > 30) this.undoStack.shift();
  }

  private undoWireEdit(): void {
    const prev = this.undoStack.pop();
    if (!prev) {
      this.showToast('Nothing to undo');
      return;
    }
    this.wires = prev;
    this.powered = false;
    this.telemetry.continuityChecked = false;
    this.elContinuityBanner.classList.add('hidden');
    benchAudio.playWireCut();
    androidBridge.hapticTick();
    this.recomputeAndRender();
  }

  private clearSelection(): void {
    this.activeFromPadId = null;
    this.selectedWireId = null;
    this.workbench.setActiveFromPad(null, this.selectedColor);
    this.workbench.setSelectedWire(null);
  }

  private handlePadTap(padId: string): void {
    const pad = PAD_BY_ID[padId];
    if (!pad) return;

    if (this.toolMode === 'probe') {
      benchAudio.playPadSelect();
      androidBridge.hapticTick();
      this.elProbeBanner.textContent = `PROBE · ${pad.componentId.toUpperCase()} ${pad.label} | Role: ${pad.role} | Max Safe: ${pad.maxVoltage}V`;
      this.elProbeBanner.classList.remove('hidden');
      return;
    }

    if (this.toolMode !== 'wire') return;

    // Auto-select recommended silicone color on first pad tap for ergonomic speed
    if (!this.activeFromPadId) {
      this.activeFromPadId = padId;
      this.selectWireColor(pad.recommendedColor);
      this.workbench.setActiveFromPad(padId, this.selectedColor);
      benchAudio.playPadSelect();
      androidBridge.hapticTick();
      this.showToast(`Wiring from ${pad.componentId.toUpperCase()} ${pad.label} — tap destination pad`);
      return;
    }

    if (this.activeFromPadId === padId) {
      this.clearSelection();
      return;
    }

    // Check duplicate wire between same pair
    const duplicate = this.wires.find(
      (w) =>
        (w.fromPadId === this.activeFromPadId && w.toPadId === padId) ||
        (w.fromPadId === padId && w.toPadId === this.activeFromPadId),
    );
    if (duplicate) {
      this.showToast('Wire already connects those two pads');
      this.clearSelection();
      return;
    }

    const fromPad = PAD_BY_ID[this.activeFromPadId];
    this.pushUndoSnapshot();
    this.wires.push({
      id: `user_w_${this.wireCounter++}`,
      fromPadId: this.activeFromPadId,
      toPadId: padId,
      color: this.selectedColor,
    });

    // Adding a wire invalidates previous continuity check (real bench discipline!)
    this.telemetry.continuityChecked = false;
    this.elContinuityBanner.classList.add('hidden');
    this.elHintBox.classList.add('hidden');
    this.workbench.setHintPads([]);

    this.activeFromPadId = null;
    this.workbench.setActiveFromPad(null, this.selectedColor);

    benchAudio.playSolderSnap();
    androidBridge.hapticTick();
    this.showToast(`Soldered ${fromPad.label} ↔ ${pad.label}`);
    this.recomputeAndRender();
  }

  private handleWireTap(wireId: string): void {
    const wire = this.wires.find((w) => w.id === wireId);
    if (!wire) return;

    const fromPad = PAD_BY_ID[wire.fromPadId];
    const toPad = PAD_BY_ID[wire.toPadId];

    if (this.toolMode === 'cut') {
      this.pushUndoSnapshot();
      this.wires = this.wires.filter((w) => w.id !== wireId);
      this.telemetry.continuityChecked = false;
      this.elContinuityBanner.classList.add('hidden');
      this.selectedWireId = null;
      this.workbench.setSelectedWire(null);
      benchAudio.playWireCut();
      androidBridge.hapticTick();
      this.showToast(`Cut wire ${fromPad?.label ?? ''} ↔ ${toPad?.label ?? ''}`);
      this.recomputeAndRender();
      return;
    }

    // In Probe or Wire mode, tapping an existing wire inspects it and offers a 1-tap cut action
    this.selectedWireId = wireId;
    this.workbench.setSelectedWire(wireId);
    benchAudio.playPadSelect();
    this.elProbeBanner.innerHTML = `<strong>WIRE INSPECT:</strong> ${fromPad?.componentId.toUpperCase()} ${fromPad?.label} ↔ ${toPad?.componentId.toUpperCase()} ${toPad?.label} (${wire.color}). <button id="btn-inline-cut" class="text-btn" type="button">Cut Wire</button>`;
    this.elProbeBanner.classList.remove('hidden');
    document.getElementById('btn-inline-cut')?.addEventListener('click', () => {
      if (!this.selectedWireId) return;
      const targetId = this.selectedWireId;
      this.pushUndoSnapshot();
      this.wires = this.wires.filter((w) => w.id !== targetId);
      this.telemetry.continuityChecked = false;
      this.elContinuityBanner.classList.add('hidden');
      this.elProbeBanner.classList.add('hidden');
      this.selectedWireId = null;
      this.workbench.setSelectedWire(null);
      benchAudio.playWireCut();
      androidBridge.hapticTick();
      this.recomputeAndRender();
    });
  }

  private handleContinuityCheck(): void {
    if (this.powered) {
      this.showToast('Cut battery power first before running a multimeter continuity test!');
      return;
    }

    const res = runContinuityCheck(this.wires);
    this.telemetry.continuityChecked = res.passed;

    this.elContinuityBanner.classList.remove('hidden', 'pass', 'fail');
    this.elContinuityBanner.classList.add(res.passed ? 'pass' : 'fail');
    this.elContinuityBanner.innerHTML = `<strong>METER: ${res.resistanceLabel}</strong><br/>${res.summary}`;

    if (res.passed) {
      benchAudio.playContinuityPass();
      androidBridge.hapticSuccess();
    } else {
      benchAudio.playContinuityShortBeep();
      androidBridge.hapticFault();
      this.workbench.setHintPads(res.shortedPadIds);
    }

    this.recomputeAndRender();
  }

  private toggleSmokeStopper(): void {
    this.smokeStopperEnabled = !this.smokeStopperEnabled;
    this.btnSmokeStopper.classList.toggle('active', this.smokeStopperEnabled);
    this.btnSmokeStopper.setAttribute('aria-pressed', String(this.smokeStopperEnabled));
    this.elStopperLabel.textContent = `Smoke Stopper: ${this.smokeStopperEnabled ? 'ON' : 'OFF'}`;
    benchAudio.playPadSelect();
    androidBridge.hapticTick();
    if (!this.smokeStopperEnabled) {
      this.showToast('Warning: Smoke Stopper OFF — shorts will burn hardware!');
    }
    this.recomputeAndRender();
  }

  private togglePower(): void {
    this.powered = !this.powered;
    const report = simulateCircuit(this.wires, {
      powered: this.powered,
      smokeStopperEnabled: this.smokeStopperEnabled,
    });

    if (this.powered) {
      if (report.smokeStopperTripped) {
        this.telemetry.smokeStopperProtected = true;
        benchAudio.playSmokeStopperTrip();
        androidBridge.hapticFault();
        this.showToast('SMOKE STOPPER TRIPPED! Hardware saved — fix critical fault.');
      } else if (report.magicSmoke) {
        this.telemetry.hadMagicSmoke = true;
        benchAudio.playMagicSmokeFault();
        androidBridge.hapticFault();
        this.showToast('MAGIC SMOKE! Unprotected fault damaged electronics — cut power!');
      } else if (report.subsystems.escPowered) {
        benchAudio.playEscStartupChime();
        androidBridge.hapticSuccess();
        this.showToast(
          report.faults.length === 0
            ? '4S LiPo energized cleanly!'
            : 'Powered on with non-critical wiring warnings.',
        );
      } else {
        benchAudio.playPadSelect();
        this.showToast('LiPo plugged in, but ESC is not yet wired to battery pads.');
      }
    } else {
      benchAudio.playWireCut();
      this.showToast('LiPo unplugged — bench safe.');
    }

    this.recomputeAndRender();
  }

  private triggerGuideHint(): void {
    const report = simulateCircuit(this.wires, {
      powered: this.powered,
      smokeStopperEnabled: this.smokeStopperEnabled,
    });
    const hint = getNextWireHint(
      this.activeLevel.id,
      this.wires,
      report,
      this.telemetry.continuityChecked,
    );
    this.elHintBox.textContent = `GUIDE: ${hint.message}`;
    this.elHintBox.classList.remove('hidden');
    this.workbench.setHintPads(hint.padIds);
    benchAudio.playPadSelect();
  }

  private recomputeAndRender(): void {
    const report = simulateCircuit(this.wires, {
      powered: this.powered,
      smokeStopperEnabled: this.smokeStopperEnabled,
    });

    this.workbench.syncCircuitState(this.wires, report);
    this.renderHud(report);
  }

  private renderHud(report: SimulationReport): void {
    const evalRes = this.activeLevel.evaluate(report, this.telemetry);
    const doneCount = evalRes.objectives.filter((o) => o.done).length;
    const rank = getTechnicianRank(this.progress.xp);

    this.elLevelLabel.textContent = this.activeLevel.isSandbox
      ? 'Sandbox Bench'
      : `Lvl ${this.activeLevel.number} · ${this.activeLevel.title}`;
    this.elProgressChip.textContent = `${doneCount}/${evalRes.objectives.length}`;
    this.elCoins.textContent = String(this.progress.coins);
    this.elRank.textContent = rank.title;

    this.elMissionTitle.textContent = this.activeLevel.title;
    this.elMissionSubtitle.textContent = this.activeLevel.subtitle;
    this.elRealWorldTip.textContent = `Bench Skill: ${this.activeLevel.realWorldTip}`;

    // Telemetry readout
    this.elTeleVolts.textContent = `${report.batteryVoltage.toFixed(1)}V`;
    this.elTeleAmps.textContent = `${report.estimatedCurrentAmps.toFixed(2)}A`;

    this.elTeleState.className = 'tele-value';
    if (!report.powered) {
      this.elTeleState.textContent = 'SAFE OFF';
      this.elTeleState.classList.add('state-off');
    } else if (report.smokeStopperTripped) {
      this.elTeleState.textContent = 'TRIPPED';
      this.elTeleState.classList.add('state-warn');
    } else if (report.magicSmoke) {
      this.elTeleState.textContent = 'SMOKE!';
      this.elTeleState.classList.add('state-danger');
    } else if (report.faults.length > 0) {
      this.elTeleState.textContent = 'WARN';
      this.elTeleState.classList.add('state-warn');
    } else if (report.subsystems.escPowered) {
      this.elTeleState.textContent = 'LIVE OK';
      this.elTeleState.classList.add('state-ok');
    } else {
      this.elTeleState.textContent = 'NO LOAD';
      this.elTeleState.classList.add('state-off');
    }

    // Power button visual state
    this.btnPower.classList.toggle('energized', report.powered && !report.magicSmoke && !report.smokeStopperTripped);
    this.btnPower.classList.toggle('faulted', report.magicSmoke || report.smokeStopperTripped);
    this.btnPower.setAttribute('aria-pressed', String(report.powered));
    this.elPowerLabel.textContent = report.powered ? 'CUT POWER' : 'POWER ON';

    // Fault cards
    if (report.faults.length > 0) {
      this.elFaultSection.classList.remove('hidden');
      this.elFaultList.innerHTML = report.faults
        .map(
          (f) => `
          <div class="fault-card ${f.severity}">
            <div class="fault-card-head">
              <span>${f.title}</span>
              <span class="fault-code-badge">${f.code}</span>
            </div>
            <div>${f.detail}</div>
            <div class="fault-fix">Fix: ${f.fixHint}</div>
          </div>`,
        )
        .join('');
    } else {
      this.elFaultSection.classList.add('hidden');
      this.elFaultList.innerHTML = '';
    }

    // Objectives checklist
    this.elObjectiveList.innerHTML = evalRes.objectives
      .map(
        (obj) => `
        <li class="objective-item ${obj.done ? 'done' : ''}">
          <span class="obj-check">${obj.done ? '✓' : ''}</span>
          <span>${obj.label}</span>
        </li>`,
      )
      .join('');

    // Trigger celebration & coin award once when a campaign level is newly completed
    if (evalRes.completed && !this.activeLevel.isSandbox && !this.levelCompletedShown && evalRes.stars > 0) {
      this.levelCompletedShown = true;
      const result = recordLevelCompletion(
        this.progress,
        this.activeLevel.id,
        evalRes.stars as 1 | 2 | 3,
        evalRes.coinsEarned,
      );
      this.progress = result.next;
      saveProgress(this.progress);
      this.elCoins.textContent = String(this.progress.coins);
      this.elRank.textContent = getTechnicianRank(this.progress.xp).title;

      benchAudio.playLevelComplete();
      androidBridge.hapticSuccess();
      this.openCompleteModal(evalRes.stars as 1 | 2 | 3, result.coinsDelta, result.xpDelta, evalRes.summary);
    }
  }

  private applyShopCosmetics(): void {
    const mat = SHOP_ITEMS.find((i) => i.id === this.progress.equippedMatId) ?? SHOP_ITEMS[0];
    const motor = SHOP_ITEMS.find((i) => i.id === this.progress.equippedMotorId) ?? SHOP_ITEMS[3];
    this.workbench.setShopCosmetics(mat.value, motor.value);
  }

  private openLevelsModal(): void {
    this.closeModals();
    const grid = document.getElementById('levels-grid')!;
    grid.innerHTML = '';

    for (const lvl of LEVELS) {
      const unlocked = isLevelUnlocked(this.progress, lvl.id);
      const record = this.progress.completedLevels[lvl.id];
      const starsStr = record ? '★'.repeat(record.stars) + '☆'.repeat(3 - record.stars) : '☆☆☆';

      const row = document.createElement('div');
      row.className = `level-row${lvl.id === this.activeLevel.id ? ' current' : ''}${unlocked ? '' : ' locked'}`;
      row.innerHTML = `
        <div>
          <div class="row-title">${lvl.isSandbox ? 'Sandbox' : `Lvl ${lvl.number}`} · ${lvl.title}</div>
          <div class="row-sub">${lvl.subtitle}</div>
          <div class="row-meta">${lvl.isSandbox ? 'Open Bench · Unlimited Wiring' : `${starsStr} · Reward: +${lvl.coinReward} coins · ${lvl.skillFocus}`}</div>
        </div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = unlocked ? 'pill-btn pill-primary' : 'util-btn';
      btn.disabled = !unlocked;
      btn.textContent = unlocked ? (lvl.id === this.activeLevel.id ? 'Active' : 'Start') : 'Locked';
      btn.addEventListener('click', () => {
        this.loadLevel(lvl.id);
        this.closeModals();
      });
      row.appendChild(btn);
      grid.appendChild(row);
    }

    this.modalBackdrop.classList.remove('hidden');
    this.modalLevels.classList.remove('hidden');
  }

  private openShopModal(): void {
    this.closeModals();
    document.getElementById('shop-coins-val')!.textContent = String(this.progress.coins);
    document.getElementById('shop-rank-val')!.textContent = getTechnicianRank(this.progress.xp).title;

    const grid = document.getElementById('shop-grid')!;
    grid.innerHTML = '';

    for (const item of SHOP_ITEMS) {
      const owned = this.progress.ownedShopIds.includes(item.id);
      const equipped =
        this.progress.equippedMatId === item.id || this.progress.equippedMotorId === item.id;

      const row = document.createElement('div');
      row.className = 'shop-row';
      row.innerHTML = `
        <div class="shop-row-left">
          <div class="shop-swatch" style="background:${item.value}"></div>
          <div>
            <div class="row-title">${item.name}</div>
            <div class="row-sub">${item.description}</div>
          </div>
        </div>
      `;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = equipped ? 'util-btn' : 'pill-btn pill-primary';
      btn.disabled = equipped || (!owned && this.progress.coins < item.cost);
      btn.textContent = equipped ? 'Equipped' : owned ? 'Equip' : `◈ ${item.cost}`;
      btn.addEventListener('click', () => {
        const res = purchaseOrEquipShopItem(this.progress, item.id);
        if (res.ok) {
          this.progress = res.next;
          saveProgress(this.progress);
          this.applyShopCosmetics();
          this.elCoins.textContent = String(this.progress.coins);
          benchAudio.playSolderSnap();
          androidBridge.hapticSuccess();
          this.openShopModal();
        }
        this.showToast(res.message);
      });
      row.appendChild(btn);
      grid.appendChild(row);
    }

    this.modalBackdrop.classList.remove('hidden');
    this.modalShop.classList.remove('hidden');
  }

  private openCompleteModal(stars: 1 | 2 | 3, coinsDelta: number, xpDelta: number, summary: string): void {
    this.closeModals();
    document.getElementById('complete-heading')!.textContent = `Level ${this.activeLevel.number} Passed!`;
    document.getElementById('complete-stars')!.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    document.getElementById('complete-summary')!.textContent = summary;
    document.getElementById('complete-rewards')!.textContent =
      coinsDelta > 0
        ? `+${coinsDelta} Coins  ·  +${xpDelta} Tech XP`
        : 'Mastered! Replay anytime or advance to the next build.';
    document.getElementById('complete-tip')!.textContent = `Real-World Transfer: ${this.activeLevel.realWorldTip}`;

    const hasNext = LEVELS.some((l) => l.number === this.activeLevel.number + 1);
    const nextBtn = document.getElementById('btn-complete-next')!;
    nextBtn.classList.toggle('hidden', !hasNext);

    this.modalBackdrop.classList.remove('hidden');
    this.modalComplete.classList.remove('hidden');
  }

  private closeModals(): void {
    this.modalBackdrop.classList.add('hidden');
    this.modalLevels.classList.add('hidden');
    this.modalShop.classList.add('hidden');
    this.modalComplete.classList.add('hidden');
  }

  private showToast(msg: string): void {
    this.elToast.textContent = msg;
    this.elToast.classList.remove('hidden');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.elToast.classList.add('hidden');
    }, 2800);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new DronePlayApp();
});
