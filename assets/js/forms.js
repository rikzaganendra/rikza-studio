/* ============================================================
   Rikza Studio — forms.js (refactored)
   - Auto-populates intake from services and Labs URL params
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
      labs: "Studio Labs product",
    },
    timeline: {
      now: "Now",
      month: "This month",
      quarter: "This quarter",
      explore: "Just exploring",
    },
    investment: {
      "2.5-6": "$2.5k – $6k",
      "6-12": "$6k – $12k",
      "12-25": "$12k – $25k",
      "25+": "$25k+",
    },
  };
  const PRODUCT_LABELS = {
    "native-ui-starter": "Native UI Starter",
    "editorial-commerce": "Editorial Commerce",
    "product-dashboard-kit": "Product Dashboard Kit",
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
    const product = form.querySelector('[name="product"]')?.value;
    const license = form.querySelector('[name="license"]')?.value;
    if (
      product &&
      Object.prototype.hasOwnProperty.call(PRODUCT_LABELS, product)
    ) {
      parts.push(PRODUCT_LABELS[product]);
      if (license) parts.push(`${license} license`);
    }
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
    const context = extra ?? form.dataset.preloadedContext ?? "";
    summaryEl.textContent = context ? context + " · " + base : base;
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
      successEl.hidden = false;
      successEl.setAttribute("aria-live", "polite");
    }
    const summaryEl = document.getElementById("intakeSummary");
    if (summaryEl) {
      const parts = buildSummary(form);
      summaryEl.textContent = [
        "Brief recorded",
        form.dataset.preloadedContext,
        parts.join(" · "),
        "we will reply in two business days",
      ]
        .filter(Boolean)
        .join(" · ");
    }
  }
  function hideSuccess() {
    const successEl = document.getElementById("intakeSuccess");
    if (successEl) successEl.hidden = true;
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
    const base = params.get("base");
    const addons = (params.get("addons") || "")
      .split(",")
      .filter(Boolean);
    const total = params.get("total");
    const estimateTimeline = params.get("timeline");
    const product = params.get("product");
    const productLabel =
      product && Object.prototype.hasOwnProperty.call(PRODUCT_LABELS, product)
        ? PRODUCT_LABELS[product]
        : undefined;
    const license = params.get("license");
    if (productLabel) {
      const labsService = form.querySelector(
        'input[name="service"][value="labs"]',
      );
      const productField = form.querySelector('[name="product"]');
      const licenseField = form.querySelector('[name="license"]');
      if (labsService) labsService.checked = true;
      if (productField) productField.value = product;
      if (licenseField && (license === "personal" || license === "studio")) {
        licenseField.value = license === "studio" ? "Studio" : "Personal";
      }
    }
    if (!tier && !total && !productLabel && !addons.length) return;

    const context = [];
    if (tier) {
      const tierMap = { sprint: "brand", full: "full", partner: "interface" };
      const mapped = tierMap[tier] || tier;
      const radio = form.querySelector(
        'input[name="service"][value="' + mapped + '"]',
      );
      if (radio) radio.checked = true;
      const display =
        {
          sprint: "Brand & Landing Page Launch",
          full: "Custom Web & Frontend Build",
          partner: "Design System & UI Kit",
        }[tier] || tier;
      context.push("From services · " + display);
    }
    if (base) context.push("Base " + base);
    const addonLabels = {
      motion: "Custom motion",
      docs: "Design system documentation",
      cms: "CMS / backend integration",
    };
    const selectedAddons = addons
      .map((value) => addonLabels[value])
      .filter(Boolean);
    if (selectedAddons.length) context.push("Add-ons: " + selectedAddons.join(", "));
    if (estimateTimeline) context.push("Estimated timeline " + estimateTimeline);
    if (total) {
      context.push("Estimated total " + total);
    }
    /* Update summary with the pre-filled context */
    form.dataset.preloadedContext = context.join(" · ");
    updateSummary(form);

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

    /* Auto-populate from services estimates or Labs product links */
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
    });
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", initIntakeForm);
  else initIntakeForm();
})();
