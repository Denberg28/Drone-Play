# AGENTS.md — Drone Play

Aligned with `Denberg28/Agents_md` (`v1.4`) and tailored for **Drone Play** (`Denberg28/Drone-Play`).

## Project Identity & Scope

- **App:** Drone Play — offline Android 3D FPV drone assembly, live wiring, and electrical fault simulator with gamified exercises, coins, and progression.
- **Repository:** `Denberg28/Drone-Play` (public)
- **Target Platform:** Android smartphones (`minSdk 26`, `targetSdk 35`), 100% offline at runtime.
- **Architecture:** Native Kotlin Android shell (`android/`) hosting an offline bundled TypeScript + Three.js 3D workbench and deterministic electrical circuit/fault engine (`web/`), served locally via `WebViewAssetLoader` (no internet permission).
- **Package ID:** `com.denberg28.droneplay` (preserve package identity and signing continuity across updates).

## Engineering & Safety Rules

1. **Real-world electrical accuracy first:** Fault checks (`SHORT_CIRCUIT`, `REVERSE_POLARITY`, `OVERVOLTAGE`, `UART_CROSSOVER_ERROR`, `I2C_SWAP_ERROR`, `MOTOR_PHASE_ERROR`, `MISSING_GROUND`) and Betaflight motor ordering (`M1` Rear-Right CW, `M2` Front-Right CCW, `M3` Rear-Left CCW, `M4` Front-Left CW) must reflect real FPV quadcopter wiring practices so player habits transfer safely to physical hardware.
2. **Deterministic simulation core:** Keep electrical netlist solving and fault detection in pure, DOM-free TypeScript under `web/src/sim/` with automated Vitest coverage. Never duplicate circuit rules in UI or 3D scene code.
3. **100% Offline guarantee:** Never introduce runtime CDN links, external fonts, analytics SDKs, or cloud account requirements. All web/3D assets must bundle cleanly into `android/app/src/main/assets/www/`.
4. **Code sections & manual edits:** Group tunable code into readable, blank-line-separated sections with searchable headings (e.g. `UI — Theme colors`, `Sim — Electrical safety thresholds`, `3D — Component layout`). Maintain `docs/CODE_EDIT_GUIDE.md` whenever tunable settings change.
5. **Branch & PR workflow:** Do not modify `main` directly after initial baseline initialization. Develop on feature branches and submit reviewed PRs. Public releases require explicit approval and passing QA gates in `docs/TESTING.md`.
6. **Honest evidence:** Record `PASS`, `FAIL`, `NOT TESTED`, `BLOCKED`, or `N/A` with actual commands and commit hashes. Label evidence accurately (`build verified`, `simulator tested`, `hardware tested`).

## Standard Commands

- **Web tests & build:**
  ```bash
  cd web && npm ci && npm run typecheck && npm test && npm run build
  ```
- **Sync bundled web app into Android assets:**
  ```bash
  ./scripts/sync-web-to-android.sh
  ```
- **Android unit tests & Debug APK:**
  ```bash
  cd android && ./gradlew testDebugUnitTest assembleDebug
  ```
