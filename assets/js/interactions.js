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

  /* ---------- 2. Coupled horizontal showcases ---------- */
  function initCoupledShelves() {
    document.querySelectorAll("[data-coupled-shelf]").forEach((root) => {
      const tracks = Array.from(root.querySelectorAll("[data-coupled-track]"));
      const prev = root.querySelector("[data-coupled-prev]");
      const next = root.querySelector("[data-coupled-next]");
      const play = root.querySelector("[data-coupled-play]");
      if (tracks.length !== 2) return;

      const AUTO_STEP_MS = 3000;
      const SCROLL_SETTLE_MS = 700;
      let pendingFrame = 0;
      let sourceTrack = null;
      let syncedTrack = null;
      let syncedLeft = 0;
      let autoTimer = 0;
      let playing = !prefersReduced() && !document.hidden;
      let userPaused = prefersReduced();
      let interactionPaused = false;

      const maxScroll = (track) =>
        Math.max(0, track.scrollWidth - track.clientWidth);

      function updateBoundaries() {
        const atStart = tracks.every((track) => track.scrollLeft <= 2);
        const atEnd = tracks.every(
          (track) => track.scrollLeft >= maxScroll(track) - 2,
        );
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

      function syncFrom(source) {
        const target = tracks.find((track) => track !== source);
        if (!target) return;
        const sourceMax = maxScroll(source);
        const ratio = sourceMax > 0 ? source.scrollLeft / sourceMax : 0;
        syncedTrack = target;
        syncedLeft = maxScroll(target) * ratio;
        if (Math.abs(target.scrollLeft - syncedLeft) > 1)
          target.scrollLeft = syncedLeft;
        updateBoundaries();
      }

      function scheduleSync(source) {
        if (syncedTrack === source) {
          if (Math.abs(source.scrollLeft - syncedLeft) <= 1) {
            syncedTrack = null;
            updateBoundaries();
            return;
          }
          syncedTrack = null;
        }
        sourceTrack = source;
        if (pendingFrame) return;
        pendingFrame = requestAnimationFrame(() => {
          pendingFrame = 0;
          syncFrom(sourceTrack);
        });
      }

      tracks.forEach((track) => {
        track.addEventListener(
          "scroll",
          () => scheduleSync(track),
          { passive: true },
        );
      });

      function scrollBoth(direction) {
        const track = tracks[0];
        const firstCard = track.firstElementChild;
        if (!firstCard) return;
        const style = getComputedStyle(track);
        const gap = parseFloat(style.columnGap || style.gap) || 0;
        track.scrollBy({
          left: direction * (firstCard.getBoundingClientRect().width + gap),
          behavior: prefersReduced() ? "auto" : "smooth",
        });
      }

      function updatePlaybackControl() {
        if (!play) return;
        const playIcon = play.querySelector("[data-coupled-icon-play]");
        const pauseIcon = play.querySelector("[data-coupled-icon-pause]");
        const motionReduced = prefersReduced();
        play.disabled = motionReduced;
        play.setAttribute("aria-pressed", playing ? "true" : "false");
        play.setAttribute(
          "aria-label",
          motionReduced
            ? "Automatic showcase disabled by reduced-motion preference"
            : playing
              ? "Pause automatic showcase"
              : "Play automatic showcase",
        );
        if (playIcon) playIcon.hidden = playing;
        if (pauseIcon) pauseIcon.hidden = !playing;
      }

      function scheduleAutoStep(delay = AUTO_STEP_MS) {
        window.clearTimeout(autoTimer);
        if (!playing) return;
        autoTimer = window.setTimeout(() => {
          const atEnd = tracks[0].scrollLeft >= maxScroll(tracks[0]) - 2;
          if (atEnd) {
            tracks.forEach((track) =>
              track.scrollTo({ left: 0, behavior: "auto" }),
            );
            window.setTimeout(() => scrollBoth(1), 50);
          } else {
            scrollBoth(1);
          }
          scheduleAutoStep(AUTO_STEP_MS + SCROLL_SETTLE_MS);
        }, delay);
      }

      function pauseAuto(byUser = false) {
        window.clearTimeout(autoTimer);
        autoTimer = 0;
        playing = false;
        if (byUser) userPaused = true;
        updatePlaybackControl();
      }

      function resumeAuto(byUser = false) {
        if (prefersReduced() || document.hidden) return;
        if (byUser) userPaused = false;
        if (userPaused || interactionPaused || playing) return;
        playing = true;
        updatePlaybackControl();
        scheduleAutoStep();
      }

      prev?.addEventListener("click", () => scrollBoth(-1));
      next?.addEventListener("click", () => scrollBoth(1));
      play?.addEventListener("click", () => {
        if (playing) pauseAuto(true);
        else resumeAuto(true);
      });
      root.addEventListener("pointerenter", () => {
        interactionPaused = true;
        pauseAuto();
      });
      root.addEventListener("pointerleave", () => {
        interactionPaused = false;
        resumeAuto();
      });
      root.addEventListener("focusin", () => {
        interactionPaused = true;
        pauseAuto();
      });
      root.addEventListener("focusout", (event) => {
        if (!root.contains(event.relatedTarget)) {
          interactionPaused = false;
          resumeAuto();
        }
      });
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) pauseAuto();
        else resumeAuto();
      });
      if (typeof ResizeObserver !== "undefined") {
        const observer = new ResizeObserver(() => {
          syncFrom(tracks[0]);
        });
        tracks.forEach((track) => observer.observe(track));
      } else {
        window.addEventListener("resize", () => syncFrom(tracks[0]), {
          passive: true,
        });
      }
      updateBoundaries();
      updatePlaybackControl();
      if (playing) scheduleAutoStep();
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

  function initServiceIntent() {
    document.querySelectorAll("[data-service-intent]").forEach((root) => {
      const buttons = Array.from(root.querySelectorAll("[data-intent-target]"));
      const status = root.querySelector("[data-intent-status]");
      const thumb = root.querySelector("[data-service-intent-thumb]");
      if (!buttons.length) return;

      let highlightTimer;
      function positionThumb(button) {
        if (!thumb || !button) return;
        thumb.style.width = `${button.offsetWidth}px`;
        thumb.style.height = `${button.offsetHeight}px`;
        thumb.style.transform = `translate(${button.offsetLeft}px, ${button.offsetTop}px)`;
      }
      buttons.forEach((button) => {
        button.addEventListener("click", () => {
          buttons.forEach((item) =>
            item.setAttribute("aria-pressed", item === button ? "true" : "false"),
          );
          positionThumb(button);

          const category = button.getAttribute("data-intent-category");
          if (category) {
            const tab = document.querySelector(
              `[data-cat-tab-value="${category}"]`,
            );
            tab?.click();
          }

          const target = document.querySelector(
            button.getAttribute("data-intent-target") || "",
          );
          const highlight = document.querySelector(
            button.getAttribute("data-intent-highlight") || "",
          );
          const scrollTarget = target || highlight;
          if (scrollTarget) {
            scrollTarget.scrollIntoView({
              behavior: reducedMotionMQ.matches ? "auto" : "smooth",
              block: "start",
            });
          }
          document
            .querySelectorAll(".is-intent-highlight")
            .forEach((item) => item.classList.remove("is-intent-highlight"));
          if (highlight) {
            highlight.classList.add("is-intent-highlight");
            window.clearTimeout(highlightTimer);
            highlightTimer = window.setTimeout(
              () => highlight.classList.remove("is-intent-highlight"),
              1600,
            );
          }
          if (status) {
            status.textContent =
              button.getAttribute("data-intent-message") ||
              `${button.textContent.trim()} scope selected.`;
          }
        });
      });
      window.addEventListener("resize", () => {
        positionThumb(buttons.find((button) => button.getAttribute("aria-pressed") === "true"));
      }, { passive: true });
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
        const style = getComputedStyle(track);
        const gap = parseFloat(style.columnGap || style.gap) || 0;
        return rect.width + gap;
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
      update();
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
      if (!items.length) return;

      let activeIdx = 0;
      let playing = !prefersReduced();
      let frameId = 0;
      let lastFrameTs = 0;
      let elapsedMs = 0;

      function scrollToIndex(i) {
        const item = items[i];
        if (!item) return;
        track.scrollTo({
          left: item.offsetLeft - (track.clientWidth - item.offsetWidth) / 2,
          behavior: prefersReduced() ? "auto" : "smooth",
        });
      }

      function renderProgress() {
        const activeDot = dots[activeIdx];
        if (activeDot) {
          const progressRatio = clamp(elapsedMs / DURATION_MS, 0, 1);
          activeDot.style.setProperty(
            "--progress",
            (progressRatio * 100).toFixed(2) + "%",
          );
        }
      }

      function updatePlaybackControl() {
        if (!playBtn) return;
        const playIcon = playBtn.querySelector("[data-icon-play]");
        const pauseIcon = playBtn.querySelector("[data-icon-pause]");
        playBtn.setAttribute("aria-pressed", playing ? "false" : "true");
        playBtn.setAttribute(
          "aria-label",
          playing ? "Pause highlights autoplay" : "Play highlights autoplay",
        );
        if (playIcon) {
          if (playing) playIcon.setAttribute("hidden", "");
          else playIcon.removeAttribute("hidden");
          playIcon.style.display = playing ? "none" : "block";
          playIcon.classList.toggle("is-visible", !playing);
        }
        if (pauseIcon) {
          if (playing) pauseIcon.removeAttribute("hidden");
          else pauseIcon.setAttribute("hidden", "");
          pauseIcon.style.display = playing ? "block" : "none";
          pauseIcon.classList.toggle("is-visible", playing);
        }
      }

      function setActive(i) {
        const nextIndex = clamp(i, 0, items.length - 1);
        if (nextIndex === activeIdx) return false;
        activeIdx = nextIndex;
        dots.forEach((d, idx) => {
          const isActive = idx === activeIdx;
          d.classList.toggle("is-active", isActive);
          d.setAttribute("aria-selected", isActive ? "true" : "false");
          if (!isActive) d.style.removeProperty("--progress");
        });
        elapsedMs = 0;
        lastFrameTs = 0;
        renderProgress();
        return true;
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
        const trackLeft = track.getBoundingClientRect().left;
        const firstItemLeft = items[0]?.getBoundingClientRect().left ?? trackLeft;
        const atStart =
          track.scrollLeft <= 2 || Math.abs(firstItemLeft - trackLeft) <= 2;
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
        const nextIndex = clamp(activeIdx + direction, 0, items.length - 1);
        if (nextIndex === activeIdx) return;
        setActive(nextIndex);
        const style = getComputedStyle(track);
        const gap = parseFloat(style.columnGap || style.gap) || 0;
        track.scrollBy({
          left: direction * (item.offsetWidth + gap),
          behavior: prefersReduced() ? "auto" : "smooth",
        });
      }

      function tick(ts) {
        frameId = 0;
        if (!playing) return;
        if (lastFrameTs) {
          elapsedMs += ts - lastFrameTs;
        }
        lastFrameTs = ts;
        if (elapsedMs >= DURATION_MS) {
          setActive((activeIdx + 1) % items.length);
          scrollToIndex(activeIdx);
          lastFrameTs = ts;
        }
        renderProgress();
        frameId = requestAnimationFrame(tick);
      }

      function resumeAuto() {
        if (prefersReduced()) {
          playing = false;
          updatePlaybackControl();
          return;
        }
        playing = true;
        lastFrameTs = 0;
        updatePlaybackControl();
        if (!frameId) frameId = requestAnimationFrame(tick);
      }
      function pauseAuto() {
        if (playing && lastFrameTs)
          elapsedMs += performance.now() - lastFrameTs;
        playing = false;
        lastFrameTs = 0;
        if (frameId) cancelAnimationFrame(frameId);
        frameId = 0;
        renderProgress();
        updatePlaybackControl();
      }

      if (playBtn)
        playBtn.addEventListener("click", () => {
          if (playing) pauseAuto();
          else resumeAuto();
        });
      if (prev)
        prev.addEventListener("click", () => {
          scrollByCard(-1);
        });
      if (next)
        next.addEventListener("click", () => {
          scrollByCard(1);
        });
      dots.forEach((d, i) =>
        d.addEventListener("click", () => {
          if (setActive(i)) scrollToIndex(i);
        }),
      );

      track.addEventListener("scroll", updatePaddles, { passive: true });
      track.addEventListener(
        "scroll",
        rafPassive(() => {
          const idx = findActive();
          if (setActive(idx)) lastFrameTs = 0;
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
      if (footer) {
        footer.hidden = false;
        footer.removeAttribute("hidden");
        footer.style.display = "";
      }
      updatePlaybackControl();
      renderProgress();
      if (playing) resumeAuto();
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
        modal.hidden = false;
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
        modal.hidden = true;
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

    document.querySelectorAll("[data-labs-segmented-module]").forEach((root) => {
      const buttons = Array.from(
        root.querySelectorAll("[data-labs-segment-option]"),
      );
      const preview = root.querySelector("[data-labs-segment-preview]");
      const title = root.querySelector("[data-labs-segment-title]");
      const description = root.querySelector("[data-labs-segment-description]");
      const views = {
        overview: ["Account overview", "Balance, recent activity, and next steps."],
        details: ["Account details", "Key information, clearly grouped."],
        activity: ["Recent activity", "A concise history of important changes."],
      };
      if (!preview || !title || !description || !buttons.length) return;

      buttons.forEach((button) => {
        button.addEventListener("click", () => {
          const view = button.getAttribute("data-labs-segment-option") || "overview";
          const copy = views[view];
          if (!copy) return;
          buttons.forEach((item) =>
            item.setAttribute("aria-pressed", item === button ? "true" : "false"),
          );
          preview.dataset.view = view;
          title.textContent = copy[0];
          description.textContent = copy[1];
        });
      });
    });

    document.querySelectorAll("[data-labs-glass-module]").forEach((root) => {
      const surface = root.querySelector("[data-labs-glass-surface]");
      const readout = root.querySelector("[data-labs-glass-readout]");
      const token = root.querySelector("[data-labs-token]");
      const controls = Array.from(
        root.querySelectorAll("[data-labs-glass-control]"),
      );
      if (!surface || !readout || !token || controls.length !== 3) return;

      const update = () => {
        const values = Object.fromEntries(
          controls.map((control) => [
            control.getAttribute("data-labs-glass-control"),
            Number(control.value),
          ]),
        );
        surface.style.setProperty("--glass-blur", `${values.blur}px`);
        surface.style.setProperty("--glass-tint", String(values.tint / 100));
        surface.style.setProperty("--glass-depth", String(values.depth));
        readout.textContent =
          `Blur ${values.blur}px · tint ${values.tint}% · elevation ${values.depth}`;
        token.textContent =
          `--glass-blur: ${values.blur}px;\n` +
          `--glass-tint: rgba(255, 255, 255, ${values.tint / 100});\n` +
          `--glass-depth: ${values.depth};`;
      };
      controls.forEach((control) => control.addEventListener("input", update));
      update();
    });

    document.querySelectorAll("[data-labs-copy]").forEach((button) => {
      button.addEventListener("click", () => {
        const spec = button.closest(".labs-spec");
        const token = spec?.querySelector("[data-labs-token]")?.textContent?.trim();
        const status = spec?.querySelector("[data-labs-copy-status]");
        if (!token || !status) return;
        if (!navigator.clipboard?.writeText) {
          status.textContent = "Clipboard access is unavailable. Select the token to copy it.";
          return;
        }
        navigator.clipboard.writeText(token).then(
          () => {
            status.textContent = "Copied.";
          },
          () => {
            status.textContent = "Copy failed. Select the token to copy it manually.";
          },
        );
      });
    });
  }

  function initHomeTokenPreview() {
    document.querySelectorAll("[data-home-token-preview]").forEach((root) => {
      const radius = root.querySelector("[data-home-token-radius]");
      const swatch = root.querySelector("[data-home-token-swatch]");
      const output = root.querySelector("[data-home-token-radius-value]");
      const tokenValue = root.querySelector("[data-home-token-radius-code]");
      const curve = root.querySelector(".home-token-preview__curve");
      const replay = root.querySelector("[data-home-motion-play]");

      function updateRadius() {
        if (!radius || !swatch) return;
        const value = `${radius.value}px`;
        swatch.style.setProperty("--preview-radius", value);
        if (output) output.textContent = value;
        if (tokenValue) tokenValue.textContent = value;
      }

      radius?.addEventListener("input", updateRadius);
      updateRadius();

      replay?.addEventListener("click", () => {
        if (!curve) return;
        curve.classList.remove("is-playing");
        void curve.offsetWidth;
        curve.classList.add("is-playing");
        replay.textContent = "Replay motion";
      });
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
          const multiplier = multiplierEl?.querySelector("span");
          if (multiplier)
            multiplier.textContent = set.rikza.toFixed(1) + "x";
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

  }

  function initCaseStudyRoute() {
    const page = document.querySelector("[data-case-study-page]");
    if (!page) return;

    const studies = {
      vektoris: {
        name: "Vektoris",
        title: "A vector workspace rebuilt around shared creation.",
        summary: "A focused creative workspace with responsive canvases, shared asset states, and a lightweight review flow for distributed teams.",
        before: "18 panels · 52 controls · competing priorities",
        after: "One canvas · shared library · clear review state",
        screen: "Canvas · Launch system",
        comparison: "Make the next decision obvious.",
        comparisonCopy: "A dense vector tool becomes a focused canvas, a clear library, and one visible review state.",
        score: [78, 28],
        systems: [
          ["Type & tone", "A compact type scale and clear labels keep the canvas easy to scan.", "A small typographic system carries hierarchy across the canvas, asset library, and review states."],
          ["Motion", "Subtle transitions clarify selection, saving, and review without distracting from the work.", "Transform and opacity transitions reinforce state changes, with reduced-motion behavior built in."],
          ["State model", "Shared, syncing, and review states stay visible across collaborative work.", "The model accounts for loading, active edits, saved versions, comments, and recovery."]
        ]
      },
      nexusgrid: {
        name: "NexusGrid",
        title: "Operations that stay clear at the edge of a shift.",
        summary: "A mobile-first operations system for routes, handoffs, and exceptions, designed for teams working across changing shifts.",
        before: "Route lists · scattered ownership · unclear handoffs",
        after: "Route context · clear ownership · guided handoff",
        screen: "Operations · Shift overview",
        comparison: "Keep the next shift in the picture.",
        comparisonCopy: "Route status, ownership, and handoff context share one responsive operations surface.",
        score: [77, 32],
        systems: [
          ["Type & tone", "Route identifiers and shift notes stay clear in a compact mobile view.", "A practical hierarchy separates location, ownership, urgency, and handoff notes."],
          ["Motion", "Route changes and acknowledgements are visible without interrupting the task.", "Small transitions confirm updates while preserving the operator's place in the workflow."],
          ["State model", "Assigned, active, handed off, and exception states remain explicit.", "The model covers assignment, progress, handoff, exception, and resolution."]
        ]
      },
      "kinetik-labs": {
        name: "Kinetik Labs",
        title: "A motion workspace made for the moment of change.",
        summary: "A session interface for exploring timing, comparing motion studies, and sharing a clear review with the team.",
        before: "Scattered clips · hidden timing · unclear review",
        after: "One session · visible curves · shared review",
        screen: "Session · Playback",
        comparison: "Bring timing and feedback into view.",
        comparisonCopy: "Playback, easing, and reviewer feedback come together in one session workspace.",
        score: [74, 34],
        systems: [
          ["Type & tone", "Compact labels make frame timing and review notes easy to scan.", "A clear hierarchy distinguishes session metadata, timing values, and reviewer comments."],
          ["Motion", "Playback controls and easing previews respond immediately to each adjustment.", "Native input and concise transitions make the relationship between a control and its preview explicit."],
          ["State model", "Draft, playing, paused, and reviewed states remain distinct.", "The session model covers loading, playback, comparison, comments, and final review."]
        ]
      },
      monolith: {
        name: "Monolith",
        title: "Infrastructure signals, arranged for action.",
        summary: "A service console that brings capacity, deployment health, and incidents into one operational view.",
        before: "Separate service views · noisy alerts · slow triage",
        after: "One service map · clear health · guided triage",
        screen: "Services · Health",
        comparison: "Turn system status into a useful next step.",
        comparisonCopy: "Capacity and health signals share one service context, so teams can move from signal to response.",
        score: [76, 33],
        systems: [
          ["Type & tone", "Severity and service labels are readable at a glance.", "A small hierarchy separates system status, service identity, and time-sensitive alerts."],
          ["Motion", "Status changes are clear without making the console feel volatile.", "Subtle status transitions preserve continuity and respect reduced-motion preferences."],
          ["State model", "Healthy, degraded, deploying, and recovering states are explicit.", "Shared states cover service health, release activity, incident ownership, and recovery."]
        ]
      },
      aurelia: {
        name: "Aurelia",
        title: "A quieter digital presence for considered skincare.",
        summary: "An editorial commerce experience that brings product information, ingredient detail, and brand character into balance.",
        before: "Product-first catalog · fragmented story · dense detail",
        after: "Editorial path · clear ingredients · calm checkout",
        screen: "Shop · Product detail",
        comparison: "Let the product story lead.",
        comparisonCopy: "A considered editorial path connects product discovery, ingredient context, and purchase.",
        score: [72, 35],
        systems: [
          ["Type & tone", "Editorial type gives product stories space without obscuring practical details.", "The type system pairs expressive headlines with legible ingredient and care information."],
          ["Motion", "Small transitions support image changes and product selection.", "Motion is restrained and purposeful, with no interaction required to access essential content."],
          ["State model", "Availability, selection, and cart feedback stay clear.", "Product states cover selection, out-of-stock messaging, cart confirmation, and checkout."]
        ]
      },
      northgrid: {
        name: "Northgrid",
        title: "A dispatch surface built around the route ahead.",
        summary: "A responsive logistics interface for dispatch teams coordinating routes, driver handoffs, and exceptions in real time.",
        before: "Route lists · scattered exceptions · delayed handoffs",
        after: "Route context · clear ownership · resolved exceptions",
        screen: "Dispatch · Route overview",
        comparison: "Keep dispatch moving through exceptions.",
        comparisonCopy: "Route status, ownership, and exception handling share one responsive dispatch surface.",
        score: [77, 32],
        systems: [
          ["Type & tone", "Route identifiers and exception priorities remain easy to distinguish.", "Clear labels prioritize location, ownership, and action without relying on color alone."],
          ["Motion", "Updates guide attention while keeping the route map stable.", "Lightweight transitions communicate changed status without interrupting dispatch work."],
          ["State model", "Assigned, in transit, delayed, and resolved states are visible.", "The workflow maps assignment, handoff, delay, escalation, and closure."]
        ]
      },
      "solace-pay": {
        name: "Solace Pay",
        title: "A payment journey designed to feel certain.",
        summary: "A clear fintech experience connecting checkout, account context, and helpful recovery when a payment needs another step.",
        before: "Unclear totals · hidden validation · abrupt errors",
        after: "Visible totals · inline validation · guided recovery",
        screen: "Checkout · Review",
        comparison: "Make every payment state feel clear.",
        comparisonCopy: "Totals, validation, confirmation, and recovery are part of one consistent checkout flow.",
        score: [79, 31],
        systems: [
          ["Type & tone", "Amounts and payment details receive a clear visual hierarchy.", "Monetary values, supporting details, and action labels are deliberately differentiated."],
          ["Motion", "Confirmation and error feedback are immediate and restrained.", "State feedback relies on concise transitions and remains understandable without motion."],
          ["State model", "Pending, confirmed, declined, and retry states have clear next actions.", "Payment states include validation, pending authorization, confirmation, and recovery."]
        ]
      },
      arcform: {
        name: "Arcform",
        title: "An architectural archive with room for each project.",
        summary: "An identity and editorial portfolio system that gives built work a consistent frame without flattening its character.",
        before: "Uneven project pages · static archive · weak hierarchy",
        after: "Editorial templates · searchable archive · clear project rhythm",
        screen: "Projects · Archive",
        comparison: "Give every project a consistent frame.",
        comparisonCopy: "A flexible editorial system lets individual projects stand out while the archive stays coherent.",
        score: [73, 36],
        systems: [
          ["Type & tone", "Measured typography balances architectural detail and editorial narrative.", "The type system supports project titles, location data, captions, and long-form notes."],
          ["Motion", "Transitions keep the archive connected without competing with imagery.", "Reduced, consistent motion gives context between archive and project views."],
          ["State model", "Filters, pagination, and project navigation remain predictable.", "The archive model includes filtered, empty, selected, and project-detail states."]
        ]
      },
      "helio-cloud": {
        name: "Helio Cloud",
        title: "Service health, made easier to read.",
        summary: "A cloud monitoring interface that connects service status, incident context, and a useful response path for platform teams.",
        before: "Alert stream · unclear ownership · fragmented service view",
        after: "Service map · named ownership · incident context",
        screen: "Cloud · Service health",
        comparison: "Connect a signal to its service context.",
        comparisonCopy: "Incident state, service health, and ownership form one clear monitoring surface.",
        score: [78, 30],
        systems: [
          ["Type & tone", "Service names and severity levels are legible in dense monitoring views.", "A compact typographic scale maintains clarity across status, metrics, and incident details."],
          ["Motion", "Live changes are communicated without shifting the layout.", "Status updates use stable geometry and restrained transitions for continuity."],
          ["State model", "Operational, degraded, investigating, and restored states are distinct.", "Incident and service models cover alerting, ownership, investigation, and resolution."]
        ]
      },
      stratos: {
        name: "Stratos",
        title: "Climate signals, grounded in the forecast.",
        summary: "A climate monitoring dashboard that helps teams compare forecast conditions, understand alerts, and follow changes over time.",
        before: "Disconnected readings · hidden forecast · alert fatigue",
        after: "Shared timeline · clear forecast · contextual alerts",
        screen: "Climate · Forecast",
        comparison: "Make changing conditions easier to interpret.",
        comparisonCopy: "Forecast, historical context, and alerts are brought into one steady monitoring view.",
        score: [75, 33],
        systems: [
          ["Type & tone", "Time ranges and environmental readings are prioritized for comparison.", "Numerical values, units, and contextual labels remain readable across forecast states."],
          ["Motion", "Chart transitions preserve context as the selected range changes.", "Motion clarifies updates while avoiding distracting movement in data-heavy views."],
          ["State model", "Current, forecast, warning, and archived states are clearly separated.", "The model covers live data, forecast ranges, alert acknowledgement, and unavailable readings."]
        ]
      },
      "lumina-bio": {
        name: "Lumina Bio",
        title: "Research information, organized around discovery.",
        summary: "An accessible research portal connecting study discovery, scientific context, and clearly structured results.",
        before: "Dense listings · uneven metadata · isolated results",
        after: "Study pathways · consistent metadata · linked findings",
        screen: "Research · Study overview",
        comparison: "Give research a clear path from question to finding.",
        comparisonCopy: "Study metadata, discovery, and results use one reusable and accessible information architecture.",
        score: [74, 34],
        systems: [
          ["Type & tone", "Study titles, status, and scientific metadata have clear hierarchy.", "A readable scale distinguishes research narrative from structured study data."],
          ["Motion", "Filters and disclosure preserve the reader's place in the archive.", "Transitions support browsing without hiding content or blocking reduced-motion users."],
          ["State model", "Recruiting, active, complete, and unpublished studies are explicit.", "Study states include discovery, eligibility, results, and access restrictions."]
        ]
      },
      veridian: {
        name: "Veridian",
        title: "Field evidence, connected to public understanding.",
        summary: "An environmental research interface linking field records, map context, and clear reporting for a broad audience.",
        before: "Records without context · map disconnected · hard-to-scan reports",
        after: "Evidence with location · linked map · readable summaries",
        screen: "Field data · Record",
        comparison: "Keep evidence connected to its source.",
        comparisonCopy: "Field records, map context, and public summaries stay connected through a shared system.",
        score: [76, 32],
        systems: [
          ["Type & tone", "Data labels support precision while summaries stay approachable.", "Distinct typographic roles preserve scientific detail and public-facing explanation."],
          ["Motion", "Map and record transitions maintain geographic context.", "Small transitions preserve orientation as users move between record and map."],
          ["State model", "Draft, reviewed, published, and corrected records are traceable.", "Record states clarify collection, review, publication, and correction."]
        ]
      },
      "coda-core": {
        name: "Coda Core",
        title: "Developer documentation that stays close to the work.",
        summary: "An API portal that makes reference material, runnable examples, and implementation guidance easier to navigate.",
        before: "Long pages · split examples · uncertain navigation",
        after: "Anchored reference · paired examples · visible context",
        screen: "API reference · Create",
        comparison: "Keep the explanation beside the example.",
        comparisonCopy: "Reference, code, and navigation work together so developers can stay in context.",
        score: [77, 34],
        systems: [
          ["Type & tone", "Code, labels, and explanation each have a distinct reading rhythm.", "Monospaced code is paired with concise prose and consistent API metadata."],
          ["Motion", "Navigation and copy feedback are quick and unobtrusive.", "Small transitions acknowledge actions without delaying access to examples."],
          ["State model", "Version, language, and request states remain explicit.", "The docs model includes versions, selected language, copied state, and error responses."]
        ]
      },
      altera: {
        name: "Altera",
        title: "Energy planning built to compare what could happen next.",
        summary: "A planning workspace that connects demand forecasts, scenario assumptions, and decisions for energy teams.",
        before: "Static forecasts · hidden assumptions · isolated scenarios",
        after: "Comparable scenarios · visible inputs · clear planning actions",
        screen: "Planning · Scenario compare",
        comparison: "Make the assumptions behind a forecast visible.",
        comparisonCopy: "Scenario inputs and forecast outcomes stay together for clearer planning conversations.",
        score: [75, 33],
        systems: [
          ["Type & tone", "Units and assumptions stay legible beside the forecast.", "The hierarchy distinguishes scenario name, input assumptions, and projected values."],
          ["Motion", "Scenario changes update the view without losing comparison context.", "Stable transitions preserve orientation when inputs or time ranges change."],
          ["State model", "Draft, compared, selected, and saved scenarios remain distinct.", "The model covers input validation, saved assumptions, comparison, and export."]
        ]
      },
      quantix: {
        name: "Quantix",
        title: "A modeling workspace that keeps comparison in view.",
        summary: "A quantitative analytics surface for comparing models, inspecting inputs, and sharing a clear decision trail.",
        before: "Isolated outputs · hidden inputs · manual comparison",
        after: "Aligned models · visible assumptions · shared review",
        screen: "Models · Comparison",
        comparison: "Keep inputs and outcomes in the same frame.",
        comparisonCopy: "A responsive workspace links model assumptions, outputs, and review feedback.",
        score: [79, 30],
        systems: [
          ["Type & tone", "Inputs, units, and output values are clearly differentiated.", "A compact data hierarchy keeps model comparison readable at multiple widths."],
          ["Motion", "Comparison changes are smooth without hiding the underlying values.", "Transitions preserve data context and are disabled when reduced motion is requested."],
          ["State model", "Draft, running, complete, and failed model states are explicit.", "The workflow covers parameter entry, validation, execution, comparison, and recovery."]
        ]
      },
      "onda-studio": {
        name: "Onda Studio",
        title: "A flexible editorial system for a creative studio.",
        summary: "An expressive brand and portfolio experience connecting studio identity, selected projects, and an evolving editorial archive.",
        before: "Static portfolio · disconnected journal · uneven project rhythm",
        after: "Flexible archive · linked stories · consistent editorial system",
        screen: "Journal · Selected work",
        comparison: "Let the identity flex across the whole archive.",
        comparisonCopy: "A recognizable brand language supports project features, journal entries, and archive browsing.",
        score: [72, 35],
        systems: [
          ["Type & tone", "Expressive display type is balanced by clear editorial reading styles.", "The system adapts from project titles to long-form notes without losing character."],
          ["Motion", "Transitions connect stories while keeping the content in control.", "Editorial movement is paced, keyboard accessible, and respectful of reduced motion."],
          ["State model", "Featured, archived, and journal content share consistent navigation.", "Templates cover selected work, archive filters, journal entries, and empty results."]
        ]
      }
    };
    const slug = new URLSearchParams(window.location.search)
      .get("project")
      ?.toLowerCase();
    const project = studies[slug] || studies.vektoris;
    page.dataset.project = slug && studies[slug] ? slug : "vektoris";

    page.querySelectorAll("[data-case-name]").forEach((element) => {
      element.textContent = project.name;
    });
    const setText = (selector, value) => {
      const element = page.querySelector(selector);
      if (element) element.textContent = value;
    };
    setText("[data-case-title]", project.title);
    setText("[data-case-summary]", project.summary);
    setText("[data-case-before]", project.before);
    setText("[data-case-after]", project.after);
    page.querySelectorAll("[data-case-screen-title]").forEach((element) => {
      element.textContent = project.screen;
    });
    setText("[data-case-compare-title]", project.comparison);
    setText("[data-case-compare-copy]", project.comparisonCopy);

    page.querySelectorAll("[data-case-system-title]").forEach((element) => {
      const index = Number(element.getAttribute("data-case-system-title"));
      const system = project.systems[index];
      if (!system) return;
      element.textContent = system[0];
      const card = element.closest(".case-system-card");
      const copy = card?.querySelector("[data-case-system-copy]");
      const trigger = card?.querySelector("[data-detail-trigger]");
      if (copy) copy.textContent = system[1];
      if (trigger) {
        trigger.setAttribute("data-detail-eyebrow", system[0]);
        trigger.setAttribute("data-detail-title", system[0]);
        trigger.setAttribute("data-detail-content", system[2]);
        trigger.setAttribute("aria-label", `View ${system[0]} specification`);
      }
    });

    const benchmarkRows = Array.from(
      page.querySelectorAll("[data-bench-row]"),
    );
    benchmarkRows.forEach((row, index) => {
      const value = project.score[index];
      row.setAttribute("data-target", String(value));
      const valueEl = row.querySelector("[data-bench-value]");
      if (valueEl) valueEl.textContent = `${value}%`;
    });
    const multiplier = page.querySelector("[data-bench-multiplier] span");
    if (multiplier)
      multiplier.textContent = `${(project.score[0] / project.score[1]).toFixed(1)}x`;

    const names = Object.keys(studies);
    const currentIndex = names.indexOf(page.dataset.project);
    const nextSlug = names[(currentIndex + 1) % names.length];
    const nextProject = page.querySelector("[data-next-project]");
    if (nextProject) {
      nextProject.href = `case-study.html?project=${nextSlug}`;
      const nextName = nextProject.querySelector("[data-next-project-name]");
      if (nextName) nextName.textContent = studies[nextSlug].name;
    }

    document.title = `${project.name} — Case Study — Studio Rikza`;
    const description = document.querySelector('meta[name="description"]');
    if (description)
      description.setAttribute("content", `${project.name} — ${project.summary}`);
  }

  /* ---------- BOOT ---------- */
  function boot() {
    [
      initCaseStudyRoute,
      initCoupledShelves,
      initCategoryPill,
      initServiceIntent,
      initDotCapsule,
      initHighlightsGallery,
      initSelectedWorkCarousel,
      initExclusiveAccordion,
      initDetailModal,
      initLabsPlayground,
      initHomeTokenPreview,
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
