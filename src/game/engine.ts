import {
  Color3,
  Color4,
  Engine,
  LinesMesh,
  Mesh,
  MeshBuilder,
  ParticleSystem,
  Scene,
  StandardMaterial,
  UniversalCamera,
  Vector3,
  WebGPUEngine,
} from '@babylonjs/core';
import { KiteAudio } from './audio';
import { buildAhmedabadEnvironment, EnvironmentRig } from './environment';
import { createPatangMesh, PatangInstance } from './patang';
import {
  ANCHOR_POS,
  createInitialKiteState,
  createInitialWind,
  KitePhysicsState,
  stepKitePhysics,
  updateWind,
  WindState,
} from './physics';
import { createPaperParticleTexture } from './textures';
import {
  CameraMode,
  ControlInputState,
  GamePhase,
  GraphicsQualitySetting,
  HudSnapshot,
  KITE_THEMES,
  KiteTheme,
  ResolvedGraphicsQuality,
} from './types';

interface RivalKite {
  patang: PatangInstance;
  stringLine: LinesMesh;
  anchor: Vector3;
  baseX: number;
  baseY: number;
  baseZ: number;
  orbitRx: number;
  orbitRy: number;
  speed: number;
  phase: number;
  cut: boolean;
  respawnTimer: number;
  pos: Vector3;
  vel: Vector3;
  spin: Vector3;
}

interface AmbientKite {
  patang: PatangInstance;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
}

interface WindRing {
  mesh: Mesh;
  pos: Vector3;
  cooldown: number;
  bobPhase: number;
}

const BEST_SCORE_STORAGE_KEY = 'kite_battle_best_score_v1';

function detectSoftwareGl(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const renderer = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
  } catch {
    return false;
  }
}

function detectAutoQuality(isSoftwareGl: boolean): ResolvedGraphicsQuality {
  if (isSoftwareGl) return 'low';
  const cores = navigator.hardwareConcurrency || 4;
  const isSmallMobile = Math.min(window.innerWidth, window.innerHeight) < 640;
  if (isSmallMobile || cores <= 2) return 'low';
  if (cores <= 4 || /Android|iPhone|iPad/i.test(navigator.userAgent)) return 'medium';
  return 'high';
}

function detectTouchDevice(): boolean {
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia?.('(pointer: coarse)').matches
  );
}

export class KiteBattleEngine {
  private canvas: HTMLCanvasElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private engine: Engine | WebGPUEngine | null = null;
  private scene: Scene | null = null;
  private camera: UniversalCamera | null = null;
  private env: EnvironmentRig | null = null;
  private playerPatang: PatangInstance | null = null;
  private playerString: LinesMesh | null = null;
  private playerStringPoints: Vector3[] = [];
  private confettiSystem: ParticleSystem | null = null;
  private confettiTex: ReturnType<typeof createPaperParticleTexture> | null = null;
  private audio = new KiteAudio();

  private rivals: RivalKite[] = [];
  private ambients: AmbientKite[] = [];
  private windRings: WindRing[] = [];

  private isSoftwareGl = false;
  private rendererLabel = 'WebGL 2';
  private graphicsSetting: GraphicsQualitySetting = 'auto';
  private resolvedQuality: ResolvedGraphicsQuality = 'medium';

  private phase: GamePhase = 'title';
  private cameraMode: CameraMode = 'terrace';
  private cameraSensitivity = 1.0;
  private showTouchControls = detectTouchDevice();
  private selectedKiteThemeId = KITE_THEMES[0].id;

  private wind: WindState = createInitialWind();
  private kite: KitePhysicsState = createInitialKiteState();

  private score = 0;
  private cuts = 0;
  private ringsPassed = 0;
  private bestScore = 0;
  private lastEventText: string | null = null;
  private lastEventSeq = 0;

  // Timing & feel
  private elapsed = 0;
  private hudEmitTimer = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private lastFrameMs = 0;
  private softwareLoopTimer = 0;
  private disposed = false;

  // Camera look-around offsets controlled by pointer drag
  private lookYaw = 0;
  private lookPitch = 0;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private currentCamPos = new Vector3(0, 2.35, 5.4);
  private currentCamTarget = new Vector3(0, 15, -24);

  // Inputs
  private keys = new Set<string>();
  private touchInput: ControlInputState = {
    moveX: 0,
    moveY: 0,
    reelIn: false,
    releaseOut: false,
    tug: false,
  };
  private tugQueued = false;

  // Bound event listeners
  private handleResizeBound = () => this.onResize();
  private handleKeyDownBound = (e: KeyboardEvent) => this.onKeyDown(e);
  private handleKeyUpBound = (e: KeyboardEvent) => this.onKeyUp(e);
  private handleBlurBound = () => this.onWindowBlur();
  private handlePointerDownBound = (e: PointerEvent) => this.onPointerDown(e);
  private handlePointerMoveBound = (e: PointerEvent) => this.onPointerMove(e);
  private handlePointerUpBound = () => this.onPointerUp();
  private handleWheelBound = (e: WheelEvent) => this.onWheel(e);

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    this.onHudUpdate = onHudUpdate;
    try {
      const saved = localStorage.getItem(BEST_SCORE_STORAGE_KEY);
      if (saved) this.bestScore = Math.max(0, parseInt(saved, 10) || 0);
    } catch {
      // ignore storage restrictions
    }
  }

  public async init(): Promise<void> {
    if (this.disposed) return;

    this.isSoftwareGl = detectSoftwareGl();
    this.resolvedQuality = detectAutoQuality(this.isSoftwareGl);

    // Initialize WebGPU when genuinely supported on hardware GPUs, otherwise reliable WebGL 2
    let useWebGpu = false;
    if (!this.isSoftwareGl && typeof navigator !== 'undefined' && 'gpu' in navigator) {
      try {
        useWebGpu = await WebGPUEngine.IsSupportedAsync;
      } catch {
        useWebGpu = false;
      }
    }

    if (useWebGpu) {
      try {
        const gpuEngine = new WebGPUEngine(this.canvas, {
          antialias: true,
          adaptToDeviceRatio: true,
          powerPreference: 'high-performance',
        });
        await gpuEngine.initAsync();
        this.engine = gpuEngine;
        this.rendererLabel = 'WebGPU';
      } catch {
        this.engine = null;
      }
    }

    if (!this.engine) {
      this.engine = new Engine(this.canvas, !this.isSoftwareGl, {
        preserveDrawingBuffer: false,
        stencil: true,
        powerPreference: 'high-performance',
        adaptToDeviceRatio: !this.isSoftwareGl,
        antialias: !this.isSoftwareGl,
      });
      this.rendererLabel = 'WebGL 2';
    }

    if (this.disposed) {
      this.engine.dispose();
      return;
    }

    this.applyHardwareScaling();

    const scene = new Scene(this.engine);
    this.scene = scene;

    // Smooth camera setup
    const camera = new UniversalCamera('mainCam', this.currentCamPos.clone(), scene);
    camera.minZ = 0.2;
    camera.maxZ = 760;
    camera.fov = 0.92;
    camera.setTarget(this.currentCamTarget);
    this.camera = camera;

    // Build Ahmedabad Uttarayan environment & sky
    this.env = buildAhmedabadEnvironment(scene, this.resolvedQuality);

    // Build player Patang
    const initialTheme = KITE_THEMES.find((t) => t.id === this.selectedKiteThemeId) || KITE_THEMES[0];
    this.playerPatang = createPatangMesh(scene, 'playerPatang', initialTheme, {
      scale: 1.38,
      withRibbonTail: true,
      gridRes: this.resolvedQuality === 'low' ? 6 : 8,
    });
    this.env.shadowGenerator?.addShadowCaster(this.playerPatang.canopy);

    // Initialize catenary manjha line (14 segments for smooth physical sag)
    this.playerStringPoints = Array.from({ length: 14 }, () => new Vector3(0, 2, 0));
    this.playerString = MeshBuilder.CreateLines(
      'playerManjha',
      { points: this.playerStringPoints, updatable: true },
      scene
    );
    this.playerString.color = new Color3(0.95, 0.92, 0.86);
    this.playerString.isPickable = false;

    // Build rival kites (interactive cutting targets in the sky corridor)
    this.buildRivalKites(scene);

    // Build distant ambient festival kites filling the Ahmedabad sky
    this.buildAmbientKites(scene);

    // Build subtle golden breeze rings (rewarding aerial gliding targets)
    this.buildWindRings(scene);

    // Build confetti burst particle system for kite cuts
    this.buildConfettiSystem(scene);

    // Bind events
    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound, { passive: false });
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('blur', this.handleBlurBound);
    window.addEventListener('pointerup', this.handlePointerUpBound);
    this.canvas.addEventListener('pointerdown', this.handlePointerDownBound);
    window.addEventListener('pointermove', this.handlePointerMoveBound);
    this.canvas.addEventListener('wheel', this.handleWheelBound, { passive: false });

    // Start frame loop (paced gracefully on software GL to avoid starving the browser UI)
    this.lastFrameMs = performance.now();
    this.syncVisuals(0);
    this.emitHud();

    if (this.isSoftwareGl) {
      const softTick = () => {
        if (this.disposed || !this.engine || !this.scene) return;
        this.stepFrame();
        this.scene.render();
        this.softwareLoopTimer = window.setTimeout(softTick, 65);
      };
      this.softwareLoopTimer = window.setTimeout(softTick, 40);
    } else {
      this.engine.runRenderLoop(() => {
        if (this.disposed || !this.scene) return;
        this.stepFrame();
        this.scene.render();
      });
    }
  }

  private buildRivalKites(scene: Scene): void {
    const slots = [
      { x: -12, y: 18, z: -26, rx: 8.5, ry: 3.4, speed: 0.45, theme: KITE_THEMES[1] },
      { x: 14, y: 21, z: -30, rx: 9.2, ry: 4.1, speed: 0.52, theme: KITE_THEMES[2] },
      { x: -3, y: 27, z: -36, rx: 11.0, ry: 3.8, speed: 0.42, theme: KITE_THEMES[3] },
      { x: 20, y: 16, z: -22, rx: 6.5, ry: 2.9, speed: 0.58, theme: KITE_THEMES[4] },
      { x: -19, y: 23, z: -32, rx: 7.5, ry: 3.6, speed: 0.48, theme: KITE_THEMES[5] },
      { x: 5, y: 14, z: -23, rx: 7.8, ry: 2.8, speed: 0.55, theme: KITE_THEMES[0] },
    ];

    slots.forEach((s, i) => {
      const patang = createPatangMesh(scene, `rivalPatang_${i}`, s.theme, {
        scale: 1.18,
        withRibbonTail: true,
        gridRes: 5,
      });
      const anchor = new Vector3(s.x * 1.15, -2.5, s.z + 14);
      const pos = new Vector3(s.x, s.y, s.z);
      const stringLine = MeshBuilder.CreateLines(
        `rivalLine_${i}`,
        { points: [anchor.clone(), pos.clone()], updatable: true },
        scene
      );
      stringLine.color = new Color3(0.86, 0.86, 0.84);
      stringLine.alpha = 0.55;
      stringLine.isPickable = false;

      this.rivals.push({
        patang,
        stringLine,
        anchor,
        baseX: s.x,
        baseY: s.y,
        baseZ: s.z,
        orbitRx: s.rx,
        orbitRy: s.ry,
        speed: s.speed,
        phase: i * 1.15,
        cut: false,
        respawnTimer: 0,
        pos,
        vel: new Vector3(),
        spin: new Vector3(),
      });
    });
  }

  private buildAmbientKites(scene: Scene): void {
    const count = this.resolvedQuality === 'low' ? 10 : 16;
    for (let i = 0; i < count; i++) {
      const theme = KITE_THEMES[i % KITE_THEMES.length];
      const patang = createPatangMesh(scene, `ambientKite_${i}`, theme, {
        scale: 0.9 + (i % 3) * 0.25,
        withRibbonTail: false,
        gridRes: 4,
      });
      const angle = -Math.PI * 0.44 + (i / count) * Math.PI * 0.88;
      const dist = 54 + (i % 4) * 18;
      const baseX = Math.sin(angle) * dist * 1.25;
      const baseY = 18 + (i % 5) * 7.5;
      const baseZ = -Math.cos(angle) * dist;
      patang.root.position.set(baseX, baseY, baseZ);
      this.ambients.push({
        patang,
        baseX,
        baseY,
        baseZ,
        phase: i * 0.9,
        speed: 0.28 + (i % 4) * 0.08,
      });
    }
  }

  private buildWindRings(scene: Scene): void {
    const ringMat = new StandardMaterial('windRingMat', scene);
    ringMat.diffuseColor = Color3.FromHexString('#fbbf24');
    ringMat.emissiveColor = Color3.FromHexString('#f59e0b').scale(0.85);
    ringMat.specularColor = new Color3(1, 0.95, 0.8);
    ringMat.alpha = 0.72;

    const coords = [
      new Vector3(-7.5, 19, -24),
      new Vector3(9.5, 22, -29),
    ];

    coords.forEach((pos, idx) => {
      const mesh = MeshBuilder.CreateTorus(
        `windRing_${idx}`,
        { diameter: 4.4, thickness: 0.16, tessellation: 28 },
        scene
      );
      mesh.position.copyFrom(pos);
      mesh.material = ringMat;
      mesh.isPickable = false;
      this.windRings.push({ mesh, pos: pos.clone(), cooldown: 0, bobPhase: idx * 2.1 });
    });
  }

  private buildConfettiSystem(scene: Scene): void {
    this.confettiTex = createPaperParticleTexture(scene);
    const ps = new ParticleSystem('cutConfetti', 85, scene);
    ps.particleTexture = this.confettiTex;
    ps.minSize = 0.12;
    ps.maxSize = 0.34;
    ps.minLifeTime = 0.65;
    ps.maxLifeTime = 1.65;
    ps.emitRate = 0;
    ps.minEmitPower = 4.5;
    ps.maxEmitPower = 11.5;
    ps.gravity = new Vector3(0, -6.5, 0);
    ps.direction1 = new Vector3(-1, 0.5, -1);
    ps.direction2 = new Vector3(1, 1.4, 1);
    ps.color1 = new Color4(1.0, 0.55, 0.12, 1.0);
    ps.color2 = new Color4(0.95, 0.2, 0.38, 1.0);
    ps.colorDead = new Color4(1.0, 0.92, 0.65, 0.0);
    ps.start();
    this.confettiSystem = ps;
  }

  private triggerConfettiBurst(worldPos: Vector3, hexColor: string): void {
    if (!this.confettiSystem) return;
    const c = Color3.FromHexString(hexColor);
    this.confettiSystem.emitter = worldPos.clone();
    this.confettiSystem.color1 = new Color4(c.r, c.g, c.b, 1);
    this.confettiSystem.color2 = new Color4(1, 0.85, 0.25, 1);
    this.confettiSystem.manualEmitCount = 48;
  }

  private applyHardwareScaling(): void {
    if (!this.engine) return;
    if (this.isSoftwareGl) {
      this.engine.setHardwareScalingLevel(1.25);
      return;
    }
    const dpr = window.devicePixelRatio || 1;
    if (this.resolvedQuality === 'low') {
      this.engine.setHardwareScalingLevel(Math.max(1.15, dpr * 0.85));
    } else if (this.resolvedQuality === 'medium') {
      this.engine.setHardwareScalingLevel(Math.max(1.0, Math.min(dpr, 1.25) > 1 ? 1 / Math.min(dpr, 1.25) : 1));
    } else {
      const cap = Math.min(dpr, 2.0);
      this.engine.setHardwareScalingLevel(1 / cap);
    }
  }

  private stepFrame(): void {
    const now = performance.now();
    const rawDt = (now - this.lastFrameMs) / 1000;
    this.lastFrameMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.phase === 'paused') return;

    // Brief tactile hitstop on kite cuts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    this.elapsed += dt;
    updateWind(this.wind, dt, this.elapsed);

    // Combine keyboard + touch input
    const combinedInput = this.readCombinedInput();
    const tugJustPressed = this.tugQueued;
    this.tugQueued = false;

    if (this.phase === 'playing') {
      const res = stepKitePhysics(this.kite, this.wind, combinedInput, dt, tugJustPressed);
      if (res.firedTug) {
        this.audio.playTugWhoosh();
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
      }
      if (res.snappedNow) {
        this.audio.playStringSnap();
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.35);
        this.phase = 'snapped';
        this.persistBestScore();
        this.emitHud();
      }
    } else if (this.phase === 'title') {
      // Gentle autopilot figure-eight soaring behind the Title Screen
      const autoInput: ControlInputState = {
        moveX: Math.sin(this.elapsed * 0.65) * 0.52,
        moveY: Math.cos(this.elapsed * 0.9) * 0.25 + 0.12,
        reelIn: false,
        releaseOut: false,
        tug: false,
      };
      stepKitePhysics(this.kite, this.wind, autoInput, dt, false);
    } else if (this.phase === 'snapped') {
      stepKitePhysics(this.kite, this.wind, { moveX: 0, moveY: 0, reelIn: false, releaseOut: false, tug: false }, dt, false);
    }

    // Update rival kites & check pench (cut) collisions
    this.updateRivals(dt);

    // Update ambient festival kites
    for (let i = 0; i < this.ambients.length; i++) {
      const a = this.ambients[i];
      const t = this.elapsed * a.speed + a.phase;
      a.patang.root.position.set(
        a.baseX + Math.sin(t) * 6.5,
        a.baseY + Math.cos(t * 1.3) * 2.4,
        a.baseZ + Math.sin(t * 0.6) * 2.5
      );
      a.patang.root.rotation.set(0.18, Math.sin(t) * 0.28, -Math.cos(t) * 0.32);
    }

    // Update golden wind rings & pass detection
    this.updateWindRings(dt);

    // Update player kite visuals, deformation, firki spool spin, and catenary manjha
    this.syncVisuals(dt, combinedInput);

    // Decay camera shake
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.6);

    // Update audio ambience
    const kiteSpeed = Math.hypot(this.kite.vx, this.kite.vy, this.kite.vz);
    this.audio.updateAmbient(
      dt,
      this.wind.speedMs * 3.6,
      this.kite.tension,
      kiteSpeed,
      combinedInput.reelIn || combinedInput.releaseOut,
      this.phase === 'playing'
    );

    // Smooth camera choreography
    this.updateCamera(dt);

    // Throttled HUD update (~14Hz) so React stays lightweight
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.07) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updateRivals(dt: number): void {
    const playerPos = new Vector3(this.kite.x, this.kite.y, this.kite.z);

    for (let i = 0; i < this.rivals.length; i++) {
      const r = this.rivals[i];
      if (r.cut) {
        r.respawnTimer -= dt;
        r.vel.x += (this.wind.dirX * this.wind.speedMs * 0.9 - r.vel.x) * Math.min(1, dt * 1.2);
        r.vel.z += (this.wind.dirZ * this.wind.speedMs * 0.9 - r.vel.z) * Math.min(1, dt * 1.2);
        r.vel.y = Math.max(-2.6, r.vel.y - dt * 1.5);
        r.pos.addInPlaceFromFloats(r.vel.x * dt, r.vel.y * dt, r.vel.z * dt);
        r.patang.root.position.copyFrom(r.pos);
        r.patang.root.rotation.addInPlaceFromFloats(r.spin.x * dt, r.spin.y * dt, r.spin.z * dt);
        r.stringLine.isVisible = false;

        if (r.respawnTimer <= 0) {
          r.cut = false;
          r.stringLine.isVisible = true;
          r.phase = Math.random() * Math.PI * 2;
        }
        continue;
      }

      const t = this.elapsed * r.speed + r.phase;
      const nx = r.baseX + Math.sin(t) * r.orbitRx;
      const ny = r.baseY + Math.sin(t * 1.7 + 0.5) * r.orbitRy;
      const nz = r.baseZ + Math.cos(t * 0.85) * 3.8;

      const vx = (nx - r.pos.x) / Math.max(dt, 0.001);
      r.pos.set(nx, ny, nz);
      r.patang.root.position.copyFrom(r.pos);
      r.patang.root.rotation.set(
        0.22 + Math.cos(t * 1.7) * 0.14,
        Math.sin(t) * 0.25,
        Math.max(-0.55, Math.min(0.55, -vx * 0.055))
      );
      r.patang.updateDeformation(this.elapsed + r.phase, this.wind.speedMs, 0.45, -vx * 0.04);

      // Update rival string line connecting down to neighboring rooftop
      MeshBuilder.CreateLines(
        `rivalLine_${i}`,
        { points: [r.anchor, r.pos], instance: r.stringLine },
        this.scene!
      );

      // Check pench (kite-cut) collision while playing
      if (this.phase === 'playing' && !this.kite.snapped) {
        const dist = Vector3.Distance(playerPos, r.pos);
        const cutRadius = this.kite.tugImpulse > 0.15 ? 3.55 : 2.75;
        if (dist < cutRadius) {
          r.cut = true;
          r.respawnTimer = 6.5;
          r.vel.set((Math.random() - 0.5) * 4, 1.4, -2.5);
          r.spin.set(1.6, 2.2, 3.1);

          const bonus = this.kite.tugImpulse > 0.15 ? 400 : 250;
          this.score += bonus;
          this.cuts += 1;
          this.persistBestScore();
          this.pushEvent(`Kai Po Che! +${bonus}`);
          this.audio.playKiteCut();
          this.triggerConfettiBurst(r.pos, r.patang.theme.primary);
          this.hitstopTimer = 0.045;
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.26);
          this.emitHud();
        }
      }
    }
  }

  private updateWindRings(dt: number): void {
    const playerPos = new Vector3(this.kite.x, this.kite.y, this.kite.z);
    for (const ring of this.windRings) {
      if (ring.cooldown > 0) {
        ring.cooldown -= dt;
        ring.mesh.isVisible = ring.cooldown <= 0;
        continue;
      }
      ring.bobPhase += dt * 1.8;
      ring.mesh.position.set(ring.pos.x, ring.pos.y + Math.sin(ring.bobPhase) * 0.65, ring.pos.z);
      ring.mesh.rotation.y += dt * 0.6;
      ring.mesh.rotation.x = Math.PI * 0.5;

      if (this.phase === 'playing' && !this.kite.snapped) {
        const d = Vector3.Distance(playerPos, ring.mesh.position);
        if (d < 3.4) {
          this.score += 100;
          this.ringsPassed += 1;
          this.kite.tension = Math.max(0.12, this.kite.tension - 0.18);
          this.kite.vy += 4.2;
          this.persistBestScore();
          this.pushEvent('Thermal Boost +100');
          this.audio.playRingPass();
          this.triggerConfettiBurst(ring.mesh.position, '#fbbf24');

          // Move ring to a fresh reachable aerial coordinate
          ring.pos.set(
            (Math.random() - 0.5) * 34,
            13 + Math.random() * 22,
            -18 - Math.random() * 22
          );
          ring.cooldown = 1.4;
          ring.mesh.isVisible = false;
          this.emitHud();
        }
      }
    }
  }

  private syncVisuals(dt: number, input?: ControlInputState): void {
    if (!this.playerPatang || !this.env || !this.playerString || !this.scene) return;

    this.playerPatang.root.position.set(this.kite.x, this.kite.y, this.kite.z);
    this.playerPatang.root.rotation.set(this.kite.pitchRad, this.kite.yawRad, this.kite.bankRad);
    this.playerPatang.updateDeformation(
      this.elapsed,
      this.wind.speedMs,
      this.kite.tension,
      this.kite.bankRad
    );

    // Update catenary manjha line from wooden firki spool on terrace to kite's bridle knot
    const bridleWorld = Vector3.TransformCoordinates(
      this.playerPatang.bridleAnchorLocal,
      this.playerPatang.root.getWorldMatrix()
    );
    const startX = ANCHOR_POS.x;
    const startY = ANCHOR_POS.y + 0.12;
    const startZ = ANCHOR_POS.z;

    if (this.kite.snapped) {
      this.playerString.isVisible = false;
    } else {
      this.playerString.isVisible = true;
      const segs = this.playerStringPoints.length;
      // More slack = deeper graceful parabolic sag
      const sagAmount = Math.max(0.18, (1.0 - this.kite.tension) * 3.8 + this.kite.stringLengthM * 0.018);

      for (let i = 0; i < segs; i++) {
        const t = i / (segs - 1);
        const px = startX + (bridleWorld.x - startX) * t;
        const py = startY + (bridleWorld.y - startY) * t - Math.sin(t * Math.PI) * sagAmount;
        const pz = startZ + (bridleWorld.z - startZ) * t;
        // Subtle lateral wind bow in string
        const bow = Math.sin(t * Math.PI) * (1 - this.kite.tension * 0.6) * this.wind.dirX * 1.1;
        this.playerStringPoints[i].set(px + bow, py, pz);
      }

      MeshBuilder.CreateLines(
        'playerManjha',
        { points: this.playerStringPoints, instance: this.playerString },
        this.scene
      );

      // Visual tension cue on manjha string color
      if (this.kite.tension > 0.85) {
        this.playerString.color.set(0.98, 0.25, 0.22);
      } else if (this.kite.tension > 0.65) {
        this.playerString.color.set(0.98, 0.72, 0.24);
      } else {
        this.playerString.color.set(0.96, 0.94, 0.88);
      }
    }

    // Spin wooden firki spool on terrace
    let spinDelta = 0;
    if (this.phase === 'playing' && input) {
      if (input.reelIn) spinDelta = -dt * 9.5;
      else if (input.releaseOut) spinDelta = dt * 11.0;
    }
    this.env.update(this.elapsed, this.wind.speedMs, this.wind.dirX, this.wind.dirZ, spinDelta);
  }

  private updateCamera(dt: number): void {
    if (!this.camera) return;

    const desiredPos = new Vector3();
    const desiredTarget = new Vector3();

    if (this.phase === 'title') {
      // Sweeping scenic rooftop camera framing Ahmedabad skyline & hero patang in bright winter sky
      const sway = Math.sin(this.elapsed * 0.18) * 2.2;
      desiredPos.set(sway, 2.7 + Math.cos(this.elapsed * 0.22) * 0.3, 5.4);
      desiredTarget.set(this.kite.x * 0.35 + 1.5, 13.5, -26);
    } else if (this.cameraMode === 'chase') {
      // Dynamic third-person aerial chase camera trailing behind & slightly above the kite
      const backOffset = 10.5;
      desiredPos.set(
        this.kite.x * 0.9 + Math.sin(this.lookYaw) * backOffset,
        Math.max(4.5, this.kite.y - 1.2 + Math.sin(this.lookPitch) * 6.0),
        this.kite.z + Math.cos(this.lookYaw) * backOffset
      );
      desiredTarget.set(this.kite.x, this.kite.y + 0.5, this.kite.z - 6);
    } else if (this.cameraMode === 'sky') {
      // Wide panoramic rooftop-to-sky camera framing player, firki, parapet, and fighting arena
      desiredPos.set(Math.sin(this.lookYaw) * 3.8, 4.6 + this.lookPitch * 2.5, 8.2);
      desiredTarget.set(this.kite.x * 0.45, Math.max(10, this.kite.y * 0.72), -24);
    } else {
      // Authentic Terrace first-person Uttarayan view behind the wooden firki spool
      desiredPos.set(
        Math.sin(this.lookYaw) * 1.4,
        2.35 + Math.sin(this.lookPitch) * 0.5,
        5.55
      );
      desiredTarget.set(
        this.kite.x * 0.62 + Math.sin(this.lookYaw) * 14,
        Math.max(9, this.kite.y * 0.78 + Math.sin(this.lookPitch) * 12),
        this.kite.z * 0.82
      );
    }

    const posDamp = 1 - Math.exp(-5.0 * dt);
    const tgtDamp = 1 - Math.exp(-6.5 * dt);
    this.currentCamPos = Vector3.Lerp(this.currentCamPos, desiredPos, posDamp);
    this.currentCamTarget = Vector3.Lerp(this.currentCamTarget, desiredTarget, tgtDamp);

    // Subtle decaying camera shake on khech tugs & cuts
    if (this.shakeIntensity > 0.002) {
      const sx = (Math.random() - 0.5) * this.shakeIntensity;
      const sy = (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.set(this.currentCamPos.x + sx, this.currentCamPos.y + sy, this.currentCamPos.z);
    } else {
      this.camera.position.copyFrom(this.currentCamPos);
    }
    this.camera.setTarget(this.currentCamTarget);

    // Gentle FOV boost when tugging or high tension
    const targetFov = this.cameraMode === 'chase' ? 0.96 + this.kite.tugImpulse * 0.08 : 0.90 + this.kite.tugImpulse * 0.04;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 5);
  }

  private readCombinedInput(): ControlInputState {
    let kx = 0;
    let ky = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) kx -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) kx += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) ky += 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) ky -= 1;

    const moveX = Math.max(-1, Math.min(1, kx + this.touchInput.moveX));
    const moveY = Math.max(-1, Math.min(1, ky + this.touchInput.moveY));
    const reelIn = this.keys.has('KeyE') || this.keys.has('KeyR') || this.touchInput.reelIn;
    const releaseOut = this.keys.has('KeyQ') || this.keys.has('KeyZ') || this.touchInput.releaseOut;
    const tug = this.touchInput.tug;

    return { moveX, moveY, reelIn, releaseOut, tug };
  }

  private pushEvent(text: string): void {
    this.lastEventText = text;
    this.lastEventSeq += 1;
  }

  private persistBestScore(): void {
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      try {
        localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(this.bestScore));
      } catch {
        // ignore
      }
    }
  }

  // --- Public UI Controls ---

  public startGame(): void {
    this.audio.unlock();
    this.resetRunState();
    this.phase = 'playing';
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.pushEvent('Catch the breeze!');
    this.emitHud();
  }

  public restartGame(): void {
    this.audio.unlock();
    this.resetRunState();
    this.phase = 'playing';
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.emitHud();
  }

  public returnToTitle(): void {
    this.resetRunState();
    this.phase = 'title';
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.keys.clear();
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastFrameMs = performance.now();
      this.emitHud();
    }
  }

  public cycleCameraMode(): void {
    const order: CameraMode[] = ['terrace', 'chase', 'sky'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.emitHud();
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.emitHud();
  }

  public setCameraSensitivity(val: number): void {
    this.cameraSensitivity = Math.max(0.4, Math.min(2.0, val));
    this.emitHud();
  }

  public setGraphicsQuality(setting: GraphicsQualitySetting): void {
    this.graphicsSetting = setting;
    this.resolvedQuality = setting === 'auto' ? detectAutoQuality(this.isSoftwareGl) : setting;
    this.applyHardwareScaling();
    this.env?.applyQuality(this.resolvedQuality);
    if (this.env?.shadowGenerator && this.playerPatang) {
      this.env.shadowGenerator.addShadowCaster(this.playerPatang.canopy);
    }
    this.emitHud();
  }

  public setShowTouchControls(show: boolean): void {
    this.showTouchControls = show;
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud();
  }

  public setKiteTheme(themeId: string): void {
    const theme: KiteTheme | undefined = KITE_THEMES.find((t) => t.id === themeId);
    if (!theme || !this.playerPatang) return;
    this.selectedKiteThemeId = theme.id;
    this.playerPatang.setTheme(theme);
    this.emitHud();
  }

  public setTouchJoystick(x: number, y: number): void {
    this.touchInput.moveX = Math.max(-1, Math.min(1, x));
    this.touchInput.moveY = Math.max(-1, Math.min(1, y));
  }

  public setTouchReel(active: boolean): void {
    this.touchInput.reelIn = active;
  }

  public setTouchRelease(active: boolean): void {
    this.touchInput.releaseOut = active;
  }

  public triggerTug(): void {
    this.audio.unlock();
    this.tugQueued = true;
  }

  private resetRunState(): void {
    this.kite = createInitialKiteState();
    this.wind = createInitialWind();
    this.score = 0;
    this.cuts = 0;
    this.ringsPassed = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.lastEventText = null;
    this.keys.clear();
    this.touchInput = { moveX: 0, moveY: 0, reelIn: false, releaseOut: false, tug: false };
    this.rivals.forEach((r) => {
      r.cut = false;
      r.respawnTimer = 0;
      r.stringLine.isVisible = true;
    });
  }

  private emitHud(): void {
    const activeRivals = this.rivals.filter((r) => !r.cut).length;
    const deg = ((this.wind.directionRad * 180) / Math.PI + 360) % 360;
    this.onHudUpdate({
      phase: this.phase,
      windSpeedKmh: Math.round(this.wind.speedMs * 3.6),
      windDirectionDeg: Math.round(deg),
      windGustLabel: this.wind.label,
      tensionPct: Math.round(this.kite.tension * 100),
      stringLengthM: Math.round(this.kite.stringLengthM),
      maxStringLengthM: this.kite.maxStringLengthM,
      altitudeM: Math.max(0, Math.round(this.kite.y)),
      kiteStatus: this.kite.status,
      score: this.score,
      cuts: this.cuts,
      ringsPassed: this.ringsPassed,
      bestScore: this.bestScore,
      activeRivals,
      cameraMode: this.cameraMode,
      graphicsSetting: this.graphicsSetting,
      resolvedQuality: this.resolvedQuality,
      rendererLabel: this.rendererLabel,
      muted: this.audio.isMuted(),
      cameraSensitivity: this.cameraSensitivity,
      showTouchControls: this.showTouchControls,
      lastEventText: this.lastEventText,
      lastEventSeq: this.lastEventSeq,
      snapReason: this.kite.snapReason,
      selectedKiteThemeId: this.selectedKiteThemeId,
    });
  }

  // --- Event Handlers ---

  private onResize(): void {
    this.engine?.resize();
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (this.phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      this.startGame();
      return;
    }

    if (this.phase === 'snapped' && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR')) {
      this.restartGame();
      return;
    }

    if (e.code === 'KeyC' && !e.repeat) {
      this.cycleCameraMode();
      return;
    }

    if (e.code === 'KeyM' && !e.repeat) {
      this.toggleMute();
      return;
    }

    if ((e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat && this.phase === 'playing') {
      this.audio.unlock();
      this.tugQueued = true;
    }

    this.keys.add(e.code);
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private onWindowBlur(): void {
    this.keys.clear();
    this.isDraggingLook = false;
    this.touchInput.moveX = 0;
    this.touchInput.moveY = 0;
    this.touchInput.reelIn = false;
    this.touchInput.releaseOut = false;
  }

  private onPointerDown(e: PointerEvent): void {
    this.audio.unlock();
    if (this.phase !== 'playing') return;
    if (e.button === 0 || e.pointerType === 'touch') {
      this.isDraggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.isDraggingLook || this.phase !== 'playing') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    const sens = 0.0042 * this.cameraSensitivity;
    this.lookYaw = Math.max(-0.75, Math.min(0.75, this.lookYaw - dx * sens));
    this.lookPitch = Math.max(-0.35, Math.min(0.55, this.lookPitch - dy * sens));
  }

  private onPointerUp(): void {
    this.isDraggingLook = false;
  }

  private onWheel(e: WheelEvent): void {
    if (this.phase !== 'playing') return;
    e.preventDefault();
    this.audio.unlock();
    const step = Math.sign(e.deltaY) * 2.2;
    this.kite.stringLengthM = Math.max(
      this.kite.minStringLengthM,
      Math.min(this.kite.maxStringLengthM, this.kite.stringLengthM + step)
    );
    this.audio.playReelClick();
  }

  public dispose(): void {
    this.disposed = true;
    clearTimeout(this.softwareLoopTimer);
    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('blur', this.handleBlurBound);
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDownBound);
    window.removeEventListener('pointermove', this.handlePointerMoveBound);
    this.canvas.removeEventListener('wheel', this.handleWheelBound);

    this.confettiSystem?.dispose();
    this.confettiTex?.dispose();
    this.playerPatang?.dispose();
    this.rivals.forEach((r) => {
      r.patang.dispose();
      r.stringLine.dispose();
    });
    this.ambients.forEach((a) => a.patang.dispose());
    this.env?.dispose();
    this.audio.dispose();
    this.scene?.dispose();
    this.engine?.dispose();
    this.scene = null;
    this.engine = null;
  }
}
