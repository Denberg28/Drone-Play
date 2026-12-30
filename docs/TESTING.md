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

## 2. QA Gate Status (`v0.3.0-mvp`, branch `feat/schematic-audit-excel-ui`)

| Gate | Check | Status | Evidence Label | Observed Result |
| --- | --- | --- | --- | --- |
| A — Source/build | `web`: `tsc --noEmit` + `vite build` | **PASS** | build verified | 0 TS errors; offline dist bundle (`index.html`, CSS, JS — 157.37 kB gzipped). |
| A — Source/build | `android`: `gradle assembleDebug` | **PASS** | build verified | 0 warnings/errors; `app-debug.apk` (`versionCode 4`, `0.3.0-mvp`, local SHA-256 `ee7d3a1d870d2fa9b2c43247eb7af24c10946dfbb6389a5da2cf69d2332c903f`). |
| B — Behavior | `web`: `vitest run` (`circuitEngine.test.ts`, `levels.test.ts`) | **PASS** | simulator tested | 11/11 tests passed including audited schematic pad coordinates & ordering for SpeedyBee F405 V4 (`G/4V5/R2/T2`, staggered `SDA/SCL` above `4V5/G/T6/R6/9V`, `M4..M1/BAT/GND`), SpeedyBee F405 WING APP (`9V/SCL/4V5/T3/R3/GND/SDA`, `T1/R1/4V5/GND`, `S1..S4/BAT+/GND`), BLS 55A ESC (`S4..S1/VBAT/GND`), HGLRC M100-5883, and Walksnail WS-M181. |
| B — Behavior | `android`: `gradle testDebugUnitTest` (`DronePlayConfigTest.kt`) | **PASS** | build verified | Verified `OfflineAssetPolicy` local-only allowlist. |
| C — Regression | `v0.2.1-mvp` → `v0.3.0-mvp` compatibility | **PASS** | simulator tested | Package ID `com.denberg28.droneplay` preserved (`versionCode` 3 → 4); offline `localStorage` state compatible. |
| D — Integration | Browser 3D WebGL visual check (`390×844` portrait Top view) | **PASS** | simulator tested | Zero console/page errors; verified flat Microsoft Excel HUD, flat printed-on-PCB pad silkscreens (zero floating sprites), clean ESC corner silkscreen clearance (`S4`/`M4A`, `GND`/`M2A`), clean `T2` mounting-hole clearance, and unobstructed `4S LiPo 16.8V · XT60` badge. |
| E — Physical Device / HIL | Real Android smartphone validation (`v0.3.0-mvp`) | **BLOCKED** | not tested on `v0.3.0-mvp` (previous builds ran on user's Android phone) | Re-verify `v0.3.0-mvp` on physical handset using checklist below before stable release. |
| F — Delivery | Versioned Debug APK (`0.3.0-mvp`), GitHub Actions release pipeline | **PASS** | build verified | Automated `.github/workflows/release.yml` publishes `drone-play-v0.3.0-mvp-debug.apk` + `SHA256SUMS.txt` on tag push. |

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
