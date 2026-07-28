import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import { formatCompactAltitude } from "./airspace.js";
import { CLASS_INFO } from "./data.js";

const ALTITUDE_SCALE = 0.00115;
const RADIAL_SEGMENTS = 96;
const TAU = Math.PI * 2;

function altitudeToWorld(value) {
  return value * ALTITUDE_SCALE;
}

function disposeObject(object) {
  object.traverse((child) => {
    child.geometry?.dispose();
    if (Array.isArray(child.material)) child.material.forEach((material) => material.dispose());
    else child.material?.dispose();
    child.material?.map?.dispose();
  });
}

function createAnnularPrismGeometry(innerRadius, outerRadius, bottom, top) {
  const positions = [];
  const pushTriangle = (a, b, c) => positions.push(...a, ...b, ...c);

  for (let index = 0; index < RADIAL_SEGMENTS; index += 1) {
    const angle0 = (index / RADIAL_SEGMENTS) * TAU;
    const angle1 = ((index + 1) / RADIAL_SEGMENTS) * TAU;
    const point = (radius, angle, y) => [Math.cos(angle) * radius, y, Math.sin(angle) * radius];

    const outerBottom0 = point(outerRadius, angle0, bottom);
    const outerBottom1 = point(outerRadius, angle1, bottom);
    const outerTop0 = point(outerRadius, angle0, top);
    const outerTop1 = point(outerRadius, angle1, top);
    pushTriangle(outerBottom0, outerBottom1, outerTop1);
    pushTriangle(outerBottom0, outerTop1, outerTop0);

    const inner = Math.max(innerRadius, 0.001);
    const innerBottom0 = point(inner, angle0, bottom);
    const innerBottom1 = point(inner, angle1, bottom);
    const innerTop0 = point(inner, angle0, top);
    const innerTop1 = point(inner, angle1, top);

    if (innerRadius > 0) {
      pushTriangle(innerBottom1, innerBottom0, innerTop0);
      pushTriangle(innerBottom1, innerTop0, innerTop1);
    }

    pushTriangle(outerTop0, outerTop1, innerTop1);
    pushTriangle(outerTop0, innerTop1, innerTop0);
    pushTriangle(outerBottom1, outerBottom0, innerBottom0);
    pushTriangle(outerBottom1, innerBottom0, innerBottom1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function createRingLine(radius, altitude, color, opacity = 0.7) {
  const points = Array.from({ length: RADIAL_SEGMENTS + 1 }, (_, index) => {
    const angle = (index / RADIAL_SEGMENTS) * TAU;
    return new THREE.Vector3(Math.cos(angle) * radius, altitude, Math.sin(angle) * radius);
  });
  const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material);
}

function createLabelSprite(lines, color) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const scale = 2;
  canvas.width = 300 * scale;
  canvas.height = 80 * scale;
  context.scale(scale, scale);
  context.lineJoin = "round";
  context.strokeStyle = "rgba(4, 10, 13, 0.92)";
  context.lineWidth = 4;
  context.font = "700 14px Inter, system-ui, sans-serif";
  context.strokeText(lines[0], 13, 27);
  context.fillStyle = color;
  context.fillText(lines[0], 13, 27);
  context.font = "500 12px 'IBM Plex Mono', monospace";
  context.strokeText(lines[1], 13, 54);
  context.fillStyle = "#d6e2e2";
  context.fillText(lines[1], 13, 54);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      sizeAttenuation: true,
    }),
  );
  sprite.scale.set(9, 2.4, 1);
  sprite.renderOrder = 30;
  return sprite;
}

function createAircraft() {
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 1.15);
  shape.lineTo(0.22, 0.35);
  shape.lineTo(1.15, -0.05);
  shape.lineTo(1.1, -0.28);
  shape.lineTo(0.22, -0.12);
  shape.lineTo(0.18, -0.72);
  shape.lineTo(0.52, -0.92);
  shape.lineTo(0.48, -1.04);
  shape.lineTo(0, -0.9);
  shape.lineTo(-0.48, -1.04);
  shape.lineTo(-0.52, -0.92);
  shape.lineTo(-0.18, -0.72);
  shape.lineTo(-0.22, -0.12);
  shape.lineTo(-1.1, -0.28);
  shape.lineTo(-1.15, -0.05);
  shape.lineTo(-0.22, 0.35);
  shape.closePath();

  const body = new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.MeshBasicMaterial({
      color: 0xffe176,
      side: THREE.DoubleSide,
      depthTest: false,
    }),
  );
  body.rotation.x = -Math.PI / 2;
  body.scale.setScalar(0.72);
  body.renderOrder = 40;
  group.add(body);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(1.05, 1.15, 48),
    new THREE.MeshBasicMaterial({
      color: 0xffe176,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthTest: false,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.renderOrder = 39;
  group.add(halo);
  return group;
}

export class AirspaceScene {
  constructor(canvas, { onViewChange, onUnavailable } = {}) {
    this.canvas = canvas;
    this.onViewChange = onViewChange;
    this.visibleClasses = new Set(["A", "B", "C", "D", "E", "G", "X"]);
    this.showUnderlying = true;
    this.showLabels = true;
    this.showSlice = true;
    this.currentView = "perspective";
    this.scenario = null;
    this.layerObjects = [];
    this.animationFrame = null;

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      onUnavailable?.();
      return;
    }

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x091117, 0.012);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 300);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.enablePan = false;
    this.controls.minDistance = 18;
    this.controls.maxDistance = 105;
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
    this.controls.target.set(0, 5, 0);
    this.controls.addEventListener("change", () => {
      this.reportView();
      this.requestRender();
    });

    this.scene.add(new THREE.HemisphereLight(0xbfe8ff, 0x35422f, 2.2));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.3);
    keyLight.position.set(-25, 42, 18);
    this.scene.add(keyLight);

    this.modelGroup = new THREE.Group();
    this.scene.add(this.modelGroup);

    this.groundGroup = new THREE.Group();
    this.scene.add(this.groundGroup);

    this.slice = new THREE.Mesh(
      new THREE.CircleGeometry(1, 96),
      new THREE.MeshBasicMaterial({
        color: 0xf3eee2,
        transparent: true,
        opacity: 0.075,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.slice.rotation.x = -Math.PI / 2;
    this.slice.renderOrder = 8;
    this.scene.add(this.slice);

    this.sliceOutline = createRingLine(1, 0, 0xf3eee2, 0.62);
    this.sliceOutline.material.depthTest = false;
    this.sliceOutline.renderOrder = 9;
    this.scene.add(this.sliceOutline);

    this.aircraft = createAircraft();
    this.scene.add(this.aircraft);

    this.dropLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({
        color: 0xffe176,
        transparent: true,
        opacity: 0.6,
        dashSize: 0.4,
        gapSize: 0.28,
      }),
    );
    this.dropLine.renderOrder = 35;
    this.scene.add(this.dropLine);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement);
    this.setView("perspective", false);
    this.resize();
  }

  get available() {
    return Boolean(this.renderer);
  }

  requestRender() {
    if (!this.renderer || this.animationFrame) return;
    this.animationFrame = requestAnimationFrame(() => {
      this.animationFrame = null;
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    });
  }

  resize() {
    if (!this.renderer) return;
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.updateVisibility();
    this.requestRender();
  }

  buildGround(range) {
    disposeObject(this.groundGroup);
    this.groundGroup.clear();

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(range * 1.12, 96),
      new THREE.MeshStandardMaterial({
        color: 0x18231f,
        roughness: 0.95,
        metalness: 0,
        transparent: true,
        opacity: 0.92,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.035;
    this.groundGroup.add(ground);

    for (let radius = 5; radius <= range; radius += 5) {
      const ring = createRingLine(radius, 0, 0x91aca8, radius % 10 === 0 ? 0.34 : 0.17);
      this.groundGroup.add(ring);
    }

    const radialMaterial = new THREE.LineBasicMaterial({
      color: 0x91aca8,
      transparent: true,
      opacity: 0.12,
    });
    for (let angle = 0; angle < TAU; angle += Math.PI / 6) {
      const geometry = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(Math.cos(angle) * range, 0, Math.sin(angle) * range),
      ]);
      this.groundGroup.add(new THREE.Line(geometry, radialMaterial.clone()));
    }

    const runway = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 8),
      new THREE.MeshBasicMaterial({ color: 0xdce1dc, transparent: true, opacity: 0.78 }),
    );
    runway.rotation.x = -Math.PI / 2;
    runway.position.y = 0.025;
    this.groundGroup.add(runway);

    const centerlineGeometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.04, -3.2),
      new THREE.Vector3(0, 0.04, 3.2),
    ]);
    const centerline = new THREE.Line(
      centerlineGeometry,
      new THREE.LineDashedMaterial({ color: 0x17211f, dashSize: 0.3, gapSize: 0.22 }),
    );
    centerline.computeLineDistances();
    this.groundGroup.add(centerline);
  }

  buildLayers() {
    disposeObject(this.modelGroup);
    this.modelGroup.clear();
    this.layerObjects = [];

    this.scenario.layers.forEach((layer, index) => {
      const info = CLASS_INFO[layer.cls];
      const color = new THREE.Color(info.color);
      const bottom = altitudeToWorld(layer.bottom);
      const top = altitudeToWorld(layer.top);
      const geometry = createAnnularPrismGeometry(layer.r0, layer.r1, bottom, top);
      const mesh = new THREE.Mesh(
        geometry,
        new THREE.MeshStandardMaterial({
          color,
          transparent: true,
          opacity: layer.underlying ? 0.085 : 0.18,
          roughness: 0.5,
          metalness: 0.05,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      mesh.renderOrder = layer.underlying ? 1 : 2 + index;

      const topRing = createRingLine(layer.r1, top, color, layer.underlying ? 0.38 : 0.9);
      topRing.renderOrder = 12;
      const bottomRing = createRingLine(layer.r1, bottom, color, layer.underlying ? 0.2 : 0.52);
      bottomRing.renderOrder = 11;

      const middleRadius = layer.r0 + (layer.r1 - layer.r0) * 0.58;
      const label = createLabelSprite(
        [info.name, `${formatCompactAltitude(layer.bottom)} / ${formatCompactAltitude(layer.top)}`],
        info.color,
      );
      const labelAngle = Math.PI * (0.64 + index * 0.16);
      label.position.set(
        Math.cos(labelAngle) * middleRadius,
        bottom + (top - bottom) * 0.63,
        Math.sin(labelAngle) * middleRadius,
      );

      const group = new THREE.Group();
      group.add(mesh, topRing, bottomRing, label);
      group.userData = { layer, label };
      this.modelGroup.add(group);
      this.layerObjects.push(group);
    });
    this.updateVisibility();
  }

  setScenario(scenario) {
    if (!this.renderer) return;
    this.scenario = scenario;
    this.buildGround(scenario.range);
    this.buildLayers();
    this.slice.scale.setScalar(scenario.range);
    this.sliceOutline.scale.setScalar(scenario.range);
    this.controls.maxDistance = Math.max(58, scenario.range * 3.3);
    this.setView(this.currentView, false);
    this.requestRender();
  }

  setProbe(distance, altitude) {
    if (!this.renderer || !this.scenario) return;
    const angle = Math.PI * 0.11;
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    const y = altitudeToWorld(altitude);
    this.aircraft.position.set(x, y + 0.08, z);
    this.aircraft.rotation.y = -angle + Math.PI / 2;

    this.slice.position.y = y;
    this.sliceOutline.position.y = y;

    this.dropLine.geometry.dispose();
    this.dropLine.geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x, 0.05, z),
      new THREE.Vector3(x, y, z),
    ]);
    this.dropLine.computeLineDistances();
    this.requestRender();
  }

  setVisibleClasses(classes) {
    this.visibleClasses = new Set(classes);
    this.updateVisibility();
  }

  setShowUnderlying(show) {
    this.showUnderlying = show;
    this.updateVisibility();
  }

  setShowLabels(show) {
    this.showLabels = show;
    this.updateVisibility();
  }

  setShowSlice(show) {
    this.showSlice = show;
    this.slice.visible = show;
    this.sliceOutline.visible = show;
    this.requestRender();
  }

  updateVisibility() {
    this.layerObjects.forEach((group) => {
      const { layer, label } = group.userData;
      group.visible = this.visibleClasses.has(layer.cls) && (!layer.underlying || this.showUnderlying);
      label.visible = this.showLabels && layer.cls !== "X" && this.canvas.clientWidth >= 640;
    });
    this.requestRender();
  }

  setView(view, animate = true) {
    if (!this.renderer || !this.scenario) {
      this.currentView = view;
      return;
    }
    this.currentView = view;
    const range = this.scenario.range;
    const presets = {
      perspective: {
        position: new THREE.Vector3(range * 1.35, range * 0.92, range * 1.45),
        target: new THREE.Vector3(0, Math.min(7, altitudeToWorld(this.scenario.altitudeMax) * 0.32), 0),
      },
      side: {
        position: new THREE.Vector3(range * 2.15, altitudeToWorld(this.scenario.altitudeMax) * 0.38, 0.01),
        target: new THREE.Vector3(0, altitudeToWorld(this.scenario.altitudeMax) * 0.34, 0),
      },
      top: {
        position: new THREE.Vector3(0.01, range * 2.45, 0.01),
        target: new THREE.Vector3(0, 0, 0),
      },
    };
    const preset = presets[view] ?? presets.perspective;
    this.moveCamera(preset.position, preset.target, animate);
  }

  moveCamera(position, target, animate) {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!animate || reduceMotion) {
      this.camera.position.copy(position);
      this.controls.target.copy(target);
      this.controls.update();
      this.requestRender();
      return;
    }

    const startPosition = this.camera.position.clone();
    const startTarget = this.controls.target.clone();
    const startedAt = performance.now();
    const duration = 520;

    const tick = (now) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - (1 - progress) ** 3;
      this.camera.position.lerpVectors(startPosition, position, eased);
      this.controls.target.lerpVectors(startTarget, target, eased);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  reportView() {
    if (!this.camera || !this.onViewChange) return;
    const direction = this.camera.position.clone().sub(this.controls.target);
    const degrees = (THREE.MathUtils.radToDeg(Math.atan2(direction.x, direction.z)) + 360) % 360;
    this.onViewChange(Math.round(degrees));
  }
}
