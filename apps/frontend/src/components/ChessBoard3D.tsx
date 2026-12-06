import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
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
 * Generates a procedural walnut/teak wood-grain CanvasTexture for the 3D dark-side pieces.
 */
function createWoodGrainTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Rich warm walnut base so wood pieces contrast cleanly on both black and white squares
    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, '#7C4820');
    grad.addColorStop(0.35, '#9A5E2E');
    grad.addColorStop(0.7, '#6F3E19');
    grad.addColorStop(1, '#8D5326');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Longitudinal wavy wood grain fibers
    for (let x = 0; x < size; x += 3) {
      const shade = Math.sin(x * 0.14) * 18 + Math.cos(x * 0.05) * 12;
      const r = Math.max(40, Math.min(185, 118 + shade));
      const g = Math.max(20, Math.min(125, 68 + shade * 0.65));
      const b = Math.max(10, Math.min(75, 32 + shade * 0.35));
      ctx.strokeStyle = `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, 0.45)`;
      ctx.lineWidth = 1.2 + ((x * 7) % 3) * 0.5;
      ctx.beginPath();
      for (let y = 0; y <= size; y += 8) {
        const wave = Math.sin(y * 0.045 + x * 0.09) * 3.5;
        if (y === 0) ctx.moveTo(x + wave, y);
        else ctx.lineTo(x + wave, y);
      }
      ctx.stroke();
    }

    // Subtle wood knot rings for clear carved-wood character
    const knots = [
      { cx: 74, cy: 96, rx: 14, ry: 26 },
      { cx: 186, cy: 174, rx: 11, ry: 22 },
    ];
    for (const knot of knots) {
      for (let ring = 1; ring <= 4; ring++) {
        ctx.strokeStyle = `rgba(62, 31, 12, ${0.42 - ring * 0.07})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(knot.cx, knot.cy, ring * (knot.rx / 4), ring * (knot.ry / 4), 0.12, 0, Math.PI * 2);
        ctx.stroke();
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
    whiteMat: THREE.MeshStandardMaterial;
    blackMat: THREE.MeshStandardMaterial;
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
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0F1115');

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.set(0, 7.8, 7.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.target.set(0, 0, 0);
    controls.minDistance = 5.5;
    controls.maxDistance = 15;
    controls.maxPolarAngle = Math.PI * 0.46;

    // Studio Lighting (neutral studio light so B&W squares and carved wood grain read clearly)
    const ambient = new THREE.AmbientLight('#f5f5f4', 0.8);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight('#ffffff', 1.45);
    keyLight.position.set(5, 11, 6);
    keyLight.castShadow = !performanceMode;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#fffbeb', 0.4);
    fillLight.position.set(-6, 5, -6);
    scene.add(fillLight);

    // Outer matte black board frame
    const frameGeo = new THREE.BoxGeometry(8.7, 0.36, 8.7);
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#0B0C0F',
      roughness: 0.45,
      metalness: 0.12,
    });
    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    frameMesh.position.y = -0.22;
    frameMesh.receiveShadow = true;
    scene.add(frameMesh);

    // 64 Black & White Squares (3D mode only)
    const sqGeo = new THREE.BoxGeometry(1, 0.08, 1);
    const lightSqMat = new THREE.MeshStandardMaterial({
      color: '#F5F6F8',
      roughness: 0.38,
      metalness: 0.04,
    });
    const darkSqMat = new THREE.MeshStandardMaterial({
      color: '#14161A',
      roughness: 0.48,
      metalness: 0.08,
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

    const woodTex = createWoodGrainTexture();

    const whiteMat = new THREE.MeshStandardMaterial({
      color: '#F4F5F7',
      roughness: 0.25,
      metalness: 0.08,
    });
    const blackMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      bumpMap: woodTex,
      bumpScale: 0.015,
      roughness: 0.62,
      metalness: 0.04,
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
      woodTex.dispose();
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
      className="h-[460px] w-full cursor-pointer overflow-hidden rounded-2xl border border-zinc-800 bg-[#0F1115] select-none sm:h-[560px]"
      aria-label={t('board3dAria')}
    />
  );
}
