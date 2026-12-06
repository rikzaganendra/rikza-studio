/* ============================================================
   Rikza Studio — interactions.js (refactored)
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

      const DWELL_MS = 3200;
      const SLIDE_MS = 750;
      const infinite = root.dataset.infinite !== "false";
      const cards = tracks.map((track) => Array.from(track.children));
      const slideCount = cards[0].length;
      const dots = Array.from(root.querySelectorAll("[data-coupled-dot]"));
      if (!slideCount || cards.some((items) => items.length !== slideCount)) return;

      tracks.forEach((track, trackIndex) => {
        const cloneSet = (items) => items.map((item) => {
          const clone = item.cloneNode(true);
          clone.setAttribute("aria-hidden", "true");
          clone.removeAttribute("id");
          clone.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
          clone.querySelectorAll("a, button, input, select, textarea, [tabindex]").forEach((focusable) => {
            focusable.setAttribute("tabindex", "-1");
          });
          return clone;
        });
        const leadingClones = cloneSet(cards[trackIndex]).reverse();
        const trailingClones = cloneSet(cards[trackIndex]);
        track.prepend(...leadingClones);
        track.append(...trailingClones);
      });

      let state = !prefersReduced() && !document.hidden ? "playing" : "paused";
      let userPaused = prefersReduced();
      let interactionPaused = false;
      let rafId = 0;
      let lastFrameTime = 0;
      let phase = "dwell";
      let phaseElapsed = 0;
      let activeIndex = 0;
      let slideStart = [];
      let slideTarget = [];
      let slideTargetIndex = 0;
      let slideResetIndex = null;
      let resetOnNextFrame = null;
      let pauseAfterManualSlide = false;
      let draggingTrack = null;
      let syncingDrag = false;

      function scrollOffset(track, card) {
        return track.scrollLeft + card.getBoundingClientRect().left - track.getBoundingClientRect().left;
      }

      function positionOnOriginal(index) {
        tracks.forEach((track, trackIndex) => {
          track.scrollLeft = scrollOffset(track, cards[trackIndex][index]);
        });
      }

      function updateDots(progress = 0) {
        dots.forEach((dot, index) => {
          const selected = index === activeIndex;
          dot.setAttribute("aria-pressed", selected ? "true" : "false");
          dot.style.setProperty("--progress", selected ? `${progress}%` : "0%");
        });
      }

      function nearestSlide(track, originals) {
        const center = track.getBoundingClientRect().left + track.clientWidth / 2;
        return originals.reduce((nearest, card, index) => {
          const cardCenter = card.getBoundingClientRect().left + card.getBoundingClientRect().width / 2;
          const distance = Math.abs(center - cardCenter);
          return distance < nearest.distance ? { index, distance } : nearest;
        }, { index: 0, distance: Number.POSITIVE_INFINITY }).index;
      }

      function updateControl() {
        root.dataset.state = state;
        if (!play) return;
        const playIcon = play.querySelector("[data-coupled-icon-play]");
        const pauseIcon = play.querySelector("[data-coupled-icon-pause]");
        const replayIcon = play.querySelector("[data-coupled-icon-replay]");
        play.disabled = prefersReduced();
        play.dataset.state = state;
        play.setAttribute("aria-pressed", state === "playing" ? "true" : "false");
        play.setAttribute(
          "aria-label",
          state === "playing"
            ? "Pause automatic showcase"
            : state === "completed"
              ? "Replay showcase"
              : "Play automatic showcase",
        );
        if (playIcon) playIcon.hidden = state !== "paused";
        if (pauseIcon) pauseIcon.hidden = state !== "playing";
        if (replayIcon) replayIcon.hidden = state !== "completed";
      }

      function cancelFrame() {
        if (!rafId) return;
        cancelAnimationFrame(rafId);
        rafId = 0;
      }

      function scheduleFrame() {
        if (state !== "playing") return;
        cancelFrame();
        rafId = requestAnimationFrame(tick);
      }

      function setState(nextState) {
        state = nextState;
        updateControl();
        if (state === "playing") {
          lastFrameTime = 0;
          scheduleFrame();
        } else {
          cancelFrame();
          lastFrameTime = 0;
        }
      }

      function cubicEase(progress) {
        const coordinate = (t, first, second) => 3 * (1 - t) ** 2 * t * first
          + 3 * (1 - t) * t ** 2 * second
          + t ** 3;
        let low = 0;
        let high = 1;
        let t = progress;
        for (let iteration = 0; iteration < 8; iteration += 1) {
          const x = coordinate(t, 0.22, 0.36);
          if (Math.abs(x - progress) < 0.001) break;
          if (x < progress) low = t;
          else high = t;
          t = (low + high) / 2;
        }
        return coordinate(t, 1, 1);
      }

      function beginSlide(targetIndex, direction) {
        const wrapsForward = direction > 0 && activeIndex === slideCount - 1 && targetIndex === 0;
        const wrapsBackward = direction < 0 && activeIndex === 0 && targetIndex === slideCount - 1;
        slideTargetIndex = targetIndex;
        slideResetIndex = wrapsForward || wrapsBackward ? targetIndex : null;
        slideStart = [];
        slideTarget = [];
        tracks.forEach((track, trackIndex) => {
          const originalOffset = slideCount;
          const targetOffset = wrapsForward
            ? slideCount * 2
            : wrapsBackward
              ? slideCount - 1
              : originalOffset + targetIndex;
          const targetCard = track.children[targetOffset];
          slideStart[trackIndex] = track.scrollLeft;
          slideTarget[trackIndex] = scrollOffset(track, targetCard);
        });
        phase = "slide";
        phaseElapsed = 0;
        updateDots(100);
      }

      function moveTo(targetIndex, direction) {
        if (prefersReduced()) {
          activeIndex = targetIndex;
          phase = "dwell";
          phaseElapsed = 0;
          positionOnOriginal(activeIndex);
          updateDots();
          return;
        }
        const wasPlaying = state === "playing";
        if (!wasPlaying) {
          pauseAfterManualSlide = true;
          userPaused = false;
          setState("playing");
        } else {
          pauseAfterManualSlide = false;
        }
        beginSlide(targetIndex, direction);
        scheduleFrame();
      }

      function completeSlide() {
        tracks.forEach((track, index) => { track.scrollLeft = slideTarget[index]; });
        activeIndex = slideTargetIndex;
        resetOnNextFrame = slideResetIndex;
        slideResetIndex = null;
        phase = "dwell";
        phaseElapsed = 0;
        updateDots();

        if (pauseAfterManualSlide) {
          pauseAfterManualSlide = false;
          userPaused = true;
          setState("paused");
        }
      }

      function tick(timestamp) {
        rafId = 0;
        if (state !== "playing") return;

        if (resetOnNextFrame !== null) {
          positionOnOriginal(resetOnNextFrame);
          resetOnNextFrame = null;
        }

        const delta = lastFrameTime ? timestamp - lastFrameTime : 0;
        lastFrameTime = timestamp;
        phaseElapsed += delta;

        if (phase === "dwell") {
          const progress = clamp((phaseElapsed / DWELL_MS) * 100, 0, 100);
          updateDots(progress);
          if (phaseElapsed >= DWELL_MS) {
            if (!infinite && activeIndex === slideCount - 1) {
              setState("completed");
              return;
            }
            beginSlide((activeIndex + 1) % slideCount, 1);
          }
        } else {
          const progress = clamp(phaseElapsed / SLIDE_MS, 0, 1);
          const eased = cubicEase(progress);
          tracks.forEach((track, index) => {
            track.scrollLeft = slideStart[index] + (slideTarget[index] - slideStart[index]) * eased;
          });
          if (progress >= 1) completeSlide();
        }
        scheduleFrame();
      }

      function pauseForInteraction(event) {
        if (event?.type === "pointerleave" && play?.contains(event.relatedTarget)) {
          interactionPaused = false;
          return;
        }
        interactionPaused = tracks.some((track) => track.matches(":hover") || track.contains(document.activeElement));
        if (interactionPaused && state === "playing") setState("paused");
        else if (!interactionPaused && !userPaused && !document.hidden && state === "paused") setState("playing");
      }

      function navigate(direction) {
        if (!infinite && ((direction > 0 && activeIndex === slideCount - 1)
          || (direction < 0 && activeIndex === 0))) return;
        const target = (activeIndex + direction + slideCount) % slideCount;
        moveTo(target, direction);
      }

      prev?.addEventListener("click", () => navigate(-1));
      next?.addEventListener("click", () => navigate(1));
      dots.forEach((dot, index) => dot.addEventListener("click", () => {
        if (index === activeIndex) return;
        moveTo(index, index > activeIndex ? 1 : -1);
      }));
      play?.addEventListener("click", () => {
        if (prefersReduced()) return;
        if (state === "playing") {
          userPaused = true;
          setState("paused");
          return;
        }
        if (state === "completed") {
          activeIndex = 0;
          phase = "dwell";
          phaseElapsed = 0;
          positionOnOriginal(activeIndex);
          updateDots();
        }
        userPaused = false;
        interactionPaused = tracks.some((track) => track.matches(":hover"));
        if (!interactionPaused && !document.hidden) setState("playing");
      });
      play?.addEventListener("pointerleave", () => {
        if (!userPaused && !interactionPaused && !document.hidden && state === "paused") setState("playing");
      });

      tracks.forEach((track) => {
        track.addEventListener("pointerenter", pauseForInteraction);
        track.addEventListener("pointerleave", pauseForInteraction);
        track.addEventListener("focusin", pauseForInteraction);
        track.addEventListener("focusout", pauseForInteraction);
        track.addEventListener("pointerdown", () => {
          draggingTrack = track;
          dragStartLeft = track.scrollLeft;
          if (state === "playing") setState("paused");
        });
        track.addEventListener("scroll", () => {
          if (!draggingTrack || draggingTrack !== track || syncingDrag) return;
          const max = (element) => Math.max(1, element.scrollWidth - element.clientWidth);
          const ratio = track.scrollLeft / max(track);
          const pairedTrack = tracks.find((item) => item !== track);
          if (!pairedTrack) return;
          syncingDrag = true;
          pairedTrack.scrollLeft = ratio * max(pairedTrack);
          syncingDrag = false;
        }, { passive: true });
      });

      let dragStartLeft = 0;
      function finishDrag() {
        if (!draggingTrack) return;
        const source = draggingTrack;
        if (Math.abs(source.scrollLeft - dragStartLeft) > 3) {
          activeIndex = nearestSlide(source, cards[tracks.indexOf(source)]);
          positionOnOriginal(activeIndex);
          phase = "dwell";
          phaseElapsed = 0;
          updateDots();
        }
        draggingTrack = null;
        pauseForInteraction();
      }
      document.addEventListener("pointerup", finishDrag);
      document.addEventListener("pointercancel", finishDrag);

      document.addEventListener("visibilitychange", () => {
        if (document.hidden && state === "playing") setState("paused");
        else if (!document.hidden && !userPaused && !interactionPaused && state === "paused") setState("playing");
      });
      window.addEventListener("resize", () => {
        positionOnOriginal(activeIndex);
        phase = "dwell";
        phaseElapsed = 0;
      }, { passive: true });

      positionOnOriginal(activeIndex);
      updateDots();
      updateControl();
      if (state === "playing") scheduleFrame();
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

  /* ---------- Homepage product stage ---------- */
  function initHomeProductStage() {
    document.querySelectorAll("[data-home-product-stage]").forEach((root) => {
      if (root.dataset.homeStageInitialized === "true") return;

      const tabs = Array.from(root.querySelectorAll("[data-home-stage-tab]"));
      const panels = Array.from(root.querySelectorAll("[data-home-stage-panel]"));
      if (!tabs.length || !panels.length) return;

      root.dataset.homeStageInitialized = "true";
      const frame = root.querySelector(".home-product-stage__frame");

      function activateView(view) {
        const panel = panels.find((item) => item.dataset.homeStagePanel === view);
        if (!panel) return;

        tabs.forEach((tab) => {
          tab.setAttribute(
            "aria-pressed",
            tab.dataset.homeStageTab === view ? "true" : "false",
          );
        });
        panels.forEach((item) => {
          item.hidden = item !== panel;
        });
        frame?.setAttribute("data-active-view", view);
      }

      tabs.forEach((tab) => {
        tab.addEventListener("click", () =>
          activateView(tab.dataset.homeStageTab),
        );
      });
    });
  }

  /* ---------- Homepage featured project stage ---------- */
  function initHeroStage() {
    document.querySelectorAll("[data-hero-stage]").forEach((root) => {
      if (root.dataset.heroStageInitialized === "true") return;

      const slides = Array.from(root.querySelectorAll("[data-hero-slide]"));
      const controller = root.parentElement?.querySelector(".hero-controls");
      const dots = Array.from(controller?.querySelectorAll("[data-hero-dot]") || []);
      const toggle = controller?.querySelector("[data-hero-toggle]");
      if (!slides.length || slides.length !== dots.length || !toggle) return;

      root.dataset.heroStageInitialized = "true";
      const duration = 5000;
      let activeIndex = Math.max(
        0,
        slides.findIndex((slide) => !slide.hidden),
      );
      let playing = !prefersReduced();
      let timer = null;
      let slideTransitionTimer = null;
      let startedAt = 0;
      let remaining = duration;

      function updateControls() {
        root.dataset.playing = String(playing);
        if (controller) controller.dataset.playing = String(playing);
        toggle.setAttribute("aria-pressed", String(playing));
        const isPaused = !playing;
        toggle.setAttribute(
          "aria-label",
          isPaused ? "Play hero showcase" : "Pause hero showcase",
        );
        toggle.innerHTML = isPaused
          ? '<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M2.8 1.6a.8.8 0 0 1 1.22-.68l6.4 4.4a.8.8 0 0 1 0 1.36l-6.4 4.4a.8.8 0 0 1-1.22-.68V1.6z"/></svg>'
          : '<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><rect x="2" y="1.5" width="2.8" height="9" rx="1"/><rect x="7.2" y="1.5" width="2.8" height="9" rx="1"/></svg>';
        dots.forEach((dot) => {
          const fill = dot.querySelector(".hero-pill-fill");
          if (fill) {
            fill.style.animationPlayState = playing ? "running" : "paused";
          }
        });
      }

      function scheduleAdvance() {
        clearTimeout(timer);
        if (!playing) return;
        startedAt = Date.now();
        timer = window.setTimeout(() => {
          activate((activeIndex + 1) % slides.length);
        }, remaining);
      }

      function activate(index) {
        clearTimeout(timer);
        clearTimeout(slideTransitionTimer);
        const previousSlide = slides[activeIndex];
        const nextSlide = slides[index];
        const changed = index !== activeIndex;
        activeIndex = index;
        remaining = duration;
        slides.forEach((slide) => {
          if (slide === nextSlide || (changed && slide === previousSlide)) {
            slide.hidden = false;
          } else {
            slide.hidden = true;
            slide.classList.remove("is-active");
          }
        });
        if (changed) {
          previousSlide.classList.remove("is-active");
          nextSlide.classList.remove("is-active");
          void nextSlide.offsetWidth;
          nextSlide.classList.add("is-active");
          slideTransitionTimer = window.setTimeout(() => {
            if (previousSlide !== slides[activeIndex]) {
              previousSlide.hidden = true;
            }
          }, prefersReduced() ? 0 : 650);
        } else {
          nextSlide.classList.add("is-active");
        }
        dots.forEach((dot, dotIndex) => {
          const active = dotIndex === activeIndex;
          dot.classList.toggle("is-active", active);
          dot.setAttribute("aria-pressed", String(active));
          const fill = dot.querySelector(".hero-pill-fill");
          if (fill) {
            fill.style.animation = "none";
            if (active) void fill.offsetWidth;
            fill.style.removeProperty("animation");
            fill.style.animationPlayState = playing ? "running" : "paused";
          }
        });
        scheduleAdvance();
        updateControls();
      }

      dots.forEach((dot, index) => {
        dot.addEventListener("click", () => activate(index));
      });
      toggle.addEventListener("click", () => {
        if (playing) {
          remaining = Math.max(0, remaining - (Date.now() - startedAt));
          playing = false;
          clearTimeout(timer);
        } else {
          playing = true;
        }
        scheduleAdvance();
        updateControls();
      });

      updateControls();
      activate(activeIndex);
    });
  }

  function initSecondaryNavReveal() {
    const subnav = document.querySelector(".secondary-nav");
    if (!subnav) return;

    const heroActions = document.querySelector(".hero-actions");
    if (!heroActions || typeof IntersectionObserver === "undefined") {
      subnav.classList.add("is-visible");
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      const heroHasPassed = !entry.isIntersecting
        && entry.boundingClientRect.top < 44;
      subnav.classList.toggle("is-visible", heroHasPassed);
    });
    observer.observe(heroActions);
  }

  /* ---------- Homepage shelf arrows ---------- */
  function initShelfControls() {
    document.querySelectorAll("[data-shelf-track]").forEach((track) => {
      if (track.dataset.shelfInitialized === "true") return;
      const shelfName = track.dataset.shelfTrack;
      const prev = document.querySelector(`[data-shelf-prev="${shelfName}"]`);
      const next = document.querySelector(`[data-shelf-next="${shelfName}"]`);
      const firstCard = track.firstElementChild;
      if (!shelfName || !firstCard || (!prev && !next)) return;

      track.dataset.shelfInitialized = "true";

      function updateArrowState() {
        if (prev) prev.disabled = track.scrollLeft <= 2;
        if (next)
          next.disabled =
            track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
      }

      function scrollByCard(direction) {
        const style = getComputedStyle(track);
        const gap = parseFloat(style.columnGap || style.gap) || 0;
        track.scrollBy({
          left: direction * (firstCard.getBoundingClientRect().width + gap),
          behavior: prefersReduced() ? "auto" : "smooth",
        });
      }

      prev?.addEventListener("click", () => scrollByCard(-1));
      next?.addEventListener("click", () => scrollByCard(1));
      track.addEventListener("scroll", rafPassive(updateArrowState), {
        passive: true,
      });
      if (typeof ResizeObserver !== "undefined") {
        new ResizeObserver(updateArrowState).observe(track);
      } else {
        window.addEventListener("resize", updateArrowState, { passive: true });
      }
      updateArrowState();
    });
  }

  /* ---------- 6. Selected work carousel ---------- */
  function initSelectedWorkCarousel() {
    document.querySelectorAll("[data-selected-work]").forEach((root) => {
      if (root.dataset.selectedWorkInitialized === "true") return;

      const track = root.querySelector("[data-selected-work-track]");
      const prev = root.querySelector("[data-selected-work-prev]");
      const next = root.querySelector("[data-selected-work-next]");
      const dots = Array.from(root.querySelectorAll("[data-selected-work-dot]"));
      if (!track) return;

      const items = Array.from(track.children);
      if (!items.length) return;

      root.dataset.selectedWorkInitialized = "true";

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
          if (active) dot.setAttribute("aria-current", "true");
          else dot.removeAttribute("aria-current");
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

    document.querySelectorAll("[data-labs-architecture]").forEach((root) => {
      const layers = Array.from(
        root.querySelectorAll("[data-labs-architecture-layer]"),
      );
      const progressBar = root.querySelector("[data-labs-architecture-progress]");
      const status = root.querySelector("[data-labs-architecture-status]");
      if (!layers.length || !progressBar || !status) return;

      let frameId = 0;
      let activeIndex = -1;
      const update = () => {
        frameId = 0;
        const bounds = root.getBoundingClientRect();
        const distance = Math.max(1, window.innerHeight + bounds.height);
        const progress = clamp((window.innerHeight - bounds.top) / distance, 0, 1);
        const nextIndex = Math.min(
          layers.length - 1,
          Math.floor(progress * layers.length),
        );
        root.style.setProperty("--architecture-progress", progress.toFixed(3));
        progressBar.style.transform = `scaleX(${progress})`;
        layers.forEach((layer, index) => {
          layer.classList.toggle("is-active", index === nextIndex);
        });
        if (nextIndex !== activeIndex) {
          status.textContent = layers[nextIndex].querySelector("h3")?.textContent || "";
          activeIndex = nextIndex;
        }
      };
      const scheduleUpdate = () => {
        if (!frameId) frameId = requestAnimationFrame(update);
      };

      window.addEventListener("scroll", scheduleUpdate, { passive: true });
      window.addEventListener("resize", scheduleUpdate, { passive: true });
      update();
    });

    document.querySelectorAll("[data-labs-product-card]").forEach((card) => {
      const productId = card.dataset.productId;
      const buyLink = card.querySelector("[data-labs-buy]");
      const licenseStatus = card.querySelector("[data-labs-license-status]");
      const preview = card.querySelector("[data-labs-product-preview]");
      const previewStatus = card.querySelector("[data-labs-product-status]");
      const demoButton = card.querySelector("[data-labs-demo]");
      if (!productId || !buyLink || !licenseStatus || !preview || !previewStatus || !demoButton) return;

      const licenseButtons = Array.from(card.querySelectorAll("[data-labs-license]"));
      const previewOptions = Array.from(card.querySelectorAll("[data-labs-product-option]"));
      const updateBuyLink = (license) => {
        card.dataset.license = license;
        licenseStatus.textContent = `${license === "studio" ? "Studio" : "Personal"} license selected`;
        buyLink.href = `contact.html?product=${encodeURIComponent(productId)}&license=${encodeURIComponent(license)}`;
      };

      licenseButtons.forEach((button) => {
        button.addEventListener("click", () => {
          const license = button.getAttribute("data-labs-license") === "studio"
            ? "studio"
            : "personal";
          licenseButtons.forEach((option) => {
            option.setAttribute(
              "aria-pressed",
              String(option === button),
            );
          });
          updateBuyLink(license);
        });
      });

      previewOptions.forEach((button) => {
        button.addEventListener("click", () => {
          previewOptions.forEach((option) => {
            option.setAttribute("aria-pressed", String(option === button));
          });
          const view = button.getAttribute("data-labs-product-option") || "Preview";
          preview.dataset.view = view.toLowerCase();
          previewStatus.textContent = `${view} preview${demoButton.getAttribute("aria-pressed") === "true" ? " · Live demo" : ""}`;
        });
      });

      const addToBag = card.querySelector("[data-labs-product-action]");
      addToBag?.addEventListener("click", () => {
        const added = addToBag.getAttribute("aria-pressed") !== "true";
        addToBag.setAttribute("aria-pressed", String(added));
        addToBag.textContent = added ? "Added to bag" : "Add to bag";
        previewStatus.textContent = added ? "Added to bag · Product story preview" : "Product story preview";
      });

      demoButton.addEventListener("click", () => {
        const active = demoButton.getAttribute("aria-pressed") !== "true";
        demoButton.setAttribute("aria-pressed", String(active));
        demoButton.textContent = active ? "Close Demo" : "Live Demo";
        preview.dataset.demoActive = String(active);
        const selectedView = preview.dataset.view
          || preview.querySelector("[data-labs-product-option][aria-pressed='true']")
            ?.getAttribute("data-labs-product-option")
          || "Live";
        previewStatus.textContent = active
          ? `${selectedView} preview · Live demo`
          : `${selectedView} preview`;
      });

      updateBuyLink(card.dataset.license === "studio" ? "studio" : "personal");
    });
  }

  function initValueProof() {
    document.querySelectorAll("[data-value-proof]").forEach((root) => {
      const speedPreview = root.querySelector("[data-proof-speed-preview]");
      const speedStatus = root.querySelector("[data-proof-speed-status]");
      root.querySelectorAll("[data-proof-speed]").forEach((button) => {
        button.addEventListener("click", () => {
          const fast = button.dataset.proofSpeed === "fast";
          root.querySelectorAll("[data-proof-speed]").forEach((option) => {
            option.setAttribute("aria-pressed", option === button ? "true" : "false");
          });
          speedPreview?.setAttribute("data-mode", fast ? "fast" : "slow");
          if (speedStatus) speedStatus.textContent = `Expected load: ${fast ? "0.6" : "3.4"} seconds`;
        });
      });

      const flowPreview = root.querySelector("[data-proof-flow-preview]");
      const flowStatus = root.querySelector("[data-proof-flow-status]");
      root.querySelectorAll("[data-proof-flow]").forEach((button) => {
        button.addEventListener("click", () => {
          const isFocused = button.dataset.proofFlow === "focused";
          root.querySelectorAll("[data-proof-flow]").forEach((option) => {
            option.setAttribute("aria-pressed", option === button ? "true" : "false");
          });
          flowPreview?.setAttribute("data-mode", isFocused ? "focused" : "cluttered");
          if (flowStatus)
            flowStatus.textContent = `Current view: ${isFocused ? "Focused flow" : "Cluttered interface"}`;
        });
      });
    });
  }

  /* ---------- 11. Benchmark + device frame ---------- */
  function initBenchmark() {
    document.querySelectorAll("[data-bench]").forEach((root) => {
      const select = root.querySelector("[data-bench-select]");
      const rows = Array.from(root.querySelectorAll("[data-bench-row]"));
      const multiplierEl = root.querySelector("[data-bench-multiplier]");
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

  function initCinematicBanner() {
    const section = document.querySelector("[data-film-section]");
    const canvas = section?.querySelector("[data-film-canvas]");
    const video = section?.querySelector("[data-film-video]");
    const context = canvas?.getContext("2d");
    if (!section || !canvas || !video || !context) return;

    let visible = false;
    let animationFrame = 0;
    let width = 0;
    let height = 0;
    let streamReady = false;

    function resizeCanvas() {
      const bounds = section.getBoundingClientRect();
      const scale = Math.min(window.devicePixelRatio || 1, 1.5);
      width = Math.max(1, Math.round(bounds.width * scale));
      height = Math.max(1, Math.round(bounds.height * scale));
      canvas.width = width;
      canvas.height = height;
      if (prefersReduced()) drawFrame(0);
    }

    function drawFrame(timestamp) {
      const ctx = context;
      const shift = Math.sin(timestamp * 0.00012);
      const background = ctx.createLinearGradient(0, 0, width, height);
      background.addColorStop(0, "#080a0f");
      background.addColorStop(0.52, "#15243b");
      background.addColorStop(1, "#0c1119");
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);

      const glowX = width * (0.72 + shift * 0.08);
      const glowY = height * (0.34 + Math.cos(timestamp * 0.0001) * 0.08);
      const glow = ctx.createRadialGradient(glowX, glowY, 8, glowX, glowY, width * 0.5);
      glow.addColorStop(0, "rgba(80, 145, 210, 0.62)");
      glow.addColorStop(0.45, "rgba(39, 81, 132, 0.25)");
      glow.addColorStop(1, "rgba(9, 15, 25, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.globalAlpha = 0.14;
      ctx.strokeStyle = "#b9d8fa";
      ctx.lineWidth = Math.max(1, width / 1800);
      const grid = Math.max(38, width / 28);
      for (let x = 0; x < width; x += grid) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += grid) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();

      const centerX = width * 0.72 + shift * width * 0.025;
      const centerY = height * 0.55;
      [0.2, 0.32, 0.44].forEach((radius, index) => {
        ctx.beginPath();
        ctx.ellipse(centerX, centerY, width * radius, height * (radius * 0.55), shift * 0.12, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(205, 229, 255, ${0.22 - index * 0.045})`;
        ctx.lineWidth = Math.max(1, width / 1500);
        ctx.stroke();
      });

      const panelWidth = width * 0.22;
      const panelHeight = height * 0.3;
      const panelX = width * 0.58 - shift * width * 0.02;
      const panelY = height * 0.34;
      ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
      ctx.lineWidth = Math.max(1, width / 1500);
      ctx.beginPath();
      ctx.roundRect(panelX, panelY, panelWidth, panelHeight, Math.max(10, width / 100));
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
      for (let line = 0; line < 4; line += 1) {
        ctx.fillRect(panelX + panelWidth * 0.1, panelY + panelHeight * (0.2 + line * 0.13), panelWidth * (0.5 + (line % 2) * 0.2), Math.max(2, height / 420));
      }
    }

    function animate(timestamp) {
      animationFrame = 0;
      if (!visible || document.hidden || prefersReduced()) return;
      drawFrame(timestamp);
      animationFrame = requestAnimationFrame(animate);
    }

    function updateDimming() {
      const bounds = section.getBoundingClientRect();
      const sectionCenter = bounds.top + bounds.height / 2;
      const maxDistance = Math.max(1, (window.innerHeight + bounds.height) / 2);
      const distance = clamp(Math.abs(sectionCenter - window.innerHeight / 2) / maxDistance, 0, 1);
      section.style.setProperty("--film-dim", (0.08 + distance * 0.37).toFixed(3));
    }

    function setVisible(nextVisible) {
      visible = nextVisible;
      if (animationFrame) {
        cancelAnimationFrame(animationFrame);
        animationFrame = 0;
      }
      if (!visible || document.hidden) {
        video.pause();
        return;
      }
      if (prefersReduced()) drawFrame(0);
      else animationFrame = requestAnimationFrame(animate);
      video.play().then(() => {
        section.dataset.videoReady = "true";
      }).catch((error) => {
        if (error.name !== "AbortError") {
          console.warn("[interactions] cinematic banner playback failed", error);
        }
      });
    }

    resizeCanvas();
    try {
      if (typeof canvas.captureStream === "function") {
        video.muted = true;
        video.srcObject = canvas.captureStream(24);
        streamReady = true;
      }
    } catch (error) {
      console.warn("[interactions] cinematic canvas stream unavailable", error);
    }
    if (!streamReady) video.hidden = true;

    const observer = new IntersectionObserver(
      (entries) => setVisible(entries[0]?.isIntersecting ?? false),
      { threshold: 0.05 },
    );
    observer.observe(section);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) setVisible(false);
      else if (section.getBoundingClientRect().bottom > 0 && section.getBoundingClientRect().top < window.innerHeight) setVisible(true);
    });
    window.addEventListener("resize", resizeCanvas, { passive: true });
    window.addEventListener("scroll", rafPassive(updateDimming), { passive: true });
    updateDimming();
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

  function initCaseStudyGallery() {
    const root = document.querySelector("[data-case-gallery]");
    const track = root?.querySelector("[data-case-gallery-track]");
    if (!root || !track) return;

    const cards = Array.from(track.children);
    const previous = root.querySelector("[data-case-gallery-prev]");
    const next = root.querySelector("[data-case-gallery-next]");

    function updateControls() {
      const maxScroll = track.scrollWidth - track.clientWidth;
      if (previous) previous.disabled = track.scrollLeft <= 1;
      if (next) next.disabled = track.scrollLeft >= maxScroll - 1;
    }

    function moveTrack(direction) {
      const card = cards[0];
      if (!card) return;
      const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      const distance = direction * (card.getBoundingClientRect().width + gap);
      if (prefersReduced()) track.scrollLeft += distance;
      else track.scrollBy({ left: distance, behavior: "smooth" });
    }

    previous?.addEventListener("click", () => moveTrack(-1));
    next?.addEventListener("click", () => moveTrack(1));
    track.addEventListener("scroll", rafPassive(updateControls), { passive: true });
    window.addEventListener("resize", updateControls, { passive: true });

    updateControls();
  }

  function initCaseStudyRoute() {
    const page = document.querySelector("[data-case-study-page]");
    if (!page) return;

    const studies = {
      "interface-study": {
        name: "Interface study",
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
      "operations-study": {
        name: "Operations study",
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
      },
      "brand-identity-study": {
        name: "Brand identity study",
        title: "A distinctive identity, made to travel across formats.",
        summary: "A client identity system for Brand identity study, bringing a clear wordmark, editorial typography, and a flexible visual language together across digital and print touchpoints.",
        before: "Disconnected marks · inconsistent type · one-off assets",
        after: "Distinctive wordmark · shared type system · adaptable assets",
        screen: "Identity · Brand applications",
        comparison: "Give one identity room to work everywhere.",
        comparisonCopy: "A recognizable core identity carries clearly from digital surfaces to editorial and print applications.",
        score: [76, 35],
        systems: [
          ["Identity", "A confident wordmark gives the identity a clear and consistent starting point.", "The Brand identity study identity is built from a distinctive mark, considered typography, and flexible brand assets."],
          ["Typography", "Editorial type gives campaign and project stories a consistent voice.", "A practical type hierarchy adapts to both large-format headlines and compact supporting details."],
          ["Applications", "Digital, editorial, and print touchpoints share the same visual language.", "Reusable brand rules help the identity stay consistent across formats without flattening each application."]
        ]
      }
    };
    const slug = new URLSearchParams(window.location.search)
      .get("project")
      ?.toLowerCase();
    const project = studies[slug] || studies.interface-study;
    page.dataset.project = slug && studies[slug] ? slug : "interface-study";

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
    setText("[data-case-gallery-caption]", `${project.screen} / Motion preview`);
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
      const next = studies[nextSlug];
      nextProject.href = `case-study.html?project=${nextSlug}`;
      const nextName = nextProject.querySelector("[data-next-project-name]");
      const nextDescription = nextProject.querySelector("[data-next-project-description]");
      const nextMark = nextProject.querySelector("[data-next-project-mark]");
      if (nextName) nextName.textContent = next.name;
      if (nextDescription) nextDescription.textContent = next.summary;
      if (nextMark) nextMark.textContent = next.name.slice(0, 1);
      nextProject.setAttribute("aria-label", `Next project: ${next.name}`);
    }

    document.title = `${project.name} — Case Study — Rikza Studio`;
    const description = document.querySelector('meta[name="description"]');
    if (description)
      description.setAttribute("content", `${project.name} — ${project.summary}`);
  }

  /* ---------- BOOT ---------- */
  function boot() {
    [
      initCaseStudyRoute,
      initCaseStudyGallery,
      initCoupledShelves,
      initCategoryPill,
      initServiceIntent,
      initDotCapsule,
      initHighlightsGallery,
      initHomeProductStage,
      initHeroStage,
      initSecondaryNavReveal,
      initShelfControls,
      initSelectedWorkCarousel,
      initExclusiveAccordion,
      initDetailModal,
      initLabsPlayground,
      initValueProof,
      initBenchmark,
      initStickyCompare,
      initConfigurator,
      initCinematicBanner,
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
