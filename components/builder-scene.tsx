'use client';

import { useEffect, useRef, useState } from 'react';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { BuilderPart, Slot } from '@/lib/builder';

export type CameraView = 'studio' | 'side' | 'front' | 'top';
const views: Record<CameraView, readonly [number, number, number]> = {
  studio: [7, 4, 9], side: [0, 0, 11], front: [11, .6, .01], top: [0, 11, .05],
};

function release(group: T.Object3D) {
  group.traverse(object => {
    if (!(object instanceof T.Mesh)) return;
    object.geometry.dispose();
    object.material.dispose();
  });
}

function block(parent: T.Group, size: [number, number, number], at: [number, number, number], color: string, metalness = .4, opacity = 1) {
  const mesh = new T.Mesh(new T.BoxGeometry(...size), new T.MeshStandardMaterial({
    color, metalness, roughness: .48, transparent: opacity < 1, opacity, depthWrite: opacity === 1,
  }));
  mesh.position.set(...at);
  parent.add(mesh);
  return mesh;
}

function fan(parent: T.Group, size: number, x: number, y: number, z: number, color: string) {
  const housing = new T.Group();
  housing.position.set(x, y, z);
  parent.add(housing);
  const ring = new T.Mesh(new T.TorusGeometry(size, .037, 8, 36), new T.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: .65, roughness: .4,
  }));
  housing.add(ring);
  const rotor = new T.Group();
  housing.add(rotor);
  const hub = new T.Mesh(new T.CylinderGeometry(size * .27, size * .27, .05, 18), new T.MeshStandardMaterial({ color: '#222a3c' }));
  hub.rotation.x = Math.PI / 2;
  rotor.add(hub);
  for (let i = 0; i < 7; i++) {
    const blade = new T.Group();
    blade.rotation.z = i * Math.PI * 2 / 7;
    rotor.add(blade);
    block(blade, [size * .3, size * .61, .025], [0, size * .47, 0], '#404b65').rotation.z = -.37;
  }
  return { housing, rotor };
}

function makeModel(parts: BuilderPart[], accent: string, glass: boolean) {
  const root = new T.Group();
  const rotors: T.Group[] = [];
  const units: { slot: Slot; mesh: T.Group; home: T.Vector3; offset: T.Vector3 }[] = [];
  const bySlot = new Map(parts.map(p => [p.category, p]));
  const shell = bySlot.get('Boîtier');
  const compact = !!shell?.specs.length && shell.specs.length <= 280;
  const edge = compact ? 1.79 : 2.15;
  const frame = shell?.tone ?? '#30384a';
  const unit = (slot: Slot, home: [number, number, number], offset: [number, number, number]) => {
    const mesh = new T.Group();
    mesh.position.set(...home);
    root.add(mesh);
    units.push({ slot, mesh, home: mesh.position.clone(), offset: new T.Vector3(...offset) });
    return mesh;
  };

  if (shell) {
    const caseMesh = unit('Boîtier', [0, 0, 0], [0, 0, 0]);
    block(caseMesh, [edge * 2, 4.64, .1], [0, 0, -.99], '#171d2c');
    for (const y of [-2.32, 2.32]) {
      block(caseMesh, [edge * 2 + .12, .14, 2.05], [0, y, 0], frame);
      for (const x of [-edge, edge]) block(caseMesh, [.23, .15, .55], [x * .79, y < 0 ? -2.43 : y, .35], frame);
    }
    for (const x of [-edge, edge]) {
      for (const z of [-.97, .97]) block(caseMesh, [.12, 4.6, .11], [x, 0, z], frame);
    }
    block(caseMesh, [.13, 4.49, 1.92], [edge, 0, 0], frame, .24, .26);
    block(caseMesh, [edge * 2 - .15, .72, 1.87], [0, -1.88, 0], '#1d2434');
    if (glass) block(caseMesh, [edge * 2 - .12, 4.48, .035], [0, 0, .99], '#8aa5e2', .1, .17);
    const count = shell.fans ?? 2;
    for (let i = 0; i < count; i++) {
      const { housing, rotor } = fan(caseMesh, .55, edge - .09, 1.41 - i * 1.24, 0, accent);
      housing.rotation.y = Math.PI / 2;
      rotors.push(rotor);
    }
    rotors.push(fan(caseMesh, .42, -edge + .17, 1.45, .05, accent).rotor);
  }

  if (bySlot.has('Carte mère')) {
    const board = unit('Carte mère', [-.54, .58, -.78], [-.8, .35, -.26]);
    block(board, [2.65, 2.68, .09], [0, 0, 0], '#293249');
    block(board, [.45, .9, .18], [-.99, .66, .11], '#65738d');
    block(board, [.85, .58, .12], [.56, -.8, .1], '#566681');
    for (let i = 0; i < 7; i++) {
      block(board, [1.32, .017, .014], [.2, -.55 + i * .15, .052], '#52647a');
      block(board, [.08, .08, .07], [-.66 + i * .19, 1.07, .08], '#9ba6bc');
    }
    block(board, [1.69, .084, .1], [-.19, -.77, .086], '#b0b9cc');
  }

  if (bySlot.has('CPU')) {
    const cpu = unit('CPU', [-.73, 1.04, -.63], [0, .42, .78]);
    block(cpu, [.62, .62, .11], [0, 0, 0], '#aeb8c9');
    block(cpu, [.45, .45, .026], [0, 0, .068], '#71819c');
  }

  if (bySlot.has('Refroidissement')) {
    const cooler = unit('Refroidissement', [-.73, 1.04, -.36], [-.7, .85, 1.16]);
    const depth = (bySlot.get('Refroidissement')?.specs.height ?? 130) < 100 ? .24 : .54;
    for (let i = 0; i < 9; i++) block(cooler, [.82, .82, .025], [0, 0, i * depth / 9], '#66748d');
    rotors.push(fan(cooler, .31, 0, 0, depth + .045, accent).rotor);
  }

  if (bySlot.has('RAM')) {
    const ram = unit('RAM', [.4, .94, -.61], [.85, .65, .9]);
    for (const x of [-.12, .12]) {
      block(ram, [.157, 1.38, .23], [x, 0, 0], '#38435a');
      block(ram, [.13, 1.32, .037], [x, 0, .134], accent);
    }
  }

  if (bySlot.has('Stockage')) {
    const drive = unit('Stockage', [-.49, -.44, -.61], [.75, -.15, 1.16]);
    block(drive, [.94, .24, .075], [0, 0, 0], '#5d6e8f');
    block(drive, [.51, .11, .025], [0, 0, .042], '#c3cbe2');
  }

  const gpuPart = bySlot.get('GPU');
  if (gpuPart) {
    const length = Math.min(3.55, (gpuPart.specs.length || 250) / 100);
    const count = gpuPart.fans ?? (length >= 2.8 ? 3 : 2);
    const gpu = unit('GPU', [length / 2 - 1.66, -.83, .32], [.53, -.3, 1.92]);
    block(gpu, [length, .64, .73], [0, 0, 0], '#242d41');
    block(gpu, [length - .05, .075, .77], [0, .32, .016], gpuPart.tone ?? '#9ba9c3');
    const size = Math.min(.24, length / (count * 3));
    for (let i = 0; i < count; i++) {
      rotors.push(fan(gpu, size, length * ((i + .5) / count - .5), 0, .386, gpuPart.tone ?? accent).rotor);
    }
    block(gpu, [.075, .75, .9], [-length / 2, 0, -.015], '#8290a8');
  }

  if (bySlot.has('Alimentation')) {
    const psu = unit('Alimentation', [-1.22, -1.9, .14], [-1.05, -.28, 1.1]);
    block(psu, [1.08, .64, 1.16], [0, 0, 0], '#3c4964');
    rotors.push(fan(psu, .235, 0, 0, .599, '#697a9e').rotor);
  }

  return { root, rotors, units };
}

type Model = ReturnType<typeof makeModel>;
type Stage = {
  scene: T.Scene;
  controls: OrbitControls;
  camera: T.PerspectiveCamera;
  model?: Model;
  targetCamera?: T.Vector3;
  active?: Slot;
  exploded: boolean;
  spin: boolean;
  animateSlot?: Slot;
  changed: number;
  selected?: Slot;
  previous?: BuilderPart[];
  invalidate: () => void;
};

export default function BuilderScene({ parts, selected, view, viewRevision, exploded, glass, spin, accent }: {
  parts: BuilderPart[]; selected: Slot; view: CameraView; viewRevision: number;
  exploded: boolean; glass: boolean; spin: boolean; accent: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      const id = requestAnimationFrame(() => setUnavailable(true));
      return () => cancelAnimationFrame(id);
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setClearColor(0, 0);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.35;
    element.appendChild(renderer.domElement);
    const scene = new T.Scene();
    scene.add(new T.HemisphereLight('#d9e8ff', '#555074', 2.1));
    const key = new T.DirectionalLight('#e7efff', 3);
    key.position.set(1, 7, 6);
    scene.add(key);
    const rim = new T.DirectionalLight('#a488ff', 2.4);
    rim.position.set(0, 4, -5);
    scene.add(rim);
    const floor = new T.GridHelper(25, 30, '#38476e', '#233050');
    floor.position.y = -2.52;
    (floor.material as T.Material).transparent = true;
    (floor.material as T.Material).opacity = .49;
    scene.add(floor);
    const camera = new T.PerspectiveCamera(36, 1, .1, 65);
    camera.position.set(...views.studio);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 5.7;
    controls.maxDistance = 22;
    controls.autoRotateSpeed = .85;
    controls.maxPolarAngle = Math.PI - .06;
    controls.target.set(.05, .06, 0);
    controls.update();
    let animation = 0;
    let last = 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const current: Stage = { scene, controls, camera, exploded: false, spin: false, changed: 0, invalidate };
    stage.current = current;

    function invalidate() {
      if (!animation) animation = requestAnimationFrame(draw);
    }
    function draw(time: number) {
      animation = 0;
      const delta = Math.min(.05, (time - last) / 1000);
      last = time;
      const weight = reduced.matches ? 1 : 1 - Math.exp(-delta * 9);
      let moving = false;
      if (current.targetCamera) {
        camera.position.lerp(current.targetCamera, weight);
        moving = camera.position.distanceTo(current.targetCamera) > .025;
        if (!moving) {
          camera.position.copy(current.targetCamera);
          current.targetCamera = undefined;
        }
      }
      const elapsed = Math.max(0, (time - current.changed) / 600);
      const entry = reduced.matches ? 0 : (1 - Math.min(1, elapsed)) ** 3;
      for (const unit of current.model?.units ?? []) {
        const destination = unit.home.clone();
        if (current.exploded) destination.add(unit.offset);
        if (current.animateSlot === unit.slot) destination.z += entry * 2.2;
        unit.mesh.position.lerp(destination, weight);
        if (unit.mesh.position.distanceTo(destination) > .012) moving = true;
      }
      if (current.spin && !reduced.matches) {
        for (const rotor of current.model?.rotors ?? []) rotor.rotation.z -= delta * 7;
      }
      controls.autoRotate = current.spin && !reduced.matches && !current.targetCamera;
      const orbiting = controls.update(delta);
      renderer.render(scene, camera);
      if (moving || orbiting || entry > 0) invalidate();
    }
    const stopTransition = () => { current.targetCamera = undefined; };
    controls.addEventListener('start', stopTransition);
    controls.addEventListener('change', invalidate);
    const resize = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = element;
      if (!clientWidth || !clientHeight) return;
      renderer.setSize(clientWidth, clientHeight);
      camera.aspect = clientWidth / clientHeight;
      camera.fov = camera.aspect < 1 ? 46 : 36;
      camera.updateProjectionMatrix();
      invalidate();
    });
    resize.observe(element);
    const contextLost = (event: Event) => { event.preventDefault(); setUnavailable(true); };
    const contextRestored = () => { setUnavailable(false); invalidate(); };
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    renderer.domElement.addEventListener('webglcontextrestored', contextRestored);
    return () => {
      cancelAnimationFrame(animation);
      resize.disconnect();
      controls.dispose();
      if (current.model) release(current.model.root);
      floor.geometry.dispose();
      (floor.material as T.Material).dispose();
      renderer.domElement.removeEventListener('webglcontextlost', contextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', contextRestored);
      renderer.dispose();
      renderer.domElement.remove();
      stage.current = null;
    };
  }, []);

  useEffect(() => {
    const current = stage.current;
    if (!current) return;
    if (current.model) {
      current.scene.remove(current.model.root);
      release(current.model.root);
    }
    const ids = new Set(current.previous?.map(part => part.id));
    current.animateSlot = current.previous && parts.find(part => !ids.has(part.id))?.category;
    current.changed = current.animateSlot ? performance.now() : 0;
    current.previous = parts;
    current.model = makeModel(parts, accent, glass);
    current.scene.add(current.model.root);
    current.invalidate();
  }, [parts, accent, glass]);

  useEffect(() => {
    const current = stage.current;
    if (!current) return;
    current.exploded = exploded;
    current.spin = spin;
    current.invalidate();
  }, [exploded, spin]);

  useEffect(() => {
    const current = stage.current;
    if (!current) return;
    current.targetCamera = new T.Vector3(...views[view]);
    current.invalidate();
  }, [view, viewRevision]);

  return <div ref={host} className="builder-canvas" role="img" aria-label="Vue 3D interactive du PC">
    {unavailable && <div className="builder-scene-note"><strong>Vue 3D indisponible</strong><span>WebGL est nécessaire pour afficher le montage.</span></div>}
    <span className="builder-scene-caption">{selected} · Modèle schématique</span>
  </div>;
}
