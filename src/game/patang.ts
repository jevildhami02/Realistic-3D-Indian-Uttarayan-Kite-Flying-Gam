import {
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
  VertexBuffer,
  VertexData,
} from '@babylonjs/core';
import { createBambooTexture, createPatangPaperTexture } from './textures';
import { KiteTheme } from './types';

export interface PatangInstance {
  root: TransformNode;
  canopy: Mesh;
  bridleAnchorLocal: Vector3;
  theme: KiteTheme;
  updateDeformation: (time: number, windSpeedMs: number, tension: number, bankRad: number) => void;
  setTheme: (theme: KiteTheme) => void;
  dispose: () => void;
}

/**
 * Computes the Z camber (belly bow) for a normalized diamond coordinate (u, v in [-1, 1]).
 * Real Indian Patangs bow backward gently away from the wind along the curved kaman bamboo spar.
 */
function computeCamber(u: number, v: number, spanHalf: number): number {
  const bowAlongX = -0.14 * spanHalf * (u * u);
  const crownLift = 0.035 * spanHalf * (1 - Math.abs(v));
  const subtlePuff = 0.04 * spanHalf * (1 - u * u) * (1 - v * v);
  return bowAlongX + crownLift + subtlePuff;
}

/**
 * Builds a richly detailed multi-part Indian diamond Patang:
 *  - Subdivided deformable paper canopy with real-time wind bulge & wingtip flutter
 *  - Thin bamboo vertical spine (thadda) and bowed cross-spar (kaman)
 *  - Reinforcing paper tape patches (patti) at crown, tail, and tips
 *  - Kanna bridle V-strings meeting at the exact manjha tie point
 *  - Triangular paper tail fin (puchdi) + fluttering multi-segment ribbon streamer
 */
export function createPatangMesh(
  scene: Scene,
  name: string,
  theme: KiteTheme,
  options: { scale?: number; withRibbonTail?: boolean; gridRes?: number } = {}
): PatangInstance {
  const scale = options.scale ?? 1.0;
  const gridRes = options.gridRes ?? 8;
  const withRibbonTail = options.withRibbonTail ?? true;

  const spanHalf = 0.72 * scale; // classic ~1.44m display scale so kite reads clearly in sky
  const topH = 0.68 * scale;
  const botH = 0.90 * scale;

  const root = new TransformNode(name, scene);

  // Build subdivided diamond canopy mapped across (s, t) in [-1, 1] -> diamond vertices
  // Formula maps unit square smoothly into a diamond with slightly rounded shoulders
  const positions: number[] = [];
  const restPositions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= gridRes; iy++) {
    const ty = (iy / gridRes) * 2 - 1; // -1 (bottom) .. +1 (top)
    for (let ix = 0; ix <= gridRes; ix++) {
      const tx = (ix / gridRes) * 2 - 1; // -1 (left) .. +1 (right)

      // Rotate unit square by 45° and squash into exact diamond without degenerate poles
      const du = (tx + ty) * 0.5;
      const dv = (ty - tx) * 0.5;

      // Slight shoulder fullness authentic to Ahmedabad Patangs
      const shoulder = 1 + 0.08 * (1 - dv * dv) * Math.abs(du);
      const x = du * spanHalf * shoulder;
      const y = dv >= 0 ? dv * topH : dv * botH;
      const z = computeCamber(du, dv, spanHalf);

      positions.push(x, y, z);
      restPositions.push(x, y, z);

      // UV maps cleanly to the diamond paper DynamicTexture
      const u = 0.5 + du * 0.49;
      const v = 0.5 - dv * 0.49;
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < gridRes; iy++) {
    for (let ix = 0; ix < gridRes; ix++) {
      const a = iy * (gridRes + 1) + ix;
      const b = a + 1;
      const c = a + (gridRes + 1);
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const canopy = new Mesh(`${name}_canopy`, scene);
  const vdata = new VertexData();
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  vdata.positions = positions;
  vdata.indices = indices;
  vdata.normals = normals;
  vdata.uvs = uvs;
  vdata.applyToMesh(canopy, true);
  canopy.parent = root;

  // Translucent kite paper PBR material (double sided so sun shines brightly through)
  let paperTex = createPatangPaperTexture(scene, theme);
  const paperMat = new PBRMaterial(`${name}_paperMat`, scene);
  paperMat.albedoTexture = paperTex;
  paperMat.roughness = 0.78;
  paperMat.metallic = 0.0;
  paperMat.backFaceCulling = false;
  paperMat.twoSidedLighting = true;
  // Subtle backlit paper glow simulating winter sunlight diffusing through thin tissue paper
  paperMat.emissiveTexture = paperTex;
  paperMat.emissiveColor = new Color3(0.28, 0.24, 0.20);
  canopy.material = paperMat;

  // Bamboo material for spine (thadda) & curved bow (kaman)
  const bambooTex = createBambooTexture(scene);
  const bambooMat = new PBRMaterial(`${name}_bambooMat`, scene);
  bambooMat.albedoTexture = bambooTex;
  bambooMat.roughness = 0.58;
  bambooMat.metallic = 0.02;

  // 1. Central vertical bamboo spine (thadda) slightly behind canopy (-Z side faces player? Let's keep spine on -Z back face)
  const spinePts: Vector3[] = [];
  const spineSteps = 10;
  for (let i = 0; i <= spineSteps; i++) {
    const dv = -1 + (i / spineSteps) * 2;
    const y = dv >= 0 ? dv * topH : dv * botH;
    const z = computeCamber(0, dv, spanHalf) - 0.014 * scale;
    spinePts.push(new Vector3(0, y, z));
  }
  const spine = MeshBuilder.CreateTube(
    `${name}_thadda`,
    { path: spinePts, radius: 0.013 * scale, tessellation: 6, updatable: false },
    scene
  );
  spine.material = bambooMat;
  spine.parent = root;

  // 2. Arched cross bamboo bow (kaman) curving from left wingtip across upper chest to right wingtip
  const bowPts: Vector3[] = [];
  const bowSteps = 14;
  for (let i = 0; i <= bowSteps; i++) {
    const du = -1 + (i / bowSteps) * 2;
    const dv = 0.36 * (1 - du * du); // parabolic graceful arch classic to Indian Patang
    const x = du * spanHalf * 0.985;
    const y = dv * topH * 0.95;
    const z = computeCamber(du, dv * 0.55, spanHalf) - 0.016 * scale;
    bowPts.push(new Vector3(x, y, z));
  }
  const kaman = MeshBuilder.CreateTube(
    `${name}_kaman`,
    { path: bowPts, radius: 0.011 * scale, tessellation: 6, updatable: false },
    scene
  );
  kaman.material = bambooMat;
  kaman.parent = root;

  // 3. Reinforcing paper/tape patches (patti) at key frame joints
  const pattiMat = new StandardMaterial(`${name}_pattiMat`, scene);
  pattiMat.diffuseColor = Color3.FromHexString(theme.accent);
  pattiMat.specularColor = new Color3(0.08, 0.08, 0.08);
  pattiMat.specularPower = 16;

  const patchCoords: Array<{ x: number; y: number; z: number; sx: number; sy: number }> = [
    { x: 0, y: topH * 0.92, z: computeCamber(0, 0.92, spanHalf) - 0.01, sx: 0.09, sy: 0.09 },
    { x: 0, y: -botH * 0.88, z: computeCamber(0, -0.88, spanHalf) - 0.01, sx: 0.1, sy: 0.08 },
    { x: 0, y: topH * 0.34, z: computeCamber(0, 0.25, spanHalf) - 0.012, sx: 0.11, sy: 0.11 },
  ];
  patchCoords.forEach((p, idx) => {
    const patch = MeshBuilder.CreateBox(
      `${name}_patti_${idx}`,
      { width: p.sx * scale, height: p.sy * scale, depth: 0.012 * scale },
      scene
    );
    patch.position.set(p.x, p.y, p.z);
    patch.rotation.z = Math.PI * 0.25;
    patch.material = pattiMat;
    patch.parent = root;
  });

  // 4. Triangular Indian Patang tail fin (puchdi) anchored below bottom tip
  const tailMat = new PBRMaterial(`${name}_tailMat`, scene);
  tailMat.albedoColor = Color3.FromHexString(theme.tail);
  tailMat.emissiveColor = Color3.FromHexString(theme.tail).scale(0.18);
  tailMat.roughness = 0.82;
  tailMat.metallic = 0;
  tailMat.backFaceCulling = false;
  tailMat.twoSidedLighting = true;

  const puchdi = MeshBuilder.CreateDisc(
    `${name}_puchdi`,
    { radius: 0.22 * scale, tessellation: 3, arc: 1 },
    scene
  );
  puchdi.rotation.z = Math.PI * 0.5;
  puchdi.scaling.set(1.15, 0.92, 1);
  puchdi.position.set(0, -botH - 0.12 * scale, -0.02 * scale);
  puchdi.material = tailMat;
  puchdi.parent = root;

  // 5. Optional flowing multi-segment ribbon tail streamer
  const ribbonSegments: Mesh[] = [];
  if (withRibbonTail) {
    const segCount = 6;
    const segLen = 0.22 * scale;
    for (let i = 0; i < segCount; i++) {
      const seg = MeshBuilder.CreatePlane(
        `${name}_tailSeg_${i}`,
        { width: (0.095 - i * 0.009) * scale, height: segLen, sideOrientation: Mesh.DOUBLESIDE },
        scene
      );
      seg.position.set(0, -botH - 0.26 * scale - i * (segLen * 0.92), -0.03 * scale);
      seg.material = i % 2 === 0 ? tailMat : pattiMat;
      seg.parent = root;
      ribbonSegments.push(seg);
    }
  }

  // 6. Kanna (bridle V-strings) connecting upper/lower spine holes forward to the bridle knot
  // Manjha connects to the player's side (+Z facing player terrace)
  const bridleAnchorLocal = new Vector3(0, topH * 0.08, 0.42 * scale);
  const upperHole = new Vector3(0, topH * 0.36, 0.01 * scale);
  const lowerHole = new Vector3(0, -botH * 0.38, 0.01 * scale);

  const kanna = MeshBuilder.CreateLines(
    `${name}_kanna`,
    { points: [upperHole, bridleAnchorLocal, lowerHole] },
    scene
  );
  kanna.color = new Color3(0.95, 0.9, 0.8);
  kanna.parent = root;

  // Working vertex buffer array for zero-GC real-time deformation
  const workPositions = new Float32Array(positions);
  const workNormals = new Float32Array(normals);

  let currentTheme = theme;
  const setTheme = (newTheme: KiteTheme) => {
    currentTheme = newTheme;
    const nextTex = createPatangPaperTexture(scene, newTheme);
    paperMat.albedoTexture = nextTex;
    paperMat.emissiveTexture = nextTex;
    paperTex.dispose();
    paperTex = nextTex;
    pattiMat.diffuseColor = Color3.FromHexString(newTheme.accent);
    tailMat.albedoColor = Color3.FromHexString(newTheme.tail);
    tailMat.emissiveColor = Color3.FromHexString(newTheme.tail).scale(0.18);
  };

  const updateDeformation = (time: number, windSpeedMs: number, tension: number, bankRad: number) => {
    const posLen = restPositions.length;
    const pressure = 0.025 + Math.min(0.085, windSpeedMs * 0.008) + tension * 0.04;
    const flutterAmp = (0.012 + Math.min(0.045, windSpeedMs * 0.004)) * scale;

    for (let i = 0; i < posLen; i += 3) {
      const rx = restPositions[i];
      const ry = restPositions[i + 1];
      const rz = restPositions[i + 2];

      // Normalize roughly to [-1,1]
      const nx = rx / spanHalf;
      const ny = ry / botH;
      const edgeFactor = Math.min(1, nx * nx + Math.abs(ny) * 0.35);

      // Wind belly push away from player + subtle wingtip ripple
      const bulge = -(1 - nx * nx * 0.6) * (1 - ny * ny * 0.5) * pressure * scale;
      const wave =
        Math.sin(time * 9.5 + nx * 3.8 + ny * 2.4) * flutterAmp * edgeFactor +
        Math.cos(time * 15.2 - ny * 5.0) * flutterAmp * 0.35 * Math.abs(nx);
      const bankFlex = nx * bankRad * 0.03 * scale;

      workPositions[i] = rx;
      workPositions[i + 1] = ry;
      workPositions[i + 2] = rz + bulge + wave + bankFlex;
    }

    canopy.updateVerticesData(VertexBuffer.PositionKind, workPositions, false, false);
    VertexData.ComputeNormals(workPositions, indices, workNormals);
    canopy.updateVerticesData(VertexBuffer.NormalKind, workNormals, false, false);

    // Animate fluttering puchdi tail fin
    puchdi.rotation.y = Math.sin(time * 8.5) * 0.28 + bankRad * 0.35;
    puchdi.rotation.x = 0.14 + Math.cos(time * 11.2) * 0.14;

    // Animate ribbon streamer trail
    for (let i = 0; i < ribbonSegments.length; i++) {
      const seg = ribbonSegments[i];
      const k = (i + 1) / ribbonSegments.length;
      const swayX = Math.sin(time * (6.2 + windSpeedMs * 0.3) - i * 0.85) * (0.09 + k * 0.24) * scale;
      const swayZ = -0.05 * scale - k * (0.28 + windSpeedMs * 0.03) * scale + Math.cos(time * 7.5 - i * 0.7) * 0.05 * scale;
      seg.position.x = swayX - bankRad * k * 0.35 * scale;
      seg.position.z = swayZ;
      seg.rotation.y = Math.cos(time * 7.2 - i * 0.9) * 0.38;
      seg.rotation.z = swayX * 0.85;
    }
  };

  const dispose = () => {
    paperTex.dispose();
    bambooTex.dispose();
    paperMat.dispose();
    bambooMat.dispose();
    pattiMat.dispose();
    tailMat.dispose();
    root.dispose(false, true);
  };

  return {
    root,
    canopy,
    bridleAnchorLocal,
    get theme() {
      return currentTheme;
    },
    updateDeformation,
    setTheme,
    dispose,
  };
}
