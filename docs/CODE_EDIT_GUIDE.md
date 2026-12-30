# Code Edit & Tuning Guide

Quick map of frequently adjusted settings in **Drone Play**, linking desired outcomes directly to their authoritative source symbols and verification checks.

| Desired result | File | Section / Symbol / Property | Edit, units & scope | Related settings & check |
| --- | --- | --- | --- | --- |
| Change HUD theme colors, spacing, or typography | `web/src/styles/main.css` | `UI — Theme colors` (`:root` CSS variables) | Hex/RGBA colors, `px` spacing/radii; global HUD scope | Verify dark-theme contrast in desktop & mobile width (`<= 680px`) |
| Adjust 4S battery voltage or 5V BEC overvoltage limits | `web/src/sim/hardwareCatalog.ts` | `Sim — Electrical safety thresholds` (`BATTERY_FULL_VOLTS`, `BEC_5V_VOLTS`, `LOGIC_MAX_VOLTS`) | Volts (`V`); applies to `simulateCircuit` overvoltage checks & HUD telemetry | Rerun `cd web && npm test` (`circuitEngine.test.ts`) |
| Change 3D silicone wire colors or labels | `web/src/sim/hardwareCatalog.ts` | `UI — Wire silicone insulation palette` (`WIRE_COLOR_HEX`, `WIRE_COLOR_LABELS`) | Hex strings; updates 3D tubes and bottom swatch buttons | Keep `red` (+V) and `black` (GND) visually unambiguous |
| Move 3D components or solder pad coordinates | `web/src/sim/hardwareCatalog.ts` | `3D — Hardware component catalog` (`HARDWARE_CATALOG`, `spreadPos`, `stackPos`, `localPos`) | Scene units (`1 unit = 10mm`); updates pad snapping & 3D arcs | Inspect both **Spread** and **Stack** views in browser |
| Tune exercise coin rewards, pre-placed faults, or pass rules | `web/src/game/levels.ts` | `Game — Exercise definitions` (`LEVELS`, `SHOP_ITEMS`, `computeStarsAndCoins`) | Integer coins & objective predicates; affects campaign & Bench Shop | Rerun `cd web && npm test` (`levels.test.ts`) |
| Adjust technician rank XP thresholds | `web/src/game/progression.ts` | `TECHNICIAN_RANKS` | Integer XP thresholds; local progression display | Rerun `cd web && npm test` |
| Change Android package version or SDK levels | `android/app/build.gradle.kts` | `Android — Package identity and SDK configuration` (`versionCode`, `versionName`, `minSdk`, `targetSdk`) | Keep `applicationId = "com.denberg28.droneplay"` unchanged for upgrade continuity | Run `cd android && gradle testDebugUnitTest assembleDebug` |
| Change offline WebView allowed URL policy | `android/app/src/main/java/com/denberg28/droneplay/OfflineAssetPolicy.kt` | `Security — Strict offline asset host allowlist` (`OfflineAssetPolicy`) | Scheme/host/prefix allowlist; must remain local-only | Run `cd android && gradle testDebugUnitTest` (`DronePlayConfigTest`) |
