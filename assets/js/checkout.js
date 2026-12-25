/* =========================================================
   ROT N DIRT — Dynamic Location-Based Checkout Logic
   - Kondisi A: Kota Tegal / Kabupaten Tegal -> COD / Lokal
                + Redirect otomatis ke WhatsApp Admin
   - Kondisi B: Luar Kota Tegal -> JNE / J&T / SiCepat
                + Kalkulasi ongkir real-time + Metode Bayar
                + Simpan ke Database -> Redirect ke Invoice
   ========================================================= */
(function () {
  "use strict";

  var BAG_KEY = "rnd_bag_v1";
  var ORDERS_BACKUP_KEY = "rnd_orders_v1";

  var CONFIG = window.RND_CONFIG || {};
  var PRODUCTS = window.RND_PRODUCTS || [];
  var CITIES = CONFIG.cities || [];
  var COURIERS = CONFIG.couriers || [];
  var PAYMENTS = CONFIG.paymentMethods || [];

  var runtimeWaNumber = String(CONFIG.whatsappNumber || "6281234567890").replace(/\D/g, "");

  var WA_ICON_SVG =
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
      '<path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.77 14.05c-.24.68-1.41 1.3-1.95 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.17-4.94-4.36-.14-.19-1.18-1.57-1.18-2.99 0-1.42.74-2.12 1.01-2.41.27-.29.58-.36.78-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.19-.15.31-.29.48-.14.17-.3.38-.43.51-.14.14-.29.3-.13.58.17.29.75 1.23 1.61 2 .11.1 1.99 1.76 3.45 2.34.29.12.46.1.63-.09.17-.19.73-.85.92-1.14.19-.29.39-.24.65-.14.27.1 1.69.8 1.98.94.29.14.48.22.55.34.07.12.07.7-.17 1.38z"/>' +
    '</svg>';

  function formatRp(num) {
    var n = Math.round(Number(num) || 0);
    return "Rp " + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function findProduct(id) {
    for (var i = 0; i < PRODUCTS.length; i++) {
      if (PRODUCTS[i].id === id) return PRODUCTS[i];
    }
    return null;
  }

  function readBag() {
    try {
      var raw = localStorage.getItem(BAG_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function isTegalArea(cityName) {
    var c = String(cityName || "").trim().toLowerCase();
    return c === "kota tegal" || c === "kabupaten tegal";
  }

  function isInternationalArea(cityName) {
    var c = String(cityName || "").trim().toLowerCase();
    return c.indexOf("international") !== -1 || c.indexOf("luar negeri") !== -1;
  }

  // Sync live WhatsApp number from `.env` via `/api/config`
  function loadServerConfig() {
    fetch("/api/config")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (cfg && cfg.whatsappNumber) {
          runtimeWaNumber = String(cfg.whatsappNumber).replace(/\D/g, "");
        }
      })
      .catch(function () {});
  }

  document.addEventListener("DOMContentLoaded", function () {
    var formEl = document.getElementById("checkout-form");
    var emptyEl = document.getElementById("ck-empty");
    if (!formEl || !emptyEl) return;

    loadServerConfig();

    var state = {
      city: "",
      courierId: COURIERS[0] ? COURIERS[0].id : "",
      paymentId: PAYMENTS[0] ? PAYMENTS[0].id : "",
      submitting: false
    };

    var nameInput = document.getElementById("ck-name");
    var waInput = document.getElementById("ck-whatsapp");
    var cityInput = document.getElementById("ck-city-input");
    var cityHidden = document.getElementById("ck-city-value");
    var cityList = document.getElementById("ck-city-list");
    var cityClear = document.getElementById("ck-city-clear");
    var fieldCountry = document.getElementById("field-country");
    var countryInput = document.getElementById("ck-country");
    var addressInput = document.getElementById("ck-address");
    var notesInput = document.getElementById("ck-notes");

    var waitCityBox = document.getElementById("ship-wait-city");
    var tegalBadge = document.getElementById("tegal-shipping-badge");
    var intlBadge = document.getElementById("intl-shipping-badge");
    var courierWrap = document.getElementById("regular-courier-wrap");
    var courierOptionsEl = document.getElementById("courier-options");
    var paymentCard = document.getElementById("payment-section-card");
    var paymentOptionsEl = document.getElementById("payment-options");

    var summaryCountEl = document.getElementById("summary-count");
    var summaryItemsEl = document.getElementById("ck-summary-items");
    var subtotalEl = document.getElementById("ck-subtotal");
    var shipLabelEl = document.getElementById("ck-shipping-label");
    var shipCostEl = document.getElementById("ck-shipping-cost");
    var grandTotalEl = document.getElementById("ck-grand-total");
    var submitBtn = document.getElementById("ck-submit-btn");
    var submitIcon = document.getElementById("ck-submit-icon");
    var submitText = document.getElementById("ck-submit-text");
    var submitNote = document.getElementById("ck-submit-note");

    function getDetailedItems() {
      var bag = readBag();
      var list = [];
      for (var i = 0; i < bag.length; i++) {
        var p = findProduct(bag[i].id);
        if (!p) continue;
        var qty = Math.max(1, Number(bag[i].qty) || 1);
        list.push({
          id: p.id,
          name: p.name,
          color: p.color,
          size: bag[i].size || "Satu Ukuran",
          qty: qty,
          price: p.price,
          lineTotal: p.price * qty,
          image: p.image
        });
      }
      return list;
    }

    function getSelectedCourier() {
      for (var i = 0; i < COURIERS.length; i++) {
        if (COURIERS[i].id === state.courierId) return COURIERS[i];
      }
      return COURIERS[0] || null;
    }

    function getSelectedPayment() {
      for (var i = 0; i < PAYMENTS.length; i++) {
        if (PAYMENTS[i].id === state.paymentId) return PAYMENTS[i];
      }
      return PAYMENTS[0] || null;
    }

    /* ---------- Render Couriers & Payment Options ---------- */
    function renderCouriers() {
      if (!courierOptionsEl) return;
      courierOptionsEl.innerHTML = COURIERS.map(function (c) {
        var sel = c.id === state.courierId;
        return (
          '<label class="opt-card' + (sel ? ' is-selected' : '') + '">' +
            '<span class="opt-card__left">' +
              '<input type="radio" name="courier" value="' + escapeHtml(c.id) + '"' + (sel ? ' checked' : '') + '>' +
              '<span>' +
                '<span class="opt-card__name" style="display:block;">' + escapeHtml(c.name) + ' (' + escapeHtml(c.eta) + ')</span>' +
                '<span class="opt-card__meta" style="display:block;">Estimasi tiba ' + escapeHtml(c.eta) + ' kerja</span>' +
              '</span>' +
            '</span>' +
            '<span class="opt-card__price">' + formatRp(c.cost) + '</span>' +
          '</label>'
        );
      }).join("");

      courierOptionsEl.querySelectorAll('input[name="courier"]').forEach(function (radio) {
        radio.addEventListener("change", function () {
          state.courierId = radio.value;
          clearFieldError("courier");
          renderCouriers();
          updateLocationModeAndTotals();
        });
      });
    }

    function renderPayments() {
      if (!paymentOptionsEl) return;
      var groups = [];
      PAYMENTS.forEach(function (pm) {
        if (groups.indexOf(pm.group) === -1) groups.push(pm.group);
      });

      paymentOptionsEl.innerHTML = groups.map(function (grp) {
        var items = PAYMENTS.filter(function (pm) { return pm.group === grp; });
        return (
          '<div class="pay-group-label">' + escapeHtml(grp) + '</div>' +
          '<div class="option-grid">' +
            items.map(function (pm) {
              var sel = pm.id === state.paymentId;
              return (
                '<label class="opt-card' + (sel ? ' is-selected' : '') + '">' +
                  '<span class="opt-card__left">' +
                    '<input type="radio" name="payment" value="' + escapeHtml(pm.id) + '"' + (sel ? ' checked' : '') + '>' +
                    '<span>' +
                      '<span class="opt-card__name" style="display:block;">' + escapeHtml(pm.name) + '</span>' +
                      '<span class="opt-card__meta" style="display:block;">' + escapeHtml(pm.desc) + '</span>' +
                    '</span>' +
                  '</span>' +
                '</label>'
              );
            }).join("") +
          '</div>'
        );
      }).join("");

      paymentOptionsEl.querySelectorAll('input[name="payment"]').forEach(function (radio) {
        radio.addEventListener("change", function () {
          state.paymentId = radio.value;
          clearFieldError("payment");
          renderPayments();
        });
      });
    }

    /* ---------- Searchable City Combobox ---------- */
    function renderCityDropdown(query) {
      var q = String(query || "").trim().toLowerCase();
      var matches = CITIES.filter(function (c) {
        if (!q) return true;
        return c.name.toLowerCase().indexOf(q) !== -1 || c.province.toLowerCase().indexOf(q) !== -1;
      });

      var html = matches.map(function (c) {
        var sel = c.name.toLowerCase() === String(state.city || "").toLowerCase();
        return (
          '<li class="city-combo__item' + (sel ? ' is-selected' : '') + '" role="option" data-city-pick="' + escapeHtml(c.name) + '">' +
            '<span>' +
              '<strong>' + escapeHtml(c.name) + '</strong> ' +
              '<span class="city-combo__prov">&middot; ' + escapeHtml(c.province) + '</span>' +
            '</span>' +
            (c.isTegal ? '<span class="city-combo__tag">Area Tegal / COD</span>' : '') +
          '</li>'
        );
      }).join("");

      // Allow custom Indonesian city outside preset list if user types one
      if (q && !matches.some(function (c) { return c.name.toLowerCase() === q; })) {
        var customTitle = query.trim().replace(/\b\w/g, function (ch) { return ch.toUpperCase(); });
        html +=
          '<li class="city-combo__item" role="option" data-city-pick="' + escapeHtml(customTitle) + '">' +
            '<span>Gunakan kota: <strong>' + escapeHtml(customTitle) + '</strong></span>' +
            '<span class="city-combo__prov">Luar Tegal</span>' +
          '</li>';
      }

      cityList.innerHTML = html;
      cityList.querySelectorAll("[data-city-pick]").forEach(function (li) {
        li.addEventListener("mousedown", function (e) {
          e.preventDefault();
          selectCity(li.getAttribute("data-city-pick"));
        });
      });
    }

    function openCityDropdown() {
      renderCityDropdown(cityInput.value === state.city ? "" : cityInput.value);
      cityList.hidden = false;
      cityInput.setAttribute("aria-expanded", "true");
    }

    function closeCityDropdown() {
      cityList.hidden = true;
      cityInput.setAttribute("aria-expanded", "false");
    }

    function selectCity(cityName) {
      var clean = String(cityName || "").trim();
      state.city = clean;
      cityInput.value = clean;
      cityHidden.value = clean;
      cityClear.hidden = !clean;
      closeCityDropdown();
      clearFieldError("city");

      document.querySelectorAll("[data-quick-city]").forEach(function (btn) {
        btn.classList.toggle("is-active", btn.getAttribute("data-quick-city") === clean);
      });

      updateLocationModeAndTotals();
    }

    cityInput.addEventListener("focus", openCityDropdown);
    cityInput.addEventListener("click", openCityDropdown);
    cityInput.addEventListener("input", function () {
      var typed = cityInput.value.trim();
      cityClear.hidden = !typed;
      renderCityDropdown(typed);
      cityList.hidden = false;
      cityInput.setAttribute("aria-expanded", "true");

      // Match exact city immediately while typing if unambiguous
      var exact = CITIES.filter(function (c) {
        return c.name.toLowerCase() === typed.toLowerCase();
      })[0];
      if (exact) {
        state.city = exact.name;
        cityHidden.value = exact.name;
        clearFieldError("city");
      } else {
        state.city = typed;
        cityHidden.value = typed;
      }
      document.querySelectorAll("[data-quick-city]").forEach(function (btn) {
        btn.classList.toggle("is-active", btn.getAttribute("data-quick-city").toLowerCase() === typed.toLowerCase());
      });
      updateLocationModeAndTotals();
    });

    cityInput.addEventListener("blur", function () {
      setTimeout(closeCityDropdown, 140);
    });

    cityClear.addEventListener("click", function () {
      selectCity("");
      cityInput.focus();
    });

    document.querySelectorAll("[data-quick-city]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        selectCity(btn.getAttribute("data-quick-city"));
      });
    });

    /* ---------- Core Dynamic Location Logic (Kondisi A vs Kondisi B) ---------- */
    function updateLocationModeAndTotals() {
      var items = getDetailedItems();
      if (items.length === 0) {
        formEl.hidden = true;
        emptyEl.hidden = false;
        return;
      }
      emptyEl.hidden = true;
      formEl.hidden = false;

      var totalQty = items.reduce(function (s, it) { return s + it.qty; }, 0);
      var subtotal = items.reduce(function (s, it) { return s + it.lineTotal; }, 0);

      summaryCountEl.textContent = totalQty + " Item";
      summaryItemsEl.innerHTML = items.map(function (it) {
        return (
          '<li class="ck-item">' +
            '<div class="ck-item__img"><img src="' + escapeHtml(it.image) + '" alt="' + escapeHtml(it.name) + '"></div>' +
            '<div>' +
              '<div class="ck-item__name">' + escapeHtml(it.name) + '</div>' +
              '<div class="ck-item__meta">' + escapeHtml(it.color) + ' &middot; Ukuran ' + escapeHtml(it.size) + ' &times; ' + it.qty + '</div>' +
            '</div>' +
            '<div class="ck-item__price">' + formatRp(it.lineTotal) + '</div>' +
          '</li>'
        );
      }).join("");

      subtotalEl.textContent = formatRp(subtotal);

      var city = String(state.city || "").trim();
      var countryVal = countryInput ? countryInput.value.trim() : "";

      if (!city) {
        // Belum memilih kota
        if (fieldCountry) fieldCountry.hidden = true;
        waitCityBox.hidden = false;
        tegalBadge.hidden = true;
        if (intlBadge) intlBadge.hidden = true;
        courierWrap.hidden = true;
        paymentCard.hidden = true;

        shipLabelEl.textContent = "Ongkos Kirim";
        shipCostEl.textContent = "Pilih Kota / Kabupaten";
        grandTotalEl.textContent = formatRp(subtotal);

        submitBtn.classList.remove("ck-submit--wa");
        submitIcon.hidden = true;
        submitIcon.innerHTML = "";
        submitText.textContent = "Pilih Kota Pengiriman";
        submitNote.innerHTML = 'Pilih Kota / Kabupaten untuk mengaktifkan pengiriman Lokal Tegal (COD/WA), Ekspedisi Reguler Indonesia, atau Worldwide Shipping.';
        return;
      }

      if (isTegalArea(city)) {
        // =========================================================
        // KONDISI A: AREA TEGAL (Kota Tegal / Kabupaten Tegal)
        // =========================================================
        if (fieldCountry) fieldCountry.hidden = true;
        waitCityBox.hidden = true;
        tegalBadge.hidden = false;
        if (intlBadge) intlBadge.hidden = true;
        courierWrap.hidden = true;
        paymentCard.hidden = true;

        shipLabelEl.textContent = "Pengiriman Lokal (" + city + ")";
        shipCostEl.textContent = "Gratis / COD (Rp 0)";
        grandTotalEl.textContent = formatRp(subtotal);

        submitBtn.classList.add("ck-submit--wa");
        submitIcon.hidden = false;
        submitIcon.innerHTML = WA_ICON_SVG;
        submitText.textContent = "Lanjut Pesan via WhatsApp";
        submitNote.innerHTML = 'Pesanan Area Tegal diteruskan ke WhatsApp Admin Rot n Dirt untuk konfirmasi COD / Kurir Lokal.';
      } else if (isInternationalArea(city)) {
        // =========================================================
        // KONDISI C: INTERNATIONAL / WORLDWIDE SHIPPING
        // =========================================================
        if (fieldCountry) fieldCountry.hidden = false;
        waitCityBox.hidden = true;
        tegalBadge.hidden = true;
        if (intlBadge) intlBadge.hidden = false;
        courierWrap.hidden = true;
        paymentCard.hidden = true;

        shipLabelEl.textContent = "Worldwide Shipping" + (countryVal ? " (" + countryVal + ")" : "");
        shipCostEl.textContent = "Dihitung Admin";
        grandTotalEl.textContent = formatRp(subtotal) + " (+ Ongkir)";

        submitBtn.classList.add("ck-submit--wa");
        submitIcon.hidden = false;
        submitIcon.innerHTML = WA_ICON_SVG;
        submitText.textContent = "Pesan Worldwide via WhatsApp";
        submitNote.innerHTML = 'Pesanan disimpan ke invoice resmi &amp; diteruskan ke WhatsApp Admin untuk penentuan ongkir internasional.';
      } else {
        // =========================================================
        // KONDISI B: LUAR KOTA TEGAL
        // =========================================================
        if (fieldCountry) fieldCountry.hidden = true;
        waitCityBox.hidden = true;
        tegalBadge.hidden = true;
        if (intlBadge) intlBadge.hidden = true;
        courierWrap.hidden = false;
        paymentCard.hidden = false;

        var courier = getSelectedCourier();
        var shipCost = courier ? courier.cost : 0;
        var grandTotal = subtotal + shipCost;

        shipLabelEl.textContent = courier ? courier.name + " (" + courier.eta + ")" : "Ongkos Kirim";
        shipCostEl.textContent = formatRp(shipCost);
        grandTotalEl.textContent = formatRp(grandTotal);

        submitBtn.classList.remove("ck-submit--wa");
        submitIcon.hidden = true;
        submitIcon.innerHTML = "";
        submitText.textContent = "Bayar Sekarang";
        submitNote.innerHTML = 'Pesanan diproses ke sistem &amp; Anda akan diarahkan ke halaman Invoice Pembayaran resmi Rot n Dirt.';
      }
    }

    /* ---------- Validation Helpers ---------- */
    function setFieldError(key, msg) {
      var wrap = document.getElementById("field-" + key);
      var err = document.getElementById("err-" + key);
      if (wrap) wrap.classList.add("has-error");
      if (err) err.textContent = msg;
    }

    function clearFieldError(key) {
      var wrap = document.getElementById("field-" + key);
      var err = document.getElementById("err-" + key);
      if (wrap) wrap.classList.remove("has-error");
      if (err) err.textContent = "";
    }

    ["name", "whatsapp", "address", "country"].forEach(function (k) {
      var el = document.getElementById("ck-" + k);
      if (el) {
        el.addEventListener("input", function () {
          clearFieldError(k);
          if (k === "country") updateLocationModeAndTotals();
        });
      }
    });

    function validateForm() {
      var ok = true;
      var firstInvalid = null;

      var nameVal = nameInput.value.trim();
      var waVal = waInput.value.trim();
      var waDigits = waVal.replace(/\D/g, "");
      var cityVal = String(state.city || cityInput.value || "").trim();
      var countryVal = countryInput ? countryInput.value.trim() : "";
      var addrVal = addressInput.value.trim();

      ["name", "whatsapp", "city", "country", "address", "courier", "payment"].forEach(clearFieldError);

      if (nameVal.length < 2) {
        setFieldError("name", "Masukkan nama lengkap penerima.");
        firstInvalid = firstInvalid || nameInput;
        ok = false;
      }
      if (waDigits.length < 8 || waDigits.length > 16) {
        setFieldError("whatsapp", "Masukkan nomor WhatsApp / telepon aktif yang valid.");
        firstInvalid = firstInvalid || waInput;
        ok = false;
      }
      if (!cityVal) {
        setFieldError("city", "Pilih Kota / Kabupaten tujuan pengiriman.");
        firstInvalid = firstInvalid || cityInput;
        ok = false;
      }
      if (isInternationalArea(cityVal) && countryVal.length < 2) {
        setFieldError("country", "Masukkan negara tujuan pengiriman internasional.");
        firstInvalid = firstInvalid || countryInput;
        ok = false;
      }
      if (addrVal.length < 8) {
        setFieldError("address", "Lengkapi alamat jalan, kecamatan, dan kode pos.");
        firstInvalid = firstInvalid || addressInput;
        ok = false;
      }

      if (cityVal && !isTegalArea(cityVal) && !isInternationalArea(cityVal)) {
        if (!getSelectedCourier()) {
          setFieldError("courier", "Pilih salah satu ekspedisi pengiriman.");
          ok = false;
        }
        if (!getSelectedPayment()) {
          setFieldError("payment", "Pilih metode pembayaran.");
          ok = false;
        }
      }

      if (!ok && firstInvalid) {
        firstInvalid.focus();
      }
      return ok;
    }

    /* ---------- Build WhatsApp Message (Kondisi A: Area Tegal) ---------- */
    function buildTegalWhatsAppUrl(customer, items, subtotal) {
      var itemLines = items.map(function (it) {
        return "- " + it.name + " (Ukuran " + it.size + ") x" + it.qty + " - " + formatRp(it.lineTotal);
      }).join("\n");

      var lines = [
        "Halo Admin Rot n Dirt, saya mau order (Area Tegal):",
        "",
        "Nama: " + customer.name,
        "No. WhatsApp: " + customer.whatsapp,
        "Alamat: " + customer.address + ", " + customer.city
      ];
      if (customer.notes) {
        lines.push("Catatan: " + customer.notes);
      }
      lines.push(
        "",
        "Detail Pesanan:",
        itemLines,
        "",
        "Total Bayar: " + formatRp(subtotal),
        "Metode: COD / Kurir Lokal Tegal"
      );

      var message = lines.join("\n");
      var targetNumber = runtimeWaNumber || "6281234567890";
      return "https://wa.me/" + targetNumber + "?text=" + encodeURIComponent(message);
    }

    function buildInternationalWhatsAppUrl(customer, items, subtotal, orderId) {
      var itemLines = items.map(function (it) {
        return "- " + it.name + " (Size " + it.size + ") x" + it.qty + " - " + formatRp(it.lineTotal);
      }).join("\n");
      var lines = [
        "Halo Admin Rot n Dirt, saya mau order (Worldwide / International Shipping):",
        orderId ? ("Invoice: " + orderId) : "",
        "",
        "Nama: " + customer.name,
        "WhatsApp: " + customer.whatsapp,
        "Negara Tujuan: " + (customer.country || "-"),
        "Alamat Lengkap: " + customer.address
      ].filter(Boolean);
      if (customer.notes) lines.push("Catatan: " + customer.notes);
      lines.push(
        "",
        "Detail Pesanan:",
        itemLines,
        "",
        "Subtotal Produk: " + formatRp(subtotal) + " (Mohon info total + ongkir DHL / EMS internasional)."
      );
      var targetNumber = runtimeWaNumber || "6281234567890";
      return "https://wa.me/" + targetNumber + "?text=" + encodeURIComponent(lines.join("\n"));
    }

    function saveOrderBackupLocal(order) {
      try {
        var raw = localStorage.getItem(ORDERS_BACKUP_KEY);
        var list = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(list)) list = [];
        list.unshift(order);
        localStorage.setItem(ORDERS_BACKUP_KEY, JSON.stringify(list.slice(0, 30)));
      } catch (e) {}
    }

    /* ---------- Submit Handler ---------- */
    formEl.addEventListener("submit", function (e) {
      e.preventDefault();
      if (state.submitting) return;

      var items = getDetailedItems();
      if (items.length === 0) {
        updateLocationModeAndTotals();
        return;
      }

      if (!validateForm()) return;

      var customer = {
        name: nameInput.value.trim(),
        whatsapp: waInput.value.trim(),
        city: String(state.city || cityInput.value).trim(),
        country: countryInput && isInternationalArea(state.city || cityInput.value) ? countryInput.value.trim() : "Indonesia",
        address: addressInput.value.trim(),
        notes: notesInput.value.trim()
      };
      var subtotal = items.reduce(function (s, it) { return s + it.lineTotal; }, 0);

      // Cek sisa stok sebelum memproses pesanan
      for (var si = 0; si < items.length; si++) {
        var it = items[si];
        var prod = findProduct(it.id);
        if (prod && prod.stock && prod.stock[it.size] != null) {
          var avail = Number(prod.stock[it.size]);
          if (avail < it.qty) {
            window.alert(avail <= 0
              ? ("Maaf, stok " + prod.name + " (" + it.size + ") baru saja habis.")
              : ("Stok " + prod.name + " (" + it.size + ") tersisa " + avail + " pcs. Kurangi jumlah di Tas Belanja terlebih dahulu."));
            return;
          }
        }
      }

      // ---- KONDISI A: AREA TEGAL -> Simpan & potong stok di DB lalu buka WhatsApp di tab baru ----
      if (isTegalArea(customer.city)) {
        try {
          fetch("/api/orders", {
            method: "POST",
            keepalive: true,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              channel: "WHATSAPP_TEGAL",
              customer: customer,
              shipping: { id: "tegal-cod", label: "COD / Kurir Lokal (" + customer.city + ")", eta: "Hari ini", cost: 0 },
              payment: { id: "cod-tegal", group: "COD / Kurir Lokal Tegal", name: "COD / Bayar ke Kurir Lokal" },
              items: items
            })
          }).catch(function () {});
        } catch (err) {}
        var waUrl = buildTegalWhatsAppUrl(customer, items, subtotal);
        var win = window.open(waUrl, "_blank", "noopener,noreferrer");
        if (!win) window.location.href = waUrl;
        return;
      }

      // ---- KONDISI C: INTERNATIONAL / WORLDWIDE -> Simpan Invoice & Arahkan ke WhatsApp Admin ----
      if (isInternationalArea(customer.city)) {
        state.submitting = true;
        submitBtn.disabled = true;
        submitText.textContent = "Menyiapkan Invoice Worldwide...";
        var intlWaPreview = buildInternationalWhatsAppUrl(customer, items, subtotal, "");
        window.open(intlWaPreview, "_blank", "noopener,noreferrer");

        fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            channel: "INTERNATIONAL_WA",
            customer: customer,
            shipping: {
              id: "intl-wa",
              label: "Worldwide Shipping (" + (customer.country || "International") + ")",
              eta: "5-14 hari kerja",
              cost: 0
            },
            payment: {
              id: "intl-manual",
              group: "Konfirmasi Admin Worldwide",
              name: "Transfer Bank / Wise / Link Bayar Admin"
            },
            items: items
          })
        })
          .then(function (res) { return res.json().then(function (d) { return { status: res.status, data: d }; }); })
          .then(function (resp) {
            if (resp.status >= 400 || !resp.data || !resp.data.ok || !resp.data.order) {
              state.submitting = false;
              submitBtn.disabled = false;
              submitText.textContent = "Pesan Worldwide via WhatsApp";
              window.alert((resp.data && resp.data.error) || "Gagal menyimpan pesanan.");
              return;
            }
            saveOrderBackupLocal(resp.data.order);
            try { localStorage.removeItem(BAG_KEY); } catch (err) {}
            window.location.href = "invoice.html?id=" + encodeURIComponent(resp.data.order.id);
          })
          .catch(function () {
            state.submitting = false;
            submitBtn.disabled = false;
            submitText.textContent = "Pesan Worldwide via WhatsApp";
            window.location.href = intlWaPreview;
          });
        return;
      }

      // ---- KONDISI B: LUAR KOTA TEGAL -> Simpan ke Database & Redirect ke Invoice ----
      var courier = getSelectedCourier();
      var payment = getSelectedPayment();

      state.submitting = true;
      submitBtn.disabled = true;
      submitText.textContent = "Memproses Pesanan...";

      var payload = {
        channel: "GATEWAY",
        customer: customer,
        shipping: courier,
        payment: payment,
        items: items
      };

      fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })
        .then(function (res) {
          return res.json().then(function (data) { return { status: res.status, data: data }; });
        })
        .then(function (resp) {
          if (resp.status >= 400) {
            state.submitting = false;
            submitBtn.disabled = false;
            submitText.textContent = "Bayar Sekarang";
            window.alert((resp.data && resp.data.error) || "Gagal memproses pesanan.");
            return;
          }
          var data = resp.data;
          if (!data || !data.ok || !data.order) throw new Error("Respon pesanan tidak valid");
          saveOrderBackupLocal(data.order);
          try { localStorage.removeItem(BAG_KEY); } catch (err) {}
          window.location.href = "invoice.html?id=" + encodeURIComponent(data.order.id);
        })
        .catch(function () {
          // Offline / static file fallback so Checkout still completes cleanly
          var fallbackId = "RND-" + new Date().toISOString().slice(0, 10).replace(/-/g, "") + "-" + Math.random().toString(36).substring(2, 6).toUpperCase();
          var shipCost = courier ? courier.cost : 0;
          var fallbackOrder = {
            id: fallbackId,
            createdAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 86400000).toISOString(),
            status: "MENUNGGU PEMBAYARAN",
            customer: customer,
            shipping: courier,
            payment: {
              id: payment.id,
              group: payment.group,
              name: payment.name,
              paymentCode: (payment.vaPrefix || "88010") + customer.whatsapp.replace(/\D/g, "").slice(-10)
            },
            items: items,
            subtotal: subtotal,
            shippingCost: shipCost,
            total: subtotal + shipCost
          };
          saveOrderBackupLocal(fallbackOrder);
          try { localStorage.removeItem(BAG_KEY); } catch (err) {}
          window.location.href = "invoice.html?id=" + encodeURIComponent(fallbackOrder.id);
        });
    });

    /* ---------- Seed Demo Bag Button (uses active catalog products if available) ---------- */
    var seedBtn = document.getElementById("ck-seed-demo");
    var emptyDesc = document.getElementById("ck-empty-desc");
    if (seedBtn) {
      if (PRODUCTS.length > 0) {
        seedBtn.hidden = false;
        if (emptyDesc) {
          emptyDesc.textContent = "Pilih produk dan ukuran terlebih dahulu dari katalog Rot n Dirt, atau muat contoh pesanan dari produk aktif untuk mencoba Checkout.";
        }
        seedBtn.addEventListener("click", function () {
          var sample = PRODUCTS.slice(0, 2).map(function (p) {
            var sold = p.soldOutSizes || [];
            var avail = (p.sizes || []).filter(function (s) { return sold.indexOf(s) === -1; });
            return { id: p.id, size: avail[0] || "Satu Ukuran", qty: 1 };
          });
          try { localStorage.setItem(BAG_KEY, JSON.stringify(sample)); } catch (e) {}
          window.location.reload();
        });
      } else {
        seedBtn.hidden = true;
      }
    }

    // Re-sync summary if user edits quantities inside slide-over Tas Belanja drawer
    window.addEventListener("storage", updateLocationModeAndTotals);
    var bagDrawer = document.getElementById("bag-drawer");
    if (bagDrawer) {
      bagDrawer.addEventListener("click", function () {
        setTimeout(updateLocationModeAndTotals, 30);
      });
    }

    renderCouriers();
    renderPayments();
    updateLocationModeAndTotals();

    // Auto-prefill saved customer shipping details if logged in
    fetch("/api/auth/me")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (me) {
        if (me && me.authenticated && me.role === "customer" && me.user) {
          if (!nameInput.value && me.user.name) nameInput.value = me.user.name;
          if (!waInput.value && me.user.whatsapp) waInput.value = me.user.whatsapp;
          if (!addressInput.value && me.user.address) addressInput.value = me.user.address;
          if (!state.city && me.user.city) selectCity(me.user.city);
        }
      })
      .catch(function () {});
  });
})();
