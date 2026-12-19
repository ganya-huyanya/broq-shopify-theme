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

  // Product gallery. `thumbs` are small images used for the blurred side columns.
  // Slides stacked below the gallery on desktop are hidden there, so count only visible ones.
  window.bqGallery = function (thumbs) {
    return {
      i: 0,
      n: thumbs.length || 1,
      thumbs: thumbs,
      init() {
        this.$nextTick(() => this.measure());
        window.addEventListener('resize', () => this.measure());
      },
      slides() {
        return Array.from(this.$refs.track.children).filter((el) => el.offsetWidth > 0);
      },
      measure() {
        const track = this.$refs.track;
        this.n = this.slides().length || 1;
        this.i = Math.max(0, Math.min(Math.round(track.scrollLeft / (track.clientWidth || 1)), this.n - 1));
      },
      go(direction) {
        const slides = this.slides();
        const next = (this.i + direction + slides.length) % slides.length;
        this.$refs.track.scrollTo({ left: slides[next].offsetLeft, behavior: 'smooth' });
      },
      // Scroll to a photo by media id; photos stacked below on desktop are skipped.
      show(id) {
        const slide = this.slides().find((el) => el.dataset.media === String(id));
        if (slide) this.$refs.track.scrollTo({ left: slide.offsetLeft, behavior: 'smooth' });
      },
      side(direction) {
        return this.thumbs[(this.i + direction + this.n) % this.n] || this.thumbs[0];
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
