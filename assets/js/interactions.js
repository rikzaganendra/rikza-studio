/* ============================================================
   STUDIO RIKZA — interactions.js (refactored)
   - ResizeObserver-driven paddle visibility
   - Reduced-motion respected
   - Zero translateY hover lifts
   ============================================================ */

(function () {
  "use strict";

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

  /* Generic helper: hide controls when track doesn't overflow */
  function watchOverflow(track, controlsEl) {
    if (!track || !controlsEl) return;
    function update() {
      const canScroll = track.scrollWidth > track.clientWidth + 4;
      controlsEl.hidden = !canScroll;
      controlsEl.style.display = canScroll ? "" : "none";
    }
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(update);
      ro.observe(track);
    }
    track.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update, { passive: true });
    update();
  }

  /* ---------- 2. Entertainment coupled carousel ---------- */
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

      function setActive(index, opts) {
        const scroll = !opts || opts.scroll !== false;
        const total = slides.length;
        activeIndex = ((index % total) + total) % total;
        slides.forEach((s, i) =>
          s.setAttribute("aria-hidden", i === activeIndex ? "false" : "true"),
        );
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

  /* ---------- 3. Sliding category pill ---------- */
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

      const params = new URLSearchParams(window.location.search);
      const requestedTab = params.get("category") || params.get("pillar");
      const tabValue = (tab) => {
        const explicitValue = tab.getAttribute("data-cat-tab-value");
        if (explicitValue) return explicitValue.toLowerCase();
        const controls = tab.getAttribute("aria-controls") || "";
        if (controls.startsWith("cat-grid-"))
          return controls.slice("cat-grid-".length).toLowerCase();
        return (tab.textContent || "").trim().toLowerCase().replace(/\s+/g, "-");
      };
      const requestedIndex = requestedTab
        ? tabs.findIndex((tab) => tabValue(tab) === requestedTab.toLowerCase())
        : -1;
      let activeIndex =
        requestedIndex >= 0
          ? requestedIndex
          : Math.max(
              0,
              tabs.findIndex(
                (t) => t.getAttribute("aria-selected") === "true",
              ),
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

      tabs.forEach((tab, i) => tab.addEventListener("click", () => select(i)));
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
      if (document.fonts && document.fonts.ready)
        document.fonts.ready.then(layoutThumb);
      select(activeIndex);
      requestAnimationFrame(layoutThumb);

      /* Hide paddles if the pill itself doesn't overflow */
      const controlsRow = bar;
      function updatePillOverflow() {
        const canScroll = pill.scrollWidth > pill.clientWidth + 4;
        if (prev) prev.hidden = !canScroll;
        if (next) next.hidden = !canScroll;
        if (!canScroll) {
          if (prev) prev.style.display = "none";
          if (next) next.style.display = "none";
        } else {
          if (prev) prev.style.display = "";
          if (next) next.style.display = "";
        }
      }
      if (typeof ResizeObserver !== "undefined") {
        const ro = new ResizeObserver(updatePillOverflow);
        ro.observe(pill);
      }
      updatePillOverflow();
    });
  }

  /* ---------- 4. Multi-dot capsule + paddles ---------- */
  function initDotCapsule() {
    document.querySelectorAll("[data-gallery]").forEach((root) => {
      const track = root.querySelector("[data-gallery-track]");
      const prev = root.querySelector("[data-gallery-prev]");
      const next = root.querySelector("[data-gallery-next]");
      const dots = Array.from(root.querySelectorAll("[data-gallery-dot]"));
      const navEl =
        root.querySelector(".gal-nav") || (prev && prev.closest(".gal-nav"));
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
        let best = 0,
          bestDist = Infinity;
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

      /* Smart overflow detection */
      if (navEl) watchOverflow(track, navEl);
      else update();
    });
  }

  /* ---------- 5. Highlights gallery ---------- */
  function initHighlightsGallery() {
    document.querySelectorAll("[data-highlights]").forEach((root) => {
      const track = root.querySelector("[data-highlights-track]");
      const prev = root.querySelector("[data-highlights-prev]");
      const next = root.querySelector("[data-highlights-next]");
      const dotsWrap = root.querySelector("[data-highlights-dots]");
      const playBtn = root.querySelector("[data-highlights-play]");
      const footer = root.querySelector(".hl-footer");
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
        let best = 0,
          bestDist = Infinity;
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

      function updatePaddles() {
        const atStart = track.scrollLeft <= 2;
        const atEnd =
          track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
        [
          [prev, atStart],
          [next, atEnd],
        ].forEach(([button, disabled]) => {
          if (!button) return;
          button.disabled = disabled;
          button.setAttribute("aria-disabled", disabled ? "true" : "false");
          button.style.opacity = disabled ? "0.35" : "";
          button.style.pointerEvents = disabled ? "none" : "";
        });
      }

      function scrollByCard(direction) {
        const item = items[activeIdx] || items[0];
        if (!item) return;
        const style = getComputedStyle(track);
        const gap = parseFloat(style.columnGap || style.gap) || 0;
        track.scrollBy({
          left: direction * (item.offsetWidth + gap),
          behavior: prefersReduced() ? "auto" : "smooth",
        });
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
        playing = !prefersReduced();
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

      if (playBtn)
        playBtn.addEventListener("click", () => {
          if (playing) stopAuto();
          else startAuto();
        });
      if (prev)
        prev.addEventListener("click", () => {
          stopAuto();
          scrollByCard(-1);
        });
      if (next)
        next.addEventListener("click", () => {
          stopAuto();
          scrollByCard(1);
        });
      dots.forEach((d, i) =>
        d.addEventListener("click", () => {
          stopAuto();
          setActive(i);
          scrollToIndex(i);
        }),
      );

      track.addEventListener("scroll", updatePaddles, { passive: true });
      track.addEventListener(
        "scroll",
        rafPassive(() => {
          const idx = findActive();
          if (idx !== activeIdx) setActive(idx);
        }),
        { passive: true },
      );

      if (typeof ResizeObserver !== "undefined") {
        const ro = new ResizeObserver(updatePaddles);
        ro.observe(track);
      } else {
        window.addEventListener("resize", updatePaddles, { passive: true });
      }
      updatePaddles();
      if (footer) watchOverflow(track, footer);
      startAuto();
    });
  }

  /* ---------- 6. Selected work carousel ---------- */
  function initSelectedWorkCarousel() {
    document.querySelectorAll("[data-selected-work]").forEach((root) => {
      const track = root.querySelector("[data-selected-work-track]");
      const prev = root.querySelector("[data-selected-work-prev]");
      const next = root.querySelector("[data-selected-work-next]");
      const dots = Array.from(root.querySelectorAll("[data-selected-work-dot]"));
      if (!track) return;

      const items = Array.from(track.children);
      if (!items.length) return;

      function updateBoundaries() {
        const firstItemLeft = items[0].getBoundingClientRect().left;
        const trackLeft = track.getBoundingClientRect().left;
        const atStart =
          track.scrollLeft <= 2 || Math.abs(firstItemLeft - trackLeft) <= 2;
        const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
        [
          [prev, atStart],
          [next, atEnd],
        ].forEach(([button, disabled]) => {
          if (!button) return;
          button.disabled = disabled;
          button.setAttribute("aria-disabled", disabled ? "true" : "false");
          button.style.opacity = disabled ? "0.35" : "";
          button.style.pointerEvents = disabled ? "none" : "";
        });
      }

      function activeIndex() {
        if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 2) {
          return items.length - 1;
        }
        const trackLeft = track.getBoundingClientRect().left;
        let closest = 0;
        let closestDistance = Infinity;
        items.forEach((item, index) => {
          const distance = Math.abs(item.getBoundingClientRect().left - trackLeft);
          if (distance < closestDistance) {
            closest = index;
            closestDistance = distance;
          }
        });
        return closest;
      }

      function updateDots() {
        const index = activeIndex();
        dots.forEach((dot, dotIndex) => {
          const active = dotIndex === index;
          dot.classList.toggle("is-active", active);
          dot.setAttribute("aria-selected", active ? "true" : "false");
        });
      }

      function scrollByCard(direction) {
        const item = items[activeIndex()] || items[0];
        const style = getComputedStyle(track);
        const gap = parseFloat(style.columnGap || style.gap) || 0;
        track.scrollBy({
          left: direction * (item.getBoundingClientRect().width + gap),
          behavior: prefersReduced() ? "auto" : "smooth",
        });
      }

      function scrollToIndex(index) {
        const item = items[index];
        if (!item) return;
        const left =
          track.scrollLeft +
          item.getBoundingClientRect().left -
          track.getBoundingClientRect().left;
        track.scrollTo({
          left,
          behavior: prefersReduced() ? "auto" : "smooth",
        });
      }

      prev?.addEventListener("click", () => scrollByCard(-1));
      next?.addEventListener("click", () => scrollByCard(1));
      dots.forEach((dot, index) =>
        dot.addEventListener("click", () => scrollToIndex(index)),
      );
      track.addEventListener(
        "scroll",
        rafPassive(() => {
          updateBoundaries();
          updateDots();
        }),
        { passive: true },
      );
      if (typeof ResizeObserver !== "undefined") {
        const observer = new ResizeObserver(() => {
          updateBoundaries();
          updateDots();
        });
        observer.observe(track);
      } else {
        window.addEventListener("resize", updateBoundaries, { passive: true });
      }
      updateBoundaries();
      updateDots();
    });
  }

  /* ---------- 7. Exclusive accordion ---------- */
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

  /* ---------- 8. Detail modal ---------- */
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
        if (e.key === "Escape" && modal.getAttribute("aria-hidden") === "false")
          close();
      });
    });
  }

  /* ---------- 9. Labs playground ---------- */
  function initLabsPlayground() {
    document.querySelectorAll("[data-labs-motion-card]").forEach((card) => {
      const root = card.closest(".labs-sandbox");
      const replay = root?.querySelector("[data-labs-replay]");
      const tabs = root
        ? Array.from(root.querySelectorAll("[data-cat-tab]"))
        : [];
      const easing = {
        decelerate: "cubic-bezier(0.16, 1, 0.3, 1)",
        morph: "cubic-bezier(0.4, 0, 0.2, 1)",
        curtain: "cubic-bezier(0.77, 0, 0.175, 1)",
      };

      function setEasing(tab) {
        const preset = tab.getAttribute("data-cat-tab-value") || "decelerate";
        card.style.setProperty(
          "--labs-ease",
          easing[preset] || easing.decelerate,
        );
      }

      tabs.forEach((tab) =>
        tab.addEventListener("click", () => {
          setEasing(tab);
          replayMotion();
        }),
      );
      function replayMotion() {
        card.classList.remove("is-replaying");
        void card.offsetWidth;
        card.classList.add("is-replaying");
      }
      replay?.addEventListener("click", replayMotion);
      card.addEventListener("animationend", () =>
        card.classList.remove("is-replaying"),
      );
      if (tabs.length) {
        setEasing(
          tabs.find((tab) => tab.getAttribute("aria-selected") === "true") ||
            tabs[0],
        );
      }
    });

    document.querySelectorAll("[data-labs-before-after]").forEach((stage) => {
      const range = stage.querySelector("[data-labs-compare-range]");
      if (!range) return;
      const update = () => {
        const value = Number(range.value);
        stage.style.setProperty("--position", value + "%");
        range.setAttribute("aria-valuetext", value + " percent polished");
      };
      range.addEventListener("input", update);
      update();
    });

    document.querySelectorAll("[data-labs-accordion]").forEach((accordion) => {
      const preview = accordion
        .closest(".labs-mini-accordion")
        ?.querySelector("[data-labs-accordion-preview]");
      const triggers = Array.from(
        accordion.querySelectorAll("[data-labs-preview-state]"),
      );
      if (!preview || !triggers.length) return;

      function show(trigger) {
        const state =
          trigger.getAttribute("data-labs-preview-state") || "interface";
        const label =
          trigger.querySelector(".xacc__title")?.textContent?.trim() || "";
        preview.classList.remove("is-visible");
        preview.dataset.state = state;
        preview.dataset.label = label;
        requestAnimationFrame(() => preview.classList.add("is-visible"));
      }

      triggers.forEach((trigger) =>
        trigger.addEventListener("click", () => {
          const expanded = triggers.find(
            (item) => item.getAttribute("aria-expanded") === "true",
          );
          show(expanded || triggers[0]);
        }),
      );
      show(
        triggers.find(
          (trigger) => trigger.getAttribute("aria-expanded") === "true",
        ) ||
          triggers[0],
      );
    });
  }

  /* ---------- 10. Scrollytelling ---------- */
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

  /* ---------- 11. Benchmark + device frame ---------- */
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
          if (!bar) return;
          const base = parseFloat(row.getAttribute("data-target") || "40");
          bar.style.width = "0%";
          requestAnimationFrame(() => {
            bar.style.width = base + "%";
          });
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
          if (multiplierEl)
            multiplierEl.innerHTML =
              "<span>" + set.rikza.toFixed(1) + "x</span> faster";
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

  /* ---------- 12. Compare sticky + generic configurator ---------- */
  function initStickyCompare() {
    document.querySelectorAll("[data-compare]").forEach((root) => {
      const header = root.querySelector("[data-compare-header]");
      if (!header) return;
      if (getComputedStyle(root).position === "static")
        root.style.position = "relative";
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
          if (checked)
            selected.push(checked.getAttribute("data-label") || checked.value);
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

  /* ---------- 13. Hero, scroll reveal, and scrub motion ---------- */
  function initRevealEngine() {
    if (prefersReduced()) return;

    const heroElements = Array.from(
      document.querySelectorAll("[data-hero-reveal]"),
    );
    const revealElements = Array.from(
      document.querySelectorAll('[data-reveal="text"], [data-reveal="card"]'),
    );
    const scrubElements = Array.from(
      document.querySelectorAll("[data-scroll-scrub-text]"),
    );
    const canObserve = typeof IntersectionObserver !== "undefined";

    if (canObserve && (heroElements.length || revealElements.length)) {
      document.documentElement.classList.add("motion-ready");

      const heroDelays = [60, 140, 240, 320];
      heroElements.forEach((element, index) => {
        const delay = heroDelays[index] ?? 320;
        element.style.setProperty("--reveal-delay", delay + "ms");
      });
      requestAnimationFrame(() => {
        heroElements.forEach((element) => element.classList.add("is-revealed"));
      });

      const revealObserver = new IntersectionObserver(
        (entries, observer) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add("is-revealed");
            observer.unobserve(entry.target);
          });
        },
        { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
      );
      revealElements.forEach((element) => revealObserver.observe(element));
    }

    if (!scrubElements.length) return;

    function updateScrubText() {
      const start = window.innerHeight * 0.82;
      const range = window.innerHeight * 0.54;
      scrubElements.forEach((element) => {
        const progress = clamp(
          (start - element.getBoundingClientRect().top) / range,
          0,
          1,
        );
        element.style.opacity = (0.22 + progress * 0.78).toFixed(3);
      });
    }

    const onScroll = rafPassive(updateScrubText);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    updateScrubText();
  }

  function initCaseStudyRoute() {
    const page = document.querySelector("[data-case-study-page]");
    const caseStudy = page?.querySelector("[data-case-kestrel]");
    if (!page || !caseStudy) return;
    if (
      new URLSearchParams(window.location.search).get("project")?.toLowerCase() !==
      "kestrel"
    )
      return;

    Array.from(page.children).forEach((section) => {
      section.hidden =
        section !== caseStudy && !section.hasAttribute("data-case-study-related");
    });
    const localNav = document.querySelector(".subnav-local");
    if (localNav) localNav.hidden = true;

    document.title = "Kestrel — Case Study — Studio Rikza";
    const description = document.querySelector('meta[name="description"]');
    if (description)
      description.setAttribute(
        "content",
        "Kestrel — a mobile-first operations case study from Studio Rikza, focused on clear routes, handoffs, and exception states.",
      );
  }

  /* ---------- BOOT ---------- */
  function boot() {
    [
      initCaseStudyRoute,
      initCoupledCarousel,
      initCategoryPill,
      initDotCapsule,
      initHighlightsGallery,
      initSelectedWorkCarousel,
      initExclusiveAccordion,
      initDetailModal,
      initLabsPlayground,
      initScrollytelling,
      initBenchmark,
      initStickyCompare,
      initConfigurator,
      initRevealEngine,
    ].forEach((fn) => {
      try {
        fn();
      } catch (e) {
        console.warn("[interactions]", fn.name, e);
      }
    });
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
