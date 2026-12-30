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

## 2. QA Gate Status (`v0.7.0-mvp` — Drone Build, branch `feat/v0.7-ut136b-multimeter-landscape-fix`)

| Gate | Check | Status | Evidence Label | Observed Result |
| --- | --- | --- | --- | --- |
| A — Source/build | `web`: `tsc --noEmit` + `vite build` | **PASS** | build verified | 0 TS errors; offline dist bundle (`index.html`, CSS, JS — 182.86 kB gzipped). |
| A — Source/build | `android`: `gradle assembleDebug` | **PASS** | build verified | 0 warnings/errors; `app-debug.apk` (`Drone Build`, `versionCode 9`, `0.7.0-mvp`, local SHA-256 `3c12b0f7bf6cf96df53200a327a0ca20888b08cfe82ca2d3f8838fe58c764e64`). |
| B — Behavior | `web`: `vitest run` (`circuitEngine.test.ts`, `levels.test.ts`) | **PASS** | simulator tested | **21/21 tests passed** covering `measureWithMultimeter` (UNI-T UT136B+ Continuity cap-chirp/`0.2 Ω` short/`LIVE!` guard/`0.3 Ω` stator, `V⎓ DC` signed `+16.80V`/`-16.80V`/`5.00V`, `▶| Diode` `0.482V` body-diode drop, `Ω` `4.70kΩ` I2C pull-up), all 61 SpeedyBee F405 V4 pads, motor reversal, 14 exercises, and Master Reference. |
| B — Behavior | `android`: `gradle testDebugUnitTest` (`DronePlayConfigTest.kt`) | **PASS** | build verified | Verified `OfflineAssetPolicy` local-only allowlist. |
| C — Regression | `v0.6.0-mvp` → `v0.7.0-mvp` compatibility | **PASS** | simulator tested | Package ID `com.denberg28.droneplay` preserved (`versionCode` 8 → 9); existing level IDs & offline `localStorage` state remain 100% compatible. |
| D — Integration | Browser 3D WebGL visual check (`844×390` Landscape Studio + UNI-T UT136B+ + Zero-Fog) | **PASS** | simulator tested | 0 console/page errors; visually verified single-row `38px` top ribbon, `148px` right-side vertical studio rail (zero bottom bar blocking bench), zero-fog full-contrast 3D bench, and live floating UNI-T UT136B+ (`OL Ω` cap-chirp, `0.482 V` diode drop on lead swap, backlit LCD, and 3D Red `+` / Black `−` test probes on `ESC BAT+`/`BAT-`). |
| E — Physical Device / HIL | Real Android smartphone validation (`v0.7.0-mvp`) | **BLOCKED** | not tested on `v0.7.0-mvp` (`v0.6.0-mvp` tested by user on Android phone) | Re-verify `v0.7.0-mvp` on physical handset in both portrait & landscape before stable release. |
| F — Delivery | Versioned Debug APK (`0.7.0-mvp`), GitHub Actions release pipeline | **PASS** | build verified | Automated `.github/workflows/release.yml` publishes `drone-play-v0.7.0-mvp-debug.apk` + `SHA256SUMS.txt` on tag push. |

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
