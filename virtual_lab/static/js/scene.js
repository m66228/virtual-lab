/* Общая 3D-сцена: используется в Next.js и в локальном Flask-проекте. */
(function (global) {
  'use strict';
  let T;
  const palette = { purple: '#8e66c6', dark: '#7956b3', coral: '#da927d', mint: '#79b198', teal: '#6db4b6', gold: '#e9bf6c', cream: '#f6f1ec', pink: '#d993b9' };
  class VirtualLabScene {
    constructor(container, options) {
      if (!global.THREE) throw new Error('Three.js не загрузился');
      T = this.T = global.THREE;
      this.container = container;
      this.options = options || {};
      this.mode = this.options.mode || 'experiment';
      this.subject = this.options.subject || 'physics';
      this.state = { running: false, parameters: {}, result: {} };
      this.items = []; this.connections = []; this.visual = {}; this.selectedIds = [];
      this.disposed = false; this.animations = []; this.itemGroups = new Map();
      this.scene = new T.Scene();
      this.scene.background = new T.Color('#f7f5fb');
      this.camera = new T.PerspectiveCamera(39, 1, 0.1, 100);
      this.camera.position.set(8, 7, 10);
      this.target = new T.Vector3(0, 0.8, 0);
      this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
      this.renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 1.8));
      this.renderer.outputEncoding = T.sRGBEncoding;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = T.PCFSoftShadowMap;
      this.renderer.toneMapping = T.NoToneMapping;
      this.renderer.toneMappingExposure = 1;
      this.renderer.setClearColor('#f7f5fb', 1);
      this.renderer.domElement.setAttribute('aria-label', 'Интерактивная 3D-лаборатория. Перетаскивай фон для вращения камеры, используй колесо для масштаба.');
      this.renderer.domElement.setAttribute('role', 'img');
      container.appendChild(this.renderer.domElement);
      this.world = new T.Group(); this.scene.add(this.world);
      this.scene.add(new T.HemisphereLight('#ffffff', '#e4d4f2', 0.23));
      const key = new T.DirectionalLight('#fffaf4', 0.35); key.position.set(4, 8, 5); key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -7; key.shadow.camera.right = 7; key.shadow.camera.top = 7; key.shadow.camera.bottom = -7; key.shadow.normalBias = 0.025; this.scene.add(key);
      const fill = new T.DirectionalLight('#e9e5ff', 0.15); fill.position.set(-5, 3, -4); this.scene.add(fill);
      const floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.ShadowMaterial({ color: '#b39ac6', opacity: 0.1 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.04; floor.receiveShadow = true; this.scene.add(floor);
      const grid = new T.GridHelper(22, 26, '#e0d6ec', '#e8e0f0'); grid.material.opacity = 0.38; grid.material.transparent = true; grid.position.y = -0.028; this.scene.add(grid); this.grid = grid;
      this.raycaster = new T.Raycaster(); this.pointer = new T.Vector2(); this.drag = null; this.startTime = performance.now();
      this.bindEvents();
      this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(container); this.resize();
      this.animate = this.animate.bind(this); this.frame = requestAnimationFrame(this.animate);
    }
    resize() {
      if (this.disposed) return;
      const rect = this.container.getBoundingClientRect(); const width = Math.max(1, rect.width), height = Math.max(1, rect.height);
      this.renderer.setSize(width, height); this.camera.aspect = width / height; this.camera.updateProjectionMatrix();
      const scale = width / height >= 1.7 ? 0.55 : width / height >= 1.1 ? 0.74 : 0.95;
      this.camera.position.copy(this.target).add(new T.Vector3(8, 6.2, 9).multiplyScalar(scale));
      this.camera.lookAt(this.target);
    }
    material(color, options) { const settings = { color }; Object.entries(options || {}).forEach(([key, value]) => { if (key !== 'roughness' && key !== 'metalness') settings[key] = value; }); return new T.MeshLambertMaterial(settings); }
    mesh(geometry, color, parent, position, materialOptions) {
      const mesh = new T.Mesh(geometry, this.material(color, materialOptions)); mesh.castShadow = true; mesh.receiveShadow = true;
      if (position) mesh.position.set(position[0], position[1], position[2]); (parent || this.world).add(mesh); return mesh;
    }
    box(w, h, d, color, parent, position, materialOptions) {
      const shape = new T.Shape(), r = Math.min(w, h, d, 0.18) * 0.2, x = -w / 2, y = -h / 2;
      shape.moveTo(x + r, y); shape.lineTo(x + w - r, y); shape.quadraticCurveTo(x + w, y, x + w, y + r); shape.lineTo(x + w, y + h - r); shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h); shape.lineTo(x + r, y + h); shape.quadraticCurveTo(x, y + h, x, y + h - r); shape.lineTo(x, y + r); shape.quadraticCurveTo(x, y, x + r, y);
      const geometry = new T.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 3, steps: 1 }); geometry.translate(0, 0, -d / 2);
      return this.mesh(geometry, color, parent, position, materialOptions);
    }
    cylinder(rt, rb, h, color, parent, position, options) { return this.mesh(new T.CylinderGeometry(rt, rb, h, 40), color, parent, position, options); }
    sphere(r, color, parent, position, options) { return this.mesh(new T.SphereGeometry(r, 24, 18), color, parent, position, options); }
    torus(r, tube, color, parent, position, options) { return this.mesh(new T.TorusGeometry(r, tube, 12, 48), color, parent, position, options); }
    group(position, parent) { const g = new T.Group(); if (position) g.position.set(position[0], position[1], position[2]); (parent || this.world).add(g); return g; }
    label(text, color, position, parent, scale) {
      const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 88; const context = canvas.getContext('2d');
      context.font = '700 38px Manrope, Arial, sans-serif'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillStyle = color || '#9471b8'; context.fillText(String(text), 160, 44);
      const texture = new T.CanvasTexture(canvas); texture.encoding = T.sRGBEncoding;
      const sprite = new T.Sprite(new T.SpriteMaterial({ map: texture, transparent: true, depthTest: false })); sprite.position.set(position[0], position[1], position[2]); sprite.scale.set((scale || 1) * 1.35, (scale || 1) * 0.37, 1); (parent || this.world).add(sprite); return sprite;
    }
    wire(points, color, parent, thickness) {
      const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(p[0], p[1], p[2])));
      return this.mesh(new T.TubeGeometry(curve, 48, thickness || 0.038, 8, false), color || palette.dark, parent);
    }
    clearWorld() {
      this.world.traverse(object => { if (object.geometry) object.geometry.dispose(); if (object.material) { const materials = Array.isArray(object.material) ? object.material : [object.material]; materials.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); } });
      this.world.clear(); this.animations = []; this.itemGroups.clear();
    }
    platform(color) {
      this.cylinder(2.8, 2.85, 0.13, color || '#ddcbee', this.world, [0, 0.05, 0]);
      const ring = this.torus(2.7, 0.018, '#cbb8de', this.world, [0, 0.13, 0]); ring.rotation.x = Math.PI / 2;
    }
    battery(color) {
      const g = this.group(); this.box(0.82, 1.0, 0.83, color || palette.purple, g, [0, 0.58, 0]);
      this.box(0.76, 0.18, 0.8, '#dfd2f2', g, [0, 1.13, 0]);
      this.cylinder(0.12, 0.12, 0.2, palette.coral, g, [-0.22, 1.31, 0]); this.cylinder(0.12, 0.12, 0.2, '#d6d2df', g, [0.22, 1.31, 0]);
      this.label('+', '#fff', [-0.22, 0.88, 0.45], g, 0.5); this.label('−', '#fff', [0.22, 0.88, 0.45], g, 0.5); this.label('U', '#f9f4ff', [0, 0.43, 0.45], g, 0.65); return g;
    }
    resistor() {
      const g = this.group(); this.box(1.28, 0.16, 0.16, '#c7b6da', g, [0, 0.25, 0]);
      const body = this.cylinder(0.23, 0.23, 0.83, palette.coral, g, [0, 0.25, 0]); body.rotation.z = Math.PI / 2;
      [-0.25, -0.06, 0.2].forEach((x, i) => { const band = this.cylinder(0.235, 0.235, 0.085, ['#9674bd', '#f0d7a1', '#ad6d6b'][i], g, [x, 0.25, 0]); band.rotation.z = Math.PI / 2; });
      return g;
    }
    lamp(lit) {
      const g = this.group(); this.cylinder(0.4, 0.46, 0.2, '#b499da', g, [0, 0.18, 0]); this.cylinder(0.085, 0.085, 0.7, '#ab91c7', g, [0, 0.62, 0]); this.cylinder(0.23, 0.26, 0.22, '#d6b887', g, [0, 1.04, 0]);
      const bulb = this.sphere(0.42, lit ? '#f6d386' : '#e3c48e', g, [0, 1.5, 0], { transparent: true, opacity: 0.94, emissive: lit ? '#eeb653' : '#c9a462', emissiveIntensity: lit ? 0.55 : 0.03 });
      this.wire([[-0.13, 1.2, 0], [-0.08, 1.45, 0], [0.1, 1.48, 0], [0.14, 1.2, 0]], '#ca9959', g, 0.025);
      if (lit) { const light = new T.PointLight('#ffd38a', 0.85, 5); light.position.set(0, 1.5, 0); g.add(light); }
      g.userData.bulb = bulb; return g;
    }
    meter(letter, value) {
      const g = this.group(); this.box(1.1, 0.22, 0.84, '#b99bdc', g, [0, 0.23, 0]); this.box(0.18, 0.7, 0.18, '#ab90c7', g, [0, 0.67, 0]); this.box(1.15, 1.16, 0.4, '#b89bd8', g, [0, 1.33, 0]);
      const dial = this.cylinder(0.45, 0.45, 0.06, '#fffcf7', g, [0, 1.33, 0.25]); dial.rotation.x = Math.PI / 2;
      const rim = this.torus(0.45, 0.028, '#ddcde9', g, [0, 1.33, 0.28]);
      for (let i = 0; i < 9; i++) { const angle = (i / 8) * Math.PI * 1.4 - Math.PI * 0.2; const tick = this.box(0.025, 0.075, 0.015, '#a998ba', g, [Math.cos(angle) * 0.35, 1.33 + Math.sin(angle) * 0.35, 0.295]); tick.rotation.z = angle - Math.PI / 2; }
      const needle = this.group([0, 1.3, 0.32], g); this.box(0.032, 0.32, 0.025, '#c28399', needle, [0, 0.13, 0]); this.sphere(0.065, '#8e6cab', g, [0, 1.3, 0.34]); needle.rotation.z = 1.05 - Math.min(1, (value || 0) / 5) * 2.1;
      this.label(letter, '#9670b6', [0, 1.1, 0.34], g, 0.4); g.userData.needle = needle; return g;
    }
    flask(color, scale) {
      const g = this.group(); g.scale.setScalar(scale || 1);
      const glass = this.material('#b9dce0', { transparent: true, opacity: 0.29, roughness: 0.12, metalness: 0.03, side: T.DoubleSide, depthWrite: false });
      const body = new T.Mesh(new T.CylinderGeometry(0.28, 0.68, 1.16, 48, 1, true), glass); body.position.y = 0.82; g.add(body);
      const neck = new T.Mesh(new T.CylinderGeometry(0.27, 0.27, 0.68, 40, 1, true), glass); neck.position.y = 1.73; g.add(neck);
      this.cylinder(0.69, 0.69, 0.07, '#c4dfe3', g, [0, 0.23, 0], { transparent: true, opacity: 0.5 });
      const rim = this.torus(0.27, 0.045, '#c5dce0', g, [0, 2.07, 0], { transparent: true, opacity: 0.75 }); rim.rotation.x = Math.PI / 2;
      const liquid = this.cylinder(0.36, 0.6, 0.74, color || palette.teal, g, [0, 0.62, 0], { transparent: true, opacity: 0.91, roughness: 0.2 });
      const surface = this.torus(0.36, 0.025, '#bde8de', g, [0, 1, 0], { transparent: true, opacity: 0.55 }); surface.rotation.x = Math.PI / 2;
      for (let i = 0; i < 6; i++) { const bubble = this.sphere(0.045 + (i % 3) * 0.018, '#d8fff4', g, [Math.sin(i * 3) * 0.33, 0.4 + i * 0.1, Math.cos(i * 2) * 0.23], { transparent: true, opacity: 0.65 }); this.animations.push({ object: bubble, type: 'bubble', base: bubble.position.clone(), phase: i }); }
      g.userData.liquid = liquid; return g;
    }
    testTube(color, height) {
      const g = this.group(), h = height || 1.8;
      const tube = this.cylinder(0.21, 0.21, h, '#c4e2e5', g, [0, h / 2 + 0.15, 0], { transparent: true, opacity: 0.3, roughness: 0.12, depthWrite: false });
      this.cylinder(0.17, 0.17, h * 0.58, color || palette.pink, g, [0, h * 0.29 + 0.2, 0], { transparent: true, opacity: 0.85, roughness: 0.2 });
      this.sphere(0.21, '#c4e2e5', g, [0, 0.15, 0], { transparent: true, opacity: 0.45 });
      const rim = this.torus(0.21, 0.03, '#c4dce2', g, [0, h + 0.15, 0]); rim.rotation.x = Math.PI / 2; return g;
    }
    reagentBottle(color, text) {
      const g = this.group(); this.box(0.73, 1.1, 0.65, '#eeeaf3', g, [0, 0.67, 0]); this.box(0.62, 0.8, 0.64, color, g, [0, 0.67, 0]);
      this.cylinder(0.21, 0.21, 0.32, '#ece6f1', g, [0, 1.36, 0]); this.cylinder(0.25, 0.25, 0.19, '#a88ac7', g, [0, 1.59, 0]); this.label(text || 'HCl', '#7c6594', [0, 0.72, 0.35], g, 0.65); return g;
    }
    burner() {
      const g = this.group(); this.cylinder(0.53, 0.6, 0.24, '#c59ce0', g, [0, 0.22, 0]); this.cylinder(0.12, 0.12, 0.5, '#d8c8e3', g, [0, 0.58, 0]);
      const flame = this.mesh(new T.ConeGeometry(0.21, 0.66, 24), '#f2bb7f', g, [0, 1.1, 0], { emissive: '#f2a66a', emissiveIntensity: 0.35, transparent: true, opacity: 0.85 }); this.animations.push({ object: flame, type: 'flame', base: flame.position.clone(), phase: 0 }); return g;
    }
    molecule(colors) {
      const g = this.group(); colors.forEach((color, i) => { const angle = i / colors.length * Math.PI * 2; const position = [Math.cos(angle) * 0.95, 1.2 + Math.sin(angle) * 0.35, Math.sin(angle) * 0.6]; this.sphere(i === 0 ? 0.42 : 0.33, color, g, position); if (i) this.wire([[0, 1.2, 0], position], '#d1c4dd', g, 0.07); }); this.sphere(0.4, '#ad90cd', g, [0, 1.2, 0]); return g;
    }
    robot() {
      const g = this.group(); this.box(1.1, 0.86, 0.84, '#baa1db', g, [0, 0.98, 0]); this.box(1.2, 0.9, 0.97, '#e8e0f0', g, [0, 1.84, 0]);
      this.box(0.29, 0.26, 0.06, '#6c557e', g, [-0.27, 1.88, 0.52]); this.box(0.29, 0.26, 0.06, '#6c557e', g, [0.27, 1.88, 0.52]); this.box(0.4, 0.06, 0.08, '#ad8dcc', g, [0, 1.53, 0.53]);
      this.cylinder(0.05, 0.05, 0.35, '#a88abc', g, [0, 2.45, 0]); this.sphere(0.15, '#edb97e', g, [0, 2.66, 0]);
      const wheels = []; [-0.61, 0.61].forEach(x => { const wheel = this.cylinder(0.35, 0.35, 0.24, '#7e668e', g, [x, 0.4, 0]); wheel.rotation.z = Math.PI / 2; wheels.push(wheel); this.box(0.32, 0.5, 0.35, '#ae91cb', g, [x * 1.23, 1.03, 0]); });
      g.userData.wheels = wheels; return g;
    }
    circuit() {
      const p = this.state.parameters, r = this.state.result, lit = (r.value || 0) > 0;
      const battery = this.battery(); battery.position.set(-2.05, 0.16, 0.75); this.label(`${p.u || 6} В`, '#9773b6', [0, 1.8, 0.3], battery, 0.75);
      const resistor = this.resistor(); resistor.position.set(-0.55, 0.22, -1.15); this.label('R', '#a17dbe', [0, 0.85, 0.2], resistor, 0.6);
      const meter = this.meter('A', r.value); meter.position.set(1.5, 0.16, -1.0); this.label(`${(r.value || 0).toFixed(2)} А`, '#9973b6', [0, 2.2, 0.2], meter, 0.7);
      const lamp = this.lamp(lit); lamp.position.set(1.58, 0.16, 1.05); this.animations.push({ object: lamp.userData.bulb, type: 'glow' });
      this.wire([[-2.05, 0.28, 1.1], [-2.55, 0.23, 1.3], [-2.5, 0.23, -1.45], [-1.2, 0.23, -1.45], [0, 0.23, -1.45], [2.3, 0.23, -1.4], [2.3, 0.23, 1.45], [-1.9, 0.23, 1.4], [-2.05, 0.5, 1.1]], '#a080c8', this.world, 0.045);
      this.wire([[-1.1, 0.5, -1.15], [-0.85, 0.26, -1.15], [0, 0.26, -1.15], [1.5, 0.27, -0.65]], '#a080c8');
      this.wire([[1.8, 0.32, -0.62], [2.16, 0.22, -0.35], [2.16, 0.22, 0.8], [1.58, 0.27, 1.05]], '#a080c8');
      this.label('Замкнутая цепь', '#b297c7', [0, 0.25, 2.15], this.world, 1.0);
    }
    chemistryModel() {
      const { id, parameters: p, result: r } = this.state;
      let color = '#84c6b3';
      if (id === 'neutralization') color = r.value > 7.1 ? '#d997bc' : r.value < 6.9 ? '#e2a0a8' : '#83c9b2';
      if (id === 'ph') color = r.value < 3 ? '#d9899d' : '#e6b5b1';
      if (id === 'precipitation') color = '#ccd6dd';
      const flask = this.flask(color, 1.16); flask.position.set(0.45, 0.17, 0.2);
      if (id === 'decomposition' || id === 'combustion' || id === 'phase') { const burner = this.burner(); burner.position.set(0.45, 0.13, 0.2); flask.position.y = 0.98; }
      const tube = this.testTube(id === 'neutralization' ? '#e5a5b2' : '#aa9cd7', 1.8); tube.position.set(-1.6, 0.2, 0.65); this.box(1.05, 0.18, 0.88, '#d3e6dc', this.world, [-1.6, 0.22, 0.65]);
      const bottle = this.reagentBottle('#abc5d3', id === 'neutralization' ? 'NaOH' : 'H₂O'); bottle.position.set(1.94, 0.14, -0.95);
      if (id === 'hydrocarbons' || id === 'equilibrium' || id === 'polymers') { const molecule = this.molecule(['#b49bd8', '#e3a98e', '#8abdb0', '#d9a2bc']); molecule.position.set(-1.55, 0.25, -0.95); }
      if (id === 'precipitation' || id === 'mixtures') { this.cylinder(0.48, 0.56, 0.17, '#f7f8f8', flask, [0, 0.26, 0]); for (let i = 0; i < 14; i++) this.sphere(0.055, '#f6f6fa', flask, [Math.sin(i * 2) * 0.38, 0.31, Math.cos(i * 3) * 0.35]); }
      if (id === 'electrolysis' || id === 'metals') { const tank = this.group([-1.55, 0.25, -0.85]); this.box(1.3, 0.1, 1.1, '#d5e4e8', tank, [0, 0.1, 0]); this.box(1.22, 0.9, 1.02, '#9bc6d7', tank, [0, 0.65, 0]); [-0.35, 0.35].forEach((x, i) => { this.box(0.12, 1.6, 0.2, i ? '#cc977c' : '#a58bc1', tank, [x, 1.0, 0]); this.label(i ? 'Cu' : '+', '#8b6b9e', [x, 1.95, 0], tank, 0.5); }); }
      this.label(r.displayValue ? `${r.displayValue}${r.unit ? ' ' + r.unit : ''}` : `${Number(r.value || 0).toFixed(2)} ${r.unit || ''}`, '#82a896', [0.45, 2.65, 0.4], this.world, 1.05);
      if (id === 'neutralization') this.label('Индикатор', '#af93ba', [1.93, 2.04, -0.7], this.world, 0.8);
      if (id === 'phase' && r.displayValue === 'Твёрдое') { const ice = this.box(0.65, 0.75, 0.6, '#c5e0ed', this.world, [0.45, 0.72, 0.2]); this.label('Твёрдое тело', '#8babbc', [0, 1.1, 0], ice, 0.9); }
    }
    physicsModel() {
      const { id, kind, parameters: p, result: r } = this.state;
      if (['ohm', 'series', 'parallel'].includes(kind)) { this.circuit(); return; }
      if (['force', 'newton', 'kinematics', 'charge'].includes(kind)) {
        this.box(4.8, 0.14, 1.25, '#d8c8eb', this.world, [0, 0.23, 0.6]);
        const cube = this.box(1.1, 1.0, 1.05, '#dfab9a', this.world, [-1.35, 0.82, 0.6]); this.label('m', '#fff7f0', [0, 0.1, 0.56], cube, 0.75); this.animations.push({ object: cube, type: 'move', base: cube.position.clone() });
        const arrow = this.group([0, 1.03, 0.6]); this.box(1.65, 0.14, 0.14, '#b296d4', arrow, [0, 0, 0]); const tip = this.mesh(new T.ConeGeometry(0.25, 0.5, 3), '#b296d4', arrow, [1.0, 0, 0]); tip.rotation.z = -Math.PI / 2; this.label('F', '#a180c0', [0.6, 0.55, 0], arrow, 0.9);
        if (kind === 'force') { const meter = this.meter('F', r.value); meter.position.set(1.75, 0.15, -1.2); this.label(`${r.value || 0} Н`, '#a281bb', [0, 2.1, 0.2], meter, 0.75); }
        if (kind === 'charge') { for (let i = 0; i < 5; i++) this.wire([[-2.2 + i * 1.1, 1.3, -1.3], [-2.2 + i * 1.1, 1.3, 1.7]], '#cbb4df', this.world, 0.02); }
        this.label(id === 'kinematics' ? 'Равноускоренное движение' : 'Сила и движение', '#ad91c3', [0, 0.35, 1.75], this.world, 1.1); return;
      }
      if (kind === 'circular') {
        const ring = this.torus(1.65, 0.045, '#b596d7', this.world, [0, 0.25, 0]); ring.rotation.x = Math.PI / 2;
        this.cylinder(0.13, 0.22, 0.7, '#c3abdb', this.world, [0, 0.46, 0]); this.label('r', '#a98abd', [0.7, 0.3, 0.6], this.world, 0.8);
        const ball = this.sphere(0.35, '#e0a18e', this.world, [1.65, 0.7, 0]); this.animations.push({ object: ball, type: 'orbitBall', base: ball.position.clone() }); this.label('aц', '#9d7db9', [0, 1.75, 0], this.world, 1.0); return;
      }
      if (kind === 'buoyancy' || kind === 'molecules' || kind === 'density' || kind === 'pressure' || kind === 'heat' || kind === 'efficiency') {
        if (kind === 'pressure') {
          this.box(2.3, 0.24, 2.1, '#e3b198', this.world, [0, 0.31, 0]); this.box(1.7, 1.6, 1.5, '#c4a5dc', this.world, [0, 1.22, 0]); this.label('F', '#a07cbb', [0, 2.3, 0], this.world, 1.1);
          [-0.5, 0, 0.5].forEach(x => { this.wire([[x, 2.95, 0], [x, 2.1, 0]], '#d39893'); const cone = this.mesh(new T.ConeGeometry(0.17, 0.34, 20), '#d39893', this.world, [x, 2.08, 0]); cone.rotation.z = Math.PI; }); this.label(`${Math.round(r.value || 0)} Па`, '#ac8bb9', [0, 0.2, 1.65], this.world, 1.2); return;
        }
        const tank = this.group([-0.25, 0.2, 0]);
        this.box(2.35, 1.75, 1.8, '#d0e2e8', tank, [0, 1.0, 0], { transparent: true, opacity: 0.22, depthWrite: false });
        const liquid = this.box(2.23, 1.05, 1.69, '#9ecbc8', tank, [0, 0.69, 0], { transparent: true, opacity: 0.8, roughness: 0.18 });
        const block = this.box(0.85, 0.85, 0.8, '#d5a8dc', tank, [0, kind === 'buoyancy' ? (p.p >= p.rho ? 1.5 : 0.78) : 1.3, 0]); this.label(kind === 'molecules' ? 'Газ' : 'm', '#fff6ff', [0, 0, 0.44], block, 0.6);
        for (let i = 0; i < 9; i++) { const bubble = this.sphere(0.085, '#e6f5ef', tank, [Math.sin(i * 2) * 0.8, 0.4 + (i % 4) * 0.25, Math.cos(i * 3) * 0.55]); this.animations.push({ object: bubble, type: 'particle', base: bubble.position.clone(), phase: i }); }
        if (kind === 'heat') { const burner = this.burner(); burner.position.set(-0.25, 0.12, 0); tank.position.y = 1.15; }
        const meter = this.meter(kind === 'molecules' ? 'p' : 'ρ', r.value); meter.position.set(1.9, 0.2, -0.6); this.label(kind === 'buoyancy' ? (p.p >= p.rho ? 'Плавает' : 'Тонет') : `${Number(r.value || 0).toFixed(2)} ${r.unit}`, '#9e80b0', [0, 2.6, 0], this.world, 1.0); return;
      }
      if (kind === 'magnetic') {
        const magnet = this.group([-1.6, 0.25, 0.4]); this.box(0.75, 1.5, 0.95, '#d99ca5', magnet, [0, 1.05, 0]); this.box(1.4, 0.45, 0.95, '#b298ce', magnet, [0.3, 0.5, 0]); this.box(0.6, 1.5, 0.95, '#ad9bcb', magnet, [1.03, 1.05, 0]);
        const coil = this.group([1.0, 0.4, 0.3]); for (let i = 0; i < 7; i++) { const turn = this.torus(0.82, 0.12, '#d7a386', coil, [i * 0.16 - 0.5, 1.0, 0]); turn.rotation.y = Math.PI / 2; } this.wire([[-2.0, 2.1, 0.5], [2.3, 2.1, 0.5]], '#b594cc'); this.label('B', '#a789bb', [-1.3, 2.45, 0.5], this.world, 1); this.label(`${Number(r.value || 0).toFixed(2)} Н`, '#ab8eb9', [0.9, 2.5, 0], this.world, 1.1); return;
      }
      if (kind === 'lens' || kind === 'wave' || kind === 'period') {
        if (kind === 'lens') { const lens = this.sphere(0.95, '#a4d4d2', this.world, [0, 1.3, 0], { transparent: true, opacity: 0.65 }); lens.scale.x = 0.23; this.cylinder(0.09, 0.09, 1.0, '#b9a1d1', this.world, [0, 0.69, 0]); this.box(2.9, 0.07, 0.55, '#e0d5eb', this.world, [0, 0.22, 0]); for (let i = 0; i < 3; i++) this.wire([[-2.5, 1 + i * 0.27, 0], [0, 1 + i * 0.27, 0], [1.9, 1.3, 0]], ['#d99ca8', '#bca0d9', '#e5bf8a'][i], this.world, 0.024); this.label('F', '#a28abb', [0, 2.6, 0], this.world, 0.8); }
        else { const board = this.box(3.8, 0.17, 2.1, '#e4d8ef', this.world, [0, 0.3, 0]); if (kind === 'wave') { const points = []; for (let i = 0; i < 42; i++) points.push([-1.9 + i * 0.092, 1.35 + Math.sin(i * 0.5) * 0.55, 0]); this.wire(points, '#b390d5'); this.label('λ', '#a585bb', [0, 2.4, 0], this.world, 1.1); } else { const coil = this.group([0, 0.35, 0]); for (let i = 0; i < 9; i++) { const ring = this.torus(0.6, 0.1, '#d7a58b', coil, [-1.3 + i * 0.33, 1.0, 0]); ring.rotation.y = Math.PI / 2; } const capacitor = this.battery('#9ac5c6'); capacitor.position.set(1.65, 0.2, 0.25); this.label('L', '#aa87bb', [-0.4, 2.15, 0], this.world, 1); this.label('C', '#8cadaf', [1.6, 1.95, 0], this.world, 1); } }
        return;
      }
      const atom = this.group([0, 0.25, 0]); this.sphere(0.38, '#b493d7', atom, [0, 1.45, 0]);
      for (let i = 0; i < 3; i++) { const orbit = this.torus(1.3, 0.035, '#cbb1e2', atom, [0, 1.45, 0]); orbit.rotation.set(i * 1.0, i * 0.7, i * 0.8); const electron = this.sphere(0.15, ['#e4ad98', '#95c8b6', '#b4a0d7'][i], atom, [Math.cos(i * 2) * 1.3, 1.45 + Math.sin(i * 2) * 0.7, Math.sin(i * 2) * 0.7]); this.animations.push({ object: electron, type: 'electron', base: electron.position.clone(), phase: i }); }
      this.label(kind === 'photon' ? 'Фотон и энергия' : 'Заряд и поле', '#a88abc', [0, 2.7, 0], this.world, 1.1);
    }
    informaticsModel() {
      const { kind, parameters: p, result: r } = this.state;
      if (kind === 'robot') { const robot = this.robot(); robot.position.set(0, 0.2, 0); this.animations.push({ object: robot, type: 'robot', base: robot.position.clone() }); this.box(4.5, 0.1, 2.1, '#e2d7ef', this.world, [0, 0.2, 0]); this.label('s = v · t', '#a68bbb', [0, 2.9, 0], this.world, 1.25); return; }
      if (['and', 'or', 'not', 'xor'].includes(kind)) {
        const board = this.box(3.7, 0.2, 2.1, '#e5daef', this.world, [0, 0.25, 0]);
        const aBlock = this.box(0.8, 0.8, 0.8, '#b499da', this.world, [-1.75, 0.8, 0.6]); this.label(`A = ${Math.round(p.a || 0)}`, '#fffaff', [0, 0, 0.45], aBlock, 0.8);
        if (kind !== 'not') { const bBlock = this.box(0.8, 0.8, 0.8, '#e3ad9c', this.world, [-1.75, 0.8, -0.75]); this.label(`B = ${Math.round(p.b || 0)}`, '#fffaff', [0, 0, 0.45], bBlock, 0.8); this.wire([[-1.4, 0.45, -0.75], [-0.9, 0.45, -0.75], [0, 0.45, -0.75], [0, 0.55, 0]], '#b194cf'); }
        const gate = this.box(1.25, 1.1, 1.15, '#a282cc', this.world, [0.25, 0.96, 0]); this.label({ and: 'И', or: 'ИЛИ', not: 'НЕ', xor: 'XOR' }[kind] || 'И', '#fffaff', [0, 0, 0.62], gate, 1.05);
        this.wire([[-1.35, 0.46, 0.6], [-0.9, 0.46, 0.6], [0, 0.46, 0.6]], '#ad91cc');
        this.wire([[0.87, 0.45, 0], [1.3, 0.45, 0], [1.8, 0.45, 0.55]], '#ad91cc');
        const led = this.sphere(0.38, r.value ? '#a8d5a5' : '#d0c5dd', this.world, [1.75, 0.95, 0.55], { emissive: r.value ? '#a6d79e' : '#a99abd', emissiveIntensity: r.value ? 0.45 : 0.03 }); this.label(`Q = ${r.value || 0}`, '#9b81b4', [1.75, 1.75, 0.55], this.world, 1.05); this.label('Логическая схема', '#ac90c2', [0, 0.2, 1.75], this.world, 1.0); return;
      }
      if (kind === 'binary' || kind === 'adc') { const bits = kind === 'adc' ? (p.bits || 10) : 8; for (let i = 0; i < bits; i++) { const active = Boolean(Math.round(r.value || 0) & (1 << (bits - 1 - i))); const block = this.box(0.43, 0.75, 0.8, active ? '#b298da' : '#e5dcee', this.world, [(i - (bits - 1) / 2) * 0.58, 0.6, 0]); this.label(active ? '1' : '0', active ? '#fff' : '#b29cc3', [0, 0, 0.45], block, 0.9); } this.label(String(r.value || 0), '#a789bb', [0, 2.0, 0], this.world, 1.3); return; }
      if (kind === 'network') { const left = this.robot(); left.position.set(-1.6, 0.2, 0); this.box(0.95, 0.95, 0.9, '#b39ad7', this.world, [1.75, 0.8, 0]); this.label('Данные', '#a288b8', [1.75, 1.8, 0], this.world, 1); this.wire([[-0.8, 0.5, 0], [0, 0.5, 0], [1.25, 0.5, 0]], '#d2a285'); for (let i = 0; i < 4; i++) { const packet = this.box(0.24, 0.24, 0.24, '#e7b19a', this.world, [-0.6 + i * 0.4, 0.75, 0]); this.animations.push({ object: packet, type: 'packet', base: packet.position.clone(), phase: i }); } return; }
      for (let i = 0; i < 5; i++) { const block = this.box(0.75, 0.75 + i * 0.25, 1.0, ['#b39bd7', '#e2ad9b', '#91bca9', '#c3aedf', '#e4c18e'][i], this.world, [-1.7 + i * 0.85, 0.55 + i * 0.13, 0]); this.label(String((i + 1) * 2), '#fff9ff', [0, 0.1, 0.55], block, 0.8); } this.label(r.displayValue || String(r.value || 0), '#a58ab8', [0, 2.5, 0], this.world, 1.2);
    }
    setExperiment(data) {
      this.mode = 'experiment'; this.subject = data.subject; this.state = data; this.clearWorld(); this.platform(data.subject === 'chemistry' ? '#e6efe9' : '#ece4f5');
      if (data.subject === 'physics') this.physicsModel(); else if (data.subject === 'chemistry') this.chemistryModel(); else this.informaticsModel();
    }
    createItem(item) {
      const g = this.group([item.x, 0.15, item.z]); g.userData.itemId = item.id; const type = item.type;
      if (type === 'battery' || type === 'capacitor') { const obj = this.battery(type === 'capacitor' ? '#8eafc3' : '#a58ad6'); g.add(obj); }
      else if (type === 'resistor') { const obj = this.resistor(); g.add(obj); }
      else if (type === 'lamp' || type === 'led') { const lit = (this.visual.litIds || []).includes(item.id); const obj = this.lamp(lit); obj.scale.setScalar(type === 'led' ? 0.65 : 1); g.add(obj); this.animations.push({ object: obj.userData.bulb, type: 'glow' }); }
      else if (type === 'ammeter' || type === 'voltmeter' || type === 'scales') { const obj = this.meter(type === 'ammeter' ? 'A' : type === 'scales' ? 'm' : 'V', type === 'ammeter' && this.visual.effect === 'light' ? 1.5 : 0); g.add(obj); }
      else if (type === 'flask' || sandboxReagent(type)) {
        const definition = (this.options.catalog || []).find(d => d.type === type); let color = definition ? definition.color : '#8ec6b7';
        if (definition?.reagent) this.label(type === 'carbonate' ? 'NaHCO₃' : type === 'base' ? 'NaOH' : type === 'barium' ? 'BaCl₂' : type === 'sulfate' ? 'Na₂SO₄' : type === 'oxide' ? 'CaO' : type === 'water' ? 'H₂O' : 'HCl', '#76598f', [0, 1.95, 0.2], g, 0.82);
        if ((this.visual.mixedIds || []).includes(item.id) && this.visual.color) color = this.visual.color;
        const obj = this.flask(color, type === 'tube' ? 0.8 : 0.8); g.add(obj);
        if (this.visual.effect === 'reaction' && (this.visual.mixedIds || []).includes(item.id)) {
          for (let i = 0; i < 6; i++) { const particle = this.sphere(0.075 + (i % 2) * 0.02, '#edffff', g, [Math.sin(i * 2) * 0.16, 1.25 + i * 0.11, Math.cos(i * 2) * 0.12], { transparent: true, opacity: 0.9 }); this.animations.push({ object: particle, type: 'bubble', base: particle.position.clone(), phase: i }); } if (this.visual.color === '#d7dce6') { this.cylinder(0.47, 0.52, 0.13, '#f9fafc', g, [0, 0.32, 0]); for (let i = 0; i < 12; i++) this.sphere(0.05, '#fff', g, [Math.sin(i * 2) * 0.3, 0.42, Math.cos(i * 3) * 0.3]); } }
      }
      else if (type === 'tube' || type === 'testtube') { const obj = this.testTube('#a89cd4', 1.7); g.add(obj); this.box(0.88, 0.15, 0.78, '#c4dfcf', g, [0, 0.12, 0]); }
      else if (type === 'burner') { const obj = this.burner(); g.add(obj); }
      else if (type === 'heater') { this.box(1.3, 0.25, 1.25, '#a18bbd', g, [0, 0.28, 0]); this.cylinder(0.44, 0.44, 0.1, '#d3c5e0', g, [0, 0.46, 0]); this.sphere(0.09, '#e3a58b', g, [0.48, 0.5, 0.45]); }
      else if (type === 'stand') { this.box(1.1, 0.18, 1.0, '#c7bed4', g, [0, 0.22, 0]); this.cylinder(0.07, 0.07, 2.2, '#b6a4c6', g, [-0.35, 1.35, 0]); this.box(0.8, 0.13, 0.13, '#b6a4c6', g, [0, 1.73, 0]); }
      else if (type === 'motor' || type === 'infoMotor') { this.box(1.15, 1.0, 1.0, '#b7a0d2', g, [0, 0.75, 0]); const axle = this.cylinder(0.12, 0.12, 0.7, '#c8b7d9', g, [0.76, 0.75, 0]); axle.rotation.z = Math.PI / 2; const wheel = this.group([1.16, 0.75, 0], g); this.box(0.16, 1.1, 0.2, '#e2aa91', wheel, [0, 0, 0]); this.box(0.16, 0.2, 1.1, '#e2aa91', wheel, [0, 0, 0]); g.userData.wheel = wheel; }
      else if (type === 'magnet') { [-0.45, 0.45].forEach((x, i) => this.box(0.55, 1.1, 0.7, i ? '#a699cf' : '#d797a5', g, [x, 0.8, 0])); }
      else if (type === 'coil') { for (let i = 0; i < 6; i++) { const ring = this.torus(0.55, 0.13, '#d5a185', g, [-0.6 + i * 0.24, 0.8, 0]); ring.rotation.y = Math.PI / 2; } }
      else if (type === 'lens') { const lens = this.sphere(0.8, '#9dd0ce', g, [0, 1.2, 0], { transparent: true, opacity: 0.65 }); lens.scale.x = 0.22; this.cylinder(0.1, 0.1, 0.9, '#baa1d0', g, [0, 0.6, 0]); this.box(1.2, 0.15, 0.8, '#b8a0cf', g, [0, 0.15, 0]); }
      else if (type === 'prism') { this.mesh(new T.ConeGeometry(0.8, 1.5, 3), '#bfa4dc', g, [0, 1.0, 0], { transparent: true, opacity: 0.7 }); this.box(1.3, 0.15, 1.0, '#ddcee9', g, [0, 0.15, 0]); }
      else if (type === 'robot') { const obj = this.robot(); g.add(obj); this.animations.push({ object: obj, type: 'sandboxRobot', base: obj.position.clone() }); }
      else if (type === 'inputA' || type === 'inputB' || type === 'switch') { this.box(1.1, 0.38, 0.95, '#c0a6db', g, [0, 0.45, 0]); const on = type === 'inputA' ? this.visual.a : type === 'inputB' ? this.visual.b : item.closed !== false; const knob = this.cylinder(0.22, 0.22, 0.25, on ? '#a4caa8' : '#e2a7a8', g, [0, 0.83, 0]); this.label(type === 'inputA' ? `A = ${this.visual.a || 0}` : type === 'inputB' ? `B = ${this.visual.b || 0}` : on ? 'Замкнут' : 'Разомкнут', '#9372ae', [0, 1.45, 0], g, 1); }
      else if (['and', 'or', 'not', 'code', 'variable', 'condition', 'loop', 'sensor'].includes(type)) { const definition = (this.options.catalog || []).find(d => d.type === type); this.box(1.1, 1.05, 1.0, definition ? definition.color : '#b6a0d2', g, [0, 0.8, 0]); const names = { and: 'И', or: 'ИЛИ', not: 'НЕ', code: '{ }', variable: 'x', condition: '?', loop: '↻', sensor: 'Датчик' }; this.label(names[type] || type, '#fff9ff', [0, 0.9, 0.57], g, 0.95); }
      else if (type === 'wire') { this.wire([[-0.8, 0.2, 0], [-0.4, 0.35, 0.2], [0.4, 0.35, -0.2], [0.8, 0.2, 0]], '#a381ca', g, 0.1); }
      else { this.box(1.1, 0.8, 0.95, '#b5a1cc', g, [0, 0.66, 0]); this.label(type === 'indicator' ? 'pH' : '+', '#fff', [0, 0.68, 0.52], g, 0.8); }
      const selected = this.selectedIds.includes(item.id);
      const ring = this.torus(0.87, selected ? 0.055 : 0.018, selected ? '#9466c8' : '#ded1ec', g, [0, 0.04, 0]); ring.rotation.x = Math.PI / 2;
      this.itemGroups.set(item.id, g); return g;
    }
    setSandbox(items, connections, visual, selectedIds) {
      this.mode = 'sandbox'; this.items = items || []; this.connections = connections || []; this.visual = visual || {}; this.selectedIds = selectedIds || [];
      this.clearWorld(); this.grid.visible = true;
      this.items.forEach(item => this.createItem(item));
      this.connections.forEach(connection => { const a = this.items.find(i => i.id === connection.from), b = this.items.find(i => i.id === connection.to); if (a && b) this.wire([[a.x, 0.26, a.z], [(a.x + b.x) / 2, 0.3, (a.z + b.z) / 2], [b.x, 0.26, b.z]], '#9775bb', this.world, 0.052); });
      if (this.mode === 'sandbox' && this.visual.effect === 'reaction' && this.visual.value) this.label(this.visual.value, '#7956a2', [0, 2.45, 0.6], this.world, 1.05);
    }
    setRunning(running) { this.state.running = running; }
    zoom(factor) { const offset = this.camera.position.clone().sub(this.target); offset.multiplyScalar(factor); if (offset.length() > 4 && offset.length() < 26) this.camera.position.copy(this.target).add(offset); this.camera.lookAt(this.target); }
    setCamera(view) {
      this.target.set(0, view === 'top' ? 0 : 0.8, 0);
      this.camera.position.set(view === 'top' ? 0.01 : 4.4, view === 'top' ? 8.5 : 4.2, view === 'top' ? 0.01 : 5.5); this.camera.lookAt(this.target);
    }
    hit(event) {
      const rect = this.renderer.domElement.getBoundingClientRect(); this.pointer.x = (event.clientX - rect.left) / rect.width * 2 - 1; this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera); const hits = this.raycaster.intersectObjects(this.world.children, true);
      for (const intersection of hits) { let object = intersection.object; while (object) { if (object.userData.itemId) return object.userData.itemId; object = object.parent; } } return null;
    }
    bindEvents() {
      const canvas = this.renderer.domElement;
      this.onDown = event => { const hit = this.hit(event); this.drag = { x: event.clientX, y: event.clientY, hit, camera: this.camera.position.clone(), moved: false, originalItem: hit ? this.itemGroups.get(hit) : null }; if (this.drag.originalItem) this.drag.itemPosition = this.drag.originalItem.position.clone(); canvas.setPointerCapture(event.pointerId); };
      this.onMove = event => {
        if (!this.drag) return; const dx = event.clientX - this.drag.x, dy = event.clientY - this.drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 5) this.drag.moved = true;
        if (!this.drag.moved) return;
        if (this.mode === 'sandbox' && this.drag.originalItem) {
          const rect = canvas.getBoundingClientRect(); this.pointer.x = (event.clientX - rect.left) / rect.width * 2 - 1; this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1; this.raycaster.setFromCamera(this.pointer, this.camera);
          const point = new T.Vector3(); const plane = new T.Plane(new T.Vector3(0, 1, 0), 0.15); if (this.raycaster.ray.intersectPlane(plane, point)) this.drag.originalItem.position.set(Math.max(-4, Math.min(4, point.x)), 0.15, Math.max(-3, Math.min(3, point.z)));
        } else {
          const offset = this.drag.camera.clone().sub(this.target), spherical = new T.Spherical().setFromVector3(offset); spherical.theta -= dx * 0.007; spherical.phi = Math.max(0.15, Math.min(Math.PI / 2 - 0.05, spherical.phi - dy * 0.006)); offset.setFromSpherical(spherical); this.camera.position.copy(this.target).add(offset); this.camera.lookAt(this.target);
        }
      };
      this.onUp = event => { if (!this.drag) return; const drag = this.drag; this.drag = null; if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId); if (drag.hit && !drag.moved && this.options.onSelect) this.options.onSelect(drag.hit); if (drag.hit && drag.moved && drag.originalItem && this.options.onMove) this.options.onMove(drag.hit, drag.originalItem.position.x, drag.originalItem.position.z); };
      this.onWheel = event => { event.preventDefault(); this.zoom(event.deltaY > 0 ? 1.06 : 0.94); };
      canvas.addEventListener('pointerdown', this.onDown); canvas.addEventListener('pointermove', this.onMove); canvas.addEventListener('pointerup', this.onUp); canvas.addEventListener('pointercancel', this.onUp); canvas.addEventListener('wheel', this.onWheel, { passive: false });
    }
    animate(now) {
      if (this.disposed) return; const time = (now - this.startTime) / 1000;
      this.animations.forEach(animation => {
        const object = animation.object;
        if (animation.type === 'bubble' || animation.type === 'particle') { const active = this.mode === 'experiment' ? this.state.running : this.visual.effect === 'reaction'; object.visible = active; if (active) object.position.y = animation.base.y + Math.sin(time * 1.6 + animation.phase) * 0.13; }
        else if (animation.type === 'flame') { const active = this.mode === 'experiment' ? this.state.running : true; object.scale.y = active ? 1 + Math.sin(time * 8) * 0.1 : 0.8; }
        else if (animation.type === 'glow') { if (object.material && 'emissiveIntensity' in object.material) { const lit = this.mode === 'experiment' ? this.state.running && this.state.result.value > 0 : this.visual.litIds && this.visual.litIds.length > 0; object.material.emissiveIntensity = lit ? 0.65 + Math.sin(time * 2) * 0.06 : 0.03; } }
        else if (animation.type === 'move') { object.position.x = animation.base.x + (this.state.running ? Math.sin(time * 1.5) * 0.55 : 0); }
        else if (animation.type === 'orbitBall') { const active = this.state.running; const angle = active ? time * (this.state.parameters.v || 1) * 0.3 : 0; object.position.x = Math.cos(angle) * 1.65; object.position.z = Math.sin(angle) * 1.65; }
        else if (animation.type === 'electron') { const angle = this.state.running ? time * 1.5 + animation.phase * 2 : animation.phase * 2; object.position.x = Math.cos(angle) * 1.25; object.position.y = animation.base.y + Math.sin(angle) * 0.45; }
        else if (animation.type === 'robot' || animation.type === 'sandboxRobot') { const active = this.mode === 'experiment' ? this.state.running : this.visual.effect === 'robot'; object.position.x = animation.base.x + (active ? Math.sin(time * 1.2) * 0.6 : 0); if (object.userData.wheels && active) object.userData.wheels.forEach(w => { w.rotation.x = time * 3; }); }
        else if (animation.type === 'packet') { if (this.state.running) object.position.x = -0.8 + ((time * 0.8 + animation.phase * 0.35) % 1.8); }
      });
      this.itemGroups.forEach((group, id) => { if (group.userData.wheel && ((this.visual.litIds || []).includes(id) || this.visual.effect === 'robot')) group.userData.wheel.rotation.x = time * 4; });
      this.renderer.render(this.scene, this.camera); this.frame = requestAnimationFrame(this.animate);
    }
    dispose() {
      this.disposed = true; cancelAnimationFrame(this.frame); this.observer.disconnect(); const canvas = this.renderer.domElement;
      canvas.removeEventListener('pointerdown', this.onDown); canvas.removeEventListener('pointermove', this.onMove); canvas.removeEventListener('pointerup', this.onUp); canvas.removeEventListener('pointercancel', this.onUp); canvas.removeEventListener('wheel', this.onWheel); this.clearWorld(); this.renderer.dispose(); if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    }
  }
  function sandboxReagent(type) { return ['acid', 'base', 'barium', 'sulfate', 'oxide', 'water'].includes(type); }
  global.VirtualLabScene = VirtualLabScene;
})(window);
