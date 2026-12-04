/* ============================================================
   STUDIO RIKZA — interactions.js
   Phase 2 — Complete Apple interaction engine.
   Vanilla ES6+. Zero dependencies. Passive scroll + rAF.
   Components self-initialize via data-* hooks.
   ============================================================ */

(function () {
  "use strict";

  /* ---------- Environment helpers ---------- */
  const reducedMotionMQ = window.matchMedia("(prefers-reduced-motion: reduce)");
  const prefersReduced = () => reducedMotionMQ.matches;
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  function rafPassive(handler) {
    let ticking = false;
    return function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        handler();
        ticking = false;
      });
    };
  }

  /* ============================================================
     2. ENTERTAINMENT COUPLED DUAL-TRACK CAROUSEL
     ============================================================ */
  function initCoupledCarousel() {
    document.querySelectorAll("[data-carousel]").forEach((root) => {
      const stage = root.querySelector("[data-carousel-stage]");
      const thumbsTrack = root.querySelector("[data-carousel-thumbs]");
      const playBtn = root.querySelector("[data-carousel-play]");
      if (!stage || !thumbsTrack) return;

      const slides = Array.from(
        stage.querySelectorAll("[data-carousel-slide]"),
      );
      const thumbs = Array.from(
        thumbsTrack.querySelectorAll("[data-carousel-thumb]"),
      );
      if (!slides.length) return;

      const AUTO_MS = 5200;
      let activeIndex = 0;
      let isPlaying = !prefersReduced();
      let timer = null;

      function scrollToEl(el, container) {
        if (!el || !container) return;
        const left =
          el.offsetLeft - (container.clientWidth - el.clientWidth) / 2;
        container.scrollTo({
          left,
          behavior: prefersReduced() ? "auto" : "smooth",
        });
      }

      function setActive(index, { scroll = true } = {}) {
        const total = slides.length;
        activeIndex = ((index % total) + total) % total;

        slides.forEach((s, i) => {
          s.setAttribute("aria-hidden", i === activeIndex ? "false" : "true");
        });
        thumbs.forEach((t, i) => {
          const isActive = i === activeIndex;
          t.classList.toggle("is-active", isActive);
          t.setAttribute("aria-selected", isActive ? "true" : "false");
          t.tabIndex = isActive ? 0 : -1;
        });
        if (scroll) {
          scrollToEl(slides[activeIndex], stage);
          scrollToEl(thumbs[activeIndex], thumbsTrack);
        }
      }

      function syncFromScroll(track, list) {
        const center = track.scrollLeft + track.clientWidth / 2;
        let best = 0;
        let bestDist = Infinity;
        list.forEach((el, i) => {
          const c = el.offsetLeft + el.offsetWidth / 2;
          const d = Math.abs(c - center);
          if (d < bestDist) {
            bestDist = d;
            best = i;
          }
        });
        if (best !== activeIndex) setActive(best, { scroll: false });
      }

      stage.addEventListener("scroll", () => syncFromScroll(stage, slides), {
        passive: true,
      });
      thumbsTrack.addEventListener(
        "scroll",
        () => syncFromScroll(thumbsTrack, thumbs),
        { passive: true },
      );

      thumbs.forEach((thumb, i) => {
        thumb.addEventListener("click", () => setActive(i));
        thumb.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setActive(i);
          }
        });
      });

      function startAuto() {
        stopAuto();
        if (!isPlaying || prefersReduced()) return;
        timer = setInterval(() => setActive(activeIndex + 1), AUTO_MS);
      }
      function stopAuto() {
        if (timer) clearInterval(timer);
        timer = null;
      }

      if (playBtn) {
        playBtn.setAttribute(
          "aria-label",
          isPlaying ? "Pause carousel" : "Play carousel",
        );
        playBtn.setAttribute("aria-pressed", isPlaying ? "true" : "false");
        playBtn.classList.toggle("is-paused", !isPlaying);

        playBtn.addEventListener("click", () => {
          isPlaying = !isPlaying;
          playBtn.setAttribute("aria-pressed", isPlaying ? "true" : "false");
          playBtn.classList.toggle("is-paused", !isPlaying);
          playBtn.setAttribute(
            "aria-label",
            isPlaying ? "Pause carousel" : "Play carousel",
          );
          if (isPlaying) startAuto();
          else stopAuto();
        });
      }

      root.addEventListener("pointerenter", stopAuto);
      root.addEventListener("pointerleave", () => {
        if (isPlaying) startAuto();
      });
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) stopAuto();
        else if (isPlaying) startAuto();
      });

      setActive(0, { scroll: false });
      startAuto();
    });
  }

  /* ============================================================
     3. SLIDING CATEGORY PILL
     ============================================================ */
  function initCategoryPill() {
    document.querySelectorAll("[data-cat-bar]").forEach((bar) => {
      const pill = bar.querySelector("[data-cat-pill]");
      const thumb = bar.querySelector("[data-cat-thumb]");
      const tabs = Array.from(bar.querySelectorAll("[data-cat-tab]"));
      const prev = bar.querySelector("[data-cat-prev]");
      const next = bar.querySelector("[data-cat-next]");
      if (!pill || !thumb || !tabs.length) return;

      const gridsWrap = bar.parentElement;
      const grids = gridsWrap
        ? Array.from(gridsWrap.querySelectorAll("[data-cat-grid]"))
        : [];

      let activeIndex = Math.max(
        0,
        tabs.findIndex((t) => t.getAttribute("aria-selected") === "true"),
      );

      function layoutThumb() {
        const tab = tabs[activeIndex];
        if (!tab) return;
        thumb.style.width = tab.offsetWidth + "px";
        thumb.style.transform = "translateX(" + tab.offsetLeft + "px)";
      }

      function select(index) {
        activeIndex = ((index % tabs.length) + tabs.length) % tabs.length;
        tabs.forEach((t, i) => {
          const isActive = i === activeIndex;
          t.setAttribute("aria-selected", isActive ? "true" : "false");
          t.classList.toggle("is-active", isActive);
          t.tabIndex = isActive ? 0 : -1;
        });
        grids.forEach((g, i) => {
          const isActive = i === activeIndex;
          g.hidden = !isActive;
          g.setAttribute("aria-hidden", isActive ? "false" : "true");
        });
        layoutThumb();
      }

      tabs.forEach((tab, i) => {
        tab.addEventListener("click", () => select(i));
      });

      if (prev) prev.addEventListener("click", () => select(activeIndex - 1));
      if (next) next.addEventListener("click", () => select(activeIndex + 1));

      pill.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          const idx = (activeIndex + 1) % tabs.length;
          tabs[idx].focus();
          select(idx);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          const idx = (activeIndex - 1 + tabs.length) % tabs.length;
          tabs[idx].focus();
          select(idx);
        } else if (e.key === "Home") {
          e.preventDefault();
          tabs[0].focus();
          select(0);
        } else if (e.key === "End") {
          e.preventDefault();
          tabs[tabs.length - 1].focus();
          select(tabs.length - 1);
        }
      });

      window.addEventListener("resize", layoutThumb, { passive: true });
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(layoutThumb);
      }
      select(activeIndex);
      requestAnimationFrame(layoutThumb);
    });
  }

  /* ============================================================
     4. MULTI-DOT CAPSULE + DUAL PADDLES
     ============================================================ */
  function initDotCapsule() {
    document.querySelectorAll("[data-gallery]").forEach((root) => {
      const track = root.querySelector("[data-gallery-track]");
      const prev = root.querySelector("[data-gallery-prev]");
      const next = root.querySelector("[data-gallery-next]");
      const dots = Array.from(root.querySelectorAll("[data-gallery-dot]"));
      if (!track) return;

      const items = Array.from(track.children);

      function step() {
        if (!items[0]) return 300;
        const rect = items[0].getBoundingClientRect();
        return rect.width + 16;
      }

      function update() {
        const atStart = track.scrollLeft <= 4;
        const atEnd =
          track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
        if (prev) prev.disabled = atStart;
        if (next) next.disabled = atEnd;

        const center = track.scrollLeft + track.clientWidth / 2;
        let best = 0;
        let bestDist = Infinity;
        items.forEach((el, i) => {
          const c = el.offsetLeft + el.offsetWidth / 2;
          const d = Math.abs(c - center);
          if (d < bestDist) {
            bestDist = d;
            best = i;
          }
        });
        dots.forEach((d, i) => {
          const isActive = i === best;
          d.classList.toggle("is-active", isActive);
          d.setAttribute("aria-selected", isActive ? "true" : "false");
        });
      }

      if (prev)
        prev.addEventListener("click", () =>
          track.scrollBy({ left: -step(), behavior: "smooth" }),
        );
      if (next)
        next.addEventListener("click", () =>
          track.scrollBy({ left: step(), behavior: "smooth" }),
        );
      dots.forEach((dot, i) =>
        dot.addEventListener("click", () => {
          const item = items[i];
          if (!item) return;
          track.scrollTo({
            left: item.offsetLeft - (track.clientWidth - item.offsetWidth) / 2,
            behavior: "smooth",
          });
        }),
      );

      track.addEventListener("scroll", update, { passive: true });
      window.addEventListener("resize", update, { passive: true });
      update();
    });
  }

  /* ============================================================
     5. HIGHLIGHTS GALLERY + STICKY PROGRESS CAPSULE
     ============================================================ */
  function initHighlightsGallery() {
    document.querySelectorAll("[data-highlights]").forEach((root) => {
      const track = root.querySelector("[data-highlights-track]");
      const prev = root.querySelector("[data-highlights-prev]");
      const next = root.querySelector("[data-highlights-next]");
      const dotsWrap = root.querySelector("[data-highlights-dots]");
      const playBtn = root.querySelector("[data-highlights-play]");
      if (!track) return;

      const items = Array.from(track.children);
      const dots = dotsWrap ? Array.from(dotsWrap.children) : [];
      const DURATION_MS = 5000;

      let activeIdx = 0;
      let playing = !prefersReduced();
      let raf = null;
      let startTs = 0;
      let elapsed = 0;

      function scrollToIndex(i) {
        const item = items[i];
        if (!item) return;
        track.scrollTo({
          left: item.offsetLeft - (track.clientWidth - item.offsetWidth) / 2,
          behavior: prefersReduced() ? "auto" : "smooth",
        });
      }

      function setActive(i) {
        if (i === activeIdx) return;
        activeIdx = clamp(i, 0, items.length - 1);
        dots.forEach((d, idx) => {
          const isActive = idx === activeIdx;
          d.classList.toggle("is-active", isActive);
          d.setAttribute("aria-selected", isActive ? "true" : "false");
          d.style.removeProperty("--progress");
        });
        elapsed = 0;
        startTs = performance.now();
      }

      function findActive() {
        const center = track.scrollLeft + track.clientWidth / 2;
        let best = 0;
        let bestDist = Infinity;
        items.forEach((el, i) => {
          const c = el.offsetLeft + el.offsetWidth / 2;
          const d = Math.abs(c - center);
          if (d < bestDist) {
            bestDist = d;
            best = i;
          }
        });
        return best;
      }

      function tick(ts) {
        if (!playing) return;
        if (!startTs) startTs = ts;
        elapsed = ts - startTs;

        const activeDot = dots[activeIdx];
        if (activeDot) {
          const progress = clamp(elapsed / DURATION_MS, 0, 1) * 100;
          activeDot.style.setProperty("--progress", progress.toFixed(1) + "%");
        }

        if (elapsed >= DURATION_MS) {
          elapsed = 0;
          startTs = ts;
          const nextIdx = (activeIdx + 1) % items.length;
          setActive(nextIdx);
          scrollToIndex(nextIdx);
        }
        raf = requestAnimationFrame(tick);
      }

      function startAuto() {
        if (prefersReduced()) {
          playing = false;
        } else {
          playing = true;
        }
        startTs = 0;
        if (raf) cancelAnimationFrame(raf);
        raf = requestAnimationFrame(tick);
        if (playBtn) {
          playBtn.setAttribute("aria-pressed", playing ? "true" : "false");
          playBtn.classList.toggle("is-paused", !playing);
        }
      }
      function stopAuto() {
        playing = false;
        if (raf) cancelAnimationFrame(raf);
        raf = null;
        const activeDot = dots[activeIdx];
        if (activeDot) activeDot.style.removeProperty("--progress");
        if (playBtn) {
          playBtn.setAttribute("aria-pressed", "false");
          playBtn.classList.add("is-paused");
        }
      }

      if (playBtn) {
        playBtn.addEventListener("click", () => {
          if (playing) stopAuto();
          else startAuto();
        });
      }
      if (prev)
        prev.addEventListener("click", () => {
          stopAuto();
          const idx = Math.max(0, activeIdx - 1);
          setActive(idx);
          scrollToIndex(idx);
        });
      if (next)
        next.addEventListener("click", () => {
          stopAuto();
          const idx = Math.min(items.length - 1, activeIdx + 1);
          setActive(idx);
          scrollToIndex(idx);
        });
      dots.forEach((d, i) =>
        d.addEventListener("click", () => {
          stopAuto();
          setActive(i);
          scrollToIndex(i);
        }),
      );

      track.addEventListener(
        "scroll",
        rafPassive(() => {
          const idx = findActive();
          if (idx !== activeIdx) setActive(idx);
        }),
        { passive: true },
      );

      startAuto();
    });
  }

  /* ============================================================
     6. EXCLUSIVE ACCORDION
     ============================================================ */
  function initExclusiveAccordion() {
    document.querySelectorAll("[data-xacc]").forEach((root) => {
      const rows = Array.from(root.querySelectorAll("[data-xacc-row]"));
      const exclusive = root.getAttribute("data-xacc-exclusive") !== "false";

      function closeRow(row) {
        const trigger = row.querySelector("[data-xacc-trigger]");
        const panel = row.querySelector("[data-xacc-panel]");
        if (trigger) trigger.setAttribute("aria-expanded", "false");
        if (panel) panel.style.maxHeight = "0px";
      }

      function openRow(row) {
        const trigger = row.querySelector("[data-xacc-trigger]");
        const panel = row.querySelector("[data-xacc-panel]");
        if (trigger) trigger.setAttribute("aria-expanded", "true");
        if (panel) panel.style.maxHeight = panel.scrollHeight + "px";
      }

      rows.forEach((row) => {
        const trigger = row.querySelector("[data-xacc-trigger]");
        if (!trigger) return;
        trigger.addEventListener("click", () => {
          const isOpen = trigger.getAttribute("aria-expanded") === "true";
          if (exclusive) rows.forEach(closeRow);
          if (isOpen) closeRow(row);
          else openRow(row);
        });
      });

      const initialOpen = rows.find(
        (r) =>
          r
            .querySelector("[data-xacc-trigger]")
            ?.getAttribute("aria-expanded") === "true",
      );
      if (initialOpen) requestAnimationFrame(() => openRow(initialOpen));

      window.addEventListener("resize", () => {
        rows.forEach((row) => {
          const trigger = row.querySelector("[data-xacc-trigger]");
          const panel = row.querySelector("[data-xacc-panel]");
          if (
            trigger &&
            panel &&
            trigger.getAttribute("aria-expanded") === "true"
          ) {
            panel.style.maxHeight = panel.scrollHeight + "px";
          }
        });
      });
    });
  }

  /* ============================================================
     7. DETAIL MODAL (+/× trigger)
     ============================================================ */
  function initDetailModal() {
    document.querySelectorAll("[data-detail-modal]").forEach((modal) => {
      const dialog = modal.querySelector("[data-detail-dialog]");
      const titleEl = modal.querySelector("[data-detail-title]");
      const bodyEl = modal.querySelector("[data-detail-body]");
      const eyebrowEl = modal.querySelector("[data-detail-eyebrow]");
      const closeBtns = modal.querySelectorAll("[data-detail-close]");
      const triggers = Array.from(
        document.querySelectorAll("[data-detail-trigger]"),
      );
      let lastFocus = null;

      function open(trigger) {
        lastFocus = trigger;
        if (titleEl)
          titleEl.textContent = trigger.getAttribute("data-detail-title") || "";
        if (bodyEl)
          bodyEl.textContent =
            trigger.getAttribute("data-detail-content") || "";
        if (eyebrowEl)
          eyebrowEl.textContent =
            trigger.getAttribute("data-detail-eyebrow") || "Detail";
        modal.setAttribute("aria-hidden", "false");
        document.body.classList.add("nav-locked");
        triggers.forEach((t) => {
          const isSelf = t === trigger;
          t.classList.toggle("is-open", isSelf);
          t.setAttribute("aria-expanded", isSelf ? "true" : "false");
        });
        setTimeout(() => dialog && dialog.focus(), 60);
      }

      function close() {
        modal.setAttribute("aria-hidden", "true");
        document.body.classList.remove("nav-locked");
        triggers.forEach((t) => {
          t.classList.remove("is-open");
          t.setAttribute("aria-expanded", "false");
        });
        if (lastFocus) lastFocus.focus();
      }

      triggers.forEach((t) => t.addEventListener("click", () => open(t)));
      closeBtns.forEach((b) => b.addEventListener("click", close));
      modal.addEventListener("click", (e) => {
        if (e.target === modal) close();
      });
      document.addEventListener("keydown", (e) => {
        if (
          e.key === "Escape" &&
          modal.getAttribute("aria-hidden") === "false"
        ) {
          close();
        }
      });
    });
  }

  /* ============================================================
     8. PINNED SCROLLYTELLING (250vh)
     ============================================================ */
  function initScrollytelling() {
    document.querySelectorAll("[data-scrolly]").forEach((root) => {
      const narratives = Array.from(
        root.querySelectorAll("[data-scrolly-narrative]"),
      );
      const layers = Array.from(root.querySelectorAll("[data-scrolly-layer]"));
      if (!narratives.length) return;

      const total = narratives.length;

      function update() {
        const rect = root.getBoundingClientRect();
        const scrollable = root.offsetHeight - window.innerHeight;
        if (scrollable <= 0) return;
        const raw = -rect.top / scrollable;
        const progress = clamp(raw, 0, 1);
        const sectionP = progress * (total - 1);

        narratives.forEach((el, i) => {
          const dist = Math.abs(sectionP - i);
          const opacity = Math.max(0, 1 - dist);
          el.style.opacity = opacity.toFixed(3);
          el.style.transform =
            "translateY(" + ((1 - opacity) * 16).toFixed(2) + "px)";
        });

        layers.forEach((el, i) => {
          const dist = Math.min(1, Math.abs(sectionP - i));
          const scale = 1 - dist * 0.08;
          const blur = dist * 6;
          const opacity = Math.max(0.15, 1 - dist * 0.85);
          el.style.opacity = opacity.toFixed(3);
          el.style.transform = "scale(" + scale.toFixed(3) + ")";
          el.style.filter = "blur(" + blur.toFixed(1) + "px)";
        });
      }

      const onScroll = rafPassive(update);
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", update, { passive: true });
      update();
    });
  }

  /* ============================================================
     9. BENCHMARK BARS + DEVICE FRAME LIVE UI
     ============================================================ */
  function initBenchmark() {
    document.querySelectorAll("[data-bench]").forEach((root) => {
      const select = root.querySelector("[data-bench-select]");
      const rows = Array.from(root.querySelectorAll("[data-bench-row]"));
      const multiplierEl = root.querySelector("[data-bench-multiplier]");
      const frame = root.querySelector("[data-device-frame]");
      let started = false;

      const datasets = {
        default: { rikza: 2.8, other: 1.0 },
        agency: { rikza: 2.8, other: 1.0 },
        template: { rikza: 3.4, other: 0.7 },
        inhouse: { rikza: 2.1, other: 0.9 },
      };

      function applyWidths() {
        rows.forEach((row) => {
          const bar = row.querySelector("[data-bench-bar]");
          const value = row.querySelector("[data-bench-value]");
          if (!bar) return;
          const base = parseFloat(row.getAttribute("data-target") || "40");
          bar.style.width = "0%";
          requestAnimationFrame(() => {
            bar.style.width = base + "%";
          });
          if (value && !value.textContent.trim()) {
            value.textContent = base + "%";
          }
        });
      }

      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting && !started) {
              started = true;
              applyWidths();
            }
          });
        },
        { threshold: 0.25 },
      );
      io.observe(root);

      if (select) {
        select.addEventListener("change", () => {
          const set = datasets[select.value] || datasets.default;
          if (multiplierEl) {
            multiplierEl.innerHTML =
              "<span>" + set.rikza.toFixed(1) + "x</span> faster";
          }
          rows.forEach((row) => {
            const key = row.getAttribute("data-bench-key");
            const bar = row.querySelector("[data-bench-bar]");
            const value = row.querySelector("[data-bench-value]");
            if (!bar) return;
            const target =
              key === "rikza"
                ? Math.round(set.rikza * 28)
                : Math.round(set.other * 28);
            const clamped = clamp(target, 5, 100);
            bar.style.width = clamped + "%";
            if (value) value.textContent = clamped + "%";
          });
        });
      }

      if (frame) {
        const fio = new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (entry.isIntersecting) {
                frame.classList.add("is-live");
                fio.disconnect();
              }
            });
          },
          { threshold: 0.35 },
        );
        fio.observe(frame);
      }
    });
  }

  /* ============================================================
     10. COMPARE DUAL-STATE STICKY HEADER + CONFIGURATOR
     ============================================================ */
  function initStickyCompare() {
    document.querySelectorAll("[data-compare]").forEach((root) => {
      const header = root.querySelector("[data-compare-header]");
      if (!header) return;

      if (getComputedStyle(root).position === "static") {
        root.style.position = "relative";
      }

      const sentinel = document.createElement("div");
      sentinel.setAttribute("aria-hidden", "true");
      sentinel.style.cssText =
        "position:absolute;top:180px;left:0;right:0;height:1px;pointer-events:none;";
      root.appendChild(sentinel);

      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            header.classList.toggle("is-stuck", !entry.isIntersecting);
          });
        },
        { rootMargin: "0px 0px 0px 0px", threshold: 0 },
      );
      io.observe(sentinel);
    });
  }

  function initConfigurator() {
    document.querySelectorAll("[data-configurator]").forEach((root) => {
      const steps = Array.from(root.querySelectorAll("[data-config-step]"));
      const summaryEl = root.querySelector("[data-config-summary-text]");

      function updateSummary() {
        if (!summaryEl) return;
        const selected = [];
        steps.forEach((step) => {
          const checked = step.querySelector('input[type="radio"]:checked');
          if (checked) {
            selected.push(checked.getAttribute("data-label") || checked.value);
          }
        });
        summaryEl.textContent =
          selected.length > 0 ? selected.join(" · ") : "Select your scope";
      }

      steps.forEach((step, idx) => {
        const head = step.querySelector("[data-config-toggle]");
        if (head) {
          head.addEventListener("click", () => {
            const isExpanded = step.classList.contains("is-expanded");
            steps.forEach((s, j) => {
              if (j <= idx) s.classList.add("is-expanded");
            });
            if (!isExpanded) {
              steps.forEach((s, j) => {
                if (j > idx) s.classList.remove("is-expanded");
              });
            }
          });
        }
        step.querySelectorAll('input[type="radio"]').forEach((radio) => {
          radio.addEventListener("change", () => {
            const next = steps[idx + 1];
            if (next) next.classList.add("is-expanded");
            updateSummary();
          });
        });
      });

      if (steps[0]) steps[0].classList.add("is-expanded");
      updateSummary();
    });
  }

  /* ============================================================
     BOOT
     ============================================================ */
  function boot() {
    try {
      initCoupledCarousel();
    } catch (e) {
      console.warn("[interactions] carousel", e);
    }
    try {
      initCategoryPill();
    } catch (e) {
      console.warn("[interactions] category pill", e);
    }
    try {
      initDotCapsule();
    } catch (e) {
      console.warn("[interactions] dot capsule", e);
    }
    try {
      initHighlightsGallery();
    } catch (e) {
      console.warn("[interactions] highlights", e);
    }
    try {
      initExclusiveAccordion();
    } catch (e) {
      console.warn("[interactions] accordion", e);
    }
    try {
      initDetailModal();
    } catch (e) {
      console.warn("[interactions] modal", e);
    }
    try {
      initScrollytelling();
    } catch (e) {
      console.warn("[interactions] scrollytelling", e);
    }
    try {
      initBenchmark();
    } catch (e) {
      console.warn("[interactions] benchmark", e);
    }
    try {
      initStickyCompare();
    } catch (e) {
      console.warn("[interactions] sticky compare", e);
    }
    try {
      initConfigurator();
    } catch (e) {
      console.warn("[interactions] configurator", e);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
