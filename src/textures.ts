import * as THREE from 'three';
import { StageConfig } from './stages';

export interface RoadTextures {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  groundMap: THREE.CanvasTexture;
  groundBump: THREE.CanvasTexture;
  windowMap: THREE.CanvasTexture;
}

/**
 * Generates high-resolution anisotropic procedural PBR textures:
 * - Multi-layered asphalt with micro-aggregate bump & specular tire-wear tracks
 * - Multi-octave organic terrain diffuse + bump maps (sand/scrub, urban, alpine)
 * - Modern lit glass-facade skyscraper window texture
 */
export function createRoadTextures(stage: StageConfig, maxAnisotropy: number): RoadTextures {
  // 1. Asphalt Diffuse + Markings (512 x 512)
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const rCtx = roadCanvas.getContext('2d')!;

  const baseColor = new THREE.Color(stage.roadColor);
  rCtx.fillStyle = `#${baseColor.getHexString()}`;
  rCtx.fillRect(0, 0, 512, 512);

  // Fine asphalt aggregate grain
  const imgData = rCtx.getImageData(0, 0, 512, 512);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 18;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  rCtx.putImageData(imgData, 0, 0);

  // Subtle darker tire-wear tracks in the 3 lanes
  rCtx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  for (const laneCenter of [85, 256, 427]) {
    rCtx.fillRect(laneCenter - 26, 0, 15, 512);
    rCtx.fillRect(laneCenter + 11, 0, 15, 512);
  }

  // Crisp solid edge lines
  rCtx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  rCtx.fillRect(10, 0, 7, 512);
  rCtx.fillRect(495, 0, 7, 512);

  // Crisp dashed lane dividers
  rCtx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  for (const divX of [168, 340]) {
    rCtx.fillRect(divX, 24, 6, 200);
    rCtx.fillRect(divX, 280, 6, 200);
  }

  const asphaltMap = new THREE.CanvasTexture(roadCanvas);
  asphaltMap.wrapS = THREE.RepeatWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.anisotropy = maxAnisotropy;

  // 2. Asphalt Roughness & Bump Maps
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rgCtx = roughCanvas.getContext('2d')!;
  rgCtx.fillStyle = '#c4c4c4';
  rgCtx.fillRect(0, 0, 256, 256);

  rgCtx.fillStyle = '#686868';
  for (const laneCenter of [42, 128, 214]) {
    rgCtx.fillRect(laneCenter - 13, 0, 8, 256);
    rgCtx.fillRect(laneCenter + 5, 0, 8, 256);
  }
  const asphaltRoughness = new THREE.CanvasTexture(roughCanvas);
  asphaltRoughness.wrapS = THREE.RepeatWrapping;
  asphaltRoughness.wrapT = THREE.RepeatWrapping;
  asphaltRoughness.anisotropy = maxAnisotropy;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(256, 256);
  for (let i = 0; i < bImg.data.length; i += 4) {
    const v = 110 + Math.random() * 45;
    bImg.data[i] = v;
    bImg.data[i + 1] = v;
    bImg.data[i + 2] = v;
    bImg.data[i + 3] = 255;
  }
  bCtx.putImageData(bImg, 0, 0);
  const asphaltBump = new THREE.CanvasTexture(bumpCanvas);
  asphaltBump.wrapS = THREE.RepeatWrapping;
  asphaltBump.wrapT = THREE.RepeatWrapping;
  asphaltBump.anisotropy = maxAnisotropy;

  // 3. Organic Multi-Octave Terrain Texture (Diffuse + Bump)
  const gSize = 512;
  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = gSize;
  groundCanvas.height = gSize;
  const gCtx = groundCanvas.getContext('2d')!;
  const gImg = gCtx.createImageData(gSize, gSize);

  const gbCanvas = document.createElement('canvas');
  gbCanvas.width = gSize;
  gbCanvas.height = gSize;
  const gbCtx = gbCanvas.getContext('2d')!;
  const gbImg = gbCtx.createImageData(gSize, gSize);

  const cA = new THREE.Color(stage.groundColor);
  const cB = new THREE.Color(stage.groundAltColor);

  for (let y = 0; y < gSize; y++) {
    for (let x = 0; x < gSize; x++) {
      const u = (x / gSize) * Math.PI * 2;
      const v = (y / gSize) * Math.PI * 2;
      const wave =
        Math.sin(u * 3 + Math.cos(v * 2)) * 0.35 +
        Math.cos(v * 5 - Math.sin(u * 4)) * 0.25 +
        Math.sin(u * 11 + v * 9) * 0.15 +
        (Math.random() - 0.5) * 0.25;
      const t = THREE.MathUtils.clamp(0.5 + wave * 0.65, 0, 1);

      const idx = (y * gSize + x) * 4;
      gImg.data[idx] = Math.round((cA.r * t + cB.r * (1 - t)) * 255);
      gImg.data[idx + 1] = Math.round((cA.g * t + cB.g * (1 - t)) * 255);
      gImg.data[idx + 2] = Math.round((cA.b * t + cB.b * (1 - t)) * 255);
      gImg.data[idx + 3] = 255;

      const bv = Math.round(t * 255);
      gbImg.data[idx] = bv;
      gbImg.data[idx + 1] = bv;
      gbImg.data[idx + 2] = bv;
      gbImg.data[idx + 3] = 255;
    }
  }
  gCtx.putImageData(gImg, 0, 0);
  gbCtx.putImageData(gbImg, 0, 0);

  const groundMap = new THREE.CanvasTexture(groundCanvas);
  groundMap.wrapS = THREE.RepeatWrapping;
  groundMap.wrapT = THREE.RepeatWrapping;
  groundMap.colorSpace = THREE.SRGBColorSpace;
  groundMap.anisotropy = maxAnisotropy;

  const groundBump = new THREE.CanvasTexture(gbCanvas);
  groundBump.wrapS = THREE.RepeatWrapping;
  groundBump.wrapT = THREE.RepeatWrapping;
  groundBump.anisotropy = maxAnisotropy;

  // 4. Modern Skyscraper Lit Glass Facade Texture
  const wCanvas = document.createElement('canvas');
  wCanvas.width = 256;
  wCanvas.height = 512;
  const wCtx = wCanvas.getContext('2d')!;
  wCtx.fillStyle = '#090d16';
  wCtx.fillRect(0, 0, 256, 512);

  for (let row = 8; row < 504; row += 16) {
    for (let col = 8; col < 248; col += 16) {
      const lit = Math.random();
      if (lit > 0.42) {
        wCtx.fillStyle = lit > 0.85 ? '#bae6fd' : lit > 0.65 ? '#fef08a' : '#38bdf8';
        wCtx.globalAlpha = 0.35 + Math.random() * 0.55;
        wCtx.fillRect(col, row, 10, 9);
      }
    }
  }
  wCtx.globalAlpha = 1;
  const windowMap = new THREE.CanvasTexture(wCanvas);
  windowMap.wrapS = THREE.RepeatWrapping;
  windowMap.wrapT = THREE.RepeatWrapping;
  windowMap.colorSpace = THREE.SRGBColorSpace;

  return { asphaltMap, asphaltRoughness, asphaltBump, groundMap, groundBump, windowMap };
}
