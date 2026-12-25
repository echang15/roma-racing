import * as THREE from 'three';

export interface CarTextures {
  romaGrilleMap: THREE.CanvasTexture;
  romaGrilleBump: THREE.CanvasTexture;
  brakeDiscMap: THREE.CanvasTexture;
  tireTreadMap: THREE.CanvasTexture;
  licensePlateMap: THREE.CanvasTexture;
}

let cachedTextures: CarTextures | null = null;

/**
 * Generates high-detail procedural automotive textures:
 * - Ferrari Roma body-colored perforated front grille
 * - Cross-drilled carbon-ceramic brake rotor
 * - Performance tire tread pattern
 */
export function getCarTextures(): CarTextures {
  if (cachedTextures) return cachedTextures;

  // 1. Ferrari Roma Perforated Grille (Giallo Modena with dark recessed perforations)
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 256;
  gCanvas.height = 64;
  const gCtx = gCanvas.getContext('2d')!;
  gCtx.fillStyle = '#ffcf00';
  gCtx.fillRect(0, 0, 256, 64);

  const bCanvas = document.createElement('canvas');
  bCanvas.width = 256;
  bCanvas.height = 64;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#ffffff';
  bCtx.fillRect(0, 0, 256, 64);

  for (let y = 6; y < 60; y += 8) {
    const rowOffset = (Math.floor(y / 8) % 2) * 5;
    for (let x = 6 + rowOffset; x < 250; x += 10) {
      gCtx.fillStyle = '#111318';
      gCtx.beginPath();
      gCtx.arc(x, y, 2.6, 0, Math.PI * 2);
      gCtx.fill();

      bCtx.fillStyle = '#101010';
      bCtx.beginPath();
      bCtx.arc(x, y, 2.8, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const romaGrilleMap = new THREE.CanvasTexture(gCanvas);
  romaGrilleMap.colorSpace = THREE.SRGBColorSpace;
  const romaGrilleBump = new THREE.CanvasTexture(bCanvas);

  // 2. Cross-drilled Brake Rotor
  const dCanvas = document.createElement('canvas');
  dCanvas.width = 256;
  dCanvas.height = 256;
  const dCtx = dCanvas.getContext('2d')!;
  dCtx.fillStyle = '#94a3b8';
  dCtx.fillRect(0, 0, 256, 256);

  // Concentric brushed steel rings
  for (let r = 45; r < 122; r += 3) {
    dCtx.strokeStyle = r % 6 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.18)';
    dCtx.lineWidth = 1.5;
    dCtx.beginPath();
    dCtx.arc(128, 128, r, 0, Math.PI * 2);
    dCtx.stroke();
  }

  // Drilled cooling holes
  dCtx.fillStyle = '#1e293b';
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2;
    for (let r = 64; r <= 108; r += 14) {
      const hx = 128 + Math.cos(ang + r * 0.015) * r;
      const hy = 128 + Math.sin(ang + r * 0.015) * r;
      dCtx.beginPath();
      dCtx.arc(hx, hy, 3.2, 0, Math.PI * 2);
      dCtx.fill();
    }
  }
  const brakeDiscMap = new THREE.CanvasTexture(dCanvas);
  brakeDiscMap.colorSpace = THREE.SRGBColorSpace;

  // 3. Performance Tire Tread
  const tCanvas = document.createElement('canvas');
  tCanvas.width = 128;
  tCanvas.height = 128;
  const tCtx = tCanvas.getContext('2d')!;
  tCtx.fillStyle = '#14161b';
  tCtx.fillRect(0, 0, 128, 128);
  tCtx.strokeStyle = '#090a0d';
  tCtx.lineWidth = 4;
  for (let y = 0; y < 128; y += 16) {
    tCtx.beginPath();
    tCtx.moveTo(0, y);
    tCtx.lineTo(64, y + 10);
    tCtx.lineTo(128, y);
    tCtx.stroke();
  }
  const tireTreadMap = new THREE.CanvasTexture(tCanvas);
  tireTreadMap.wrapS = THREE.RepeatWrapping;
  tireTreadMap.wrapT = THREE.RepeatWrapping;
  tireTreadMap.repeat.set(6, 1);

  // 4. EU/Italian-style License Plate with 'Cor'
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 512;
  pCanvas.height = 128;
  const pCtx = pCanvas.getContext('2d')!;
  pCtx.fillStyle = '#f8fafc';
  pCtx.fillRect(0, 0, 512, 128);
  // Subtle metallic border
  pCtx.strokeStyle = '#1e293b';
  pCtx.lineWidth = 6;
  pCtx.strokeRect(3, 3, 506, 122);
  // Blue EU left band
  pCtx.fillStyle = '#1d4ed8';
  pCtx.fillRect(6, 6, 46, 116);
  pCtx.fillStyle = '#facc15';
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    pCtx.beginPath();
    pCtx.arc(29 + Math.cos(ang) * 11, 38 + Math.sin(ang) * 11, 2.2, 0, Math.PI * 2);
    pCtx.fill();
  }
  pCtx.fillStyle = '#ffffff';
  pCtx.font = 'bold 20px Inter, sans-serif';
  pCtx.textAlign = 'center';
  pCtx.fillText('I', 29, 102);

  // Crisp 'Cor' lettering
  pCtx.fillStyle = '#0f172a';
  pCtx.font = '900 84px Inter, system-ui, sans-serif';
  pCtx.textAlign = 'center';
  pCtx.textBaseline = 'middle';
  pCtx.fillText('Cor', 284, 68);

  const licensePlateMap = new THREE.CanvasTexture(pCanvas);
  licensePlateMap.colorSpace = THREE.SRGBColorSpace;

  cachedTextures = { romaGrilleMap, romaGrilleBump, brakeDiscMap, tireTreadMap, licensePlateMap };
  return cachedTextures;
}
