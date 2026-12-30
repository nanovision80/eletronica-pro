import { useEffect, useRef, useState } from 'react';
import {
  Box3, DirectionalLight, Mesh, MOUSE, OrthographicCamera, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShadowMaterial, Sphere, TOUCH, Vector3,
  WebGLRenderer, type Material, type Texture,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Form } from '../form';
import { buildModel } from './models';

interface View { zoom: (factor: number) => void; turn: (x: number, y: number) => void; reset: () => void; dispose: () => void }

/** Cena parada: só desenha quando algo muda, para não gastar bateria do celular. */
function mount(host: HTMLElement, form: Form): View {
  const built = buildModel(form);
  if (!built) throw new Error('Peça sem modelo 3D');
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const canvas = renderer.domElement;
  host.append(canvas);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.62;
  const { model } = built;
  scene.add(model);

  const bounds = new Box3().setFromObject(model);
  const { center, radius } = bounds.getBoundingSphere(new Sphere());
  const sun = new DirectionalLight('#ffffff', 1.25);
  sun.position.copy(center).add(new Vector3(-0.7, 1.6, 1.1).multiplyScalar(radius * 2));
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = radius * 0.01;
  const reach = new OrthographicCamera(-radius * 1.6, radius * 1.6, radius * 1.6, -radius * 1.6, radius * 0.1, radius * 8);
  sun.shadow.camera = reach;
  scene.add(sun, sun.target);
  const floor = new Mesh(new PlaneGeometry(radius * 12, radius * 12), new ShadowMaterial({ opacity: 0.2 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(center.x, bounds.min.y - radius * 0.01, center.z);
  floor.receiveShadow = true;
  scene.add(floor);

  const camera = new PerspectiveCamera(28, 1, radius * 0.05, radius * 60);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = false;
  controls.mouseButtons = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.ROTATE };
  controls.touches = { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_ROTATE };
  controls.maxPolarAngle = Math.PI * 0.97;
  // Um dedo na vertical continua rolando a página.
  canvas.style.touchAction = 'pan-y';

  let frame = 0;
  const render = () => {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      // Vista por baixo, o piso esconderia a peça.
      floor.visible = camera.position.y > floor.position.y;
      renderer.render(scene, camera);
    });
  };
  const fit = () => {
    const half = Math.tan((camera.fov * Math.PI) / 360);
    return (radius * 1.04) / Math.sin(Math.atan(half * Math.min(1, camera.aspect)));
  };
  const place = () => {
    const d = fit();
    controls.target.copy(center);
    camera.position.copy(center).add(new Vector3(...built.view).normalize().multiplyScalar(d));
    controls.minDistance = d * 0.35;
    controls.maxDistance = d * 1.8;
    controls.update();
    render();
  };
  controls.addEventListener('change', render);
  // Sem Ctrl, a roda do mouse rola a página normalmente.
  const wheel = (e: WheelEvent) => !e.ctrlKey && !e.metaKey && e.stopImmediatePropagation();
  host.addEventListener('wheel', wheel, { capture: true });

  let placed = false;
  const resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (placed) render();
    else place();
    placed = true;
  });
  resize.observe(host);

  const offset = new Vector3();
  return {
    zoom(factor) {
      offset.copy(camera.position).sub(center);
      offset.setLength(Math.min(controls.maxDistance, Math.max(controls.minDistance, offset.length() * factor)));
      camera.position.copy(center).add(offset);
      controls.update();
      render();
    },
    turn(x, y) {
      offset.copy(camera.position).sub(center);
      const s = offset.length();
      const theta = Math.atan2(offset.x, offset.z) + x;
      const phi = Math.min(controls.maxPolarAngle, Math.max(0.03, Math.acos(offset.y / s) + y));
      camera.position.copy(center).add(offset.setFromSphericalCoords(s, phi, theta));
      controls.update();
      render();
    },
    reset: place,
    dispose() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      host.removeEventListener('wheel', wheel, { capture: true });
      controls.dispose();
      scene.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        o.geometry.dispose();
        const m = o.material as Material & { map?: Texture | null };
        m.map?.dispose();
        m.dispose();
      });
      sun.shadow.map?.dispose();
      environment.dispose();
      room.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

const KEYS: Record<string, [number, number]> = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] };

export default function Model3D({ form, label, onFail }: { form: Form; label: string; onFail: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<View | null>(null);
  const [ready, setReady] = useState(false);
  const key = JSON.stringify(form);
  const fail = useRef(onFail);
  fail.current = onFail;

  useEffect(() => {
    let live = true;
    const el = host.current!;
    // O texto impresso na peça precisa da fonte já carregada.
    void document.fonts.load('500 40px "IBM Plex Mono"').catch(() => undefined).then(() => {
      if (!live) return;
      try {
        view.current = mount(el, JSON.parse(key) as Form);
        el.querySelector('canvas')!.addEventListener('webglcontextlost', () => live && fail.current(), { once: true });
        setReady(true);
      } catch {
        fail.current();
      }
    });
    return () => {
      live = false;
      view.current?.dispose();
      view.current = null;
    };
  }, [key]);

  return (
    <>
      <div
        ref={host}
        className="model"
        role="img"
        aria-label={`Modelo 3D: ${label}. Use as setas para girar.`}
        tabIndex={0}
        data-ready={ready || undefined}
        onKeyDown={(e) => {
          const move = KEYS[e.key];
          if (!move) return;
          e.preventDefault();
          view.current?.turn(...move);
        }}
      />
      <div className="model-tools">
        <button type="button" className="icon" aria-label="Aproximar" onClick={() => view.current?.zoom(0.8)}>+</button>
        <button type="button" className="icon" aria-label="Afastar" onClick={() => view.current?.zoom(1.25)}>−</button>
        <button type="button" className="icon" aria-label="Voltar à posição inicial" onClick={() => view.current?.reset()}>↺</button>
      </div>
    </>
  );
}
