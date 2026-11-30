/* Page behavior: one form that lives in the hero and in the sheet, scroll scenes, videos that load near the screen. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phone = matchMedia('(max-width: 899px)');
  const root = document.documentElement;
  const clamp = (v) => Math.min(1, Math.max(0, v));

  // jump that keeps its target while the page changes height
  function glide(getY) {
    if (still) {
      scrollTo(0, getY());
      return;
    }
    const y0 = scrollY;
    const t0 = performance.now();
    const step = (now) => {
      const q = clamp((now - t0) / 760);
      const e = q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2;
      scrollTo(0, y0 + (getY() - y0) * e);
      if (q < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // one scroll loop for every scene
  const scenes = [];
  let tick = 0;
  const frame = () => {
    tick = 0;
    scenes.forEach((f) => f());
  };
  const ask = () => {
    if (!tick) tick = requestAnimationFrame(frame);
  };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);

  // ── form ──────────────────────────────────────────────────────────────────
  const form = $('[data-form]');
  const note = $('[data-area-note]', form);
  const zip = form.elements.zip;
  const stepOf = () => {
    const el = $$('[data-cs-step]', form).find((x) => !x.hidden);
    return el ? el.dataset.csStep : '1';
  };

  // MA: 010–027 and 055; NH: 030–038
  const inArea = (z) => /^(01\d|02[0-7]|055|03[0-8])/.test(z);
  let told = '';
  form.addEventListener('input', (e) => {
    if (e.target !== zip) return;
    const z = zip.value.replace(/\D/g, '').slice(0, 5);
    const far = z.length === 5 && !inArea(z);
    note.hidden = !far;
    if (far && told !== z) {
      told = z;
      document.dispatchEvent(new CustomEvent('cs:form_zip_out_of_area', { detail: { form_id: 'estimate' } }));
    }
  });

  // timeline, description and language travel inside "details"; an empty email is left out of the check
  const email = $('[data-optional]', form);
  function compose() {
    const f = form.elements;
    const parts = [];
    if (f.timeline.value) parts.push(`Start: ${f.timeline.value}`);
    if (f.there_now.value.trim()) parts.push(`About it: ${f.there_now.value.trim()}`);
    if (f.language.value) parts.push(`Language: ${f.language.value}`);
    f.details.value = parts.join('\n');
    if (!email.value.trim()) {
      email.removeAttribute('name');
      setTimeout(() => email.setAttribute('name', 'email'), 0);
    }
  }
  form.addEventListener('submit', compose, true);
  form.addEventListener('click', (e) => {
    if (e.target.closest('[type="submit"]')) compose();
  }, true);
  document.addEventListener('cs:form_submit', () => setTimeout(() => form.classList.add('is-sent'), 0));

  // the second step carries the name of the project that was picked
  const picked = $('[data-picked]', form);
  form.addEventListener('change', (e) => {
    if (e.target.name === 'service') picked.textContent = e.target.closest('label').textContent.trim();
  });

  // ── sheet ─────────────────────────────────────────────────────────────────
  const docks = { hero: $('[data-dock="hero"]'), sheet: $('[data-dock="sheet"]') };
  const sheet = $('[data-sheet]');
  let at = 'hero';
  let back = null;

  function dock(to) {
    if (to === at) return;
    if (to === 'sheet') docks.hero.style.minHeight = `${docks.hero.offsetHeight}px`;
    else docks.hero.style.minHeight = '';
    docks[to].appendChild(form);
    at = to;
  }
  // every step gets the height of the tallest one, so the sheet does not jump
  function level() {
    const steps = $$('[data-cs-step]:not([data-cs-step="done"])', form);
    const was = steps.map((x) => x.hidden);
    steps.forEach((x) => $('.qf__body', x).style.removeProperty('min-height'));
    const size = steps.map((x) => {
      steps.forEach((y) => {
        y.hidden = y !== x;
      });
      return [x.offsetHeight, $('.qf__body', x).offsetHeight];
    });
    const max = Math.max(...size.map((z) => z[0]));
    steps.forEach((x, i) => {
      x.hidden = was[i];
      $('.qf__body', x).style.minHeight = `${max - size[i][0] + size[i][1]}px`;
    });
  }
  function openSheet(opener) {
    if (sheet.open) return;
    back = opener || document.activeElement;
    dock('sheet');
    sheet.classList.remove('is-out', 'is-back', 'is-drag');
    sheet.style.transform = '';
    sheet.showModal();
    root.classList.add('is-sheet');
    if (stepOf() !== 'done') level();
    docks.sheet.scrollTop = 0;
    fit();
  }
  function closeSheet() {
    if (!sheet.open || sheet.classList.contains('is-out')) return;
    if (still) {
      sheet.close();
      return;
    }
    sheet.classList.remove('is-drag', 'is-back');
    sheet.classList.add('is-out');
    setTimeout(() => sheet.close(), 240);
  }
  sheet.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeSheet();
  });
  sheet.addEventListener('close', () => {
    root.classList.remove('is-sheet');
    sheet.classList.remove('is-out', 'is-drag', 'is-back');
    sheet.style.transform = '';
    // the hero always shows the first step again; what was typed stays
    let guard = 3;
    while (/^[23]$/.test(stepOf()) && guard) {
      guard -= 1;
      $(`[data-cs-step="${stepOf()}"] [data-cs-back]`, form).click();
    }
    $$('.qf__body', form).forEach((x) => x.style.removeProperty('min-height'));
    dock('hero');
    if (back && back.isConnected && back.focus) back.focus({ preventScroll: true });
    back = null;
  });
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet || e.target.closest('[data-sheet-close]')) closeSheet();
  });

  // drag down to close
  const grab = $('[data-sheet-drag]');
  let dragY = null;
  grab.addEventListener('pointerdown', (e) => {
    if (!phone.matches) return;
    dragY = { y: e.clientY, t: performance.now(), d: 0 };
    sheet.classList.add('is-drag');
    sheet.classList.remove('is-back');
    grab.setPointerCapture(e.pointerId);
  });
  grab.addEventListener('pointermove', (e) => {
    if (!dragY) return;
    dragY.d = Math.max(0, e.clientY - dragY.y);
    sheet.style.transform = `translateY(${dragY.d}px)`;
  });
  const release = () => {
    if (!dragY) return;
    const v = dragY.d / Math.max(1, performance.now() - dragY.t);
    const go = dragY.d > 130 || (dragY.d > 40 && v > 0.6);
    dragY = null;
    if (go) closeSheet();
    else {
      sheet.classList.add('is-back');
      sheet.style.transform = '';
    }
  };
  grab.addEventListener('pointerup', release);
  grab.addEventListener('pointercancel', release);

  // keep the button above the phone keyboard
  const vv = window.visualViewport;
  function fit() {
    if (!vv || !sheet.open) return;
    const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop);
    sheet.style.setProperty('--kb', `${phone.matches ? kb : 0}px`);
    sheet.style.setProperty('--vvh', `${vv.height}px`);
    const f = document.activeElement;
    if (kb > 80 && f && form.contains(f) && /INPUT|TEXTAREA/.test(f.tagName)) f.scrollIntoView({ block: 'center' });
  }
  if (vv) {
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
  }

  const next1 = $('[data-cs-step="1"] [data-cs-next]', form);
  document.addEventListener('cs:form_step', (e) => {
    if (e.detail.step !== 1 || at === 'sheet' || !sheet.showModal) return;
    setTimeout(() => {
      openSheet(next1);
      if (!phone.matches) zip.focus();
    }, 0);
  });
  // coming back to an already completed first step: the module does not repeat its event
  next1.addEventListener('click', () => setTimeout(() => {
    if (at === 'hero' && stepOf() === '2' && sheet.showModal) {
      openSheet(next1);
      if (!phone.matches) zip.focus();
    }
  }, 0));

  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-open-form]');
    if (!a || !sheet.showModal) return;
    e.preventDefault();
    const p = a.dataset.project;
    if (p) {
      const r = form.querySelector(`[name="service"][value="${p}"]`);
      if (r && !r.checked) {
        r.checked = true;
        r.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
    openSheet(a);
    // the project is known: go straight to the questions about it
    if (stepOf() === '1' && form.elements.service.value && p) next1.click();
    if (a.dataset.focus === 'zip' && stepOf() === '2') zip.focus();
    if (phone.matches && a.dataset.focus !== 'zip' && document.activeElement && form.contains(document.activeElement)) document.activeElement.blur();
  });
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-jump]');
    if (!a) return;
    e.preventDefault();
    const t = $(a.getAttribute('href'));
    glide(() => t.getBoundingClientRect().top + scrollY - $('[data-header]').offsetHeight + 2);
  });

  // the phone bar stays away from the hero, the pinned houses and the closing panels
  const mbar = $('[data-mbar]');
  const hide = new Map();
  const bar = () => mbar.classList.toggle('is-on', scrollY > 200 && !Array.from(hide.values()).some(Boolean));
  const watch = (el, margin) => {
    if (!el) return;
    new IntersectionObserver((es) => {
      hide.set(el, es[0].isIntersecting);
      bar();
    }, { rootMargin: margin }).observe(el);
  };
  watch($('.hero'), '-60px 0px 0px');
  watch($('.fin__grid'), '-60px 0px -30% 0px');

  // ── videos ────────────────────────────────────────────────────────────────
  const net = navigator.connection || {};
  const quiet = still || net.saveData || /(^|-)2g$/.test(net.effectiveType || '');
  $$('[data-vgroup]').forEach((group) => {
    const vids = $$('video', group);
    const btn = $('[data-vctl]', group);
    let near = false;
    let on = false;
    let paused = false;
    const shown = (v) => v.offsetParent !== null;
    const sync = () => vids.forEach((v) => {
      if (near && shown(v) && !v.src) {
        v.src = v.dataset.src;
        v.load();
        v.addEventListener('loadedmetadata', () => {
          if (v.dataset.at) v.currentTime = Math.min(+v.dataset.at, v.duration - 0.5);
        }, { once: true });
        v.addEventListener('playing', () => v.classList.add('is-live'), { once: true });
      }
      if (on && !paused && v.src && shown(v)) v.play().catch(() => {});
      else if (v.src && !v.paused) v.pause();
    });
    if (quiet) {
      group.classList.add('is-seen', 'is-paused');
      return;
    }
    btn.hidden = false;
    new IntersectionObserver((es) => {
      near = near || es[0].isIntersecting;
      sync();
    }, { rootMargin: '500px 0px' }).observe(group);
    new IntersectionObserver((es) => {
      on = es[0].isIntersecting;
      if (on) group.classList.add('is-seen');
      sync();
    }, { rootMargin: '-12% 0px -12% 0px' }).observe(group);
    btn.addEventListener('click', () => {
      paused = !paused;
      group.classList.toggle('is-paused', paused);
      btn.setAttribute('aria-pressed', String(paused));
      btn.setAttribute('aria-label', paused ? 'Play video' : 'Pause video');
      sync();
    });
  });

  // ── services: the seam opens with the scroll; on phones the rail is pinned ─
  const rail = $('[data-rail]');
  const cuts = $$('.cut');
  if (!still) {
    const list = $('[data-rail-list]');
    const seam = (c, k) => {
      c.style.setProperty('--k', k.toFixed(3));
      c.style.setProperty('--t', `${Math.round(k * 4) * -90}deg`);
    };
    let dist = 0;
    const size = () => {
      const pin = phone.matches && innerHeight >= 480 && innerWidth < 900;
      rail.classList.toggle('is-rail', pin);
      if (pin) {
        dist = Math.max(0, list.scrollWidth - innerWidth);
        rail.style.height = `${$('.rail__pin', rail).offsetHeight + dist}px`;
      } else {
        dist = 0;
        rail.style.height = '';
        list.style.transform = '';
      }
    };
    size();
    let w = innerWidth;
    addEventListener('resize', () => {
      if (innerWidth === w) return;
      w = innerWidth;
      size();
    });
    list.addEventListener('focusin', (e) => {
      if (!dist || !e.target.matches(':focus-visible')) return;
      const x = e.target.offsetLeft - 16;
      glide(() => rail.getBoundingClientRect().top + scrollY + Math.min(dist, Math.max(0, x)));
    });
    scenes.push(() => {
      const r = rail.getBoundingClientRect();
      if (r.bottom < -100 || r.top > innerHeight + 100) return;
      if (dist) {
        const x = Math.min(dist, Math.max(0, -r.top));
        list.style.transform = `translate3d(${-x}px,0,0)`;
        rail.style.setProperty('--p', (0.25 + 0.75 * (x / dist)).toFixed(3));
        cuts.forEach((c) => {
          const b = c.getBoundingClientRect();
          seam(c, clamp(1 - (b.left + b.width / 2 - innerWidth * 0.2) / (innerWidth * 0.75)));
        });
      } else {
        cuts.forEach((c, i) => {
          const b = c.getBoundingClientRect();
          seam(c, clamp((innerHeight * (0.86 - i * 0.04) - b.top) / (innerHeight * 0.62)));
        });
      }
    });
  }

  // ── the finish goes on last: courses cover the framing as the page scrolls ─
  const fn = $('[data-finish]');
  if (fn && !still && innerHeight >= 480) {
    const wall = $('.fn__courses', fn);
    const n = phone.matches ? 9 : 8;
    const rows = [];
    for (let k = 0; k < n; k += 1) {
      const i = document.createElement('i');
      i.style.setProperty('--dir', k % 2 ? 1 : -1);
      i.style.setProperty('--j', `${[22, 64, 41, 83, 12, 55, 74, 33, 90][k]}%`);
      i.style.zIndex = n - k;
      wall.appendChild(i);
      rows.unshift(i); // the first course is the one at the bottom
    }
    wall.style.gridTemplateRows = `repeat(${n}, 1fr)`;
    fn.classList.add('is-sided');
    const pin = $('.fn__pin', fn);
    const size = () => {
      fn.style.height = `${pin.offsetHeight * (phone.matches ? 1.62 : 1.75)}px`;
    };
    size();
    let w = innerWidth;
    addEventListener('resize', () => {
      if (innerWidth === w) return;
      w = innerWidth;
      size();
    });
    scenes.push(() => {
      const r = fn.getBoundingClientRect();
      if (r.bottom < -100 || r.top > innerHeight + 100) return;
      const q = clamp(-r.top / (r.height - pin.offsetHeight));
      rows.forEach((el, k) => {
        const a = 0.12 + (k / n) * 0.66;
        const x = clamp((q - a) / 0.14);
        el.style.setProperty('--on', (1 - Math.pow(1 - x, 3)).toFixed(3));
      });
    });
  }

  // ── pinned houses ─────────────────────────────────────────────────────────
  const track = $('[data-houses]');
  if (track && !still && innerHeight >= 520) {
    const nav = $('[data-houses-nav]');
    const top = () => track.getBoundingClientRect().top + scrollY;
    const k = phone.matches ? 1 : 0.86;
    let vh = 0;
    const list = $$('.house', track).map((el) => {
      const figs = $$('figure', el);
      figs.forEach((f, i) => {
        const n = figs.length;
        f.querySelector('figcaption').insertAdjacentHTML('afterbegin', `<svg class="tm" viewBox="22 21 34 ${n > 3 ? 54 : 38}" aria-hidden="true">${[1, 2, 3, 4].slice(0, n).map((x) => `<use href="#t${x}" width="78.83" height="73.58" class="${x <= i + 1 ? 'on' : ''}"/>`).join('')}</svg>`);
      });
      return { el, figs, stage: $('.house__stage', el), cta: $('.house__cta', el), w: figs.map((f, i) => k * (f.hasAttribute('data-mid') ? 0.58 : i === figs.length - 1 ? 0.46 : 0.32)) };
    });
    list.forEach((h) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `<span>${h.el.dataset.house}<i>${$('.where i', h.el).textContent}</i></span>`;
      b.addEventListener('click', () => glide(() => top() + h.y0 + 4));
      nav.appendChild(b);
      const th = document.createElement('div');
      th.className = 'thumbs';
      h.th = h.figs.map((f, x) => {
        const t = document.createElement('button');
        t.type = 'button';
        t.setAttribute('aria-label', $('figcaption', f).textContent);
        t.innerHTML = '<img alt="" loading="lazy" decoding="async" width="104" height="125"><svg class="ph" aria-hidden="true"><use href="#ph"/></svg>';
        t.firstChild.src = $('img', f).getAttribute('src');
        t.addEventListener('click', () => glide(() => top() + h.y0 + h.w.slice(0, x).reduce((a, c) => a + c, 0) * vh + 4));
        th.appendChild(t);
        return t;
      });
      $('.house__txt', h.el).appendChild(th);
      h.btn = b;
    });
    nav.hidden = false;
    track.classList.add('is-pinned');
    watch(track, '0px 0px -99% 0px');
    let total = 0;
    const measure = () => {
      vh = $('.hz__pin', track).offsetHeight;
      let y = 0;
      list.forEach((h) => {
        h.y0 = y;
        h.len = h.w.reduce((a, b) => a + b, 0) * vh;
        y += h.len;
      });
      total = y;
      track.style.height = `${total + vh}px`;
    };
    let cur = -1;
    let now = -1;
    function show(i, f) {
      const h = list[i];
      if (i === cur && f === now) return;
      const jump = i !== cur;
      if (jump) {
        list.forEach((x) => {
          x.el.classList.toggle('is-on', x === h);
          if (x === h) x.btn.setAttribute('aria-current', 'true');
          else x.btn.removeAttribute('aria-current');
        });
      }
      cur = i;
      now = f;
      h.figs.forEach((fig, x) => {
        const past = x <= f;
        clearTimeout(fig.t);
        if (jump) fig.classList.toggle('is-flat', past);
        else if (!past && fig.classList.contains('is-flat')) {
          fig.classList.remove('is-flat');
          fig.offsetWidth;
        }
        fig.classList.toggle('is-past', past);
        fig.classList.toggle('is-now', x === f);
        h.th[x].classList.toggle('is-past', past);
        if (x === f) h.th[x].setAttribute('aria-current', 'true');
        else h.th[x].removeAttribute('aria-current');
        if (past) fig.t = setTimeout(() => fig.classList.add('is-flat'), 1000);
      });
      h.stage.classList.toggle('is-mid', h.figs[f].hasAttribute('data-mid'));
      h.cta.classList.toggle('is-in', f === h.figs.length - 1);
    }
    scenes.push(() => {
      const t = track.getBoundingClientRect();
      if (cur >= 0 && (t.bottom < -200 || t.top > innerHeight + 200)) return;
      const y = Math.min(total - 1, Math.max(0, -t.top));
      let i = 0;
      while (i < list.length - 1 && y >= list[i + 1].y0) i += 1;
      const h = list[i];
      let acc = h.y0;
      let f = 0;
      while (f < h.w.length - 1 && y >= acc + h.w[f] * vh) {
        acc += h.w[f] * vh;
        f += 1;
      }
      list.forEach((x) => x.btn.style.setProperty('--p', clamp((y - x.y0) / x.len).toFixed(3)));
      show(i, f);
    });
    measure();
    let lastW = innerWidth;
    addEventListener('resize', () => {
      if (innerWidth === lastW && Math.abs(vh - $('.hz__pin', track).offsetHeight) < 2) return;
      lastW = innerWidth;
      measure();
    });
  }

  // ── what happens next: one thread deeper per step ─────────────────────────
  const next = $('[data-next]');
  const steps = $$('.nx__steps li', next);
  if (still) steps.forEach((li) => li.classList.add('is-on'));
  else {
    const head = $('.nx__screw', next);
    let now = 0;
    let goal = 0;
    let run = 0;
    const paint = () => {
      now += (goal - now) * 0.16;
      if (Math.abs(goal - now) < 0.001) now = goal;
      head.style.setProperty('--depth', (now * 29).toFixed(2));
      head.style.setProperty('--spin', now === goal ? '1' : Math.max(0.1, Math.abs(Math.cos(now * Math.PI * 8))).toFixed(3));
      run = now === goal ? 0 : requestAnimationFrame(paint);
    };
    head.style.setProperty('--depth', '0');
    scenes.push(() => {
      const r = next.getBoundingClientRect();
      if (r.bottom < -50 || r.top > innerHeight + 50) return;
      let n = 0;
      steps.forEach((li) => {
        const on = li.getBoundingClientRect().top + 30 < innerHeight * 0.66;
        li.classList.toggle('is-on', on);
        if (on) n += 1;
      });
      goal = Math.max(0, n - 1) / 3;
      if (!run && now !== goal) run = requestAnimationFrame(paint);
    });
  }

  // ── towns: one photo at a time, the map follows ───────────────────────────
  const tw = $('[data-towns]');
  if (tw) {
    const plate = $('[data-tplate]', tw);
    const land = $('.tw__land', tw);
    const figs = $$('[data-town]', tw);
    const btns = $$('[data-go]', tw);
    const pins = $$('[data-pin]', tw);
    tw.classList.add('is-live');
    let cur = '';
    let mark = 0;
    function place(id) {
      const pin = pins.find((x) => x.dataset.pin === id);
      const box = $('[data-tmap]', tw).getBoundingClientRect();
      if (!pin || !box.width) return;
      const z = phone.matches ? 0.86 : 1.5;
      const tx = box.width * (phone.matches ? 0.5 : 0.46);
      const ty = box.height * 0.5;
      land.style.transform = `translate(${(tx - pin.dataset.x * 1040 * z).toFixed(1)}px, ${(ty - pin.dataset.y * land.offsetHeight * z).toFixed(1)}px) scale(${z})`;
    }
    function go(id, quick) {
      if (id === cur) return;
      const was = figs.find((f) => f.dataset.town === cur);
      const now = figs.find((f) => f.dataset.town === id);
      cur = id;
      clearTimeout(mark);
      figs.forEach((f) => {
        f.classList.toggle('is-was', f === was && !quick);
        f.classList.remove('is-on', 'is-flat');
      });
      now.classList.add('is-on');
      if (quick || still) now.classList.add('is-flat');
      mark = setTimeout(() => {
        now.classList.add('is-flat');
        figs.forEach((f) => f.classList.remove('is-was'));
      }, 900);
      btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.go === id)));
      pins.forEach((x) => x.classList.toggle('is-on', x.dataset.pin === id));
      place(id);
      if (!quick) {
        plate.classList.remove('is-seat');
        plate.offsetWidth;
        plate.classList.add('is-seat');
        const img = $('img', now);
        img.loading = 'eager';
      }
    }
    btns.forEach((b) => b.addEventListener('click', () => {
      go(b.dataset.go);
      const rail = b.closest('ul');
      if (rail.scrollWidth > rail.clientWidth) rail.scrollTo({ left: b.offsetLeft - rail.offsetLeft - (rail.clientWidth - b.offsetWidth) / 2, behavior: still ? 'auto' : 'smooth' });
    }));
    go('manchester', true);
    addEventListener('resize', () => place(cur));
    new IntersectionObserver((es, io) => {
      if (!es[0].isIntersecting) return;
      io.disconnect();
      place(cur);
    }, { rootMargin: '300px' }).observe(tw);
  }

  // ── closing panels: the photos lag behind the scroll ──────────────────────
  const ends = $$('.ep img');
  if (!still) {
    scenes.push(() => ends.forEach((im) => {
      const r = im.parentNode.getBoundingClientRect();
      if (r.bottom < -80 || r.top > innerHeight + 80) return;
      im.style.setProperty('--y', ((r.top + r.height / 2 - innerHeight / 2) / innerHeight * -2).toFixed(3));
    }));
    const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('is-in', e.isIntersecting && phone.matches)), { rootMargin: '-42% 0px -42% 0px' });
    $$('.ep[href]').forEach((x) => io.observe(x));
  }
  frame();
})();
