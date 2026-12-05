/* ============================================================
   STUDIO RIKZA — filters.js
   Reusable multi-filter engine + URL state persistence.
   Zero dependencies. Debounced input. Graceful no-op when
   [data-filters] is absent from the page.
   ============================================================ */

(function () {
  "use strict";

  const DEBOUNCE_MS = 180;

  function debounce(fn, ms) {
    let timer = null;
    return function () {
      const args = arguments;
      clearTimeout(timer);
      timer = setTimeout(function () {
        fn.apply(null, args);
      }, ms);
    };
  }

  function dispatch(el, name, detail) {
    try {
      el.dispatchEvent(
        new CustomEvent(name, { bubbles: true, detail: detail }),
      );
    } catch (e) {
      /* no-op for older browsers */
    }
  }

  /* ============================================================
     GENERIC FILTER ENGINE
     ============================================================ */
  function initFilterRoot(root) {
    const key = root.getAttribute("data-filter-key") || "filter";
    const input = root.querySelector("[data-filter-input]");
    const chips = Array.from(root.querySelectorAll("[data-filter-chip]"));
    const items = Array.from(root.querySelectorAll("[data-filter-item]"));
    const emptyState = root.querySelector("[data-filter-empty]");
    const countEl = root.querySelector("[data-filter-count]");
    const clearBtn = root.querySelector("[data-filter-clear]");
    if (!items.length) return;

    const state = {
      query: "",
      chips: new Set(),
    };

    /* Restore state from URL ?q=...&<key>=a,b */
    try {
      const params = new URLSearchParams(window.location.search);
      const q = params.get("q") || "";
      const c = params.get(key) || "";
      if (q) {
        state.query = q.toLowerCase();
        if (input) input.value = q;
      }
      if (c) {
        c.split(",")
          .map((v) => v.trim())
          .filter(Boolean)
          .forEach((v) => state.chips.add(v));
      }
    } catch (e) {
      /* URLSearchParams unavailable */
    }

    /* Apply chip state to DOM buttons */
    chips.forEach(function (chip) {
      const val = chip.getAttribute("data-filter-chip-value");
      if (state.chips.has(val)) {
        chip.classList.add("is-active");
        chip.setAttribute("aria-pressed", "true");
      } else {
        chip.setAttribute("aria-pressed", "false");
      }
    });

    function tokenize(tags) {
      return tags
        .toLowerCase()
        .split(/[\s,]+/)
        .filter(Boolean);
    }

    function apply(commitUrl) {
      const query = state.query.trim();
      let visibleCount = 0;

      items.forEach(function (item) {
        const tagsRaw = item.getAttribute("data-filter-tags") || "";
        const tags = tokenize(tagsRaw);
        const text = (item.textContent || "").toLowerCase();

        const matchesQuery =
          !query || text.indexOf(query) !== -1 || tagsRaw.indexOf(query) !== -1;

        const matchesChips =
          state.chips.size === 0 ||
          Array.from(state.chips).every(function (c) {
            return tags.indexOf(c) !== -1;
          });

        const visible = matchesQuery && matchesChips;
        item.hidden = !visible;
        item.setAttribute("aria-hidden", visible ? "false" : "true");
        if (visible) visibleCount++;
      });

      if (emptyState) {
        emptyState.hidden = visibleCount > 0;
      }
      if (countEl) {
        countEl.textContent = visibleCount + " / " + items.length + " results";
      }

      if (commitUrl) {
        try {
          const url = new URL(window.location.href);
          if (query) url.searchParams.set("q", query);
          else url.searchParams.delete("q");
          if (state.chips.size > 0) {
            url.searchParams.set(key, Array.from(state.chips).join(","));
          } else {
            url.searchParams.delete(key);
          }
          window.history.replaceState({}, "", url.toString());
        } catch (e) {
          /* ignore */
        }
      }

      dispatch(root, "rikza:filterchange", {
        key: key,
        query: query,
        chips: Array.from(state.chips),
        visible: visibleCount,
        total: items.length,
      });
    }

    if (input) {
      input.addEventListener(
        "input",
        debounce(function () {
          state.query = input.value.toLowerCase();
          apply(true);
        }, DEBOUNCE_MS),
      );
    }

    chips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        const val = chip.getAttribute("data-filter-chip-value");
        const isActive = chip.getAttribute("aria-pressed") === "true";
        if (isActive) {
          state.chips.delete(val);
          chip.classList.remove("is-active");
          chip.setAttribute("aria-pressed", "false");
        } else {
          state.chips.add(val);
          chip.classList.add("is-active");
          chip.setAttribute("aria-pressed", "true");
        }
        apply(true);
      });
    });

    if (clearBtn) {
      clearBtn.addEventListener("click", function () {
        state.query = "";
        state.chips.clear();
        if (input) input.value = "";
        chips.forEach(function (c) {
          c.classList.remove("is-active");
          c.setAttribute("aria-pressed", "false");
        });
        apply(true);
      });
    }

    apply(false);
  }

  function initProjectFilter(root) {
    const buttons = Array.from(
      root.querySelectorAll("[data-project-filter-value]"),
    );
    const cards = Array.from(root.querySelectorAll("[data-project-card]"));
    const count = root.querySelector("[data-project-count]");
    const thumb = root.querySelector("[data-project-filter-thumb]");
    if (!buttons.length || !cards.length) return;

    const uiSystemProjects = new Set([
      "lumina-bio",
      "veridian",
      "monolith",
      "helio-cloud",
      "coda-core",
    ]);
    cards.forEach((card) => {
      const visual = card.querySelector("[data-project-visual]");
      const projectId = visual?.getAttribute("data-project-visual");
      const kind = card.dataset.projectKind
        || (uiSystemProjects.has(projectId) ? "ui-systems" : "studio-concepts");
      card.dataset.projectCategories = kind;
      const label = card.querySelector(".project-card__category");
      if (label && !card.dataset.projectKind) {
        label.textContent = kind === "ui-systems" ? "UI system study" : "Studio concept";
      }
    });

    const requestedCategory = new URLSearchParams(window.location.search)
      .get("category")
      ?.toLowerCase();
    const categoryAliases = {
      interface: "studio-concepts",
      brand: "studio-concepts",
      "design-systems": "ui-systems",
    };
    const requested = categoryAliases[requestedCategory] || requestedCategory;
    const initialValue = buttons.some(
      (button) =>
        button.getAttribute("data-project-filter-value") === requested,
    )
      ? requested
      : "all";

    function select(value, updateUrl) {
      buttons.forEach((button) => {
        const active =
          button.getAttribute("data-project-filter-value") === value;
        button.setAttribute("aria-selected", active ? "true" : "false");
        button.classList.toggle("is-active", active);
        button.tabIndex = active ? 0 : -1;
      });
      const activeButton = buttons.find(
        (button) =>
          button.getAttribute("data-project-filter-value") === value,
      );
      if (thumb && activeButton) {
        thumb.style.width = `${activeButton.offsetWidth}px`;
        thumb.style.height = `${activeButton.offsetHeight}px`;
        thumb.style.transform = `translate(${activeButton.offsetLeft - 4}px, ${activeButton.offsetTop - 4}px)`;
      }

      let visible = 0;
      cards.forEach((card) => {
        const categories = (
          card.getAttribute("data-project-categories") || ""
        ).split(",");
        const show = value === "all" || categories.includes(value);
        card.hidden = !show;
        if (show) visible += 1;
      });
      if (count)
        count.textContent = `Showing ${visible} project${visible === 1 ? "" : "s"}`;

      if (updateUrl) {
        const url = new URL(window.location.href);
        if (value === "all") url.searchParams.delete("category");
        else url.searchParams.set("category", value);
        window.history.replaceState(null, "", url);
      }
    }

    buttons.forEach((button, index) => {
      button.addEventListener("click", () => {
        select(button.getAttribute("data-project-filter-value") || "all", true);
      });
      button.addEventListener("keydown", (event) => {
        let nextIndex = index;
        if (event.key === "ArrowRight") nextIndex = (index + 1) % buttons.length;
        else if (event.key === "ArrowLeft")
          nextIndex = (index - 1 + buttons.length) % buttons.length;
        else if (event.key === "Home") nextIndex = 0;
        else if (event.key === "End") nextIndex = buttons.length - 1;
        else return;
        event.preventDefault();
        buttons[nextIndex].focus();
        select(
          buttons[nextIndex].getAttribute("data-project-filter-value") || "all",
          true,
        );
      });
    });

    window.addEventListener("resize", () => {
      const active = buttons.find(
        (button) => button.getAttribute("aria-selected") === "true",
      );
      if (!thumb || !active) return;
      thumb.style.width = `${active.offsetWidth}px`;
      thumb.style.height = `${active.offsetHeight}px`;
      thumb.style.transform = `translate(${active.offsetLeft - 4}px, ${active.offsetTop - 4}px)`;
    }, { passive: true });

    select(initialValue, false);
  }

  /* ============================================================
     ARCHIVE LOCATION SYNC
     Restores category/pillar tabs from query parameters and keeps
     existing hash-based links working.
     ============================================================ */
  function initArchiveLocationSync() {
    const arch =
      document.querySelector("[data-work-archive]") ||
      document.querySelector("[data-cat-bar]");
    if (!arch) return;

    const tabs = Array.from(arch.querySelectorAll("[data-cat-tab]"));
    if (!tabs.length) return;
    let syncingLocation = false;

    function tabValue(tab) {
      const explicitValue = tab.getAttribute("data-cat-tab-value");
      if (explicitValue) return explicitValue.toLowerCase();
      const controls = tab.getAttribute("aria-controls") || "";
      if (controls.startsWith("cat-grid-"))
        return controls.slice("cat-grid-".length).toLowerCase();
      return (tab.textContent || "").trim().toLowerCase().replace(/\s+/g, "-");
    }

    function syncFromLocation() {
      const params = new URLSearchParams(window.location.search);
      const value =
        params.get("category") ||
        params.get("pillar") ||
        (window.location.hash || "").replace("#", "").trim();
      if (!value) return;
      const tab = tabs.find(function (item) {
        return tabValue(item) === value.toLowerCase();
      });
      if (tab) {
        syncingLocation = true;
        tab.click();
        syncingLocation = false;
      }
    }

    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        if (syncingLocation) return;
        const val = tabValue(tab);
        try {
          const url = new URL(window.location.href);
          url.hash = val;
          window.history.replaceState({}, "", url.toString());
        } catch (e) {
          /* ignore */
        }
      });
    });

    window.addEventListener("hashchange", syncFromLocation, { passive: true });
    window.addEventListener("popstate", syncFromLocation);
    syncFromLocation();
  }

  /* ============================================================
     BOOT
     ============================================================ */
  function boot() {
    document.querySelectorAll("[data-project-filter]").forEach((root) => {
      try {
        initProjectFilter(root);
      } catch (error) {
        console.warn("[filters] project archive initialization failed", error);
      }
    });

    document.querySelectorAll("[data-filters]").forEach(function (root) {
      try {
        initFilterRoot(root);
      } catch (e) {
        console.warn("[filters] root init", e);
      }
    });

    try {
      initArchiveLocationSync();
    } catch (e) {
      console.warn("[filters] archive hash sync", e);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
