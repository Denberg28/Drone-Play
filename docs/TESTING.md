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

## 2. QA Gate Status (`v0.5.0-mvp` — Drone Build, branch `feat/v0.5-all-pads-tx-cwccw-reference`)

| Gate | Check | Status | Evidence Label | Observed Result |
| --- | --- | --- | --- | --- |
| A — Source/build | `web`: `tsc --noEmit` + `vite build` | **PASS** | build verified | 0 TS errors; offline dist bundle (`index.html`, CSS, JS — 175.12 kB gzipped). |
| A — Source/build | `android`: `gradle assembleDebug` | **PASS** | build verified | 0 warnings/errors; `app-debug.apk` (`Drone Build`, `versionCode 7`, `0.5.0-mvp`, local SHA-256 `30bbc7d93d6a49480c8f11ba9e55b2ea6879a64f6e070ca490cf9071ade852f0`). |
| B — Behavior | `web`: `vitest run` (`circuitEngine.test.ts`, `levels.test.ts`) | **PASS** | simulator tested | **18/18 tests passed** covering all 53 SpeedyBee F405 V4 & ESC `T`/`C` pads (`D1–D4`, `5V`, `G`, `M5–M8`, `S9`, `BAT`, `3V3`, `SBUS`), RC Radio Transmitter bind/arm/throttle/VTX SmartAudio/AUX2 exercises, 14 structured exercises across 4 tiers, 18 Bench Shop items, and unlockable zero-fault `FULL_BUILD_REFERENCE_WIRES` Master Reference Sample. |
| B — Behavior | `android`: `gradle testDebugUnitTest` (`DronePlayConfigTest.kt`) | **PASS** | build verified | Verified `OfflineAssetPolicy` local-only allowlist. |
| C — Regression | `v0.4.0-mvp` → `v0.5.0-mvp` compatibility | **PASS** | simulator tested | Package ID `com.denberg28.droneplay` preserved (`versionCode` 6 → 7); legacy level IDs & offline `localStorage` state remain 100% compatible. |
| D — Integration | Browser 3D WebGL visual check (`390×844` Spread Top + Sandbox + Modals) | **PASS** | simulator tested | 0 console/page errors; visually verified all 53 interactive SpeedyBee F405 V4 pads (incl. `D1–D4`, `5V`, `G`, `T`, `C`, `S9`, `M5–M8`), 3D curved `CW ↻` (orange) / `CCW ↺` (cyan) motor rotation rings & badges, RC Transmitter strip, Motor Rotation HUD strip, and Reference tier lock progress (`0/14 done`). |
| E — Physical Device / HIL | Real Android smartphone validation (`v0.5.0-mvp`) | **BLOCKED** | not tested on `v0.5.0-mvp` (previous builds ran on user's Android phone) | Re-verify `v0.5.0-mvp` on physical handset using checklist below before stable release. |
| F — Delivery | Versioned Debug APK (`0.5.0-mvp`), GitHub Actions release pipeline | **PASS** | build verified | Automated `.github/workflows/release.yml` publishes `drone-play-v0.5.0-mvp-debug.apk` + `SHA256SUMS.txt` on tag push. |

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
