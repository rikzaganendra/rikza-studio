/* ============================================================
   STUDIO RIKZA — forms.js
   Contact intake validation: progressive, accessible,
   debounced, zero dependency, reduced-motion aware.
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
    if (errEl) {
      errEl.textContent = message || "";
    }
    if (field) {
      field.setAttribute("aria-invalid", message ? "true" : "false");
    }
  }

  function hasRequiredRadio(root, name) {
    const group = root.querySelectorAll('input[name="' + name + '"]');
    return Array.from(group).some(function (r) {
      return r.checked;
    });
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

  function updateSummary(form) {
    const summaryEl = document.getElementById("intakeSummary");
    if (!summaryEl) return;
    const parts = buildSummary(form);
    summaryEl.textContent =
      parts.length > 0
        ? parts.join(" · ")
        : "Complete the fields above to send your brief.";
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

    ["service", "timeline", "investment"].forEach(function (name) {
      if (!hasRequiredRadio(form, name)) valid = false;
    });

    ["name", "email", "brief"].forEach(function (n) {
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

  function resetForm(form, fields) {
    form.reset();
    fields.forEach(function (f) {
      f.setAttribute("aria-invalid", "false");
      const errEl = getErrorEl(f);
      if (errEl) errEl.textContent = "";
    });
    form.querySelectorAll('input[type="radio"]').forEach(function (r) {
      r.removeAttribute("aria-invalid");
    });
    updateSummary(form);
  }

  function focusFirstInvalid(form) {
    const firstInvalidRadio = ["service", "timeline", "investment"].find(
      function (n) {
        return !hasRequiredRadio(form, n);
      },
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

  function initIntakeForm() {
    const form = document.getElementById("intakeForm");
    if (!form) return;

    const fields = ["name", "email", "brief"]
      .map(function (n) {
        return form.querySelector('[name="' + n + '"]');
      })
      .filter(Boolean);

    const debouncedValidate = debounce(function (field) {
      validateField(field);
    }, DEBOUNCE_MS);

    fields.forEach(function (field) {
      field.addEventListener("input", function () {
        debouncedValidate(field);
        updateSummary(form);
        hideSuccess();
      });
      field.addEventListener("blur", function () {
        validateField(field);
      });
    });

    form.querySelectorAll('input[type="radio"]').forEach(function (radio) {
      radio.addEventListener("change", function () {
        updateSummary(form);
        hideSuccess();
      });
    });

    /* Initial summary */
    updateSummary(form);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      const valid = validateForm(form);

      if (!valid) {
        hideSuccess();
        focusFirstInvalid(form);
        return;
      }

      /* Static site — record locally and confirm */
      showSuccess(form);
      resetForm(form, fields);
    });
  }

  function boot() {
    try {
      initIntakeForm();
    } catch (e) {
      console.warn("[forms] intake init", e);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
