/*
  BROQ redesign: Alpine components for the bq-* sections.
  Loaded with `defer` before main.js (a module), so these functions exist
  before Alpine starts. Global state (cart, openCart, gallery_index, ...)
  comes from app() in main.js.
*/
(function () {
  // Header: shop panel, mobile menu, and white text while over a dark image.
  window.bqNav = function (light) {
    return {
      shop: false,
      menu: false,
      light: light,
      timer: null,
      init() {
        let ticking = false;
        const check = () => {
          ticking = false;
          const bar = this.$refs.bar.getBoundingClientRect();
          const y = bar.top + bar.height / 2;
          this.light = Array.from(document.querySelectorAll('[data-bq-dark]')).some((el) => {
            const r = el.getBoundingClientRect();
            return r.top <= y && r.bottom >= y;
          });
        };
        const queue = () => {
          if (ticking) return;
          ticking = true;
          requestAnimationFrame(check);
        };
        window.addEventListener('scroll', queue, { passive: true });
        window.addEventListener('resize', queue);
        this.$nextTick(check);
      },
      hover(state) {
        if (!window.matchMedia('(hover: hover)').matches) return;
        clearTimeout(this.timer);
        // A short delay on leaving, so crossing the gap to the panel does not close it.
        this.timer = setTimeout(() => { this.shop = state; }, state ? 0 : 160);
      },
      // With a mouse the panel is already open on hover, so a click follows the link.
      // Touch and keyboard toggle the panel instead.
      press(event) {
        if (event.detail > 0 && window.matchMedia('(hover: hover)').matches) return;
        event.preventDefault();
        this.shop = !this.shop;
      },
      back(event) {
        let sameSite = false;
        try { sameSite = new URL(document.referrer).origin === location.origin; } catch (e) { /* no referrer */ }
        if (!sameSite || history.length < 2) return;
        event.preventDefault();
        history.back();
      }
    };
  };

  // Horizontal rail of tiles (home carousel). `start` is the tile centred on load.
  window.bqRail = function (start) {
    return {
      init() {
        this.$nextTick(() => {
          if (!window.matchMedia('(min-width: 768px)').matches) return;
          this.center(Math.min(start, this.tiles().length - 1), 'instant');
        });
      },
      tiles() {
        return Array.from(this.$refs.track.children);
      },
      current() {
        const track = this.$refs.track;
        const mid = track.scrollLeft + track.clientWidth / 2;
        let best = 0;
        let distance = Infinity;
        this.tiles().forEach((tile, i) => {
          const d = Math.abs(tile.offsetLeft + tile.offsetWidth / 2 - mid);
          if (d < distance) { distance = d; best = i; }
        });
        return best;
      },
      center(index, behavior) {
        const track = this.$refs.track;
        const tile = this.tiles()[index];
        if (!tile) return;
        track.scrollTo({
          left: tile.offsetLeft - (track.clientWidth - tile.offsetWidth) / 2,
          behavior: behavior || 'smooth'
        });
      },
      go(direction) {
        const track = this.$refs.track;
        const max = track.scrollWidth - track.clientWidth;
        const last = this.tiles().length - 1;
        // At either end, wrap round to the other.
        if (direction > 0 && track.scrollLeft >= max - 4) return this.center(0);
        if (direction < 0 && track.scrollLeft <= 4) return this.center(last);
        this.center(Math.max(0, Math.min(last, this.current() + direction)));
      }
    };
  };

  // Product gallery: one endless strip of photos. On desktop the strip runs on
  // under the blurred side columns, so the next photo slides out from the blur.
  // Copies at each end hide the seam: after landing on a copy, the strip jumps to
  // the real photo, which looks the same. Three leave room for very fast clicks.
  window.bqGallery = function () {
    const COPIES = 3;
    const DURATION = 650;
    const wrap = (k, n) => ((k % n) + n) % n;
    let track, width, frame = 0, timer = 0, target = null, touching = false;

    const step = () =>
      track.children[1].getBoundingClientRect().left - track.children[0].getBoundingClientRect().left;
    const at = () => Math.round(track.scrollLeft / step()) - COPIES;
    const place = (k) => { track.scrollLeft = (k + COPIES) * step(); };

    const copy = (slide) => {
      const el = slide.cloneNode(false);
      const photo = slide.dataset.poster ? new Image() : slide.querySelector('img').cloneNode();
      if (slide.dataset.poster) photo.src = slide.dataset.poster;
      photo.alt = '';
      el.removeAttribute('data-media');
      el.dataset.copy = '';
      el.setAttribute('aria-hidden', 'true');
      el.append(photo);
      return el;
    };

    return {
      i: 0,
      n: 1,
      init() {
        this.$nextTick(() => {
          track = this.$refs.track;
          this.build();
          new ResizeObserver(() => { if (track.clientWidth !== width) this.build(); }).observe(track);
          track.addEventListener('touchstart', () => { touching = true; this.stop(); }, { passive: true });
          ['touchend', 'touchcancel'].forEach((name) =>
            track.addEventListener(name, () => { touching = false; this.wait(); }, { passive: true }));
          track.addEventListener('wheel', (e) => {
            if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) this.stop();
          }, { passive: true });
        });
      },
      // Photos stacked below on desktop are hidden in the strip there.
      slides() {
        return Array.from(track.children).filter((el) => !('copy' in el.dataset) && el.offsetWidth > 0);
      },
      build() {
        this.stop();
        width = track.clientWidth;
        track.querySelectorAll('[data-copy]').forEach((el) => el.remove());
        const slides = this.slides();
        if (!slides.length) return;
        this.n = slides.length;
        this.i = Math.min(this.i, this.n - 1);
        const copies = (from) =>
          Array.from({ length: COPIES }, (_, k) => copy(slides[wrap(from + k, this.n)]));
        track.prepend(...copies(-COPIES));
        track.append(...copies(0));
        track.style.overflowX = this.n > 1 ? '' : 'hidden';
        place(this.i);
      },
      measure() {
        if (!track || track.children.length <= COPIES) return;
        this.i = wrap(at(), this.n);
        this.wait();
      },
      wait() {
        clearTimeout(timer);
        timer = setTimeout(() => this.settle(), 120);
      },
      // At rest on a copy: swap to the real photo once it is ready to paint.
      settle() {
        const here = at();
        const real = wrap(here, this.n);
        if (touching || frame || here === real) return;
        const jump = () => { if (!touching && !frame && at() === here) place(real); };
        const photo = this.slides()[real].querySelector('img');
        if (!photo) return jump();
        photo.loading = 'eager';
        photo.decode().then(jump, jump);
      },
      stop() {
        cancelAnimationFrame(frame);
        frame = 0;
        target = null;
        track.style.scrollSnapType = '';
      },
      glide(to) {
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
          this.stop();
          return place(wrap(to, this.n));
        }
        // Keep snapping off between quick clicks, or the strip twitches to a photo.
        cancelAnimationFrame(frame);
        track.style.scrollSnapType = 'none';
        const from = track.scrollLeft;
        const distance = (to + COPIES) * step() - from;
        const start = performance.now();
        target = to;
        const tick = (now) => {
          const t = Math.min(Math.max((now - start) / DURATION, 0), 1);
          track.scrollLeft = from + distance * (1 - Math.pow(1 - t, 3));
          if (t < 1) {
            frame = requestAnimationFrame(tick);
          } else {
            this.stop();
            this.settle();
          }
        };
        frame = requestAnimationFrame(tick);
      },
      go(direction) {
        if (this.n < 2) return;
        let to = (target === null ? at() : target) + direction;
        // Quick clicks can outrun the copies: step back one full round first.
        const round = to > this.n ? -this.n : to < -1 ? this.n : 0;
        if (round) {
          track.style.scrollSnapType = 'none';
          track.scrollLeft += round * step();
          to += round;
        }
        this.glide(to);
      },
      // Show a photo by media id; photos stacked below on desktop are skipped.
      show(id) {
        const k = this.slides().findIndex((el) => el.dataset.media === String(id));
        if (k >= 0 && k !== this.i) this.glide(k);
      }
    };
  };

  // "Made to order: ships by <date>", counted in business days from today.
  window.bqShipDate = function (days, locale) {
    const date = new Date();
    let left = days;
    while (left > 0) {
      date.setDate(date.getDate() + 1);
      if (date.getDay() !== 0 && date.getDay() !== 6) left--;
    }
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(date);
  };
})();
