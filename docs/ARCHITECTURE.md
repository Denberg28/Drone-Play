# Drone Play — Architecture

## 1. Layered Offline Architecture

Drone Play separates deterministic electrical physics, game progression, 3D rendering, and Android platform hosting into clean, directional modules:

```
┌──────────────────────────────────────────────────────────┐
│ Android Kotlin Shell (android/)                          │
│ - MainActivity.kt (Immersive WebView + WebViewAssetLoader)│
│ - OfflineAssetPolicy.kt (Blocks all external/file URLs)  │
│ - DronePlayBridge (Native VibrationEffect haptics)       │
└─────────────────────────┬────────────────────────────────┘
                          │ Bundled local assets (assets/www/)
┌─────────────────────────▼────────────────────────────────┐
│ Web 3D Workbench & Controller (web/src/main.ts)          │
│ - DroneWorkbench3D.ts (Three.js 3D scene, wires, sparks) │
│ - benchAudio.ts (Procedural Web Audio ESC/meter tones)   │
└──────────┬─────────────────────────────┬─────────────────┘
           │                             │
┌──────────▼──────────────┐   ┌──────────▼────────────────┐
│ Game Progression & Shop │   │ Deterministic Circuit Sim │
│ (web/src/game/)         │   │ (web/src/sim/)            │
│ - levels.ts (6 + Sand.) │   │ - hardwareCatalog.ts      │
│ - progression.ts (local)│   │ - circuitEngine.ts        │
│ - wireHints.ts          │   │   (Pure TS, DOM-free)     │
└─────────────────────────┘   └───────────────────────────┘
```

## 2. Electrical Simulation Rules (`web/src/sim/circuitEngine.ts`)

1. **Netlist Resolution:** Combines user wires with `INTERNAL_BOARD_BRIDGES` (ESC `BAT+↔VBAT`, ESC `BAT-↔GND`, FC shared ground plane across Power/UART1/UART2, and shared FC `5V` BEC rail) using a disjoint-set Union-Find graph.
2. **Pre-Power Continuity (`runContinuityCheck`):** Probes `battery:pos`/`esc:bat_pos`/`fc:vbat` against `GND`, checks `5V` against `GND`, checks `VBAT` bridged to `5V`, and detects reversed LiPo polarity before power is applied.
3. **Fault Classification (`simulateCircuit`):**
   - **Critical faults** (`SHORT_CIRCUIT`, `REVERSE_POLARITY`, `OVERVOLTAGE`, motor phase-to-power short):
     - If `smokeStopperEnabled === true`, clamps current at `1.00A`, sets `smokeStopperTripped = true`, and prevents board damage (`damagedComponents = []`).
     - If `smokeStopperEnabled === false`, simulates surge current (`48.50A`), sets `magicSmoke = true`, and populates `damagedComponents` so the 3D scene emits sparks & smoke on the exact affected boards.
   - **Warning faults** (`UART_CROSSOVER_ERROR`, `I2C_SWAP_ERROR`, `MOTOR_PHASE_ERROR`, `SIGNAL_MISMATCH`, `MISSING_GROUND`): prevents the affected subsystem from linking/spinning and surfaces a real-world fix hint.
4. **Betaflight Motor Layout & 3-Phase Accuracy:**
   - Motor 1: Rear-Right (`CW`), Motor 2: Front-Right (`CCW`), Motor 3: Rear-Left (`CCW`), Motor 4: Front-Left (`CW`).
   - Any permutation of 3-phase leads `(A, B, C)` on the motor's matching ESC bank (`M1A/B/C`) is accepted as electrically valid, reflecting real brushless ESC behavior.

## 3. Offline Security & Lifecycle Guarantees (`android/`)

- **Zero Network Permissions:** `AndroidManifest.xml` declares only `android.permission.VIBRATE` (no `INTERNET` permission).
- **Strict Origin Allowlist:** `OfflineAssetPolicy` allows only `https://appassets.androidplatform.net/assets/*` served locally via AndroidX `WebViewAssetLoader`. `allowFileAccess` and `allowContentAccess` are disabled.
- **Orientation & Background Safety:** `MainActivity` retains WebView state across screen rotations (`configChanges`) and invokes `window.__dronePlaySetPaused(true/false)` on `onPause()`/`onResume()` to halt WebGL rendering in the background.
- **Local Persistence:** Coins, stars, unlocked levels, and equipped Bench Shop cosmetics persist offline via WebView `localStorage` (`drone_play_progress_v1`).
