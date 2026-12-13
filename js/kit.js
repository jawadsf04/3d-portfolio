/* Shared 3D building blocks: materials, trees, cars, windows. Used by city.js and models.js */
(function () {
  const T = window.THREE;
  const K = (window.KIT = {});

  K.webgl = (() => {
    try {
      const c = document.createElement("canvas");
      return !!(T && (c.getContext("webgl2")));
    } catch (e) { return false; }
  })();
  if (!K.webgl) return;

  K.dark = document.documentElement.dataset.theme === "dark";   // switched by the sun/moon button
  K.clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  K.lerp = (a, b, t) => a + (b - a) * t;
  K.smooth = (a, b, v) => { const t = K.clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  K.rng = seed => () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  /* ---- Geometry: everything sits on y = 0 ---- */
  const base = g => { g.translate(0, 0.5, 0); return g; };
  K.geo = {
    box: base(new T.BoxGeometry(1, 1, 1)),
    cyl: base(new T.CylinderGeometry(0.5, 0.5, 1, 24)),
    cylLow: base(new T.CylinderGeometry(0.5, 0.5, 1, 8)),
    cone: base(new T.ConeGeometry(0.5, 1, 24)),
    roof: base(new T.ConeGeometry(0.7071, 1, 4).rotateY(Math.PI / 4)),
    ball: new T.SphereGeometry(0.5, 24, 16),
    ico: new T.IcosahedronGeometry(0.5, 1),
    plane: new T.PlaneGeometry(1, 1)
  };

  /* Merge parts into one geometry with a colour per part */
  K.merge = parts => T.mergeGeometries(parts.map(([geo, color, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0]]) => {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new T.Matrix4().compose(
      new T.Vector3(...pos), new T.Quaternion().setFromEuler(new T.Euler(...rot)), new T.Vector3(...scale)));
    const c = new T.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute("color", new T.BufferAttribute(a, 3));
    g.deleteAttribute("uv");
    return g;
  }));

  const G = K.geo;
  K.parts = {
    tree: () => K.merge([
      [G.cylLow, "#8a6246", [0, 0, 0], [0.28, 1.5, 0.28]],
      [G.ico, "#ffffff", [0, 2.3, 0], [2.3, 2, 2.3]],
      [G.ico, "#f0f0f0", [0.5, 1.9, 0.3], [1.5, 1.3, 1.5]]
    ]),
    cedar: () => K.merge([
      [G.cylLow, "#6f4b34", [0, 0, 0], [0.34, 3.6, 0.34]],
      [G.cylLow, "#2f7a4b", [0, 1.1, 0], [3.6, 0.34, 3.2]],
      [G.cylLow, "#37884f", [0.1, 1.9, 0], [2.9, 0.32, 2.7]],
      [G.cylLow, "#2f7a4b", [-0.1, 2.65, 0], [2.1, 0.3, 2]],
      [G.cylLow, "#37884f", [0, 3.3, 0], [1.1, 0.4, 1.1]]
    ]),
    palm: () => {
      const p = [[G.cylLow, "#a37c55", [0, 0, 0], [0.26, 4, 0.26]]];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        p.push([G.box, i % 2 ? "#4fa04a" : "#63b552", [Math.cos(a) * 0.95, 3.85, Math.sin(a) * 0.95], [2.1, 0.1, 0.5], [0, -a, -0.3]]);
      }
      return K.merge(p);
    },
    car: () => K.merge([
      [G.box, "#ffffff", [0, 0.25, 0], [2.3, 0.5, 1.1]],
      [G.box, "#39435a", [-0.1, 0.75, 0], [1.25, 0.42, 0.96]],
      [G.box, "#23283a", [0.7, 0.08, 0], [0.45, 0.36, 1.16]],
      [G.box, "#23283a", [-0.7, 0.08, 0], [0.45, 0.36, 1.16]]
    ]),
    boat: () => K.merge([
      [G.box, "#ffffff", [0, 0, 0], [4, 0.7, 1.4]],
      [G.box, "#ffffff", [2.1, 0.1, 0], [0.9, 0.5, 0.8]],
      [G.box, "#36507a", [-0.5, 0.7, 0], [1.6, 0.6, 1]],
      [G.box, "#ffffff", [-0.5, 1.3, 0], [1.8, 0.12, 1.2]]
    ])
  };

  /* ---- Facade material: windows are drawn in the shader, so one box = one building ---- */
  K.facade = ({ color = "#ffffff", style = -1, cell = [1.15, 1.35], lit = 0.5, night = { value: 0 }, glass = "#6f8394" } = {}) => {
    const m = new T.MeshLambertMaterial({ color });
    m.onBeforeCompile = s => {
      s.uniforms.uNight = night;
      s.uniforms.uStyle = { value: style };
      s.uniforms.uLit = { value: lit };
      s.uniforms.uCell = { value: new T.Vector2(...cell) };
      s.uniforms.uGlass = { value: new T.Color(glass) };
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>
          varying vec3 vLoc; flat varying vec3 vDim; flat varying vec3 vNrm; flat varying float vSeed;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          mat4 fm = modelMatrix;
          #ifdef USE_INSTANCING
            fm = modelMatrix * instanceMatrix;
          #endif
          vDim = vec3(length(fm[0].xyz), length(fm[1].xyz), length(fm[2].xyz));
          vLoc = position * vDim; vNrm = normal;
          vSeed = fract(sin(dot(floor(fm[3].xz * 10.0), vec2(12.9898, 78.233))) * 4758.5453);`);
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>
          varying vec3 vLoc; flat varying vec3 vDim; flat varying vec3 vNrm; flat varying float vSeed;
          uniform float uNight, uStyle, uLit; uniform vec2 uCell; uniform vec3 uGlass;
          float wh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.85); }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
          bool sideX = abs(vNrm.x) > 0.5;
          float fw = sideX ? vDim.z : vDim.x;
          vec2 fp = vec2((sideX ? vLoc.z : vLoc.x) / fw + 0.5, vLoc.y / vDim.y);
          fp *= max(vec2(1.0), floor(vec2(fw, vDim.y) / uCell));
          vec2 aa = fwidth(fp) + 1e-4;
          vec2 id = floor(fp), f = fract(fp);
          float st = uStyle < 0.0 ? floor(fract(vSeed * 7.13) * 3.0) : uStyle;
          vec4 wr = st < 0.5 ? vec4(0.2, 0.8, 0.24, 0.8) : st < 1.5 ? vec4(0.05, 0.95, 0.34, 0.84) : st < 2.5 ? vec4(0.28, 0.72, 0.1, 0.9) : vec4(0.04, 0.96, 0.05, 0.95);
          float wm = smoothstep(wr.x - aa.x, wr.x + aa.x, f.x) * (1.0 - smoothstep(wr.y - aa.x, wr.y + aa.x, f.x))
                   * smoothstep(wr.z - aa.y, wr.z + aa.y, f.y) * (1.0 - smoothstep(wr.w - aa.y, wr.w + aa.y, f.y));
          wm = mix(wm, (wr.y - wr.x) * (wr.w - wr.z), smoothstep(0.35, 0.9, max(aa.x, aa.y)));
          wm *= step(abs(vNrm.y), 0.5);
          float h1 = wh(id + vec2(vSeed * 91.0, sideX ? 17.0 * vNrm.x : 5.0 * vNrm.z));
          float h2 = fract(h1 * 57.31);
          vec3 gl = uGlass * (0.72 + 0.5 * h1);
          gl *= mix(1.0, 0.55, smoothstep(wr.w - 0.16, wr.w - 0.1, f.y));
          gl = mix(gl, vec3(0.045, 0.05, 0.11), uNight);
          diffuseColor.rgb = mix(diffuseColor.rgb, gl, wm);
          float litW = wm * step(1.0 - uLit, h2) * uNight;`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          totalEmissiveRadiance += litW * mix(vec3(1.0, 0.55, 0.2), vec3(1.0, 0.82, 0.52), h1) * 1.05;`);
    };
    m.customProgramCacheKey = () => "facade";
    return m;
  };

  /* ---- Collects many copies of one shape into a single draw call ---- */
  K.Batch = class {
    constructor(geo, mat) { this.geo = geo; this.mat = mat; this.items = []; }
    add(x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, color = "#ffffff") {
      this.items.push({ x, y, z, sx, sy, sz, ry, color }); return this;
    }
    build(scene, cast = true, receive = true) {
      const mesh = new T.InstancedMesh(this.geo, this.mat, Math.max(1, this.items.length));
      mesh.count = this.items.length;
      const o = new T.Object3D(), c = new T.Color();
      this.items.forEach((i, n) => {
        o.position.set(i.x, i.y, i.z); o.scale.set(i.sx, i.sy, i.sz); o.rotation.set(0, i.ry, 0); o.updateMatrix();
        mesh.setMatrixAt(n, o.matrix); mesh.setColorAt(n, c.set(i.color));
      });
      mesh.castShadow = cast; mesh.receiveShadow = receive; mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    }
  };

  /* ---- Text painted on a plane ---- */
  K.label = (text, { w = 512, h = 128, bg = null, fg = "#fff", size = 92, weight = 800, round = 0 } = {}) => {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d");
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    const paint = () => {
      x.clearRect(0, 0, w, h);
      if (bg) { x.fillStyle = bg; x.beginPath(); x.roundRect(0, 0, w, h, round); x.fill(); }
      x.fillStyle = fg; x.textAlign = "center"; x.textBaseline = "middle";
      x.font = `${weight} ${size}px Bricolage, "Arial Black", sans-serif`;
      x.fillText(text, w / 2, h / 2 + size * 0.04);
      tex.needsUpdate = true;
    };
    paint();
    if (document.fonts) document.fonts.load(`${weight} 40px Bricolage`).then(paint, () => {});
    return tex;
  };
})();
