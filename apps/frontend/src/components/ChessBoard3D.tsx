import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Chess, type Square } from 'chess.js';
import { useI18n } from '../lib/i18n.tsx';
import { createChessPieceMesh } from './three-pieces.ts';

export type CameraPreset = 'white' | 'black' | 'free';

export interface BoardArrow {
  from: Square;
  to: Square;
}

interface ChessBoard3DProps {
  fen: string;
  selectedSquare: Square | null;
  legalTargets: Set<Square>;
  lastMove?: { from: Square; to: Square } | null;
  premove?: { from: Square; to: Square } | null;
  markedSquares?: Set<Square>;
  arrows?: BoardArrow[];
  cameraPreset: CameraPreset;
  performanceMode: boolean;
  canDragSquare?: (sq: Square) => boolean;
  onSquareClick: (sq: Square) => void;
  onSquareDrop?: (from: Square, to: Square) => void;
  onRightClickSquare?: (sq: Square) => void;
  onRightArrow?: (from: Square, to: Square) => void;
  onWebGLError?: () => void;
}

function squareToCoord(sq: Square): { file: number; rank: number } {
  return {
    file: sq.charCodeAt(0) - 97,
    rank: Number(sq[1]) - 1,
  };
}

function coordToSquare(file: number, rank: number): Square {
  return `${String.fromCharCode(97 + file)}${rank + 1}` as Square;
}

function squareToWorld(file: number, rank: number): { x: number; z: number } {
  return { x: file - 3.5, z: 3.5 - rank };
}

/**
 * Generates a procedural wood-grain CanvasTexture with configurable palette.
 */
function createWoodGrainTexture(
  stops: [string, string, string, string],
  grainRgb: [number, number, number],
  knotAlpha = 0.28,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, stops[0]);
    grad.addColorStop(0.35, stops[1]);
    grad.addColorStop(0.7, stops[2]);
    grad.addColorStop(1, stops[3]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    for (let x = 0; x < size; x += 3) {
      const shade = Math.sin(x * 0.14) * 14 + Math.cos(x * 0.05) * 10;
      const r = Math.max(20, Math.min(245, grainRgb[0] + shade));
      const g = Math.max(15, Math.min(235, grainRgb[1] + shade * 0.75));
      const b = Math.max(10, Math.min(220, grainRgb[2] + shade * 0.5));
      ctx.strokeStyle = `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, 0.34)`;
      ctx.lineWidth = 1.1 + ((x * 7) % 3) * 0.4;
      ctx.beginPath();
      for (let y = 0; y <= size; y += 8) {
        const wave = Math.sin(y * 0.045 + x * 0.09) * 3.2;
        if (y === 0) ctx.moveTo(x + wave, y);
        else ctx.lineTo(x + wave, y);
      }
      ctx.stroke();
    }

    if (knotAlpha > 0) {
      const knots = [
        { cx: 74, cy: 96, rx: 14, ry: 26 },
        { cx: 186, cy: 174, rx: 11, ry: 22 },
      ];
      for (const knot of knots) {
        for (let ring = 1; ring <= 4; ring++) {
          ctx.strokeStyle = `rgba(42, 20, 8, ${knotAlpha - ring * 0.05})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.ellipse(knot.cx, knot.cy, ring * (knot.rx / 4), ring * (knot.ry / 4), 0.12, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a transparent coordinate label strip (a–h or 1–8) for the 3D wooden border.
 */
function createCoordStripTexture(labels: string[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#d6b676';
    ctx.font = 'bold 44px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const step = canvas.width / 8;
    labels.forEach((ch, idx) => {
      ctx.fillText(ch, step * idx + step / 2, canvas.height / 2);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function ChessBoard3D({
  fen,
  selectedSquare,
  legalTargets,
  lastMove,
  premove,
  markedSquares,
  arrows,
  cameraPreset,
  performanceMode,
  canDragSquare,
  onSquareClick,
  onSquareDrop,
  onRightClickSquare,
  onRightArrow,
  onWebGLError,
}: ChessBoard3DProps) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onSquareClickRef = useRef(onSquareClick);
  onSquareClickRef.current = onSquareClick;
  const onSquareDropRef = useRef(onSquareDrop);
  onSquareDropRef.current = onSquareDrop;
  const onRightClickSquareRef = useRef(onRightClickSquare);
  onRightClickSquareRef.current = onRightClickSquare;
  const onRightArrowRef = useRef(onRightArrow);
  onRightArrowRef.current = onRightArrow;
  const canDragSquareRef = useRef(canDragSquare);
  canDragSquareRef.current = canDragSquare;

  const sceneRefs = useRef<{
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    piecesGroup: THREE.Group;
    highlightsGroup: THREE.Group;
    whiteMat: THREE.MeshPhysicalMaterial;
    blackMat: THREE.MeshPhysicalMaterial;
  } | null>(null);

  // Initialize Three.js WebGL scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !performanceMode,
        powerPreference: performanceMode ? 'low-power' : 'high-performance',
      });
    } catch {
      onWebGLError?.();
      return;
    }

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 560;
    renderer.setPixelRatio(performanceMode ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !performanceMode;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0f172a');

    let envTarget: THREE.WebGLRenderTarget | null = null;
    if (!performanceMode) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      roomEnv.dispose();
      pmrem.dispose();
    }

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 7.8, 7.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.target.set(0, 0, 0);
    controls.minDistance = 5.5;
    controls.maxDistance = 15;
    controls.maxPolarAngle = Math.PI * 0.46;

    // 3-Point Studio Lighting
    const hemiLight = new THREE.HemisphereLight('#f8fafc', '#1e293b', 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff8eb', 1.65);
    keyLight.position.set(5.5, 11.5, 6.5);
    keyLight.castShadow = !performanceMode;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -5.5;
    keyLight.shadow.camera.right = 5.5;
    keyLight.shadow.camera.top = 5.5;
    keyLight.shadow.camera.bottom = -5.5;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#bae6fd', 0.55);
    rimLight.position.set(-6, 6, -6);
    scene.add(rimLight);

    // Procedural Wood Textures
    const lightWoodTex = createWoodGrainTexture(
      ['#eddcc0', '#f4e6ce', '#e3cea9', '#eedbbd'],
      [215, 190, 148],
      0.1,
    );
    const darkWoodTex = createWoodGrainTexture(
      ['#5c351a', '#704322', '#4d2b14', '#63391c'],
      [78, 43, 20],
      0.32,
    );
    const frameWoodTex = createWoodGrainTexture(
      ['#2d190e', '#3b2214', '#24130a', '#331c10'],
      [42, 22, 12],
      0.22,
    );

    // Carved Walnut Outer Board Frame + Brushed Brass Inner Trim
    const frameGeo = new THREE.BoxGeometry(9.05, 0.42, 9.05);
    const frameMat = new THREE.MeshPhysicalMaterial({
      map: frameWoodTex,
      bumpMap: frameWoodTex,
      bumpScale: 0.012,
      roughness: 0.34,
      metalness: 0.05,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
    });
    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    frameMesh.position.y = -0.23;
    frameMesh.receiveShadow = true;
    scene.add(frameMesh);

    const brassTrimGeo = new THREE.BoxGeometry(8.12, 0.05, 8.12);
    const brassTrimMat = new THREE.MeshStandardMaterial({
      color: '#c29848',
      roughness: 0.28,
      metalness: 0.78,
    });
    const brassTrim = new THREE.Mesh(brassTrimGeo, brassTrimMat);
    brassTrim.position.y = -0.025;
    brassTrim.receiveShadow = true;
    scene.add(brassTrim);

    // Coordinate Strips on the 4 Walnut Borders
    const filesTex = createCoordStripTexture(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
    const ranksTex = createCoordStripTexture(['8', '7', '6', '5', '4', '3', '2', '1']);
    const coordGeo = new THREE.PlaneGeometry(8, 0.36);

    const frontCoord = new THREE.Mesh(
      coordGeo,
      new THREE.MeshBasicMaterial({ map: filesTex, transparent: true }),
    );
    frontCoord.rotation.x = -Math.PI / 2;
    frontCoord.position.set(0, -0.015, 4.28);
    scene.add(frontCoord);

    const backCoord = new THREE.Mesh(
      coordGeo,
      new THREE.MeshBasicMaterial({ map: filesTex, transparent: true }),
    );
    backCoord.rotation.x = -Math.PI / 2;
    backCoord.rotation.z = Math.PI;
    backCoord.position.set(0, -0.015, -4.28);
    scene.add(backCoord);

    const leftCoord = new THREE.Mesh(
      coordGeo,
      new THREE.MeshBasicMaterial({ map: ranksTex, transparent: true }),
    );
    leftCoord.rotation.x = -Math.PI / 2;
    leftCoord.rotation.z = Math.PI / 2;
    leftCoord.position.set(-4.28, -0.015, 0);
    scene.add(leftCoord);

    const rightCoord = new THREE.Mesh(
      coordGeo,
      new THREE.MeshBasicMaterial({ map: ranksTex, transparent: true }),
    );
    rightCoord.rotation.x = -Math.PI / 2;
    rightCoord.rotation.z = -Math.PI / 2;
    rightCoord.position.set(4.28, -0.015, 0);
    scene.add(rightCoord);

    // 64 Maple & Walnut Wood Squares
    const sqGeo = new THREE.BoxGeometry(1, 0.08, 1);
    const lightSqMat = new THREE.MeshPhysicalMaterial({
      map: lightWoodTex,
      roughness: 0.32,
      metalness: 0.02,
      clearcoat: 0.25,
      clearcoatRoughness: 0.3,
    });
    const darkSqMat = new THREE.MeshPhysicalMaterial({
      map: darkWoodTex,
      roughness: 0.38,
      metalness: 0.04,
      clearcoat: 0.25,
      clearcoatRoughness: 0.3,
    });
    const squareMeshes: THREE.Mesh[] = [];

    for (let rank = 0; rank < 8; rank++) {
      for (let file = 0; file < 8; file++) {
        const isLight = (file + rank) % 2 === 1;
        const sqMesh = new THREE.Mesh(sqGeo, isLight ? lightSqMat : darkSqMat);
        const { x, z } = squareToWorld(file, rank);
        sqMesh.position.set(x, -0.04, z);
        sqMesh.receiveShadow = true;
        sqMesh.userData.square = coordToSquare(file, rank);
        scene.add(sqMesh);
        squareMeshes.push(sqMesh);
      }
    }

    const highlightsGroup = new THREE.Group();
    const piecesGroup = new THREE.Group();
    scene.add(highlightsGroup, piecesGroup);

    const whiteMat = new THREE.MeshPhysicalMaterial({
      color: '#f6eedb',
      roughness: 0.22,
      metalness: 0.04,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
    });
    const blackMat = new THREE.MeshPhysicalMaterial({
      color: '#4a2a16',
      map: darkWoodTex,
      bumpMap: darkWoodTex,
      bumpScale: 0.015,
      roughness: 0.28,
      metalness: 0.04,
      clearcoat: 0.45,
      clearcoatRoughness: 0.22,
    });

    sceneRefs.current = {
      camera,
      controls,
      piecesGroup,
      highlightsGroup,
      whiteMat,
      blackMat,
    };

    // Raycast click, drag-and-drop (left mouse), and square marking / arrows (right mouse)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const planePoint = new THREE.Vector3();

    let downX = 0;
    let downY = 0;
    let leftDownSq: Square | null = null;
    let draggedPiece: THREE.Object3D | null = null;
    let draggedOrigin: THREE.Vector3 | null = null;
    let didDragPiece = false;
    let rightDownSq: Square | null = null;

    const getHitSquare = (clientX: number, clientY: number): Square | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const hits = raycaster.intersectObjects([...squareMeshes, ...piecesGroup.children], true);
      if (hits.length === 0) return null;

      let obj: THREE.Object3D | null = hits[0]!.object;
      while (obj && !obj.userData.square) {
        obj = obj.parent;
      }
      return (obj?.userData.square as Square | undefined) ?? null;
    };

    const getBoardDropSquare = (clientX: number, clientY: number): Square | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      if (raycaster.ray.intersectPlane(boardPlane, planePoint)) {
        const file = Math.floor(planePoint.x + 4);
        const rank = Math.floor(4 - planePoint.z);
        if (file >= 0 && file <= 7 && rank >= 0 && rank <= 7) {
          return coordToSquare(file, rank);
        }
      }
      return getHitSquare(clientX, clientY);
    };

    const handlePointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      const sq = getHitSquare(e.clientX, e.clientY);

      if (e.button === 2) {
        rightDownSq = sq;
        return;
      }

      if (e.button === 0 && sq && canDragSquareRef.current?.(sq)) {
        const mesh = piecesGroup.children.find((child) => child.userData.square === sq) ?? null;
        if (mesh) {
          leftDownSq = sq;
          draggedPiece = mesh;
          draggedOrigin = mesh.position.clone();
          didDragPiece = false;
          controls.enabled = false;
        }
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!draggedPiece) return;
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 6) {
        didDragPiece = true;
      }
      if (!didDragPiece) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(boardPlane, planePoint)) {
        draggedPiece.position.set(
          Math.max(-3.8, Math.min(3.8, planePoint.x)),
          0.32,
          Math.max(-3.8, Math.min(3.8, planePoint.z)),
        );
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (e.button === 2) {
        const upSq = getBoardDropSquare(e.clientX, e.clientY) ?? getHitSquare(e.clientX, e.clientY);
        if (rightDownSq && upSq) {
          if (rightDownSq === upSq) {
            onRightClickSquareRef.current?.(upSq);
          } else {
            onRightArrowRef.current?.(rightDownSq, upSq);
          }
        }
        rightDownSq = null;
        return;
      }

      if (draggedPiece && draggedOrigin) {
        draggedPiece.position.copy(draggedOrigin);
        controls.enabled = true;
      }

      const wasDrag = didDragPiece;
      const fromSq = leftDownSq;
      draggedPiece = null;
      draggedOrigin = null;
      leftDownSq = null;
      didDragPiece = false;

      if (e.button !== 0) return;

      if (wasDrag && fromSq) {
        const dropSq = getBoardDropSquare(e.clientX, e.clientY);
        if (dropSq && dropSq !== fromSq) {
          onSquareDropRef.current?.(fromSq, dropSq);
          return;
        }
      }

      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 8) return;

      const clickedSq = getHitSquare(e.clientX, e.clientY);
      if (clickedSq) {
        onSquareClickRef.current(clickedSq);
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      lightWoodTex.dispose();
      darkWoodTex.dispose();
      frameWoodTex.dispose();
      filesTex.dispose();
      ranksTex.dispose();
      envTarget?.dispose();
      renderer.dispose();
      sceneRefs.current = null;
    };
  }, [performanceMode]);

  // Camera angle preset updates
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    if (cameraPreset === 'white') {
      refs.camera.position.set(0, 7.8, 7.6);
      refs.controls.target.set(0, 0, 0);
      refs.controls.enableRotate = false;
    } else if (cameraPreset === 'black') {
      refs.camera.position.set(0, 7.8, -7.6);
      refs.controls.target.set(0, 0, 0);
      refs.controls.enableRotate = false;
    } else {
      refs.camera.position.set(5.5, 7.2, 6.2);
      refs.controls.target.set(0, 0, 0);
      refs.controls.enableRotate = true;
    }
    refs.controls.update();
  }, [cameraPreset]);

  // Sync 3D pieces and highlights whenever FEN / selection / legal moves change
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;

    refs.piecesGroup.clear();
    refs.highlightsGroup.clear();

    let chess: Chess;
    try {
      chess = new Chess(fen);
    } catch {
      chess = new Chess();
    }

    const board = chess.board();
    const inCheck = chess.inCheck();
    const turn = chess.turn();

    for (let r = 0; r < 8; r++) {
      const rank = 7 - r;
      for (let file = 0; file < 8; file++) {
        const cell = board[r]?.[file];
        const sq = coordToSquare(file, rank);
        const { x, z } = squareToWorld(file, rank);

        if (cell) {
          const pieceMesh = createChessPieceMesh(
            cell.type,
            cell.color,
            cell.color === 'w' ? refs.whiteMat : refs.blackMat,
          );
          pieceMesh.position.set(x, 0, z);
          pieceMesh.userData.square = sq;
          refs.piecesGroup.add(pieceMesh);
        }

        // Highlights
        const isSelected = selectedSquare === sq;
        const isLegal = legalTargets.has(sq);
        const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
        const isPremove = premove && (premove.from === sq || premove.to === sq);
        const isMarked = markedSquares?.has(sq) ?? false;
        const isCheckedKing = inCheck && cell?.type === 'k' && cell.color === turn;

        if (isSelected || isLast || isCheckedKing || isPremove || isMarked) {
          const padColor = isCheckedKing
            ? '#EF4444'
            : isPremove
              ? '#38BDF8'
              : isMarked
                ? '#F97316'
                : isSelected
                  ? '#4ADE80'
                  : '#FACC15';
          const padOpacity = isCheckedKing
            ? 0.55
            : isPremove || isMarked || isSelected
              ? 0.45
              : 0.25;
          const pad = new THREE.Mesh(
            new THREE.PlaneGeometry(0.92, 0.92),
            new THREE.MeshBasicMaterial({
              color: padColor,
              transparent: true,
              opacity: padOpacity,
            }),
          );
          pad.rotation.x = -Math.PI / 2;
          pad.position.set(x, isMarked || isPremove ? 0.008 : 0.005, z);
          refs.highlightsGroup.add(pad);
        }

        if (isLegal) {
          const markerGeo = cell
            ? new THREE.RingGeometry(0.32, 0.43, 24)
            : new THREE.CircleGeometry(0.16, 20);
          const marker = new THREE.Mesh(
            markerGeo,
            new THREE.MeshBasicMaterial({
              color: premove ? '#38BDF8' : '#4ADE80',
              transparent: true,
              opacity: 0.85,
            }),
          );
          marker.rotation.x = -Math.PI / 2;
          marker.position.set(x, 0.01, z);
          refs.highlightsGroup.add(marker);
        }
      }
    }

    // Tactical right-click arrows
    if (arrows && arrows.length > 0) {
      for (const arrow of arrows) {
        const fromCoord = squareToCoord(arrow.from);
        const toCoord = squareToCoord(arrow.to);
        const start = squareToWorld(fromCoord.file, fromCoord.rank);
        const end = squareToWorld(toCoord.file, toCoord.rank);
        const dx = end.x - start.x;
        const dz = end.z - start.z;
        const len = Math.hypot(dx, dz);
        if (len < 0.2) continue;

        const headLen = 0.34;
        const shaftLen = Math.max(0.05, len - headLen);

        const arrowMat = new THREE.MeshBasicMaterial({
          color: '#F97316',
          transparent: true,
          opacity: 0.85,
        });

        const arrowGroup = new THREE.Group();
        arrowGroup.position.set(start.x, 0.026, start.z);
        arrowGroup.rotation.y = Math.atan2(dx, dz);

        const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, shaftLen), arrowMat);
        shaft.position.set(0, 0, shaftLen / 2);
        arrowGroup.add(shaft);

        const head = new THREE.Mesh(new THREE.ConeGeometry(0.22, headLen, 4), arrowMat);
        head.rotation.x = Math.PI / 2;
        head.scale.set(1, 1, 0.15);
        head.position.set(0, 0, len - headLen / 2);
        arrowGroup.add(head);

        refs.highlightsGroup.add(arrowGroup);
      }
    }
  }, [fen, selectedSquare, legalTargets, lastMove, premove, markedSquares, arrows, performanceMode]);

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => e.preventDefault()}
      className="h-[460px] w-full cursor-pointer overflow-hidden rounded-2xl border border-slate-700 bg-[#0f172a] select-none sm:h-[560px]"
      aria-label={t('board3dAria')}
    />
  );
}
