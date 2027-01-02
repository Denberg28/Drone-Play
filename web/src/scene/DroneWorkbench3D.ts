import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  COMPONENT_BY_ID,
  DEFAULT_HARDWARE_SELECTION,
  FC_BOARD_PROFILES,
  getEffectivePadLabel,
  getEffectivePadLocalPos,
  getPackFullVoltage,
  GPS_MODULE_PROFILES,
  HARDWARE_CATALOG,
  isPadPresentOnActiveBoard,
  PAD_BY_ID,
  STACK_HOLE_OFFSET,
  WIRE_COLOR_HEX,
  WIRE_GAUGE_META,
} from '../sim/hardwareCatalog';
import type {
  ComponentDef,
  ComponentId,
  HardwareSelection,
  PackCells,
  PadDef,
  SimulationReport,
  Vec3,
  Wire,
  WireColor,
} from '../sim/types';

/* 3D — Interactive FPV Drone Workbench Renderer (Three.js)
   Supports:
   - Vertical Spine Spread layout & aligned 30.5×30.5mm M3 Stacked 5-inch Quadcopter View
   - Dynamic real-world FC/GPS profiles with 100% interactive solder pads (zero dead pads)
   - Analog FPV Camera + 5.8GHz VTX + animated 9g PWM Micro Servo + Low-ESR 1000µF 35V Capacitor
   - Crisp 3D CW/CCW motor rotation indicator rings + throttle-responsive rotor spin
   - Tap-to-Route multi-waypoint 3D silicone wires (CatmullRomCurve3) with realistic AWG thickness. */

export type ViewLayout = 'spread' | 'stack';
export type BenchToolMode = 'wire' | 'cut' | 'probe';

export interface WorkbenchCallbacks {
  onPadTap: (padId: string) => void;
  onWireTap: (wireId: string) => void;
  onBenchWaypointTap: (point: Vec3) => void;
  onEmptyTap: () => void;
  onMeterProbeTap?: (slot: 'red' | 'black') => void;
}

interface PadVisual {
  pad: PadDef;
  group: THREE.Group;
  metalMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
  labelMesh: THREE.Mesh;
}

interface WireVisual {
  wire: Wire;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
}

interface ParticleItem {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  age: number;
  maxAge: number;
  kind: 'spark' | 'smoke';
}

export class DroneWorkbench3D {
  private container: HTMLElement;
  private callbacks: WorkbenchCallbacks;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownPos = new THREE.Vector2();
  private pointerMoved = false;

  private layout: ViewLayout = 'spread';
  private hardware: HardwareSelection = { ...DEFAULT_HARDWARE_SELECTION };
  private packCells: PackCells = 4;
  private blindExamMode = false;
  private paused = false;
  private rafId: number | null = null;
  private clock = new THREE.Clock();

  private matMesh!: THREE.Mesh;
  private frameGroup!: THREE.Group;
  private batteryBadgeMesh: THREE.Mesh | null = null;
  private componentGroups = new Map<ComponentId, THREE.Group>();
  private componentBodyGroups = new Map<ComponentId, THREE.Group>();
  private componentTargets = new Map<ComponentId, THREE.Vector3>();
  private motorRotors = new Map<ComponentId, THREE.Group>();
  private motorDirRings = new Map<ComponentId, { mesh: THREE.Mesh; dir: 'CW' | 'CCW'; state: string }>();
  private motorLabels = new Map<ComponentId, { mesh: THREE.Mesh; text: string; color: string }>();
  private throttleSpinMultiplier = 1.0;
  private motorBellMaterials: THREE.MeshStandardMaterial[] = [];
  private standoffMaterials: THREE.MeshStandardMaterial[] = [];
  private grommetMaterials: THREE.MeshStandardMaterial[] = [];
  private activeStandoffHex = '#d97706';
  private activeGrommetHex = '#eab308';
  private servoHorn: THREE.Group | null = null;
  private servoSweepEnabled = true;
  private servoManualAngleDeg = 0;
  private statusLeds = new Map<string, THREE.MeshStandardMaterial>();
  private smokeShieldMesh!: THREE.Mesh;

  private padVisuals = new Map<string, PadVisual>();
  private padHitMeshes: THREE.Mesh[] = [];
  private wireVisuals = new Map<string, WireVisual>();
  private wireHitMeshes: THREE.Mesh[] = [];
  private wiresGroup = new THREE.Group();
  private wireTiesGroup = new THREE.Group();
  private usbCableGroup = new THREE.Group();
  private stackBlend = 0;

  private waypointMarkersGroup = new THREE.Group();
  private previewLine: THREE.Line | null = null;
  private activeFromPadId: string | null = null;
  private activeWaypoints: Vec3[] = [];
  private activeWireColor: WireColor = 'red';
  private toolMode: BenchToolMode = 'wire';
  private highlightedPadIds = new Set<string>();
  private selectedWireId: string | null = null;

  private currentWires: Wire[] = [];
  private currentReport: SimulationReport | null = null;
  private visibleComponents = new Set<ComponentId>(HARDWARE_CATALOG.map((c) => c.id));

  private meterProbesGroup = new THREE.Group();
  private redProbeGroup!: THREE.Group;
  private blackProbeGroup!: THREE.Group;
  private redProbeSelectRing!: THREE.Mesh;
  private blackProbeSelectRing!: THREE.Mesh;
  private meterProbeHitMeshes: THREE.Mesh[] = [];
  private meterRedPadId: string | null = null;
  private meterBlackPadId: string | null = null;
  private meterActiveSlot: 'red' | 'black' = 'red';

  private particlesGroup = new THREE.Group();
  private particles: ParticleItem[] = [];
  private particleSpawnAccum = 0;

  private sparkGeo = new THREE.SphereGeometry(0.08, 6, 6);
  private smokeGeo = new THREE.SphereGeometry(0.24, 8, 8);
  private waypointGeo = new THREE.SphereGeometry(0.14, 12, 12);
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: WorkbenchCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#e5ecf5');
    // No distance fog: CAD electronics workbench must stay razor-sharp & high-contrast even at max zoom-out
    this.scene.fog = null;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 180);
    this.applyResponsiveCameraPreset('iso');

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 5.0;
    this.controls.maxDistance = 64;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.applyResponsiveCameraPreset('iso');

    this.setupLighting();
    this.buildWorkbenchSurface('#eef3f9');
    this.buildCarbonFrame();
    this.buildAllHardwareComponents();
    this.scene.add(this.wiresGroup);
    this.scene.add(this.wireTiesGroup);
    this.buildUsbCable();
    this.scene.add(this.usbCableGroup);
    this.scene.add(this.waypointMarkersGroup);
    this.buildMultimeterProbes();
    this.scene.add(this.meterProbesGroup);
    this.scene.add(this.particlesGroup);
    this.buildSmokeStopperShield();

    this.bindPointerEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.startLoop();
  }

  private isPortraitViewport(): boolean {
    return this.container.clientHeight > this.container.clientWidth;
  }

  private applyResponsiveCameraPreset(preset: 'iso' | 'top'): void {
    const portrait = this.isPortraitViewport();
    const aspect = Math.max(
      0.38,
      this.container.clientWidth / Math.max(this.container.clientHeight, 1),
    );
    const halfV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));

    if (preset === 'top') {
      // Frame the entire 4-motor span (±6.8 units) cleanly on narrow portrait smartphones
      const neededHalfWidth = 6.9;
      const portraitTopY = Math.min(44, Math.max(28, neededHalfWidth / (halfV * aspect)));
      const landscapeTopY = 23.5;
      this.camera.position.set(portrait ? 0 : 0.9, portrait ? portraitTopY : landscapeTopY, 0.4);
      if (this.controls) {
        this.controls.target.set(portrait ? 0 : 0.9, 0.2, 0.15);
        this.controls.update();
      }
      return;
    }

    if (portrait) {
      const neededHalfWidth = 6.6;
      const dist = Math.min(43, Math.max(27, neededHalfWidth / (halfV * aspect)));
      this.camera.position.set(0, dist * 0.85, dist * 0.52);
      if (this.controls) {
        this.controls.target.set(0, 0.2, 0.3);
        this.controls.update();
      }
    } else {
      // Landscape framing offset slightly right so the right-side studio rail never crowds the quad
      this.camera.position.set(1.1, 19.2, 13.8);
      if (this.controls) {
        this.controls.target.set(1.1, 0.2, 0.15);
        this.controls.update();
      }
    }
  }

  /* 3D — Clean Bright Drafting Studio Lighting */
  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight('#ffffff', '#cbd5e1', 1.55);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#ffffff', 1.65);
    key.position.set(8, 18, 10);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 40;
    const d = 14;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight('#e2e8f0', 0.65);
    rim.position.set(-10, 9, -8);
    this.scene.add(rim);
  }

  private createMatTexture(baseHex: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 1024, 1024);

    const isDark = baseHex.toLowerCase().startsWith('#1') || baseHex.toLowerCase().startsWith('#0');
    const gridStroke = isDark ? 'rgba(226, 232, 240, 0.08)' : 'rgba(15, 42, 82, 0.10)';
    const borderStroke = isDark ? 'rgba(226, 232, 240, 0.24)' : 'rgba(15, 42, 82, 0.45)';
    const labelColor = isDark ? 'rgba(226, 232, 240, 0.5)' : 'rgba(15, 42, 82, 0.78)';

    // Crisp Excel-style flat drafting gridlines
    ctx.strokeStyle = gridStroke;
    ctx.lineWidth = 1;
    for (let p = 48; p <= 976; p += 32) {
      ctx.beginPath();
      ctx.moveTo(p, 48);
      ctx.lineTo(p, 976);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(48, p);
      ctx.lineTo(976, p);
      ctx.stroke();
    }

    ctx.strokeStyle = borderStroke;
    ctx.lineWidth = 3;
    ctx.strokeRect(48, 48, 928, 928);

    ctx.fillStyle = labelColor;
    ctx.font = 'bold 18px monospace';
    ctx.fillText('DRONE BUILD · FPV SCHEMATIC SHEET', 64, 80);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildWorkbenchSurface(matHex: string): void {
    const geo = new THREE.BoxGeometry(20, 0.3, 20);
    const mat = new THREE.MeshStandardMaterial({
      map: this.createMatTexture(matHex),
      roughness: 0.88,
      metalness: 0.05,
    });
    this.matMesh = new THREE.Mesh(geo, mat);
    this.matMesh.position.set(0, -0.15, 0.0);
    this.matMesh.receiveShadow = true;
    this.scene.add(this.matMesh);
  }

  private buildCarbonFrame(): void {
    this.frameGroup = new THREE.Group();
    const carbonMat = new THREE.MeshStandardMaterial({
      color: '#1b2028',
      roughness: 0.55,
      metalness: 0.25,
    });
    const standoffMat = new THREE.MeshStandardMaterial({
      color: this.activeStandoffHex,
      roughness: 0.28,
      metalness: 0.85,
    });
    this.standoffMaterials.push(standoffMat);

    const nutMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.25,
      metalness: 0.88,
    });

    const plate = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 4.4), carbonMat);
    plate.position.set(0, 0.08, 0);
    plate.receiveShadow = true;
    this.frameGroup.add(plate);

    const armAngles = [Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, -(3 * Math.PI) / 4];
    for (const angle of armAngles) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 0.85), carbonMat);
      arm.position.set(Math.cos(angle) * 3.1, 0.08, Math.sin(angle) * 3.1);
      arm.rotation.y = -angle;
      arm.castShadow = true;
      arm.receiveShadow = true;
      this.frameGroup.add(arm);
    }

    const h = STACK_HOLE_OFFSET;
    const offsets = [
      [-h, -h],
      [h, -h],
      [-h, h],
      [h, h],
    ];
    for (const [ox, oz] of offsets) {
      // M3 stack bolt passing dead-center through frame, ESC grommet (y=0.30), and FC grommet (y=1.45)
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 1.56, 12), standoffMat);
      post.position.set(ox, 0.88, oz);
      this.frameGroup.add(post);

      // M3 stainless hex locknut seated flush on top of the FC mounting grommet
      const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 6), nutMat);
      nut.position.set(ox, 1.66, oz);
      this.frameGroup.add(nut);
    }

    const frontMarker = this.createFlatSilkscreenPlane('▲ FRONT', '#f59e0b', 1.4, 0.36);
    frontMarker.position.set(0, 0.17, -2.55);
    this.frameGroup.add(frontMarker);

    this.frameGroup.visible = false;
    this.scene.add(this.frameGroup);
  }

  private buildSmokeStopperShield(): void {
    const geo = new THREE.RingGeometry(1.1, 1.45, 32);
    const mat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    });
    this.smokeShieldMesh = new THREE.Mesh(geo, mat);
    this.smokeShieldMesh.rotation.x = -Math.PI / 2;
    this.smokeShieldMesh.position.set(0, 0.98, 5.4);
    this.smokeShieldMesh.visible = false;
    this.scene.add(this.smokeShieldMesh);
  }

  private createSingleMeterProbe(polarity: 'red' | 'black'): THREE.Group {
    const root = new THREE.Group();
    const tiltPivot = new THREE.Group();
    // Tilt Red (+) slightly right-back and Black (-) slightly left-front so adjacent pads never collide
    tiltPivot.rotation.z = polarity === 'red' ? -0.34 : 0.34;
    tiltPivot.rotation.x = polarity === 'red' ? -0.22 : 0.22;

    const metalMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.18,
      metalness: 0.92,
    });
    const bodyMat = new THREE.MeshStandardMaterial({
      color: polarity === 'red' ? '#dc2626' : '#181c24',
      roughness: 0.42,
      metalness: 0.1,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: polarity === 'red' ? '#991b1b' : '#334155',
      roughness: 0.5,
      metalness: 0.15,
    });

    // Sharp stainless steel needle tip resting right at (0,0,0) on the pad
    const tipCone = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.34, 12), metalMat);
    tipCone.rotation.x = Math.PI;
    tipCone.position.y = 0.17;
    tiltPivot.add(tipCone);

    const tipShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 12), metalMat);
    tipShaft.position.y = 0.55;
    tiltPivot.add(tipShaft);

    // Insulated finger guard ring
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.1, 14), accentMat);
    guard.position.y = 0.8;
    tiltPivot.add(guard);

    // Bright selection halo collar showing which probe (+ or -) is currently active & movable
    const selectRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.045, 10, 24),
      new THREE.MeshBasicMaterial({
        color: polarity === 'red' ? '#facc15' : '#38bdf8',
      }),
    );
    selectRing.rotation.x = Math.PI / 2;
    selectRing.position.y = 0.82;
    selectRing.visible = polarity === this.meterActiveSlot;
    tiltPivot.add(selectRing);
    if (polarity === 'red') {
      this.redProbeSelectRing = selectRing;
    } else {
      this.blackProbeSelectRing = selectRing;
    }

    // Insulated UNI-T probe pen handle
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.1, 1.55, 14), bodyMat);
    handle.position.y = 1.62;
    handle.castShadow = true;
    tiltPivot.add(handle);

    // Generous invisible touch target on the upper probe handle + badge so tapping a 3D probe selects it independently
    const probeHit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.3, 1.95, 10),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    probeHit.position.y = 1.75;
    probeHit.userData = { meterProbe: polarity };
    tiltPivot.add(probeHit);
    this.meterProbeHitMeshes.push(probeHit);

    // Crisp polarity badge cap (+ or -) at top of probe pen
    const capCanvas = document.createElement('canvas');
    capCanvas.width = 128;
    capCanvas.height = 128;
    const ctx = capCanvas.getContext('2d')!;
    ctx.fillStyle = polarity === 'red' ? '#dc2626' : '#111827';
    ctx.beginPath();
    ctx.arc(64, 64, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 80px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(polarity === 'red' ? '+' : '−', 64, 66);

    const capTex = new THREE.CanvasTexture(capCanvas);
    capTex.colorSpace = THREE.SRGBColorSpace;
    const capSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: capTex, depthTest: false }),
    );
    capSprite.position.set(0, 2.65, 0);
    capSprite.scale.set(0.62, 0.62, 1);
    capSprite.renderOrder = 30;
    tiltPivot.add(capSprite);

    root.add(tiltPivot);
    root.visible = false;
    return root;
  }

  private buildMultimeterProbes(): void {
    this.redProbeGroup = this.createSingleMeterProbe('red');
    this.blackProbeGroup = this.createSingleMeterProbe('black');
    this.meterProbesGroup.add(this.redProbeGroup);
    this.meterProbesGroup.add(this.blackProbeGroup);
  }

  setMultimeterProbes(
    redPadId: string | null,
    blackPadId: string | null,
    activeSlot: 'red' | 'black' = this.meterActiveSlot,
  ): void {
    this.meterRedPadId = redPadId;
    this.meterBlackPadId = blackPadId;
    this.meterActiveSlot = activeSlot;
    if (this.redProbeSelectRing) {
      this.redProbeSelectRing.visible = activeSlot === 'red';
    }
    if (this.blackProbeSelectRing) {
      this.blackProbeSelectRing.visible = activeSlot === 'black';
    }
    this.syncMultimeterProbePositions();
    this.refreshPadHighlights();
  }

  private syncMultimeterProbePositions(): void {
    this.scene.updateMatrixWorld(true);

    const place = (group: THREE.Group, padId: string | null) => {
      if (!padId) {
        group.visible = false;
        return;
      }
      const pad = PAD_BY_ID[padId];
      const pv = this.padVisuals.get(padId);
      if (!pad || !pv || !pv.group.visible || !this.visibleComponents.has(pad.componentId)) {
        group.visible = false;
        return;
      }
      const worldPos = this.getPadWorldPos(padId);
      group.position.set(worldPos.x, worldPos.y + 0.01, worldPos.z);
      group.visible = true;
    };

    place(this.redProbeGroup, this.meterRedPadId);
    place(this.blackProbeGroup, this.meterBlackPadId);
  }

  private buildAllHardwareComponents(): void {
    for (const comp of HARDWARE_CATALOG) {
      const group = new THREE.Group();
      group.name = `comp:${comp.id}`;
      const startPos = comp.spreadPos;
      group.position.set(startPos.x, startPos.y, startPos.z);
      this.componentTargets.set(comp.id, new THREE.Vector3(startPos.x, startPos.y, startPos.z));

      const bodyGroup = new THREE.Group();
      this.decorateComponentMesh(comp, bodyGroup);
      group.add(bodyGroup);
      this.componentBodyGroups.set(comp.id, bodyGroup);

      for (const pad of comp.pads) {
        const pv = this.createPadVisual(pad);
        group.add(pv.group);
        this.padVisuals.set(pad.id, pv);
        this.padHitMeshes.push(pv.hitMesh);
      }

      this.componentGroups.set(comp.id, group);
      this.scene.add(group);
    }
  }

  private decorateComponentMesh(comp: ComponentDef, group: THREE.Group): void {
    if (comp.id === 'battery') {
      const packMat = new THREE.MeshStandardMaterial({
        color: '#1e242d',
        roughness: 0.45,
        metalness: 0.15,
      });
      const pack = new THREE.Mesh(new THREE.BoxGeometry(comp.size.x, comp.size.y, comp.size.z), packMat);
      pack.castShadow = true;
      pack.receiveShadow = true;
      group.add(pack);

      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(comp.size.x + 0.04, 0.24, comp.size.z + 0.04),
        new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4 }),
      );
      stripe.position.y = 0.08;
      group.add(stripe);

      const xt60 = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.42, 0.48),
        new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.35 }),
      );
      xt60.position.set(0, 0.18, -0.92);
      group.add(xt60);

      // Raised slightly + polygonOffset to eliminate mobile GPU depth-buffer z-fighting
      const packText = `${this.packCells}S LiPo ${getPackFullVoltage(this.packCells).toFixed(1)}V · XT60`;
      const badge = this.createBoardSilkscreen(packText, '#fef3c7', '#1e242d', 2.7, 0.56);
      badge.position.set(0, comp.size.y / 2 + 0.045, 0.15);
      this.batteryBadgeMesh = badge;
      group.add(badge);
      return;
    }

    if (comp.id === 'cap') {
      // Panasonic FM/FR style Low-ESR 1000µF 35V radial electrolytic capacitor (horizontal along X)
      const cylMat = new THREE.MeshStandardMaterial({
        color: '#111827',
        roughness: 0.28,
        metalness: 0.45,
      });
      const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.05, 22), cylMat);
      canister.rotation.z = Math.PI / 2;
      canister.position.set(0.18, 0.02, 0);
      canister.castShadow = true;
      canister.receiveShadow = true;
      group.add(canister);

      // Scored brushed-aluminum pressure vent cap on the +X end
      const ventCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.04, 22),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.25, metalness: 0.85 }),
      );
      ventCap.rotation.z = Math.PI / 2;
      ventCap.position.set(0.71, 0.02, 0);
      group.add(ventCap);

      // Polarity negative white/silver stripe along the -Z side (aligns with CAP- at z = -0.18)
      const negStripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.96, 0.16, 0.12),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 }),
      );
      negStripe.position.set(0.18, 0.22, -0.26);
      group.add(negStripe);

      // Two tinned radial leads exiting -X end to CAP- (-0.78, -0.18) and CAP+ (-0.78, +0.18)
      const leadMat = new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        roughness: 0.2,
        metalness: 0.9,
      });
      for (const lz of [-0.18, 0.18]) {
        const lead = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.46, 10), leadMat);
        lead.rotation.z = Math.PI / 2;
        lead.position.set(-0.56, 0.08, lz);
        group.add(lead);
      }

      // Crisp top label silkscreen
      const capText = this.createBoardSilkscreen('1000µF 35V −', '#fef08a', '#111827', 0.92, 0.28);
      capText.position.set(0.18, 0.385, 0.02);
      group.add(capText);
      return;
    }

    if (comp.id === 'esc') {
      const topY = comp.size.y / 2;
      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(comp.size.x, comp.size.y, comp.size.z),
        new THREE.MeshStandardMaterial({ color: '#171b21', roughness: 0.52, metalness: 0.2 }),
      );
      pcb.castShadow = true;
      pcb.receiveShadow = true;
      group.add(pcb);

      // 4 Yellow silicone mounting grommets @ exact 30.5×30.5mm STACK_HOLE_OFFSET (±1.65) + through-hole bore
      const grommetMat = new THREE.MeshStandardMaterial({
        color: this.activeGrommetHex,
        roughness: 0.4,
        metalness: 0.25,
      });
      this.grommetMaterials.push(grommetMat);
      const holeBoreMat = new THREE.MeshBasicMaterial({ color: '#090c10' });
      const h = STACK_HOLE_OFFSET;
      const escCorners: Array<[number, number, string, number]> = [
        [-h, -h, '4', 0.34],
        [h, -h, '2', -0.34],
        [-h, h, '3', 0.34],
        [h, h, '1', -0.34],
      ];
      for (const [gx, gz, num, dx] of escCorners) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.052, 8, 16), grommetMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(gx, topY + 0.02, gz);
        group.add(ring);

        const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, comp.size.y + 0.014, 14), holeBoreMat);
        bore.position.set(gx, 0, gz);
        group.add(bore);

        const numTag = this.createFlatSilkscreenPlane(num, '#e2e8f0', 0.26, 0.16);
        numTag.position.set(gx + dx, topY + 0.015, gz + (gz < 0 ? 0.32 : -0.32));
        group.add(numTag);
      }

      // Low-profile gunmetal aluminum heatsink matching SpeedyBee 55A 3-6S 4in1 photo
      const heatsink = new THREE.Mesh(
        new THREE.BoxGeometry(2.05, 0.045, 2.0),
        new THREE.MeshStandardMaterial({ color: '#373e47', roughness: 0.35, metalness: 0.65 }),
      );
      heatsink.position.set(0, topY + 0.022, -0.02);
      group.add(heatsink);

      const title = this.createBoardSilkscreen('55A · 4in1 · SpeedyBee', '#f8fafc', '#2b313a', 1.85, 0.42);
      title.position.set(0, topY + 0.048, -0.08);
      group.add(title);

      // Top 8-pin white JST-SH ESC connector outline beneath all 8 interactive flush gold pin pads (-0.98..+0.98)
      const jstBase = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 0.004, 0.34),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.55 }),
      );
      jstBase.position.set(0, topY + 0.002, -1.8);
      group.add(jstBase);

      // Bottom XT60 polarity silkscreen marks matching BLS 55A photo
      const negMark = this.createFlatSilkscreenPlane('(-)', '#cbd5e1', 0.34, 0.18);
      negMark.position.set(-1.08, topY + 0.014, 1.76);
      group.add(negMark);
      const posMark = this.createFlatSilkscreenPlane('(+)', '#fca5a5', 0.34, 0.18);
      posMark.position.set(1.08, topY + 0.014, 1.76);
      group.add(posMark);

      // Low-profile SMD power LED
      const escLedMat = new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#22c55e',
        emissiveIntensity: 0.05,
      });
      this.statusLeds.set('esc_pwr', escLedMat);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.16), escLedMat);
      led.position.set(0, topY + 0.06, 0.45);
      group.add(led);
      return;
    }

    if (comp.id === 'fc') {
      const profile = FC_BOARD_PROFILES[this.hardware.fcBoardId] ?? FC_BOARD_PROFILES.speedybee_f405_v4;
      const topY = profile.size.y / 2;
      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(profile.size.x, profile.size.y, profile.size.z),
        new THREE.MeshStandardMaterial({ color: profile.pcbColorHex, roughness: 0.5, metalness: 0.22 }),
      );
      pcb.castShadow = true;
      pcb.receiveShadow = true;
      group.add(pcb);

      const ringColor =
        profile.id === 'tbs_lucid_h7_wing' ? '#ef4444' : this.activeGrommetHex;
      const grommetMat = new THREE.MeshStandardMaterial({
        color: ringColor,
        roughness: 0.4,
        metalness: 0.3,
      });
      if (profile.id !== 'tbs_lucid_h7_wing') {
        this.grommetMaterials.push(grommetMat);
      }
      const holeBoreMat = new THREE.MeshBasicMaterial({ color: '#090c10' });
      const gx = profile.id === 'speedybee_f405_v4' ? STACK_HOLE_OFFSET : profile.size.x / 2 - 0.34;
      const gz =
        profile.id === 'speedybee_f405_wing_app'
          ? 1.38
          : profile.id === 'speedybee_f405_v4'
            ? STACK_HOLE_OFFSET
            : profile.size.z / 2 - 0.38;
      for (const [mx, mz] of [
        [-gx, -gz],
        [gx, -gz],
        [-gx, gz],
        [gx, gz],
      ]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.052, 8, 16), grommetMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(mx, topY + 0.02, mz);
        group.add(ring);

        const bore = new THREE.Mesh(
          new THREE.CylinderGeometry(0.125, 0.125, profile.size.y + 0.014, 14),
          holeBoreMat,
        );
        bore.position.set(mx, 0, mz);
        group.add(bore);
      }

      const metalPortMat = new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.25,
        metalness: 0.85,
      });

      if (profile.id === 'speedybee_f405_v4') {
        // Photo-accurate SpeedyBee F405 V4 top face (30.5×30.5mm M3 stack @ ±1.65)
        // All 53 solder pads (including corner LEDs D1–D4, T/C, 5V/G/BAT, M5–M8, S9, BZ+/BZ-, SBUS)
        // are interactive PadVisuals built from HARDWARE_CATALOG — zero decorative dead pads.

        // Rear 8-pin ESC JST-SH connector outline (-0.98..+0.98, aligned 1:1 with BLS 55A ESC!)
        const escPlug = new THREE.Mesh(
          new THREE.BoxGeometry(2.3, 0.004, 0.34),
          new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.55 }),
        );
        escPlug.position.set(0, topY + 0.002, 1.92);
        group.add(escPlug);

        // 6. Center low-profile authentic SMD components (never block silkscreen labels)
        const mcu = new THREE.Mesh(
          new THREE.BoxGeometry(0.8, 0.045, 0.8),
          new THREE.MeshStandardMaterial({ color: '#272c35', roughness: 0.35, metalness: 0.35 }),
        );
        mcu.position.set(0.08, topY + 0.022, -0.28);
        group.add(mcu);
        const mcuText = this.createFlatSilkscreenPlane('STM32F405', '#cbd5e1', 0.72, 0.16);
        mcuText.position.set(0.08, topY + 0.048, -0.28);
        group.add(mcuText);

        // Bluetooth chip + red ceramic antenna on left edge
        const btChip = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.035, 0.42),
          new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.4 }),
        );
        btChip.position.set(-1.32, topY + 0.018, -0.32);
        group.add(btChip);
        const btAnt = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.045, 0.4),
          new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 }),
        );
        btAnt.position.set(-2.1, topY + 0.022, -0.78);
        group.add(btAnt);

        // Grey "100" 5V BEC inductor + BOOT button lower-left
        const inductor = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.05, 0.42),
          new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.45, metalness: 0.35 }),
        );
        inductor.position.set(-0.74, topY + 0.025, 0.24);
        group.add(inductor);
        const bootBtn = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.04, 0.32),
          metalPortMat,
        );
        bootBtn.position.set(-2.1, topY + 0.02, 0.32);
        group.add(bootBtn);

        // Silver USB-C port on RIGHT (+X) edge
        const usbc = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.58), metalPortMat);
        usbc.position.set(profile.size.x / 2 - 0.2, topY + 0.07, -0.22);
        group.add(usbc);

        // Crisp on-PCB SpeedyBee & F405 V4 silkscreens + forward arrow
        const brandText = this.createFlatSilkscreenPlane('SpeedyBee', '#f8fafc', 1.08, 0.22);
        brandText.position.set(1.24, topY + 0.016, 0.2);
        group.add(brandText);
        const modelText = this.createFlatSilkscreenPlane('F405 V4', '#fde047', 0.82, 0.19);
        modelText.position.set(0.14, topY + 0.016, 0.38);
        group.add(modelText);
        const fwdArrow = this.createFlatSilkscreenPlane('▲', '#f8fafc', 0.32, 0.24);
        fwdArrow.position.set(1.5, topY + 0.016, 0.44);
        group.add(fwdArrow);

        // Low-profile status LEDs (POWER / ELRS / GPS)
        const ledDefs: Array<[string, string, number, number]> = [
          ['fc_pwr', '#ef4444', 2.06, 0.32],
          ['fc_elrs', '#38bdf8', 2.06, 0.54],
          ['fc_gps', '#f59e0b', -2.1, -0.22],
        ];
        for (const [key, col, lx, lz] of ledDefs) {
          const mat = new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 0.06,
          });
          this.statusLeds.set(key, mat);
          const led = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.14), mat);
          led.position.set(lx, topY + 0.016, lz);
          group.add(led);
        }
        return;
      }

      // SpeedyBee F405 WING APP & TBS Lucid H743 Wing boards (low-profile SMD layout)
      const accentMat = new THREE.MeshStandardMaterial({
        color: profile.accentColorHex,
        roughness: 0.35,
        metalness: 0.5,
      });
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(profile.size.x - 1.1, 0.02, 0.06),
        accentMat,
      );
      stripe.position.set(0, topY + 0.01, -1.06);
      group.add(stripe);

      const mcuSize = profile.id === 'tbs_lucid_h7_wing' ? 0.92 : 0.78;
      const mcu = new THREE.Mesh(
        new THREE.BoxGeometry(mcuSize, 0.045, mcuSize),
        new THREE.MeshStandardMaterial({ color: '#0f1319', roughness: 0.3, metalness: 0.4 }),
      );
      mcu.position.set(0, topY + 0.022, -0.15);
      group.add(mcu);

      if (profile.id === 'speedybee_f405_wing_app') {
        const sdSlot = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 0.42), metalPortMat);
        sdSlot.position.set(0.05, topY + 0.04, -0.95);
        group.add(sdSlot);
      } else {
        const usbc = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.44), metalPortMat);
        usbc.position.set(-profile.size.x / 2 + 0.34, topY + 0.06, -0.1);
        group.add(usbc);
      }

      const ledDefs: Array<[string, string, number]> = [
        ['fc_pwr', '#22c55e', -0.42],
        ['fc_elrs', '#38bdf8', 0],
        ['fc_gps', '#f59e0b', 0.42],
      ];
      for (const [key, col, xOff] of ledDefs) {
        const mat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.05,
        });
        this.statusLeds.set(key, mat);
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.16), mat);
        led.position.set(xOff, topY + 0.02, 0.42);
        group.add(led);
      }

      const title = this.createBoardSilkscreen(
        profile.pcbSilkscreen,
        profile.accentColorHex,
        profile.pcbColorHex,
        Math.min(2.8, profile.size.x - 1.0),
        0.38,
      );
      title.position.set(
        0,
        topY + 0.018,
        profile.id === 'speedybee_f405_wing_app' ? -1.42 : -0.78,
      );
      group.add(title);
      return;
    }

    if (comp.id === 'elrs') {
      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(comp.size.x, comp.size.y, comp.size.z),
        new THREE.MeshStandardMaterial({ color: '#1b222c', roughness: 0.5, metalness: 0.2 }),
      );
      pcb.castShadow = true;
      group.add(pcb);

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 1.0, 8),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6 }),
      );
      stem.rotation.z = Math.PI / 2;
      stem.position.set(1.2, 0.14, 0);
      group.add(stem);

      const dipole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 }),
      );
      dipole.rotation.x = Math.PI / 2;
      dipole.position.set(1.7, 0.14, 0);
      group.add(dipole);

      const elrsLed = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#38bdf8',
        emissiveIntensity: 0.04,
      });
      this.statusLeds.set('elrs_link', elrsLed);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), elrsLed);
      led.position.set(0.35, 0.16, 0.65);
      group.add(led);

      const title = this.createBoardSilkscreen('ELRS 2.4G', '#bae6fd', '#1b222c', 1.15, 0.42);
      title.position.set(0.25, 0.155, -0.35);
      group.add(title);
      return;
    }

    if (comp.id === 'gps') {
      const gpsProfile =
        GPS_MODULE_PROFILES[this.hardware.gpsModuleId] ?? GPS_MODULE_PROFILES.hglrc_m100;
      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(comp.size.x, 0.2, comp.size.z),
        new THREE.MeshStandardMaterial({ color: gpsProfile.pcbColorHex, roughness: 0.5 }),
      );
      pcb.castShadow = true;
      group.add(pcb);

      const patchW = gpsProfile.id === 'walksnail_ws_m181' ? 1.55 : 1.85;
      const ceramic = new THREE.Mesh(
        new THREE.BoxGeometry(patchW, 0.28, 1.32),
        new THREE.MeshStandardMaterial({
          color: gpsProfile.ceramicColorHex,
          roughness: 0.45,
          metalness: 0.08,
        }),
      );
      ceramic.position.set(0, 0.2, -0.22);
      ceramic.castShadow = true;
      group.add(ceramic);

      const feedDot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.05, 12),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.2 }),
      );
      feedDot.position.set(0, 0.36, -0.22);
      group.add(feedDot);

      const gpsLed = new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#22c55e',
        emissiveIntensity: 0.04,
      });
      this.statusLeds.set('gps_fix', gpsLed);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), gpsLed);
      led.position.set(1.22, 0.16, -0.68);
      group.add(led);

      const title = this.createBoardSilkscreen(
        gpsProfile.pcbSilkscreen,
        '#fef08a',
        '#1b222c',
        2.15,
        0.4,
      );
      title.position.set(0, 0.39, -0.22);
      group.add(title);
      return;
    }

    if (comp.id === 'camera') {
      const topY = comp.size.y / 2;
      // Anodized dark aluminum micro FPV camera cube
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(comp.size.x, comp.size.y, comp.size.z),
        new THREE.MeshStandardMaterial({ color: '#1e242c', roughness: 0.38, metalness: 0.55 }),
      );
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      // Front multi-ring FPV lens barrel pointing forward (-Z)
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.48, 0.56, 20),
        new THREE.MeshStandardMaterial({ color: '#11161d', roughness: 0.3, metalness: 0.65 }),
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(-0.18, 0, -comp.size.z / 2 - 0.24);
      group.add(barrel);

      // Coated dark-blue glass optic
      const glass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.06, 20),
        new THREE.MeshStandardMaterial({
          color: '#1d4ed8',
          roughness: 0.08,
          metalness: 0.9,
          emissive: '#1e3a8a',
          emissiveIntensity: 0.35,
        }),
      );
      glass.rotation.x = Math.PI / 2;
      glass.position.set(-0.18, 0, -comp.size.z / 2 - 0.52);
      group.add(glass);

      const camLed = new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#22c55e',
        emissiveIntensity: 0.05,
      });
      this.statusLeds.set('cam_pwr', camLed);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.14), camLed);
      led.position.set(-0.62, topY + 0.015, -0.52);
      group.add(led);

      const title = this.createBoardSilkscreen('1200TVL CAM', '#fef08a', '#1e242c', 1.25, 0.34);
      title.position.set(-0.22, topY + 0.018, 0.12);
      group.add(title);
      return;
    }

    if (comp.id === 'vtx') {
      const topY = comp.size.y / 2;
      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(comp.size.x, comp.size.y, comp.size.z),
        new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.5, metalness: 0.25 }),
      );
      pcb.castShadow = true;
      pcb.receiveShadow = true;
      group.add(pcb);

      // Brushed metal RF shield can
      const rfCan = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.09, 1.38),
        new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.32, metalness: 0.8 }),
      );
      rfCan.position.set(0.28, topY + 0.045, 0);
      group.add(rfCan);

      // Gold MMCX stub + 5.8GHz lollipop omni antenna extending out the right (+X)
      const mmcx = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, 0.34, 12),
        new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.25, metalness: 0.9 }),
      );
      mmcx.rotation.z = Math.PI / 2;
      mmcx.position.set(comp.size.x / 2 + 0.15, 0.04, 0);
      group.add(mmcx);

      const coax = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.9, 10),
        new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.6 }),
      );
      coax.rotation.z = Math.PI / 2;
      coax.position.set(comp.size.x / 2 + 0.68, 0.08, 0);
      group.add(coax);

      const lollipop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.36, 16),
        new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.38, metalness: 0.2 }),
      );
      lollipop.rotation.z = Math.PI / 2;
      lollipop.position.set(comp.size.x / 2 + 1.2, 0.08, 0);
      group.add(lollipop);

      const vtxLed = new THREE.MeshStandardMaterial({
        color: '#f43f5e',
        emissive: '#f43f5e',
        emissiveIntensity: 0.05,
      });
      this.statusLeds.set('vtx_tx', vtxLed);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.035, 0.15), vtxLed);
      led.position.set(0.32, topY + 0.095, 0.56);
      group.add(led);

      const title = this.createBoardSilkscreen('5.8G TX800', '#f8fafc', '#475569', 0.9, 0.34);
      title.position.set(0.28, topY + 0.095, -0.14);
      group.add(title);
      return;
    }

    if (comp.id === 'servo') {
      const topY = comp.size.y / 2;
      // Classic MG90S translucent-blue/gunmetal micro servo housing + mounting ears
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(comp.size.x, comp.size.y, comp.size.z),
        new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.38, metalness: 0.2 }),
      );
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const ears = new THREE.Mesh(
        new THREE.BoxGeometry(comp.size.x + 0.42, 0.1, comp.size.z * 0.72),
        new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.45 }),
      );
      ears.position.set(0, 0.08, 0);
      group.add(ears);

      // Brass output gear boss + animated white 3D servo horn
      const gearBoss = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.28, 0.16, 16),
        new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.3, metalness: 0.85 }),
      );
      gearBoss.position.set(-0.34, topY + 0.08, 0);
      group.add(gearBoss);

      const hornGroup = new THREE.Group();
      hornGroup.position.set(-0.34, topY + 0.18, 0);
      const hornHub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 0.08, 14),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 }),
      );
      hornGroup.add(hornHub);
      const hornArm = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.06, 0.92),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 }),
      );
      hornArm.position.set(0, 0, -0.34);
      hornGroup.add(hornArm);
      group.add(hornGroup);
      this.servoHorn = hornGroup;

      const servoLed = new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#10b981',
        emissiveIntensity: 0.05,
      });
      this.statusLeds.set('servo_pwr', servoLed);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.14), servoLed);
      led.position.set(-0.72, topY + 0.015, 0.48);
      group.add(led);

      const title = this.createBoardSilkscreen('MG90S 9g', '#ffffff', '#1e40af', 0.92, 0.3);
      title.position.set(-0.32, topY + 0.018, 0.48);
      group.add(title);
      return;
    }

    // Brushless 2306 Motor
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.74, 0.78, 0.22, 20),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.65 }),
    );
    base.position.y = -0.42;
    group.add(base);

    const stator = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 0.52, 16),
      new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.35, metalness: 0.85 }),
    );
    stator.position.y = -0.05;
    group.add(stator);

    const rotor = new THREE.Group();
    const bellMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.28,
      metalness: 0.82,
    });
    this.motorBellMaterials.push(bellMat);

    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.74, 0.62, 20), bellMat);
    bell.position.y = 0.02;
    bell.castShadow = true;
    rotor.add(bell);

    const spokeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3, metalness: 0.7 });
    const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.16), spokeMat);
    spoke1.position.y = 0.35;
    rotor.add(spoke1);
    const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 1.15), spokeMat);
    spoke2.position.y = 0.35;
    rotor.add(spoke2);

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.45, 12),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.2, metalness: 0.9 }),
    );
    shaft.position.y = 0.52;
    rotor.add(shaft);

    group.add(rotor);
    this.motorRotors.set(comp.id, rotor);

    // 3D Betaflight Props-In Rotation Indicator Ring (M1 CW ↻, M2 CCW ↺, M3 CCW ↺, M4 CW ↻)
    const dir: 'CW' | 'CCW' =
      comp.id === 'motor1' || comp.id === 'motor4' ? 'CW' : 'CCW';
    const dirRingMat = new THREE.MeshBasicMaterial({
      map: this.createMotorDirectionTexture(dir, 'idle'),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const dirRing = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 2.15), dirRingMat);
    dirRing.rotation.x = -Math.PI / 2;
    dirRing.position.set(0, -0.49, 0);
    dirRing.renderOrder = 10;
    group.add(dirRing);
    this.motorDirRings.set(comp.id, { mesh: dirRing, dir, state: 'idle' });

    const dirBadgeText = `${comp.shortName} · ${dir} ${dir === 'CW' ? '↻' : '↺'}`;
    const labelColor = dir === 'CW' ? '#b45309' : '#0369a1';
    const motorLabel = this.createFlatSilkscreenPlane(
      dirBadgeText,
      labelColor,
      2.1,
      0.34,
    );
    motorLabel.position.set(0, -0.49, 1.15);
    group.add(motorLabel);
    this.motorLabels.set(comp.id, { mesh: motorLabel, text: dirBadgeText, color: labelColor });
  }

  private createMotorDirectionTexture(
    dir: 'CW' | 'CCW',
    state: 'idle' | 'spin' | 'reversed' | 'fault',
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 512);

    const strokeColor =
      state === 'fault'
        ? '#dc2626'
        : state === 'reversed'
          ? '#d97706'
          : state === 'spin'
            ? '#16a34a'
            : dir === 'CW'
              ? '#b45309'
              : '#0284c7';

    const cx = 256;
    const cy = 256;
    const r = 204;

    ctx.strokeStyle = strokeColor;
    ctx.fillStyle = strokeColor;
    ctx.lineWidth = state === 'reversed' ? 22 : 18;
    ctx.lineCap = 'round';
    if (state === 'reversed') {
      ctx.setLineDash([28, 16]);
    }

    // Draw two clean opposite curved directional arrows around the motor perimeter
    const arcs: Array<[number, number]> =
      dir === 'CW'
        ? [
            [-Math.PI * 0.72, -Math.PI * 0.16],
            [Math.PI * 0.28, Math.PI * 0.84],
          ]
        : [
            [-Math.PI * 0.28, -Math.PI * 0.84],
            [Math.PI * 0.72, Math.PI * 0.16],
          ];

    for (const [startA, endA] of arcs) {
      const anticlockwise = dir === 'CCW';
      ctx.beginPath();
      ctx.arc(cx, cy, r, startA, endA, anticlockwise);
      ctx.stroke();

      // Arrowhead at endA pointing along tangent
      ctx.setLineDash([]);
      const ax = cx + Math.cos(endA) * r;
      const ay = cy + Math.sin(endA) * r;
      const tangent = endA + (anticlockwise ? -Math.PI / 2 : Math.PI / 2);
      const headLen = 38;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(
        ax - Math.cos(tangent - 0.5) * headLen,
        ay - Math.sin(tangent - 0.5) * headLen,
      );
      ctx.lineTo(
        ax - Math.cos(tangent + 0.5) * headLen,
        ay - Math.sin(tangent + 0.5) * headLen,
      );
      ctx.closePath();
      ctx.fill();
      if (state === 'reversed') {
        ctx.setLineDash([28, 16]);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createBoardSilkscreen(
    text: string,
    fg: string,
    bg: string,
    width = 2.4,
    height = 0.48,
  ): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 104;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 104);
    ctx.fillStyle = fg;
    ctx.font = 'bold 40px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 54, 476);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    plane.rotation.x = -Math.PI / 2;
    return plane;
  }

  private createSilkscreenTexture(text: string, fg: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 96);

    ctx.fillStyle = fg;
    ctx.font = 'bold 64px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 50, 236);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createFlatSilkscreenPlane(
    text: string,
    fg: string,
    width = 0.46,
    height = 0.19,
  ): THREE.Mesh {
    const tex = this.createSilkscreenTexture(text, fg);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    plane.rotation.x = -Math.PI / 2;
    plane.renderOrder = 12;
    return plane;
  }

  private getPadSilkscreenColor(pad: PadDef): string {
    // Motor and capacitor lead tags sit over the light drafting sheet; PCB pads sit over matte-black solder mask
    if (pad.componentId.startsWith('motor')) return '#1f2937';
    if (pad.componentId === 'cap') return pad.role === 'CAP_POS' ? '#b91c1c' : '#1f2937';
    if (pad.role === 'BAT_POS' || pad.role === 'VBAT_IN' || pad.role === 'VBAT_OUT') return '#fca5a5';
    if (pad.role === 'PWR_9V_OUT' || pad.role === 'PWR_9V_IN') return '#fdba74';
    if (pad.role === 'PWR_5V_OUT' || pad.role === 'PWR_5V_IN') return '#fde047';
    if (pad.role === 'PWR_3V3_OUT') return '#f9a8d4';
    if (pad.role === 'I2C_SDA' || pad.role === 'I2C_SCL') return '#93c5fd';
    if (pad.role === 'VIDEO_CAM_IN' || pad.role === 'VIDEO_CAM_OUT' || pad.role === 'VIDEO_VTX_OUT' || pad.role === 'VIDEO_VTX_IN') return '#fde68a';
    if (pad.role === 'VTX_CONTROL' || pad.role === 'LED_STRIP') return '#86efac';
    if (pad.role === 'SERVO_PWM_OUT' || pad.role === 'SERVO_PWM_IN' || pad.role === 'AUX_PWM_OUT') return '#fb923c';
    if (pad.role === 'ESC_TELEM_IN' || pad.role === 'ESC_TELEM_OUT' || pad.role === 'CURRENT_SENS_IN' || pad.role === 'CURRENT_SENS_OUT') return '#a5f3fc';
    return '#ffffff';
  }

  private getPadSilkscreenOffset(pad: PadDef, localPos: Vec3): Vec3 {
    if (pad.componentId === 'battery') {
      return { x: 0, y: 0.012, z: 0.32 };
    }
    if (pad.componentId === 'cap') {
      return { x: 0, y: 0.012, z: localPos.z < 0 ? -0.26 : 0.26 };
    }
    if (pad.componentId.startsWith('motor')) {
      const sign = localPos.x >= 0 ? -1 : 1;
      return { x: sign * 0.34, y: 0.014, z: 0 };
    }
    if (pad.componentId === 'elrs' || pad.componentId === 'vtx') {
      return { x: 0.34, y: 0.01, z: 0 };
    }
    if (pad.componentId === 'camera' || pad.componentId === 'servo') {
      return { x: -0.34, y: 0.012, z: 0 };
    }
    if (pad.componentId === 'gps') {
      return { x: 0, y: 0.01, z: -0.24 };
    }
    if (pad.componentId === 'esc') {
      if (localPos.z <= -1.2) return { x: 0, y: 0.01, z: 0.24 };
      if (localPos.z >= 1.2 && Math.abs(localPos.x) < 1.2) return { x: 0, y: 0.01, z: -0.34 };
      if (localPos.x <= -1.4) return { x: 0.36, y: 0.01, z: 0 };
      if (localPos.x >= 1.4) return { x: -0.36, y: 0.01, z: 0 };
    }
    if (pad.componentId === 'fc') {
      if (this.hardware.fcBoardId === 'speedybee_f405_v4') {
        // Corner LED-strip triplets (G · 5V · D1–D4) tucked cleanly around each M3 screw grommet
        if (pad.id === 'fc:gnd_c4') return { x: 0, y: 0.012, z: 0.2 };
        if (pad.id === 'fc:5v_c4') return { x: 0.18, y: 0.012, z: 0.16 };
        if (pad.id === 'fc:led_d4') return { x: 0.24, y: 0.012, z: 0 };

        if (pad.id === 'fc:gnd_c2') return { x: -0.22, y: 0.012, z: 0 };
        if (pad.id === 'fc:5v_c2') return { x: -0.18, y: 0.012, z: 0.16 };
        if (pad.id === 'fc:led_d2') return { x: 0, y: 0.012, z: 0.2 };

        if (pad.id === 'fc:led_d3') return { x: 0, y: 0.012, z: -0.2 };
        if (pad.id === 'fc:5v_c3') return { x: 0.18, y: 0.012, z: -0.16 };
        if (pad.id === 'fc:gnd_c3') return { x: 0.22, y: 0.012, z: 0 };

        if (pad.id === 'fc:led_d1') return { x: -0.24, y: 0.012, z: 0 };
        if (pad.id === 'fc:5v_c1') return { x: -0.18, y: 0.012, z: -0.16 };
        if (pad.id === 'fc:gnd_c1') return { x: 0, y: 0.012, z: -0.2 };

        if (localPos.z <= -1.2) return { x: 0, y: 0.01, z: 0.23 };
        if (localPos.z >= 1.7) return { x: 0, y: 0.01, z: -0.24 };
        return { x: 0, y: 0.01, z: -0.23 };
      }
      if (localPos.z <= -1.35) return { x: 0, y: 0.01, z: 0.26 };
      if (localPos.z >= 1.4) return { x: 0, y: 0.01, z: -0.26 };
      if (localPos.x <= -1.55) return { x: 0.36, y: 0.01, z: 0 };
      if (localPos.x >= 1.55) return { x: -0.36, y: 0.01, z: 0 };
      if (localPos.z >= 0.4) return { x: 0, y: 0.01, z: -0.24 };
    }
    return { x: 0, y: 0.01, z: -0.24 };
  }

  private createPadVisual(pad: PadDef): PadVisual {
    const group = new THREE.Group();
    const pos = getEffectivePadLocalPos(pad.id, this.hardware);
    group.position.set(pos.x, pos.y, pos.z);
    group.visible = isPadPresentOnActiveBoard(pad.id, this.hardware);

    const metalMat = new THREE.MeshStandardMaterial({
      color:
        pad.role === 'BAT_POS' || pad.role === 'CAP_POS' || pad.role === 'VBAT_IN' || pad.role === 'VBAT_OUT'
          ? '#f59e0b'
          : pad.role === 'PWR_9V_OUT' || pad.role === 'PWR_9V_IN'
            ? '#fb923c'
            : pad.role === 'GND' || pad.role === 'BAT_NEG' || pad.role === 'CAP_NEG'
              ? '#cbd5e1'
              : '#eab308',
      roughness: 0.24,
      metalness: 0.85,
      emissive: '#000000',
      emissiveIntensity: 0,
    });

    const isHeavyPower =
      pad.role === 'BAT_POS' ||
      pad.role === 'BAT_NEG' ||
      pad.id === 'esc:bat_pos' ||
      pad.id === 'esc:bat_neg';
    const isEscEdgeMotor = pad.componentId === 'esc' && pad.role === 'MOTOR_PHASE_ESC';
    const isCornerPad =
      pad.id.startsWith('fc:led_d') ||
      pad.id.startsWith('fc:gnd_c') ||
      pad.id.startsWith('fc:5v_c');
    const isDenseBottomInner =
      pad.componentId === 'fc' && Math.abs(pos.z - 0.84) < 0.05;

    // Wafer-thin flush ENIG gold copper pads (0.012 tall) so pads NEVER block PCB silkscreen markings!
    let padGeo: THREE.BufferGeometry;
    if (isHeavyPower) {
      padGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.014, 18);
    } else if (isEscEdgeMotor) {
      padGeo = new THREE.BoxGeometry(0.28, 0.012, 0.22);
    } else if (pad.componentId.startsWith('motor')) {
      padGeo = new THREE.BoxGeometry(0.22, 0.014, 0.18);
    } else if (isCornerPad) {
      padGeo = new THREE.BoxGeometry(0.14, 0.012, 0.14);
    } else if (isDenseBottomInner) {
      padGeo = new THREE.BoxGeometry(0.15, 0.012, 0.2);
    } else {
      padGeo = new THREE.BoxGeometry(0.17, 0.012, 0.21);
    }
    const metalMesh = new THREE.Mesh(padGeo, metalMat);
    group.add(metalMesh);

    const ringRadius = isHeavyPower ? 0.25 : isCornerPad ? 0.095 : 0.12;
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#0f2a52',
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      opacity: 0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(ringRadius + 0.015, ringRadius + 0.065, 20),
      ringMat,
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.011;
    group.add(ringMesh);

    // Crisp non-overlapping invisible tap targets tuned to exact 0.26–0.28 pitch rows & corner triplets
    const hitRadius = isHeavyPower
      ? 0.34
      : isCornerPad
        ? 0.115
        : pad.componentId === 'fc' || (pad.componentId === 'esc' && !isEscEdgeMotor)
          ? 0.125
          : 0.2;
    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(hitRadius, 8, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitMesh.userData = { padId: pad.id };
    group.add(hitMesh);

    const label = getEffectivePadLabel(pad.id, this.hardware);
    const labelMesh = this.createFlatSilkscreenPlane(
      label,
      this.getPadSilkscreenColor(pad),
      isHeavyPower ? 0.62 : isCornerPad ? 0.3 : 0.38,
      isHeavyPower ? 0.21 : isCornerPad ? 0.145 : 0.16,
    );
    const off = this.getPadSilkscreenOffset(pad, pos);
    labelMesh.position.set(off.x, off.y, off.z);
    group.add(labelMesh);

    return { pad, group, metalMesh, ringMesh, hitMesh, labelMesh };
  }

  /* 3D — Public State Synchronization APIs */

  setHardwareSelection(hardware: HardwareSelection): void {
    this.hardware = { ...hardware };

    for (const compId of ['fc', 'gps'] as ComponentId[]) {
      const parent = this.componentGroups.get(compId);
      const oldBody = this.componentBodyGroups.get(compId);
      if (!parent || !oldBody) continue;
      parent.remove(oldBody);
      const newBody = new THREE.Group();
      this.decorateComponentMesh(COMPONENT_BY_ID[compId], newBody);
      parent.add(newBody);
      this.componentBodyGroups.set(compId, newBody);
    }

    // Update pad positions, board-specific visibility & flat PCB silkscreen markings for FC and GPS
    for (const pv of this.padVisuals.values()) {
      if (pv.pad.componentId !== 'fc' && pv.pad.componentId !== 'gps') continue;
      const present = isPadPresentOnActiveBoard(pv.pad.id, this.hardware);
      pv.group.visible = present;
      if (!present) continue;

      const newPos = getEffectivePadLocalPos(pv.pad.id, this.hardware);
      pv.group.position.set(newPos.x, newPos.y, newPos.z);

      const off = this.getPadSilkscreenOffset(pv.pad, newPos);
      pv.labelMesh.position.set(off.x, off.y, off.z);

      const newLabel = getEffectivePadLabel(pv.pad.id, this.hardware);
      const mat = pv.labelMesh.material as THREE.MeshBasicMaterial;
      if (mat.map) mat.map.dispose();
      mat.map = this.createSilkscreenTexture(newLabel, this.getPadSilkscreenColor(pv.pad));
      mat.needsUpdate = true;
    }

    this.rebuildWires();
    this.syncUsbCablePosition();
    this.updateHardwareIndicators();
  }

  setVisibleComponents(ids: ComponentId[]): void {
    this.visibleComponents = new Set(ids);
    for (const [id, group] of this.componentGroups.entries()) {
      group.visible = this.visibleComponents.has(id);
    }
    this.frameGroup.visible = this.layout === 'stack';
  }

  setLayout(layout: ViewLayout): void {
    this.layout = layout;
    this.frameGroup.visible = layout === 'stack';
    for (const comp of HARDWARE_CATALOG) {
      const target = layout === 'spread' ? comp.spreadPos : comp.stackPos;
      this.componentTargets.set(comp.id, new THREE.Vector3(target.x, target.y, target.z));
    }
    this.rebuildWires();
  }

  setCameraPreset(preset: 'iso' | 'top'): void {
    this.applyResponsiveCameraPreset(preset);
  }

  setShopCosmetics(
    matHex: string,
    motorBellHex: string,
    standoffHex = '#d97706',
    grommetHex = '#eab308',
  ): void {
    const matMaterial = this.matMesh.material as THREE.MeshStandardMaterial;
    if (matMaterial.map) matMaterial.map.dispose();
    matMaterial.map = this.createMatTexture(matHex);
    matMaterial.needsUpdate = true;

    for (const bm of this.motorBellMaterials) {
      bm.color.set(motorBellHex);
    }

    this.activeStandoffHex = standoffHex;
    this.activeGrommetHex = grommetHex;
    for (const sm of this.standoffMaterials) {
      sm.color.set(standoffHex);
    }
    for (const gm of this.grommetMaterials) {
      gm.color.set(grommetHex);
    }
  }

  setServoControl(sweepEnabled: boolean, manualAngleDeg = 0): void {
    this.servoSweepEnabled = sweepEnabled;
    this.servoManualAngleDeg = manualAngleDeg;
  }

  setRadioThrottleSpeed(throttlePct: number, armed: boolean): void {
    if (!armed) {
      this.throttleSpinMultiplier = 1.0;
      return;
    }
    this.throttleSpinMultiplier = 0.7 + (Math.max(0, Math.min(100, throttlePct)) / 100) * 1.9;
  }

  setToolMode(mode: BenchToolMode): void {
    this.toolMode = mode;
    if (mode !== 'wire') {
      this.setActiveRoute(null, [], this.activeWireColor);
    }
  }

  /** Sync active Tap-to-Route origin pad and intermediate waypoints */
  setActiveRoute(padId: string | null, waypoints: Vec3[], wireColor: WireColor): void {
    this.activeFromPadId = padId;
    this.activeWaypoints = waypoints.map((p) => ({ ...p }));
    this.activeWireColor = wireColor;

    this.rebuildWaypointMarkers();
    if (!padId && this.previewLine) {
      this.scene.remove(this.previewLine);
      this.previewLine.geometry.dispose();
      (this.previewLine.material as THREE.Material).dispose();
      this.previewLine = null;
    } else if (padId) {
      this.updatePreviewLineToPoint(null);
    }

    this.refreshPadHighlights();
  }

  private rebuildWaypointMarkers(): void {
    while (this.waypointMarkersGroup.children.length > 0) {
      const child = this.waypointMarkersGroup.children[0] as THREE.Mesh;
      this.waypointMarkersGroup.remove(child);
      (child.material as THREE.Material).dispose();
    }

    for (const wp of this.activeWaypoints) {
      const mat = new THREE.MeshBasicMaterial({
        color: WIRE_COLOR_HEX[this.activeWireColor],
      });
      const dot = new THREE.Mesh(this.waypointGeo, mat);
      dot.position.set(wp.x, wp.y, wp.z);
      this.waypointMarkersGroup.add(dot);
    }
  }

  setSelectedWire(wireId: string | null): void {
    this.selectedWireId = wireId;
    this.refreshWireAppearance();
  }

  setPackCells(cells: PackCells): void {
    if (this.packCells === cells) return;
    this.packCells = cells;
    if (this.batteryBadgeMesh) {
      const mat = this.batteryBadgeMesh.material as THREE.MeshBasicMaterial;
      if (mat.map) mat.map.dispose();
      const packText = `${cells}S LiPo ${getPackFullVoltage(cells).toFixed(1)}V · XT60`;
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 104;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = cells === 6 ? '#1e1b4b' : '#1e242d';
      ctx.fillRect(0, 0, 512, 104);
      ctx.fillStyle = cells === 6 ? '#fde047' : '#fef3c7';
      ctx.font = 'bold 40px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(packText, 256, 54, 476);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      mat.map = tex;
      mat.needsUpdate = true;
    }
  }

  setBlindExamMode(blind: boolean): void {
    if (this.blindExamMode === blind) return;
    this.blindExamMode = blind;
    this.refreshWireAppearance();
    this.refreshPadHighlights();
  }

  setHintPads(padIds: string[]): void {
    this.highlightedPadIds = new Set(padIds);
    this.refreshPadHighlights();
  }

  setUsbConnected(connected: boolean): void {
    this.usbCableGroup.visible = connected;
    this.syncUsbCablePosition();
    this.updateHardwareIndicators();
  }

  private buildUsbCable(): void {
    const plugMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.72,
      roughness: 0.28,
    });
    const shellMat = new THREE.MeshStandardMaterial({
      color: '#0f2a52',
      roughness: 0.42,
      metalness: 0.15,
    });
    const cordMat = new THREE.MeshStandardMaterial({
      color: '#1e3a8a',
      roughness: 0.55,
      metalness: 0.08,
    });
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#38bdf8',
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });

    // Metallic USB-C tongue + Dark Blue connector housing + live blue USB link LED
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.34), plugMat);
    tongue.position.set(0.14, 0, 0);
    this.usbCableGroup.add(tongue);

    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.22, 0.46), shellMat);
    housing.position.set(0.62, 0.02, 0);
    housing.castShadow = true;
    this.usbCableGroup.add(housing);

    const led = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.14), ledMat);
    led.position.set(0.62, 0.14, 0);
    this.usbCableGroup.add(led);

    const strain = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.36, 10), shellMat);
    strain.rotation.z = Math.PI / 2;
    strain.position.set(1.12, 0.02, 0);
    this.usbCableGroup.add(strain);

    const cordCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.26, 0.02, 0),
      new THREE.Vector3(2.35, 0.06, -0.25),
      new THREE.Vector3(3.65, -0.1, -0.85),
      new THREE.Vector3(4.95, -0.16, -1.65),
    ]);
    const cordMesh = new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 20, 0.075, 8, false), cordMat);
    cordMesh.castShadow = true;
    this.usbCableGroup.add(cordMesh);

    this.usbCableGroup.visible = false;
  }

  private syncUsbCablePosition(): void {
    const fcGroup = this.componentGroups.get('fc');
    if (!fcGroup) return;
    const profile = FC_BOARD_PROFILES[this.hardware.fcBoardId] ?? FC_BOARD_PROFILES.speedybee_f405_v4;
    const topY = profile.size.y / 2;
    if (this.hardware.fcBoardId === 'speedybee_f405_v4') {
      // SpeedyBee F405 V4 has USB-C on the right edge (+X)
      this.usbCableGroup.position.set(
        fcGroup.position.x + profile.size.x / 2 + 0.02,
        fcGroup.position.y + topY + 0.06,
        fcGroup.position.z - 0.22,
      );
      this.usbCableGroup.rotation.y = 0;
    } else {
      // Wing boards have USB-C on the left edge (-X)
      this.usbCableGroup.position.set(
        fcGroup.position.x - profile.size.x / 2 - 0.02,
        fcGroup.position.y + topY + 0.06,
        fcGroup.position.z - 0.1,
      );
      this.usbCableGroup.rotation.y = Math.PI;
    }
  }

  syncCircuitState(wires: Wire[], report: SimulationReport): void {
    this.currentWires = wires;
    this.currentReport = report;
    this.rebuildWires();
    this.updateHardwareIndicators();
    this.refreshPadHighlights();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) {
      this.clock.getDelta();
    }
  }

  dispose(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
  }

  /* 3D — Anti-Overlap Parallel Cable Management & Spread-to-Stack Ribbon Router */

  private getPadWorldPos(padId: string): THREE.Vector3 {
    const pv = this.padVisuals.get(padId);
    if (!pv) return new THREE.Vector3();
    const out = new THREE.Vector3();
    pv.metalMesh.getWorldPosition(out);
    return out;
  }

  private computeCurrentStackBlend(): number {
    const fcGroup = this.componentGroups.get('fc');
    const escGroup = this.componentGroups.get('esc');
    if (!fcGroup || !escGroup) return this.layout === 'stack' ? 1 : 0;
    const dy = fcGroup.position.y - escGroup.position.y;
    return Math.max(0, Math.min(1, dy / 1.15));
  }

  private getPeripheralTierLift(pairKey: string): number {
    if (pairKey.includes('battery') || pairKey.includes('cap')) return 0.34;
    if (pairKey.includes('motor')) return 0.36;
    if (pairKey === 'esc|fc') return 0.32;
    if (pairKey.includes('camera')) return 0.5;
    if (pairKey.includes('servo')) return 0.58;
    if (pairKey.includes('elrs')) return 0.68;
    if (pairKey.includes('vtx')) return 0.84;
    if (pairKey.includes('gps')) return 1.02;
    return 0.62;
  }

  private createManagedWireCurve(
    start: THREE.Vector3,
    end: THREE.Vector3,
    pairKey: string,
    laneOffset: number,
    waypoints: Vec3[] | undefined,
    stackBlend: number,
  ): THREE.Curve<THREE.Vector3> {
    const dx = end.x - start.x;
    const dz = end.z - start.z;
    const horizDist = Math.hypot(dx, dz);

    // Perpendicular horizontal unit vector for crisp parallel non-overlapping ribbon lanes
    const perpX = horizDist > 0.05 ? -dz / horizDist : 1;
    const perpZ = horizDist > 0.05 ? dx / horizDist : 0;
    const laneSpacing = pairKey.includes('battery') || pairKey.includes('cap')
      ? 0.22
      : pairKey.includes('motor')
        ? 0.145
        : pairKey === 'esc|fc'
          ? 0.055
          : 0.13;
    const latX = perpX * laneOffset * laneSpacing;
    const latZ = perpZ * laneOffset * laneSpacing;

    const managedPoints = (): THREE.Vector3[] => {
      // 1. FC <-> ESC 8-pin JST-SH Ribbon Harness: folds neatly out the rear stack edge when stacked!
      if (pairKey === 'esc|fc') {
        const lower = start.y <= end.y ? start : end;
        const upper = start.y <= end.y ? end : start;
        const reversed = start.y > end.y;
        const exitZ = Math.max(lower.z, upper.z) + 0.25 + stackBlend * 1.15;
        const midY = (lower.y + upper.y) * 0.5;
        const spreadArchY = Math.max(lower.y, upper.y) + 0.28 + Math.abs(laneOffset) * 0.015;
        const p1 = new THREE.Vector3(
          lower.x,
          lower.y + 0.12 + (1 - stackBlend) * 0.1,
          THREE.MathUtils.lerp(lower.z + (upper.z - lower.z) * 0.22, exitZ, stackBlend),
        );
        const pMid = new THREE.Vector3(
          (lower.x + upper.x) * 0.5,
          THREE.MathUtils.lerp(spreadArchY, midY, stackBlend),
          THREE.MathUtils.lerp((lower.z + upper.z) * 0.5, exitZ + 0.22, stackBlend),
        );
        const p2 = new THREE.Vector3(
          upper.x,
          upper.y + 0.12 + (1 - stackBlend) * 0.1,
          THREE.MathUtils.lerp(upper.z - (upper.z - lower.z) * 0.22, exitZ, stackBlend),
        );
        const ordered = [lower.clone(), p1, pMid, p2, upper.clone()];
        return reversed ? ordered.reverse() : ordered;
      }

      // 2. Motor 3-Phase Arm-Hugging Cable Bundles (parallel lanes, zero criss-cross)
      if (pairKey.includes('motor')) {
        const lift = THREE.MathUtils.lerp(0.36, 0.24, stackBlend) + Math.abs(laneOffset) * 0.025;
        const q1 = start.clone().lerp(end, 0.25);
        const mid = start.clone().lerp(end, 0.5);
        const q3 = start.clone().lerp(end, 0.75);
        const baseY = Math.max(start.y, end.y);
        q1.set(q1.x + latX * 0.75, Math.max(start.y + 0.16, baseY + lift * 0.75), q1.z + latZ * 0.75);
        mid.set(mid.x + latX, baseY + lift, mid.z + latZ);
        q3.set(q3.x + latX * 0.75, Math.max(end.y + 0.16, baseY + lift * 0.75), q3.z + latZ * 0.75);
        return [start.clone(), q1, mid, q3, end.clone()];
      }

      // 3. Heavy XT60 / Low-ESR Cap Leads + Peripheral Bundles with Dedicated Vertical Tiers
      const baseTier = this.getPeripheralTierLift(pairKey);
      const distBoost = Math.min(0.65, horizDist * 0.065);
      const tierY =
        Math.max(start.y, end.y) +
        baseTier * THREE.MathUtils.lerp(1.0, 0.78, stackBlend) +
        distBoost +
        Math.abs(laneOffset) * 0.03;

      const sStub = new THREE.Vector3(
        start.x + latX * 0.35,
        Math.max(start.y + 0.2, tierY * 0.85),
        start.z + latZ * 0.35,
      );
      const mid = new THREE.Vector3(
        (start.x + end.x) * 0.5 + latX,
        tierY,
        (start.z + end.z) * 0.5 + latZ,
      );
      const eStub = new THREE.Vector3(
        end.x + latX * 0.35,
        Math.max(end.y + 0.2, tierY * 0.85),
        end.z + latZ * 0.35,
      );
      return [start.clone(), sStub, mid, eStub, end.clone()];
    };

    const autoPts = managedPoints();

    // Smoothly blend custom user-drawn Tap-to-Route waypoints out into clean stacked routing during Spread->Stack!
    if (waypoints && waypoints.length > 0 && stackBlend < 0.92) {
      const liftY = 0.58 + Math.abs(laneOffset) * 0.07;
      const autoMid = autoPts[Math.floor(autoPts.length / 2)];
      const blendedWaypoints = waypoints.map((wp) =>
        new THREE.Vector3(
          THREE.MathUtils.lerp(wp.x, autoMid.x, stackBlend),
          THREE.MathUtils.lerp(Math.max(wp.y, liftY), autoMid.y, stackBlend),
          THREE.MathUtils.lerp(wp.z, autoMid.z, stackBlend),
        ),
      );
      const pts: THREE.Vector3[] = [
        start.clone(),
        new THREE.Vector3(start.x, Math.max(start.y + 0.28, liftY), start.z),
        ...blendedWaypoints,
        new THREE.Vector3(end.x, Math.max(end.y + 0.28, liftY), end.z),
        end.clone(),
      ];
      return new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.35);
    }

    return new THREE.CatmullRomCurve3(autoPts, false, 'centripetal', 0.35);
  }

  private rebuildWires(): void {
    for (const wv of this.wireVisuals.values()) {
      this.wiresGroup.remove(wv.mesh);
      wv.mesh.geometry.dispose();
      wv.material.dispose();
    }
    this.wireVisuals.clear();
    this.wireHitMeshes = [];

    while (this.wireTiesGroup.children.length > 0) {
      const child = this.wireTiesGroup.children[0] as THREE.Mesh;
      this.wireTiesGroup.remove(child);
      child.geometry.dispose();
      (child.material as THREE.Material).dispose();
    }

    this.scene.updateMatrixWorld(true);
    this.stackBlend = this.computeCurrentStackBlend();

    // Group visible wires by unordered component pair & sort spatially for zero-cross parallel lanes
    interface VisibleWireMeta {
      wire: Wire;
      fromPad: PadDef;
      toPad: PadDef;
      pairKey: string;
      start: THREE.Vector3;
      end: THREE.Vector3;
      sortKey: number;
    }

    const groups = new Map<string, VisibleWireMeta[]>();
    for (const wire of this.currentWires) {
      const fromPad = PAD_BY_ID[wire.fromPadId];
      const toPad = PAD_BY_ID[wire.toPadId];
      if (!fromPad || !toPad) continue;
      if (
        !this.visibleComponents.has(fromPad.componentId) ||
        !this.visibleComponents.has(toPad.componentId)
      ) {
        continue;
      }

      const start = this.getPadWorldPos(wire.fromPadId);
      const end = this.getPadWorldPos(wire.toPadId);
      const pairKey = [fromPad.componentId, toPad.componentId].sort().join('|');
      const mostlyNS = Math.abs(end.z - start.z) >= Math.abs(end.x - start.x);
      const sortKey = mostlyNS ? (start.x + end.x) * 0.5 : (start.z + end.z) * 0.5;

      const list = groups.get(pairKey) ?? [];
      list.push({ wire, fromPad, toPad, pairKey, start, end, sortKey });
      groups.set(pairKey, list);
    }

    const tieMaterial = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.6,
      metalness: 0.15,
    });

    for (const [pairKey, items] of groups.entries()) {
      items.sort((a, b) => a.sortKey - b.sortKey || a.wire.id.localeCompare(b.wire.id));
      const midpoints: THREE.Vector3[] = [];
      let bundleTangent = new THREE.Vector3(0, 0, 1);

      items.forEach((item, laneIdx) => {
        const laneOffset = laneIdx - (items.length - 1) / 2;
        const curve = this.createManagedWireCurve(
          item.start,
          item.end,
          pairKey,
          laneOffset,
          item.wire.waypoints,
          this.stackBlend,
        );
        midpoints.push(curve.getPoint(0.5));
        if (laneIdx === Math.floor(items.length / 2)) {
          bundleTangent = curve.getTangent(0.5).normalize();
        }

        const isHeavyPower =
          item.fromPad.role === 'BAT_POS' ||
          item.fromPad.role === 'BAT_NEG' ||
          item.fromPad.role === 'CAP_POS' ||
          item.fromPad.role === 'CAP_NEG' ||
          item.toPad.role === 'BAT_POS' ||
          item.toPad.role === 'BAT_NEG' ||
          item.toPad.role === 'CAP_POS' ||
          item.toPad.role === 'CAP_NEG';
        const isMotorPhase =
          item.fromPad.role === 'MOTOR_PHASE_MOTOR' ||
          item.fromPad.role === 'MOTOR_PHASE_ESC' ||
          item.toPad.role === 'MOTOR_PHASE_MOTOR' ||
          item.toPad.role === 'MOTOR_PHASE_ESC';
        const radius = item.wire.awg
          ? WIRE_GAUGE_META[item.wire.awg].radius
          : isHeavyPower
            ? 0.095
            : isMotorPhase
              ? 0.068
              : 0.048;
        const tubularSegments = item.wire.waypoints && item.wire.waypoints.length > 0 ? 36 : 26;

        const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, 8, false);
        const mat = new THREE.MeshStandardMaterial({
          color: WIRE_COLOR_HEX[item.wire.color],
          roughness: 0.42,
          metalness: 0.12,
          emissive: '#000000',
          emissiveIntensity: 0,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.userData = { wireId: item.wire.id };
        this.wiresGroup.add(mesh);

        this.wireVisuals.set(item.wire.id, { wire: item.wire, mesh, material: mat });
        this.wireHitMeshes.push(mesh);
      });

      // Add sleek black cable-tie collar on 3-phase motor bundles & 3+ wire FC<->ESC harnesses
      if (
        (pairKey.includes('motor') && items.length >= 2) ||
        (pairKey === 'esc|fc' && items.length >= 3)
      ) {
        const center = new THREE.Vector3();
        for (const p of midpoints) center.add(p);
        center.divideScalar(midpoints.length);

        const maxSpread = midpoints.reduce(
          (acc, p) => Math.max(acc, p.distanceTo(center)),
          0.08,
        );
        const collarGeo = new THREE.BoxGeometry(
          Math.max(0.24, maxSpread * 2 + 0.16),
          0.16,
          0.14,
        );
        const collar = new THREE.Mesh(collarGeo, tieMaterial.clone());
        collar.position.copy(center);
        // Align collar perpendicular to the wire bundle tangent
        const yaw = Math.atan2(bundleTangent.x, bundleTangent.z);
        collar.rotation.y = yaw;
        this.wireTiesGroup.add(collar);
      }
    }

    tieMaterial.dispose();
    this.refreshWireAppearance();
  }

  private refreshWireAppearance(): void {
    const faultWires = this.blindExamMode
      ? new Set<string>()
      : new Set(this.currentReport?.faultWireIds ?? []);
    for (const [id, wv] of this.wireVisuals.entries()) {
      const isFault = faultWires.has(id);
      const isSelected = id === this.selectedWireId;
      if (isFault) {
        wv.material.emissive.set('#ef4444');
        wv.material.emissiveIntensity = 0.75;
      } else if (isSelected) {
        wv.material.emissive.set('#38bdf8');
        wv.material.emissiveIntensity = 0.65;
      } else {
        wv.material.emissive.set('#000000');
        wv.material.emissiveIntensity = 0;
      }
    }
  }

  private refreshPadHighlights(): void {
    const faultPads = this.blindExamMode
      ? new Set<string>()
      : new Set(this.currentReport?.faultPadIds ?? []);
    for (const [padId, pv] of this.padVisuals.entries()) {
      const ringMat = pv.ringMesh.material as THREE.MeshBasicMaterial;
      if (padId === this.meterRedPadId) {
        ringMat.color.set('#dc2626');
        ringMat.opacity = 0.98;
      } else if (padId === this.meterBlackPadId) {
        ringMat.color.set('#0f172a');
        ringMat.opacity = 0.98;
      } else if (padId === this.activeFromPadId) {
        ringMat.color.set('#38bdf8');
        ringMat.opacity = 0.95;
      } else if (faultPads.has(padId)) {
        ringMat.color.set('#ef4444');
        ringMat.opacity = 0.9;
      } else if (this.highlightedPadIds.has(padId)) {
        ringMat.color.set('#10b981');
        ringMat.opacity = 0.85;
      } else {
        ringMat.opacity = 0;
      }
    }
  }

  private updateHardwareIndicators(): void {
    const report = this.currentReport;
    const setLed = (key: string, on: boolean) => {
      const mat = this.statusLeds.get(key);
      if (mat) mat.emissiveIntensity = on ? 2.4 : 0.04;
    };

    if (!report) {
      setLed('esc_pwr', false);
      setLed('fc_pwr', false);
      setLed('fc_elrs', false);
      setLed('fc_gps', false);
      setLed('elrs_link', false);
      setLed('gps_fix', false);
      setLed('cam_pwr', false);
      setLed('vtx_tx', false);
      setLed('servo_pwr', false);
      return;
    }

    setLed('esc_pwr', report.subsystems.escPowered);
    setLed('fc_pwr', report.subsystems.fcPowered);
    setLed('fc_elrs', report.subsystems.elrsLinked);
    setLed('elrs_link', report.subsystems.elrsLinked);
    setLed('fc_gps', report.subsystems.gpsUartLinked);
    setLed('gps_fix', report.subsystems.gpsUartLinked && report.subsystems.compassLinked);
    setLed('cam_pwr', report.subsystems.cameraVideoLinked);
    setLed('vtx_tx', report.subsystems.vtxPowered);
    setLed('servo_pwr', report.subsystems.servoActive);

    // Sync 3D CW/CCW motor rotation ring & label (live flip + amber REV highlight when 2 phases swapped!)
    for (const ms of report.subsystems.motors) {
      const displayDir = ms.actualDirection ?? ms.expectedDirection;
      const entry = this.motorDirRings.get(ms.componentId);
      if (entry) {
        const nextState: 'idle' | 'spin' | 'reversed' | 'fault' = ms.faulted
          ? 'fault'
          : ms.directionReversed
            ? 'reversed'
            : ms.spinning
              ? 'spin'
              : 'idle';
        if (entry.state !== nextState || entry.dir !== displayDir) {
          entry.state = nextState;
          entry.dir = displayDir;
          const mat = entry.mesh.material as THREE.MeshBasicMaterial;
          if (mat.map) mat.map.dispose();
          mat.map = this.createMotorDirectionTexture(displayDir, nextState);
          mat.needsUpdate = true;
        }
      }

      const labelEntry = this.motorLabels.get(ms.componentId);
      if (labelEntry) {
        const shortName = COMPONENT_BY_ID[ms.componentId]?.shortName ?? `M${ms.motorIndex}`;
        const arrow = displayDir === 'CW' ? '↻' : '↺';
        const nextText = ms.directionReversed
          ? `${shortName} · ${displayDir} ${arrow} REV`
          : `${shortName} · ${displayDir} ${arrow}`;
        const nextColor = ms.faulted
          ? '#dc2626'
          : ms.directionReversed
            ? '#d97706'
            : ms.spinning
              ? '#15803d'
              : displayDir === 'CW'
                ? '#b45309'
                : '#0369a1';
        if (labelEntry.text !== nextText || labelEntry.color !== nextColor) {
          labelEntry.text = nextText;
          labelEntry.color = nextColor;
          const mat = labelEntry.mesh.material as THREE.MeshBasicMaterial;
          if (mat.map) mat.map.dispose();
          mat.map = this.createSilkscreenTexture(nextText, nextColor);
          mat.needsUpdate = true;
        }
      }
    }
  }

  /* 3D — Pointer / Touch Raycasting & Tap-to-Route Bench Waypoints */

  private bindPointerEvents(): void {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (ev) => {
      this.pointerDownPos.set(ev.clientX, ev.clientY);
      this.pointerMoved = false;
    });

    dom.addEventListener('pointermove', (ev) => {
      if (this.pointerDownPos.distanceTo(new THREE.Vector2(ev.clientX, ev.clientY)) > 8) {
        this.pointerMoved = true;
      }
      if (this.activeFromPadId && this.toolMode === 'wire') {
        const hit = this.raycastBenchPlane(ev);
        if (hit) this.updatePreviewLineToPoint(hit);
      }
    });

    dom.addEventListener('pointerup', (ev) => {
      if (this.pointerMoved) return;
      this.handleTap(ev);
    });
  }

  private updateNdc(ev: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastBenchPlane(ev: PointerEvent): THREE.Vector3 | null {
    this.updateNdc(ev);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const benchPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.68);
    const hitPoint = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(benchPlane, hitPoint)) return null;
    // Clamp inside ESD workbench mat bounds
    hitPoint.x = Math.max(-9.2, Math.min(9.2, hitPoint.x));
    hitPoint.z = Math.max(-9.2, Math.min(9.2, hitPoint.z));
    return hitPoint;
  }

  private updatePreviewLineToPoint(cursorPoint: THREE.Vector3 | null): void {
    if (!this.activeFromPadId) return;
    const start = this.getPadWorldPos(this.activeFromPadId);
    const pts: THREE.Vector3[] = [
      start,
      ...this.activeWaypoints.map((wp) => new THREE.Vector3(wp.x, wp.y, wp.z)),
    ];
    if (cursorPoint) {
      pts.push(cursorPoint);
    }
    if (pts.length < 2) return;

    const curve =
      pts.length === 2
        ? this.createManagedWireCurve(pts[0], pts[1], 'preview', 0, undefined, this.stackBlend)
        : new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.35);
    const sampled = curve.getPoints(24);

    if (!this.previewLine) {
      const geo = new THREE.BufferGeometry().setFromPoints(sampled);
      const mat = new THREE.LineBasicMaterial({ color: WIRE_COLOR_HEX[this.activeWireColor] });
      this.previewLine = new THREE.Line(geo, mat);
      this.scene.add(this.previewLine);
    } else {
      this.previewLine.geometry.setFromPoints(sampled);
      (this.previewLine.material as THREE.LineBasicMaterial).color.set(
        WIRE_COLOR_HEX[this.activeWireColor],
      );
    }
  }

  private handleTap(ev: PointerEvent): void {
    this.updateNdc(ev);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const activePadHits = this.padHitMeshes.filter((m) => {
      const padId = m.userData.padId as string;
      const pad = PAD_BY_ID[padId];
      const pv = this.padVisuals.get(padId);
      return Boolean(pad && pv && pv.group.visible && this.visibleComponents.has(pad.componentId));
    });

    if (this.toolMode === 'cut') {
      const wireHits = this.raycaster.intersectObjects(this.wireHitMeshes, false);
      if (wireHits.length > 0) {
        const wireId = wireHits[0].object.userData.wireId as string;
        this.callbacks.onWireTap(wireId);
        return;
      }
      this.callbacks.onEmptyTap();
      return;
    }

    if (this.toolMode === 'probe' && this.callbacks.onMeterProbeTap) {
      const visibleProbeHits = this.meterProbeHitMeshes.filter((m) => {
        const slot = m.userData.meterProbe as 'red' | 'black';
        return slot === 'red' ? this.redProbeGroup.visible : this.blackProbeGroup.visible;
      });
      if (visibleProbeHits.length > 0) {
        const probeHits = this.raycaster.intersectObjects(visibleProbeHits, false);
        if (probeHits.length > 0) {
          const slot = probeHits[0].object.userData.meterProbe as 'red' | 'black';
          this.callbacks.onMeterProbeTap(slot);
          return;
        }
      }
    }

    // Prioritize solder pads first
    const padHits = this.raycaster.intersectObjects(activePadHits, false);
    if (padHits.length > 0) {
      const padId = padHits[0].object.userData.padId as string;
      this.callbacks.onPadTap(padId);
      return;
    }

    // Option 1 Tap-to-Route: if currently routing from a pad in Spread mode, tapping the mat drops a neat bend waypoint!
    if (this.toolMode === 'wire' && this.activeFromPadId && this.layout === 'spread') {
      const hit = this.raycastBenchPlane(ev);
      if (hit) {
        // Snap gently to 0.25-unit bench routing grid for tidy parallel FPV harnesses
        const snapped: Vec3 = {
          x: Math.round(hit.x * 4) / 4,
          y: 0.72,
          z: Math.round(hit.z * 4) / 4,
        };
        this.callbacks.onBenchWaypointTap(snapped);
        return;
      }
    }

    const wireHits = this.raycaster.intersectObjects(this.wireHitMeshes, false);
    if (wireHits.length > 0) {
      const wireId = wireHits[0].object.userData.wireId as string;
      this.callbacks.onWireTap(wireId);
      return;
    }

    this.callbacks.onEmptyTap();
  }

  /* 3D — Animation Loop */

  private startLoop(): void {
    const tick = () => {
      this.rafId = requestAnimationFrame(tick);
      if (this.paused) return;

      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.elapsedTime;

      this.controls.update();
      this.animateComponentMorph(dt);
      this.animateMotors(dt);
      this.animateServo(elapsed);
      this.animateFaultEffects(dt, elapsed);

      this.renderer.render(this.scene, this.camera);
    };
    tick();
  }

  private animateComponentMorph(dt: number): void {
    let anyMoved = false;
    for (const [id, group] of this.componentGroups.entries()) {
      const target = this.componentTargets.get(id);
      if (!target) continue;
      const distSq = group.position.distanceToSquared(target);
      if (distSq > 0.0002) {
        group.position.lerp(target, Math.min(1, dt * 8.5));
        if (group.position.distanceToSquared(target) <= 0.0002) {
          group.position.copy(target);
        }
        anyMoved = true;
      }
    }
    if (anyMoved) {
      this.rebuildWires();
      this.syncMultimeterProbePositions();
      this.syncUsbCablePosition();
    }
  }

  private animateMotors(dt: number): void {
    if (!this.currentReport) return;
    const isMotorTest = this.currentReport.subsystems.motorTestActive;
    for (const ms of this.currentReport.subsystems.motors) {
      if (!ms.spinning) continue;
      const rotor = this.motorRotors.get(ms.componentId);
      if (!rotor) continue;
      const activeDir = ms.actualDirection ?? ms.expectedDirection;
      const dir = activeDir === 'CW' ? -1 : 1;
      const speedMult = isMotorTest
        ? 0.35 + (ms.throttlePct ?? 0.2) * 3.1
        : this.throttleSpinMultiplier;
      rotor.rotation.y += dir * dt * 22 * speedMult;
    }
  }

  private animateServo(elapsed: number): void {
    if (!this.servoHorn) return;
    if (!this.currentReport?.subsystems.servoActive) {
      this.servoHorn.rotation.y = 0;
      return;
    }
    if (this.servoSweepEnabled) {
      // Smooth ±60° PWM pan/drop servo sweep
      this.servoHorn.rotation.y = Math.sin(elapsed * 2.4) * (Math.PI / 3);
    } else {
      this.servoHorn.rotation.y = (this.servoManualAngleDeg * Math.PI) / 180;
    }
  }

  private animateFaultEffects(dt: number, elapsed: number): void {
    const report = this.currentReport;

    const faultWires = this.blindExamMode
      ? new Set<string>()
      : new Set(report?.faultWireIds ?? []);
    const pulse = 0.45 + 0.45 * Math.sin(elapsed * 10);
    for (const [id, wv] of this.wireVisuals.entries()) {
      if (faultWires.has(id)) {
        wv.material.emissiveIntensity = pulse;
      }
    }

    const shieldMat = this.smokeShieldMesh.material as THREE.MeshBasicMaterial;
    if (report?.smokeStopperTripped) {
      this.smokeShieldMesh.visible = true;
      shieldMat.opacity = 0.35 + 0.45 * Math.abs(Math.sin(elapsed * 7));
      const scale = 1 + 0.14 * Math.sin(elapsed * 7);
      this.smokeShieldMesh.scale.set(scale, scale, 1);
    } else {
      this.smokeShieldMesh.visible = false;
      shieldMat.opacity = 0;
    }

    if (report?.magicSmoke && report.damagedComponents.length > 0) {
      this.particleSpawnAccum += dt;
      if (this.particleSpawnAccum >= 0.07) {
        this.particleSpawnAccum = 0;
        for (const compId of report.damagedComponents) {
          const group = this.componentGroups.get(compId);
          if (!group || !group.visible) continue;
          const origin = group.position.clone();
          origin.y += 0.35;
          this.spawnParticle(origin, 'spark');
          this.spawnParticle(origin, 'smoke');
        }
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.particlesGroup.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.mesh.position.addScaledVector(p.velocity, dt);
      const t = p.age / p.maxAge;
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 1 - t);
      if (p.kind === 'smoke') {
        const s = 1 + t * 2.2;
        p.mesh.scale.set(s, s, s);
      } else {
        p.velocity.y -= 6.5 * dt;
      }
    }
  }

  private spawnParticle(origin: THREE.Vector3, kind: 'spark' | 'smoke'): void {
    const isSpark = kind === 'spark';
    const mat = new THREE.MeshBasicMaterial({
      color: isSpark ? (Math.random() > 0.4 ? '#fb923c' : '#fef08a') : '#94a3b8',
      transparent: true,
      opacity: isSpark ? 0.95 : 0.65,
    });
    const mesh = new THREE.Mesh(isSpark ? this.sparkGeo : this.smokeGeo, mat);
    mesh.position.set(
      origin.x + (Math.random() - 0.5) * 0.9,
      origin.y,
      origin.z + (Math.random() - 0.5) * 0.9,
    );
    const velocity = isSpark
      ? new THREE.Vector3(
          (Math.random() - 0.5) * 3.5,
          2.2 + Math.random() * 2.5,
          (Math.random() - 0.5) * 3.5,
        )
      : new THREE.Vector3(
          (Math.random() - 0.5) * 0.6,
          1.3 + Math.random() * 0.8,
          (Math.random() - 0.5) * 0.6,
        );

    this.particlesGroup.add(mesh);
    this.particles.push({
      mesh,
      velocity,
      age: 0,
      maxAge: isSpark ? 0.55 : 1.5,
      kind,
    });
  }

  private handleResize(): void {
    const width = Math.max(this.container.clientWidth, 200);
    const height = Math.max(this.container.clientHeight, 200);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }
}

export function getComponentDisplayName(id: ComponentId): string {
  return COMPONENT_BY_ID[id]?.name ?? id;
}
