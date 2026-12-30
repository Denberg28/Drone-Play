# Drone Play

**Drone Play** is a 100% offline Android 3D FPV drone assembly, live wiring, and electrical fault simulator inspired by interactive breadboard simulators. Built to transfer directly to real-world FPV drone building, players solder live 3D silicone wires between a 4S LiPo battery, 4-in-1 ESC, F7 Flight Controller, 4 brushless 2306 motors, ELRS 2.4GHz receiver, and M10 GPS + Compass module — learning continuity testing, Smoke Stopper safety, polarity/voltage discipline, UART crossover, and Betaflight motor layout before touching a physical soldering iron.

## Features (MVP `v0.1.0-mvp`)

- **Interactive 3D FPV Workbench (Three.js + WebGL):** Smooth orbit/pan/zoom camera, ergonomic **Spread Bench View** (easy smartphone touch soldering) and **3D Quad Stack View** (assembled 5-inch carbon X-frame inspection), top-down camera preset, and labeled copper solder pads.
- **Live Wire Manipulation:** Tap pad-to-pad to solder arched 3D silicone wires in 7 standard FPV colors (auto-suggested by pad role), tap wires to inspect or 1-tap cut, plus Undo and Reset.
- **Real-World Electrical Fault Engine:**
  - `SHORT_CIRCUIT` (direct `BAT+`/`BAT-`, `VBAT`/`GND`, `5V`/`GND`, or motor phase-to-power shorts)
  - `REVERSE_POLARITY` (LiPo reversed on ESC, ESC→FC swapped, ELRS/GPS `5V`↔`GND` reversed)
  - `OVERVOLTAGE` (`16.8V` 4S VBAT accidentally routed to `5V` or logic pads)
  - `UART_CROSSOVER_ERROR` (`TX→TX` / `RX→RX` detection with real-world crossover guidance)
  - `I2C_SWAP_ERROR` (`SDA↔SCL` swap detection explaining straight-through I2C)
  - `MOTOR_PHASE_ERROR` & `SIGNAL_MISMATCH` (Betaflight `M1–M4` mapping & 3-phase brushless rules)
  - `MISSING_GROUND` (floating power/data return warnings)
- **Bench Safety Habits:** Multimeter **Continuity Check** alarm before energizing, inline **Smoke Stopper** current limiter toggle (trips safely to save hardware vs. unprotected sparks & magic smoke!), and authentic procedural BLHeli ESC startup chimes + Android haptic feedback.
- **Game Progression & Economy (100% Offline):**
  - 6 progressive exercises (Power Bus → 4× Brushless Motors → ELRS UART1 → M10 GPS+Compass → Fault Finder Rescue → Full 5" Master Build) + **Free-Build Sandbox Bench**.
  - 3-Star ratings (3★ requires Continuity Check + Smoke Stopper + Zero Faults), Coin rewards, Technician Ranks, and an offline **Bench Shop** for ESD mat themes and CNC anodized 2306 motor bells.

## Quick Start & Build Commands

### Prerequisites
- Node.js 22+ & npm
- JDK 21 (or 17+)
- Android SDK (`compileSdk 35`, `build-tools 35.0.0`) & Gradle 8.8+

### 1. Test & Build the 3D Web Workbench
```bash
cd web
npm ci
npm run typecheck
npm test
npm run build
```

### 2. Sync Offline Bundle into Android & Build Debug APK
```bash
./scripts/sync-web-to-android.sh
cd android
gradle testDebugUnitTest assembleDebug
```
The installable Debug APK is generated at:
`android/app/build/outputs/apk/debug/app-debug.apk`

### 3. Install on an Android Smartphone (USB ADB)
```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```
To roll back to a previous build, uninstall (`adb uninstall com.denberg28.droneplay`) or install the archived prior APK version with `adb install -r -d <previous.apk>`.

## Documentation

- [AGENTS.md](AGENTS.md) — Engineering workflow, safety rules, and verification standards
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System design, electrical netlist rules, and offline Android security boundary
- [docs/CODE_EDIT_GUIDE.md](docs/CODE_EDIT_GUIDE.md) — Quick map of tunable theme, electrical threshold, level, and 3D layout settings
- [docs/TESTING.md](docs/TESTING.md) — QA gates (A–F), automated checks, physical Android device checklist, and recorded evidence
- [CHANGELOG.md](CHANGELOG.md) — Version history
