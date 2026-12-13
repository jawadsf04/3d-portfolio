/* Page behaviour. 3D scenes live in js/city.js and js/models.js */
(function () {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const has3D = !!(window.KIT && KIT.webgl && window.MODELS && window.createCity);
  if (!has3D) document.documentElement.classList.add("no3d");

  /* ===== Projects (from the CV). "pin" is the short name shown in the city ===== */
  const projects = [
    { model: "ziko", img: "ziko", cat: "web", kind: "Web app", pin: "ZIKO", title: "ZIKO Restaurant & Food Delivery Platform", tech: "Full-stack, Stripe, multi-vendor",
      desc: "Food delivery with restaurant categories, menus, customer ordering and order management.",
      points: ["Developed a full-stack food-delivery application with restaurant categories, menus, customer ordering, and order-management workflows.", "Worked on Stripe payment integration and a multi-vendor structure for supporting restaurant operations."] },
    { model: "muconnect", img: "muconnect", cat: "web", kind: "Capstone project", pin: "MuConnect", title: "MuConnect University Platform", tech: "Real-time chat, database-backed workflows",
      desc: "Group chat, course registration, quizzes, events and student services in one place.",
      points: ["Built features for a university-focused application, including real-time group chat, course registration, quizzes, events, and student services.", "Implemented database-backed workflows to support students and university-related activities."] },
    { model: "school", img: "school", cat: "desktop", kind: "Desktop app", pin: "School system", title: "School Management System", tech: "VB.NET, SQL Server",
      desc: "A desktop application that stores and manages school information and records.",
      points: ["Developed a desktop school-management application using VB.NET and SQL Server to store and manage school information and records.", "Implemented data-entry and record-management functionality for day-to-day administrative tasks."] },
    { model: "truck", img: "truck", cat: "web", kind: "Web app", pin: "Truck & Driver", title: "Truck & Driver Management System", tech: "React, Node.js, MongoDB",
      desc: "Driver and truck records, and who drives what, with screens for administrators.",
      points: ["Developed an application for maintaining driver and truck records, including driver details, truck information, and assignments.", "Implemented CRUD operations, driver-to-truck assignment workflows, and administrative screens."] },
    { model: "gym", img: "gym", cat: "web", kind: "Web app", pin: "Gym system", title: "Gym Management System", tech: "React, Node.js, MongoDB",
      desc: "Member profiles, memberships, trainers and attendance records.",
      points: ["Developed a gym-management application for organizing member profiles, memberships, trainers, and attendance records.", "Designed administrative workflows for monitoring membership information and managing gym operations."] },
    { model: "assistant", img: "ai-assistant", cat: "ai", kind: "AI", pin: "AI Assistant", title: "AI-Powered Assistant", tech: "AI / LLM integration, prompt design",
      desc: "Answers questions asked in natural language, with the context in mind.",
      points: ["Developed an AI assistant that uses natural-language prompts to answer user questions and provide context-aware responses.", "Worked with prompt design and AI-service integration to support conversational interactions."] },
    { model: "cv", img: "cv-analyzer", cat: "ai", kind: "AI", pin: "CV Analyzer", title: "AI-Powered CV Analyzer", tech: "AI / LLM integration",
      desc: "Reads a CV, extracts skills and experience, and compares them with a job's requirements.",
      points: ["Developed an AI-based CV analysis application to review resume content and extract relevant skills, experience, and qualifications.", "Implemented job-requirement matching to help compare candidate profiles with role expectations."] },
    { model: "unity", img: "unity-game", cat: "game", kind: "Personal projects", pin: "Unity 2D games", title: "Unity 2D Game Development", tech: "Unity, C#",
      desc: "Gameplay prototypes with physics, checkpoints, hazards and UI.",
      points: ["Created gameplay prototypes in Unity using C#, including physics, animation, triggers, checkpoints, hazards, UI, sprite sheets, and scene setup."] }
  ];

  const esc = s => s.replace(/&/g, "&amp;");
  const grid = $("#projectsGrid");
  grid.innerHTML = projects.map((p, i) => `
    <button class="project reveal" data-cat="${p.cat}" data-i="${i}">
      <div class="view">${has3D ? "<canvas></canvas>" : `<img src="assets/projects/${p.img}.svg" alt="" loading="lazy">`}<span class="kind">${p.kind}</span><span class="open">Open</span></div>
      <h3>${esc(p.title)}</h3>
      <p>${p.desc}</p>
      <p class="tech">${p.tech}</p>
    </button>`).join("");
  const cards = $$(".project").map((el, i) => ({ el, canvas: el.querySelector("canvas"), i, yaw: 0, to: 0, seen: false }));

  $("#filters").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    $$("#filters button").forEach(x => x.setAttribute("aria-pressed", x === b));
    cards.forEach(c => { c.el.hidden = !(b.dataset.filter === "all" || b.dataset.filter === projects[c.i].cat); });
  });
  grid.addEventListener("click", e => { const c = e.target.closest(".project"); if (c) openProject(+c.dataset.i); });

  /* ===== 3D models are built the first time they are needed ===== */
  const worlds = {};
  const world = i => worlds[i] || (worlds[i] = MODELS.create(projects[i].model));
  cards.forEach(c => {
    new IntersectionObserver(([e]) => { c.seen = e.isIntersecting; }, { rootMargin: "80px" }).observe(c.el);
    c.el.addEventListener("pointermove", e => { if (e.pointerType === "mouse") { const r = c.el.getBoundingClientRect(); c.to = ((e.clientX - r.left) / r.width - 0.5) * -1.1; } });
    c.el.addEventListener("pointerleave", () => { c.to = 0; });
  });

  /* ===== Project dialog ===== */
  const modal = $("#modal"), view = $("#modalView"), big = { i: -1, yaw: 0, to: 0, drag: null };
  function openProject(i) {
    const p = projects[i];
    $("#modalSub").textContent = p.kind; $("#modalTitle").textContent = p.title;
    $("#modalPoints").innerHTML = p.points.map(t => `<li>${t}</li>`).join(""); $("#modalTags").textContent = p.tech;
    $("#modalImg").hidden = has3D; $("#modalCanvas").hidden = !has3D; view.querySelector("span").hidden = !has3D;
    if (!has3D) $("#modalImg").src = `assets/projects/${p.img}.svg`;
    Object.assign(big, { i, yaw: -0.7, to: 0 });
    modal.showModal(); modal.scrollTop = 0; document.body.classList.add("locked");
  }
  modal.addEventListener("close", () => { big.i = -1; document.body.classList.remove("locked"); });
  modal.addEventListener("click", e => { if (e.target === modal) modal.close(); });
  $("#modalClose").addEventListener("click", () => modal.close());
  view.addEventListener("pointerdown", e => { big.drag = { x: e.clientX, to: big.to }; view.setPointerCapture(e.pointerId); });
  view.addEventListener("pointermove", e => { if (big.drag) big.to = big.drag.to - (e.clientX - big.drag.x) * 0.008; });
  ["pointerup", "pointercancel"].forEach(n => view.addEventListener(n, () => { big.drag = null; }));

  /* ===== Dark / light mode ===== */
  const root = document.documentElement, themeBtn = $("#theme");
  function setTheme(mode, save) {
    root.dataset.theme = mode; const dark = mode === "dark";
    if (window.KIT) KIT.dark = dark;
    themeBtn.setAttribute("aria-pressed", dark); themeBtn.title = dark ? "Switch to light mode" : "Switch to dark mode";
    $('meta[name="theme-color"]').content = dark ? "#12152a" : "#f6f0e6";
    if (save) try { localStorage.setItem("theme", mode); } catch (e) {}
  }
  setTheme(root.dataset.theme === "light" ? "light" : "dark");
  themeBtn.addEventListener("click", () => setTheme(root.dataset.theme === "dark" ? "light" : "dark", true));

  /* ===== Navigation ===== */
  const menu = $("#menu"), burger = $("#burger");
  const setMenu = open => { menu.classList.toggle("open", open); burger.setAttribute("aria-expanded", open); };
  burger.addEventListener("click", () => setMenu(!menu.classList.contains("open")));
  menu.addEventListener("click", () => setMenu(false));
  document.addEventListener("keydown", e => { if (e.key === "Escape") setMenu(false); });
  const links = $$("#menu a"), targets = links.map(a => $(a.getAttribute("href")));
  function markNav() {
    let cur = -1; const line = innerHeight * 0.4;
    targets.forEach((s, i) => { if (s.getBoundingClientRect().top <= line) cur = i; });
    if ($("#contact").getBoundingClientRect().top <= line) cur = -1;
    links.forEach((a, i) => { a.classList.toggle("on", i === cur); i === cur ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"); });
  }
  addEventListener("scroll", markNav, { passive: true }); markNav();

  /* ===== Text comes into focus on scroll ===== */
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.12 });
  $$(".reveal").forEach(el => io.observe(el));
  const lang = $("#langCard");
  new IntersectionObserver(([e]) => lang.classList.toggle("in", e.isIntersecting), { threshold: 0.3 }).observe(lang);
  $("#year").textContent = new Date().getFullYear();

  /* ===== Footer skyline ===== */
  const sky = $("#skyline"), sx = sky.getContext("2d"); let skyBuildings = [], skyOn = false, skyLast = 0;
  function layoutSkyline() {
    const dpr = Math.min(devicePixelRatio || 1, 2), w = sky.clientWidth, h = sky.clientHeight;
    sky.width = w * dpr; sky.height = h * dpr; sx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; r();
    skyBuildings = [];
    const u = clamp(w / 1400, 0.5, 1.3);
    for (const row of [0, 1]) for (let x = -10; x < w;) {
      const bw = (36 + r() * 60) * u, bh = h * (row ? 0.28 + r() * 0.3 : 0.45 + Math.pow(r(), 2) * 0.5), win = [];
      const cw = 11 * u, ch = 14 * u, nx = Math.floor((bw - 8 * u) / cw), ny = Math.floor((bh - 10 * u) / ch);
      for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) win.push({ x: x + (bw - nx * cw) / 2 + a * cw + 2.5 * u, y: h - bh + 9 * u + b * ch, on: r() < (row ? 0.42 : 0.26) });
      skyBuildings.push({ x, bw, bh, row, win, u }); x += bw + r() * 8 * u;
    }
  }
  function drawSkyline(t) {
    if (t - skyLast < 0.12) return; skyLast = t;
    const w = sky.clientWidth, h = sky.clientHeight; sx.clearRect(0, 0, w, h);
    for (const b of skyBuildings) {
      sx.fillStyle = b.row ? "#1d2140" : "#4a2c5e"; sx.fillRect(b.x, h - b.bh, b.bw, b.bh);
      const q = b.win[Math.floor(Math.random() * b.win.length * 14)]; if (q) q.on = !q.on;
      for (const n of b.win) if (n.on) { sx.fillStyle = b.row ? "#ffc56f" : "#e58a6b"; sx.fillRect(n.x, n.y, 5.5 * b.u, 7.5 * b.u); }
    }
  }
  layoutSkyline(); new IntersectionObserver(([e]) => { skyOn = e.isIntersecting; }).observe(sky);

  /* ===== City + skills building ===== */
  const cityEl = $("#home"), stackEl = $("#skills"), plates = $$(".plate"), steps = $$("#stackSteps li"), bar = $$("#stackBar button"), pinsEl = $("#pins");
  const progress = el => { const r = el.getBoundingClientRect(); return { p: clamp(-r.top / (r.height - innerHeight)), vis: r.bottom > 0 && r.top < innerHeight }; };
  const plateMid = { from: p => +p.dataset.from, to: p => +p.dataset.to };
  function setPlates(p) { plates.forEach(el => el.classList.toggle("on", p >= plateMid.from(el) && p < plateMid.to(el))); }
  function setStep(v) {
    const k = clamp(Math.floor(v), 0, 5);
    steps.forEach((s, i) => { s.classList.toggle("on", i === k); s.classList.toggle("past", i < k); });
    bar.forEach((b, i) => { b.classList.toggle("on", i === k); b.style.setProperty("--f", clamp(v - i).toFixed(2)); });
  }
  bar.forEach((b, i) => b.addEventListener("click", () => {
    const top = stackEl.getBoundingClientRect().top + scrollY; scrollTo({ top: top + (stackEl.offsetHeight - innerHeight) * ((i + 0.72) / 6.2), behavior: "smooth" });
  }));
  if (!has3D) { addEventListener("resize", layoutSkyline); (function f(ms) { if (skyOn) drawSkyline(ms / 1000); requestAnimationFrame(f); })(0); return; }

  const small = matchMedia("(max-width: 800px)").matches;
  const city = createCity($("#city"), small); let stack = null;
  city.placePins(projects.length);
  const pins = projects.map((p, i) => {
    const b = document.createElement("button"); b.className = "pin"; b.innerHTML = `<span>${esc(p.pin)}</span>`; b.setAttribute("aria-label", "Open project: " + p.title);
    b.addEventListener("click", () => openProject(i)); pinsEl.appendChild(b); return b;
  });
  const mouse = { x: 0, y: 0 };
  addEventListener("pointermove", e => { if (e.pointerType === "mouse") { mouse.x = (e.clientX / innerWidth) * 2 - 1; mouse.y = (e.clientY / innerHeight) * 2 - 1; } }, { passive: true });
  let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { city.resize(); layoutSkyline(); }, 120); });

  let cp = progress(cityEl).p, sp = progress(stackEl).p, last = performance.now(), frame = 0, slow = 0, count = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const raw = (now - last) / 1000, dt = Math.min(0.1, raw), t = now / 1000; last = now; frame++;
    const follow = 1 - Math.exp(-dt * 7), c = progress(cityEl), s = progress(stackEl), busy = big.i >= 0;

    cp += (c.p - cp) * follow;
    if (c.vis && !busy) {
      city.render(cp, t, mouse); setPlates(cp);
      const on = cp < 0.14; pinsEl.classList.toggle("off", !on);
      if (on) city.pins.forEach((v, i) => {
        const q = city.project(v), el = pins[i];
        el.style.display = q.ok && q.x > 50 && q.x < innerWidth - 50 && q.y > 110 ? "" : "none";
        el.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px)`;
      });
      /* drop resolution if the computer struggles */
      if (raw < 0.2) { count++; if (raw > 0.034) slow++; }
      if (count >= 60) { if (slow > 36) city.lowerQuality(); count = slow = 0; }
    }
    sp += (s.p - sp) * follow;
    if (s.vis && !busy) {
      stack = stack || MODELS.createStack();
      const v = sp * 6.2; stack.draw($("#stack"), Math.min(6, v), t, innerWidth <= 800); setStep(Math.min(5.999, v)); stackEl.classList.toggle("dusk", v > 5.5);
    }
    if (busy) {
      big.yaw += (big.to - big.yaw) * (1 - Math.exp(-dt * 6)); world(big.i).draw($("#modalCanvas"), t, big.yaw, 1.6);
    } else cards.forEach((k, n) => {
      if (!k.seen || k.el.hidden || (c.vis && s.vis)) return;
      k.yaw += (k.to - k.yaw) * follow;
      if ((frame + n) % 2 === 0) world(k.i).draw(k.canvas, t, k.yaw, 1.5);
    });
    if (skyOn) drawSkyline(t);
  }
  requestAnimationFrame(loop);
})();
