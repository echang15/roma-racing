import * as THREE from 'three';
import { StageConfig } from './stages';

export interface StageEnvironment {
  envMap: THREE.Texture;
  skyMesh: THREE.Mesh;
  sunDirection: THREE.Vector3;
}

/**
 * Creates a rich, high-contrast Forza Horizon atmospheric sky dome
 * using a custom GLSL shader with Rayleigh-style zenith-to-horizon gradients,
 * procedural FBM clouds lit by the sun, and a crisp sun disc (never washed-out white),
 * plus a matching PMREM environment map for glossy car reflections.
 */
export function createStageEnvironment(
  renderer: THREE.WebGLRenderer,
  stage: StageConfig
): StageEnvironment {
  let zenithColor = new THREE.Color('#143b7a');
  let midSkyColor = new THREE.Color('#3b73b8');
  let horizonColor = new THREE.Color('#f97316');
  let sunColor = new THREE.Color('#fde047');
  let cloudTint = new THREE.Color('#ffedd5');
  let elevation = 11;
  let azimuth = 165;

  if (stage.theme === 'metro') {
    zenithColor = new THREE.Color('#040614');
    midSkyColor = new THREE.Color('#171c44');
    horizonColor = new THREE.Color('#6d28d9');
    sunColor = new THREE.Color('#f43f5e');
    cloudTint = new THREE.Color('#818cf8');
    elevation = 3;
    azimuth = 175;
  } else if (stage.theme === 'alpine') {
    zenithColor = new THREE.Color('#0f2d63');
    midSkyColor = new THREE.Color('#2563eb');
    horizonColor = new THREE.Color('#7dd3fc');
    sunColor = new THREE.Color('#fef08a');
    cloudTint = new THREE.Color('#e0f2fe');
    elevation = 14;
    azimuth = 160;
  }

  const phi = THREE.MathUtils.degToRad(90 - elevation);
  const theta = THREE.MathUtils.degToRad(azimuth);
  const sunDirection = new THREE.Vector3().setFromSphericalCoords(1, phi, theta).normalize();

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: zenithColor },
      uMid: { value: midSkyColor },
      uHorizon: { value: horizonColor },
      uSunColor: { value: sunColor },
      uCloudTint: { value: cloudTint },
      uSunDir: { value: sunDirection },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uCloudTint;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // Rich multi-stop sky gradient
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
        col = mix(col, uZenith, smoothstep(0.20, 0.72, h));

        // Sun glow & crisp disc
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunDot, 12.0) * 0.35;
        col += uSunColor * smoothstep(0.9965, 0.9992, sunDot) * 1.1;

        // Procedural high-altitude clouds
        if (dir.y > 0.03) {
          vec2 uv = dir.xz / (dir.y + 0.18) * 1.6;
          float c = fbm(uv);
          float cloudMask = smoothstep(0.46, 0.76, c) * smoothstep(0.03, 0.18, dir.y);
          vec3 cloudCol = mix(uCloudTint, uSunColor, pow(sunDot, 4.0) * 0.6);
          col = mix(col, cloudCol, cloudMask * 0.62);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(950, 32, 24), skyMat);

  // Generate PMREM environment map from the rich sky dome
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const skyScene = new THREE.Scene();
  skyScene.add(skyMesh);
  const envRT = pmrem.fromScene(skyScene, 0.02);
  skyScene.remove(skyMesh);
  pmrem.dispose();

  return { envMap: envRT.texture, skyMesh, sunDirection };
}
