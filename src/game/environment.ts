import {
  Color3,
  Color4,
  DirectionalLight,
  Effect,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  ShaderMaterial,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import {
  createBambooTexture,
  createCloudTexture,
  createFacadeTexture,
  createFirkiThreadTexture,
  createTerraceConcreteTexture,
  createWaterTankTexture,
} from './textures';
import { ResolvedGraphicsQuality } from './types';

export interface EnvironmentRig {
  sunLight: DirectionalLight;
  hemiLight: HemisphericLight;
  shadowGenerator: ShadowGenerator | null;
  skyMat: ShaderMaterial;
  firkiSpool: TransformNode;
  firkiDrum: Mesh;
  clouds: Array<{ mesh: Mesh; speed: number; baseX: number }>;
  clothes: Array<{ mesh: Mesh; phase: number }>;
  buntingFlags: Array<{ mesh: Mesh; phase: number }>;
  update: (time: number, windSpeedMs: number, windDirX: number, windDirZ: number, reelSpinDelta: number) => void;
  applyQuality: (quality: ResolvedGraphicsQuality) => void;
  dispose: () => void;
}

const SKY_VERT = `
  precision highp float;
  attribute vec3 position;
  uniform mat4 worldViewProjection;
  varying vec3 vWorldPos;
  void main(void) {
    vWorldPos = position;
    gl_Position = worldViewProjection * vec4(position, 1.0);
  }
`;

const SKY_FRAG = `
  precision highp float;
  varying vec3 vWorldPos;
  uniform vec3 sunDir;
  void main(void) {
    vec3 dir = normalize(vWorldPos);
    float h = clamp(dir.y, 0.0, 1.0);

    // Realistic crisp January Uttarayan sky in Ahmedabad
    vec3 zenithColor = vec3(0.11, 0.34, 0.72);
    vec3 midSkyColor = vec3(0.32, 0.60, 0.90);
    vec3 horizonColor = vec3(0.84, 0.87, 0.89);

    vec3 sky = mix(horizonColor, midSkyColor, smoothstep(0.0, 0.26, h));
    sky = mix(sky, zenithColor, smoothstep(0.24, 0.88, h));

    // Warm winter sun scatter (Mie halo + crisp disc)
    vec3 sDir = normalize(sunDir);
    float sunDot = max(dot(dir, sDir), 0.0);
    float mieGlow = pow(sunDot, 7.0) * 0.28 + pow(sunDot, 48.0) * 0.42;
    float sunDisc = smoothstep(0.9985, 0.9994, sunDot);

    sky += vec3(1.0, 0.91, 0.72) * mieGlow;
    sky = mix(sky, vec3(1.0, 0.98, 0.92), sunDisc);

    // Subtle warm dust haze hugging horizon line
    float hazeBand = pow(1.0 - h, 5.5);
    sky = mix(sky, vec3(0.91, 0.87, 0.82), hazeBand * 0.38);

    gl_FragColor = vec4(sky, 1.0);
  }
`;

function seeded(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function buildAhmedabadEnvironment(
  scene: Scene,
  initialQuality: ResolvedGraphicsQuality
): EnvironmentRig {
  // Match scene clear color and horizon haze fog to sky horizon
  scene.clearColor = new Color4(0.76, 0.83, 0.89, 1.0);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = new Color3(0.84, 0.86, 0.87);
  scene.fogDensity = 0.0042;

  const sunDirection = new Vector3(0.48, 0.56, -0.68).normalize();

  // Procedural sky dome
  Effect.ShadersStore['uttarayanSkyVertexShader'] = SKY_VERT;
  Effect.ShadersStore['uttarayanSkyFragmentShader'] = SKY_FRAG;

  const skyMat = new ShaderMaterial(
    'uttarayanSkyMat',
    scene,
    { vertex: 'uttarayanSky', fragment: 'uttarayanSky' },
    {
      attributes: ['position'],
      uniforms: ['worldViewProjection', 'sunDir'],
      needAlphaBlending: false,
    }
  );
  skyMat.setVector3('sunDir', sunDirection);
  skyMat.backFaceCulling = false;

  const skyDome = MeshBuilder.CreateSphere('skyDome', { diameter: 620, segments: 24 }, scene);
  skyDome.material = skyMat;
  skyDome.infiniteDistance = true;
  skyDome.isPickable = false;

  // Natural sunlight rig (warm directional sun + cool sky / warm terracotta ground bounce)
  const sunLight = new DirectionalLight('sunLight', sunDirection.scale(-1), scene);
  sunLight.position = sunDirection.scale(90);
  sunLight.diffuse = new Color3(1.0, 0.94, 0.84);
  sunLight.specular = new Color3(1.0, 0.95, 0.86);
  sunLight.intensity = 2.65;

  const hemiLight = new HemisphericLight('hemiLight', new Vector3(0, 1, 0), scene);
  hemiLight.diffuse = new Color3(0.68, 0.83, 0.98);
  hemiLight.groundColor = new Color3(0.58, 0.45, 0.34);
  hemiLight.intensity = 1.05;

  // Shadows
  const createShadowGenerator = (quality: ResolvedGraphicsQuality): ShadowGenerator | null => {
    if (quality === 'low') return null;
    const mapSize = quality === 'high' ? 2048 : 1024;
    const sg = new ShadowGenerator(mapSize, sunLight);
    sg.useBlurExponentialShadowMap = quality === 'high';
    sg.blurKernel = quality === 'high' ? 16 : 8;
    sg.bias = 0.0005;
    sg.darkness = 0.38;
    return sg;
  };
  let shadowGenerator: ShadowGenerator | null = createShadowGenerator(initialQuality);
  const setupShadows = (quality: ResolvedGraphicsQuality) => {
    if (shadowGenerator) {
      shadowGenerator.dispose();
    }
    shadowGenerator = createShadowGenerator(quality);
    return shadowGenerator;
  };

  // Drifting volumetric-style cumulus clouds
  const cloudTexA = createCloudTexture(scene, 1);
  const cloudTexB = createCloudTexture(scene, 2);
  const clouds: Array<{ mesh: Mesh; speed: number; baseX: number }> = [];
  const rand = seeded(2026);
  for (let i = 0; i < 16; i++) {
    const plane = MeshBuilder.CreatePlane(
      `cloud_${i}`,
      { width: 46 + rand() * 54, height: 22 + rand() * 20, sideOrientation: Mesh.DOUBLESIDE },
      scene
    );
    const angle = -Math.PI * 0.82 + (i / 16) * Math.PI * 1.64;
    const dist = 145 + rand() * 85;
    const baseX = Math.sin(angle) * dist;
    plane.position.set(baseX, 54 + rand() * 48, -Math.cos(angle) * dist - 15);
    plane.lookAt(new Vector3(0, plane.position.y * 0.5, 0));

    const cMat = new StandardMaterial(`cloudMat_${i}`, scene);
    cMat.diffuseTexture = i % 2 === 0 ? cloudTexA : cloudTexB;
    cMat.opacityTexture = i % 2 === 0 ? cloudTexA : cloudTexB;
    cMat.emissiveColor = new Color3(0.95, 0.96, 0.98);
    cMat.disableLighting = true;
    cMat.backFaceCulling = false;
    cMat.alpha = 0.72 + rand() * 0.2;
    plane.material = cMat;
    plane.isPickable = false;
    clouds.push({ mesh: plane, speed: 0.7 + rand() * 1.4, baseX });
  }

  // Materials for hero terrace
  const { albedo: concreteAlbedo, bump: concreteBump } = createTerraceConcreteTexture(scene);
  const terraceMat = new PBRMaterial('terraceMat', scene);
  terraceMat.albedoTexture = concreteAlbedo;
  terraceMat.bumpTexture = concreteBump;
  terraceMat.bumpTexture.level = 0.55;
  terraceMat.roughness = 0.88;
  terraceMat.metallic = 0.0;

  const parapetMat = new PBRMaterial('parapetMat', scene);
  parapetMat.albedoColor = Color3.FromHexString('#e7dbc8');
  parapetMat.roughness = 0.86;
  parapetMat.metallic = 0;

  const copingMat = new PBRMaterial('copingMat', scene);
  copingMat.albedoColor = Color3.FromHexString('#b3593a'); // authentic terracotta coping
  copingMat.roughness = 0.78;
  copingMat.metallic = 0;

  const tankBlackTex = createWaterTankTexture(scene, '#1d242b');
  const tankBlackMat = new PBRMaterial('tankBlackMat', scene);
  tankBlackMat.albedoTexture = tankBlackTex;
  tankBlackMat.roughness = 0.52;
  tankBlackMat.metallic = 0.06;

  const tankBlueTex = createWaterTankTexture(scene, '#1d568c');
  const tankBlueMat = new PBRMaterial('tankBlueMat', scene);
  tankBlueMat.albedoTexture = tankBlueTex;
  tankBlueMat.roughness = 0.48;
  tankBlueMat.metallic = 0.06;

  const steelMat = new PBRMaterial('steelMat', scene);
  steelMat.albedoColor = new Color3(0.72, 0.75, 0.78);
  steelMat.metallic = 0.85;
  steelMat.roughness = 0.3;

  const woodMat = new PBRMaterial('woodMat', scene);
  woodMat.albedoColor = Color3.FromHexString('#7c4d2b');
  woodMat.roughness = 0.72;
  woodMat.metallic = 0;

  // --- HERO AHMEDABAD ROOFTOP TERRACE ---
  const heroGroup = new TransformNode('heroTerrace', scene);

  const slab = MeshBuilder.CreateBox('heroSlab', { width: 14, height: 0.4, depth: 12 }, scene);
  slab.position.set(0, -0.2, 1.0);
  slab.material = terraceMat;
  slab.receiveShadows = true;
  slab.parent = heroGroup;

  // Building base dropping below terrace so edge cameras look grounded
  const heroBody = MeshBuilder.CreateBox('heroBody', { width: 13.8, height: 18, depth: 11.8 }, scene);
  heroBody.position.set(0, -9.4, 1.0);
  const heroWallMat = new PBRMaterial('heroWallMat', scene);
  heroWallMat.albedoTexture = createFacadeTexture(scene, 'hero', '#e3cfa9', '#f4ede1', 4, 3);
  heroWallMat.roughness = 0.85;
  heroWallMat.metallic = 0;
  heroBody.material = heroWallMat;
  heroBody.parent = heroGroup;

  // Perimeter parapet walls with terracotta coping caps
  const walls: Array<{ w: number; d: number; x: number; z: number }> = [
    { w: 14, d: 0.36, x: 0, z: -4.82 }, // front (skyward) parapet
    { w: 14, d: 0.36, x: 0, z: 6.82 }, // rear parapet
    { w: 0.36, d: 12, x: -6.82, z: 1.0 }, // left parapet
    { w: 0.36, d: 12, x: 6.82, z: 1.0 }, // right parapet
  ];
  walls.forEach((p, idx) => {
    const wall = MeshBuilder.CreateBox(`parapet_${idx}`, { width: p.w, height: 1.05, depth: p.d }, scene);
    wall.position.set(p.x, 0.525, p.z);
    wall.material = parapetMat;
    wall.receiveShadows = true;
    wall.parent = heroGroup;
    shadowGenerator?.addShadowCaster(wall);

    const coping = MeshBuilder.CreateBox(
      `coping_${idx}`,
      { width: p.w + 0.14, height: 0.11, depth: p.d + 0.14 },
      scene
    );
    coping.position.set(p.x, 1.09, p.z);
    coping.material = copingMat;
    coping.receiveShadows = true;
    coping.parent = heroGroup;
  });

  // Corner masonry pillars
  [
    [-6.82, -4.82],
    [6.82, -4.82],
    [-6.82, 6.82],
    [6.82, 6.82],
  ].forEach(([px, pz], i) => {
    const pillar = MeshBuilder.CreateBox(`pillar_${i}`, { width: 0.56, height: 1.32, depth: 0.56 }, scene);
    pillar.position.set(px, 0.66, pz);
    pillar.material = parapetMat;
    pillar.parent = heroGroup;
    shadowGenerator?.addShadowCaster(pillar);

    const cap = MeshBuilder.CreateBox(`pillarCap_${i}`, { width: 0.68, height: 0.12, depth: 0.68 }, scene);
    cap.position.set(px, 1.36, pz);
    cap.material = copingMat;
    cap.parent = heroGroup;
  });

  // Stairwell cabin (Mumty) on rear-left corner
  const mumty = MeshBuilder.CreateBox('mumty', { width: 3.3, height: 2.8, depth: 3.2 }, scene);
  mumty.position.set(-4.6, 1.4, -0.4);
  const mumtyMat = new PBRMaterial('mumtyMat', scene);
  mumtyMat.albedoColor = Color3.FromHexString('#ecdcb9');
  mumtyMat.roughness = 0.88;
  mumtyMat.metallic = 0;
  mumty.material = mumtyMat;
  mumty.receiveShadows = true;
  mumty.parent = heroGroup;
  shadowGenerator?.addShadowCaster(mumty);

  const mumtyRoof = MeshBuilder.CreateBox('mumtyRoof', { width: 3.65, height: 0.18, depth: 3.55 }, scene);
  mumtyRoof.position.set(-4.6, 2.86, -0.4);
  mumtyRoof.material = copingMat;
  mumtyRoof.parent = heroGroup;

  // Metal terrace door on mumty
  const door = MeshBuilder.CreateBox('mumtyDoor', { width: 0.96, height: 2.05, depth: 0.08 }, scene);
  door.position.set(-2.95, 1.02, -0.2);
  door.rotation.y = Math.PI * 0.5;
  const doorMat = new PBRMaterial('doorMat', scene);
  doorMat.albedoColor = Color3.FromHexString('#2f4f4f');
  doorMat.roughness = 0.55;
  doorMat.metallic = 0.35;
  door.material = doorMat;
  door.parent = heroGroup;

  // Elevated Sintex water tank on top of mumty
  const tankStand = MeshBuilder.CreateBox('tankStand', { width: 1.5, height: 0.55, depth: 1.5 }, scene);
  tankStand.position.set(-4.8, 3.22, -0.6);
  tankStand.material = parapetMat;
  tankStand.parent = heroGroup;

  const tankBody = MeshBuilder.CreateCylinder('heroWaterTank', { height: 1.45, diameter: 1.32, tessellation: 18 }, scene);
  tankBody.position.set(-4.8, 4.2, -0.6);
  tankBody.material = tankBlackMat;
  tankBody.parent = heroGroup;
  shadowGenerator?.addShadowCaster(tankBody);

  const tankLid = MeshBuilder.CreateCylinder('heroWaterTankLid', { height: 0.1, diameter: 0.52, tessellation: 12 }, scene);
  tankLid.position.set(-4.8, 4.96, -0.6);
  tankLid.material = tankBlackMat;
  tankLid.parent = heroGroup;

  // Second water tank on far right roof edge
  const rightTank = MeshBuilder.CreateCylinder('rightWaterTank', { height: 1.3, diameter: 1.15, tessellation: 16 }, scene);
  rightTank.position.set(5.2, 0.95, -2.8);
  rightTank.material = tankBlueMat;
  rightTank.parent = heroGroup;
  const rightStand = MeshBuilder.CreateBox('rightTankStand', { width: 1.3, height: 0.3, depth: 1.3 }, scene);
  rightStand.position.set(5.2, 0.15, -2.8);
  rightStand.material = parapetMat;
  rightStand.parent = heroGroup;
  shadowGenerator?.addShadowCaster(rightTank);

  // Solar water heater rack on rear-right side of terrace
  const solarRack = new TransformNode('solarRack', scene);
  solarRack.position.set(4.1, 0.0, 2.2);
  solarRack.rotation.y = -0.35;
  solarRack.parent = heroGroup;

  const solarDrum = MeshBuilder.CreateCylinder('solarDrum', { height: 1.9, diameter: 0.44, tessellation: 14 }, scene);
  solarDrum.rotation.z = Math.PI * 0.5;
  solarDrum.position.set(0, 1.32, -0.25);
  solarDrum.material = steelMat;
  solarDrum.parent = solarRack;

  const solarPanel = MeshBuilder.CreateBox('solarPanel', { width: 1.85, height: 0.06, depth: 1.35 }, scene);
  solarPanel.position.set(0, 0.78, 0.25);
  solarPanel.rotation.x = 0.52;
  const solarGlassMat = new PBRMaterial('solarGlassMat', scene);
  solarGlassMat.albedoColor = Color3.FromHexString('#172554');
  solarGlassMat.metallic = 0.75;
  solarGlassMat.roughness = 0.18;
  solarPanel.material = solarGlassMat;
  solarPanel.parent = solarRack;

  [-0.8, 0.8].forEach((lx) => {
    const leg = MeshBuilder.CreateCylinder(`solarLeg_${lx}`, { height: 1.35, diameter: 0.055, tessellation: 6 }, scene);
    leg.position.set(lx, 0.675, -0.25);
    leg.material = steelMat;
    leg.parent = solarRack;
  });

  // DTH Satellite dish on front-right parapet
  const dishPost = MeshBuilder.CreateCylinder('dishPost', { height: 0.85, diameter: 0.05, tessellation: 8 }, scene);
  dishPost.position.set(6.4, 1.48, -4.6);
  dishPost.material = steelMat;
  dishPost.parent = heroGroup;
  const dishBowl = MeshBuilder.CreateSphere('dishBowl', { diameter: 0.82, slice: 0.25, segments: 12 }, scene);
  dishBowl.position.set(6.4, 1.92, -4.48);
  dishBowl.rotation.x = -0.95;
  dishBowl.rotation.z = 0.45;
  const dishMat = new PBRMaterial('dishMat', scene);
  dishMat.albedoColor = new Color3(0.88, 0.89, 0.9);
  dishMat.roughness = 0.4;
  dishMat.metallic = 0.2;
  dishMat.backFaceCulling = false;
  dishBowl.material = dishMat;
  dishBowl.parent = heroGroup;

  // Terracotta potted plants flanking the parapet
  const potMat = new PBRMaterial('potMat', scene);
  potMat.albedoColor = Color3.FromHexString('#a84d2c');
  potMat.roughness = 0.85;
  potMat.metallic = 0;
  const foliageMat = new PBRMaterial('foliageMat', scene);
  foliageMat.albedoColor = Color3.FromHexString('#3d6b38');
  foliageMat.roughness = 0.9;
  foliageMat.metallic = 0;

  [
    [-5.6, -4.1],
    [-4.9, -4.2],
    [3.8, -4.2],
    [5.6, 0.3],
  ].forEach(([px, pz], i) => {
    const pot = MeshBuilder.CreateCylinder(`pot_${i}`, { height: 0.44, diameterTop: 0.4, diameterBottom: 0.26, tessellation: 10 }, scene);
    pot.position.set(px, 0.22, pz);
    pot.material = potMat;
    pot.parent = heroGroup;
    const bush = MeshBuilder.CreateIcoSphere(`bush_${i}`, { radius: 0.3, subdivisions: 2 }, scene);
    bush.position.set(px, 0.56, pz);
    bush.scaling.set(1, 1.15, 1);
    bush.material = foliageMat;
    bush.parent = heroGroup;
  });

  // Clothesline with swaying colorful fabrics (signature Indian rooftop life)
  const clothes: Array<{ mesh: Mesh; phase: number }> = [];
  const linePoleA = MeshBuilder.CreateCylinder('poleA', { height: 2.1, diameter: 0.05 }, scene);
  linePoleA.position.set(-2.6, 1.05, -2.5);
  linePoleA.material = steelMat;
  linePoleA.parent = heroGroup;
  const linePoleB = MeshBuilder.CreateCylinder('poleB', { height: 2.1, diameter: 0.05 }, scene);
  linePoleB.position.set(-5.8, 1.05, -4.1);
  linePoleB.material = steelMat;
  linePoleB.parent = heroGroup;

  const rope = MeshBuilder.CreateLines(
    'clothesRope',
    {
      points: [
        new Vector3(-2.6, 2.02, -2.5),
        new Vector3(-4.2, 1.88, -3.3),
        new Vector3(-5.8, 2.02, -4.1),
      ],
    },
    scene
  );
  rope.color = new Color3(0.45, 0.42, 0.38);
  rope.parent = heroGroup;

  const fabricColors = ['#e11d48', '#f59e0b', '#0284c7'];
  fabricColors.forEach((hex, idx) => {
    const f = MeshBuilder.CreatePlane(`cloth_${idx}`, { width: 0.72, height: 0.92, sideOrientation: Mesh.DOUBLESIDE }, scene);
    const t = (idx + 1) / (fabricColors.length + 1);
    f.position.set(-2.6 - t * 3.2, 1.48, -2.5 - t * 1.6);
    f.rotation.y = Math.atan2(1.6, 3.2);
    const fm = new PBRMaterial(`clothMat_${idx}`, scene);
    fm.albedoColor = Color3.FromHexString(hex);
    fm.roughness = 0.92;
    fm.metallic = 0;
    fm.backFaceCulling = false;
    f.material = fm;
    f.parent = heroGroup;
    clothes.push({ mesh: f, phase: idx * 1.4 });
  });

  // Festive Uttarayan bunting flags along the front parapet edge
  const buntingFlags: Array<{ mesh: Mesh; phase: number }> = [];
  const buntingColors = ['#f97316', '#facc15', '#ec4899', '#14b8a6', '#ef4444'];
  const buntingCount = 15;
  for (let i = 0; i < buntingCount; i++) {
    const t = i / (buntingCount - 1);
    const x = -6.2 + t * 12.4;
    const sag = Math.sin(t * Math.PI) * 0.16;
    const flag = MeshBuilder.CreateDisc(`bunting_${i}`, { radius: 0.17, tessellation: 3 }, scene);
    flag.position.set(x, 1.38 - sag, -4.82);
    flag.rotation.z = -Math.PI * 0.5;
    const bm = new StandardMaterial(`buntingMat_${i}`, scene);
    bm.diffuseColor = Color3.FromHexString(buntingColors[i % buntingColors.length]);
    bm.emissiveColor = Color3.FromHexString(buntingColors[i % buntingColors.length]).scale(0.18);
    bm.backFaceCulling = false;
    flag.material = bm;
    flag.parent = heroGroup;
    buntingFlags.push({ mesh: flag, phase: i * 0.5 });
  }

  // --- FOREGROUND WOODEN FIRKI SPOOL (visual anchor where manjha begins) ---
  const bambooTex = createBambooTexture(scene);
  const firkiThreadTex = createFirkiThreadTexture(scene);
  const firkiThreadMat = new PBRMaterial('firkiThreadMat', scene);
  firkiThreadMat.albedoTexture = firkiThreadTex;
  firkiThreadMat.roughness = 0.72;
  firkiThreadMat.metallic = 0.05;

  const bambooMat = new PBRMaterial('standBambooMat', scene);
  bambooMat.albedoTexture = bambooTex;
  bambooMat.roughness = 0.62;
  bambooMat.metallic = 0.0;

  // Simple rooftop stand holding the firki right in front of the player camera view
  const firkiStand = MeshBuilder.CreateCylinder('firkiStand', { height: 1.48, diameter: 0.075, tessellation: 8 }, scene);
  firkiStand.position.set(0, 0.74, 3.1);
  firkiStand.material = bambooMat;
  firkiStand.parent = heroGroup;

  const firkiSpool = new TransformNode('firkiSpool', scene);
  firkiSpool.position.set(0, 1.55, 3.1);
  firkiSpool.parent = heroGroup;

  const firkiDrum = MeshBuilder.CreateCylinder('firkiDrum', { height: 0.28, diameter: 0.24, tessellation: 18 }, scene);
  firkiDrum.rotation.z = Math.PI * 0.5;
  firkiDrum.material = firkiThreadMat;
  firkiDrum.parent = firkiSpool;

  [-0.16, 0.16].forEach((side) => {
    const flange = MeshBuilder.CreateCylinder(`firkiFlange_${side}`, { height: 0.028, diameter: 0.31, tessellation: 18 }, scene);
    flange.rotation.z = Math.PI * 0.5;
    flange.position.x = side;
    flange.material = woodMat;
    flange.parent = firkiSpool;
  });

  const axle = MeshBuilder.CreateCylinder('firkiAxle', { height: 0.66, diameter: 0.042, tessellation: 10 }, scene);
  axle.rotation.z = Math.PI * 0.5;
  axle.material = woodMat;
  axle.parent = firkiSpool;

  // --- EXPANSIVE AHMEDABAD CITYSCAPE ---
  const ground = MeshBuilder.CreateGround('cityGround', { width: 520, height: 520 }, scene);
  ground.position.y = -18;
  const groundMat = new PBRMaterial('cityGroundMat', scene);
  groundMat.albedoColor = Color3.FromHexString('#c4b49c');
  groundMat.roughness = 0.96;
  groundMat.metallic = 0;
  ground.material = groundMat;
  ground.isPickable = false;

  // Pre-build 6 reusable residential facade materials for draw-call efficiency
  const facadePalette = [
    { id: 'ochre', base: '#d9b57d', trim: '#f2e6cf', floors: 5, bays: 4 },
    { id: 'terracotta', base: '#c97e61', trim: '#efe1cf', floors: 4, bays: 3 },
    { id: 'chalk', base: '#e4ddd0', trim: '#cbc0ae', floors: 6, bays: 5 },
    { id: 'sage', base: '#9eb1a0', trim: '#e6e8df', floors: 4, bays: 4 },
    { id: 'rose', base: '#c99b91', trim: '#f0e2dc', floors: 5, bays: 3 },
    { id: 'sand', base: '#ceb996', trim: '#ebe3d5', floors: 3, bays: 4 },
  ];
  const facadeMats = facadePalette.map((p) => {
    const m = new PBRMaterial(`facadeMat_${p.id}`, scene);
    m.albedoTexture = createFacadeTexture(scene, p.id, p.base, p.trim, p.floors, p.bays);
    m.roughness = 0.9;
    m.metallic = 0.0;
    return m;
  });

  const roofTopMat = new PBRMaterial('roofTopMat', scene);
  roofTopMat.albedoColor = Color3.FromHexString('#bdb1a0');
  roofTopMat.roughness = 0.94;
  roofTopMat.metallic = 0;

  // Generate tiered residential buildings filling the Ahmedabad skyline around & ahead of the player
  const cityGroup = new TransformNode('ahmedabadCity', scene);
  const bRand = seeded(1401);

  const ringDefs = [
    { count: 16, rMin: 20, rMax: 38, hMin: 12, hMax: 21 },
    { count: 22, rMin: 44, rMax: 78, hMin: 13, hMax: 26 },
    { count: 24, rMin: 86, rMax: 135, hMin: 16, hMax: 34 },
  ];

  let bIdx = 0;
  for (const ring of ringDefs) {
    for (let i = 0; i < ring.count; i++) {
      const a = (i / ring.count) * Math.PI * 2 + (bRand() - 0.5) * 0.16;
      const dist = ring.rMin + bRand() * (ring.rMax - ring.rMin);
      const bx = Math.sin(a) * dist;
      const bz = -Math.cos(a) * dist - 8;

      const bw = 9 + bRand() * 12;
      const bd = 9 + bRand() * 11;
      const bh = ring.hMin + bRand() * (ring.hMax - ring.hMin);
      const topY = -18 + bh;

      const bMesh = MeshBuilder.CreateBox(`bldg_${bIdx}`, { width: bw, height: bh, depth: bd }, scene);
      bMesh.position.set(bx, -18 + bh * 0.5, bz);
      bMesh.rotation.y = (bRand() - 0.5) * 0.25;
      bMesh.material = facadeMats[Math.floor(bRand() * facadeMats.length)];
      bMesh.parent = cityGroup;
      bMesh.isPickable = false;

      // Parapet rim cap on rooftop
      const rim = MeshBuilder.CreateBox(`bldgRim_${bIdx}`, { width: bw + 0.35, height: 0.9, depth: bd + 0.35 }, scene);
      rim.position.set(bx, topY + 0.45, bz);
      rim.rotation.y = bMesh.rotation.y;
      rim.material = roofTopMat;
      rim.parent = cityGroup;
      rim.isPickable = false;

      // Rooftop stairwell / Sintex water tanks for closer skyline blocks
      if (dist < 85 && bRand() > 0.25) {
        const tank = MeshBuilder.CreateCylinder(
          `cityTank_${bIdx}`,
          { height: 1.4, diameter: 1.35, tessellation: 10 },
          scene
        );
        tank.position.set(bx + (bRand() - 0.5) * (bw * 0.45), topY + 1.5, bz + (bRand() - 0.5) * (bd * 0.45));
        tank.material = bRand() > 0.5 ? tankBlackMat : tankBlueMat;
        tank.parent = cityGroup;
        tank.isPickable = false;
      }

      if (dist < 85 && bRand() > 0.4) {
        const cabin = MeshBuilder.CreateBox(`cityMumty_${bIdx}`, { width: 3.1, height: 2.5, depth: 2.9 }, scene);
        cabin.position.set(bx + (bRand() - 0.5) * (bw * 0.3), topY + 1.25, bz + (bRand() - 0.5) * (bd * 0.3));
        cabin.rotation.y = bMesh.rotation.y;
        cabin.material = parapetMat;
        cabin.parent = cityGroup;
        cabin.isPickable = false;
      }

      // Neem tree canopy clusters peeking between rooftops
      if (dist < 90 && bRand() > 0.58) {
        const tree = MeshBuilder.CreateIcoSphere(`neem_${bIdx}`, { radius: 2.8 + bRand() * 2.1, subdivisions: 1 }, scene);
        tree.position.set(bx + bw * 0.55, -18 + 7 + bRand() * 4, bz + bd * 0.45);
        tree.scaling.set(1.2, 0.85, 1.2);
        tree.material = foliageMat;
        tree.parent = cityGroup;
        tree.isPickable = false;
      }

      bIdx++;
    }
  }

  const update = (time: number, windSpeedMs: number, windDirX: number, windDirZ: number, reelSpinDelta: number) => {
    // Drift clouds gently along the wind vector
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      c.mesh.position.x += windDirX * c.speed * 0.03 * (1 + windSpeedMs * 0.08);
      c.mesh.position.z += windDirZ * c.speed * 0.015;
      if (c.mesh.position.x > 210) c.mesh.position.x = -210;
      if (c.mesh.position.x < -210) c.mesh.position.x = 210;
    }

    // Sway drying fabrics in the afternoon breeze
    for (const c of clothes) {
      c.mesh.rotation.x = 0.08 + Math.sin(time * (2.6 + windSpeedMs * 0.3) + c.phase) * (0.08 + windSpeedMs * 0.016);
    }

    // Flutter festive parapet bunting
    for (const b of buntingFlags) {
      b.mesh.rotation.x = Math.sin(time * (4.2 + windSpeedMs * 0.45) + b.phase) * (0.15 + windSpeedMs * 0.025);
    }

    // Spin wooden firki drum when reeling in / releasing string
    firkiDrum.rotation.x += reelSpinDelta;
  };

  const applyQuality = (quality: ResolvedGraphicsQuality) => {
    setupShadows(quality);
    if (shadowGenerator) {
      // Re-add key hero terrace casters
      heroGroup.getChildMeshes().forEach((m) => {
        if (m.name.startsWith('parapet_') || m.name.startsWith('pillar_') || m.name === 'mumty' || m.name.includes('Tank')) {
          shadowGenerator?.addShadowCaster(m);
        }
      });
    }
  };

  const dispose = () => {
    shadowGenerator?.dispose();
    skyMat.dispose();
    concreteAlbedo.dispose();
    concreteBump.dispose();
    cloudTexA.dispose();
    cloudTexB.dispose();
    tankBlackTex.dispose();
    tankBlueTex.dispose();
    bambooTex.dispose();
    firkiThreadTex.dispose();
    heroGroup.dispose(false, true);
    cityGroup.dispose(false, true);
  };

  return {
    sunLight,
    hemiLight,
    get shadowGenerator() {
      return shadowGenerator;
    },
    skyMat,
    firkiSpool,
    firkiDrum,
    clouds,
    clothes,
    buntingFlags,
    update,
    applyQuality,
    dispose,
  };
}
