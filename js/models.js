/* One small 3D scene per project, plus the building that assembles in the skills section.
   All of them share a single off-screen renderer and are copied into ordinary 2D canvases. */
(function () {
  const T = window.THREE, K = window.KIT;
  if (!K || !K.webgl) return;
  const { clamp, smooth } = K, G = K.geo;
  const vc = () => new T.MeshLambertMaterial({ vertexColors: true });

  /* ---- Shared renderer ---- */
  let gl = null, RW = 0, RH = 0;
  function renderInto(canvas, world, dprMax) {
    const dpr = Math.min(window.devicePixelRatio || 1, dprMax || 1.6);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (w < 2 || h < 2) return;
    if (!gl) {
      gl = new T.WebGLRenderer({ antialias: true });
      gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.setScissorTest(true);
    }
    if (w > RW || h > RH) { RW = Math.max(RW, w); RH = Math.max(RH, h); gl.setSize(RW, RH, false); }
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    world.camera.aspect = w / h; world.camera.updateProjectionMatrix();
    gl.setViewport(0, 0, w, h); gl.setScissor(0, 0, w, h);
    gl.render(world.scene, world.camera);
    canvas.getContext("2d").drawImage(gl.domElement, 0, RH - h, w, h, 0, 0, w, h);
  }

  /* ---- A little world: ground, light, camera, helpers ---- */
  function World({ ground, radius = 30, height = 18, look = [0, 3, 0], angle = 0.7, fov = 26, size = 20, night = 0 }) {
    radius *= 1.17; height *= 1.17;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(fov, 1.5, 1, 260);
    const haze = new T.Color(ground).multiplyScalar(1.18);   // same brightness as the sunlit ground
    scene.background = haze; scene.fog = new T.Fog(haze, radius * 1.35, radius * 2.5);
    const hemi = new T.HemisphereLight("#ffffff", ground, 1.75);
    const sun = new T.DirectionalLight("#fff1dc", 2.5);
    sun.position.set(-18, 26, 14); sun.castShadow = true; sun.shadow.mapSize.setScalar(1024);
    Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 80 });
    sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05;
    scene.add(hemi, sun);
    const mats = {}, nightU = { value: night };
    const mat = c => typeof c === "string" ? (mats[c] = mats[c] || new T.MeshLambertMaterial({ color: c })) : c;
    const glow = (c, i = 1) => new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i) });
    const w = {
      scene, camera, sun, hemi, night: nightU, glow, mat,
      add(geo, c, x, y, z, sx = 1, sy = sx, sz = sx, ry = 0, parent = scene) {
        const m = new T.Mesh(geo, mat(c)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.y = ry;
        m.castShadow = m.receiveShadow = true; parent.add(m); return m;
      },
      box: (c, x, y, z, sx, sy, sz, ry, parent) => w.add(G.box, c, x, y, z, sx, sy, sz, ry, parent),
      win: (color, x, y, z, sx, sy, sz, o = {}, parent) => w.add(G.box, K.facade({ color, night: nightU, ...o }), x, y, z, sx, sy, sz, 0, parent),
      group(x = 0, y = 0, z = 0, parent = scene) { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; },
      flat(c, x, z, sx, sz, y = 0.02) { const m = w.box(c, x, 0, z, sx, y, sz); m.castShadow = false; return m; },
      plant(kind, list, color = "#63b34c") { list.forEach(([x, z, s = 1], i) => { const m = new T.Mesh(shapes[kind] = shapes[kind] || K.parts[kind](), vcm(kind === "tree" ? color : "#ffffff")); m.position.set(x, 0, z); m.scale.setScalar(s); m.rotation.y = i * 1.7; m.castShadow = true; scene.add(m); }); },
      car(color, x, z, ry = 0, s = 1) { const m = new T.Mesh(shapes.car = shapes.car || K.parts.car(), vcm(color)); m.position.set(x, 0, z); m.rotation.y = ry; m.scale.setScalar(s); m.castShadow = true; scene.add(m); return m; },
      sign(text, x, y, z, sx, sy, o, ry = 0) { const m = new T.Mesh(G.plane, new T.MeshBasicMaterial({ map: K.label(text, o), transparent: true, fog: false })); m.position.set(x, y, z); m.scale.set(sx, sy, 1); m.rotation.y = ry; scene.add(m); return m; },
      yaw: 0, tick() {},
      /* Paint sky and ground so they match under the current light */
      paintGround(bg) {
        scene.background.copy(bg); scene.fog.color.copy(bg);
        const k = ch => (hemi.color[ch] * hemi.intensity + sun.color[ch] * sun.intensity * 0.75) / Math.PI;
        w.ground.color.setRGB(bg.r / k("r"), bg.g / k("g"), bg.b / k("b"));
      },
      setDark(d) {
        w.dark = d; nightU.value = d ? 0.95 : night;
        sun.color.set(d ? "#b4c0ff" : "#fff1dc"); sun.intensity = d ? 1.25 : 2.5;
        hemi.color.set(d ? "#8f9bea" : "#ffffff"); hemi.intensity = d ? 1.15 : 1.75;
        const bg = new T.Color(ground); if (d) bg.lerp(new T.Color("#1a2050"), 0.94); else bg.multiplyScalar(1.12);
        w.paintGround(bg);
      },
      draw(canvas, t, yaw = 0, dprMax) {
        if (w.dark !== K.dark) w.setDark(K.dark);
        w.tick(t);
        const a = angle + Math.sin(t * 0.25) * 0.16 + yaw;
        camera.position.set(Math.sin(a) * radius + look[0], height, Math.cos(a) * radius + look[2]);
        camera.lookAt(look[0], look[1], look[2]);
        renderInto(canvas, w, dprMax);
      }
    };
    const vcm = c => (mats["v" + c] = mats["v" + c] || new T.MeshLambertMaterial({ vertexColors: true, color: c }));
    const g = new T.Mesh(new T.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), new T.MeshLambertMaterial()); g.receiveShadow = true; scene.add(g); w.ground = g.material;
    return w;
  }
  const shapes = {};

  const models = {
    /* Restaurant with a burger on the roof and a delivery scooter */
    ziko() {
      const w = World({ ground: "#f3c98b", radius: 34, height: 19, look: [0, 3.6, 0], angle: 0.62 });
      w.flat("#4a4d60", 0, 9, 70, 5, 0.04); w.flat("#4a4d60", -13, 0, 5, 70, 0.03);
      for (let i = -8; i < 9; i++) w.flat("#f7ead2", i * 4, 9, 1.8, 0.16, 0.06);
      w.flat("#f6e4c5", 0, 0, 17, 13, 0.14);
      w.win("#fff6ea", 0, 0.1, -1.2, 11, 4.6, 7.4, { style: 3, cell: [2.2, 4], glass: "#5f7f90" });
      w.box("#e8502f", 0, 4.7, -1.2, 11.6, 0.6, 8);
      for (let i = 0; i < 10; i++) { const a = w.box(i % 2 ? "#ffffff" : "#e8502f", -4.95 + i * 1.1, 3.1, 3.2, 1.1, 0.16, 2); a.rotation.x = 0.42; }
      const b = w.group(0, 5.5, -1.4);
      w.add(G.cyl, "#d98a3a", 0, 0, 0, 5.4, 0.9, 5.4, 0, b); w.add(G.cyl, "#6a3320", 0, 0.9, 0, 5.7, 0.75, 5.7, 0, b);
      w.box("#ffd04a", 0, 1.62, 0, 4.5, 0.18, 4.5, 0.4, b); w.add(G.cyl, "#d93a2b", 0, 1.8, 0, 5.1, 0.3, 5.1, 0, b);
      w.add(G.cyl, "#69b845", 0, 2.08, 0, 5.9, 0.24, 5.9, 0, b);
      const bun = w.add(new T.SphereGeometry(0.5, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), "#e39a45", 0, 2.3, 0, 5.5, 4.4, 5.5, 0, b);
      for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.25 + 1.9 * Math.sqrt(i / 26), y = 2.2 * Math.sqrt(Math.max(0, 1 - (r / 2.75) ** 2)); w.add(G.ball, "#fff3d6", Math.cos(a) * r, 2.33 + y, Math.sin(a) * r, 0.28, 0.14, 0.18, a, b); }
      [[-6.6, 4.6], [-3, 5.4], [6.6, 4.2]].forEach(([x, z], i) => { w.add(G.cyl, "#ffffff", x, 0.7, z, 1.5, 0.12, 1.5); w.add(G.cylLow, "#8a6246", x, 0, z, 0.16, 2.7, 0.16); w.add(G.roof, i % 2 ? "#fff" : "#e8502f", x, 2.4, z, 2.2, 0.8, 2.2); });
      w.plant("tree", [[8.5, -4.5, 1.1], [-8.6, -4.6, 1.25], [9.6, 4.8, 0.9], [-18, 3, 1.2], [15, -9, 1.3]]);
      const s = w.group(0, 0, 8.2);
      w.box("#e8502f", 0, 0.45, 0, 1.5, 0.5, 0.55, 0, s); w.box("#fff", -0.75, 1.0, 0, 0.95, 0.95, 0.95, 0, s); w.box("#2f3550", 0.2, 0.95, 0, 0.5, 1.1, 0.5, 0, s); w.add(G.ball, "#ffd04a", 0.25, 2.3, 0, 0.62, 0.62, 0.62, 0, s); w.box("#e8502f", 0.82, 0.5, 0, 0.16, 1.1, 0.4, 0, s);
      [-0.65, 0.85].forEach(x => { const c = w.add(G.cyl, "#23283a", x, 0.4, -0.12, 0.8, 0.24, 0.8, 0, s); c.rotation.x = Math.PI / 2; });
      const car = w.car("#3c8fc2", 0, 10.2, Math.PI);
      w.tick = t => { s.position.x = ((t * 5 + 17) % 48) - 24; s.position.y = Math.abs(Math.sin(t * 9)) * 0.07; car.position.x = 26 - ((t * 3.4) % 54); b.rotation.y = t * 0.25; };
      return w;
    },

    /* Campus with messages floating between the buildings */
    muconnect() {
      const w = World({ ground: "#a9cf8e", radius: 38, height: 22, look: [0, 4, 0], angle: -0.55 });
      w.flat("#f1e6cf", 0, 8, 3, 26, 0.06); w.flat("#f1e6cf", 0, 5.5, 34, 2.4, 0.05); w.add(G.cyl, "#f1e6cf", 0, 0, 9, 9, 0.1, 9);
      w.add(G.cyl, "#e2d4b6", 0, 0, 9, 4.2, 0.6, 4.2); w.add(G.cyl, "#49b5cc", 0, 0.5, 9, 3.6, 0.16, 3.6);
      const jet = w.add(G.cone, "#d8f3f7", 0, 0.6, 9, 0.7, 2, 0.7);
      w.box("#f4ead7", 0, 0, -3, 15, 0.8, 9.4); w.win("#f7efe0", 0, 0.8, -4, 13.4, 6.6, 6.4, { style: 2, cell: [1.6, 3], lit: 0.5 });
      for (let i = 0; i < 6; i++) w.add(G.cyl, "#ffffff", -5.5 + i * 2.2, 0.8, 0.5, 0.72, 5.6, 0.72);
      w.box("#f4ead7", 0, 6.4, -2.6, 14.2, 0.9, 8);
      const ped = new T.ExtrudeGeometry(new T.Shape([new T.Vector2(-7.2, 0), new T.Vector2(7.2, 0), new T.Vector2(0, 2.8)]), { depth: 7.6, bevelEnabled: false });
      w.add(ped, "#3d58b8", 0, 7.3, -6.4);
      w.win("#e8d6bd", -14, 0, -2, 7, 7.5, 10, { style: 0 }); w.box("#3d58b8", -14, 7.5, -2, 7.6, 0.5, 10.6);
      w.win("#e8d6bd", 14, 0, -2, 7, 10, 10, { style: 1 }); w.box("#3d58b8", 14, 10, -2, 7.6, 0.5, 10.6);
      w.plant("tree", [[-6, 7, 1.2], [6, 7, 1.1], [-9, 12, 1.3], [9.5, 12, 1.2], [-20, 6, 1.2], [20, 7, 1.3], [-6.5, 14, 1], [6, 15, 1]], "#4d9c4a");
      const bubbles = [["#3d58b8", "Quiz at 10?", -10, 12.4, 1], ["#ffffff", "On my way!", 1, 14, 2], ["#ee5a3c", "Event tonight", 12, 15, 1]].map(([bg, txt, x, y, z], i) => {
        const m = w.sign(txt, x, y, z, 7.4, 1.95, { w: 608, h: 160, bg, fg: i === 1 ? "#1d2140" : "#fff", size: 78, weight: 700, round: 70 }); m.userData.y = y; return m;
      });
      const people = [...Array(9)].map((_, i) => { const g = w.group(); w.add(G.cylLow, ["#ee5a3c", "#3d58b8", "#f4b63f", "#ffffff"][i % 4], 0, 0, 0, 0.55, 1.05, 0.55, 0, g); w.add(G.ball, "#c99067", 0, 1.35, 0, 0.5, 0.5, 0.5, 0, g); return g; });
      w.tick = t => {
        bubbles.forEach((b, i) => { b.position.y = b.userData.y + Math.sin(t * 1.1 + i * 2) * 0.45; b.quaternion.copy(w.camera.quaternion); const k = clamp(((t * 0.6 + i * 1.3) % 6) * 3); b.scale.set(7.4 * k, 1.95 * k, 1); });
        people.forEach((p, i) => { const a = t * (i % 2 ? 0.16 : -0.13) + i * 1.9, r = 4.3 + (i % 3) * 1.4; p.position.set(Math.cos(a) * r, Math.abs(Math.sin(t * 4 + i)) * 0.1, 9 + Math.sin(a) * r * 0.62); });
        jet.scale.y = 2 + Math.sin(t * 5) * 0.35;
      };
      return w;
    },

    /* School with a clock tower, playground and yellow bus */
    school() {
      const w = World({ ground: "#e9dcc3", radius: 37, height: 22, look: [0, 3, 1], angle: 0.5 });
      w.flat("#50546a", 0, 13.5, 80, 5.4, 0.04); for (let i = -9; i < 10; i++) w.flat("#f6eddc", i * 4, 13.5, 1.8, 0.16, 0.06);
      w.win("#f5d9ae", 0, 0, -6, 22, 6.2, 6, { style: 0, cell: [1.7, 2.9] }); w.box("#c9523a", 0, 6.2, -6, 22.8, 0.5, 6.8);
      w.win("#f5d9ae", -8.6, 0, 1, 5, 6.2, 9, { style: 0, cell: [1.7, 2.9] }); w.box("#c9523a", -8.6, 6.2, 1.2, 5.7, 0.5, 9.4);
      w.win("#f5d9ae", 8.6, 0, 1, 5, 6.2, 9, { style: 0, cell: [1.7, 2.9] }); w.box("#c9523a", 8.6, 6.2, 1.2, 5.7, 0.5, 9.4);
      w.box("#fbf1de", 0, 0, -3.6, 4.2, 10, 4.2); w.add(G.roof, "#c9523a", 0, 10, -3.6, 5, 2.8, 5); w.box("#3a2c3a", 0, 0, -1.46, 1.8, 2.8, 0.1);
      const face = w.add(G.cyl, "#ffffff", 0, 8.2, -1.6, 2.6, 0.2, 2.6); face.rotation.x = Math.PI / 2;
      const hand = (l, s) => { const g = w.group(0, 8.2, -1.3); w.box("#23283a", 0, 0, 0, s, l, 0.06, 0, g); return g; }; const hh = hand(0.7, 0.16), mh = hand(1.05, 0.1);
      w.flat("#4f9bb8", 0, 4, 10.6, 8.6, 0.06);
      for (const [x, z, a, b] of [[0, 0.1, 9.6, 0.16], [0, 7.9, 9.6, 0.16], [-4.8, 4, 0.16, 7.9], [4.8, 4, 0.16, 7.9], [0, 4, 0.16, 7.9]]) w.flat("#ffffff", x, z, a, b, 0.09);
      const ball = w.add(G.ball, "#ee5a3c", 0, 0.5, 4, 0.8);
      w.add(G.cylLow, "#ffffff", 13.4, 0, 5, 0.18, 9, 0.18); const flag = w.box("#ee5a3c", 14.7, 7.2, 5, 2.4, 1.5, 0.08);
      const bus = w.group(0, 0, 14.7); w.box("#f7b924", 0, 0.4, 0, 6.4, 2.2, 2, 0, bus); w.box("#39435a", 0.1, 1.45, 0, 5.8, 0.7, 2.06, 0, bus); w.box("#23283a", 0, 0.75, 0, 6.5, 0.16, 2.06, 0, bus); w.box("#f7b924", 3.5, 0.4, 0, 0.9, 1.2, 1.9, 0, bus);
      [-2, 2.4].forEach(x => w.box("#23283a", x, 0.05, 0, 0.9, 0.8, 2.1, 0, bus));
      w.plant("tree", [[-14, 4, 1.2], [-14, -4, 1.4], [14, -5, 1.4], [-13, 9.5, 1], [13, 9.6, 1], [-6, 9.8, 0.8], [6, 9.8, 0.8]]);
      w.tick = t => { mh.rotation.z = -t * 0.9; hh.rotation.z = -t * 0.075 - 1; flag.rotation.y = Math.sin(t * 3) * 0.16; bus.position.x = ((t * 4.6 + 26) % 66) - 33; ball.position.set(Math.sin(t * 0.9) * 3.8, 0.45 + Math.abs(Math.sin(t * 3.4)) * 1.6, 4 + Math.cos(t * 0.7) * 2.6); };
      return w;
    },

    /* Depot with loading docks and moving trucks */
    truck() {
      const w = World({ ground: "#c8ccd3", radius: 40, height: 24, look: [0, 2, 2], angle: 0.75 });
      w.flat("#4a4d60", 0, 14, 90, 8, 0.04); for (let i = -10; i < 11; i++) w.flat("#f4f1ea", i * 4, 14, 2, 0.18, 0.06);
      w.flat("#aeb4be", 0, 2, 28, 15, 0.05);
      w.box("#f3efe7", 0, 0, -7, 26, 7.4, 10); w.box("#ee5a3c", 0, 5.9, -7, 26.2, 0.9, 10.2); w.box("#dfe3e6", 0, 7.4, -7, 26.4, 0.4, 10.4);
      for (let i = 0; i < 4; i++) w.box("#8e97a6", -9 + i * 6, 7.8, -7, 2.4, 0.9, 5);
      for (let i = 0; i < 5; i++) { w.box("#59617a", -10 + i * 5, 0, -1.96, 3.2, 4, 0.12); w.box("#f7b924", -12.5 + i * 5, 0.05, 2, 0.16, 0.06, 8); }
      w.box("#f7b924", 12.5, 0.05, 2, 0.16, 0.06, 8);
      const truck = (color, x, z, ry) => {
        const g = w.group(x, 0, z); g.rotation.y = ry;
        w.box("#ffffff", -1.1, 0.8, 0, 6.2, 2.9, 2.3, 0, g); w.box(color, -1.1, 1.6, 0, 6.26, 0.6, 2.36, 0, g); w.box(color, 3, 0.6, 0, 1.7, 2.3, 2.2, 0, g); w.box("#39435a", 3.35, 1.8, 0, 1.06, 0.8, 2.26, 0, g); w.box("#333a52", 0, 0.5, 0, 7.4, 0.3, 1.8, 0, g);
        [-3.2, -2, 2.9].forEach(u => w.box("#1f2333", u, 0, 0, 0.9, 0.9, 2.36, 0, g)); return g;
      };
      truck("#ee5a3c", -10, 3, -Math.PI / 2); truck("#2f7fb8", -5, 3, -Math.PI / 2); truck("#f7b924", 10, 3, -Math.PI / 2);
      const dock = truck("#3f9c74", 0, 3, -Math.PI / 2), a = truck("#ee5a3c", 0, 15.8, 0), b = truck("#2f7fb8", 0, 12.2, Math.PI);
      w.plant("tree", [[-18, 6, 1.3], [-19, -4, 1.5], [18, 7, 1.3], [18.5, -6, 1.5], [-15, 20, 1.2], [12, 21, 1.4]]);
      w.tick = t => { a.position.x = ((t * 6.5) % 76) - 38; b.position.x = 38 - ((t * 5 + 30) % 76); dock.position.z = 3 + Math.max(0, Math.sin(t * 0.5)) * 4.5; };
      return w;
    },

    /* Gym with a dumbbell on the roof and a running track */
    gym() {
      const w = World({ ground: "#e7a08f", radius: 36, height: 21, look: [0, 3.2, 1], angle: -0.6 });
      const oval = (r, r2, c, y) => { const s = new T.Shape(); s.absellipse(0, 0, r, r2, 0, Math.PI * 2); const m = w.add(new T.ExtrudeGeometry(s, { depth: y, bevelEnabled: false, curveSegments: 40 }).rotateX(-Math.PI / 2), c, 0, 0, 8.4); m.castShadow = false; };
      oval(13, 6.2, "#c9482f", 0.05); oval(12, 5.4, "#f7e7dc", 0.06); oval(11.85, 5.25, "#c9482f", 0.07); oval(10.6, 4.1, "#6fb657", 0.09);
      w.win("#fdf5ee", 0, 0, -5, 17, 6, 9, { style: 3, cell: [2.2, 3], glass: "#54788c" }); w.box("#2a2f4d", 0, 6, -5, 17.8, 0.7, 9.8);
      w.win("#2a2f4d", 10.8, 0, -5, 5, 9, 7, { style: 1, cell: [2, 1.8] }); w.box("#ee5a3c", 10.8, 9, -5, 5.5, 0.5, 7.5);
      const d = w.group(-0.6, 9.7, -5); const rod = w.add(G.cyl, "#eef0f3", 0, 0, 0, 0.7, 9, 0.7, 0, d); rod.rotation.z = Math.PI / 2; rod.position.x = 4.5;
      [[3.1, 4.6, 1], [4.2, 3.6, 0.9], [-4.1, 4.6, 1], [-5.1, 3.6, 0.9]].forEach(([x, r, l], i) => { const p = w.add(G.cyl, i % 2 ? "#2a2f4d" : "#ee3f3a", x + l, 0, 0, r, l, r, 0, d); p.rotation.z = Math.PI / 2; });
      w.plant("tree", [[-12, -4, 1.4], [-15, 2, 1.2], [15.5, 3, 1.2], [16, -8, 1.4], [-16, 12, 1.1], [16, 13, 1.2]], "#4d9c5a");
      const run = [...Array(5)].map((_, i) => { const g = w.group(); w.add(G.cylLow, ["#ffffff", "#f7b924", "#2f7fb8", "#2a2f4d", "#ffffff"][i], 0, 0.3, 0, 0.6, 1, 0.6, 0, g); w.add(G.ball, "#b97c55", 0, 1.6, 0, 0.55, 0.55, 0.55, 0, g); return g; });
      w.tick = t => { d.rotation.x = t * 0.6; d.position.y = 9.5 + Math.sin(t * 1.6) * 0.35; run.forEach((r, i) => { const a = -t * (0.34 + i * 0.05) + i * 1.3, k = i % 2; r.position.set(Math.cos(a) * (11.3 + k), Math.abs(Math.sin(t * 7 + i)) * 0.3, 8.4 + Math.sin(a) * (4.75 + k * 0.9)); }); };
      return w;
    },

    /* A friendly robot that answers questions */
    assistant() {
      const w = World({ ground: "#8f86d9", radius: 33, height: 14, look: [0, 5.4, 0], angle: 0.35 });
      w.add(G.cyl, "#a59df0", 0, 0, 0, 20, 0.4, 20); w.add(G.cyl, "#f3f0ff", 0, 0.4, 0, 13, 0.5, 13);
      const r = w.group(0, 0.9, 0);
      w.add(G.cyl, "#e4e0fb", 0, 0, 0, 5, 1, 5, 0, r); w.box("#ffffff", 0, 1, 0, 5.2, 4, 3.8, 0, r); w.box("#ee5a3c", 0, 2.1, 1.92, 2.6, 1.6, 0.1, 0, r);
      const bars = [0, 1, 2, 3].map(i => w.box(w.glow("#ffe3c4"), -0.9 + i * 0.6, 2.4, 1.98, 0.3, 1, 0.06, 0, r));
      const head = w.group(0, 6.6, 0, r); w.add(G.cyl, "#c9c2f3", 0, -0.5, 0, 1.6, 0.8, 1.6, 0, head);
      w.box("#ffffff", 0, 0.2, 0, 6.8, 4.6, 4.8, 0, head); w.box("#20234a", 0, 0.8, 2.36, 5.8, 3.3, 0.14, 0, head);
      const eyes = [-1.3, 1.3].map(x => w.box(w.glow("#7df0ff"), x, 2, 2.5, 0.85, 1.3, 0.08, 0, head));
      w.box(w.glow("#7df0ff"), 0, 1.25, 2.5, 1.5, 0.26, 0.08, 0, head);
      [-3.6, 3.6].forEach(x => { const e = w.add(G.cyl, "#ee5a3c", x, 2.4, 0, 1.9, 0.5, 1.9, 0, head); e.rotation.z = Math.PI / 2; e.position.x = x + 0.25; });
      w.add(G.cylLow, "#c9c2f3", 0, 4.8, 0, 0.2, 1.3, 0.2, 0, head); const bulb = w.add(G.ball, w.glow("#ffb03a"), 0, 6.4, 0, 0.9, 0.9, 0.9, 0, head);
      const armL = w.group(-3, 4.4, 0, r), armR = w.group(3, 4.4, 0, r);
      [[armL, -1], [armR, 1]].forEach(([g, s]) => { w.box("#c9c2f3", s * 0.4, -3, 0, 0.9, 3, 0.9, 0, g); w.add(G.ball, "#ee5a3c", s * 0.4, -3.2, 0, 1.4, 1.4, 1.4, 0, g); });
      const q = [["How do I fix this?", "#ffffff", "#1d2140", -8, 10.4, 2], ["Let's look at it.", "#1d2140", "#ffffff", 8, 7.6, 2]].map(([s, bg, fg, x, y, z]) => w.sign(s, x, y, z, 7.6, 1.8, { w: 676, h: 160, bg, fg, size: 70, weight: 700, round: 70 }));
      w.plant("cedar", [[-13, -7, 1.3], [13, -8, 1.5], [-15, 2, 1], [16, 1, 1.1]]);
      w.tick = t => {
        head.rotation.y = Math.sin(t * 0.7) * 0.32; head.rotation.z = Math.sin(t * 0.9) * 0.04; const bl = t % 3.4 < 0.14 ? 0.12 : 1; eyes.forEach(e => (e.scale.y = 1.3 * bl));
        armR.rotation.z = 2.3 + Math.sin(t * 4) * 0.28; armL.rotation.z = -0.12 + Math.sin(t) * 0.05; bulb.scale.setScalar(0.9 + Math.sin(t * 3) * 0.12);
        bars.forEach((b, i) => (b.scale.y = 0.3 + Math.abs(Math.sin(t * 3 + i)) * 0.8));
        q.forEach((m, i) => { m.quaternion.copy(w.camera.quaternion); const c = t % 7, k = clamp((c - i * 1.8 - 0.4) * 4) * clamp((6.6 - c) * 4); m.scale.set(7.6 * k + 0.001, 1.8 * k + 0.001, 1); });
      };
      return w;
    },

    /* A CV going through a scanner, with a match gauge */
    cv() {
      const w = World({ ground: "#9ed3c4", radius: 35, height: 20, look: [0, 4, 0], angle: 0.5 });
      w.box("#f4f1ea", 0, 0, 0, 17, 1.4, 12); w.box("#20455a", 0, 1.4, 0, 16, 0.2, 11);
      const p = w.group(-2.6, 1.7, 0); p.rotation.x = -0.9; p.position.z = 3.2; p.position.y = 2.2;
      w.box("#ffffff", 0, 0, 0, 8, 10.4, 0.25, 0, p); w.box("#c9d5dc", -2.5, 7.7, 0.14, 1.9, 1.9, 0.06, 0, p); w.add(G.ball, "#20455a", -2.5, 8.9, 0.2, 0.85, 0.85, 0.12, 0, p); w.box("#20455a", -2.5, 7.75, 0.2, 1.5, 0.6, 0.06, 0, p);
      w.box("#20455a", 1, 9, 0.14, 4, 0.5, 0.06, 0, p); w.box("#9fb3bd", 0.4, 8.2, 0.14, 2.8, 0.3, 0.06, 0, p);
      const lines = [6.6, 6, 5.4, 4, 3.4, 2.8, 1.4, 0.8].map((y, i) => { const l = [6.4, 5.6, 6, 6.4, 5, 5.8, 6.2, 4.2][i]; const m = w.box(new T.MeshLambertMaterial({ color: "#b9c7ce" }), -3.2 + l / 2, y, 0.14, l, 0.3, 0.06, 0, p); m.userData = { y, key: i % 3 === 1 }; return m; });
      const beam = w.box(new T.MeshBasicMaterial({ color: "#ff6a45" }), 0, 0, 0.3, 8.8, 0.14, 0.2, 0, p);
      const glow = w.box(new T.MeshBasicMaterial({ color: "#ff8a62", transparent: true, opacity: 0.28, depthWrite: false }), 0, 0, 0.32, 8.4, 1.6, 0.02, 0, p); glow.castShadow = false;
      const ring = w.group(5.2, 7.6, -1.5); w.add(new T.TorusGeometry(2.5, 0.42, 12, 48), "#f4f1ea", 0, 0, 0, 1, 1, 1, 0, ring);
      const seg = [...Array(30)].map((_, i) => { const a = Math.PI / 2 - (i / 30) * Math.PI * 2; const b = w.box("#ee5a3c", Math.cos(a) * 2.5, Math.sin(a) * 2.5 - 0.5, 0, 0.56, 1, 1, 0, ring); b.geometry = G.ball; b.position.y += 0.5; return b; });
      w.add(G.cyl, "#f4f1ea", 5.2, 1.6, -1.5, 0.5, 3.2, 0.5); const tick = w.sign("✓", 5.2, 7.6, -1, 3, 3, { w: 256, h: 256, fg: "#20455a", size: 210 });
      const stack = w.group(-13, 0, 3); for (let i = 0; i < 9; i++) w.box(i % 3 ? "#ffffff" : "#e7edef", Math.sin(i * 2) * 0.16, i * 0.28, 0, 4, 0.22, 5, Math.sin(i * 3) * 0.09, stack);
      w.plant("tree", [[-12, -8, 1.3], [13, -7, 1.4], [14, 5, 1.1], [-16, -2, 1.1]], "#3f9c74");
      const on = new T.Color("#ee5a3c"), off = new T.Color("#b9c7ce");
      w.tick = t => {
        const c = (t * 0.3) % 1.5, y = 10.2 - clamp(c) * 10; beam.position.y = y; glow.position.y = y; beam.visible = glow.visible = c < 1;
        lines.forEach(l => l.material.color.copy(l.userData.key && y < l.userData.y ? on : off)); seg.forEach((s, i) => (s.visible = i / 30 < clamp(c) * 0.87)); tick.visible = c > 0.98; tick.rotation.y = 0; tick.quaternion.copy(w.camera.quaternion);
      };
      return w;
    },

    /* A playable-looking platform level */
    unity() {
      const w = World({ ground: "#6bb7dd", radius: 37, height: 13, look: [0, 5, 0], angle: 0.3 });
      const block = (x, y, n) => { w.box("#9a5b3a", x, y, 0, n, 1.6, 4); w.box("#6cc04a", x, y + 1.5, 0, n + 0.1, 0.5, 4.1); };
      block(-10, 0, 7); block(-2.2, 2.2, 4.4); block(4.4, 4.6, 4.4); block(12, 2.4, 7);
      const tops = [[-12, 2], [-9, 2], [-2.2, 4.2], [4.4, 6.6], [10, 4.4], [13.6, 4.4]];
      for (let i = 0; i < 3; i++) w.add(G.cone, "#e9edf2", 11.2 + i * 0.95, 4.4, -1, 0.9, 1.3, 0.9);
      const coins = [[-5.6, 5.6], [-2.2, 6.6], [1.2, 8.4], [4.4, 9.2], [7.8, 8]].map(([x, y]) => { const g = w.group(x, y, 0); const c = w.add(G.cyl, "#ffc933", 0, 0, 0, 1.2, 0.25, 1.2, 0, g); c.rotation.x = Math.PI / 2; return g; });
      w.add(G.cylLow, "#ffffff", 14.6, 4.4, 0.8, 0.2, 5, 0.2); const flag = w.box("#ee5a3c", 15.6, 7.6, 0.8, 1.9, 1.4, 0.1);
      const h = w.group(); w.box("#ee5a3c", 0, 0.5, 0, 1.3, 1.2, 1, 0, h); w.box("#f3c9a0", 0, 1.7, 0, 1.4, 1.1, 1.2, 0, h); w.box("#2a2f4d", 0, 2.7, 0, 1.6, 0.45, 1.4, 0, h); w.box("#2a2f4d", 0.8, 2.7, 0, 0.7, 0.2, 1.2, 0, h); w.box("#1d2140", 0.5, 2, 0.62, 0.2, 0.36, 0.05, 0, h); const l1 = w.box("#2a2f4d", -0.35, 0, 0, 0.45, 0.6, 0.7, 0, h), l2 = w.box("#2a2f4d", 0.35, 0, 0, 0.45, 0.6, 0.7, 0, h);
      const clouds = [[-13, 12, -8, 1], [6, 15, -9, 1.3], [17, 11, -6, 0.9]].map(([x, y, z, s]) => { const g = w.group(x, y, z); [[0, 0, 3], [1.7, -0.2, 2.2], [-1.6, -0.2, 2.1]].forEach(([a, b, c]) => w.box("#ffffff", a * s, b * s, 0, c * s, c * 0.55 * s, 1.6 * s, 0, g)); g.userData.x = x; return g; });
      w.plant("tree", [[-12.6, -1.2, 0.01]]);
      w.tick = t => {
        const n = tops.length - 1, c = (t * 0.85) % (n * 2), back = c >= n, u = back ? n * 2 - c : c, i = Math.min(n - 1, Math.floor(u)), f = u - i;
        const a = tops[i], b = tops[i + 1], k = smooth(0.12, 0.88, f), jump = Math.abs(b[0] - a[0]) > 3.2 ? 3.2 : 0;
        h.position.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + Math.sin(k * Math.PI) * jump, 0.2); h.rotation.y = back ? Math.PI : 0;
        l1.position.z = Math.sin(t * 12) * 0.3; l2.position.z = -l1.position.z; flag.rotation.y = Math.sin(t * 3) * 0.2;
        coins.forEach((g, j) => { g.rotation.y = t * 2.4 + j; g.scale.setScalar(Math.hypot(h.position.x - g.position.x, h.position.y + 1.5 - g.position.y) < 1.7 ? 0.01 : 1); });
        clouds.forEach((g, j) => (g.position.x = g.userData.x + Math.sin(t * 0.2 + j) * 2));
      };
      return w;
    }
  };

  /* ---- Skills: six construction stages, driven by scroll (p = 0..6) ---- */
  function createStack() {
    const w = World({ ground: "#e9dcc6", radius: 46, height: 25, look: [0, 7, 0], angle: 0.65, size: 26 });
    const parts = [], part = (stage, delay, obj, from = 9) => { parts.push({ stage, delay, obj, y: obj.position.y, from, s: obj.scale.clone() }); return obj; };
    w.flat("#50546a", 0, 17, 130, 6, 0.04); for (let i = -14; i < 15; i++) w.flat("#f6eddc", i * 4, 17, 1.8, 0.16, 0.06);
    w.flat("#f5ecda", 0, 0, 27, 24, 0.12);
    /* 1 databases */
    part(0, 0, w.box("#cfc6b6", -3, 0.1, 0, 14, 0.8, 12));
    [[-7, 0.15], [-3, 0.3], [1, 0.45]].forEach(([x, d], i) => { const g = part(0, d, w.group(x, 0.9, 0)); for (let k = 0; k < 3; k++) w.add(G.cyl, ["#ee5a3c", "#f4b63f", "#3c9fc4"][i], 0, k * 0.95, 0, 3.1, 0.8, 3.1, 0, g); });
    /* 2 backend structure */
    for (let f = 0; f < 5; f++) {
      const g = part(1, f * 0.12, w.group(-3, 0.9 + f * 3.1, 0));
      for (const x of [-6, -2, 2, 6]) for (const z of [-5, 5]) w.box("#d9d2c6", x, 0, z, 0.55, 2.8, 0.55, 0, g);
      w.box("#f4eee3", 0, 2.8, 0, 13.4, 0.3, 11.4, 0, g); if (f) w.box("#c9c0b1", 0, 0, 0, 3.4, 2.8, 3.4, 0, g);
    }
    /* 3 frontend facade */
    for (let f = 1; f < 5; f++) { const m = part(2, (f - 1) * 0.15, w.win("#fffaf1", -3, 0.95 + f * 3.1, 0, 12.8, 2.7, 10.8, { style: 3, cell: [1.6, 2.7], glass: "#7fb0c4", lit: 0.8 }), 0); parts[parts.length - 1].grow = true; }
    /* 4 desktop & languages: the annex */
    part(3, 0, w.win("#efb488", 8.6, 0.1, -2, 9, 6.4, 9, { style: 0, cell: [1.7, 2.2], lit: 0.7 })); part(3, 0.2, w.box("#c9523a", 8.6, 6.5, -2, 9.6, 0.5, 9.6));
    part(3, 0.35, w.win("#f7e6cf", 9.6, 7, -3, 6, 3.4, 6, { style: 1, cell: [1.6, 1.7], lit: 0.7 })); part(3, 0.5, w.box("#c9523a", 9.6, 10.4, -3, 6.5, 0.4, 6.5));
    /* 5 tools & AI: the roof */
    const dish = part(4, 0, w.group(-7, 16.5, 2)); w.add(G.cylLow, "#8e97a6", 0, 0, 0, 0.3, 1.6, 0.3, 0, dish); const bowl = w.add(new T.SphereGeometry(1.5, 24, 10, 0, Math.PI * 2, 0, 1.1), new T.MeshLambertMaterial({ color: "#ffffff", side: T.DoubleSide }), 0, 3.2, 0, 1, 1, 1, 0, dish); bowl.rotation.set(2.4, 0, 0.4);
    for (let i = 0; i < 3; i++) { const s = part(4, 0.15 + i * 0.1, w.box("#2c4a7c", -1.6 + i * 2.6, 17, 2.6, 2.2, 0.16, 3.6)); s.rotation.x = 0.4; }
    const mast = part(4, 0.4, w.group(-3, 16.5, -3)); w.add(G.cylLow, "#ee5a3c", 0, 0, 0, 0.36, 6, 0.36, 0, mast); const lamp = w.add(G.ball, w.glow("#ff6a45"), 0, 6.2, 0, 0.8, 0.8, 0.8, 0, mast);
    const rings = [0, 1, 2].map(() => { const r = new T.Mesh(new T.TorusGeometry(1, 0.05, 6, 40).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: "#ee5a3c", transparent: true })); r.position.set(0, 6.2, 0); mast.add(r); return r; });
    /* 6 games & IT support: the grounds */
    part(5, 0, w.box("#7cc456", 7.5, 0.1, 7.6, 11, 0.14, 7), 0); part(5, 0.1, w.box("#49b5cc", 7.5, 0.2, 7.6, 5, 0.12, 2.6), 0);
    [[12, 9.6, 1.1], [3.4, 9.8, 1], [12.2, 5.4, 0.9], [-12, 8.5, 1.1], [-12, 2, 1.2], [-12, -6, 1.2]].forEach(([x, z, s], i) => { const g = part(5, 0.1 + i * 0.07, w.group(x, 0.1, z)); const m = new T.Mesh(K.parts[i % 3 === 2 ? "cedar" : "tree"](), new T.MeshLambertMaterial({ vertexColors: true, color: i % 3 === 2 ? "#fff" : "#63b34c" })); m.scale.setScalar(s); m.castShadow = true; g.add(m); });
    [[-7, 9], [0, 9]].forEach(([x, z], i) => { const g = part(5, 0.3 + i * 0.1, w.group(x, 0.1, z)); w.add(G.cylLow, "#39435a", 0, 0, 0, 0.16, 3.2, 0.16, 0, g); w.add(G.ball, w.glow("#ffe2b0"), 0, 3.4, 0, 0.7, 0.7, 0.7, 0, g); });
    const car = w.car("#ee5a3c", 0, 18.4), car2 = w.car("#ffffff", 0, 15.6, Math.PI);

    const dayC = new T.Color("#f3e4ca"), duskC = new T.Color("#f3b79d"), sunD = new T.Color("#fff1dc"), sunN = new T.Color("#ff9a6a");
    const eveC = new T.Color("#20264f"), lateC = new T.Color("#2c2350"), moon = new T.Color("#b4c0ff"), bgC = new T.Color();
    const camera = w.camera; camera.fov = 30; camera.far = 400;
    return {
      draw(canvas, p, t, portrait) {
        for (const a of parts) {
          const k = clamp((p - a.stage - a.delay * 0.7) * 2.1), e = k === 1 ? 1 : 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
          a.obj.visible = k > 0.001;
          if (a.grow) a.obj.scale.y = a.s.y * Math.max(0.01, k); else { a.obj.position.y = a.y + (1 - e) * a.from; const s = 0.6 + 0.4 * Math.min(e, 1.04); a.obj.scale.copy(a.s).multiplyScalar(s); }
        }
        const n = smooth(5.3, 6, p), dk = K.dark; w.night.value = dk ? 0.75 + 0.25 * n : n * 0.9;
        bgC.copy(dk ? eveC : dayC).lerp(dk ? lateC : duskC, n); w.hemi.color.set(dk ? "#8f9bea" : "#ffffff");
        if (dk) w.sun.color.copy(moon); else w.sun.color.copy(sunD).lerp(sunN, n);
 w.sun.intensity = dk ? 1.5 - n * 0.4 : 2.5 - n * 1.5; w.hemi.intensity = dk ? 1.3 : 1.75 - n * 0.75; w.paintGround(bgC);
        car.position.x = ((t * 5) % 90) - 45; car2.position.x = 45 - ((t * 4 + 20) % 90); lamp.scale.setScalar(0.8 + Math.sin(t * 4) * 0.15);
        rings.forEach((r, i) => { const k = (t * 0.45 + i / 3) % 1; r.scale.setScalar(0.4 + k * 4.5); r.material.opacity = (1 - k) * 0.8; });
        const a = 0.85 - p * 0.2 + Math.sin(t * 0.2) * 0.04, R = portrait ? 118 : 63; const shift = portrait ? 0 : -10.5;
        w.scene.fog.near = R * 1.4; w.scene.fog.far = R * 2.4;
        const tx = Math.cos(a) * shift, tz = -Math.sin(a) * shift, ty = portrait ? -1 : 8;
        camera.position.set(Math.sin(a) * R + tx, portrait ? 46 : 28, Math.cos(a) * R + tz); camera.lookAt(tx, ty, tz);
        renderInto(canvas, w, 1.5);
      }
    };
  }

  window.MODELS = { create: name => models[name](), createStack };
})();
