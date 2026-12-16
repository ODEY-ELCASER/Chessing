import * as THREE from 'three';

type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

const FELT_MAT = new THREE.MeshStandardMaterial({
  color: '#14532d',
  roughness: 0.95,
  metalness: 0.0,
});

/**
 * Generates a smooth, high-resolution LatheGeometry using Catmull-Rom spline interpolation
 * so turned Staunton silhouettes have realistic curves instead of sharp polygon edges.
 */
function smoothLathe(
  points: Array<[number, number]>,
  segments = 44,
  subdivisions = 48,
): THREE.LatheGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const curve = new THREE.SplineCurve(vecs);
  const sampled = curve.getPoints(subdivisions);
  const geo = new THREE.LatheGeometry(sampled, segments);
  geo.computeVertexNormals();
  return geo;
}

function addFeltBase(group: THREE.Group, radius: number): void {
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.96, radius * 0.96, 0.012, 32),
    FELT_MAT,
  );
  pad.position.y = 0.006;
  pad.receiveShadow = true;
  group.add(pad);
}

/**
 * Builds a realistic sculpted Staunton-style 3D chess piece Group.
 */
export function createChessPieceMesh(
  type: PieceType,
  color: 'w' | 'b',
  material: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();

  const addPart = (geo: THREE.BufferGeometry) => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  if (type === 'p') {
    addFeltBase(group, 0.31);
    addPart(
      smoothLathe([
        [0.0, 0.012],
        [0.31, 0.012],
        [0.31, 0.055],
        [0.27, 0.095],
        [0.28, 0.125],
        [0.22, 0.165],
        [0.145, 0.28],
        [0.105, 0.44],
        [0.09, 0.56],
        [0.165, 0.6],
        [0.16, 0.635],
        [0.095, 0.66],
        [0.0, 0.66],
      ]),
    );
    const head = addPart(new THREE.SphereGeometry(0.165, 32, 24));
    head.position.y = 0.79;
    return group;
  }

  if (type === 'r') {
    addFeltBase(group, 0.34);
    addPart(
      smoothLathe([
        [0.0, 0.012],
        [0.34, 0.012],
        [0.34, 0.06],
        [0.295, 0.105],
        [0.305, 0.135],
        [0.24, 0.18],
        [0.195, 0.34],
        [0.175, 0.58],
        [0.185, 0.73],
        [0.255, 0.79],
        [0.265, 0.94],
        [0.2, 0.94],
        [0.185, 0.85],
        [0.0, 0.85],
      ]),
    );
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const merlon = addPart(new THREE.BoxGeometry(0.105, 0.11, 0.075));
      merlon.position.set(Math.cos(angle) * 0.222, 0.985, Math.sin(angle) * 0.222);
      merlon.rotation.y = -angle;
    }
    return group;
  }

  if (type === 'n') {
    addFeltBase(group, 0.34);
    // Turned Staunton base pedestal
    addPart(
      smoothLathe([
        [0.0, 0.012],
        [0.34, 0.012],
        [0.34, 0.06],
        [0.295, 0.105],
        [0.305, 0.135],
        [0.24, 0.18],
        [0.21, 0.27],
        [0.0, 0.27],
      ]),
    );

    // Sculpted horse profile in XY plane (facing +X, then rotated to face opponent)
    const horseShape = new THREE.Shape();
    horseShape.moveTo(-0.15, 0.25);
    horseShape.bezierCurveTo(-0.22, 0.42, -0.21, 0.68, -0.1, 0.88); // arched mane back
    horseShape.bezierCurveTo(-0.06, 0.96, -0.02, 1.05, 0.03, 1.09); // ear tip
    horseShape.lineTo(0.08, 0.98); // forehead notch
    horseShape.bezierCurveTo(0.16, 0.96, 0.26, 0.86, 0.32, 0.74); // bridge of nose
    horseShape.bezierCurveTo(0.35, 0.69, 0.32, 0.63, 0.26, 0.62); // muzzle / nostrils
    horseShape.bezierCurveTo(0.21, 0.61, 0.15, 0.64, 0.1, 0.66); // jaw / mouth
    horseShape.bezierCurveTo(0.16, 0.56, 0.19, 0.41, 0.16, 0.25); // chest
    horseShape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(horseShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 5,
      curveSegments: 20,
    });
    extrudeGeo.translate(0, 0, -0.08);
    extrudeGeo.computeVertexNormals();

    const horseMesh = addPart(extrudeGeo);
    // White faces -Z (+Math.PI/2), Black faces +Z (-Math.PI/2)
    horseMesh.rotation.y = color === 'w' ? Math.PI / 2 : -Math.PI / 2;
    return group;
  }

  if (type === 'b') {
    addFeltBase(group, 0.33);
    addPart(
      smoothLathe([
        [0.0, 0.012],
        [0.33, 0.012],
        [0.33, 0.06],
        [0.285, 0.105],
        [0.295, 0.135],
        [0.23, 0.18],
        [0.145, 0.36],
        [0.11, 0.64],
        [0.19, 0.7],
        [0.185, 0.735],
        [0.115, 0.76],
        [0.0, 0.76],
      ]),
    );
    // Teardrop mitre
    addPart(
      smoothLathe([
        [0.0, 0.75],
        [0.125, 0.77],
        [0.175, 0.9],
        [0.15, 1.04],
        [0.075, 1.15],
        [0.0, 1.19],
      ]),
    );
    const finial = addPart(new THREE.SphereGeometry(0.055, 20, 16));
    finial.position.y = 1.23;
    return group;
  }

  if (type === 'q') {
    addFeltBase(group, 0.36);
    addPart(
      smoothLathe([
        [0.0, 0.012],
        [0.36, 0.012],
        [0.36, 0.065],
        [0.31, 0.115],
        [0.32, 0.145],
        [0.245, 0.195],
        [0.155, 0.42],
        [0.12, 0.76],
        [0.205, 0.84],
        [0.195, 0.875],
        [0.145, 0.91],
        [0.235, 1.05],
        [0.175, 1.08],
        [0.0, 1.08],
      ]),
    );
    // Coronet pearls
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const pearl = addPart(new THREE.SphereGeometry(0.042, 14, 12));
      pearl.position.set(Math.cos(angle) * 0.215, 1.1, Math.sin(angle) * 0.215);
    }
    const dome = addPart(new THREE.SphereGeometry(0.155, 24, 18));
    dome.scale.set(1, 0.82, 1);
    dome.position.y = 1.13;
    const tip = addPart(new THREE.SphereGeometry(0.055, 18, 14));
    tip.position.y = 1.29;
    return group;
  }

  // King ('k')
  addFeltBase(group, 0.37);
  addPart(
    smoothLathe([
      [0.0, 0.012],
      [0.37, 0.012],
      [0.37, 0.065],
      [0.32, 0.115],
      [0.33, 0.15],
      [0.255, 0.2],
      [0.165, 0.45],
      [0.13, 0.82],
      [0.215, 0.9],
      [0.205, 0.935],
      [0.155, 0.97],
      [0.245, 1.12],
      [0.195, 1.16],
      [0.0, 1.16],
    ]),
  );
  const crownDome = addPart(new THREE.SphereGeometry(0.165, 24, 18));
  crownDome.scale.set(1, 0.65, 1);
  crownDome.position.y = 1.18;

  // Sculpted cross finial
  const crossV = addPart(new THREE.BoxGeometry(0.065, 0.24, 0.065));
  crossV.position.y = 1.38;
  const crossH = addPart(new THREE.BoxGeometry(0.18, 0.065, 0.065));
  crossH.position.y = 1.41;

  return group;
}
