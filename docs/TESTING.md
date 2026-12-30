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

## 2. QA Gate Status (`v0.2.1-mvp`, branch `feat/authentic-speedybee-pads`)

| Gate | Check | Status | Evidence Label | Observed Result |
| --- | --- | --- | --- | --- |
| A — Source/build | `web`: `tsc --noEmit` + `vite build` | **PASS** | build verified | 0 TS errors; offline dist bundle (`index.html`, CSS, JS — 158.49 kB gzipped). |
| A — Source/build | `android`: `gradle assembleDebug` | **PASS** | build verified | 0 warnings/errors; `app-debug.apk` (`versionCode 3`, `0.2.1-mvp`, 3.6 MB, local SHA-256 `168915bf75a3e546555c9cd5cb8bd1a134a520d1ed3cca44d35dda1f79534296`). |
| B — Behavior | `web`: `vitest run` (`circuitEngine.test.ts`, `levels.test.ts`) | **PASS** | simulator tested | 11/11 tests passed including exact physical pad coordinates & silkscreens for SpeedyBee F405 V4, SpeedyBee F405 WING APP, TBS Lucid H743 Wing, HGLRC M100-5883, and Walksnail WS-M181. |
| B — Behavior | `android`: `gradle testDebugUnitTest` (`DronePlayConfigTest.kt`) | **PASS** | build verified | Verified `OfflineAssetPolicy` local-only allowlist. |
| C — Regression | `v0.2.0-mvp` → `v0.2.1-mvp` compatibility | **PASS** | simulator tested | Package ID `com.denberg28.droneplay` preserved (`versionCode` 2 → 3); offline `localStorage` state compatible. |
| D — Integration | Browser 3D WebGL visual check (`1280×712` Top view) | **PASS** | simulator tested | Zero console/page errors; verified exact SpeedyBee F405 V4 & F405 WING APP pad layouts, yellow grommets, and BLS 55A ESC `BAT-`/`BAT+` alignment. |
| E — Physical Device / HIL | Real Android smartphone validation (`v0.2.1-mvp`) | **BLOCKED** | not tested on `v0.2.1-mvp` (previous `v0.1.0-mvp` ran on user's Android phone) | Re-verify `v0.2.1-mvp` on physical handset using checklist below before stable release. |
| F — Delivery | Versioned Debug APK (`0.2.1-mvp`), GitHub Actions release pipeline | **PASS** | build verified | Automated `.github/workflows/release.yml` publishes `drone-play-v0.2.1-mvp-debug.apk` + `SHA256SUMS.txt` on tag push. |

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
