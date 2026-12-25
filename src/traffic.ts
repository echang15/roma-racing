import * as THREE from 'three';
import { RoadWorld } from './roadWorld';
import { getCarTextures } from './carTextures';

export type TrafficArchetype = 'supercar' | 'sedan' | 'suv' | 'retro';

export interface TrafficCar {
  mesh: THREE.Group;
  wheels: THREE.Group[];
  distance: number;
  laneOffset: number;
  targetLaneOffset: number;
  speed: number;
  laneChangeTimer: number;
  color: number;
}

const LANE_OFFSETS = [-4.3, 0, 4.3];
const CAR_COLORS = [
  0xdc2626, // Rosso Corsa
  0x2563eb, // Metallic Blue
  0x0f172a, // Obsidian Black
  0xe2e8f0, // Pearl White
  0x475569, // Grigio Titanio
  0x059669, // British Racing Green
  0xf97316, // Arancio
  0x7c3aed, // Viola
];
const ARCHETYPES: TrafficArchetype[] = ['supercar', 'sedan', 'suv', 'retro'];

export class TrafficManager {
  public cars: TrafficCar[] = [];
  public group = new THREE.Group();
  private world: RoadWorld;

  constructor(world: RoadWorld, count: number) {
    this.world = world;

    for (let i = 0; i < count; i++) {
      const color = CAR_COLORS[i % CAR_COLORS.length];
      const archetype = ARCHETYPES[i % ARCHETYPES.length];
      const { mesh, wheels } = createRealisticTrafficCar(color, archetype);
      const laneIdx = i % 3;
      const distance = 90 + (i / count) * (world.totalLength - 180);
      const speed = 22 + (i % 5) * 4.5;

      this.cars.push({
        mesh,
        wheels,
        distance,
        laneOffset: LANE_OFFSETS[laneIdx],
        targetLaneOffset: LANE_OFFSETS[laneIdx],
        speed,
        laneChangeTimer: 2 + (i % 4),
        color,
      });
      this.group.add(mesh);
    }
  }

  public update(dt: number, playerDistance: number) {
    for (const car of this.cars) {
      car.distance += car.speed * dt;

      if (car.distance < playerDistance - 35) {
        car.distance = playerDistance + 240 + Math.random() * 140;
      }
      if (car.distance > this.world.totalLength - 12) {
        car.distance = 60 + Math.random() * 80;
      }

      car.laneChangeTimer -= dt;
      if (car.laneChangeTimer <= 0) {
        car.laneChangeTimer = 3.5 + Math.random() * 4.5;
        car.targetLaneOffset = LANE_OFFSETS[Math.floor(Math.random() * LANE_OFFSETS.length)];
      }

      car.laneOffset += (car.targetLaneOffset - car.laneOffset) * Math.min(1, dt * 2.5);

      // Spin traffic wheels
      const wheelAngular = (car.speed / 0.34) * dt;
      for (const w of car.wheels) {
        w.rotation.x -= wheelAngular;
      }

      const sample = this.world.sampleRoadAt(car.distance);
      car.mesh.position.copy(sample.position).addScaledVector(sample.right, car.laneOffset);

      const m = new THREE.Matrix4().makeBasis(
        sample.right,
        sample.up,
        sample.tangent.clone().negate()
      );
      car.mesh.quaternion.setFromRotationMatrix(m);
    }
  }
}

function createRealisticTrafficCar(
  color: number,
  archetype: TrafficArchetype
): { mesh: THREE.Group; wheels: THREE.Group[] } {
  const g = new THREE.Group();
  const tex = getCarTextures();

  const paintMat = new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.3,
    roughness: 0.16,
    clearcoat: 0.95,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.5,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.55,
    metalness: 0.3,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x060b14,
    metalness: 0.1,
    roughness: 0.04,
    clearcoat: 1.0,
    envMapIntensity: 2.0,
    opacity: 0.85,
    transparent: true,
  });

  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.88,
    roughness: 0.2,
    envMapIntensity: 1.5,
  });

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff1e42,
    emissive: 0xef4444,
    emissiveIntensity: 2.2,
  });

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.2,
  });

  // Sculpted lower body profile per archetype
  const bodyShape = new THREE.Shape();
  const cabinShape = new THREE.Shape();
  let width = 1.56;
  let cabinWidth = 1.24;
  let wheelRadius = 0.34;
  let wheelBaseZ = 1.28;

  if (archetype === 'supercar') {
    bodyShape.moveTo(-2.1, 0.22);
    bodyShape.quadraticCurveTo(-2.22, 0.4, -2.02, 0.54);
    bodyShape.lineTo(-0.75, 0.72);
    bodyShape.lineTo(0.85, 0.76);
    bodyShape.quadraticCurveTo(1.85, 0.82, 2.14, 0.64);
    bodyShape.lineTo(2.14, 0.24);
    bodyShape.closePath();

    cabinShape.moveTo(-0.72, 0.68);
    cabinShape.quadraticCurveTo(-0.15, 1.08, 0.35, 1.08);
    cabinShape.quadraticCurveTo(0.95, 1.06, 1.4, 0.74);
    cabinShape.closePath();
    width = 1.62;
    cabinWidth = 1.22;
  } else if (archetype === 'suv') {
    bodyShape.moveTo(-2.12, 0.28);
    bodyShape.quadraticCurveTo(-2.2, 0.58, -2.0, 0.84);
    bodyShape.lineTo(-0.9, 0.92);
    bodyShape.lineTo(2.02, 0.94);
    bodyShape.quadraticCurveTo(2.18, 0.76, 2.12, 0.3);
    bodyShape.closePath();

    cabinShape.moveTo(-0.88, 0.88);
    cabinShape.lineTo(-0.42, 1.46);
    cabinShape.lineTo(1.62, 1.44);
    cabinShape.lineTo(1.98, 0.88);
    cabinShape.closePath();
    width = 1.68;
    cabinWidth = 1.42;
    wheelRadius = 0.4;
  } else if (archetype === 'retro') {
    // Classic 80s wedge coupe
    bodyShape.moveTo(-2.12, 0.24);
    bodyShape.lineTo(-2.18, 0.48);
    bodyShape.lineTo(-0.75, 0.76);
    bodyShape.lineTo(2.08, 0.78);
    bodyShape.lineTo(2.12, 0.26);
    bodyShape.closePath();

    cabinShape.moveTo(-0.68, 0.72);
    cabinShape.lineTo(-0.12, 1.14);
    cabinShape.lineTo(0.85, 1.14);
    cabinShape.lineTo(1.52, 0.74);
    cabinShape.closePath();
    width = 1.58;
  } else {
    // Sleek Sports Sedan
    bodyShape.moveTo(-2.15, 0.24);
    bodyShape.quadraticCurveTo(-2.24, 0.48, -2.05, 0.68);
    bodyShape.lineTo(-0.85, 0.78);
    bodyShape.lineTo(1.95, 0.82);
    bodyShape.quadraticCurveTo(2.18, 0.68, 2.14, 0.26);
    bodyShape.closePath();

    cabinShape.moveTo(-0.82, 0.74);
    cabinShape.quadraticCurveTo(-0.35, 1.24, 0.15, 1.26);
    cabinShape.lineTo(0.92, 1.24);
    cabinShape.quadraticCurveTo(1.38, 1.1, 1.62, 0.76);
    cabinShape.closePath();
  }

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.11,
    bevelSegments: 4,
    curveSegments: 12,
  });
  bodyGeo.translate(0, 0, -width / 2);
  bodyGeo.rotateY(-Math.PI / 2);
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  g.add(bodyMesh);

  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: cabinWidth,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  cabinGeo.translate(0, 0, -cabinWidth / 2);
  cabinGeo.rotateY(-Math.PI / 2);
  const cabinMesh = new THREE.Mesh(cabinGeo, glassMat);
  cabinMesh.castShadow = true;
  g.add(cabinMesh);

  // Rear fascia, LED lightbar/taillights & license plate
  const rearTrim = new THREE.Mesh(new THREE.BoxGeometry(width * 0.96, 0.22, 0.1), trimMat);
  rearTrim.position.set(0, 0.45, 2.12);
  g.add(rearTrim);

  if (archetype === 'supercar' || archetype === 'sedan') {
    // Sleek full-width LED taillight bar
    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(width * 0.88, 0.055, 0.08), tailMat);
    lightBar.position.set(0, 0.66, 2.14);
    g.add(lightBar);
  } else {
    for (const side of [-1, 1]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.08), tailMat);
      tl.position.set(side * (width * 0.34), 0.66, 2.14);
      g.add(tl);
    }
  }

  // Headlights
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.1), headMat);
    hl.position.set(side * (width * 0.36), 0.52, -2.14);
    g.add(hl);
  }

  // Side mirrors
  for (const side of [-1, 1]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.1), paintMat);
    mirror.position.set(side * (width / 2 + 0.15), 0.82, -0.45);
    g.add(mirror);
  }

  // License plate
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.12, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
  );
  plate.position.set(0, 0.44, 2.17);
  g.add(plate);

  // Realistic Wheels
  const tireMat = new THREE.MeshStandardMaterial({
    map: tex.tireTreadMap,
    roughness: 0.78,
  });

  const wheels: THREE.Group[] = [];
  for (const wx of [-width / 2 - 0.04, width / 2 + 0.04]) {
    for (const wz of [-wheelBaseZ, wheelBaseZ]) {
      const wGroup = new THREE.Group();
      const tire = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.24, 20),
        tireMat
      );
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wGroup.add(tire);

      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(wheelRadius * 0.68, wheelRadius * 0.68, 0.25, 16),
        alloyMat
      );
      rim.rotation.z = Math.PI / 2;
      wGroup.add(rim);

      for (let s = 0; s < 5; s++) {
        const spoke = new THREE.Mesh(
          new THREE.BoxGeometry(0.26, 0.03, wheelRadius * 1.25),
          trimMat
        );
        spoke.rotation.x = (s * Math.PI) / 5;
        wGroup.add(spoke);
      }

      wGroup.position.set(wx, wheelRadius, wz);
      g.add(wGroup);
      wheels.push(wGroup);
    }
  }

  // Contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 0.5, 4.5),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  g.add(shadow);

  return { mesh: g, wheels };
}
