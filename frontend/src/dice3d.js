// Real 3D dice (Kevin, 2026-12-02, three.js approved): D4, D6, D8, D10, D12, D20, D100 as two D10s, and a coin, tumble onto the battlefield and land showing the
// rolled number on top. Loaded only when someone rolls (frontend/src/dice.js imports it), so no page gets heavier. There is no physics engine: each die moves
// on a bouncing path and turns from a random spin into the one resting place whose top face is the result, so the result is decided before it is thrown.
import * as THREE from 'three';

const D10_RING = 0.105; // half the height of the ring of a D10; its tip is ...
const D10_TIP = D10_RING * (1 + Math.cos(Math.PI / 5)) / (1 - Math.cos(Math.PI / 5)); // ... this high, so every kite face is flat
const COLORS = { 4: 0x1f8a7a, 6: 0xe9e1cf, 8: 0x6b3fa0, 10: 0x2563a8, 12: 0x2f8f46, 20: 0xb3261e, 100: 0x2563a8, coin: 0xe0b83a, other: 0x404652 };
const INK = { 6: '#1d1d1d' };
const CAMERA = [0, 22, 9]; // where the camera sits, looking at the middle of the table
const VIEW = new THREE.Vector3(...CAMERA).normalize(); // a face pointing this way faces the player square on
const VIEW_UP = new THREE.Vector3(0, CAMERA[2], -CAMERA[1]).normalize(); // the top of the screen, on that face
const FACE_TO = new THREE.Vector3(0, 1, 0).lerp(VIEW, 0.6).normalize(); // a result face points between up and the player: read first, and the die still looks solid
const FACE_UP = VIEW_UP.clone().sub(FACE_TO.clone().multiplyScalar(VIEW_UP.dot(FACE_TO))).normalize(); // (dark numbers on the light D6; white elsewhere)

// A pentagonal trapezohedron: 10 kite faces, two triangles each.
function d10Geometry() {
  const top = [0, D10_TIP, 0];
  const bottom = [0, -D10_TIP, 0];
  const ring = Array.from({ length: 10 }, (_, k) => { const a = (k * Math.PI) / 5; return [Math.cos(a), k % 2 ? -D10_RING : D10_RING, Math.sin(a)]; });
  const points = [];
  const tri = (a, b, c) => points.push(...a, ...b, ...c);
  for (let k = 0; k < 10; k += 2) { // upper kites: tip, ring k, ring k+1 (low), ring k+2
    const [u1, l, u2] = [ring[k], ring[(k + 1) % 10], ring[(k + 2) % 10]];
    tri(top, u2, l); tri(top, l, u1);
  }
  for (let k = 1; k < 10; k += 2) { // lower kites
    const [l1, u, l2] = [ring[k], ring[(k + 1) % 10], ring[(k + 2) % 10]];
    tri(bottom, l1, u); tri(bottom, u, l2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function bodyGeometry(sides) {
  if (sides === 4) return new THREE.TetrahedronGeometry(1.15);
  if (sides === 6) return new THREE.BoxGeometry(1.3, 1.3, 1.3).toNonIndexed();
  if (sides === 8) return new THREE.OctahedronGeometry(1.05);
  if (sides === 10) return d10Geometry();
  if (sides === 12) return new THREE.DodecahedronGeometry(1.05);
  return new THREE.IcosahedronGeometry(1.08);
}

// The flat faces of a body: { normal, centre, corners } for each, found by putting together the triangles that face the same way.
function facesOf(geometry) {
  const position = geometry.getAttribute('position');
  const faces = [];
  const a = new THREE.Vector3(); const b = new THREE.Vector3(); const c = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i); b.fromBufferAttribute(position, i + 1); c.fromBufferAttribute(position, i + 2);
    const normal = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
    let face = faces.find((f) => f.normal.dot(normal) > 0.999);
    if (!face) { face = { normal, corners: [] }; faces.push(face); }
    for (const v of [a, b, c]) if (!face.corners.some((w) => w.distanceTo(v) < 1e-4)) face.corners.push(v.clone());
  }
  for (const face of faces) face.centre = face.corners.reduce((sum, v) => sum.add(v), new THREE.Vector3()).divideScalar(face.corners.length);
  return faces;
}

const textures = new Map();
function numberTexture(text, ink) {
  const key = `${text}|${ink}`;
  if (textures.has(key)) return textures.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 128;
  const g = canvas.getContext('2d');
  g.font = `800 ${text.length > 2 ? 56 : 76}px system-ui, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = ink;
  g.fillText(text, 64, 68);
  if (text === '6' || text === '9') g.fillRect(40, 108, 48, 7); // (the line under a 6 or a 9)
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  textures.set(key, texture);
  return texture;
}

// A number lying on a face: a small square just outside it, turned so its top points along `up`.
function label(text, ink, centre, normal, up, size) {
  const material = new THREE.MeshBasicMaterial({ map: numberTexture(text, ink), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), material);
  const z = normal.clone().normalize();
  const y = up.clone().sub(z.clone().multiplyScalar(up.dot(z))).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  mesh.position.copy(centre).addScaledVector(z, 0.012);
  return mesh;
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const shuffled = (list) => { const copy = [...list]; for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; } return copy; };
const any = (v) => (Math.abs(v.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0));

// One die: { group, rest } where rest is the turn that leaves `shown` on top, with its number reading upright.
function makeDie(shape, shown, all) {
  const group = new THREE.Group();
  const sides = shape === 'coin' ? 2 : shape;
  const color = COLORS[shape] ?? COLORS.other;
  const ink = INK[shape] ?? '#ffffff';
  const material = new THREE.MeshStandardMaterial({ color, roughness: shape === 'coin' ? 0.3 : 0.42, metalness: shape === 'coin' ? 0.25 : 0.08, flatShading: true });
  if (shape === 'coin') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.16, 48), material);
    body.castShadow = true;
    group.add(body);
    const faceUp = new THREE.Vector3(0, 1, 0);
    group.add(label('H', '#3b2c05', new THREE.Vector3(0, 0.081, 0), faceUp, new THREE.Vector3(0, 0, -1), 1.3));
    group.add(label('T', '#3b2c05', new THREE.Vector3(0, -0.081, 0), new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), 1.3)); // (its top points the other way: it is read after the coin turns over)
    const tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0).lerp(VIEW, 0.5).normalize()); // (tipped a little toward the player)
    const rest = shown === 'H' ? tilt : tilt.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI));
    return { group, rest };
  }
  const geometry = bodyGeometry(sides);
  const body = new THREE.Mesh(geometry, material);
  body.castShadow = true;
  group.add(body);
  const faces = facesOf(geometry);
  if (sides === 4) { // a D4 is read at its top corner: each face carries the numbers of its three corners, and it lands on the face opposite the result
    const corners = [];
    for (const face of faces) for (const v of face.corners) if (!corners.some((w) => w.distanceTo(v) < 1e-4)) corners.push(v.clone());
    const values = shuffled(all.filter((v) => v !== shown)).slice(0, 3);
    const valueOf = new Map(corners.map((v, k) => [k, k === 0 ? shown : values[k - 1]]));
    for (const face of faces) for (const v of face.corners) {
      const k = corners.findIndex((w) => w.distanceTo(v) < 1e-4);
      group.add(label(String(valueOf.get(k)), ink, face.centre.clone().lerp(v, 0.5), face.normal, v.clone().sub(face.centre), 0.58));
    }
    const down = faces.find((face) => !face.corners.some((v) => v.distanceTo(corners[0]) < 1e-4));
    const rest = new THREE.Quaternion().setFromUnitVectors(down.normal.clone(), new THREE.Vector3(0, -1, 0));
    return { group, rest };
  }
  const size = { 6: 0.78, 8: 0.6, 10: 0.5, 12: 0.55, 20: 0.42 }[sides] ?? 0.42;
  const values = shuffled(all.filter((v) => v !== shown));
  const up = faces.map((face) => any(face.normal).clone().sub(face.normal.clone().multiplyScalar(any(face.normal).dot(face.normal))).normalize());
  const resultFace = Math.floor(Math.random() * faces.length);
  faces.forEach((face, k) => {
    const text = k === resultFace ? shown : values[(k < resultFace ? k : k - 1) % values.length];
    // (a D10's number sits toward the wide end of its kite)
    const centre = sides === 10 ? face.centre.clone().lerp(face.corners.reduce((far, v) => (Math.abs(v.y) < Math.abs(far.y) ? far : v)), -0.18) : face.centre;
    group.add(label(String(text), ink, centre, face.normal, up[k], size));
  });
  const face = faces[resultFace];
  // the result face turned to the player (not straight up: the face most turned to the camera is the one read) ...
  const lay = new THREE.Quaternion().setFromUnitVectors(face.normal.clone(), FACE_TO);
  const readUp = up[resultFace].clone().applyQuaternion(lay);
  const angle = Math.atan2(new THREE.Vector3().crossVectors(readUp, FACE_UP).dot(FACE_TO), readUp.dot(FACE_UP));
  const spin = new THREE.Quaternion().setFromAxisAngle(FACE_TO, angle); // ... and its number upright
  return { group, rest: spin.multiply(lay) };
}

// What each die shows: [{ shape, shown, all }] for a roll from shared/dice.mjs.
function diceFor(roll) {
  if (roll.coin) return roll.results.map((r) => ({ shape: 'coin', shown: r === 'heads' ? 'H' : 'T', all: ['H', 'T'] }));
  const range = (n, from = 1) => Array.from({ length: n }, (_, k) => k + from);
  if (roll.sides === 100) return roll.results.flatMap((r) => {
    const tens = Math.floor((r % 100) / 10) * 10;
    return [{ shape: 10, shown: String(tens).padStart(2, '0'), all: range(10, 0).map((k) => String(k * 10).padStart(2, '0')) }, { shape: 10, shown: String(r % 10), all: range(10, 0).map(String) }];
  });
  const shape = [4, 6, 8, 10, 12, 20].includes(roll.sides) ? roll.sides : 20; // (a custom die is drawn as a D20 with its own numbers)
  const all = range(roll.sides);
  return roll.results.map((r) => ({ shape, shown: String(r), all: (all.length > 20 ? [r, ...shuffled(all.filter((v) => v !== r)).slice(0, 19)] : all).map(String) }));
}

// Throws the dice onto the screen box `box` (the battlefield) and resolves once they have landed; they fade a little later.
export function throwDice(roll, box) {
  const canvas = document.createElement('canvas');
  canvas.className = 'dice-canvas';
  Object.assign(canvas.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  document.body.append(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(box.width, box.height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, box.width / box.height, 0.1, 200);
  camera.position.set(...CAMERA);
  camera.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x303040, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-6, 14, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 });
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.35 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const dice = diceFor(roll);
  const gap = 2.7;
  const thrown = dice.map((die, k) => {
    const { group, rest } = makeDie(die.shape, die.shown, die.all);
    const rows = Math.ceil(dice.length / 5); const row = Math.floor(k / 5); const inRow = Math.min(5, dice.length - row * 5); // (five to a row)
    const end = new THREE.Vector3((k % 5 - (inRow - 1) / 2) * gap, die.shape === 'coin' ? 0.08 : 1, (row - (rows - 1) / 2) * gap);
    const from = new THREE.Vector3(end.x + pick([-1, 1]) * (6 + Math.random() * 4), 5, 6 + Math.random() * 3);
    const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    const spins = die.shape === 'coin' ? 6 : 3 + Math.random() * 2;
    scene.add(group);
    return { group, rest, end, from, axis, spins, delay: k * 70, coin: die.shape === 'coin' };
  });
  const DURATION = 1350;
  const start = performance.now();
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const turn = new THREE.Quaternion();
  return new Promise((resolve) => {
    let landed = false;
    const frame = (now) => {
      let all = true;
      for (const die of thrown) {
        const t = Math.min(1, Math.max(0, (now - start - die.delay) / DURATION));
        if (t < 1) all = false;
        const e = ease(t);
        die.group.position.lerpVectors(die.from, die.end, e);
        const bounce = Math.abs(Math.cos(t * Math.PI * 2.6)) * Math.pow(1 - t, 2) * 3.2; // (three shrinking hops)
        die.group.position.y = die.end.y + bounce + (1 - e) * 2;
        turn.setFromAxisAngle(die.axis, (1 - e) * die.spins * Math.PI * 2);
        die.group.quaternion.copy(turn).multiply(die.rest);
      }
      renderer.render(scene, camera);
      if (all && !landed) { landed = true; resolve(); setTimeout(() => fade(), 2600); return; }
      if (!landed) requestAnimationFrame(frame);
    };
    const fade = () => {
      canvas.classList.add('fading');
      setTimeout(() => {
        scene.traverse((node) => { node.geometry?.dispose(); node.material?.dispose(); });
        renderer.dispose();
        canvas.remove();
      }, 450);
    };
    requestAnimationFrame(frame);
  });
}
