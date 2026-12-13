/* The scrolling city: aerial seafront -> building site -> same building finished at dusk */
(function () {
  const T = window.THREE, K = window.KIT;
  if (!K || !K.webgl) return;
  const { clamp, lerp, smooth } = K;

  const PX = 28, PZ = 22;                       // street grid
  const coast = x => 46 + 9 * Math.sin(x * 0.022 + 0.6) + 5 * Math.sin(x * 0.047);
  const SITE = { x: 14, z: 10, w: 13, d: 9, floors: 8, fh: 2.5 };

  window.createCity = function (canvas, small) {
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    let dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75);
    const scene = new T.Scene();
    scene.fog = new T.Fog("#efe7dc", 190, 430);
    const camera = new T.PerspectiveCamera(32, 1, 1, 900);
    const night = { value: 0 }, time = { value: 0 };
    const rand = K.rng(71);

    /* ---- Light & sky ---- */
    const hemi = new T.HemisphereLight("#ffffff", "#cdbfae", 1.7);
    const sun = new T.DirectionalLight("#fff3df", 2.5);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(small ? 2048 : 4096);
    Object.assign(sun.shadow.camera, { left: -125, right: 125, top: 110, bottom: -110, near: 10, far: 420 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.12;
    scene.add(hemi, sun, sun.target);
    const skyU = { top: { value: new T.Color() }, mid: { value: new T.Color() }, low: { value: new T.Color() } };
    const sky = new T.Mesh(new T.SphereGeometry(700, 32, 16), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false, uniforms: skyU,
      vertexShader: "varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec3 d; uniform vec3 top, mid, low;
        void main(){ float h = normalize(d).y; vec3 c = mix(low, mid, smoothstep(-0.02, 0.16, h)); c = mix(c, top, smoothstep(0.12, 0.6, h));
        gl_FragColor = vec4(c, 1.0); #include <colorspace_fragment>
        }`.replace("; #include", ";\n#include")
    }));
    scene.add(sky);

    /* ---- Ground: streets, pavement, seafront, sand and sea in one shader ---- */
    const ground = new T.MeshLambertMaterial({ color: "#ffffff" });
    ground.onBeforeCompile = s => {
      s.uniforms.uTime = time; s.uniforms.uNight = night;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vW; uniform float uTime, uNight;
        float band(float v, float a, float b){ float w = fwidth(v) + 1e-4; return smoothstep(a - w, a + w, v) * (1.0 - smoothstep(b - w, b + w, v)); }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
        vec2 p = vW.xz;
        float d = 46.0 + 9.0 * sin(p.x * 0.022 + 0.6) + 5.0 * sin(p.x * 0.047) - p.y;
        vec2 cellD = abs(fract(p / vec2(28.0, 22.0) + 0.5) - 0.5) * vec2(28.0, 22.0);
        vec3 pave = vec3(0.72, 0.68, 0.61), road = vec3(0.115, 0.125, 0.165), white = vec3(0.8, 0.78, 0.74);
        float fade = 1.0 - smoothstep(0.12, 0.5, fwidth(p.x) + fwidth(p.y));
        vec3 c = pave;
        float inland = smoothstep(13.9, 14.1, d);
        float rd = max(band(cellD.x, -9.0, 2.5), band(cellD.y, -9.0, 2.5)) * inland;
        c = mix(c, road, rd);
        float lane = band(cellD.x, -9.0, 0.09) * step(4.5, cellD.y) * step(fract(p.y / 2.6), 0.5) + band(cellD.y, -9.0, 0.09) * step(4.5, cellD.x) * step(fract(p.x / 2.6), 0.5);
        float zebra = band(cellD.x, -9.0, 2.2) * band(cellD.y, 2.9, 4.2) * step(fract(p.x * 0.9), 0.5) + band(cellD.y, -9.0, 2.2) * band(cellD.x, 2.9, 4.2) * step(fract(p.y * 0.9), 0.5);
        c = mix(c, white, clamp(lane + zebra, 0.0, 1.0) * inland * fade * step(19.0, d));
        c = mix(c, road, band(d, 11.0, 17.0));
        c = mix(c, white, band(d, 13.9, 14.1) * step(fract(p.x / 3.0), 0.55) * fade);
        c = mix(c, vec3(0.78, 0.7, 0.6), band(d, 7.0, 11.0));
        c = mix(c, vec3(0.8, 0.62, 0.38), band(d, -2.0, 7.0));
        float wave = 0.7 * sin(p.x * 0.23 + uTime * 0.7) + 0.5 * sin(p.x * 0.09 - uTime * 0.4);
        float sea = 1.0 - smoothstep(-0.15, 0.15, d + wave * 0.6);
        vec3 water = mix(vec3(0.13, 0.62, 0.72), vec3(0.03, 0.27, 0.5), smoothstep(0.0, 55.0, -d));
        water += 0.018 * sin(p.x * 0.5 + p.y * 0.9 + uTime) * fade;
        float foam = band(d + wave * 0.6, -0.9, 0.2) + 0.5 * band(d + wave + 1.2 * sin(uTime * 0.5), -4.6, -4.1);
        c = mix(c, mix(water, vec3(0.95), clamp(foam, 0.0, 1.0)), sea);
        diffuseColor.rgb = c;`);
    };
    const plane = new T.Mesh(new T.PlaneGeometry(1100, 1100).rotateX(-Math.PI / 2), ground);
    plane.receiveShadow = true; scene.add(plane);

    /* ---- Buildings ---- */
    const walls = new K.Batch(K.geo.box, K.facade({ night, lit: 0.46 }));
    const solid = new K.Batch(K.geo.box, new T.MeshLambertMaterial());
    const tanks = new K.Batch(K.geo.cylLow, new T.MeshLambertMaterial());
    const tiles = new K.Batch(K.geo.roof, new T.MeshLambertMaterial());
    const vc = () => new T.MeshLambertMaterial({ vertexColors: true });
    const trees = new K.Batch(K.parts.tree(), vc()), cedars = new K.Batch(K.parts.cedar(), vc()), palms = new K.Batch(K.parts.palm(), vc());
    const stone = ["#f4ede1", "#e9dfcf", "#ffffff", "#ddd5c9", "#f0dfc6", "#d3d6da", "#ecd3bb", "#f7f3ec"];
    const greens = ["#5fae48", "#74c053", "#4c9c46", "#8acb5c"];
    const pick = a => a[Math.floor(rand() * a.length)];
    const tops = [];

    function roofStuff(x, y, z, w, d) {
      solid.add(x, y, z, w + 0.15, 0.22, d + 0.15, 0, "#f3eee6");
      if (rand() < 0.7) tanks.add(x - w * 0.25, y + 0.2, z - d * 0.22, 0.95, 1.1, 0.95, 0, rand() < 0.5 ? "#ffffff" : "#d9573c");
      if (rand() < 0.6) solid.add(x + w * 0.2, y + 0.2, z + d * 0.1, w * 0.26, 1.1, d * 0.26, 0, "#d5cfc5");
      if (rand() < 0.35) solid.add(x + w * 0.1, y + 0.2, z - d * 0.28, w * 0.4, 0.14, d * 0.2, 0, "#2c4266");
    }
    function building(x, z, w, d, h) {
      const col = pick(stone);
      walls.add(x, 0, z, w, h, d, 0, col);
      let top = h;
      if (h < 7.5 && rand() < 0.55) { tiles.add(x, h, z, w + 0.7, 1.7, d + 0.7, 0, pick(["#d4643f", "#c9573a", "#dd7a50"])); top += 1.7; }
      else if (h > 13 && rand() < 0.5) { const e = 2.7 + rand() * 4; walls.add(x, h, z, w * 0.68, e, d * 0.68, 0, col); roofStuff(x, h + e, z, w * 0.68, d * 0.68); top += e; }
      else roofStuff(x, h, z, w, d);
      tops.push({ x, y: top, z });
    }

    for (let i = -7; i <= 6; i++) for (let j = -8; j <= 1; j++) {
      const cx = (i + 0.5) * PX, cz = (j + 0.5) * PZ;
      const free = Math.min(coast(cx - 11), coast(cx), coast(cx + 11)) - 19;
      if ((j + 1) * PZ - 3 > free) {
        for (let n = 0; n < 9; n++) { const x = cx - 11 + rand() * 22, z = cz - 8 + rand() * 16; if (z < coast(x) - 20) trees.add(x, 0, z, 1, 0.9 + rand() * 0.4, 1, rand() * 6, pick(greens)); }
        continue;
      }
      if (i === 0 && j === 0) continue;          // the building site
      const r = rand();
      const park = r < 0.13 || (i === -1 && j === 0);
      for (const [ox, oz] of [[-10.6, -7.6], [10.6, -7.6], [-10.6, 7.6], [10.6, 7.6], [0, 7.8], [0, -7.8]])
        if (rand() < 0.62) trees.add(cx + ox, 0, cz + oz, 0.72, 0.8, 0.72, rand() * 6, pick(greens));
      if (park) {
        solid.add(cx, 0, cz, 21, 0.18, 15, 0, "#7cc456");
        solid.add(cx, 0.02, cz, 21, 0.2, 1.6, 0, "#e9dcc2"); solid.add(cx, 0.03, cz, 1.6, 0.2, 15, 0, "#e9dcc2");
        for (let n = 0; n < 13; n++) {
          const x = cx + (rand() < 0.5 ? -1 : 1) * (2 + rand() * 7.6), z = cz + (rand() < 0.5 ? -1 : 1) * (1.9 + rand() * 4.8);
          (rand() < 0.4 ? cedars : trees).add(x, 0.15, z, 1.1, 1 + rand() * 0.4, 1.1, rand() * 6, "#ffffff");
          const last = trees.items[trees.items.length - 1]; if (last && last.x === x) last.color = pick(greens);
        }
      } else if (r < 0.3 && j < 0) {
        walls.add(cx, 0, cz, 20, 4, 14, 0, pick(stone)); solid.add(cx, 4, cz, 20.2, 0.2, 14.2, 0, "#e7e0d4");
        building(cx - 4.5, cz, 8.5, 9, 24 + rand() * 18); if (rand() < 0.6) building(cx + 5.6, cz, 6.5, 8, 14 + rand() * 12);
      } else {
        const nx = rand() < 0.5 ? 3 : 2, w = 20.5 / nx, d = 7.2;
        for (let a = 0; a < nx; a++) for (let b = 0; b < 2; b++) {
          if (rand() < 0.07) { trees.add(cx - 10.2 + w * (a + 0.5), 0, cz - 3.8 + b * 7.6, 1, 1, 1, 0, pick(greens)); continue; }
          const front = j === 0 ? 0.62 : 1;
          building(cx - 10.2 + w * (a + 0.5), cz - 3.8 + b * 7.6, w - 0.5, d - 0.3, (5 + Math.pow(rand(), 1.6) * 17) * front);
        }
      }
    }
    for (let x = -190; x < 190; x += 7.5) palms.add(x, 0, coast(x) - 9, 0.95, 0.9 + rand() * 0.3, 0.95, rand() * 6, "#ffffff");
    for (let n = 0; n < 46; n++) {               // parasols on the beach
      const x = -150 + rand() * 300, z = coast(x) - 2.4 - rand() * 3.4;
      solid.add(x, 0, z, 0.1, 1.2, 0.1, 0, "#ffffff"); tiles.add(x, 1.15, z, 1.5, 0.5, 1.5, 0, pick(["#ee5a3c", "#ffffff", "#2f9fc4", "#f4b63f"]));
    }

    /* ---- Pigeon Rocks (Raouche), just off the seafront ---- */
    const rockShape = new T.Shape([[-7, 0], [-6.4, 6], [-5, 9.4], [-1, 10.6], [3, 10], [6, 8], [7.2, 4], [7.6, 0], [3.4, 0], [3, 3.4], [1, 5.6], [-1.4, 4.6], [-2.6, 2], [-2.8, 0]].map(p => new T.Vector2(...p)));
    const rockGeo = new T.ExtrudeGeometry(rockShape, { depth: 4, bevelEnabled: true, bevelSize: 0.9, bevelThickness: 1.1, bevelSegments: 1 });
    const rockMat = new T.MeshLambertMaterial({ color: "#d9c19a", flatShading: true });
    const rock = new T.Mesh(rockGeo, rockMat); rock.position.set(62, -0.6, 70); rock.rotation.y = 0.5;
    const rock2 = new T.Mesh(new T.ConeGeometry(3.4, 10, 7), rockMat); rock2.position.set(78, 3.6, 68);
    [rock, rock2].forEach(m => { m.castShadow = m.receiveShadow = true; scene.add(m); });

    walls.build(scene); solid.build(scene); tanks.build(scene); tiles.build(scene); trees.build(scene); cedars.build(scene); palms.build(scene);

    /* ---- The building site: floors rise as you scroll ---- */
    const site = new T.Group(); site.position.set(SITE.x, 0, SITE.z); scene.add(site);
    const lam = (c, o = {}) => new T.MeshLambertMaterial({ color: c, ...o });
    const put = (parent, geo, mat, x, y, z, sx, sy, sz) => {
      const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
    };
    put(site, K.geo.box, lam("#e6b25e"), 0, 0, 0, 21, 0.14, 15);
    const orange = lam("#ee5a3c"), concrete = lam("#f1ece3");
    for (const [x, z, w, d] of [[0, 7.4, 21, 0.2], [0, -7.4, 21, 0.2], [10.4, 0, 0.2, 15], [-10.4, 0, 0.2, 15]]) put(site, K.geo.box, orange, x, 0.1, z, w, 1, d);
    const floors = [], clad = [], cladMat = K.facade({ color: "#fff8ee", night, lit: 0.82, style: 3, cell: [1.5, 2.5], glass: "#7f9fb5" });
    const colG = K.merge([...Array(12)].map((_, n) => [K.geo.box, "#ffffff", [-5.8 + (n % 4) * 3.87, 0, -3.9 + Math.floor(n / 4) * 3.9], [0.45, SITE.fh - 0.3, 0.45]]));
    for (let f = 0; f < SITE.floors; f++) {
      const g = new T.Group(); g.position.y = f * SITE.fh;
      put(g, colG, vc(), 0, 0, 0, 1, 1, 1);
      put(g, K.geo.box, concrete, 0, SITE.fh - 0.3, 0, SITE.w + 0.8, 0.3, SITE.d + 0.8);
      site.add(g); floors.push(g);
      clad.push(put(site, K.geo.box, cladMat, 0, f * SITE.fh + 0.02, 0, SITE.w, SITE.fh - 0.3, SITE.d));
    }
    const H = SITE.floors * SITE.fh;
    const sign = new T.Mesh(new T.PlaneGeometry(10.4, 2.6), new T.MeshBasicMaterial({ map: K.label("SFEIR", { w: 1024, h: 256, size: 236, fg: "#fff3e2" }), transparent: true, side: T.DoubleSide, fog: false }));
    sign.position.set(0, H + 1.5, 4.4); site.add(sign);

    /* Crane */
    const crane = new T.Group(); crane.position.set(-8.6, 0, -5.6); site.add(crane);
    const yellow = lam("#f2ab27");
    put(crane, K.geo.box, yellow, 0, 0, 0, 0.8, 29, 0.8);
    const arm = new T.Group(); arm.position.y = 28; crane.add(arm);
    put(arm, K.geo.box, yellow, 6.4, 0, 0, 20, 0.6, 0.6); put(arm, K.geo.box, yellow, 0, 0.5, 0, 0.6, 3, 0.6);
    put(arm, K.geo.box, lam("#5b5f70"), -3.2, -0.9, 0, 1.6, 1.3, 1.4);
    const hook = put(arm, K.geo.box, lam("#333a52"), 11, -8, 0, 0.09, 8, 0.09);
    const load = put(arm, K.geo.box, orange, 11, -9, 0, 2.2, 0.9, 1.4);

    /* ---- Traffic and boats ---- */
    const carCols = ["#ee5a3c", "#ffffff", "#2f7fb8", "#f4b63f", "#31364f", "#dfe3e6", "#ffffff"];
    const cars = [];
    for (let n = 0; n < (small ? 44 : 84); n++) {
      const t = rand(), dir = rand() < 0.5 ? 1 : -1;
      cars.push({ kind: t < 0.4 ? 0 : t < 0.72 ? 1 : 2, line: t < 0.4 ? -6 + Math.floor(rand() * 13) : -6 + Math.floor(rand() * 7), dir, off: rand() * 1000, v: 4 + rand() * 5 });
    }
    const carMesh = new T.InstancedMesh(K.parts.car(), vc(), cars.length);
    carMesh.frustumCulled = false; carMesh.castShadow = true;
    cars.forEach((c, n) => carMesh.setColorAt(n, new T.Color(pick(carCols)))); scene.add(carMesh);
    const boatMesh = new T.InstancedMesh(K.parts.boat(), vc(), 7); boatMesh.frustumCulled = false; boatMesh.castShadow = true; scene.add(boatMesh);
    const o = new T.Object3D();
    const wrap = (v, r) => ((v % r) + r) % r;
    function traffic(t) {
      cars.forEach((c, n) => {
        const s = c.dir * c.v * t + c.off; o.scale.setScalar(1);
        if (c.kind === 0) { const x = c.line * PX, len = coast(x) - 14 + 170; const z = wrap(s, len) - 170; o.position.set(x - c.dir * 1.2, 0, z); o.rotation.set(0, c.dir > 0 ? -Math.PI / 2 : Math.PI / 2, 0); }
        else if (c.kind === 1) { o.position.set(wrap(s, 380) - 190, 0, c.line * PZ + c.dir * 1.2); o.rotation.set(0, c.dir > 0 ? 0 : Math.PI, 0); }
        else { const x = wrap(s, 380) - 190; const sl = (coast(x + 1) - coast(x - 1)) / 2; o.position.set(x, 0, coast(x) - 14 + c.dir * 1.45); o.rotation.set(0, (c.dir > 0 ? 0 : Math.PI) - Math.atan(sl), 0); }
        o.updateMatrix(); carMesh.setMatrixAt(n, o.matrix);
      });
      carMesh.instanceMatrix.needsUpdate = true;
      for (let n = 0; n < 7; n++) {
        const x = wrap(n * 53 + t * (1.2 + n * 0.25) * (n % 2 ? 1 : -1), 300) - 150;
        o.position.set(x, -0.1 + Math.sin(t * 1.3 + n) * 0.12, coast(x) + 13 + n * 7); o.scale.setScalar(1.1); o.rotation.set(0, n % 2 ? 0 : Math.PI, Math.sin(t + n) * 0.03);
        o.updateMatrix(); boatMesh.setMatrixAt(n, o.matrix);
      }
      boatMesh.instanceMatrix.needsUpdate = true;
    }

    /* ---- Camera route ---- */
    const V = (...a) => new T.Vector3(...a);
    const wide = { pos: [V(-14, 178, 132), V(10, 92, 92), V(48, 34, 50), V(54, 25, 44), V(52, 14, 60), V(45, 9, 62), V(41, 9.5, 60)], look: [V(2, 0, 6), V(10, 4, 8), V(14, 8, 9), V(14, 9, 9), V(13, 10, 8), V(8, 11, 5), V(7, 11.8, 4)] };
    const tall = { pos: [V(4, 190, 120), V(10, 110, 100), V(44, 44, 58), V(48, 34, 56), V(42, 14, 72), V(31, 9, 80), V(29, 9.5, 78)], look: [V(8, 0, 22), V(12, 4, 12), V(14, 4, 10), V(14, 5, 10), V(14, 7, 9), V(14, 8, 8), V(14, 8.5, 8)] };
    const routes = [wide, tall].map(r => ({ pos: new T.CatmullRomCurve3(r.pos, false, "centripetal"), look: new T.CatmullRomCurve3(r.look, false, "centripetal") }));
    let route = routes[0], W = 1, Hh = 1;
    const C = s => new T.Color(s);
    const day = { top: C("#9fd0e6"), mid: C("#d8e8ea"), low: C("#f0e8dc"), sun: C("#fff1db"), hs: C("#ffffff"), hg: C("#cdbfae") };
    const dusk = { top: C("#4a3a7c"), mid: C("#e8718a"), low: C("#ffb184"), sun: C("#ff9468"), hs: C("#a68bd6"), hg: C("#5b3f6b") };
    /* Dark mode: blue evening with a few lights on -> full night */
    const eve = { top: C("#0b1030"), mid: C("#27327a"), low: C("#4d4f9c"), sun: C("#aebcff"), hs: C("#8593e6"), hg: C("#2c2e58") };
    const late = { top: C("#070a1f"), mid: C("#1b2258"), low: C("#5a3f86"), sun: C("#8fa2ff"), hs: C("#6f78cf"), hg: C("#2b2550") };
    let dk = K.dark ? 1 : 0; const tmp = C("#000");
    const tint = (target, key, n) => target.copy(day[key]).lerp(eve[key], dk).lerp(tmp.copy(dusk[key]).lerp(late[key], dk), n);
    const look = new T.Vector3(), pointer = { x: 0, y: 0 }, pv = new T.Vector3();

    const api = {
      small, renderer,
      pins: [],
      resize() {
        W = canvas.clientWidth || innerWidth; Hh = canvas.clientHeight || innerHeight;
        renderer.setPixelRatio(dpr); renderer.setSize(W, Hh, false);
        camera.aspect = W / Hh; route = camera.aspect < 0.9 ? routes[1] : routes[0];
        camera.fov = camera.aspect < 0.9 ? 44 : 32; camera.updateProjectionMatrix();
      },
      lowerQuality() { if (dpr > 0.9) { dpr = Math.max(0.85, dpr * 0.78); api.resize(); } },
      /* 8 landmark buildings, one per project */
      placePins(n) {
        const spots = [[-62, -14], [-22, -30], [40, -12], [70, 4], [12, -58], [-46, -52], [58, -44], [92, -26]];
        const used = new Set();
        api.pins = spots.slice(0, n).map(([x, z]) => {
          const b = tops.filter(t => !used.has(t)).sort((a, c) => Math.hypot(a.x - x, a.z - z) - Math.hypot(c.x - x, c.z - z))[0];
          used.add(b); return new T.Vector3(b.x, b.y + 1.5, b.z);
        });
      },
      project(v) { pv.copy(v).project(camera); return { x: (pv.x * 0.5 + 0.5) * W, y: (-pv.y * 0.5 + 0.5) * Hh, ok: pv.z < 1 }; },
      render(p, t, mouse) {
        time.value = t;
        dk += ((K.dark ? 1 : 0) - dk) * 0.08; if (Math.abs(dk - (K.dark ? 1 : 0)) < 0.002) dk = K.dark ? 1 : 0;
        const n = smooth(0.56, 0.8, p); night.value = lerp(n, 0.8 + 0.2 * n, dk);
        for (const k of ["top", "mid", "low"]) tint(skyU[k].value, k, n);
        tint(sun.color, "sun", n); sun.intensity = lerp(lerp(2.5, 1.15, n), lerp(0.95, 0.8, n), dk);
        tint(hemi.color, "hs", n); tint(hemi.groundColor, "hg", n); hemi.intensity = lerp(lerp(1.7, 1.0, n), lerp(0.72, 0.9, n), dk);
        scene.fog.color.copy(skyU.low.value).lerp(skyU.mid.value, n * 0.5);
        scene.fog.near = lerp(230, 70, n); scene.fog.far = lerp(480, 330, n);
        sun.position.set(lerp(-95, -150, n), lerp(150, 62, n), lerp(70, 90, n));

        const g = smooth(0.1, 0.5, p) * 0.82 + 0.18 + smooth(0.5, 0.56, p) * 0.001;
        floors.forEach((f, i) => {
          const k = clamp(g * (SITE.floors + 0.6) - i), e = 1 - Math.pow(1 - k, 3);
          f.visible = k > 0.001; f.position.y = i * SITE.fh + (1 - e) * 7; f.scale.setScalar(0.7 + 0.3 * e);
          const c = clamp(smooth(0.46, 0.68, p) * (SITE.floors + 1) - i);
          clad[i].visible = c > 0.01; clad[i].scale.y = (SITE.fh - 0.3) * c;
        });
        const cr = 1 - smooth(0.62, 0.72, p);
        crane.visible = cr > 0.01; crane.scale.y = Math.max(0.01, cr);
        arm.rotation.y = Math.sin(t * 0.22) * 1.1 - 0.4;
        const drop = 7 + Math.sin(t * 0.6) * 2.5; hook.position.y = -drop; hook.scale.y = drop; load.position.y = -drop - 0.9;
        sign.material.opacity = smooth(0.68, 0.76, p); sign.visible = p > 0.68;
        traffic(t);

        pointer.x = lerp(pointer.x, mouse.x, 0.05); pointer.y = lerp(pointer.y, mouse.y, 0.05);
        const cp = clamp(p); route.pos.getPoint(cp, camera.position); route.look.getPoint(cp, look);
        const amp = lerp(16, 3, smooth(0, 0.5, p));
        camera.position.x += pointer.x * amp; camera.position.y = Math.max(4, camera.position.y - pointer.y * amp * 0.4);
        camera.lookAt(look); camera.updateMatrixWorld();
        renderer.render(scene, camera);
      }
    };
    api.resize();
    return api;
  };
})();
