import * as THREE from 'three';
import { StageConfig } from './stages';
import { createRoadTextures } from './textures';

export const ROAD_HALF_WIDTH = 6.5;
export const RUMBLE_WIDTH = 0.85;

export interface RoadNode {
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  curvature: number;
  slope: number;
}

export interface RoadSample {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  curvature: number;
  slope: number;
}

export interface RoadWorld {
  group: THREE.Group;
  totalLength: number;
  segmentLength: number;
  nodes: RoadNode[];
  sampleRoadAt: (distance: number) => RoadSample;
  updateSky: (cameraPos: THREE.Vector3, time: number) => void;
}

/**
 * Generates a modern Forza-style 3D curved & hilly highway with
 * bump-mapped PBR asphalt, weathered racing curbs, steel W-beam guardrails
 * with posts, physical atmospheric Sky, and realistic themed scenery.
 */
export function buildRoadWorld(
  stage: StageConfig,
  maxAnisotropy = 16,
  skyMesh?: THREE.Object3D
): RoadWorld {
  const group = new THREE.Group();
  const N = stage.lengthSegments;
  const segLen = stage.segmentLength;
  const totalLength = N * segLen;

  const textures = createRoadTextures(stage, maxAnisotropy);

  // 1. Procedural track layout
  const nodes: RoadNode[] = [];
  let x = 0;
  let y = 0;
  let z = 0;
  let yaw = 0;

  const seed = (stage.id + 1) * 1337;
  const hash = (i: number) => {
    const s = Math.sin(i * 12.9898 + seed) * 43758.5453;
    return s - Math.floor(s);
  };

  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const introFade = THREE.MathUtils.smoothstep(i, 8, 40);

    const rawCurve =
      Math.sin(t * Math.PI * 10 + stage.id) * 0.012 +
      Math.sin(t * Math.PI * 22 + stage.id * 2.1) * 0.008 +
      Math.cos(t * Math.PI * 5.5) * 0.006;

    const curvature = rawCurve * stage.curveScale * introFade;

    const rawSlope =
      (Math.sin(t * Math.PI * 12 + 0.7) * 0.08 +
        Math.cos(t * Math.PI * 26 + stage.id) * 0.045) *
      stage.hillScale *
      introFade;

    yaw += curvature;

    const dx = -Math.sin(yaw) * segLen;
    const dz = -Math.cos(yaw) * segLen;
    const dy = rawSlope * segLen;

    const pos = new THREE.Vector3(x, y, z);
    const tangent = new THREE.Vector3(dx, dy, dz).normalize();
    const worldUp = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(tangent, worldUp).normalize();
    const up = new THREE.Vector3().crossVectors(right, tangent).normalize();

    nodes.push({ pos, tangent, right, up, curvature, slope: rawSlope });

    x += dx;
    y += dy;
    z += dz;
  }

  const pt = (node: RoadNode, offsetX: number, offsetY = 0) =>
    node.pos.clone().addScaledVector(node.right, offsetX).addScaledVector(node.up, offsetY);

  // 2A. Bump-Mapped PBR Asphalt Surface Mesh
  const roadPos: number[] = [];
  const roadUV: number[] = [];
  const roadIdx: number[] = [];

  for (let i = 0; i < N; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const p0 = pt(a, -ROAD_HALF_WIDTH, 0);
    const p1 = pt(a, ROAD_HALF_WIDTH, 0);
    const p2 = pt(b, ROAD_HALF_WIDTH, 0);
    const p3 = pt(b, -ROAD_HALF_WIDTH, 0);

    const base = roadPos.length / 3;
    roadPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    const v0 = (i * segLen) / 14;
    const v1 = ((i + 1) * segLen) / 14;
    roadUV.push(0, v0, 1, v0, 1, v1, 0, v1);
    roadIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  const asphaltGeo = new THREE.BufferGeometry();
  asphaltGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  asphaltGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUV, 2));
  asphaltGeo.setIndex(roadIdx);
  asphaltGeo.computeVertexNormals();

  const asphaltMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltMap,
    roughnessMap: textures.asphaltRoughness,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.02,
    roughness: 0.82,
    metalness: 0.06,
    envMapIntensity: 1.05,
  });
  const asphaltMesh = new THREE.Mesh(asphaltGeo, asphaltMat);
  asphaltMesh.receiveShadow = true;
  group.add(asphaltMesh);

  // 2B. Weathered Curbs & Metallic Steel W-Beam Guardrails
  const curbPos: number[] = [];
  const curbCol: number[] = [];
  const curbIdx: number[] = [];

  const railPos: number[] = [];
  const railIdx: number[] = [];

  const cRumbleA = new THREE.Color(stage.rumbleA).multiplyScalar(0.82);
  const cRumbleB = new THREE.Color(stage.rumbleB).multiplyScalar(0.85);

  const RUMBLE_OUTER = ROAD_HALF_WIDTH + RUMBLE_WIDTH;
  const RAIL_X = ROAD_HALF_WIDTH + RUMBLE_WIDTH + 1.15;

  function pushCurbQuad(
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3,
    col: THREE.Color
  ) {
    const base = curbPos.length / 3;
    curbPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    for (let k = 0; k < 4; k++) curbCol.push(col.r, col.g, col.b);
    curbIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  function pushRailQuad(p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3) {
    const base = railPos.length / 3;
    railPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    railIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  for (let i = 0; i < N; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const isAlt = Math.floor(i / 2) % 2 === 0;
    const rCol = isAlt ? cRumbleA : cRumbleB;

    pushCurbQuad(
      pt(a, -RUMBLE_OUTER, 0.015),
      pt(a, -ROAD_HALF_WIDTH, 0.015),
      pt(b, -ROAD_HALF_WIDTH, 0.015),
      pt(b, -RUMBLE_OUTER, 0.015),
      rCol
    );
    pushCurbQuad(
      pt(a, ROAD_HALF_WIDTH, 0.015),
      pt(a, RUMBLE_OUTER, 0.015),
      pt(b, RUMBLE_OUTER, 0.015),
      pt(b, ROAD_HALF_WIDTH, 0.015),
      rCol
    );

    // 3D beveled W-beam steel guardrails
    pushRailQuad(pt(a, -RAIL_X, 0.42), pt(a, -RAIL_X, 0.72), pt(b, -RAIL_X, 0.72), pt(b, -RAIL_X, 0.42));
    pushRailQuad(pt(a, -RAIL_X, 0.72), pt(a, -RAIL_X - 0.12, 0.72), pt(b, -RAIL_X - 0.12, 0.72), pt(b, -RAIL_X, 0.72));
    pushRailQuad(pt(a, RAIL_X, 0.72), pt(a, RAIL_X, 0.42), pt(b, RAIL_X, 0.42), pt(b, RAIL_X, 0.72));
    pushRailQuad(pt(a, RAIL_X + 0.12, 0.72), pt(a, RAIL_X, 0.72), pt(b, RAIL_X, 0.72), pt(b, RAIL_X + 0.12, 0.72));
  }

  const curbGeo = new THREE.BufferGeometry();
  curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
  curbGeo.setAttribute('color', new THREE.Float32BufferAttribute(curbCol, 3));
  curbGeo.setIndex(curbIdx);
  curbGeo.computeVertexNormals();
  const curbMesh = new THREE.Mesh(
    curbGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.04 })
  );
  curbMesh.receiveShadow = true;
  group.add(curbMesh);

  const railGeo = new THREE.BufferGeometry();
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
  railGeo.setIndex(railIdx);
  railGeo.computeVertexNormals();
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xb0bec5,
    metalness: 0.85,
    roughness: 0.28,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
  });
  const railMesh = new THREE.Mesh(railGeo, railMat);
  railMesh.castShadow = true;
  railMesh.receiveShadow = true;
  group.add(railMesh);

  // Steel guardrail posts every 3 segments (InstancedMesh for crisp performance!)
  const postCount = Math.floor(N / 3) * 2;
  const postGeo = new THREE.BoxGeometry(0.1, 0.76, 0.1);
  const postInst = new THREE.InstancedMesh(postGeo, railMat, postCount);
  const dummy = new THREE.Object3D();
  let pIdx = 0;
  for (let i = 0; i < N - 1; i += 3) {
    const node = nodes[i];
    for (const side of [-1, 1]) {
      if (pIdx >= postCount) break;
      dummy.position.copy(node.pos).addScaledVector(node.right, side * (RAIL_X + 0.08));
      dummy.position.y += 0.36;
      dummy.updateMatrix();
      postInst.setMatrixAt(pIdx++, dummy.matrix);
    }
  }
  postInst.instanceMatrix.needsUpdate = true;
  group.add(postInst);

  // 2C. Multi-Octave Bump-Mapped PBR Terrain Strips
  const gPos: number[] = [];
  const gUV: number[] = [];
  const gIdx: number[] = [];
  const GROUND_OUTER = 135;

  for (let i = 0; i < N; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const v0 = (i * segLen) / 28;
    const v1 = ((i + 1) * segLen) / 28;

    let base = gPos.length / 3;
    let p0 = pt(a, -GROUND_OUTER, -0.16);
    let p1 = pt(a, -RUMBLE_OUTER, -0.02);
    let p2 = pt(b, -RUMBLE_OUTER, -0.02);
    let p3 = pt(b, -GROUND_OUTER, -0.16);
    gPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    gUV.push(0, v0, 5, v0, 5, v1, 0, v1);
    gIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);

    base = gPos.length / 3;
    p0 = pt(a, RUMBLE_OUTER, -0.02);
    p1 = pt(a, GROUND_OUTER, -0.16);
    p2 = pt(b, GROUND_OUTER, -0.16);
    p3 = pt(b, RUMBLE_OUTER, -0.02);
    gPos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    gUV.push(0, v0, 5, v0, 5, v1, 0, v1);
    gIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  const groundGeo = new THREE.BufferGeometry();
  groundGeo.setAttribute('position', new THREE.Float32BufferAttribute(gPos, 3));
  groundGeo.setAttribute('uv', new THREE.Float32BufferAttribute(gUV, 2));
  groundGeo.setIndex(gIdx);
  groundGeo.computeVertexNormals();

  const groundMat = new THREE.MeshStandardMaterial({
    map: textures.groundMap,
    bumpMap: textures.groundBump,
    bumpScale: 0.18,
    roughness: 0.92,
    metalness: 0.02,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // 3. Modern Highway Gantry Checkpoints
  stage.checkpoints.forEach((segIdx, idx) => {
    const safeIdx = Math.min(segIdx, N - 1);
    const node = nodes[safeIdx];
    const isFinish = idx === stage.checkpoints.length - 1;
    const gantry = createModernGantry(isFinish);
    orientToNode(gantry, node);
    group.add(gantry);
  });

  // 4. Realistic Roadside Scenery
  const skyMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    map: textures.windowMap,
    emissive: 0xffffff,
    emissiveMap: textures.windowMap,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.7,
  });

  for (let i = 6; i < N - 6; i += 4) {
    const node = nodes[i];
    const sideChoice = hash(i);

    if (stage.theme === 'coast') {
      if (i % 8 === 2) {
        for (const side of [-1, 1]) {
          const offset = side * (11.5 + hash(i + side) * 10);
          const palm = createRealisticPalm(0.9 + hash(i * 3) * 0.45);
          palm.position.copy(node.pos).addScaledVector(node.right, offset);
          palm.rotation.y = hash(i + 7) * Math.PI * 2;
          group.add(palm);
        }
      }
      if (i % 24 === 0) {
        const side = sideChoice > 0.5 ? 1 : -1;
        const rock = createGraniteBoulder(1.3 + hash(i * 9) * 1.5, 0x9a7b5c);
        rock.position.copy(node.pos).addScaledVector(node.right, side * (14 + hash(i) * 8));
        group.add(rock);
      }
    } else if (stage.theme === 'metro') {
      if (i % 8 === 0) {
        for (const side of [-1, 1]) {
          const lamp = createModernStreetLamp(side);
          orientToNode(lamp, node);
          lamp.position.addScaledVector(node.right, side * 9.2);
          group.add(lamp);
        }
      }
      if (i % 10 === 0) {
        for (const side of [-1, 1]) {
          const h = 24 + hash(i * 5 + side) * 42;
          const bldg = createModernSkyscraper(h, skyMat);
          bldg.position.copy(node.pos).addScaledVector(node.right, side * (20 + hash(i * 2) * 20));
          bldg.position.y += h / 2 - 2;
          group.add(bldg);
        }
      }
    } else {
      if (i % 6 === 0) {
        for (const side of [-1, 1]) {
          const offset = side * (11.0 + hash(i + side) * 14);
          const pine = createRealisticPine(0.9 + hash(i * 4) * 0.65);
          pine.position.copy(node.pos).addScaledVector(node.right, offset);
          group.add(pine);
        }
      }
      if (i % 18 === 0) {
        const side = sideChoice > 0.5 ? 1 : -1;
        const rock = createGraniteBoulder(1.4 + hash(i * 9) * 1.8, 0x64748b);
        rock.position.copy(node.pos).addScaledVector(node.right, side * (14 + hash(i) * 7));
        group.add(rock);
      }
    }
  }

  // 5. Physical Atmospheric Sky + Distant Mountain Range
  const skyGroup = new THREE.Group();
  if (skyMesh) {
    skyGroup.add(skyMesh);
  }

  const mtnGeo = new THREE.CylinderGeometry(580, 620, 95, 64, 1, true);
  const mtnPos = mtnGeo.attributes.position;
  for (let i = 0; i < mtnPos.count; i++) {
    const py = mtnPos.getY(i);
    if (py > 0) {
      const px = mtnPos.getX(i);
      const pz = mtnPos.getZ(i);
      const ang = Math.atan2(pz, px);
      const peak = 22 + Math.sin(ang * 7) * 22 + Math.cos(ang * 13) * 14 + Math.sin(ang * 23) * 6;
      mtnPos.setY(i, peak);
    }
  }
  mtnGeo.computeVertexNormals();
  const mtnMesh = new THREE.Mesh(
    mtnGeo,
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(stage.fogColor).multiplyScalar(0.52),
      side: THREE.BackSide,
      fog: false,
      transparent: true,
      opacity: 0.82,
    })
  );
  mtnMesh.position.y = -20;
  skyGroup.add(mtnMesh);
  group.add(skyGroup);

  function sampleRoadAt(distance: number): RoadSample {
    const clamped = THREE.MathUtils.clamp(distance, 0, totalLength - 0.001);
    const exactIdx = clamped / segLen;
    const i0 = Math.floor(exactIdx);
    const i1 = Math.min(i0 + 1, N);
    const alpha = exactIdx - i0;

    const a = nodes[i0];
    const b = nodes[i1];

    return {
      position: new THREE.Vector3().lerpVectors(a.pos, b.pos, alpha),
      tangent: new THREE.Vector3().lerpVectors(a.tangent, b.tangent, alpha).normalize(),
      right: new THREE.Vector3().lerpVectors(a.right, b.right, alpha).normalize(),
      up: new THREE.Vector3().lerpVectors(a.up, b.up, alpha).normalize(),
      curvature: THREE.MathUtils.lerp(a.curvature, b.curvature, alpha),
      slope: THREE.MathUtils.lerp(a.slope, b.slope, alpha),
    };
  }

  return {
    group,
    totalLength,
    segmentLength: segLen,
    nodes,
    sampleRoadAt,
    updateSky(cameraPos: THREE.Vector3, _time: number) {
      skyGroup.position.copy(cameraPos);
    },
  };
}

export function orientToNode(obj: THREE.Object3D, node: RoadNode) {
  obj.position.copy(node.pos);
  const m = new THREE.Matrix4().makeBasis(node.right, node.up, node.tangent.clone().negate());
  obj.quaternion.setFromRotationMatrix(m);
}

function createModernGantry(isFinish: boolean): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.3 });

  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 6.4, 12), steelMat);
    pillar.position.set(side * (ROAD_HALF_WIDTH + 1.5), 3.2, 0);
    g.add(pillar);
  }

  const truss = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 3.6, 0.35, 0.45), steelMat);
  truss.position.set(0, 6.2, 0);
  g.add(truss);

  const ledColor = isFinish ? 0xff2a55 : 0x0ea5e9;
  const ledSign = new THREE.Mesh(
    new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 1.4, 0.9, 0.18),
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: ledColor,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );
  ledSign.position.set(0, 5.7, 0);
  g.add(ledSign);

  return g;
}

function createRealisticPalm(scale: number): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x226b2e,
    roughness: 0.6,
    side: THREE.DoubleSide,
  });

  // Curved segmented trunk
  let curY = 0;
  let curX = 0;
  for (let s = 0; s < 5; s++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.22 - s * 0.02, 0.25 - s * 0.02, 1.35, 8), trunkMat);
    seg.position.set(curX, curY + 0.65, 0);
    seg.rotation.z = -0.05 * s;
    seg.castShadow = true;
    g.add(seg);
    curY += 1.25;
    curX += 0.08 * s;
  }

  // Drooping arched palm fronds
  for (let i = 0; i < 9; i++) {
    const pivot = new THREE.Group();
    pivot.position.set(curX, curY, 0);
    pivot.rotation.y = (i * Math.PI * 2) / 9;

    const frond = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 2.7), leafMat);
    frond.position.set(0, 0.15, 1.25);
    frond.rotation.x = 0.28 + (i % 2) * 0.15;
    pivot.add(frond);
    g.add(pivot);
  }
  g.scale.setScalar(scale);
  return g;
}

function createRealisticPine(scale: number): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.3, 2.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.95 })
  );
  trunk.position.y = 1.2;
  g.add(trunk);

  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x1b4332, roughness: 0.85 });
  for (let tier = 0; tier < 4; tier++) {
    const r = 1.85 - tier * 0.36;
    const h = 2.4 - tier * 0.25;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), foliageMat);
    cone.position.y = 2.3 + tier * 1.15;
    cone.castShadow = true;
    g.add(cone);
  }
  g.scale.setScalar(scale);
  return g;
}

function createGraniteBoulder(scale: number, colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.IcosahedronGeometry(1.3, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n = 0.82 + 0.32 * Math.sin(vx * 3.1 + vy * 2.7 + vz * 1.9);
    pos.setXYZ(i, vx * n, vy * n * 0.72, vz * n);
  }
  geo.computeVertexNormals();
  const rock = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.9, metalness: 0.05 })
  );
  rock.position.y = 0.65;
  rock.castShadow = true;
  g.add(rock);
  g.scale.setScalar(scale);
  return g;
}

function createModernStreetLamp(side: number): THREE.Group {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 6.0, 8), poleMat);
  pole.position.y = 3.0;
  g.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.08), poleMat);
  arm.position.set(-side * 0.9, 5.9, 0);
  g.add(arm);

  const bulb = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.08, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xbae6fd, emissiveIntensity: 3.2 })
  );
  bulb.position.set(-side * 1.65, 5.84, 0);
  g.add(bulb);
  return g;
}

function createModernSkyscraper(height: number, glassMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const width = 10 + (height % 6);
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, width), glassMat);
  g.add(body);
  return g;
}
