import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { STAGES, StageConfig } from './stages';
import { createFerrariRoma, FerrariRomaRig } from './ferrariRoma';
import { buildRoadWorld, ROAD_HALF_WIDTH, RoadWorld } from './roadWorld';
import { createStageEnvironment } from './environment';
import { TrafficManager } from './traffic';
import { SoundEngine } from './audio';

type GameState = 'title' | 'countdown' | 'racing' | 'paused' | 'gameover';
type CameraMode = 'CHASE' | 'BUMPER';

// 6-speed DCT gear ranges (km/h)
const GEAR_MAX_KMH = [55, 95, 135, 175, 215, 258];

interface HudElements {
  hudTop: HTMLElement;
  hudBottom: HTMLElement;
  score: HTMLElement;
  best: HTMLElement;
  stageNum: HTMLElement;
  stageName: HTMLElement;
  time: HTMLElement;
  progressFill: HTMLElement;
  progressCar: HTMLElement;
  dist: HTMLElement;
  speed: HTMLElement;
  gear: HTMLElement;
  turboFill: HTMLElement;
  rpmBar: HTMLElement;
  radioLabel: HTMLElement;
  camLabel: HTMLElement;
  announcement: HTMLElement;
  overlayTitle: HTMLElement;
  overlayPause: HTMLElement;
  overlayGameover: HTMLElement;
  gameoverTitle: HTMLElement;
  gameoverSubtitle: HTMLElement;
  finalScore: HTMLElement;
  finalDist: HTMLElement;
  finalTopSpeed: HTMLElement;
}

export class Game {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sound = new SoundEngine();

  private roma: FerrariRomaRig;
  private world: RoadWorld | null = null;
  private traffic: TrafficManager | null = null;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private envMap: THREE.Texture | null = null;

  private state: GameState = 'title';
  private cameraMode: CameraMode = 'CHASE';
  private selectedStageIdx = 0;
  private currentStage: StageConfig = STAGES[0];

  // Player state
  private playerDistance = 0;
  private playerX = 0;
  private steerValue = 0;
  private speed = 0; // m/s
  private currentGear = 1;
  private engineRpm = 1200;
  private turbo = 100;
  private timeLeft = 55;
  private score = 0;
  private bestScore = Number(localStorage.getItem('roma_best_score') || '0');
  private totalDistanceKm = 0;
  private topSpeedKmh = 0;
  private nextCheckpointIdx = 0;

  // Countdown & crash
  private countdownTimer = 0;
  private lastCountdownBeep = -1;
  private crashTimer = 0;
  private invulnTimer = 0;
  private announcementTimer = 0;
  private titleAngle = 0;

  // Input state
  private keys = new Set<string>();
  private hud: HudElements;
  private rpmSegments: HTMLElement[] = [];
  private lastTime = performance.now();

  constructor(canvas: HTMLCanvasElement, hud: HudElements) {
    this.hud = hud;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.2, 950);

    // MSAA render target + Bloom + Tone-mapped OutputPass for Forza-crisp edges & glow
    const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
      samples: 4,
      type: THREE.HalfFloatType,
    });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.28,
      0.35,
      0.88
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.hemiLight = new THREE.HemisphereLight(0xffe4c4, 0x2a2438, 0.75);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4e0, 2.1);
    this.sunLight.position.set(20, 38, -25);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 140;
    const d = 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.roma = createFerrariRoma();
    this.scene.add(this.roma.root);

    this.buildRpmSegments();
    this.hud.best.textContent = String(this.bestScore).padStart(6, '0');

    this.loadStage(0);
    this.bindEvents();
    requestAnimationFrame(this.loop);
  }

  private buildRpmSegments() {
    this.hud.rpmBar.innerHTML = '';
    this.rpmSegments = [];
    for (let i = 0; i < 12; i++) {
      const seg = document.createElement('div');
      seg.className = 'rpm-seg';
      this.hud.rpmBar.appendChild(seg);
      this.rpmSegments.push(seg);
    }
  }

  private bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.composer.setSize(window.innerWidth, window.innerHeight);
      this.bloomPass.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'KeyC' && this.state === 'racing') {
        this.toggleCamera();
      }
      if (e.code === 'KeyM') {
        this.toggleRadio();
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.state === 'racing') {
          this.pauseGame();
        } else if (this.state === 'paused') {
          this.resumeGame();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  public selectStage(idx: number) {
    this.selectedStageIdx = idx;
    this.loadStage(idx);
  }

  public toggleCamera() {
    this.cameraMode = this.cameraMode === 'CHASE' ? 'BUMPER' : 'CHASE';
    this.hud.camLabel.textContent = this.cameraMode;
  }

  public toggleRadio() {
    this.sound.init();
    const mode = this.sound.cycleRadio();
    this.hud.radioLabel.textContent = mode === 'OFF' ? 'RADIO: OFF' : `FM: ${mode}`;
  }

  public pauseGame() {
    if (this.state !== 'racing') return;
    this.state = 'paused';
    this.sound.updateEngine(1000, 0, false, 0, false);
    this.hud.overlayPause.classList.remove('hidden');
  }

  public resumeGame() {
    if (this.state !== 'paused') return;
    this.state = 'racing';
    this.lastTime = performance.now();
    this.hud.overlayPause.classList.add('hidden');
  }

  public returnToMainMenu() {
    this.state = 'title';
    this.sound.updateEngine(1000, 0, false, 0, false);
    this.hud.overlayPause.classList.add('hidden');
    this.hud.overlayGameover.classList.add('hidden');
    this.hud.hudTop.classList.add('hidden');
    this.hud.hudBottom.classList.add('hidden');
    this.hud.overlayTitle.classList.remove('hidden');
    this.loadStage(this.selectedStageIdx);
  }

  public startGame() {
    this.sound.init();
    this.score = 0;
    this.totalDistanceKm = 0;
    this.topSpeedKmh = 0;
    this.loadStage(this.selectedStageIdx);
    this.beginStageRun();
  }

  private loadStage(idx: number) {
    this.currentStage = STAGES[idx];

    if (this.world) {
      this.scene.remove(this.world.group);
    }
    if (this.traffic) {
      this.scene.remove(this.traffic.group);
    }

    if (this.envMap) {
      this.envMap.dispose();
    }

    this.scene.fog = new THREE.FogExp2(this.currentStage.fogColor, 0.0022);
    this.hemiLight.color.set(this.currentStage.ambientColor);
    this.hemiLight.groundColor.set(this.currentStage.groundColor);
    this.hemiLight.intensity = this.currentStage.ambientIntensity * 0.85;
    this.sunLight.intensity = this.currentStage.sunIntensity * 1.35;

    const { envMap, skyMesh, sunDirection } = createStageEnvironment(this.renderer, this.currentStage);
    this.envMap = envMap;
    this.scene.environment = envMap;
    this.sunLight.position.copy(sunDirection).multiplyScalar(60);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.world = buildRoadWorld(this.currentStage, maxAniso, skyMesh);
    this.scene.add(this.world.group);

    this.traffic = new TrafficManager(this.world, this.currentStage.trafficCount);
    this.scene.add(this.traffic.group);

    this.playerDistance = 12;
    this.playerX = 0;
    this.steerValue = 0;
    this.speed = 0;
    this.currentGear = 1;
    this.engineRpm = 1200;
    this.turbo = 100;
    this.nextCheckpointIdx = 0;
    this.crashTimer = 0;
    this.invulnTimer = 0;
  }

  private beginStageRun() {
    this.timeLeft = this.currentStage.initialTime;
    this.state = 'countdown';
    this.countdownTimer = 3.2;
    this.lastCountdownBeep = -1;

    this.hud.overlayTitle.classList.add('hidden');
    this.hud.overlayPause.classList.add('hidden');
    this.hud.overlayGameover.classList.add('hidden');
    this.hud.hudTop.classList.remove('hidden');
    this.hud.hudBottom.classList.remove('hidden');

    this.hud.stageNum.textContent = String(this.currentStage.id + 1);
    this.hud.stageName.textContent = this.currentStage.name;
    this.hud.radioLabel.textContent =
      this.sound.getRadioMode() === 'OFF' ? 'RADIO: OFF' : `FM: ${this.sound.getRadioMode()}`;
  }

  private showAnnouncement(text: string, duration = 1.6) {
    this.hud.announcement.textContent = text;
    this.hud.announcement.classList.remove('hidden');
    this.announcementTimer = duration;
  }

  private loop = (now: number) => {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.announcementTimer > 0) {
      this.announcementTimer -= dt;
      if (this.announcementTimer <= 0) {
        this.hud.announcement.classList.add('hidden');
      }
    }

    if (this.state === 'title') {
      this.updateTitleShowcase(dt);
    } else if (this.state === 'countdown') {
      this.updateCountdown(dt);
    } else if (this.state === 'racing') {
      this.updateRacing(dt);
    } else if (this.state === 'paused') {
      this.sound.updateEngine(1000, 0, false, 0, false);
    }

    this.composer.render();
    requestAnimationFrame(this.loop);
  };

  private updateTitleShowcase(dt: number) {
    if (!this.world) return;
    this.titleAngle += dt * 0.38;

    const sample = this.world.sampleRoadAt(18);
    this.roma.root.position.copy(sample.position);
    const m = new THREE.Matrix4().makeBasis(sample.right, sample.up, sample.tangent.clone().negate());
    this.roma.root.quaternion.setFromRotationMatrix(m);
    this.roma.updateVisuals(dt, 0, 0, false, false, 0);

    const camRadius = 6.2;
    const camPos = sample.position
      .clone()
      .add(new THREE.Vector3(Math.sin(this.titleAngle) * camRadius, 2.2, Math.cos(this.titleAngle) * camRadius));
    this.camera.position.copy(camPos);
    this.camera.lookAt(sample.position.clone().add(new THREE.Vector3(0, 0.75, 0)));
    this.world.updateSky(this.camera.position, this.titleAngle);
    this.sound.updateEngine(1000, 0, false, 0, false);
  }

  private updateCountdown(dt: number) {
    this.countdownTimer -= dt;
    const sec = Math.ceil(this.countdownTimer);
    if (sec !== this.lastCountdownBeep && sec >= 1 && sec <= 3) {
      this.lastCountdownBeep = sec;
      this.showAnnouncement(String(sec), 0.9);
      this.sound.playBeep(false);
    }

    this.placePlayerAndCamera(dt, 0, false, false, 0);
    if (this.traffic) {
      this.traffic.update(dt * 0.4, this.playerDistance);
    }

    if (this.countdownTimer <= 0) {
      this.state = 'racing';
      this.showAnnouncement('GO!', 1.0);
      this.sound.playBeep(true);
    }
  }

  private updateRacing(dt: number) {
    if (!this.world || !this.traffic) return;

    // Timer
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.endGame(false);
      return;
    }

    // Inputs
    const accel = this.keys.has('ArrowUp') || this.keys.has('KeyW');
    const brake = this.keys.has('ArrowDown') || this.keys.has('KeyS');
    const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const right = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    const wantTurbo = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('Space');

    const steerInput = (right ? 1 : 0) - (left ? 1 : 0);
    const turboActive = wantTurbo && accel && this.turbo > 2 && this.crashTimer <= 0;

    if (turboActive) {
      this.turbo = Math.max(0, this.turbo - dt * 26);
    } else {
      this.turbo = Math.min(100, this.turbo + dt * 10);
    }

    const maxSpeed = turboActive ? 70.8 : 57.0; // 255 km/h vs 205 km/h
    const offRoad = Math.abs(this.playerX) > ROAD_HALF_WIDTH;

    if (this.crashTimer > 0) {
      this.crashTimer -= dt;
      this.speed = Math.max(8, this.speed - 35 * dt);
    } else {
      if (accel) {
        const accelRate = turboActive ? 34 : 20;
        this.speed += accelRate * dt;
      } else if (brake) {
        this.speed -= 42 * dt;
      } else {
        this.speed -= 9 * dt;
      }

      if (offRoad) {
        this.speed -= 28 * dt;
      }
      this.speed = THREE.MathUtils.clamp(this.speed, 0, maxSpeed);
    }

    if (this.invulnTimer > 0) {
      this.invulnTimer -= dt;
    }

    // Advance along 3D road
    const prevDist = this.playerDistance;
    this.playerDistance += this.speed * dt;
    const deltaKm = (this.playerDistance - prevDist) / 1000;
    this.totalDistanceKm += deltaKm;

    const sample = this.world.sampleRoadAt(this.playerDistance);

    // Smooth analog-like steering ramp for planted high-speed control
    const steerTarget = steerInput;
    const rampRate = steerTarget === 0 ? 11 : 8.5;
    this.steerValue += (steerTarget - this.steerValue) * Math.min(1, dt * rampRate);

    // Steering + realistic outward centrifugal drift on curves
    // (curvature > 0 curves left, so centrifugal force pushes right (+X))
    const speedFactor = Math.min(1, this.speed / 22);
    const highSpeedDamp = 1 - 0.18 * Math.max(0, (this.speed - 45) / 26);
    const steerSensitivity = 11.5 * speedFactor * highSpeedDamp;
    const centrifugal = sample.curvature * this.speed * 4.2;
    this.playerX += (this.steerValue * steerSensitivity + centrifugal) * dt;
    this.playerX = THREE.MathUtils.clamp(this.playerX, -ROAD_HALF_WIDTH - 3.2, ROAD_HALF_WIDTH + 3.2);

    // Score & top speed
    const speedKmh = Math.round(this.speed * 3.6);
    if (speedKmh > this.topSpeedKmh) this.topSpeedKmh = speedKmh;
    this.score += Math.round(this.speed * dt * (turboActive ? 4.5 : 2.5));

    // 6-Speed DCT Gearbox & Realistic RPM Calculation
    let targetGear = 1;
    for (let g = 0; g < GEAR_MAX_KMH.length; g++) {
      if (speedKmh <= GEAR_MAX_KMH[g]) {
        targetGear = g + 1;
        break;
      }
      targetGear = 6;
    }

    if (targetGear !== this.currentGear) {
      const upshift = targetGear > this.currentGear;
      this.currentGear = targetGear;
      this.sound.playGearShift(upshift);
    }

    const gearMin = this.currentGear === 1 ? 0 : GEAR_MAX_KMH[this.currentGear - 2] - 12;
    const gearMax = GEAR_MAX_KMH[this.currentGear - 1];
    const gearRatio = THREE.MathUtils.clamp((speedKmh - gearMin) / Math.max(1, gearMax - gearMin), 0, 1);
    const targetRpm = speedKmh < 2 ? 1100 + (accel ? 1800 : 0) : 2200 + gearRatio * 6200;
    this.engineRpm += (targetRpm - this.engineRpm) * Math.min(1, dt * 14);

    // Traffic update & collision check
    this.traffic.update(dt, this.playerDistance);
    if (this.invulnTimer <= 0 && this.crashTimer <= 0) {
      for (const car of this.traffic.cars) {
        const dz = Math.abs(car.distance - this.playerDistance);
        const dx = Math.abs(car.laneOffset - this.playerX);
        if (dz < 4.1 && dx < 1.75) {
          this.crashTimer = 0.65;
          this.invulnTimer = 1.4;
          this.speed = Math.max(10, this.speed * 0.35);
          this.sound.playCrash();
          this.showAnnouncement('CRASH!', 0.8);
          break;
        }
      }
    }

    // Checkpoint check
    const cpSeg = this.currentStage.checkpoints[this.nextCheckpointIdx];
    const cpDist = cpSeg * this.world.segmentLength;
    if (this.playerDistance >= cpDist) {
      this.sound.playCheckpoint();
      const isFinal = this.nextCheckpointIdx === this.currentStage.checkpoints.length - 1;
      if (isFinal) {
        this.score += Math.round(this.timeLeft * 150);
        if (this.currentStage.id < STAGES.length - 1) {
          this.showAnnouncement(`STAGE ${this.currentStage.id + 1} CLEAR!`, 2.0);
          this.loadStage(this.currentStage.id + 1);
          this.beginStageRun();
          return;
        } else {
          this.endGame(true);
          return;
        }
      } else {
        this.timeLeft += this.currentStage.checkpointBonus;
        this.nextCheckpointIdx++;
        this.showAnnouncement(`CHECKPOINT +${this.currentStage.checkpointBonus}s`, 1.5);
      }
    }

    // Update car, camera, audio, HUD
    const lateralG = this.steerValue * (this.speed / 42) + sample.curvature * this.speed * 0.25;
    this.placePlayerAndCamera(dt, this.steerValue, brake, turboActive, lateralG);

    const screech = (Math.abs(this.steerValue) > 0.55 && this.speed > 35) || offRoad ? 1 : 0;
    const throttleLoad = accel ? 1.0 : brake ? 0.1 : 0.25;
    this.sound.updateEngine(this.engineRpm, throttleLoad, turboActive, screech, true);
    this.updateHud(speedKmh, turboActive);
  }

  private placePlayerAndCamera(
    dt: number,
    steerInput: number,
    braking: boolean,
    turboActive: boolean,
    lateralG: number
  ) {
    if (!this.world) return;
    const sample = this.world.sampleRoadAt(this.playerDistance);

    const carPos = sample.position.clone().addScaledVector(sample.right, this.playerX);
    if (Math.abs(this.playerX) > ROAD_HALF_WIDTH && this.speed > 8) {
      carPos.y += (Math.random() - 0.5) * 0.06; // Off-road rumble vibration
    }

    this.roma.root.position.copy(carPos);
    const m = new THREE.Matrix4().makeBasis(sample.right, sample.up, sample.tangent.clone().negate());
    this.roma.root.quaternion.setFromRotationMatrix(m);

    // Keep directional shadow frustum locked tightly around the Ferrari Roma for crisp shadows
    this.sunLight.position.copy(carPos).add(new THREE.Vector3(18, 34, -22));
    this.sunLight.target.position.copy(carPos);
    this.sunLight.target.updateMatrixWorld();

    if (this.crashTimer > 0) {
      this.roma.bodyGroup.rotation.y += dt * 14;
    } else {
      this.roma.bodyGroup.rotation.y += (steerInput * -0.1 - this.roma.bodyGroup.rotation.y) * Math.min(1, dt * 12);
    }

    this.roma.updateVisuals(dt, this.speed, steerInput, braking, turboActive, lateralG);

    // Camera positioning
    const targetFov = 64 + (this.speed / 70.8) * 18 + (turboActive ? 6 : 0);
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);
    this.camera.updateProjectionMatrix();

    if (this.cameraMode === 'CHASE') {
      const camPos = carPos
        .clone()
        .addScaledVector(sample.tangent, -6.8)
        .addScaledVector(sample.up, 2.35);
      const lookTarget = carPos
        .clone()
        .addScaledVector(sample.tangent, 16)
        .addScaledVector(sample.up, 0.9);
      this.camera.position.lerp(camPos, Math.min(1, dt * 14));
      this.camera.lookAt(lookTarget);
    } else {
      // Iconic low-angle Rad Racer bumper cam
      const camPos = carPos
        .clone()
        .addScaledVector(sample.tangent, 1.4)
        .addScaledVector(sample.up, 1.05);
      const lookTarget = carPos
        .clone()
        .addScaledVector(sample.tangent, 25)
        .addScaledVector(sample.up, 0.85);
      this.camera.position.copy(camPos);
      this.camera.lookAt(lookTarget);
    }

    this.world.updateSky(this.camera.position, 0);
  }

  private updateHud(speedKmh: number, _turboActive: boolean) {
    this.hud.score.textContent = String(this.score).padStart(6, '0');
    const tInt = Math.ceil(this.timeLeft);
    this.hud.time.textContent = String(tInt);
    this.hud.time.classList.toggle('low', tInt <= 10);

    const pct = Math.min(100, (this.playerDistance / (this.world?.totalLength || 1)) * 100);
    this.hud.progressFill.style.width = `${pct.toFixed(1)}%`;
    this.hud.progressCar.style.left = `${pct.toFixed(1)}%`;

    this.hud.dist.textContent = `${this.totalDistanceKm.toFixed(1)} KM`;
    this.hud.speed.textContent = String(speedKmh).padStart(3, '0');
    this.hud.gear.textContent = speedKmh < 2 ? 'N' : String(this.currentGear);
    this.hud.turboFill.style.width = `${this.turbo.toFixed(0)}%`;

    const rpmRatio = THREE.MathUtils.clamp((this.engineRpm - 1000) / 7500, 0, 1);
    const activeSegs = Math.round(rpmRatio * this.rpmSegments.length);
    this.rpmSegments.forEach((seg, idx) => {
      seg.className = 'rpm-seg';
      if (idx < activeSegs) {
        seg.classList.add('on');
        if (idx < 6) seg.classList.add('green');
        else if (idx < 10) seg.classList.add('yellow');
        else seg.classList.add('red');
      }
    });
  }

  private endGame(victory: boolean) {
    this.state = 'gameover';
    this.sound.updateEngine(1000, 0, false, 0, false);

    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      localStorage.setItem('roma_best_score', String(this.bestScore));
      this.hud.best.textContent = String(this.bestScore).padStart(6, '0');
    }

    this.hud.gameoverTitle.textContent = victory ? 'CHAMPION!' : 'TIME UP!';
    this.hud.gameoverTitle.classList.toggle('victory', victory);
    this.hud.gameoverSubtitle.textContent = victory
      ? 'You conquered all 3 stages in the Giallo Modena Ferrari Roma!'
      : 'The Ferrari Roma ran out of time before the checkpoint.';

    this.hud.finalScore.textContent = String(this.score).padStart(6, '0');
    this.hud.finalDist.textContent = `${this.totalDistanceKm.toFixed(1)} KM`;
    this.hud.finalTopSpeed.textContent = `${this.topSpeedKmh} KM/H`;

    this.hud.overlayGameover.classList.remove('hidden');
  }
}
