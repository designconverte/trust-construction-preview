/* Page behavior: one form that docks in the hero, the closing plate or a sheet; pinned houses; section gestures. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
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
      const q = clamp((now - t0) / 720);
      const e = q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2;
      scrollTo(0, y0 + (getY() - y0) * e);
      if (q < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ── form ──────────────────────────────────────────────────────────────────
  const form = $('[data-form]');
  const note = $('[data-area-note]', form);
  const zip = form.elements.zip;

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

  // timeline, what is there and call language travel inside "details"; an empty email is left out of the check
  const email = $('[data-optional]', form);
  function compose() {
    const f = form.elements;
    const parts = [];
    if (f.timeline.value) parts.push(`Start: ${f.timeline.value}`);
    if (f.there_now.value.trim()) parts.push(`There now: ${f.there_now.value.trim()}`);
    if (f.language.value) parts.push(`Call in: ${f.language.value}`);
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

  // a taller step keeps its button on screen
  document.addEventListener('cs:form_step', (e) => {
    if (e.detail.step > 2 || form.closest('dialog')) return;
    setTimeout(() => {
      const box = form.getBoundingClientRect();
      if (box.bottom > innerHeight - 8) glide(() => form.getBoundingClientRect().top + scrollY - $('[data-header]').offsetHeight - 10);
    }, 30);
  });

  // ── one form, three docks ─────────────────────────────────────────────────
  const docks = { hero: $('[data-dock="hero"]'), final: $('[data-dock="final"]'), sheet: $('[data-dock="sheet"]') };
  const sheet = $('[data-sheet]');
  const mbar = $('[data-mbar]');
  const view = { hero: true, final: false };
  let at = 'hero';

  function dock(to) {
    if (to === at) return;
    const from = docks[at];
    if (at !== 'sheet') from.style.minHeight = `${from.offsetHeight}px`;
    docks[to].style.minHeight = '';
    docks[to].appendChild(form);
    at = to;
  }
  function settle() {
    if (sheet.open) return;
    if (view.final) dock('final');
    else if (view.hero) dock('hero');
    else if (at === 'sheet') dock('hero');
  }
  new IntersectionObserver((es) => {
    es.forEach((e) => {
      view.hero = e.isIntersecting;
    });
    settle();
  }, { rootMargin: '320px 0px' }).observe($('.hero'));
  new IntersectionObserver((es) => {
    es.forEach((e) => {
      view.final = e.isIntersecting;
    });
    settle();
  }, { rootMargin: '320px 0px' }).observe($('.fin__plate'));
  // the phone bar only shows between the two visible forms
  const seen = new Map();
  function showBar() {
    mbar.classList.toggle('is-on', scrollY > 200 && !Array.from(seen.values()).some(Boolean));
  }
  const barIO = new IntersectionObserver((es) => {
    es.forEach((e) => seen.set(e.target, e.isIntersecting));
    showBar();
  }, { rootMargin: '-60px 0px 0px' });
  [docks.hero, docks.final].forEach((d) => barIO.observe(d));
  // the pinned houses carry their own button
  const pinIO = new IntersectionObserver((es) => {
    seen.set('pin', es[0].isIntersecting);
    showBar();
  }, { rootMargin: '0px 0px -99% 0px' });

  function openSheet() {
    dock('sheet');
    sheet.showModal();
    root.classList.add('is-sheet');
  }
  sheet.addEventListener('close', () => {
    root.classList.remove('is-sheet');
    settle();
  });
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet || e.target.closest('[data-sheet-close]')) sheet.close();
  });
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
    const box = docks[at].getBoundingClientRect();
    if (at !== 'sheet' && box.top > 40 && box.top < innerHeight * 0.7) {
      const first = form.querySelector('[data-cs-step]:not([hidden]) input:not([type="hidden"]), [data-cs-step]:not([hidden]) h3');
      if (first) first.focus({ preventScroll: box.bottom < innerHeight });
      return;
    }
    openSheet();
    if (a.dataset.focus === 'zip' && !$('[data-cs-step="1"]', form).hidden) zip.focus();
  });

  // ── pinned houses ─────────────────────────────────────────────────────────
  const track = $('[data-houses]');
  if (track && !still && innerHeight >= 520) {
    const nav = $('[data-houses-nav]');
    const top = () => track.getBoundingClientRect().top + scrollY;
    let vh = 0;
    const list = $$('.house', track).map((el) => {
      const figs = $$('figure', el);
      figs.forEach((f, i) => {
        const n = figs.length;
        f.querySelector('figcaption').insertAdjacentHTML('afterbegin', `<svg class="tm" viewBox="22 21 34 ${n > 3 ? 54 : 38}" aria-hidden="true">${[1, 2, 3, 4].slice(0, n).map((k) => `<use href="#t${k}" width="78.83" height="73.58" class="${k <= i + 1 ? 'on' : ''}"/>`).join('')}</svg>`);
      });
      return { el, figs, stage: $('.house__stage', el), cta: $('.house__cta', el), w: figs.map((f, i) => (f.hasAttribute('data-mid') ? 0.82 : i === figs.length - 1 ? 0.62 : 0.44)) };
    });
    list.forEach((h, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `<span>${h.el.dataset.house}<i>${$('.where i', h.el).textContent}</i></span>`;
      b.addEventListener('click', () => glide(() => top() + h.y0 + 4));
      nav.appendChild(b);
      const th = document.createElement('div');
      th.className = 'thumbs';
      h.th = h.figs.map((f, k) => {
        const t = document.createElement('button');
        t.type = 'button';
        t.setAttribute('aria-label', $('figcaption', f).textContent);
        t.innerHTML = '<img alt="" loading="lazy" decoding="async" width="104" height="125"><svg class="ph" aria-hidden="true"><use href="#ph"/></svg>';
        t.firstChild.src = $('img', f).getAttribute('src');
        t.addEventListener('click', () => glide(() => top() + h.y0 + h.w.slice(0, k).reduce((a, c) => a + c, 0) * vh + 4));
        th.appendChild(t);
        return t;
      });
      $('.house__txt', h.el).appendChild(th);
      h.btn = b;
      h.i = i;
    });
    nav.hidden = false;
    track.classList.add('is-pinned');
    pinIO.observe(track);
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
    let frame = -1;
    function show(i, f) {
      const h = list[i];
      if (i !== cur) {
        list.forEach((x) => x.el.classList.toggle('is-on', x === h));
        list.forEach((x) => (x === h ? x.btn.setAttribute('aria-current', 'true') : x.btn.removeAttribute('aria-current')));
      }
      if (i === cur && f === frame) return;
      const jump = i !== cur;
      cur = i;
      frame = f;
      h.figs.forEach((fig, k) => {
        const past = k <= f;
        clearTimeout(fig.t);
        if (jump) fig.classList.toggle('is-flat', past);
        else if (!past && fig.classList.contains('is-flat')) {
          fig.classList.remove('is-flat');
          fig.offsetWidth;
        }
        fig.classList.toggle('is-past', past);
        fig.classList.toggle('is-now', k === f);
        h.th[k].classList.toggle('is-past', past);
        if (k === f) h.th[k].setAttribute('aria-current', 'true');
        else h.th[k].removeAttribute('aria-current');
        if (past) fig.t = setTimeout(() => fig.classList.add('is-flat'), 1000);
      });
      h.stage.classList.toggle('is-mid', h.figs[f].hasAttribute('data-mid'));
      h.cta.classList.toggle('is-in', f === h.figs.length - 1);
    }
    let tick = 0;
    function update() {
      tick = 0;
      const y = Math.min(total - 1, Math.max(0, -track.getBoundingClientRect().top));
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
    }
    const onScroll = () => {
      if (!tick) tick = requestAnimationFrame(update);
    };
    measure();
    update();
    addEventListener('scroll', onScroll, { passive: true });
    let lastW = innerWidth;
    addEventListener('resize', () => {
      if (innerWidth === lastW && Math.abs(vh - $('.hz__pin', track).offsetHeight) < 2) return;
      lastW = innerWidth;
      measure();
      update();
    });
  }

  // ── section gestures ──────────────────────────────────────────────────────
  if (!still) {
    const once = (el, margin, fn) => {
      if (!el) return;
      const io = new IntersectionObserver((es) => {
        if (!es[0].isIntersecting) return;
        io.disconnect();
        fn(el);
      }, { rootMargin: margin });
      io.observe(el);
    };
    once($('[data-sign]'), '0px 0px -30% 0px', (el) => el.classList.add('is-seat'));
    once($('[data-map]'), '0px 0px -25% 0px', (el) => el.classList.add('is-seat'));

    const hang = $('[data-hang]');
    hang.style.setProperty('--hang', '2.4deg');
    once(hang, '0px 0px -22% 0px', (el) => {
      el.style.transition = 'transform 620ms cubic-bezier(.3,1.5,.5,1)';
      el.style.setProperty('--hang', '0deg');
      el.classList.add('is-seat');
    });

    const svcIO = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('is-in', e.isIntersecting)), { rootMargin: '-38% 0px -38% 0px' });
    $$('.svc').forEach((s) => svcIO.observe(s));

    // the screw goes one thread deeper per step
    const next = $('[data-next]');
    const steps = $$('.nx__steps li', next);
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
    const drive = () => {
      const line = innerHeight * 0.64;
      const r = next.getBoundingClientRect();
      if (r.bottom < -50 || r.top > innerHeight + 50) return;
      let n = 0;
      steps.forEach((li) => {
        const on = li.getBoundingClientRect().top + 30 < line;
        li.classList.toggle('is-on', on);
        if (on) n += 1;
      });
      goal = Math.max(0, n - 1) / 3;
      if (!run && now !== goal) run = requestAnimationFrame(paint);
    };
    head.style.setProperty('--depth', '0');
    drive();
    addEventListener('scroll', drive, { passive: true });
  } else {
    $$('.nx__steps li').forEach((li) => li.classList.add('is-on'));
  }
})();
