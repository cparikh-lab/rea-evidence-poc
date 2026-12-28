import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { AppBench, LayerId } from "../data";

export interface SceneHandle {
  setApp: (app: AppBench) => void;
  setTheme: (theme: "light" | "dark") => void;
  resetView: () => void;
  dispose: () => void;
}

interface LayerMesh {
  id: LayerId;
  mesh: THREE.Mesh;
  baseY: number;
}

const LAYER_ORDER: LayerId[] = ["packaging", "dex", "jni", "native"];

function layerHeight(app: AppBench, layer: LayerId): number {
  if (layer === "packaging") return 0.28;
  if (layer === "dex") return 0.22 + Math.min(app.dex.files, 16) * 0.045;
  if (layer === "jni") return 0.18;
  const nativeMb = app.apk.arm64NativeBytes / 1_000_000;
  return 0.35 + Math.min(nativeMb / 80, 1.4);
}

function palette(theme: "light" | "dark") {
  if (theme === "dark") {
    return {
      bg: 0x111110,
      packaging: 0x8d8a82,
      dex: 0xb7b3a8,
      jni: 0xe4e0d6,
      native: 0x6f6c66,
      edge: 0x2c2b28,
      particle: 0xeceae4,
      grid: 0x2c2b28,
    };
  }
  return {
    bg: 0xf6f5f2,
    packaging: 0x5e5c57,
    dex: 0x3f3d39,
    jni: 0x161614,
    native: 0x7a776f,
    edge: 0xd9d6cf,
    particle: 0x161614,
    grid: 0xd9d6cf,
  };
}

export function createApkScene(
  canvas: HTMLCanvasElement,
  onSelect: (layer: LayerId | null) => void,
): SceneHandle {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(4.6, 3.4, 5.4);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 3.2;
  controls.maxDistance = 12;
  controls.target.set(0, 1.1, 0);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.05);
  const key = new THREE.DirectionalLight(0xffffff, 0.85);
  key.position.set(4, 8, 3);
  scene.add(hemi, key);

  const grid = new THREE.GridHelper(10, 20, 0xd9d6cf, 0xd9d6cf);
  scene.add(grid);

  const group = new THREE.Group();
  scene.add(group);

  const particles = new THREE.Points(
    new THREE.BufferGeometry(),
    new THREE.PointsMaterial({ size: 0.045, transparent: true, opacity: 0.85 }),
  );
  scene.add(particles);

  let theme: "light" | "dark" = "light";
  let layers: LayerMesh[] = [];
  let selected: LayerId | null = null;
  let hovered: LayerId | null = null;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let frame = 0;
  let disposed = false;

  function resize() {
    const width = canvas.clientWidth || 1;
    const height = canvas.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function rebuild(app: AppBench) {
    for (const layer of layers) {
      group.remove(layer.mesh);
      layer.mesh.geometry.dispose();
      (layer.mesh.material as THREE.Material).dispose();
    }
    layers = [];
    const colors = palette(theme);
    let y = 0.2;
    for (const id of LAYER_ORDER) {
      const height = layerHeight(app, id);
      const width = id === "native" ? 2.5 : id === "dex" ? 2.9 : 3.2;
      const depth = id === "jni" ? 1.5 : 2.1;
      const geometry = new THREE.BoxGeometry(width, height, depth);
      const material = new THREE.MeshStandardMaterial({
        color: colors[id],
        roughness: 0.42,
        metalness: 0.08,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(0, y + height / 2, 0);
      mesh.userData.layer = id;
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geometry),
        new THREE.LineBasicMaterial({ color: colors.edge }),
      );
      mesh.add(edges);
      group.add(mesh);
      layers.push({ id, mesh, baseY: mesh.position.y });
      y += height + 0.16;
    }

    const count = 80;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 0.4;
      positions[i * 3 + 1] = Math.random() * y;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
    }
    particles.geometry.dispose();
    particles.geometry = new THREE.BufferGeometry();
    particles.geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    (particles.material as THREE.PointsMaterial).color.setHex(colors.particle);
    controls.target.set(0, y / 2, 0);
  }

  function paint() {
    const colors = palette(theme);
    scene.background = new THREE.Color(colors.bg);
    grid.material = new THREE.LineBasicMaterial({ color: colors.grid });
    for (const layer of layers) {
      const material = layer.mesh.material as THREE.MeshStandardMaterial;
      material.color.setHex(colors[layer.id]);
      const active = layer.id === selected || layer.id === hovered;
      material.emissive.setHex(active ? (theme === "dark" ? 0x3a3832 : 0x22211e) : 0x000000);
      layer.mesh.position.y = layer.baseY + (layer.id === selected ? 0.08 : 0);
    }
  }

  function pick(event: PointerEvent): LayerId | null {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(
      layers.map((layer) => layer.mesh),
      false,
    );
    const hit = hits[0]?.object.userData.layer;
    return (hit as LayerId | undefined) ?? null;
  }

  const onPointerMove = (event: PointerEvent) => {
    hovered = pick(event);
    canvas.style.cursor = hovered ? "pointer" : "grab";
    paint();
    onSelect(hovered ?? selected);
  };
  const onClick = (event: PointerEvent) => {
    selected = pick(event);
    paint();
    onSelect(selected);
  };

  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("click", onClick);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const tick = () => {
    if (disposed) return;
    frame = requestAnimationFrame(tick);
    const positions = particles.geometry.getAttribute("position");
    if (positions) {
      for (let i = 0; i < positions.count; i += 1) {
        let y = positions.getY(i) + 0.012;
        if (y > 4.2) y = 0.1;
        positions.setY(i, y);
      }
      positions.needsUpdate = true;
    }
    group.rotation.y += 0.0015;
    controls.update();
    renderer.render(scene, camera);
  };
  tick();

  return {
    setApp(app) {
      selected = null;
      hovered = null;
      rebuild(app);
      paint();
    },
    setTheme(next) {
      theme = next;
      paint();
    },
    resetView() {
      camera.position.set(4.6, 3.4, 5.4);
      controls.target.set(0, 1.1, 0);
      controls.update();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("click", onClick);
      controls.dispose();
      renderer.dispose();
    },
  };
}
