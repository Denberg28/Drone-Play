# Testing & QA Evidence — Drone Play

Aligned with `AGENTS.md` QA gates (A–F). Evidence labels distinguish **reviewed**, **build verified**, **simulator tested**, and **hardware tested**.

## 1. Automated Verification Commands

```bash
# Web TypeScript typecheck, electrical/game unit tests, and offline production bundle
cd web && npm ci && npm run typecheck && npm test && npm run build

# Sync offline bundle into Android assets
./scripts/sync-web-to-android.sh

# Android JVM unit tests and Debug APK assembly
cd android && gradle testDebugUnitTest assembleDebug --no-daemon
```

## 2. QA Gate Status (`v0.4.0-mvp` — Drone Build, branch `feat/v0.4-analog-fpv-servo-tiers-shop`)

| Gate | Check | Status | Evidence Label | Observed Result |
| --- | --- | --- | --- | --- |
| A — Source/build | `web`: `tsc --noEmit` + `vite build` | **PASS** | build verified | 0 TS errors; offline dist bundle (`index.html`, CSS, JS — 166.43 kB gzipped). |
| A — Source/build | `android`: `gradle assembleDebug` | **PASS** | build verified | 0 warnings/errors; `app-debug.apk` (`Drone Build`, `versionCode 6`, `0.4.0-mvp`, local SHA-256 `ebd52a40130e2476ecb1e6ccec044e3fbec156e7f8da5b008b9566f493d3433c`, minimalistic adaptive launcher icon). |
| B — Behavior | `web`: `vitest run` (`circuitEngine.test.ts`, `levels.test.ts`) | **PASS** | simulator tested | 14/14 tests passed including Analog Camera (`5V/G/CAM`), 5.8GHz VTX + SmartAudio (`9V/G/VTX/T1`), 9g PWM Servo (`5V/G/S9`), `VIDEO_SIGNAL_ERROR` / `VTX_CONTROL_ERROR`, 12 exercises across 4 difficulty tiers + Sandbox, and 18 Bench Shop items across 4 categories. |
| B — Behavior | `android`: `gradle testDebugUnitTest` (`DronePlayConfigTest.kt`) | **PASS** | build verified | Verified `OfflineAssetPolicy` local-only allowlist. |
| C — Regression | `v0.3.1-mvp` → `v0.4.0-mvp` compatibility | **PASS** | simulator tested | Package ID `com.denberg28.droneplay` preserved (`versionCode` 5 → 6); legacy level IDs & offline `localStorage` state remain 100% compatible. |
| D — Integration | Browser 3D WebGL visual check (`390×844` Spread Top + 3D Stack + Modals) | **PASS** | simulator tested | Zero console/page errors; verified dead-center `±1.65` M3 standoff + hex nut fit through both ESC and FC yellow grommets, corner LED pads `D1–D4`, 3D Camera/VTX/Servo models, tiered Levels tabs, and 18-item Shop tabs. |
| E — Physical Device / HIL | Real Android smartphone validation (`v0.4.0-mvp`) | **BLOCKED** | not tested on `v0.4.0-mvp` (previous `v0.3.1-mvp` ran on user's Android phone) | Re-verify `v0.4.0-mvp` on physical handset using checklist below before stable release. |
| F — Delivery | Versioned Debug APK (`0.4.0-mvp`), GitHub Actions release pipeline | **PASS** | build verified | Automated `.github/workflows/release.yml` publishes `drone-play-v0.4.0-mvp-debug.apk` + `SHA256SUMS.txt` on tag push. |

## 3. Physical Android Smartphone Validation Procedure (Gate E — Required Before Stable Release)

1. **Install in Airplane Mode:**
   - Install `app-debug.apk` on an Android 8.0+ (API 26–35) smartphone via `adb install -r app-debug.apk`.
   - Enable **Airplane Mode** (Wi-Fi & Mobile Data OFF) and launch **Drone Play**.
   - **Pass criterion:** App launches directly into the 3D ESD workbench with zero blank screen, zero network prompts, and crisp pad labels.
2. **Touch Wiring & Haptics:**
   - In Level 1, tap `LIPO+` → `BAT+`, `LIPO-` → `BAT-`, `ESC VBAT` → `FC VBAT`, `ESC GND` → `FC GND`.
   - Confirm tactile vibration ticks on pad tap/solder, smooth 1-finger orbit and 2-finger pinch zoom.
3. **Fault & Safety Habit Verification:**
   - Intentionally wire `BAT+` → `BAT-`, run **Continuity** (confirm alarm beep + failure banner), keep **Smoke Stopper ON**, tap **POWER ON** (confirm safe trip + fault haptic), then test **Smoke Stopper OFF** (confirm 3D sparks/smoke plume), cut the short, and complete Level 1 with 3★ (`+125 coins`).
4. **Offline Persistence & Lifecycle:**
   - Purchase a Bench Shop item, rotate the phone between portrait and landscape (confirm session does not reset), background the app for 10 seconds, resume, and force-close/relaunch (confirm coins, unlocked Level 2, and equipped cosmetic persist offline).
