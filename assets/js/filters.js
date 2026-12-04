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

  /* ============================================================
     WORK ARCHIVE HASH SYNC (additive enhancement)
     Syncs the category pill's active tab with the URL hash so
     `work.html#interface` deep-links the correct filter state.
     Safe no-op unless `[data-work-archive]` markup exists.
     ============================================================ */
  function initArchiveHashSync() {
    const arch = document.querySelector("[data-work-archive]");
    if (!arch) return;

    const tabs = Array.from(arch.querySelectorAll("[data-cat-tab]"));
    if (!tabs.length) return;

    function syncFromHash() {
      const hash = (window.location.hash || "").replace("#", "").trim();
      if (!hash) return;
      const tab = tabs.find(function (t) {
        const val = t.getAttribute("data-cat-tab-value");
        if (val) return val === hash;
        return false;
      });
      if (tab) tab.click();
    }

    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        const val = tab.getAttribute("data-cat-tab-value");
        if (!val) return;
        try {
          const url = new URL(window.location.href);
          url.hash = val;
          window.history.replaceState({}, "", url.toString());
        } catch (e) {
          /* ignore */
        }
      });
    });

    window.addEventListener("hashchange", syncFromHash, { passive: true });
    syncFromHash();
  }

  /* ============================================================
     BOOT
     ============================================================ */
  function boot() {
    document.querySelectorAll("[data-filters]").forEach(function (root) {
      try {
        initFilterRoot(root);
      } catch (e) {
        console.warn("[filters] root init", e);
      }
    });

    try {
      initArchiveHashSync();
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
