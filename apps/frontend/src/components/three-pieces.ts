import * as THREE from 'three';

type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

function latheFromProfile(points: Array<[number, number]>, segments = 24): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  );
}

/**
 * Builds a procedural Staunton-style 3D chess piece Group for a given piece type and color.
 */
export function createChessPieceMesh(
  type: PieceType,
  color: 'w' | 'b',
  material: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();

  const addLathe = (pts: Array<[number, number]>) => {
    const mesh = new THREE.Mesh(latheFromProfile(pts), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  if (type === 'p') {
    addLathe([
      [0.0, 0.0],
      [0.32, 0.0],
      [0.32, 0.08],
      [0.25, 0.14],
      [0.14, 0.32],
      [0.11, 0.56],
      [0.19, 0.62],
      [0.1, 0.66],
      [0.0, 0.66],
    ]);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 16), material);
    head.position.y = 0.78;
    head.castShadow = true;
    group.add(head);
    return group;
  }

  if (type === 'r') {
    addLathe([
      [0.0, 0.0],
      [0.35, 0.0],
      [0.35, 0.09],
      [0.27, 0.16],
      [0.19, 0.36],
      [0.18, 0.74],
      [0.26, 0.82],
      [0.26, 0.96],
      [0.18, 0.96],
      [0.18, 0.88],
      [0.0, 0.88],
    ]);
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.08), material);
      merlon.position.set(Math.cos(angle) * 0.21, 1.0, Math.sin(angle) * 0.21);
      merlon.rotation.y = -angle;
      merlon.castShadow = true;
      group.add(merlon);
    }
    return group;
  }

  if (type === 'n') {
    addLathe([
      [0.0, 0.0],
      [0.35, 0.0],
      [0.35, 0.09],
      [0.27, 0.16],
      [0.2, 0.28],
      [0.0, 0.28],
    ]);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.45, 16), material);
    neck.position.set(0, 0.48, 0.02);
    neck.rotation.x = 0.25;
    neck.castShadow = true;
    group.add(neck);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.42), material);
    head.position.set(0, 0.75, color === 'w' ? -0.06 : 0.06);
    head.rotation.x = color === 'w' ? 0.3 : -0.3;
    head.castShadow = true;
    group.add(head);

    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 8), material);
    earL.position.set(-0.06, 0.91, color === 'w' ? 0.02 : -0.02);
    const earR = earL.clone();
    earR.position.x = 0.06;
    group.add(earL, earR);
    return group;
  }

  if (type === 'b') {
    addLathe([
      [0.0, 0.0],
      [0.34, 0.0],
      [0.34, 0.09],
      [0.26, 0.16],
      [0.14, 0.4],
      [0.11, 0.72],
      [0.2, 0.78],
      [0.12, 0.84],
      [0.0, 0.84],
    ]);
    const mitre = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 16), material);
    mitre.scale.set(0.95, 1.45, 0.95);
    mitre.position.y = 0.98;
    mitre.castShadow = true;
    group.add(mitre);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), material);
    finial.position.y = 1.24;
    group.add(finial);
    return group;
  }

  if (type === 'q') {
    addLathe([
      [0.0, 0.0],
      [0.37, 0.0],
      [0.37, 0.1],
      [0.28, 0.18],
      [0.15, 0.48],
      [0.12, 0.88],
      [0.24, 1.02],
      [0.19, 1.08],
      [0.0, 1.08],
    ]);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), material);
    dome.position.y = 1.13;
    dome.castShadow = true;
    group.add(dome);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), material);
    tip.position.y = 1.31;
    group.add(tip);
    return group;
  }

  // King ('k')
  addLathe([
    [0.0, 0.0],
    [0.38, 0.0],
    [0.38, 0.1],
    [0.29, 0.18],
    [0.16, 0.5],
    [0.13, 0.94],
    [0.25, 1.08],
    [0.21, 1.15],
    [0.0, 1.15],
  ]);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.07), material);
  crossV.position.y = 1.28;
  crossV.castShadow = true;
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.065, 0.07), material);
  crossH.position.y = 1.31;
  crossH.castShadow = true;
  group.add(crossV, crossH);
  return group;
}
