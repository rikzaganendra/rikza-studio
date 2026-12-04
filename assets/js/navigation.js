/* ============================================================
   STUDIO RIKZA — navigation.js
   Global nav · flyout hover-intent curtain · mobile two-bar
   morph toggle + curtain · chapter strip scroll arrow.
   Vanilla ES6+, no dependencies.
   ============================================================ */

(function () {
  "use strict";

  const navGlobal = document.querySelector("[data-nav-global]");
  if (!navGlobal) return;

  const flyoutTriggers = Array.from(
    document.querySelectorAll("[data-nav-flyout-trigger]"),
  );
  const flyouts = Array.from(document.querySelectorAll("[data-nav-flyout]"));
  const scrim = document.querySelector("[data-nav-scrim]");
  const navToggle = document.querySelector("[data-nav-toggle]");
  const navCurtain = document.querySelector("[data-nav-curtain]");

  const HOVER_INTENT_MS = 160;
  const FLYOUT_LEAVE_MS = 180;
  const DESKTOP_MQ = window.matchMedia("(min-width: 900px)");

  let hoverTimer = null;
  let currentFlyout = null;

  /* ---------- Flyout control ---------- */
  function openFlyout(id) {
    if (currentFlyout === id) return;
    closeAllFlyouts(true);

    const target = document.getElementById(id);
    if (!target) return;

    target.setAttribute("data-open", "true");
    target.removeAttribute("aria-hidden");

    const trigger = flyoutTriggers.find(
      (t) => t.getAttribute("aria-controls") === id,
    );
    if (trigger) trigger.setAttribute("aria-expanded", "true");

    if (scrim) scrim.setAttribute("data-open", "true");

    currentFlyout = id;
  }

  function closeAllFlyouts(immediate) {
    flyouts.forEach((f) => {
      f.setAttribute("data-open", "false");
      f.setAttribute("aria-hidden", "true");
    });
    flyoutTriggers.forEach((t) => t.setAttribute("aria-expanded", "false"));
    if (scrim) scrim.setAttribute("data-open", "false");
    currentFlyout = null;
    if (immediate && hoverTimer) {
      clearTimeout(hoverTimer);
      hoverTimer = null;
    }
  }

  /* ---------- Flyout triggers ---------- */
  flyoutTriggers.forEach((trigger) => {
    const id = trigger.getAttribute("aria-controls");
    if (!id) return;

    trigger.addEventListener("pointerenter", () => {
      if (!DESKTOP_MQ.matches) return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => openFlyout(id), HOVER_INTENT_MS);
    });

    trigger.addEventListener("pointerleave", () => {
      clearTimeout(hoverTimer);
    });

    trigger.addEventListener("click", (event) => {
      event.preventDefault();
      if (!DESKTOP_MQ.matches) {
        window.location.href = trigger.getAttribute("href") || "";
        return;
      }
      if (currentFlyout === id) closeAllFlyouts();
      else openFlyout(id);
    });

    trigger.addEventListener("focus", () => {
      if (!DESKTOP_MQ.matches) return;
      openFlyout(id);
    });
  });

  /* ---------- Keep flyout open while pointer inside it ---------- */
  flyouts.forEach((flyout) => {
    flyout.addEventListener("pointerenter", () => {
      clearTimeout(hoverTimer);
    });
    flyout.addEventListener("pointerleave", () => {
      hoverTimer = setTimeout(() => closeAllFlyouts(), FLYOUT_LEAVE_MS);
    });
  });

  if (scrim) {
    scrim.addEventListener("click", () => closeAllFlyouts());
  }

  /* ---------- Global Escape ---------- */
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (currentFlyout) closeAllFlyouts();
    if (navCurtain && navCurtain.getAttribute("data-open") === "true") {
      closeCurtain();
    }
  });

  /* ---------- Mobile curtain ---------- */
  function openCurtain() {
    if (!navCurtain || !navToggle) return;
    navCurtain.setAttribute("data-open", "true");
    navCurtain.removeAttribute("aria-hidden");
    navToggle.setAttribute("aria-expanded", "true");
    navToggle.setAttribute("aria-label", "Close navigation menu");
    document.body.classList.add("nav-locked");
  }

  function closeCurtain() {
    if (!navCurtain || !navToggle) return;
    navCurtain.setAttribute("data-open", "false");
    navCurtain.setAttribute("aria-hidden", "true");
    navToggle.setAttribute("aria-expanded", "false");
    navToggle.setAttribute("aria-label", "Open navigation menu");
    document.body.classList.remove("nav-locked");
  }

  if (navToggle) {
    navToggle.addEventListener("click", () => {
      const isOpen = navToggle.getAttribute("aria-expanded") === "true";
      if (isOpen) closeCurtain();
      else openCurtain();
    });
  }

  if (navCurtain) {
    navCurtain.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", closeCurtain);
    });
  }

  DESKTOP_MQ.addEventListener("change", (event) => {
    if (event.matches) closeCurtain();
  });

  /* ---------- Chapter strip ---------- */
  const chapterStrip = document.querySelector("[data-chapter-strip]");
  if (chapterStrip) {
    const track = chapterStrip.querySelector(".chapter-strip__inner");
    const arrow = chapterStrip.querySelector(".chapter-strip__arrow");
    const STEP = 220;

    function updateArrow() {
      if (!arrow || !track) return;
      const canScroll = track.scrollWidth > track.clientWidth + 4;
      const atEnd =
        track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
      arrow.disabled = !canScroll || atEnd;
      arrow.style.display = canScroll ? "" : "none";
      if (atEnd) track.classList.add("at-end");
      else track.classList.remove("at-end");
    }

    if (arrow && track) {
      arrow.addEventListener("click", () => {
        track.scrollBy({ left: STEP, behavior: "smooth" });
      });
      track.addEventListener("scroll", updateArrow, { passive: true });
      window.addEventListener("resize", updateArrow, { passive: true });
      updateArrow();
    }
  }

  /* ---------- Scrolled state ---------- */
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      if (window.scrollY > 8) navGlobal.setAttribute("data-scrolled", "true");
      else navGlobal.removeAttribute("data-scrolled");
      ticking = false;
    });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
})();
