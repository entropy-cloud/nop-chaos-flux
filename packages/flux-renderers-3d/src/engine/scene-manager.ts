import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ModelLoader, type LoadedModel, type LoaderFactory } from './model-loader.js';
import { HoverHighlighter, type HoverHighlightOptions } from './hover-highlight.js';
import {
  DEFAULT_ASPECT,
  DEFAULT_GROUND_COLOR,
  DEFAULT_LIGHT_COLOR,
  FALLBACK_HEIGHT,
  FALLBACK_WIDTH,
  resolveDevicePixelRatio,
} from './three-defaults.js';
import { PointerHoverController } from './pointer-hover.js';
import {
  applyMeshShadowFlags,
  configureDirectionalShadows,
  enableRendererShadows,
  hasShadowCastingLights,
} from './shadow-setup.js';
import { createPrimitiveMesh, resolvePrimitiveModel } from './primitive-factory.js';
import { assembleSceneJsonObjects, attachModelLabel, disposeLabelSprite } from './scene-json-assembly.js';
import type { LightConfig, ModelConfig, ThreeSceneConfig } from '../schemas.js';

interface FrameUpdate {
  modelId: string;
  path: string;
  value: unknown;
}

interface FrameUpdateQueue {
  drain(): FrameUpdate[];
}

interface PickEvent {
  modelId: string;
  point: THREE.Vector3;
}

export interface HoverEvent {
  modelId: string;
  hovered: boolean;
}

export interface DiagnosticEvent {
  code: string;
  message: string;
  error?: unknown;
}

export type RendererFactory = () => THREE.WebGLRenderer;
export type ControlsFactory = (camera: THREE.Camera, domElement: HTMLElement) => Pick<OrbitControls, 'update' | 'dispose'>;
export type ScheduleFrame = (cb: () => void) => () => void;

export interface SceneManagerOptions {
  rendererFactory?: RendererFactory;
  controlsFactory?: ControlsFactory;
  loaderFactory?: LoaderFactory;
  scheduleFrame?: ScheduleFrame;
  /** hover 高亮可配（plan 533 D1：emissive 色/强度；缺省 = 内置常量；Basic 白提亮通道默认启用）。 */
  hoverHighlight?: HoverHighlightOptions;
}

interface ManagedModel {
  config: ModelConfig;
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer | null;
  actions: THREE.AnimationAction[];
  /** 559 Phase 2：模型标注 Sprite（config.label），dispose 统一回收 */
  sprites: THREE.Sprite[];
}

/* v8 ignore next */
const DEFAULT_SCHEDULE_FRAME: ScheduleFrame = (cb) => {
  const handle = requestAnimationFrame(cb);
  return () => cancelAnimationFrame(handle);
};

/**
 * three 引擎核心（design-renderer.md §5，D1：裸 three 命令式引擎 + React 壳）。
 *
 * hook ↔ engine 接线：`setFrameUpdateQueue` 注册 hook 侧 pendingUpdates 队列（rAF 帧边界
 * drain 批量应用）；`updateProperty` 对未注册模型进 pending buffer（键 `modelId::path`，
 * 同键后写覆盖、按插入序回放）——绑定初值不因 GLTF 异步加载丢失；`model-load-failed`/模型
 * 移除时丢弃该 modelId 的 buffer 并经 onError 去重通道上报。
 */
export class SceneManager {
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  // WA-industrial-003 → plan 570 WA-3d-002: controlsConfig writes arbitrary
  // numeric fields (autoRotate/Speed/min/maxDistance) — the field keeps the
  // Pick<> contract for readers and widens at this single write seam.
  private controls: Pick<OrbitControls, 'update' | 'dispose'> | null = null;
  private models = new Map<string, ManagedModel>();
  private pendingByModel = new Map<string, Map<string, { path: string; value: unknown; order: number }>>();
  private pendingOrder = 0;
  private queue: FrameUpdateQueue | null = null;
  private pickListeners = new Set<(e: PickEvent) => void>();
  private loadSettlers: Array<() => void> = [];
  private hoverListeners = new Set<(e: HoverEvent) => void>();
  private readyListeners = new Set<() => void>();
  private readyEmitted = false;
  private readonly highlighter: HoverHighlighter;
  private pointer: PointerHoverController | null = null;
  private raycaster = new THREE.Raycaster();
  private frameHandle: (() => void) | null = null;
  private disposed = false;
  private loader: ModelLoader;
  private lastFrameTime = 0;
  private onErrorSink: ((e: DiagnosticEvent) => void) | null = null;
  container: HTMLElement | null;
  private readonly rendererFactory: RendererFactory;
  private readonly controlsFactory: ControlsFactory;
  private readonly scheduleFrame: ScheduleFrame;

  constructor(
    private config: ThreeSceneConfig,
    options: SceneManagerOptions = {},
  ) {
    // 默认工厂构造真实 WebGL/OrbitControls——headless 测试环境不可达（真实 GL 上下文），
    // 覆盖率豁免（plan 465 Phase 5 政策：显式列名，不降阈值）。
    /* v8 ignore next */
    this.rendererFactory = options.rendererFactory ?? (() => new THREE.WebGLRenderer({ antialias: true, alpha: true }));
    /* v8 ignore next */
    this.controlsFactory =
      options.controlsFactory ??
      ((camera, domElement) => {
        const controls = new OrbitControls(camera, domElement);
        controls.enableDamping = true;
        return controls;
      });
    this.loader = new ModelLoader(options.loaderFactory);
    // plan 533 D1：hover 高亮可配（缺省 = 内置常量；Basic 白提亮通道默认启用）。
    this.highlighter = new HoverHighlighter(options.hoverHighlight);
    this.scheduleFrame = options.scheduleFrame ?? DEFAULT_SCHEDULE_FRAME;
    this.container = null;
  }

  /** 挂载容器（组件壳在 DOM 就绪后调用；渲染器 domElement append 到此容器）。 */
  attach(container: HTMLElement): void {
    this.container = container;
  }

  init(onError?: (e: DiagnosticEvent) => void): void {
    if (this.disposed) return;
    this.onErrorSink = onError ?? null;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = this.rendererFactory();
    } catch (error) {
      onError?.({ code: 'webgl-unavailable', message: 'WebGL renderer creation failed', error });
      return;
    }
    this.renderer = renderer;
    // 559 Phase 2：toneMapping 可配（缺省 none 维持既有视觉；headless stub 无 setter 时跳过）
    const toneMapping = this.config.environment?.toneMapping;
    if (toneMapping && toneMapping !== 'none' && typeof (renderer as unknown as Record<string, unknown>).toneMapping !== 'undefined') {
      (renderer as unknown as Record<string, unknown>).toneMapping =
        toneMapping === 'aces' ? THREE.ACESFilmicToneMapping : THREE.ReinhardToneMapping;
    }
    // plan 533 D1：HiDPI 清晰渲染（headless 守卫；上限 MAX_PIXEL_RATIO）。
    const ratio = resolveDevicePixelRatio();
    // 真实 WebGLRenderer 恒有 setPixelRatio；headless stub 缺失时静默跳过（降级族同 cursor 守卫）。
    if (ratio !== null && typeof renderer.setPixelRatio === 'function') renderer.setPixelRatio(ratio);
    if (this.container && renderer.domElement && typeof this.container.appendChild === 'function') {
      // plan 533 D1：canvas a11y 契约（engine 侧 role/tabIndex；aria-label 由组件侧后置设置）。
      const el = renderer.domElement;
      // 真实 DOM 恒有 setAttribute；headless stub 缺失时静默跳过（降级族同 cursor/pixelRatio 守卫）。
      if (typeof el.setAttribute === 'function') {
        el.setAttribute('role', 'application');
        el.setAttribute('tabindex', '0');
      }
      this.container.appendChild(el);
    }
    const containerWidth = this.container?.clientWidth || 0;
    const containerHeight = this.container?.clientHeight || 0;
    const aspect = containerWidth > 0 && containerHeight > 0 ? containerWidth / containerHeight : DEFAULT_ASPECT;
    const camera = new THREE.PerspectiveCamera(this.config.camera.fov ?? 75, aspect, this.config.camera.near ?? 0.1, this.config.camera.far ?? 1000);
    camera.position.set(...this.config.camera.position);
    camera.updateMatrixWorld();
    this.camera = camera;
    const scene = new THREE.Scene();
    this.scene = scene;
    this.assembleEnvironment(scene);
    // plan 473 (V3-F2): enable shadow rendering when any light casts — must be
    // set before the first render for depth maps to be produced.
    if (hasShadowCastingLights(this.config.lights)) {
      enableRendererShadows(renderer);
    }
    for (const light of this.config.lights) {
      const lightObj = this.createLight(light);
      scene.add(lightObj);
      if (lightObj instanceof THREE.DirectionalLight && lightObj.castShadow) {
        // three ignores light.target positioning unless the target is in the
        // scene graph
        scene.add(lightObj.target);
      }
    }
    this.controls = this.controlsFactory(camera, renderer.domElement);
    this.applyControlsConfig();
    this.bindPointerHandlers(renderer.domElement);
    this.resizeToContainer();
    this.lastFrameTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.scheduleTick();
  }

  /** 559 Phase 2：OrbitControls schema 可配面（缺省字段不触碰，维持引擎内置）。 */
  private applyControlsConfig(): void {
    const controlsConfig = this.config.camera.controls;
    if (!controlsConfig || !this.controls) return;
    const controls = this.controls as Record<string, unknown>;
    if (controlsConfig.autoRotate !== undefined) controls.autoRotate = controlsConfig.autoRotate;
    if (controlsConfig.autoRotateSpeed !== undefined) controls.autoRotateSpeed = controlsConfig.autoRotateSpeed;
    if (controlsConfig.minDistance !== undefined) controls.minDistance = controlsConfig.minDistance;
    if (controlsConfig.maxDistance !== undefined) controls.maxDistance = controlsConfig.maxDistance;
    if (controlsConfig.maxPolarAngle !== undefined) controls.maxPolarAngle = controlsConfig.maxPolarAngle;
    if (controlsConfig.enablePan !== undefined) controls.enablePan = controlsConfig.enablePan;
  }

  private assembleEnvironment(scene: THREE.Scene): void {
    const { environment } = this.config;
    if (!environment) return;
    if (environment.background) scene.background = new THREE.Color(environment.background);
    if (environment.fog) scene.fog = new THREE.Fog(environment.fog.color, environment.fog.near, environment.fog.far);
  }

  private createLight(config: LightConfig): THREE.Light {
    const color = config.color ?? DEFAULT_LIGHT_COLOR;
    const intensity = config.intensity ?? 1;
    switch (config.type) {
      case 'ambient':
        return new THREE.AmbientLight(color, intensity);
      case 'directional': {
        const light = new THREE.DirectionalLight(color, intensity);
        if (config.position) light.position.set(...config.position);
        if (config.target) light.target.position.set(...config.target);
        if (config.castShadow) {
          configureDirectionalShadows(light);
        }
        return light;
      }
      case 'point': {
        const light = new THREE.PointLight(color, intensity);
        if (config.position) light.position.set(...config.position);
        return light;
      }
      case 'spot': {
        const light = new THREE.SpotLight(color, intensity);
        if (config.position) light.position.set(...config.position);
        return light;
      }
      case 'hemisphere':
        return new THREE.HemisphereLight(color, config.groundColor ?? DEFAULT_GROUND_COLOR, intensity);
      default:
        return new THREE.AmbientLight(color, intensity);
    }
  }

  loadModels(onError?: (e: DiagnosticEvent) => void, onProgress?: (ratio: number | null) => void): Promise<void> {
    if (this.disposed) return Promise.resolve();
    // 559 Phase 2：SceneJSON 薄桥接形态优先——three 原生 JSON 经 ObjectLoader 同步装配，
    // 带 name 对象注册进 models Map（绑定/待写回放/拾取与 models 形态同管线）。
    if (this.config.json !== undefined && this.config.json !== null) {
      this.loadSceneJson(this.config.json, onError);
      this.emitReady();
      return Promise.resolve();
    }
    const pending = [...(this.config.models ?? [])];
    if (pending.length === 0) {
      this.emitReady();
      return Promise.resolve();
    }
    // 判别分流（plan 466 Phase 3）：图元同步注册（即时就绪，不经 loader）；GLTF 才进 loader。
    const asyncConfigs: ModelConfig[] = [];
    for (const modelConfig of pending) {
      const resolved = resolvePrimitiveModel(modelConfig);
      if (resolved.kind === 'primitive') {
        if (typeof modelConfig.url === 'string' && modelConfig.url.length > 0) {
          // 双源（url + primitive）：primitive 优先，url 忽略 + 一次性诊断（Failure Paths 契约）
          onError?.({
            code: 'primitive-dual-source',
            message: `Model '${modelConfig.id}' declares both url and primitive; the primitive config takes precedence`,
          });
        }
        const mesh = createPrimitiveMesh(resolved.config);
        if (!mesh) {
          this.dropPendingForModel(modelConfig.id);
          onError?.({
            code: 'primitive-invalid-config',
            message: `Unknown primitive geometry type '${resolved.config.geometry.type}' for model '${modelConfig.id}'`,
          });
          continue;
        }
        // 图元以 Mesh 直接为 root（不包 Group）：material.* 绑定路径自然可达
        this.registerModel(modelConfig, { scene: mesh, animations: [] });
        continue;
      }
      if (resolved.kind === 'invalid') {
        this.dropPendingForModel(modelConfig.id);
        onError?.({ code: resolved.code, message: resolved.message });
        continue;
      }
      asyncConfigs.push(resolved.config);
    }
    if (asyncConfigs.length === 0) {
      this.emitReady();
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.loadSettlers.push(resolve);
      let settled = 0;
      const settle = () => {
        settled++;
        if (settled === asyncConfigs.length) {
          this.emitReady();
          resolve();
        }
      };
      for (const modelConfig of asyncConfigs) {
        void this.loader.load(
          modelConfig as ModelConfig & { url: string },
          (gltf) => {
            if (this.disposed) return resolve();
            this.registerModel(modelConfig, gltf);
            onProgress?.(1);
            settle();
          },
          (error) => {
            if (this.disposed) return resolve();
            this.dropPendingForModel(modelConfig.id);
            onError?.({ code: 'model-load-failed', message: `Failed to load model ${modelConfig.url}`, error });
            settle();
          },
          (event) => {
            if (this.disposed) return;
            const total = (event as { total?: number }).total ?? 0;
            const loaded = (event as { loaded?: number }).loaded ?? 0;
            onProgress?.(total > 0 ? Math.min(1, loaded / total) : null);
          },
        );
      }
    });
  }

  /**
   * SceneJSON 装配（559 Phase 2）：ObjectLoader.parse 同步构建 → add 进场景 →
   * traverse 注册 name 非空对象（首名注册；重名 `scene-json-duplicate-name` 诊断跳过；
   * interactive 仅 `interactiveObjects` 点名者开启）。解析失败 `scene-json-invalid` 诊断，
   * 画布空置不崩溃（Failure Paths 契约）。装配逻辑在 scene-json-assembly.ts。
   */
  private loadSceneJson(json: unknown, onError?: (e: DiagnosticEvent) => void): void {
    if (!this.scene) return;
    assembleSceneJsonObjects(json, this.scene, {
      interactiveObjects: this.config.interactiveObjects,
      onDuplicate: (name) => onError?.({ code: 'scene-json-duplicate-name', message: `Duplicate object name '${name}' in scene JSON; first occurrence wins` }),
      onError: (event) => onError?.(event),
      register: (name, object, config) => {
        this.models.set(name, { config, root: object, mixer: null, actions: [], sprites: [] });
        this.replayPendingForModel(name, object);
      },
    });
  }

  private registerModel(config: ModelConfig, gltf: LoadedModel): void {
    if (!this.scene) return;
    const root = gltf.scene;
    root.name = config.id;
    applyMeshShadowFlags(root, config);
    if (config.position) root.position.set(...config.position);
    if (config.rotation) root.rotation.set(...config.rotation);
    if (config.scale) root.scale.set(...config.scale);
    this.scene.add(root);
    let mixer: THREE.AnimationMixer | null = null;
    const actions: THREE.AnimationAction[] = [];
    if (gltf.animations.length > 0) {
      mixer = new THREE.AnimationMixer(root);
      const clip = config.initialAnimation
        ? gltf.animations.find((a) => a.name === config.initialAnimation) ?? gltf.animations[0]
        : null;
      if (clip) actions.push(mixer.clipAction(clip));
      for (const action of actions) action.play();
    }
    const sprites = attachModelLabel(config, root);
    this.models.set(config.id, { config, root, mixer, actions, sprites });
    this.replayPendingForModel(config.id, root);
  }

  private replayPendingForModel(modelId: string, root: THREE.Object3D): void {
    const buffer = this.pendingByModel.get(modelId);
    if (!buffer) return;
    this.pendingByModel.delete(modelId);
    const entries = [...buffer.entries()].sort((a, b) => a[1].order - b[1].order);
    for (const [, entry] of entries) {
      this.applyUpdate(root, entry.path, entry.value);
    }
  }

  private dropPendingForModel(modelId: string): void {
    this.pendingByModel.delete(modelId);
  }

  setFrameUpdateQueue(queue: FrameUpdateQueue): void {
    this.queue = queue;
  }

  onPick(listener: (e: PickEvent) => void): () => void {
    this.pickListeners.add(listener);
    return () => this.pickListeners.delete(listener);
  }

  onHover(listener: (e: HoverEvent) => void): () => void {
    this.hoverListeners.add(listener);
    return () => this.hoverListeners.delete(listener);
  }

  onReady(listener: () => void): () => void {
    // ready 铃铛为闩语义（plan 469 Fix）：纯图元场景 loadModels 在挂载 effect 内同步
    // emitReady，而 React 侧 onReady 订阅 effect 在下一次 render 才挂上——不重放则
    // ready 事件被确定性错过（场景已渲染但状态永远停在 loading）。
    if (this.readyEmitted) {
      listener();
      return () => this.readyListeners.delete(listener);
    }
    this.readyListeners.add(listener);
    return () => this.readyListeners.delete(listener);
  }

  private emitReady(): void {
    this.readyEmitted = true;
    for (const listener of [...this.readyListeners]) listener();
  }

  /**
   * 绑定引擎写入入口（design-renderer.md §5）：点分路径导航 + `.set()` 类型分派；
   * 模型未就绪进 pending buffer（`modelId::path` 键），注册时按插入序回放。
   */
  updateProperty(modelId: string, path: string, value: unknown): void {
    if (this.disposed) return;
    const model = this.models.get(modelId);
    if (!model) {
      // 绑定写入先入 pending buffer（初值不因异步装配丢失），注册时按插入序回放
      const buffer = this.pendingByModel.get(modelId) ?? new Map<string, { path: string; value: unknown; order: number }>();
      buffer.set(`${modelId}::${path}`, { path, value, order: this.pendingOrder++ });
      this.pendingByModel.set(modelId, buffer);
      return;
    }
    this.applyUpdate(model.root, path, value);
  }

  private applyUpdate(root: THREE.Object3D, path: string, value: unknown): void {
    const parts = path.split('.');
    if (parts.length === 0) return;
    for (const part of parts) {
      if (
        !part ||
        part === '__proto__' ||
        part === 'constructor' ||
        part === 'prototype'
      ) {
        return;
      }
    }
    let target: unknown = root;
    for (let i = 0; i < parts.length - 1; i++) {
      if (target === null || typeof target !== 'object') return;
      if (target === Object.prototype || target === Function.prototype || target === globalThis) {
        return;
      }
      target = (target as Record<string, unknown>)[parts[i]];
    }
    if (
      target === null ||
      typeof target !== 'object' ||
      target === Object.prototype ||
      target === Function.prototype ||
      target === globalThis
    ) {
      return;
    }
    const container = target as Record<string, unknown>;
    const leaf = parts[parts.length - 1];
    const current = container[leaf];
    if (
      current &&
      typeof current === 'object' &&
      !(current instanceof Map) &&
      !(current instanceof WeakMap) &&
      typeof (current as { set?: unknown }).set === 'function'
    ) {
      const setter = (current as { set: (...args: unknown[]) => unknown }).set;
      if (Array.isArray(value)) setter.call(current, ...value);
      else setter.call(current, value);
      return;
    }
    container[leaf] = value;
  }

  /** plan 473 (V3-F4): dev/e2e 观测通道（shadowMap.enabled 等渲染器状态断言）。 */
  getRenderer(): THREE.WebGLRenderer | null {
    return this.renderer;
  }

  getScene(): THREE.Scene {
    if (!this.scene) throw new Error('SceneManager not initialized');
    return this.scene;
  }

  getModel(id: string): { config: ModelConfig; root: THREE.Object3D; sprites: THREE.Sprite[] } | undefined {
    const model = this.models.get(id);
    return model ? { config: model.config, root: model.root, sprites: model.sprites } : undefined;
  }

  private scheduleTick(): void {
    if (this.disposed || this.frameHandle) return;
    this.frameHandle = this.scheduleFrame(() => {
      this.frameHandle = null;
      this.frame();
    });
  }

  /** 单帧：controls → drain 队列 → mixers → render（design-data-binding.md §4 帧边界批量应用）。 */
  private frame(): void {
    if (this.disposed || !this.renderer || !this.scene || !this.camera) return;
    this.controls?.update();
    if (this.queue) {
      for (const update of this.queue.drain()) {
        this.updateProperty(update.modelId, update.path, update.value);
      }
    }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const delta = Math.max(0, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    for (const model of this.models.values()) {
      model.mixer?.update(delta);
    }
    this.renderer.render(this.scene, this.camera);
    this.scheduleTick();
  }

  private bindPointerHandlers(domElement: HTMLElement): void {
    this.pointer = new PointerHoverController(domElement, {
      resolveHit: (ndc) => this.pickAt(ndc.x, ndc.y),
      onHoverChange: (modelId, previous) => {
        // plan 533 D1：hoverable 悬停指针反馈（OrbitControls 拖拽期间 hover 不清除——cursor 恒 pointer，拖拽结束恢复，外观 nit 记 owner doc）。
        // 真实 DOM 恒有 style；headless stub 缺 style 时静默跳过（Failure Paths cursor-during-orbit 同族降级）。
        const hoverStyle = (domElement as { style?: { cursor?: string } }).style;
        if (hoverStyle) hoverStyle.cursor = modelId ? 'pointer' : '';
        if (previous) {
          this.highlighter.revert();
          for (const listener of [...this.hoverListeners]) listener({ modelId: previous, hovered: false });
        }
        if (modelId) {
          const model = this.models.get(modelId);
          if (model) this.highlighter.apply(model.root);
          for (const listener of [...this.hoverListeners]) listener({ modelId, hovered: true });
        }
      },
      onPick: (hit) => {
        for (const listener of [...this.pickListeners]) listener(hit);
      },
    }, this.scheduleFrame);
    this.pointer.bind();
  }

  private pickAt(ndcX: number, ndcY: number): { modelId: string; point: THREE.Vector3 } | undefined {
    if (!this.camera) return undefined;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    for (const [modelId, model] of this.models) {
      if (!model.config.interactive) continue;
      const hits = this.raycaster.intersectObject(model.root, true);
      if (hits.length > 0) return { modelId, point: hits[0].point };
    }
    return undefined;
  }

  private resizeToContainer(): void {
    if (!this.renderer || !this.camera || !this.container) return;
    const width = this.container.clientWidth || FALLBACK_WIDTH;
    const height = this.container.clientHeight || FALLBACK_HEIGHT;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  resize(): void {
    this.resizeToContainer();
  }

  /** 全链 dispose（design-renderer.md §5）：rAF → 在途加载 → 资源 → controls → renderer。 */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.frameHandle?.();
    this.frameHandle = null;
    this.pointer?.dispose();
    this.pointer = null;
    this.highlighter.revert();
    this.loader.cancel();
    this.onErrorSink = null;
    // 在途 loadModels 承诺落定（dispose 竞态下悬挂即泄漏）
    const settlers = this.loadSettlers.splice(0);
    for (const settle of settlers) settle();
    for (const model of this.models.values()) {
      model.actions.forEach((action) => action.stop());
      model.mixer?.uncacheRoot(model.mixer.getRoot());
      model.sprites.forEach(disposeLabelSprite);
      model.root.traverse((child) => {
        // Sprite 几何体为 three 共享单例，不 dispose（材质/贴图已由 disposeLabelSprite 回收）
        if ((child as THREE.Sprite).isSprite) return;
        const mesh = child as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material?.dispose();
      });
    }
    this.models.clear();
    this.pendingByModel.clear();
    this.pickListeners.clear();
    this.hoverListeners.clear();
    this.readyListeners.clear();
    this.controls?.dispose();
    this.controls = null;
    this.renderer?.dispose();
    // WA-3d-002 (plan 570): structural cast → single HTMLElement assertion
    // (parentNode.removeChild kept — headless stubs mock the parentNode
    // contract, not Element.remove).
    const domElement = this.renderer?.domElement as HTMLElement | undefined;
    if (domElement?.parentNode) {
      domElement.parentNode.removeChild(domElement);
    }
    this.renderer = null;
    this.scene = null;
    this.camera = null;
  }
}
