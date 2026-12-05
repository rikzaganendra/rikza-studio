/* ============================================================
   STUDIO RIKZA — navigation.js (refactored)
   - Shared single flyout container with two panels
   - 150ms hover-intent for initial open
   - 0ms instant swap when already open
   - 180ms close delay when leaving triggers + flyout
   - Full-page backdrop blur
   - Auto-close on scroll (>20px)
   - Escape closes
   ============================================================ */

(function () {
  "use strict";

  const nav = document.querySelector("[data-nav]");
  if (!nav) return;

  const navInner = nav.querySelector("[data-nav-inner]");
  const flyout = document.querySelector("[data-nav-flyout]");
  const panels = flyout
    ? Array.from(flyout.querySelectorAll("[data-nav-panel]"))
    : [];
  const backdrop = document.querySelector("[data-nav-backdrop]");
  const triggers = Array.from(nav.querySelectorAll("[data-nav-trigger]"));
  if (flyout) {
    flyout.querySelectorAll(".nav-flyout__list").forEach(function (list) {
      Array.from(list.children).forEach(function (item, index) {
        item.style.setProperty("--flyout-delay", index * 28 + "ms");
      });
    });
  }

  const HOVER_INTENT_MS = 150;
  const CLOSE_DELAY_MS = 180;
  const SCROLL_CLOSE_PX = 20;
  const MOBILE_MQ = window.matchMedia("(min-width: 900px)");

  function initPageSubnav() {
    const main = document.querySelector("main");
    const hero = main?.querySelector(":scope > section");
    if (!main || !hero || main.querySelector(".page-subnav")) return;

    document.querySelector(".subnav-local")?.remove();

    const pageNames = {
      "index.html": "Studio Rikza",
      "work.html": "Work",
      "case-study.html": "Vektoris",
      "services.html": "Capabilities",
      "about.html": "Studio",
      "labs.html": "Labs",
      "careers.html": "Careers",
      "contact.html": "Contact",
      "404.html": "Studio Rikza",
    };
    const projectNames = {
      vektoris: "Vektoris",
      "kinetik-labs": "Kinetik Labs",
      monolith: "Monolith",
      aurelia: "Aurelia",
      northgrid: "Northgrid",
      "solace-pay": "Solace Pay",
      arcform: "Arcform",
      "helio-cloud": "Helio Cloud",
      stratos: "Stratos",
      "lumina-bio": "Lumina Bio",
      nexusgrid: "NexusGrid",
      veridian: "Veridian",
      "coda-core": "Coda Core",
      altera: "Altera",
      quantix: "Quantix",
      "onda-studio": "Onda Studio",
    };
    const file = window.location.pathname.split("/").pop() || "index.html";
    const project = new URLSearchParams(window.location.search).get("project");
    const title =
      file === "case-study.html" && project
        ? projectNames[project.toLowerCase()] || "Vektoris"
        : pageNames[file] || "Studio Rikza";

    const subnav = document.createElement("div");
    subnav.className = "page-subnav";
    subnav.innerHTML =
      '<div class="page-subnav__inner"><span class="page-subnav__title"></span><a class="page-subnav__cta" href="contact.html">Start a project</a></div>';
    subnav.querySelector(".page-subnav__title").textContent = title;
    hero.after(subnav);

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        ([entry]) => subnav.classList.toggle("is-visible", !entry.isIntersecting),
        { threshold: 0 },
      );
      observer.observe(hero);
    } else {
      window.addEventListener(
        "scroll",
        () => subnav.classList.toggle("is-visible", window.scrollY > hero.offsetHeight),
        { passive: true },
      );
    }
  }
  initPageSubnav();

  let openTimer = null;
  let closeTimer = null;
  let overBar = false;
  let overFlyout = false;
  const state = {
    open: false,
    panel: null,
    scrollYAtOpen: 0,
  };

  /* ---------- Panel control ---------- */
  function showPanel(panelId) {
    panels.forEach(function (p) {
      p.hidden = p.getAttribute("data-nav-panel") !== panelId;
    });
  }

  function measureActivePanel() {
    const active = panels.find(function (p) {
      return !p.hidden;
    });
    return active ? active.offsetHeight : 0;
  }

  function setFlyoutHeight() {
    if (!flyout) return;
    flyout.style.height = measureActivePanel() + "px";
  }

  function openPanel(panelId) {
    if (!flyout) return;
    clearTimeout(closeTimer);
    clearTimeout(openTimer);

    const wasOpen = state.open;

    if (!wasOpen) {
      showPanel(panelId);
      flyout.style.height = "0px";
      flyout.setAttribute("data-open", "true");
      /* Force reflow so the height transition runs from 0 */
      void flyout.offsetHeight;
      setFlyoutHeight();
      if (backdrop) backdrop.classList.add("is-visible");
      state.open = true;
      state.panel = panelId;
      state.scrollYAtOpen = window.scrollY;
    } else if (state.panel !== panelId) {
      /* Instant swap — hide old, show new, animate height only */
      showPanel(panelId);
      setFlyoutHeight();
      state.panel = panelId;
    }

    triggers.forEach(function (t) {
      const id = t.getAttribute("data-nav-trigger");
      t.setAttribute("aria-expanded", id === state.panel ? "true" : "false");
    });
  }

  function closeFlyout() {
    if (!flyout) return;
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    if (!state.open) return;
    flyout.style.height = "0px";
    flyout.setAttribute("data-open", "false");
    if (backdrop) backdrop.classList.remove("is-visible");
    state.open = false;
    state.panel = null;
    triggers.forEach(function (t) {
      t.setAttribute("aria-expanded", "false");
    });
  }

  function scheduleClose() {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(function () {
      if (!overBar && !overFlyout) closeFlyout();
    }, CLOSE_DELAY_MS);
  }

  /* ---------- Trigger listeners ---------- */
  triggers.forEach(function (trigger) {
    const panelId = trigger.getAttribute("data-nav-trigger");

    trigger.addEventListener("pointerenter", function () {
      if (!MOBILE_MQ.matches) return;
      clearTimeout(closeTimer);
      if (state.open) {
        /* Instant swap when already open */
        openPanel(panelId);
      } else {
        /* Respect hover intent */
        clearTimeout(openTimer);
        openTimer = setTimeout(function () {
          openPanel(panelId);
        }, HOVER_INTENT_MS);
      }
    });

    trigger.addEventListener("focus", function () {
      if (!MOBILE_MQ.matches) return;
      openPanel(panelId);
    });

    trigger.addEventListener("click", function (e) {
      e.preventDefault();
      if (!MOBILE_MQ.matches) return;
      if (state.open && state.panel === panelId) closeFlyout();
      else openPanel(panelId);
    });
  });

  /* ---------- Bar / flyout hover tracking ---------- */
  if (navInner) {
    navInner.addEventListener("pointerenter", function () {
      overBar = true;
      clearTimeout(closeTimer);
    });
    navInner.addEventListener("pointerleave", function () {
      overBar = false;
      if (state.open) scheduleClose();
    });
  }
  if (flyout) {
    flyout.addEventListener("pointerenter", function () {
      overFlyout = true;
      clearTimeout(closeTimer);
    });
    flyout.addEventListener("pointerleave", function () {
      overFlyout = false;
      if (state.open) scheduleClose();
    });
  }

  /* ---------- Backdrop click closes ---------- */
  if (backdrop) {
    backdrop.addEventListener("click", closeFlyout);
  }

  /* ---------- Escape closes ---------- */
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (state.open) closeFlyout();
    if (navCurtain && navCurtain.getAttribute("data-open") === "true") {
      closeCurtain();
    }
  });

  /* ---------- Flyout scroll behavior ---------- */
  window.addEventListener(
    "scroll",
    function () {
      const currentY = window.scrollY;
      if (
        state.open &&
        Math.abs(currentY - state.scrollYAtOpen) > SCROLL_CLOSE_PX
      ) {
        closeFlyout();
      }

    },
    { passive: true },
  );

  /* ---------- Resize re-measure ---------- */
  window.addEventListener(
    "resize",
    function () {
      if (state.open) setFlyoutHeight();
    },
    { passive: true },
  );

  /* ---------- Scrolled state on nav ---------- */
  let ticking = false;
  window.addEventListener(
    "scroll",
    function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        if (window.scrollY > 8) nav.setAttribute("data-scrolled", "true");
        else nav.removeAttribute("data-scrolled");
        ticking = false;
      });
    },
    { passive: true },
  );

  /* ---------- Mobile curtain ---------- */
  const navToggle = nav.querySelector("[data-nav-toggle]");
  const navCurtain = document.querySelector("[data-nav-curtain]");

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
    navToggle.addEventListener("click", function () {
      const isOpen = navToggle.getAttribute("aria-expanded") === "true";
      if (isOpen) closeCurtain();
      else openCurtain();
    });
  }
  if (navCurtain) {
    navCurtain.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", closeCurtain);
    });
  }
  MOBILE_MQ.addEventListener("change", function (event) {
    if (event.matches) closeCurtain();
    else closeFlyout();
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
      arrow.addEventListener("click", function () {
        track.scrollBy({ left: STEP, behavior: "smooth" });
      });
      track.addEventListener("scroll", updateArrow, { passive: true });
      window.addEventListener("resize", updateArrow, { passive: true });
      updateArrow();
    }
  }
})();
