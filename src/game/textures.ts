import * as THREE from 'three';
import { MapId } from './types';

function makeSeededRand(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createGroundTexture(mapId: MapId, maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const rand = makeSeededRand(mapId === 'suncoast' ? 101 : mapId === 'redrock' ? 202 : 303);

  if (mapId === 'suncoast') {
    ctx.fillStyle = '#6f8548';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1800; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 4 + rand() * 18;
      const tint = rand();
      ctx.fillStyle =
        tint < 0.35
          ? 'rgba(136, 148, 82, 0.25)'
          : tint < 0.7
            ? 'rgba(72, 98, 50, 0.22)'
            : 'rgba(198, 176, 126, 0.14)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      const g = Math.floor(95 + rand() * 80);
      bCtx.fillStyle = `rgba(${g},${g},${g},0.35)`;
      bCtx.beginPath();
      bCtx.arc(x, y, r * 0.65, 0, Math.PI * 2);
      bCtx.fill();
    }
  } else if (mapId === 'redrock') {
    ctx.fillStyle = '#aa623c';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#7f7f7f';
    bCtx.fillRect(0, 0, size, size);
    // Stratified wind-swept sand bands
    for (let y = 0; y < size; y += 6) {
      const alpha = 0.08 + rand() * 0.1;
      ctx.fillStyle = rand() > 0.5 ? `rgba(218, 152, 96, ${alpha})` : `rgba(118, 56, 34, ${alpha})`;
      ctx.fillRect(0, y, size, 3 + rand() * 5);
    }
    for (let i = 0; i < 1600; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 3 + rand() * 16;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(205, 134, 86, 0.2)' : 'rgba(92, 42, 26, 0.22)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      const g = Math.floor(80 + rand() * 105);
      bCtx.fillStyle = `rgba(${g},${g},${g},0.4)`;
      bCtx.beginPath();
      bCtx.arc(x, y, r * 0.5, 0, Math.PI * 2);
      bCtx.fill();
    }
  } else {
    // Ironwood alpine earth + frost patches
    ctx.fillStyle = '#4e5d52';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1600; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 5 + rand() * 22;
      const v = rand();
      ctx.fillStyle =
        v < 0.28
          ? 'rgba(215, 226, 232, 0.28)'
          : v < 0.65
            ? 'rgba(66, 79, 70, 0.28)'
            : 'rgba(94, 96, 86, 0.22)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      const g = Math.floor(90 + rand() * 90);
      bCtx.fillStyle = `rgba(${g},${g},${g},0.35)`;
      bCtx.beginPath();
      bCtx.arc(x, y, r * 0.6, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  // Subtle tileable grit speckles
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 1 + rand() * 2.5;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, s, s);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(24, 24);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(24, 24);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

export function createBuildingFacadeTexture(
  baseHex: string,
  trimHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(77);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle weathered stucco / concrete bands
  for (let y = 0; y < size; y += 32) {
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, size, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fillRect(0, y + 3, size, 2);
  }

  // Painted trim stripe
  ctx.fillStyle = trimHex;
  ctx.fillRect(0, size - 26, size, 26);

  // Recessed dark tactical windows
  const cols = 3;
  const rows = 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = 26 + c * 78;
      const wy = 34 + r * 84;
      ctx.fillStyle = 'rgba(15, 22, 30, 0.85)';
      ctx.fillRect(wx, wy, 48, 36);
      ctx.fillStyle = 'rgba(148, 195, 225, 0.22)';
      ctx.fillRect(wx + 4, wy + 4, 18, 28);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 3;
      ctx.strokeRect(wx - 2, wy - 2, 52, 40);
    }
  }

  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(rand() * size, rand() * size, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCorrugatedTexture(hex: string, maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 12) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(x, 0, 4, size);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x + 4, 0, 3, size);
    bCtx.fillStyle = '#303030';
    bCtx.fillRect(x, 0, 5, size);
    bCtx.fillStyle = '#e0e0e0';
    bCtx.fillRect(x + 5, 0, 4, size);
  }

  // Painted stencil stripe
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(0, size * 0.44, size, 12);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

export function createRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(99);

  ctx.fillStyle = '#333942';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(rand() * size, rand() * size, 3, 3);
  }
  ctx.fillStyle = 'rgba(245, 194, 66, 0.72)';
  for (let y = 10; y < size; y += 52) {
    ctx.fillRect(size / 2 - 4, y, 8, 28);
  }
  ctx.fillStyle = 'rgba(230, 236, 242, 0.45)';
  ctx.fillRect(10, 0, 5, size);
  ctx.fillRect(size - 15, 0, 5, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createHexShieldTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, 'rgba(56, 189, 248, 0.85)');
  grad.addColorStop(0.5, 'rgba(14, 165, 233, 0.65)');
  grad.addColorStop(1, 'rgba(3, 105, 161, 0.92)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
  ctx.lineWidth = 2.5;
  const r = 24;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  for (let y = -dy; y < size + dy; y += dy) {
    for (let x = -dx; x < size + dx; x += dx * 2) {
      const offsets = [
        [x, y],
        [x + dx, y + dy / 2],
      ];
      for (const [cx, cy] of offsets) {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.58)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export function createSkyDome(topHex: number, bottomHex: number): THREE.Mesh {
  const geo = new THREE.SphereGeometry(290, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(topHex) },
      bottomColor: { value: new THREE.Color(bottomHex) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        float t = clamp(pow(max(h + 0.08, 0.0), 0.72), 0.0, 1.0);
        gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}
