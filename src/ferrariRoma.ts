import * as THREE from 'three';
import { getCarTextures } from './carTextures';

export interface FerrariRomaRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  frontWheels: THREE.Group[];
  rearWheels: THREE.Group[];
  brakeLights: THREE.Mesh[];
  turboFlames: THREE.Mesh[];
  updateVisuals: (
    dt: number,
    speed: number,
    steerInput: number,
    braking: boolean,
    turboActive: boolean,
    lateralG: number
  ) => void;
}

interface HullSection {
  z: number;
  halfW: number;
  topW: number;
  bottomY: number;
  midY: number;
  topY: number;
  centerDip: number;
}

/**
 * Builds an authentic, cab-rearward 3D Giallo Modena Ferrari Roma:
 * - Long, low sculpted front hood (42% of body length, A-pillar pushed back)
 * - Low, sleek fastback roof (1.13m) with teardrop rear glass & wide flying-buttress haunches
 * - Clean flush rear decklid (no protruding black wing)
 * - Authentic Roma rear: twin wide dark taillight recesses each with 2 slim red LED blades
 *   divided by a body-colored horizontal bridge, 'Cor' EU license plate, carbon diffuser,
 *   and quad chrome exhausts
 * - Flush 20" staggered alloy wheels with drilled brake rotors & yellow Brembo calipers
 */
export function createFerrariRoma(): FerrariRomaRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const tex = getCarTextures();

  // Giallo Modena clearcoat paint
  const yellowPaint = new THREE.MeshPhysicalMaterial({
    color: 0xffd500,
    metalness: 0.25,
    roughness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.8,
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0x101217,
    metalness: 0.35,
    roughness: 0.35,
    clearcoat: 0.6,
    envMapIntensity: 1.1,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x050811,
    metalness: 0.15,
    roughness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.4,
    opacity: 0.9,
    transparent: true,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    metalness: 0.96,
    roughness: 0.08,
    envMapIntensity: 2.0,
  });

  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.92,
    roughness: 0.14,
    envMapIntensity: 1.8,
  });

  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x090b0f,
    roughness: 0.88,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 3.2,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff112b,
    emissive: 0xff112b,
    emissiveIntensity: 2.9,
  });

  // 1. Long, Low Cab-Rearward Ferrari Roma Lower Body (Wide 2.02m stance, low deck)
  const hullSections: HullSection[] = [
    { z: -2.36, halfW: 0.64, topW: 0.56, bottomY: 0.21, midY: 0.35, topY: 0.43, centerDip: 0.00 }, // Shark nose tip
    { z: -2.18, halfW: 0.88, topW: 0.78, bottomY: 0.19, midY: 0.42, topY: 0.54, centerDip: -0.01 },
    { z: -1.85, halfW: 0.97, topW: 0.86, bottomY: 0.19, midY: 0.48, topY: 0.65, centerDip: -0.02 }, // Long hood bulge
    { z: -1.36, halfW: 0.99, topW: 0.88, bottomY: 0.24, midY: 0.52, topY: 0.71, centerDip: -0.02 }, // Front axle
    { z: -0.82, halfW: 0.96, topW: 0.85, bottomY: 0.19, midY: 0.52, topY: 0.74, centerDip: -0.01 }, // Mid-hood
    { z: -0.34, halfW: 0.93, topW: 0.82, bottomY: 0.19, midY: 0.53, topY: 0.76, centerDip: 0.00 },  // A-pillar base (far back!)
    { z:  0.22, halfW: 0.93, topW: 0.81, bottomY: 0.19, midY: 0.54, topY: 0.78, centerDip: 0.00 },  // Door waist
    { z:  0.78, halfW: 0.98, topW: 0.85, bottomY: 0.19, midY: 0.57, topY: 0.83, centerDip: 0.00 },  // Rear haunch flare
    { z:  1.34, halfW: 1.03, topW: 0.89, bottomY: 0.24, midY: 0.60, topY: 0.87, centerDip: 0.01 },  // Rear axle (wide!)
    { z:  1.78, halfW: 0.99, topW: 0.85, bottomY: 0.22, midY: 0.58, topY: 0.83, centerDip: 0.01 },
    { z:  2.14, halfW: 0.91, topW: 0.78, bottomY: 0.25, midY: 0.56, topY: 0.76, centerDip: 0.00 },
    { z:  2.28, halfW: 0.85, topW: 0.74, bottomY: 0.29, midY: 0.54, topY: 0.73, centerDip: 0.00 },  // Clean Kamm-tail
  ];

  const hullMesh = new THREE.Mesh(loftSections(hullSections, 44, 32), yellowPaint);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bodyGroup.add(hullMesh);

  // 2. Sleek Low-Profile Fastback Greenhouse (Pushed back to z = -0.34, roof height 1.14m)
  const glassSections: HullSection[] = [
    { z: -0.34, halfW: 0.73, topW: 0.64, bottomY: 0.73, midY: 0.78, topY: 0.80, centerDip: 0 },
    { z:  0.02, halfW: 0.70, topW: 0.55, bottomY: 0.75, midY: 0.96, topY: 1.08, centerDip: -0.01 },
    { z:  0.38, halfW: 0.68, topW: 0.51, bottomY: 0.76, midY: 1.01, topY: 1.14, centerDip: -0.01 }, // Low 1.14m roof peak
    { z:  0.82, halfW: 0.66, topW: 0.49, bottomY: 0.79, midY: 0.98, topY: 1.09, centerDip: -0.01 },
    { z:  1.34, halfW: 0.62, topW: 0.46, bottomY: 0.82, midY: 0.92, topY: 0.96, centerDip: 0.00 },
    { z:  1.84, halfW: 0.56, topW: 0.42, bottomY: 0.79, midY: 0.82, topY: 0.82, centerDip: 0.00 },  // Teardrop taper into deck
  ];
  const glassMesh = new THREE.Mesh(loftSections(glassSections, 26, 26), glassMat);
  glassMesh.castShadow = true;
  bodyGroup.add(glassMesh);

  // Body-colored roof skin & wide flying-buttress rear haunches framing the tapered rear glass
  const roofSections: HullSection[] = [
    { z:  0.04, halfW: 0.54, topW: 0.50, bottomY: 1.06, midY: 1.10, topY: 1.12, centerDip: 0 },
    { z:  0.40, halfW: 0.51, topW: 0.47, bottomY: 1.12, midY: 1.15, topY: 1.16, centerDip: 0 },
    { z:  0.84, halfW: 0.49, topW: 0.45, bottomY: 1.07, midY: 1.10, topY: 1.11, centerDip: 0 },
  ];
  const roofMesh = new THREE.Mesh(loftSections(roofSections, 12, 20), yellowPaint);
  roofMesh.castShadow = true;
  bodyGroup.add(roofMesh);

  // Sweeping body-colored C-pillar buttresses (left & right) curving down into the rear haunches
  for (const side of [-1, 1]) {
    const buttressSections: HullSection[] = [
      { z: 0.72, halfW: 0.07, topW: 0.05, bottomY: 1.03, midY: 1.07, topY: 1.09, centerDip: 0 },
      { z: 1.15, halfW: 0.08, topW: 0.06, bottomY: 0.94, midY: 0.98, topY: 1.00, centerDip: 0 },
      { z: 1.58, halfW: 0.09, topW: 0.07, bottomY: 0.83, midY: 0.86, topY: 0.88, centerDip: 0 },
      { z: 1.92, halfW: 0.08, topW: 0.06, bottomY: 0.76, midY: 0.79, topY: 0.80, centerDip: 0 },
    ];
    const buttressGeo = loftSections(buttressSections, 12, 14);
    buttressGeo.translate(side * 0.56, 0, 0);
    const buttressMesh = new THREE.Mesh(buttressGeo, yellowPaint);
    buttressMesh.castShadow = true;
    bodyGroup.add(buttressMesh);

    // Sleek wing mirrors placed back at the A-pillar
    const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.15, 8), carbonMat);
    mirrorStem.rotation.z = Math.PI / 2;
    mirrorStem.position.set(side * 0.88, 0.77, -0.14);
    bodyGroup.add(mirrorStem);

    const mirrorCap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 12), yellowPaint);
    mirrorCap.scale.set(1.35, 0.62, 1.0);
    mirrorCap.position.set(side * 0.97, 0.79, -0.12);
    bodyGroup.add(mirrorCap);

    // Scuderia Ferrari yellow fender shield
    const shield = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.09, 0.075),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0x713f12, emissiveIntensity: 0.25 })
    );
    shield.position.set(side * 0.96, 0.62, -0.78);
    bodyGroup.add(shield);

    // Dark wheel well recesses
    for (const wz of [-1.36, 1.34]) {
      const well = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 20), darkMat);
      well.rotation.z = Math.PI / 2;
      well.position.set(side * 0.83, 0.36, wz);
      bodyGroup.add(well);
    }
  }

  // 3. Front Aero: Carbon Splitter, Perforated Roma Grille & Slim LED Headlights
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.035, 0.32), carbonMat);
  splitter.position.set(0, 0.19, -2.18);
  bodyGroup.add(splitter);

  const sideSkirts = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.055, 2.0), carbonMat);
  sideSkirts.position.set(0, 0.18, -0.02);
  bodyGroup.add(sideSkirts);

  const grilleMat = new THREE.MeshPhysicalMaterial({
    map: tex.romaGrilleMap,
    bumpMap: tex.romaGrilleBump,
    bumpScale: 0.025,
    clearcoat: 0.8,
    roughness: 0.2,
  });
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.15, 0.06), grilleMat);
  grille.position.set(0, 0.33, -2.37);
  bodyGroup.add(grille);

  for (const side of [-1, 1]) {
    const hlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.075, 0.14), carbonMat);
    hlHousing.position.set(side * 0.56, 0.46, -2.24);
    hlHousing.rotation.y = side * -0.25;
    bodyGroup.add(hlHousing);

    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.024, 0.15), headlightMat);
    drl.position.set(side * 0.56, 0.46, -2.25);
    drl.rotation.y = side * -0.25;
    bodyGroup.add(drl);

    const beam = new THREE.SpotLight(0xe0f2fe, 3.5, 54, Math.PI / 6, 0.55, 1.4);
    beam.position.set(side * 0.58, 0.52, -2.28);
    beam.target.position.set(side * 0.85, 0.0, -25);
    bodyGroup.add(beam);
    bodyGroup.add(beam.target);
  }

  // 4. Signature Ferrari Roma Rear Fascia:
  //    Two wide dark taillight pockets (left & right), each with 2 slim red LED blades
  //    divided by a body-colored horizontal bridge, 'Cor' plate, and sculpted carbon diffuser.
  const brakeLights: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.10, 0.06), carbonMat);
    pod.position.set(side * 0.48, 0.65, 2.27);
    pod.rotation.y = side * 0.08;
    bodyGroup.add(pod);

    // Body-colored horizontal divider inside the Roma taillight recess
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.022, 0.068), yellowPaint);
    bridge.position.set(side * 0.48, 0.65, 2.275);
    bridge.rotation.y = side * 0.08;
    bodyGroup.add(bridge);

    // Two slim horizontal red LED blades per side (quad Roma signature)
    for (const dx of [-0.14, 0.14]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.028, 0.072), taillightMat);
      tl.position.set(side * 0.48 + dx, 0.65, 2.28);
      tl.rotation.y = side * 0.08;
      bodyGroup.add(tl);
      brakeLights.push(tl);
    }
  }

  // Center Ferrari chrome badge
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.032, 0.03), chromeMat);
  badge.position.set(0, 0.66, 2.295);
  bodyGroup.add(badge);

  // 'Cor' EU License Plate
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.12, 0.03),
    new THREE.MeshStandardMaterial({
      map: tex.licensePlateMap,
      roughness: 0.3,
      metalness: 0.15,
    })
  );
  plate.position.set(0, 0.50, 2.29);
  bodyGroup.add(plate);

  // Lower dark carbon diffuser sweeping across the rear valance
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.18, 0.14), carbonMat);
  diffuser.position.set(0, 0.31, 2.25);
  bodyGroup.add(diffuser);

  for (const fx of [-0.34, -0.11, 0.11, 0.34]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.18, 0.18), carbonMat);
    fin.position.set(fx, 0.30, 2.27);
    bodyGroup.add(fin);
  }

  // Quad chrome exhausts + Turbo flames
  const turboFlames: THREE.Mesh[] = [];
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
  });

  for (const xPos of [-0.66, -0.51, 0.51, 0.66]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.15, 18), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(xPos, 0.31, 2.29);
    bodyGroup.add(pipe);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.45, 8), flameMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(xPos, 0.31, 2.53);
    flame.visible = false;
    bodyGroup.add(flame);
    turboFlames.push(flame);
  }

  // 5. Flush Staggered 20" Alloy Wheels + Drilled Rotors + Yellow Brembo Calipers
  const frontWheels: THREE.Group[] = [];
  const rearWheels: THREE.Group[] = [];

  const tireMat = new THREE.MeshStandardMaterial({
    map: tex.tireTreadMap,
    roughness: 0.74,
    metalness: 0.05,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    map: tex.brakeDiscMap,
    metalness: 0.85,
    roughness: 0.25,
  });
  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: 0xfacc15,
    clearcoat: 1.0,
    roughness: 0.2,
  });

  function buildWheel(radius: number): THREE.Group {
    const pivot = new THREE.Group();
    const spinGroup = new THREE.Group();
    spinGroup.name = 'spin';

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.28, 32), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    spinGroup.add(tire);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.72, radius * 0.72, 0.29, 28), carbonMat);
    barrel.rotation.z = Math.PI / 2;
    spinGroup.add(barrel);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.30, 18), alloyMat);
    hub.rotation.z = Math.PI / 2;
    spinGroup.add(hub);

    const centerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.306, 14), caliperMat);
    centerCap.rotation.z = Math.PI / 2;
    spinGroup.add(centerCap);

    for (let i = 0; i < 5; i++) {
      const baseAngle = (i * Math.PI * 2) / 5;
      for (const offset of [-0.14, 0.14]) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.295, 0.024, radius * 0.62), alloyMat);
        spoke.rotation.x = baseAngle + offset;
        spoke.position.y = Math.sin(baseAngle + offset) * (radius * 0.34);
        spoke.position.z = Math.cos(baseAngle + offset) * (radius * 0.34);
        spinGroup.add(spoke);
      }
    }

    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, 0.04, 24), rotorMat);
    rotor.rotation.z = Math.PI / 2;
    spinGroup.add(rotor);

    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.11), caliperMat);
    caliper.position.set(0, 0.09, 0.12);
    pivot.add(caliper);

    pivot.add(spinGroup);
    return pivot;
  }

  const wheelPositions: Array<{ x: number; z: number; r: number; isFront: boolean }> = [
    { x: -0.92, z: -1.36, r: 0.35, isFront: true },
    { x:  0.92, z: -1.36, r: 0.35, isFront: true },
    { x: -0.95, z:  1.34, r: 0.37, isFront: false },
    { x:  0.95, z:  1.34, r: 0.37, isFront: false },
  ];

  for (const wp of wheelPositions) {
    const wheel = buildWheel(wp.r);
    wheel.position.set(wp.x, wp.r, wp.z);
    bodyGroup.add(wheel);
    if (wp.isFront) frontWheels.push(wheel);
    else rearWheels.push(wheel);
  }

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.25, 4.9),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  return {
    root,
    bodyGroup,
    frontWheels,
    rearWheels,
    brakeLights,
    turboFlames,
    updateVisuals(dt, speed, steerInput, braking, turboActive, lateralG) {
      const wheelAngular = (speed / 0.36) * dt;
      for (const w of [...frontWheels, ...rearWheels]) {
        const spin = w.getObjectByName('spin');
        if (spin) spin.rotation.x -= wheelAngular;
      }

      const targetSteer = -steerInput * 0.32;
      for (const fw of frontWheels) {
        fw.rotation.y += (targetSteer - fw.rotation.y) * Math.min(1, dt * 14);
      }

      const targetRoll = THREE.MathUtils.clamp(lateralG * 0.045, -0.085, 0.085);
      const targetPitch = braking ? -0.032 : turboActive ? 0.022 : 0;
      bodyGroup.rotation.z += (targetRoll - bodyGroup.rotation.z) * Math.min(1, dt * 10);
      bodyGroup.rotation.x += (targetPitch - bodyGroup.rotation.x) * Math.min(1, dt * 10);

      taillightMat.emissiveIntensity = braking ? 5.2 : 2.8;

      for (const flame of turboFlames) {
        flame.visible = turboActive && speed > 18;
        if (flame.visible) {
          flame.scale.set(1, 0.8 + Math.random() * 0.65, 1);
        }
      }
    },
  };
}

function loftSections(
  keySections: HullSection[],
  longitudinalSamples: number,
  ringSamples: number
): THREE.BufferGeometry {
  const zCurve = new THREE.CatmullRomCurve3(keySections.map((s) => new THREE.Vector3(s.z, 0, 0)));
  const wCurve = new THREE.CatmullRomCurve3(keySections.map((s) => new THREE.Vector3(s.halfW, s.topW, s.centerDip)));
  const yCurve = new THREE.CatmullRomCurve3(keySections.map((s) => new THREE.Vector3(s.bottomY, s.midY, s.topY)));

  const dense: HullSection[] = [];
  for (let i = 0; i <= longitudinalSamples; i++) {
    const t = i / longitudinalSamples;
    const zp = zCurve.getPoint(t);
    const wp = wCurve.getPoint(t);
    const yp = yCurve.getPoint(t);
    dense.push({
      z: zp.x,
      halfW: wp.x,
      topW: wp.y,
      centerDip: wp.z,
      bottomY: yp.x,
      midY: yp.y,
      topY: yp.z,
    });
  }

  const positions: number[] = [];
  const indices: number[] = [];

  for (const s of dense) {
    const ctrl = [
      new THREE.Vector3(-s.halfW * 0.85, s.bottomY, 0),
      new THREE.Vector3(-s.halfW, s.midY, 0),
      new THREE.Vector3(-s.topW, s.topY - 0.04, 0),
      new THREE.Vector3(-s.topW * 0.5, s.topY, 0),
      new THREE.Vector3(0, s.topY - s.centerDip, 0),
      new THREE.Vector3(s.topW * 0.5, s.topY, 0),
      new THREE.Vector3(s.topW, s.topY - 0.04, 0),
      new THREE.Vector3(s.halfW, s.midY, 0),
      new THREE.Vector3(s.halfW * 0.85, s.bottomY, 0),
    ];
    const ringCurve = new THREE.CatmullRomCurve3(ctrl, true, 'catmullrom', 0.45);
    for (let j = 0; j < ringSamples; j++) {
      const p = ringCurve.getPoint(j / ringSamples);
      positions.push(p.x, p.y, s.z);
    }
  }

  for (let i = 0; i < dense.length - 1; i++) {
    const r0 = i * ringSamples;
    const r1 = (i + 1) * ringSamples;
    for (let j = 0; j < ringSamples; j++) {
      const jNext = (j + 1) % ringSamples;
      const a = r0 + j;
      const b = r0 + jNext;
      const c = r1 + jNext;
      const d = r1 + j;
      indices.push(a, d, c, a, c, b);
    }
  }

  const frontCenterIdx = positions.length / 3;
  const s0 = dense[0];
  positions.push(0, (s0.bottomY + s0.topY) * 0.5, s0.z);
  for (let j = 0; j < ringSamples; j++) {
    indices.push(frontCenterIdx, j, (j + 1) % ringSamples);
  }

  const rearCenterIdx = positions.length / 3;
  const sLast = dense[dense.length - 1];
  const rLast = (dense.length - 1) * ringSamples;
  positions.push(0, (sLast.bottomY + sLast.topY) * 0.5, sLast.z);
  for (let j = 0; j < ringSamples; j++) {
    indices.push(rearCenterIdx, rLast + ((j + 1) % ringSamples), rLast + j);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
