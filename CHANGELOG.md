# Changelog

All notable changes to **Drone Play** are documented in this file.

## [0.1.0-mvp] - 2026-12-30 (Test Candidate / Draft PR)

### Added
- Deterministic FPV electrical circuit & fault simulation engine (`web/src/sim/`):
  - Full 5-inch FPV component catalog (`4S LiPo`, `45A 4-in-1 ESC`, `F722 FC`, `4× 2306 Brushless Motors`, `ELRS 2.4GHz RX`, `M10 GPS + Compass`).
  - Union-Find electrical netlist solver with internal PCB copper traces (ESC VBAT/GND bus, FC common ground plane and 5V BEC rail).
  - Pre-power Multimeter Continuity Test (`runContinuityCheck`) and live Smoke Stopper current-limiting vs. unprotected Magic Smoke simulation (`simulateCircuit`).
  - Fault detectors: `SHORT_CIRCUIT`, `REVERSE_POLARITY`, `OVERVOLTAGE`, `UART_CROSSOVER_ERROR`, `I2C_SWAP_ERROR`, `MOTOR_PHASE_ERROR`, `SIGNAL_MISMATCH`, `MISSING_GROUND`.
- Interactive 3D Three.js FPV workbench (`web/src/scene/DroneWorkbench3D.ts`):
  - Spread Bench View & Stacked 5" Carbon-Fiber Quad View morphing, top-down camera preset, touch-friendly solder pad hit targets, live rubberband preview, curved 3D silicone wires, spinning motors in Betaflight CW/CCW order, and 3D spark/smoke fault particles.
- Gamified exercises, coin rewards, technician ranks, guided wire hints, and offline Bench Shop (`web/src/game/`).
- Procedural offline Web Audio workbench cues (`web/src/audio/benchAudio.ts`) including BLHeli ESC startup chimes and multimeter continuity alarms.
- Native Kotlin Android shell (`android/`) with zero `INTERNET` permission, `WebViewAssetLoader` offline origin allowlist, `DronePlayAndroid` haptic feedback bridge, lifecycle WebGL pause/resume, and adaptive vector launcher icon.
- Automated Vitest + JUnit test suites and GitHub Actions CI workflow (`.github/workflows/ci.yml`).
