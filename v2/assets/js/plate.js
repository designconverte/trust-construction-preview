/*
 * Hero plate: a cover photo held by Phillips screws. Opening takes the screws out and removes the cover the way that
 * kind of work comes off: panel (swings on the last screw and drops), courses (siding, top first), boards (deck boards
 * lift one by one), doors (cabinet doors open on their hinges). Closing puts it back in installation order.
 * Poses are pure functions of time, so a drag can scrub them. No dependencies.
 */
(function () {
  'use strict';
  const script = document.currentScript;
  const root = document.querySelector('[data-plate]');
  if (!root) return;

  const IMG = new URL('../img/work/', script.src).href;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 899px)');
  const $ = (s, r = root) => r.querySelector(s);
  const box = $('.plate__box');
  const cover = $('.plate__cover');
  const under = $('.plate__under');
  const holes = $('.plate__holes');
  const btn = $('[data-plate-toggle]');
  const btnText = $('[data-plate-label]');
  const cap = $('[data-plate-caption]');

  const JOBS = {
    'home-addition': {
      kind: 'panel', ar: '5 / 6', max: 0,
      d: ['hero-add-cover', 'hero-add-under', [800, 1200]], m: ['hero-add-cover-m', 'hero-add-under-m', [780, 1080]],
      pos: ['50% 42%', '50% 30%'],
      cap: ['Barrington, NH. Siding, white trim, stairs to the yard.', 'Under it: green sheathing, seams taped.'],
    },
    'siding-windows': {
      kind: 'courses', ar: '1 / 1', max: 0,
      d: ['hero-side-cover', 'hero-side-under', [800, 1200], [800, 1130]], m: ['hero-side-cover-m', 'hero-side-under-m', [780, 1080]],
      pos: ['50% 60%', '50% 50%'],
      cap: ['Marblehead, MA. White shingles, dark windows.', 'Under it: green sheathing, windows already set.'],
    },
    'deck-porch': {
      kind: 'boards', ar: '4 / 3', max: 560,
      d: ['hero-deck-cover', 'hero-deck-under', [720]], m: ['hero-deck-cover', 'hero-deck-under', [720]],
      pos: ['50% 62%', '50% 58%'],
      cap: ['Billerica, MA. Deck and stairs in the snow.', 'Under it: posts, beams and joists.'],
    },
    remodel: {
      kind: 'doors', ar: '4 / 3', max: 0,
      d: ['hero-room-cover', 'hero-room-under', [800, 1200]], m: ['hero-room-cover', 'hero-room-under', [800, 1200]],
      pos: ['50% 60%', '50% 66%'],
      cap: ['Lowell, MA. Kitchen cabinets and a wood floor.', 'Under it: subfloor and cement board.'],
    },
  };
  JOBS.other = JOBS['home-addition'];

  const clamp = (v) => Math.min(1, Math.max(0, v));
  const seg = (t, a, d) => clamp((t - a) / d);
  const inOut = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
  const out = (x) => 1 - Math.pow(1 - x, 3);
  const back = (x) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2);

  let job = 'home-addition';
  let open = false;
  let pieces = [];
  let screws = [];
  let kind = null;
  let W = 0;
  let H = 0;
  let raf = 0;
  let timer = 0;
  let touched = false;
  let nudge = 0;
  let demo = 0; // 1 opening, 2 holding, 3 closing
  let token = 0;
  let now_ = 0;

  const inset = () => (W < 420 ? 20 : 26);

  // screws
  function addScrew(x, y, small) {
    const el = document.createElement('span');
    el.className = small ? 'screw screw--s' : 'screw';
    el.innerHTML = '<svg viewBox="0 0 13.12 13.12" aria-hidden="true"><use href="#ph"/></svg>';
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.r0 = [52, 33, 58, 40][screws.length % 4];
    box.appendChild(el);
    const hole = document.createElement('i');
    hole.style.left = `${x}px`;
    hole.style.top = `${y}px`;
    if (small) hole.className = 's';
    holes.appendChild(hole);
    screws.push(el);
  }
  function unscrew(el, u) {
    const a = clamp(u / 0.72);
    const d = clamp((u - 0.72) / 0.28);
    el.style.transform = `translate3d(0,${(d * d * 130).toFixed(1)}px,0) rotate(${(el.r0 - 540 * inOut(a) - 60 * d).toFixed(1)}deg) scale(${(1 + 0.55 * a).toFixed(3)})`;
    el.style.opacity = u >= 1 ? 0 : 1 - d * d;
    el.style.setProperty('--lift', a.toFixed(2));
  }
  function tighten(el, u) {
    const s = u >= 1 ? 1 : 1.55 - 0.55 * inOut(u);
    el.style.opacity = u <= 0 ? 0 : clamp(u * 6);
    el.style.transform = `rotate(${(el.r0 - 540 * (1 - inOut(u))).toFixed(1)}deg) scale(${s.toFixed(3)})`;
    el.style.setProperty('--lift', (1 - u).toFixed(2));
  }

  // pieces of the cover photo
  function addPiece(x, y, w, h, cls) {
    const el = document.createElement('div');
    const nw = cover.naturalWidth || 3;
    const nh = cover.naturalHeight || 2;
    const k = Math.max(W / nw, H / nh);
    const pos = (getComputedStyle(cover).objectPosition || '50% 50%').split(' ').map((v) => parseFloat(v) / 100);
    const ox = (W - nw * k) * pos[0] - x;
    const oy = (H - nh * k) * pos[1] - y;
    el.className = `piece ${cls}`;
    el.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;background-size:${nw * k}px ${nh * k}px;background-position:${ox}px ${oy}px`;
    el.style.backgroundImage = `url("${cover.currentSrc || cover.src}")`;
    box.appendChild(el);
    pieces.push(el);
    return el;
  }
  function put(el, tr, o, loose) {
    if (el.loose !== loose) {
      el.loose = loose;
      el.classList.toggle('is-loose', Boolean(loose));
    }
    el.style.transform = tr;
    el.style.opacity = o;
  }

  const G = 3400;
  const KINDS = {
    // one panel, four screws: swings on the top right one, then drops
    panel: {
      T: 3.1, Tc: 2.1, ticks: [0.36, 0.64, 0.92, 2.2], ticksC: [0.55, 1.45, 1.75, 2.05],
      build() {
        const i = inset();
        addPiece(0.5, 0.5, W - 1, H - 1, 'piece--panel').style.transformOrigin = `${W - i}px ${i}px`;
        [[W - i, H - i], [i, H - i], [i, i], [W - i, i]].forEach((p) => addScrew(p[0], p[1]));
        this.eq = (Math.atan2(W / 2 - i, H / 2 - i) * 180) / Math.PI;
      },
      open(t) {
        unscrew(screws[0], Math.max(nudge, seg(t, 0, 0.5)));
        unscrew(screws[1], seg(t, 0.28, 0.5));
        unscrew(screws[2], seg(t, 0.56, 0.5));
        unscrew(screws[3], seg(t, 1.85, 0.5));
        const s = t - 0.95;
        const shake = s < 0 ? Math.sin(t * 46) * 0.12 * seg(t, 0.1, 0.3) * (1 - seg(t, 0.8, 0.15)) : 0;
        const th = s <= 0 ? 0 : this.eq * (1 - Math.exp(-2.1 * s) * Math.cos(5.6 * s));
        const f = Math.max(0, t - 2.22);
        put(pieces[0], `translate3d(${(-f * 40).toFixed(1)}px,${(0.5 * G * f * f).toFixed(1)}px,0) rotate(${(-th - f * 34 + shake).toFixed(2)}deg)`, t >= this.T ? 0 : 1, s > 0);
      },
      close(t) {
        const a = out(seg(t, 0, 0.55));
        const th = this.eq * (1 - (t > 0.62 ? back(seg(t, 0.62, 0.6)) : 0));
        put(pieces[0], `translate3d(0,${((1 - a) * (H * 1.5 + 80)).toFixed(1)}px,0) rotate(${(-th).toFixed(2)}deg)`, t > 0 ? 1 : 0, t < 1.15);
        tighten(screws[3], seg(t, 0.4, 0.3));
        [2, 1, 0].forEach((k, n) => tighten(screws[k], seg(t, 1.15 + n * 0.28, 0.36)));
      },
    },
    // siding: courses come off from the top and go back from the bottom
    courses: {
      T: 2.9, Tc: 2.4,
      build() {
        this.n = H < 260 ? 5 : 7;
        const h = H / this.n;
        const i = W < 420 ? 16 : 20;
        for (let k = 0; k < this.n; k += 1) {
          addPiece(0, k * h, W, h + 0.5, 'piece--course');
          addScrew(i, k * h + h / 2, true);
          addScrew(W - i, k * h + h / 2, true);
        }
        pieces.forEach((p, k) => {
          p.style.transformOrigin = `${W - i}px 50%`;
          p.style.zIndex = this.n - k;
        });
        this.step = 1.75 / this.n;
        this.ticks = pieces.map((_p, k) => k * this.step + 0.3);
        this.ticksC = pieces.map((_p, k) => k * this.step + 0.5);
      },
      open(t) {
        pieces.forEach((p, k) => {
          const a = k * this.step;
          unscrew(screws[2 * k], seg(t, a, 0.36));
          unscrew(screws[2 * k + 1], seg(t, a + 0.2, 0.36));
          const s = Math.max(0, t - a - 0.28);
          const f = Math.max(0, s - 0.17);
          put(p, `translate3d(${(-f * 26).toFixed(1)}px,${(0.5 * G * f * f).toFixed(1)}px,0) rotate(${(-Math.min(5.5, 260 * s * s) - f * 16).toFixed(2)}deg)`, t >= this.T ? 0 : 1, s > 0);
        });
      },
      close(t) {
        pieces.forEach((p, k) => {
          const a = (this.n - 1 - k) * this.step;
          const m = out(seg(t, a, 0.4));
          put(p, `translate3d(0,${((1 - m) * (H * 0.5 + 60)).toFixed(1)}px,0) rotate(${((1 - m) * -4).toFixed(2)}deg)`, seg(t, a, 0.12), t > a && m < 1);
          tighten(screws[2 * k], seg(t, a + 0.3, 0.3));
          tighten(screws[2 * k + 1], seg(t, a + 0.38, 0.3));
        });
      },
    },
    // deck: boards lift from the near end, one by one
    boards: {
      T: 2.7, Tc: 2.5,
      build() {
        this.n = W < 420 ? 6 : 8;
        const w = W / this.n;
        for (let k = 0; k < this.n; k += 1) {
          addPiece(k * w, 0, w + 0.5, H, 'piece--board').style.transformOrigin = '50% 0';
          addScrew(k * w + w / 2, 18, true);
          addScrew(k * w + w / 2, H - 18, true);
        }
        this.step = 1.45 / this.n;
        this.ticks = pieces.map((_p, k) => k * this.step + 0.3);
        this.ticksC = pieces.map((_p, k) => k * this.step + 0.6);
      },
      open(t) {
        pieces.forEach((p, k) => {
          const a = k * this.step;
          unscrew(screws[2 * k + 1], seg(t, a, 0.4));
          unscrew(screws[2 * k], seg(t, a + 0.14, 0.4));
          const l = out(seg(t, a + 0.28, 0.4));
          const f = seg(t, a + 0.5, 0.55);
          put(p, `perspective(900px) translate3d(0,${(-f * f * (H + 60)).toFixed(1)}px,${(f * 60).toFixed(1)}px) rotateX(${(34 * l).toFixed(2)}deg)`, f >= 1 ? 0 : 1, l > 0);
          p.style.zIndex = l > 0 ? 5 : 1;
        });
      },
      close(t) {
        pieces.forEach((p, k) => {
          const a = k * this.step;
          const m = out(seg(t, a, 0.45));
          const l = 1 - inOut(seg(t, a + 0.25, 0.28));
          put(p, `perspective(900px) translate3d(0,${((1 - m) * -(H + 60)).toFixed(1)}px,0) rotateX(${(34 * l).toFixed(2)}deg)`, t > a ? 1 : 0, l > 0);
          tighten(screws[2 * k], seg(t, a + 0.5, 0.3));
          tighten(screws[2 * k + 1], seg(t, a + 0.56, 0.3));
        });
      },
    },
    // remodel: two cabinet doors on their hinges
    doors: {
      T: 2.2, Tc: 1.9, ticks: [0.36, 0.5, 0.64, 0.78], ticksC: [1.2, 1.35, 1.5, 1.65],
      build() {
        const w = W / 2;
        const i = inset();
        addPiece(0, 0, w, H, 'piece--door').style.transformOrigin = '0 50%';
        addPiece(w, 0, w, H, 'piece--door').style.transformOrigin = '100% 50%';
        [[w - i, H - i], [w + i, H - i], [w - i, i], [w + i, i]].forEach((p) => addScrew(p[0], p[1]));
      },
      pose(q) {
        const o = q >= 1 ? 0 : 1;
        put(pieces[0], `perspective(2200px) rotateY(${(-93 * q).toFixed(2)}deg)`, o, q > 0);
        put(pieces[1], `perspective(2200px) rotateY(${(93 * q).toFixed(2)}deg)`, o, q > 0);
      },
      open(t) {
        screws.forEach((s, k) => unscrew(s, seg(t, k * 0.14, 0.45)));
        const x = clamp((t - 0.74) / 1.3);
        this.pose(t >= this.T ? 1 : Math.min(0.999, 1 - Math.exp(-3.4 * x * x) * (1 - x)));
      },
      close(t) {
        this.pose(t <= 0 ? 1 : Math.max(0, 1 - out(seg(t, 0, 0.9))));
        screws.forEach((s, k) => tighten(s, seg(t, 0.95 + k * 0.16, 0.36)));
      },
    },
  };

  // state
  function clear() {
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    raf = 0;
    pieces.forEach((p) => p.remove());
    screws.forEach((s) => s.remove());
    holes.textContent = '';
    pieces = [];
    screws = [];
  }
  function rest() {
    raf = 0;
    root.classList.remove('is-moving');
    if (!kind) return;
    if (open) kind.open(kind.T);
    else kind.open(0);
  }
  function build() {
    clear();
    const r = box.getBoundingClientRect();
    W = r.width;
    H = r.height;
    if (!W || !H) return;
    kind = KINDS[JOBS[job].kind];
    kind.build();
    root.classList.add('is-built');
    rest();
  }
  function label() {
    const j = JOBS[job];
    btnText.textContent = open ? 'Put it back' : 'See how it was built';
    cap.textContent = j.cap[open ? 1 : 0];
    root.classList.toggle('is-open', open);
    cover.setAttribute('aria-hidden', String(open));
    under.setAttribute('aria-hidden', String(!open));
  }
  function buzz() {
    if (!touched || !navigator.vibrate) return;
    try {
      navigator.vibrate(7);
    } catch (_error) {
      // not allowed here
    }
  }
  function run(next, from, done) {
    if (!pieces.length) build();
    cancelAnimationFrame(raf);
    open = next;
    label();
    if (still.matches || !kind) {
      rest();
      return;
    }
    root.classList.add('is-moving');
    const opening = open;
    const T = opening ? kind.T : kind.Tc;
    const ticks = opening ? kind.ticks : kind.ticksC;
    const start = from || 0;
    let t0 = 0;
    let n = ticks.filter((x) => x < start).length;
    const frame = (now) => {
      if (!t0) t0 = now - start * 1000;
      const t = (now - t0) / 1000;
      while (n < ticks.length && t >= ticks[n]) {
        buzz();
        n += 1;
      }
      if (t >= T) {
        nudge = 0;
        rest();
        if (done) done();
        return;
      }
      now_ = t;
      if (opening) kind.open(t);
      else kind.close(t);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }

  // photos
  function setPhoto(img, i, j) {
    const set = (cfg) => (i && cfg[3] ? cfg[3] : cfg[2]).map((w) => `${IMG}${cfg[i]}-${w}.webp ${w}w`).join(', ');
    const s = img.previousElementSibling;
    if (s && s.tagName === 'SOURCE') s.srcset = set(j.m);
    img.srcset = set(j.d);
    img.alt = j.cap[i];
    img.style.objectPosition = j.pos[i];
  }
  const ready = (img) => (img.decode ? img.decode().catch(() => {}) : Promise.resolve());

  function select(next, auto) {
    const j = JOBS[next];
    if (!j) return;
    const same = JOBS[job] === j;
    job = next;
    token += 1;
    const my = token;
    clearTimeout(timer);
    root.classList.remove('is-invite');
    if (same) {
      if (auto && !open && !raf && !still.matches) timer = setTimeout(() => my === token && run(true), 200);
      return;
    }
    clear();
    kind = null;
    open = false;
    nudge = 0;
    root.classList.remove('is-built', 'is-moving');
    root.classList.add('is-loading');
    root.dataset.job = next;
    root.style.setProperty('--ar', j.ar);
    root.style.setProperty('--max', j.max ? `${j.max}px` : '9999px');
    under.loading = 'eager';
    setPhoto(cover, 0, j);
    setPhoto(under, 1, j);
    label();
    Promise.all([ready(cover), ready(under)]).then(() => {
      if (my !== token) return;
      root.classList.remove('is-loading');
      build();
      if (auto && !still.matches) timer = setTimeout(() => my === token && run(true), 600);
    });
  }

  // input
  function toggle() {
    root.classList.remove('is-invite');
    touched = true;
    token += 1;
    clearTimeout(timer);
    const f = from0;
    from0 = 0;
    run(!open, !open ? f : 0);
  }
  btn.addEventListener('click', toggle);
  let drag = null;
  box.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, on: false, t: 0 };
  });
  box.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = Math.abs(e.clientX - drag.x);
    if (!drag.on) {
      if (dx < 10 || dx < Math.abs(e.clientY - drag.y) || open || still.matches || raf || !kind) return;
      drag.on = true;
      touched = true;
      token += 1;
      clearTimeout(timer);
      try {
        box.setPointerCapture(e.pointerId);
      } catch (_error) {
        // pointer already gone
      }
      root.classList.add('is-moving');
    }
    drag.t = clamp((dx - 10) / (W * 0.8)) * kind.T;
    kind.open(drag.t);
  });
  // plays once on its own so the visitor sees what the button does; any input stops it
  const EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
  function endDemo(invite) {
    EVENTS.forEach((n) => removeEventListener(n, stopDemo, true));
    demo = 0;
    cap.setAttribute('aria-live', 'polite');
    if (invite) root.classList.add('is-invite');
  }
  function stopDemo(e) {
    const was = demo;
    endDemo(false);
    touched = true;
    clearTimeout(timer);
    if (was === 3) return; // already going back on
    cancelAnimationFrame(raf);
    raf = 0;
    open = false;
    label();
    const mine = e.target && e.target.closest && e.target.closest('[data-plate]');
    let t = was === 2 ? kind.T : now_;
    if (mine) {
      from0 = t;
      setTimeout(() => {
        if (!raf && !drag && !open && from0) rewind0();
      }, 400);
      return;
    }
    rewind0();
    function rewind0() {
      const t0 = performance.now();
      const base = t;
      const f = (n) => {
        t = base - (n - t0) / 160;
        if (t <= 0) {
          from0 = 0;
          rest();
          return;
        }
        kind.open(t);
        raf = requestAnimationFrame(f);
      };
      root.classList.add('is-moving');
      raf = requestAnimationFrame(f);
    }
  }
  addEventListener('scroll', () => {
    if (demo && demo !== 3 && box.getBoundingClientRect().bottom < 80) stopDemo({ target: null });
  }, { passive: true });
  let from0 = 0;
  function startDemo() {
    const r = box.getBoundingClientRect();
    if (touched || open || raf || still.matches || document.hidden || document.querySelector('dialog[open]')) return;
    if (JOBS[job].kind !== 'panel' || r.bottom < 160 || r.top > innerHeight - 120 || scrollY > 60) return;
    cap.setAttribute('aria-live', 'off');
    EVENTS.forEach((n) => addEventListener(n, stopDemo, { capture: true, passive: true }));
    demo = 1;
    run(true, 0, () => {
      demo = 2;
      timer = setTimeout(() => {
        demo = 3;
        run(false, 0, () => endDemo(true));
      }, 1700);
    });
  }
  function drop(e) {
    const d = drag;
    drag = null;
    if (!d) return;
    if (!d.on) {
      if (e.type === 'pointerup' && Math.abs(e.clientX - d.x) < 8 && Math.abs(e.clientY - d.y) < 8) toggle();
      return;
    }
    if (d.t > kind.T * 0.28) {
      run(true, d.t);
      return;
    }
    const t0 = performance.now();
    const rewind = (now) => {
      const t = d.t - (now - t0) / 350;
      if (t <= 0) {
        rest();
        return;
      }
      kind.open(t);
      raf = requestAnimationFrame(rewind);
    };
    raf = requestAnimationFrame(rewind);
  }
  box.addEventListener('pointerup', drop);
  box.addEventListener('pointercancel', drop);
  box.addEventListener('dragstart', (e) => e.preventDefault());

  document.addEventListener('change', (e) => {
    if (!e.target || e.target.name !== 'service') return;
    touched = true;
    const r = root.getBoundingClientRect();
    select(e.target.value, r.bottom > 80 && r.top < innerHeight - 40 && !document.querySelector('dialog[open]'));
  });
  document.addEventListener('cs:form_submit', () => {
    if (open) run(false);
  });

  addEventListener('resize', () => {
    const r = box.getBoundingClientRect();
    if (!pieces.length || (Math.abs(r.width - W) < 1 && Math.abs(r.height - H) < 1)) return;
    build();
  });
  narrow.addEventListener('change', () => ready(cover).then(build));

  window.trustPlate = {
    select,
    demo: () => demo,
    state: () => ({ job, open, moving: root.classList.contains('is-moving') }),
    at(way, t) {
      open = way === 'open';
      label();
      kind[way](t);
    },
  };
  label();

  // the photo stays as it is until after load; then the pieces take its place
  function start() {
    ready(cover).then(() => {
      under.loading = 'eager';
      // the cover photo must have been painted before the pieces take its place
      setTimeout(() => requestAnimationFrame(() => {
        if (!kind) build();
        if (!still.matches) timer = setTimeout(startDemo, 1300);
      }), 500);
    });
  }
  if (document.readyState === 'complete') start();
  else addEventListener('load', start);
})();
