import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type { BoardStroke } from '@shared/types';

export interface CafeSceneHandle {
  group: THREE.Group;
  update: (elapsed: number) => void;
  applyStroke: (stroke: BoardStroke) => void;
  resetBoard: (strokes: BoardStroke[]) => void;
  dispose: () => void;
}

function drawDefaultChalkboard(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#143326';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, w - 14, h - 14);

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 28px monospace';
  ctx.fillText('☕ GÜNÜN MENÜSÜ', 34, 58);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '20px monospace';
  ctx.fillText('• Sıcak Latte & Türk Kahvesi', 34, 102);
  ctx.fillText('• San Sebastian Cheesecake', 34, 136);
  ctx.fillStyle = '#86efac';
  ctx.fillText('✨ Tahtaya dokun, çizim bırak!', 34, 184);
}

export function buildCafeScene(onClickBoard: () => void): CafeSceneHandle {
  const group = new THREE.Group();

  const ambient = new THREE.AmbientLight(0xfde68a, 0.75);
  group.add(ambient);

  const chandelierLight = new THREE.PointLight(0xfbbf24, 3.2, 18);
  chandelierLight.position.set(0, 4.2, 0);
  group.add(chandelierLight);

  const candleLight = new THREE.PointLight(0xf97316, 1.8, 6);
  candleLight.position.set(0, 1.15, 0);
  group.add(candleLight);

  // Checkered floor (orange/brown tiles)
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 256;
  floorCanvas.height = 256;
  const fctx = floorCanvas.getContext('2d')!;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      fctx.fillStyle = (x + y) % 2 === 0 ? '#78350f' : '#b45309';
      fctx.fillRect(x * 32, y * 32, 32, 32);
    }
  }
  const floorTex = new THREE.CanvasTexture(floorCanvas);
  floorTex.wrapS = THREE.RepeatWrapping;
  floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(3, 3);
  floorTex.magFilter = THREE.NearestFilter;

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshLambertMaterial({ map: floorTex })
  );
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  // Walls
  const wallMat = new THREE.MeshLambertMaterial({ color: 0x3b2314 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(14, 6, 0.3), wallMat);
  backWall.position.set(0, 3, -5.5);
  group.add(backWall);

  // Bookshelves
  const shelfMat = new THREE.MeshLambertMaterial({ color: 0x5c3317 });
  const bookColors = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xa855f7];
  for (const sx of [-4.2, 4.2]) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.6, 0.55), shelfMat);
    shelf.position.set(sx, 1.8, -5.1);
    group.add(shelf);
    for (let row = 0; row < 3; row++) {
      for (let b = 0; b < 6; b++) {
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.45, 0.32),
          new THREE.MeshLambertMaterial({ color: bookColors[(row + b) % bookColors.length] })
        );
        book.position.set(sx - 0.8 + b * 0.32, 0.85 + row * 1.0, -4.95);
        group.add(book);
      }
    }
  }

  // Green Chalkboard with live synced CanvasTexture
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 512;
  boardCanvas.height = 288;
  const bctx = boardCanvas.getContext('2d')!;
  drawDefaultChalkboard(bctx, boardCanvas.width, boardCanvas.height);

  const boardTex = new THREE.CanvasTexture(boardCanvas);
  const boardMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 2.15),
    new THREE.MeshBasicMaterial({ map: boardTex })
  );
  boardMesh.position.set(0, 2.7, -5.3);
  group.add(boardMesh);

  const boardBtn = document.createElement('button');
  boardBtn.type = 'button';
  boardBtn.className = 'board-draw-badge';
  boardBtn.textContent = '✏️ Tahtaya Çiz';
  boardBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClickBoard();
  });
  const boardLabel = new CSS2DObject(boardBtn);
  boardLabel.position.set(0, 1.45, -5.2);
  group.add(boardLabel);

  // Central square table + candle + 2 chairs
  const tableMat = new THREE.MeshLambertMaterial({ color: 0xd97706 });
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 1.5), tableMat);
  tableTop.position.set(0, 0.78, 0);
  group.add(tableTop);
  const tableLeg = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.78, 0.22),
    new THREE.MeshLambertMaterial({ color: 0x451a03 })
  );
  tableLeg.position.set(0, 0.39, 0);
  group.add(tableLeg);

  const candle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.18, 8),
    new THREE.MeshLambertMaterial({ color: 0xfef3c7 })
  );
  candle.position.set(0, 0.93, 0);
  group.add(candle);

  const candleFlame = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 })
  );
  candleFlame.position.set(0, 1.07, 0);
  group.add(candleFlame);

  const chairMat = new THREE.MeshLambertMaterial({ color: 0x7c4a26 });
  for (const cx of [-1.15, 1.15]) {
    const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.62), chairMat);
    chairSeat.position.set(cx, 0.42, 0);
    group.add(chairSeat);
    const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.68, 0.62), chairMat);
    chairBack.position.set(cx < 0 ? cx - 0.26 : cx + 0.26, 0.76, 0);
    group.add(chairBack);
  }

  // Hanging chandelier
  const cord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 1.8, 6),
    new THREE.MeshLambertMaterial({ color: 0x1e293b })
  );
  cord.position.set(0, 5.1, 0);
  group.add(cord);
  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.55, 0.4, 8),
    new THREE.MeshBasicMaterial({ color: 0xfde68a })
  );
  shade.position.set(0, 4.15, 0);
  group.add(shade);

  const paintStroke = (s: BoardStroke) => {
    bctx.strokeStyle = s.color;
    bctx.lineWidth = s.width;
    bctx.lineCap = 'round';
    bctx.beginPath();
    bctx.moveTo(s.x0 * boardCanvas.width, s.y0 * boardCanvas.height);
    bctx.lineTo(s.x1 * boardCanvas.width, s.y1 * boardCanvas.height);
    bctx.stroke();
    boardTex.needsUpdate = true;
  };

  return {
    group,
    applyStroke(stroke: BoardStroke) {
      paintStroke(stroke);
    },
    resetBoard(strokes: BoardStroke[]) {
      drawDefaultChalkboard(bctx, boardCanvas.width, boardCanvas.height);
      for (const s of strokes) {
        paintStroke(s);
      }
      boardTex.needsUpdate = true;
    },
    update(elapsed: number) {
      candleLight.intensity = 1.6 + Math.sin(elapsed * 9) * 0.25;
      candleFlame.scale.y = 1 + Math.sin(elapsed * 12) * 0.18;
    },
    dispose() {
      boardBtn.remove();
      boardTex.dispose();
      floorTex.dispose();
    },
  };
}
