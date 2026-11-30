// Four explainers, one player. Each act gets a scene that shows the mechanic
// it is teaching, built from a handful of primitives so a phone can run it.
(function () {
  const VIOLET = 0x7b44c0;
  const INK = 0x1a1a1a;
  const RED = 0xe30613;
  const GREY = 0xd8d8d6;

  const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
  const clamp = (x) => Math.max(0, Math.min(1, x));

  const mat = (color, opts) => new THREE.MeshBasicMaterial(Object.assign({ color }, opts || {}));
  const lineMat = (color) => new THREE.LineBasicMaterial({ color });

  function ico(r, color) {
    return new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), mat(color));
  }
  function box(w, h, d, color) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(0, h / 2, 0); // pivot at the bottom, so scaling grows upward
    return new THREE.Mesh(g, mat(color));
  }
  function wireBox(s, color) {
    return new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(s, s, s)), lineMat(color));
  }

  // ---------------------------------------------------------------- act 01
  function buildTransfer(scene) {
    const alice = ico(0.46, VIOLET); alice.position.set(-2.25, 0, 0); scene.add(alice);
    const bob = ico(0.46, INK); bob.position.set(2.25, 0, 0); scene.add(bob);
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), mat(RED)); scene.add(shard);
    const block = wireBox(0.95, INK); scene.add(block);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.56, 48), mat(RED, { transparent: true, opacity: 0, side: THREE.DoubleSide }));
    ring.position.copy(bob.position); scene.add(ring);

    return (sec) => {
      alice.rotation.y += 0.004; bob.rotation.y -= 0.003;
      let p = 0, visible = true;
      if (sec < 2.0) p = ease(clamp(sec / 2.0)) * 0.5;
      else if (sec < 3.4) { p = 0.5; visible = false; }
      else if (sec < 5.2) p = 0.5 + ease(clamp((sec - 3.4) / 1.8)) * 0.5;
      else { p = 1; visible = false; }
      shard.position.set(-2.25 + p * 4.5, Math.sin(p * Math.PI) * 0.75, 0);
      shard.rotation.y += 0.05; shard.visible = visible;

      const on = sec > 1.9 && sec < 3.7;
      block.visible = on;
      block.rotation.y = 0.4 + sec * 0.35; block.rotation.x = 0.18;
      const s = on ? Math.min(ease(clamp((sec - 1.9) / 0.5)), 1 - ease(clamp((sec - 3.2) / 0.45)) * 0.9) : 0;
      block.scale.setScalar(Math.max(0.001, s || 0.001));
      block.material.color.setHex(sec > 2.6 && sec < 2.95 ? RED : INK);

      const pt = clamp((sec - 5.1) / 1.1);
      ring.scale.setScalar(1 + pt * 1.8);
      ring.material.opacity = pt > 0 && pt < 1 ? (1 - pt) * 0.9 : 0;
    };
  }

  // ---------------------------------------------------------------- act 02
  // Collateral stacks, debt rises, the line at 80% is where it becomes someone
  // else's profit to liquidate you.
  function buildCollateral(scene) {
    const slabs = [];
    for (let i = 0; i < 4; i++) {
      const s = box(1.15, 0.26, 0.65, VIOLET);
      s.position.set(-1.5, -0.55 + i * 0.29, 0);
      s.scale.setScalar(0.001);
      scene.add(s);
      slabs.push(s);
    }
    const bar = box(0.55, 1, 0.35, INK);
    bar.position.set(1.15, -0.75, 0);
    bar.scale.y = 0.001;
    scene.add(bar);

    const limit = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.07, 0.07), mat(RED));
    limit.position.set(1.15, -0.75 + 0.8 * 1.5, 0);
    scene.add(limit);

    const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.46, 40), mat(RED, { transparent: true, opacity: 0, side: THREE.DoubleSide }));
    ring.position.set(1.15, 0.15, 0);
    scene.add(ring);

    return (sec) => {
      slabs.forEach((s, i) => {
        const k = ease(clamp((sec - i * 0.25) / 0.5));
        s.scale.setScalar(Math.max(0.001, k));
        s.position.y = -0.55 + i * 0.29 + (1 - k) * 0.2;
      });
      const ltv = sec < 2.4 ? 0.62 * ease(clamp(sec / 2.4))
        : sec < 3.2 ? 0.62
        : 0.62 + 0.28 * ease(clamp((sec - 3.2) / 1.3));
      bar.scale.y = Math.max(0.001, ltv * 1.5);
      bar.material.color.setHex(ltv > 0.8 ? RED : INK);
      const pt = clamp((sec - 4.3) / 1.2);
      ring.scale.setScalar(1 + pt * 1.6);
      ring.material.opacity = pt > 0 && pt < 1 ? (1 - pt) * 0.8 : 0;
    };
  }

  // ---------------------------------------------------------------- act 03
  // Two pools, one price. The coin crossing is the swap; the levels move.
  function buildPools(scene) {
    // left reserve holds USDL (ink), right holds VIB (violet), matching the logos
    const left = box(0.9, 1.0, 0.9, INK); left.position.set(-1.75, -0.55, 0); scene.add(left);
    const right = box(0.9, 1.0, 0.9, VIOLET); right.position.set(1.75, -0.55, 0); scene.add(right);
    const levelL = box(0.86, 0.5, 0.86, 0x3d3d3d); levelL.position.set(-1.75, -0.53, 0); scene.add(levelL);
    const levelR = box(0.86, 0.5, 0.86, 0x9b6bd6); levelR.position.set(1.75, -0.53, 0); scene.add(levelR);

    // two coins, opposite colours, crossing in the same beat
    const coinIn = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 28), mat(INK));
    coinIn.rotation.x = Math.PI / 2;
    scene.add(coinIn);
    const coinOut = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 28), mat(VIOLET));
    coinOut.rotation.x = Math.PI / 2;
    scene.add(coinOut);

    return (sec) => {
      const t = clamp((sec - 0.6) / 2.9);
      const p = ease(t);
      const flying = t > 0.01 && t < 0.99;

      // your USDL leaves for the right reserve, in front of the pools so it reads
      coinIn.position.set(-1.15 + p * 2.3, -0.15 + Math.sin(p * Math.PI) * 0.85, 0.7);
      coinIn.visible = flying;
      // VIB comes back toward the left, slightly lower so the two do not overlap
      coinOut.position.set(1.15 - p * 2.3, -0.15 + Math.sin(p * Math.PI) * 0.55, 0.62);
      coinOut.visible = flying;
      coinIn.rotation.z += 0.07;
      coinOut.rotation.z -= 0.07;

      // one reserve fills while the other drains
      levelL.scale.y = 0.9 + 0.4 * p;
      levelR.scale.y = 0.9 - 0.32 * p;
      left.rotation.y = 0.18;
      right.rotation.y = -0.18;
    };
  }

  // ---------------------------------------------------------------- act 04
  // Four blocks link into a chain, then the whole thing signs off.
  function buildChain(scene) {
    const cubes = [];
    const links = [];
    for (let i = 0; i < 4; i++) {
      const c = box(0.62, 0.62, 0.62, GREY);
      c.position.set(-2.1 + i * 1.35, -0.31, 0);
      c.scale.setScalar(0.001);
      scene.add(c);
      cubes.push(c);
      if (i < 3) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.05), mat(GREY));
        l.position.set(-2.1 + i * 1.35 + 0.68, -0.31, 0);
        l.scale.x = 0.001;
        scene.add(l);
        links.push(l);
      }
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.44, 0.5, 40), mat(RED, { transparent: true, opacity: 0, side: THREE.DoubleSide }));
    ring.position.set(2.0, -0.31, 0);
    scene.add(ring);

    return (sec) => {
      cubes.forEach((c, i) => {
        const k = ease(clamp((sec - i * 0.55) / 0.5));
        c.scale.setScalar(Math.max(0.001, k));
        c.rotation.y = 0.45 + sec * 0.12;
        c.rotation.x = 0.22;
        const lit = sec > i * 0.55 + 0.4;
        c.material.color.setHex(lit ? (i === 3 ? VIOLET : INK) : GREY);
      });
      links.forEach((l, i) => {
        l.scale.x = Math.max(0.001, ease(clamp((sec - (i * 0.55 + 0.3)) / 0.4)));
      });
      const pt = clamp((sec - 2.9) / 1.4);
      ring.scale.setScalar(1 + pt * 1.4);
      ring.material.opacity = pt > 0 && pt < 1 ? (1 - pt) * 0.85 : 0;
    };
  }

  function buildEquities(scene) {
    // five holdings, heights follow price, the coin is a deposit
    const bars = [];
    const prices = [900, 150, 120, 400, 75];
    const max = Math.max(...prices);
    prices.forEach((p, i) => {
      const b = box(0.5, (p / max) * 1.5, 0.5, i % 2 ? VIOLET : INK);
      b.position.set(-1.8 + i * 0.55, -0.75, 0);
      b.scale.y = 0.001;
      scene.add(b);
      bars.push({ mesh: b, h: (p / max) * 1.5 });
    });

    const vault = wireBox(0.9, INK);
    vault.position.set(1.7, -0.3, 0);
    scene.add(vault);

    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 24), mat(RED));
    coin.rotation.x = Math.PI / 2;
    scene.add(coin);

    return (sec) => {
      bars.forEach((b, i) => {
        const k = clamp((sec - i * 0.18) / 0.6);
        b.mesh.scale.y = Math.max(0.001, ease(k) * b.h);
        b.mesh.position.y = -0.75 + (1 - ease(k)) * 0.15;
      });
      const t = clamp((sec - 1.4) / 2.2);
      coin.position.set(0.2 + ease(t) * 1.2, 0.15 + Math.sin(t * Math.PI) * 0.5, 0.5);
      coin.visible = t > 0.02 && t < 0.98;
      coin.rotation.z += 0.08;
      vault.rotation.y = 0.35 + sec * 0.25;
      vault.rotation.x = 0.2;
    };
  }

  // act 05: a coin and a punk assembling out of tiles
  function buildMint(scene) {
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 32), mat(VIOLET));
    coin.rotation.x = Math.PI / 2;
    coin.position.set(-1.6, 0, 0.4);
    scene.add(coin);

    const tiles = [];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const t = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.06), mat(INK));
        t.position.set(0.9 + c * 0.26 - 0.62, 0.62 - r * 0.26, 0);
        t.scale.setScalar(0.001);
        scene.add(t);
        tiles.push(t);
      }
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.66, 40), mat(RED, { transparent: true, opacity: 0, side: THREE.DoubleSide }));
    ring.position.set(0.94, 0, 0);
    scene.add(ring);

    return (sec) => {
      coin.rotation.z += 0.05;
      coin.position.y = Math.sin(sec * 1.2) * 0.12;
      tiles.forEach((t, i) => {
        const k = clamp((sec - 0.4 - i * 0.05) / 0.35);
        t.scale.setScalar(Math.max(0.001, ease(k)));
      });
      const pt = clamp((sec - 2.6) / 1.4);
      ring.scale.setScalar(1 + pt * 0.8);
      ring.material.opacity = pt > 0 && pt < 1 ? (1 - pt) * 0.8 : 0;
    };
  }

  // act 07: four options, one is right
  function buildQuiz(scene) {
    const bars = [];
    for (let i = 0; i < 4; i++) {
      const b = box(0.7, 0.5, 0.5, 0xd8d8d6);
      b.position.set(-2.0 + i * 1.35, -1.0, 0);
      b.scale.y = 0.001;
      scene.add(b);
      bars.push(b);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.48, 40), mat(RED, { transparent: true, opacity: 0, side: THREE.DoubleSide }));
    ring.position.set(-2.0 + 2 * 1.35, 0.1, 0.6);
    scene.add(ring);

    return (sec) => {
      const pick = 2;
      bars.forEach((b, i) => {
        const k = clamp((sec - i * 0.25) / 0.5);
        b.scale.y = Math.max(0.001, ease(k));
        b.position.y = -1.0 + (0.5 * b.scale.y) / 2; // keep the base on the floor
        const chosen = sec > 1.8 && i === pick;
        b.material.color.setHex(chosen ? RED : 0xd8d8d6);
      });
      const pt = clamp((sec - 2.4) / 1.4);
      ring.scale.setScalar(1 + pt * 1.2);
      ring.material.opacity = pt > 0 && pt < 1 ? (1 - pt) * 0.9 : 0;
      ring.rotation.z = 0.1;
    };
  }

  const BUILDERS = { 1: buildTransfer, 2: buildCollateral, 3: buildPools, 4: buildChain, 5: buildMint, 6: buildEquities, 7: buildQuiz };
  const DURATIONS = { 1: 6400, 2: 5600, 3: 5800, 4: 4400, 5: 5200, 6: 5200, 7: 4800 };

  function start(container, kind) {
    if (!window.THREE || !container || container.dataset.ready) return;
    container.dataset.ready = '1';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0.55, 7.2);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setClearColor(0xffffff, 0);
    container.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block';

    const root = new THREE.Group();
    root.position.y = 0.15;
    scene.add(root);
    const update = (BUILDERS[kind] || BUILDERS[1])(root);
    const DURATION = DURATIONS[kind] || 6000;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function resize() {
      const w = container.clientWidth, h = container.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    window.addEventListener('resize', resize);

    let raf = null;
    let t0 = performance.now();

    function frame(now) {
      const sec = (((now - t0) % DURATION) / DURATION) * 6.4;
      update(sec);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    }
    const play = () => { if (!raf && !reduce) { t0 = performance.now(); raf = requestAnimationFrame(frame); } };
    const stop = () => { if (raf) cancelAnimationFrame(raf); raf = null; };

    if (reduce) { update(2.6); renderer.render(scene, camera); }
    else new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? play() : stop())), { threshold: 0.12 }).observe(container);
  }

  window.LAB_FLOW = { start };
})();
