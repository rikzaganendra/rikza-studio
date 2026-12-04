/* ============================================================
   STUDIO RIKZA — forms.js (refactored)
   - Auto-populates intake from URL params (tier, total)
   - Existing validation preserved
   ============================================================ */

(function () {
  "use strict";

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const MIN_BRIEF = 24;
  const DEBOUNCE_MS = 220;

  const LABELS = {
    service: {
      interface: "Interface design",
      brand: "Brand identity",
      frontend: "Frontend engineering",
      full: "Full product surface",
    },
    timeline: {
      now: "Now",
      month: "This month",
      quarter: "This quarter",
      explore: "Just exploring",
    },
    investment: {
      "20-40": "$20k – $40k",
      "40-80": "$40k – $80k",
      "80-150": "$80k – $150k",
      "150+": "$150k+",
    },
  };

  function debounce(fn, ms) {
    let t = null;
    return function () {
      const args = arguments;
      clearTimeout(t);
      t = setTimeout(function () {
        fn.apply(null, args);
      }, ms);
    };
  }

  function getErrorEl(field) {
    if (!field || !field.id) return null;
    return document.getElementById(field.id + "-error");
  }
  function setError(field, message) {
    const errEl = getErrorEl(field);
    if (errEl) errEl.textContent = message || "";
    if (field) field.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function hasRequiredRadio(root, name) {
    return Array.from(root.querySelectorAll('input[name="' + name + '"]')).some(
      (r) => r.checked,
    );
  }

  function buildSummary(form) {
    const parts = [];
    const service = form.querySelector('input[name="service"]:checked');
    const timeline = form.querySelector('input[name="timeline"]:checked');
    const investment = form.querySelector('input[name="investment"]:checked');
    if (service) parts.push(LABELS.service[service.value] || service.value);
    if (timeline) parts.push(LABELS.timeline[timeline.value] || timeline.value);
    if (investment)
      parts.push(LABELS.investment[investment.value] || investment.value);
    return parts;
  }

  function updateSummary(form, extra) {
    const summaryEl = document.getElementById("intakeSummary");
    if (!summaryEl) return;
    const parts = buildSummary(form);
    const base =
      parts.length > 0
        ? parts.join(" · ")
        : "Complete the fields above to send your brief.";
    summaryEl.textContent = extra ? extra + " · " + base : base;
  }

  function validateField(field) {
    if (!field) return true;
    const name = field.name;
    const value = (field.value || "").trim();
    if (name === "name") {
      if (!value) {
        setError(field, "Please enter your name.");
        return false;
      }
      setError(field, "");
      return true;
    }
    if (name === "email") {
      if (!value) {
        setError(field, "Please enter your email.");
        return false;
      }
      if (!EMAIL_RE.test(value)) {
        setError(field, "That email does not look right.");
        return false;
      }
      setError(field, "");
      return true;
    }
    if (name === "brief") {
      if (!value) {
        setError(field, "");
        return true;
      }
      if (value.length < MIN_BRIEF) {
        setError(field, "A couple more sentences would help us.");
        return false;
      }
      setError(field, "");
      return true;
    }
    return true;
  }

  function validateForm(form) {
    let valid = true;
    ["service", "timeline", "investment"].forEach((name) => {
      if (!hasRequiredRadio(form, name)) valid = false;
    });
    ["name", "email", "brief"].forEach((n) => {
      const field = form.querySelector('[name="' + n + '"]');
      if (!validateField(field)) valid = false;
    });
    return valid;
  }

  function showSuccess(form) {
    const successEl = document.getElementById("intakeSuccess");
    if (successEl) {
      successEl.style.display = "block";
      successEl.setAttribute("aria-live", "polite");
    }
    const summaryEl = document.getElementById("intakeSummary");
    if (summaryEl) {
      const parts = buildSummary(form);
      summaryEl.textContent =
        "Brief recorded · " +
        parts.join(" · ") +
        " — we will reply in two business days.";
    }
  }
  function hideSuccess() {
    const successEl = document.getElementById("intakeSuccess");
    if (successEl) successEl.style.display = "none";
  }

  function focusFirstInvalid(form) {
    const firstInvalidRadio = ["service", "timeline", "investment"].find(
      (n) => !hasRequiredRadio(form, n),
    );
    if (firstInvalidRadio) {
      const radio = form.querySelector(
        'input[name="' + firstInvalidRadio + '"]',
      );
      if (radio) {
        radio.focus();
        return;
      }
    }
    const firstInvalidField = Array.from(
      form.querySelectorAll('[aria-invalid="true"]'),
    )[0];
    if (firstInvalidField) firstInvalidField.focus();
  }

  /* ---------- URL param auto-population ---------- */
  function populateFromURL(form) {
    const params = new URLSearchParams(window.location.search);
    const tier = params.get("tier");
    const total = params.get("total");
    if (!tier && !total) return;

    let extra = "";
    if (tier) {
      const tierMap = { sprint: "interface", full: "full", partner: "full" };
      const mapped = tierMap[tier] || tier;
      const radio = form.querySelector(
        'input[name="service"][value="' + mapped + '"]',
      );
      if (radio) radio.checked = true;
      const display =
        {
          sprint: "Design Sprint",
          full: "Full Studio Build",
          partner: "Dedicated Partner",
        }[tier] || tier;
      extra = "From services · " + display;
    }
    if (total) {
      extra = extra ? extra + " · ~" + total : "Estimated ~" + total;
    }

    /* Update summary with the pre-filled context */
    updateSummary(form, extra);

    /* Also update visible summary text in the footer of the form */
    if (!document.getElementById("intakeSummary")) return;
  }

  function initIntakeForm() {
    const form = document.getElementById("intakeForm");
    if (!form) return;

    const fields = ["name", "email", "brief"]
      .map((n) => form.querySelector('[name="' + n + '"]'))
      .filter(Boolean);
    const debouncedValidate = debounce((field) => {
      validateField(field);
    }, DEBOUNCE_MS);

    fields.forEach((field) => {
      field.addEventListener("input", () => {
        debouncedValidate(field);
        updateSummary(form);
        hideSuccess();
      });
      field.addEventListener("blur", () => {
        validateField(field);
      });
    });

    form.querySelectorAll('input[type="radio"]').forEach((radio) => {
      radio.addEventListener("change", () => {
        updateSummary(form);
        hideSuccess();
      });
    });

    /* Auto-populate from services configurator URL params */
    populateFromURL(form);

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const valid = validateForm(form);
      if (!valid) {
        hideSuccess();
        focusFirstInvalid(form);
        return;
      }
      showSuccess(form);
      form.reset();
      fields.forEach((f) => {
        f.setAttribute("aria-invalid", "false");
        const errEl = getErrorEl(f);
        if (errEl) errEl.textContent = "";
      });
      form
        .querySelectorAll('input[type="radio"]')
        .forEach((r) => r.removeAttribute("aria-invalid"));
      updateSummary(form);
    });
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", initIntakeForm);
  else initIntakeForm();
})();
