/* =========================================================
   ROT N DIRT — Self-Hosted Protected Admin Panel Controller
   ========================================================= */
(function () {
  "use strict";

  var state = {
    tab: "overview",
    products: [],
    orders: [],
    media: null,
    settings: null,
    uploadingProdPhoto: false,
    modalStockMap: {},
    modalGallery: []
  };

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

  function formatDateId(iso) {
    try {
      return new Date(iso).toLocaleString("id-ID", {
        day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
      });
    } catch (e) {
      return iso || "-";
    }
  }

  var toastTimer = null;
  function showToast(msg) {
    var el = document.getElementById("adm-toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2800);
  }

  function apiFetch(url, opts) {
    return fetch(url, opts).then(function (r) {
      if (r.status === 401) {
        showToast("Sesi berakhir, silakan masuk kembali.");
        setTimeout(function () { window.location.href = "/account.html"; }, 300);
        throw new Error("Sesi berakhir");
      }
      return r.text().then(function (txt) {
        try {
          return JSON.parse(txt);
        } catch (e) {
          throw new Error("Respon server tidak valid (" + r.status + ")");
        }
      });
    });
  }

  function statusPillHtml(status) {
    var s = String(status || "");
    var up = s.toUpperCase();
    var cls = (up.includes("LUNAS") || up.includes("TERKIRIM") || up.includes("PENGIRIMAN"))
      ? "adm-pill adm-pill--paid"
      : "adm-pill adm-pill--wait";
    return '<span class="' + cls + '">' + escapeHtml(s) + '</span>';
  }

  /* ---------- Tab Switching ---------- */
  var tabTitles = {
    overview: "Ringkasan Toko",
    products: "Kelola Produk & Stok",
    media: "Tampilan, Hero Lookbook & Logo",
    orders: "Kelola Pesanan & Live Lokasi Kurir",
    settings: "Pengaturan Toko & Keamanan Akun Admin"
  };

  function switchTab(tab) {
    state.tab = tab;
    ["overview", "products", "media", "orders", "settings"].forEach(function (t) {
      var sec = document.getElementById("tab-" + t);
      if (sec) sec.hidden = (t !== tab);
    });
    document.querySelectorAll(".adm-nav button[data-tab]").forEach(function (b) {
      b.classList.toggle("is-active", b.getAttribute("data-tab") === tab);
    });
    var titleEl = document.getElementById("adm-page-title");
    if (titleEl) titleEl.textContent = tabTitles[tab] || "Admin Panel";
    document.getElementById("adm-sidebar").classList.remove("is-open");
  }

  /* ---------- Load All Admin Data ---------- */
  function loadAllData() {
    return Promise.all([
      apiFetch("/api/admin/me"),
      apiFetch("/api/admin/stats"),
      apiFetch("/api/admin/products"),
      apiFetch("/api/admin/orders"),
      apiFetch("/api/admin/settings"),
      apiFetch("/api/admin/site-media")
    ]).then(function (res) {
      var me = res[0], st = res[1], pr = res[2], or = res[3], se = res[4], md = res[5];
      if (me && me.admin) {
        document.getElementById("adm-active-user").textContent = me.admin.username + " (" + me.admin.email + ")";
      }
      if (st && st.stats) {
        document.getElementById("kpi-revenue").textContent = formatRp(st.stats.paidRevenue);
        document.getElementById("kpi-orders").textContent = String(st.stats.totalOrders);
        document.getElementById("kpi-active-orders").textContent = st.stats.pendingCount + " / " + st.stats.shippingCount;
        document.getElementById("kpi-products").textContent = String(st.stats.totalProducts);
      }
      state.products = (pr && pr.products) || [];
      state.orders = (or && or.orders) || [];
      state.settings = (se && se.settings) || null;
      state.media = (md && md.media) || null;

      renderOverviewOrders();
      renderProductsTable();
      populateMediaForm();
      renderOrdersTable();
      populateSettingsForms();
    });
  }

  /* ---------- Render Overview ---------- */
  function renderOverviewOrders() {
    var tbody = document.getElementById("overview-orders-tbody");
    if (!tbody) return;
    if (!state.orders.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="color:var(--muted);text-align:center;padding:24px;">Belum ada pesanan masuk.</td></tr>';
      return;
    }
    tbody.innerHTML = state.orders.slice(0, 6).map(function (o) {
      var awb = (o.tracking && o.tracking.awb) || "-";
      var curCity = (o.tracking && o.tracking.currentCity) || "-";
      return (
        '<tr>' +
          '<td><strong>' + escapeHtml(o.id) + '</strong><div style="font-size:10.5px;color:var(--muted);">Resi: ' + escapeHtml(awb) + '</div></td>' +
          '<td>' + escapeHtml(o.customer.name) + '<div style="font-size:10.5px;color:var(--muted);">' + escapeHtml(o.customer.city) + '</div></td>' +
          '<td><strong>' + formatRp(o.total) + '</strong></td>' +
          '<td>' + escapeHtml(curCity) + '</td>' +
          '<td>' + statusPillHtml(o.status) + '</td>' +
          '<td><button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-manage-ord="' + escapeHtml(o.id) + '">Kelola / Update Lokasi</button></td>' +
        '</tr>'
      );
    }).join("");

    tbody.querySelectorAll("[data-manage-ord]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openOrderModal(btn.getAttribute("data-manage-ord"));
      });
    });
  }

  /* ---------- Render Products Table & Editor ---------- */
  function renderProductsTable() {
    var tbody = document.getElementById("products-tbody");
    var countEl = document.getElementById("prod-total-count");
    var q = (document.getElementById("prod-search-input").value || "").trim().toLowerCase();
    if (countEl) countEl.textContent = String(state.products.length);

    var filtered = state.products.filter(function (p) {
      if (!q) return true;
      return (p.name + " " + p.categoryLabel + " " + p.color).toLowerCase().indexOf(q) !== -1;
    });

    if (!filtered.length) {
      var emptyMsg = state.products.length === 0
        ? "Belum ada produk di katalog. Klik '+ Tambah Produk Baru' untuk memasukkan produk asli Anda."
        : "Produk tidak ditemukan.";
      tbody.innerHTML = '<tr><td colspan="6" style="color:var(--muted);text-align:center;padding:24px;">' + emptyMsg + '</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(function (p) {
      var stockMap = p.stock || {};
      var totalStock = 0;
      var sizeInfo = (p.sizes || []).map(function (sz) {
        var qty = stockMap[sz] != null ? Number(stockMap[sz]) : ((p.soldOutSizes || []).indexOf(sz) !== -1 ? 0 : 10);
        totalStock += qty;
        return qty <= 0
          ? '<span style="color:#aaa;text-decoration:line-through;margin-right:6px;">' + escapeHtml(sz) + ' (0)</span>'
          : '<span style="margin-right:6px;"><strong>' + escapeHtml(sz) + '</strong>:' + qty + '</span>';
      }).join("");

      var totalBadge = totalStock <= 0
        ? '<div style="margin-top:4px;"><span class="adm-pill" style="color:#c62828;border-color:#e5bcbc;">Stok Habis</span></div>'
        : '<div style="margin-top:4px;font-size:10.5px;color:var(--muted);">Total: <strong style="color:var(--fg);">' + totalStock + ' pcs</strong></div>';

      var imgSrc = p.image.startsWith("/") ? p.image : ("/" + p.image);
      return (
        '<tr>' +
          '<td>' +
            '<div class="adm-prod-cell">' +
              '<img class="adm-thumb" src="' + escapeHtml(imgSrc) + '" alt="' + escapeHtml(p.name) + '">' +
              '<div>' +
                '<strong>' + escapeHtml(p.name) + '</strong>' +
                '<div style="font-size:10.5px;color:var(--muted);">' + escapeHtml(p.color) + ' &middot; ID: ' + escapeHtml(p.id) + '</div>' +
              '</div>' +
            '</div>' +
          '</td>' +
          '<td>' + escapeHtml(p.categoryLabel) + '</td>' +
          '<td><strong>' + formatRp(p.price) + '</strong></td>' +
          '<td>' + sizeInfo + totalBadge + '</td>' +
          '<td>' + (p.isNew ? '<span class="adm-pill">Terbaru</span>' : '<span style="color:var(--muted);">-</span>') + '</td>' +
          '<td>' +
            '<div class="adm-actions">' +
              '<button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-edit-prod="' + escapeHtml(p.id) + '">Edit</button>' +
              '<button type="button" class="adm-btn adm-btn--danger adm-btn--sm" data-del-prod="' + escapeHtml(p.id) + '">Hapus</button>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join("");

    tbody.querySelectorAll("[data-edit-prod]").forEach(function (b) {
      b.addEventListener("click", function () { openProductModal(b.getAttribute("data-edit-prod")); });
    });
    tbody.querySelectorAll("[data-del-prod]").forEach(function (b) {
      b.addEventListener("click", function () {
        var id = b.getAttribute("data-del-prod");
        var prod = state.products.find(function (x) { return x.id === id; });
        if (!window.confirm('Hapus produk "' + ((prod && prod.name) || id) + '" dari katalog?')) return;
        apiFetch("/api/admin/products/" + encodeURIComponent(id), { method: "DELETE" })
          .then(function () {
            showToast("Produk dihapus dari katalog.");
            loadAllData();
          });
      });
    });
  }

  function parseSizeListInput() {
    var list = document.getElementById("pf-sizes").value.split(",").map(function (s) { return s.trim(); }).filter(Boolean);
    return list.length ? list : ["Satu Ukuran"];
  }

  function refreshStockTotal() {
    var total = 0;
    document.querySelectorAll("#pf-stock-grid input[data-stock-sz]").forEach(function (inp) {
      total += Math.max(0, Math.floor(Number(inp.value) || 0));
    });
    var el = document.getElementById("pf-stock-total");
    if (el) el.textContent = total + " pcs";
  }

  function renderModalStockGrid() {
    var grid = document.getElementById("pf-stock-grid");
    if (!grid) return;
    var sizes = parseSizeListInput();
    grid.innerHTML = sizes.map(function (sz) {
      var val = state.modalStockMap[sz] != null ? state.modalStockMap[sz] : 10;
      return (
        '<div class="adm-stock-cell">' +
          '<label>' + escapeHtml(sz) + '</label>' +
          '<input type="number" min="0" step="1" data-stock-sz="' + escapeHtml(sz) + '" value="' + val + '">' +
        '</div>'
      );
    }).join("");

    grid.querySelectorAll("input[data-stock-sz]").forEach(function (inp) {
      inp.addEventListener("input", function () {
        var sz = inp.getAttribute("data-stock-sz");
        state.modalStockMap[sz] = Math.max(0, Math.floor(Number(inp.value) || 0));
        refreshStockTotal();
      });
    });
    refreshStockTotal();
  }

  function collectModalStockPayload() {
    var stock = {};
    var soldOutSizes = [];
    document.querySelectorAll("#pf-stock-grid input[data-stock-sz]").forEach(function (inp) {
      var sz = inp.getAttribute("data-stock-sz");
      var q = Math.max(0, Math.floor(Number(inp.value) || 0));
      stock[sz] = q;
      if (q <= 0) soldOutSizes.push(sz);
    });
    return { stock: stock, soldOutSizes: soldOutSizes };
  }

  function renderModalGallery() {
    var grid = document.getElementById("pf-gallery-grid");
    var prevEl = document.getElementById("pf-preview");
    var list = Array.isArray(state.modalGallery) ? state.modalGallery : [];
    if (prevEl) {
      var lead = list[0] || "";
      prevEl.src = lead ? (lead.startsWith("/") ? lead : ("/" + lead)) : "/assets/img/placeholder-product.svg";
    }
    if (!grid) return;
    if (!list.length) {
      grid.innerHTML = "";
      return;
    }
    grid.innerHTML = list.map(function (src, idx) {
      var cleanSrc = src.startsWith("/") ? src : ("/" + src);
      return (
        '<div class="adm-gallery-item' + (idx === 0 ? ' is-primary' : '') + '">' +
          '<img src="' + escapeHtml(cleanSrc) + '" alt="Foto ' + (idx + 1) + '">' +
          '<div class="adm-gallery-acts">' +
            (idx === 0
              ? '<strong>Utama</strong>'
              : '<button type="button" class="u-link" data-gal-primary="' + idx + '" style="text-decoration:underline;">Utama</button>') +
            '<button type="button" style="color:#c62828;" data-gal-remove="' + idx + '">Hapus</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");

    grid.querySelectorAll("[data-gal-primary]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var i = Number(btn.getAttribute("data-gal-primary"));
        if (i > 0 && state.modalGallery[i]) {
          var picked = state.modalGallery.splice(i, 1)[0];
          state.modalGallery.unshift(picked);
          document.getElementById("pf-image-path").value = state.modalGallery[0] || "";
          renderModalGallery();
        }
      });
    });
    grid.querySelectorAll("[data-gal-remove]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var i = Number(btn.getAttribute("data-gal-remove"));
        state.modalGallery.splice(i, 1);
        document.getElementById("pf-image-path").value = state.modalGallery[0] || "";
        renderModalGallery();
      });
    });
  }

  function openProductModal(editId) {
    var modal = document.getElementById("product-modal");
    var titleEl = document.getElementById("prod-modal-title");
    var prod = editId ? state.products.find(function (p) { return p.id === editId; }) : null;

    state.uploadingProdPhoto = false;
    var saveBtn = document.getElementById("pf-save-btn");
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Simpan Produk"; }
    var formMsg = document.getElementById("pf-form-msg");
    if (formMsg) formMsg.hidden = true;
    var upStat = document.getElementById("pf-upload-status");
    if (upStat) upStat.textContent = "Bisa pilih beberapa foto sekaligus (tampak depan, belakang, detail sablon).";

    document.getElementById("pf-edit-id").value = prod ? prod.id : "";
    titleEl.textContent = prod ? ("Edit Produk — " + prod.name) : "Tambah Produk Baru";

    var initGallery = [];
    if (prod) {
      if (Array.isArray(prod.gallery) && prod.gallery.length) {
        initGallery = prod.gallery.filter(function (x) { return x && x !== "assets/img/placeholder-product.svg"; });
      }
      if (!initGallery.length && prod.image && prod.image !== "assets/img/placeholder-product.svg") {
        initGallery = [prod.image];
      }
    }
    state.modalGallery = initGallery;
    document.getElementById("pf-image-path").value = initGallery[0] || "";
    document.getElementById("pf-file").value = "";
    renderModalGallery();

    document.getElementById("pf-name").value = prod ? prod.name : "";
    document.getElementById("pf-price").value = prod ? prod.price : "";
    document.getElementById("pf-category").value = prod ? (prod.id.indexOf("beanie") !== -1 ? "beanie" : prod.category) : "kaos";
    document.getElementById("pf-color").value = prod ? prod.color : "";
    var szList = prod && prod.sizes ? prod.sizes : ["S", "M", "L", "XL", "XXL"];
    document.getElementById("pf-sizes").value = szList.join(", ");

    state.modalStockMap = {};
    szList.forEach(function (sz) {
      if (prod && prod.stock && prod.stock[sz] != null) {
        state.modalStockMap[sz] = Number(prod.stock[sz]);
      } else if (prod && prod.soldOutSizes && prod.soldOutSizes.indexOf(sz) !== -1) {
        state.modalStockMap[sz] = 0;
      } else {
        state.modalStockMap[sz] = 10;
      }
    });
    renderModalStockGrid();

    document.getElementById("pf-desc").value = prod ? (prod.description || "") : "";
    document.getElementById("pf-specs").value = prod ? (prod.specs || []).join("\n") : "";
    document.getElementById("pf-isnew").checked = prod ? Boolean(prod.isNew) : true;
    document.getElementById("pf-featured").checked = prod ? Boolean(prod.featured) : true;

    modal.hidden = false;
  }

  function closeProductModal() {
    document.getElementById("product-modal").hidden = true;
  }

  /* ---------- Render Orders Table & Live Tracking Modal ---------- */
  function renderOrdersTable() {
    var tbody = document.getElementById("orders-tbody");
    var countEl = document.getElementById("ord-total-count");
    var q = (document.getElementById("ord-search-input").value || "").trim().toLowerCase();
    var statusFilter = (document.getElementById("ord-filter-status").value || "").toUpperCase();
    if (countEl) countEl.textContent = String(state.orders.length);

    var filtered = state.orders.filter(function (o) {
      if (statusFilter && String(o.status || "").toUpperCase().indexOf(statusFilter) === -1) return false;
      if (!q) return true;
      var hay = (o.id + " " + ((o.tracking && o.tracking.awb) || "") + " " + o.customer.name + " " + o.customer.city).toLowerCase();
      return hay.indexOf(q) !== -1;
    });

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="color:var(--muted);text-align:center;padding:24px;">Tidak ada pesanan yang cocok.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(function (o) {
      var awb = (o.tracking && o.tracking.awb) || "-";
      var curCity = (o.tracking && o.tracking.currentCity) || "-";
      return (
        '<tr>' +
          '<td><strong>' + escapeHtml(o.id) + '</strong><div style="font-size:10.5px;color:var(--muted);">' + escapeHtml(formatDateId(o.createdAt)) + '</div></td>' +
          '<td>' + escapeHtml(o.customer.name) + '<div style="font-size:10.5px;color:var(--muted);">' + escapeHtml(o.customer.whatsapp) + '</div></td>' +
          '<td>' + escapeHtml(o.customer.city) + '<div style="font-size:10.5px;color:var(--muted);">' + escapeHtml((o.shipping && o.shipping.label) || "-") + ' &middot; ' + escapeHtml(awb) + '</div></td>' +
          '<td><strong>' + escapeHtml(curCity) + '</strong></td>' +
          '<td><strong>' + formatRp(o.total) + '</strong></td>' +
          '<td>' + statusPillHtml(o.status) + '</td>' +
          '<td>' +
            '<div class="adm-actions">' +
              '<button type="button" class="adm-btn adm-btn--sm" data-open-ord="' + escapeHtml(o.id) + '">Kelola &amp; Kurir</button>' +
              '<a class="adm-btn adm-btn--outline adm-btn--sm" href="/track.html?id=' + encodeURIComponent(o.id) + '" target="_blank" rel="noopener">Live Map &nearr;</a>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join("");

    tbody.querySelectorAll("[data-open-ord]").forEach(function (b) {
      b.addEventListener("click", function () { openOrderModal(b.getAttribute("data-open-ord")); });
    });
  }

  function openOrderModal(orderId) {
    var order = state.orders.find(function (o) { return o.id === orderId; });
    if (!order) return;
    var modal = document.getElementById("order-modal");
    var titleEl = document.getElementById("ord-modal-title");
    var bodyEl = document.getElementById("ord-modal-body");

    titleEl.textContent = "Pesanan " + order.id + " — " + order.customer.name;
    var tr = order.tracking || {};
    var waClean = String(order.customer.whatsapp || "").replace(/\D/g, "").replace(/^0/, "62");
    var waBuyerLink = "https://wa.me/" + waClean + "?text=" + encodeURIComponent(
      "Halo " + order.customer.name + ", update pesanan Rot n Dirt (" + order.id + " / Resi " + (tr.awb || "-") + "): posisi paket saat ini berada di " + (tr.currentCity || "Tegal") + "."
    );

    var statuses = [
      "MENUNGGU PEMBAYARAN",
      "MENUNGGU KONFIRMASI WHATSAPP",
      "MENUNGGU KONFIRMASI ONGKIR INTERNASIONAL",
      "LUNAS — SEDANG DIKEMAS",
      "DALAM PENGIRIMAN (" + String(tr.currentCity || "TRANSIT").toUpperCase() + ")",
      "TERKIRIM — DITERIMA",
      "DIBATALKAN"
    ];
    if (order.status && statuses.indexOf(order.status) === -1) statuses.unshift(order.status);
    var isPaidYet = String(order.status || "").toUpperCase().indexOf("LUNAS") !== -1 || Boolean(order.paidAt);

    bodyEl.innerHTML =
      '<div class="adm-grid-2" style="margin-bottom:16px;">' +
        '<div style="border:1px solid var(--line);padding:12px;">' +
          '<div style="font-size:10px;text-transform:uppercase;color:var(--muted);margin-bottom:4px;">Data Penerima</div>' +
          '<div><strong>' + escapeHtml(order.customer.name) + '</strong> (' + escapeHtml(order.customer.whatsapp) + ')</div>' +
          '<div style="font-size:11.5px;margin-top:3px;">' + escapeHtml(order.customer.address) + ', <strong>' + escapeHtml(order.customer.city) + (order.customer.country && order.customer.country !== "Indonesia" ? (" — " + escapeHtml(order.customer.country)) : "") + '</strong></div>' +
          (order.customer.notes ? '<div style="font-size:11px;color:var(--muted);margin-top:3px;">Catatan: ' + escapeHtml(order.customer.notes) + '</div>' : '') +
          '<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;">' +
            '<a class="adm-btn adm-btn--green adm-btn--sm" href="' + waBuyerLink + '" target="_blank" rel="noopener">Chat WA Pembeli</a>' +
            '<a class="adm-btn adm-btn--outline adm-btn--sm" href="/invoice.html?id=' + encodeURIComponent(order.id) + '" target="_blank" rel="noopener">Buka Invoice</a>' +
            (!isPaidYet ? '<button type="button" class="adm-btn adm-btn--sm" id="om-quick-paid-btn">Tandai Lunas</button>' : '') +
          '</div>' +
        '</div>' +
        '<div style="border:1px solid var(--line);padding:12px;">' +
          '<div style="font-size:10px;text-transform:uppercase;color:var(--muted);margin-bottom:4px;">Item &amp; Pembayaran</div>' +
          order.items.map(function (it) {
            return '<div style="font-size:11.5px;">&bull; ' + escapeHtml(it.name) + ' (' + escapeHtml(it.size) + ') &times;' + it.qty + ' &mdash; ' + formatRp(it.price * it.qty) + '</div>';
          }).join("") +
          '<div style="margin-top:8px;padding-top:6px;border-top:1px solid var(--line);font-weight:700;">Total: ' + formatRp(order.total) + ' (Ongkir ' + formatRp(order.shippingCost) + ')</div>' +
          '<div style="font-size:11px;color:var(--muted);margin-top:2px;">Metode: ' + escapeHtml((order.payment && order.payment.name) || "-") + '</div>' +
        '</div>' +
      '</div>' +

      '<div class="adm-grid-2" style="margin-bottom:16px;">' +
        '<div class="adm-field" style="margin:0;">' +
          '<label class="adm-label" for="om-status">Status Pesanan</label>' +
          '<select class="adm-select" id="om-status">' +
            statuses.map(function (s) {
              return '<option value="' + escapeHtml(s) + '"' + (order.status === s ? ' selected' : '') + '>' + escapeHtml(s) + '</option>';
            }).join("") +
          '</select>' +
        '</div>' +
        '<div class="adm-field" style="margin:0;">' +
          '<label class="adm-label" for="om-awb">Nomor Resi Pengiriman (AWB)</label>' +
          '<input class="adm-input" id="om-awb" type="text" value="' + escapeHtml(tr.awb || "") + '">' +
        '</div>' +
      '</div>' +
      '<div style="margin-bottom:18px;display:flex;justify-content:space-between;gap:8px;">' +
        '<button type="button" class="adm-btn adm-btn--danger adm-btn--sm" id="om-delete-btn">Hapus Pesanan</button>' +
        '<button type="button" class="adm-btn adm-btn--sm" id="om-save-meta-btn">Simpan Status &amp; Resi</button>' +
      '</div>' +

      '<div style="border:1px solid var(--fg);background:var(--tile);padding:14px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
          '<strong style="font-size:11px;text-transform:uppercase;">Kontrol Live Lokasi &amp; Notifikasi Pindah Kota Pembeli</strong>' +
          '<span class="adm-pill">Posisi: ' + escapeHtml(tr.currentCity || "-") + '</span>' +
        '</div>' +
        '<p style="font-size:11px;color:var(--muted);margin-bottom:10px;">Setiap update kota di bawah langsung menggerakkan peta GPS pembeli &amp; memunculkan notifikasi real-time <em>"Paket tiba di [Kota]..."</em>.</p>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">' +
          '<button type="button" class="adm-btn adm-btn--sm" id="om-next-hop-btn"' + (tr.isDelivered ? ' disabled' : '') + '>' +
            (tr.isDelivered ? 'Sudah Tiba di Tujuan' : 'Majukan ke Kota Rute Berikutnya') +
          '</button>' +
          '<button type="button" class="adm-btn adm-btn--outline adm-btn--sm" id="om-reset-hop-btn">Reset ke Hub Tegal</button>' +
        '</div>' +
        '<div style="border-top:1px solid var(--line);padding-top:10px;">' +
          '<div style="font-size:10.5px;font-weight:600;text-transform:uppercase;margin-bottom:6px;">Atau Kirim Update Kota Transit Manual:</div>' +
          '<div class="adm-grid-2" style="margin-bottom:8px;">' +
            '<input class="adm-input" id="om-custom-city" type="text" placeholder="Nama Kota (mis. Kota Cirebon / Kota Semarang)">' +
            '<input class="adm-input" id="om-custom-hub" type="text" placeholder="Nama Hub / Keterangan Singkat">' +
          '</div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
            '<label style="font-size:11px;display:inline-flex;align-items:center;gap:5px;"><input type="checkbox" id="om-custom-delivered"> Tandai Paket Sudah Diterima Pembeli</label>' +
            '<button type="button" class="adm-btn adm-btn--outline adm-btn--sm" id="om-push-custom-btn">Kirim Notif Pindah Kota</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    modal.hidden = false;

    var quickPaidBtn = document.getElementById("om-quick-paid-btn");
    if (quickPaidBtn) {
      quickPaidBtn.addEventListener("click", function () {
        apiFetch("/api/admin/orders/" + encodeURIComponent(order.id), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "LUNAS — SEDANG DIKEMAS" })
        }).then(function () {
          showToast("Pesanan ditandai LUNAS — SEDANG DIKEMAS.");
          loadAllData().then(function () { openOrderModal(order.id); });
        });
      });
    }

    document.getElementById("om-save-meta-btn").addEventListener("click", function () {
      var stVal = document.getElementById("om-status").value;
      var awbVal = document.getElementById("om-awb").value.trim();
      apiFetch("/api/admin/orders/" + encodeURIComponent(order.id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: stVal, awb: awbVal })
      }).then(function () {
        showToast("Status & nomor resi diperbarui.");
        loadAllData().then(function () { openOrderModal(order.id); });
      });
    });

    document.getElementById("om-next-hop-btn").addEventListener("click", function () {
      apiFetch("/api/admin/orders/" + encodeURIComponent(order.id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackingAction: "advance" })
      }).then(function (res) {
        showToast((res.notification && res.notification.message) || "Posisi paket dimajukan.");
        loadAllData().then(function () { openOrderModal(order.id); });
      });
    });

    document.getElementById("om-reset-hop-btn").addEventListener("click", function () {
      apiFetch("/api/admin/orders/" + encodeURIComponent(order.id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackingAction: "reset" })
      }).then(function () {
        showToast("Rute paket direset ke Kota Tegal.");
        loadAllData().then(function () { openOrderModal(order.id); });
      });
    });

    document.getElementById("om-push-custom-btn").addEventListener("click", function () {
      var city = document.getElementById("om-custom-city").value.trim();
      var hub = document.getElementById("om-custom-hub").value.trim();
      var delivered = document.getElementById("om-custom-delivered").checked;
      if (!city) {
        showToast("Masukkan nama kota transit terlebih dahulu.");
        return;
      }
      apiFetch("/api/admin/orders/" + encodeURIComponent(order.id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          trackingAction: "custom",
          customStop: { city: city, hub: hub, delivered: delivered }
        })
      }).then(function (res) {
        showToast((res.notification && res.notification.message) || "Notifikasi kota dikirim.");
        loadAllData().then(function () { openOrderModal(order.id); });
      });
    });

    document.getElementById("om-delete-btn").addEventListener("click", function () {
      if (!window.confirm("Hapus pesanan " + order.id + " secara permanen?")) return;
      apiFetch("/api/admin/orders/" + encodeURIComponent(order.id), { method: "DELETE" })
        .then(function () {
          modal.hidden = true;
          showToast("Pesanan dihapus.");
          loadAllData();
        });
    });
  }

  /* ---------- Site Media / Lookbook Form ---------- */
  function normImgSrc(pathStr) {
    if (!pathStr) return "/assets/img/placeholder-product.svg";
    return pathStr.startsWith("/") ? pathStr : ("/" + pathStr);
  }

  function populateMediaForm() {
    var m = state.media;
    if (!m) return;
    document.getElementById("md-val-hero").value = m.heroImage || "";
    document.getElementById("md-prev-hero").src = normImgSrc(m.heroImage);
    document.getElementById("md-hero-caption").value = m.heroCaption || "";
    document.getElementById("md-hero-cta").value = m.heroLinkText || "";
    document.getElementById("md-hero-link").value = m.heroLink || "";

    document.getElementById("md-val-spotlight").value = m.spotlightImage || "";
    document.getElementById("md-prev-spotlight").src = normImgSrc(m.spotlightImage);
    document.getElementById("md-spot-auto").checked = m.spotlightAutoProduct !== false;
    document.getElementById("md-spot-caption").value = m.spotlightCaption || "";
    document.getElementById("md-spot-cta").value = m.spotlightLinkText || "";
    document.getElementById("md-spot-link").value = m.spotlightLink || "";

    document.getElementById("md-val-about").value = m.aboutImage || "";
    document.getElementById("md-prev-about").src = normImgSrc(m.aboutImage);
    document.getElementById("md-about-caption").value = m.aboutCaption || "";
    document.getElementById("md-about-cta").value = m.aboutLinkText || "";

    document.getElementById("md-val-logo").value = m.logo || "";
    document.getElementById("md-prev-logo").src = normImgSrc(m.logo);

    document.getElementById("md-val-qris").value = m.qrisImage || "";
    document.getElementById("md-prev-qris").src = m.qrisImage ? normImgSrc(m.qrisImage) : "/assets/img/placeholder-product.svg";

    var sideLogo = document.querySelector(".adm-side__logo img");
    if (sideLogo && m.logo) sideLogo.src = normImgSrc(m.logo);
  }

  function bindMediaUploadSlot(fileInputId, valInputId, prevImgId) {
    var fileEl = document.getElementById(fileInputId);
    if (!fileEl) return;
    fileEl.addEventListener("change", function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        showToast("Mengunggah gambar tampilan...");
        apiFetch("/api/admin/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filename: file.name,
            dataUrl: reader.result,
            folder: "lifestyle"
          })
        }).then(function (res) {
          if (res && res.ok && res.imagePath) {
            document.getElementById(valInputId).value = res.imagePath;
            document.getElementById(prevImgId).src = "/" + res.imagePath;
            showToast("Foto terunggah! Klik 'Simpan Semua Perubahan Tampilan' untuk menerapkan.");
          } else {
            showToast((res && res.error) || "Gagal mengunggah foto.");
          }
        });
      };
      reader.readAsDataURL(file);
    });
  }

  /* ---------- Settings & Password Forms ---------- */
  function populateSettingsForms() {
    var s = state.settings;
    if (!s) return;
    var svNote = document.getElementById("adm-serverless-note");
    if (svNote) svNote.hidden = !Boolean(s.isServerless);
    document.getElementById("set-store-name").value = s.storeName || "Rot n Dirt";
    document.getElementById("set-wa-number").value = s.whatsappNumber || "";
    document.getElementById("set-email").value = s.contactEmail || "";
    document.getElementById("set-bank-name").value = s.bankName || "BCA";
    document.getElementById("set-bank-acc").value = s.bankAccountNumber || "";
    document.getElementById("set-bank-holder").value = s.bankAccountHolder || "Rot n Dirt Studio";
    document.getElementById("set-binderbyte").value = s.binderbyteApiKey || "";
    document.getElementById("pw-username").value = s.adminUsername || "admin";
    document.getElementById("pw-email").value = s.adminEmail || "";

    var rdList = document.getElementById("adm-readiness-list");
    if (rdList && s.readiness) {
      var r = s.readiness;
      var qrisOk = Boolean(state.media && state.media.qrisImage);
      var checks = [
        { label: "Password Admin sudah diganti dari default", ok: Boolean(r.adminPasswordChanged), todo: "Ganti di form atas" },
        { label: "Nomor WhatsApp Admin aktif (bukan 6281234567890)", ok: Boolean(r.waConfigured), todo: "Isi di Pengaturan Toko" },
        { label: "Rekening Bank / QRIS Toko siap menerima transfer", ok: Boolean(r.bankConfigured || qrisOk), todo: "Isi rekening / upload QRIS" },
        { label: "Minimal 1 produk aktif di katalog", ok: Boolean(r.hasProducts), todo: "Tambah produk" }
      ];
      rdList.innerHTML = checks.map(function (c) {
        return (
          '<li class="adm-check-item">' +
            '<span>' + escapeHtml(c.label) + '</span>' +
            '<span class="adm-pill ' + (c.ok ? 'adm-pill--paid' : 'adm-pill--wait') + '">' +
              (c.ok ? 'Siap' : escapeHtml(c.todo)) +
            '</span>' +
          '</li>'
        );
      }).join("");
    }
  }

  /* ---------- Boot & Event Listeners ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll(".adm-nav button[data-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchTab(btn.getAttribute("data-tab"));
      });
    });

    document.getElementById("adm-mobile-menu").addEventListener("click", function () {
      document.getElementById("adm-sidebar").classList.toggle("is-open");
    });

    document.getElementById("goto-orders-btn").addEventListener("click", function () {
      switchTab("orders");
    });

    document.getElementById("quick-add-prod-btn").addEventListener("click", function () {
      switchTab("products");
      openProductModal("");
    });

    document.getElementById("add-product-btn").addEventListener("click", function () {
      openProductModal("");
    });

    document.getElementById("prod-modal-close").addEventListener("click", closeProductModal);
    document.getElementById("prod-modal-cancel").addEventListener("click", closeProductModal);
    document.getElementById("ord-modal-close").addEventListener("click", function () {
      document.getElementById("order-modal").hidden = true;
    });

    document.getElementById("prod-search-input").addEventListener("input", renderProductsTable);
    document.getElementById("ord-search-input").addEventListener("input", renderOrdersTable);
    document.getElementById("ord-filter-status").addEventListener("change", renderOrdersTable);

    // Dynamic Stock Grid Updates
    document.getElementById("pf-sizes").addEventListener("input", renderModalStockGrid);
    document.getElementById("pf-stock-apply-all").addEventListener("click", function () {
      var val = Math.max(0, Math.floor(Number(document.getElementById("pf-stock-all").value) || 0));
      parseSizeListInput().forEach(function (sz) { state.modalStockMap[sz] = val; });
      renderModalStockGrid();
    });

    // Multi-file Image Upload for Product Gallery (uploads sequentially & keeps Submit locked)
    document.getElementById("pf-file").addEventListener("change", function (e) {
      var files = Array.prototype.slice.call(e.target.files || []);
      if (!files.length) return;
      var saveBtn = document.getElementById("pf-save-btn");
      var upStat = document.getElementById("pf-upload-status");
      var formMsg = document.getElementById("pf-form-msg");
      if (formMsg) formMsg.hidden = true;

      var remainingSlots = Math.max(0, 6 - state.modalGallery.length);
      var queue = files.slice(0, remainingSlots);
      if (!queue.length) {
        showToast("Maksimal 6 foto per produk.");
        return;
      }

      state.uploadingProdPhoto = true;
      if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Mengunggah Foto..."; }

      function uploadOne(idx) {
        if (idx >= queue.length) {
          state.uploadingProdPhoto = false;
          if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Simpan Produk"; }
          if (upStat) upStat.textContent = state.modalGallery.length + " foto siap disimpan.";
          e.target.value = "";
          return;
        }
        var file = queue[idx];
        if (upStat) upStat.textContent = "Mengunggah foto " + (idx + 1) + "/" + queue.length + ": " + file.name + "...";
        var reader = new FileReader();
        reader.onerror = function () { uploadOne(idx + 1); };
        reader.onload = function () {
          apiFetch("/api/admin/upload", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ filename: file.name, dataUrl: reader.result, folder: "products" })
          })
            .then(function (res) {
              if (res && res.ok && res.imagePath) {
                state.modalGallery.push(res.imagePath);
                document.getElementById("pf-image-path").value = state.modalGallery[0] || "";
                renderModalGallery();
              } else {
                var errTxt = (res && res.error) || "Gagal mengunggah foto.";
                if (formMsg) { formMsg.textContent = errTxt; formMsg.hidden = false; }
              }
              uploadOne(idx + 1);
            })
            .catch(function (err) {
              var msg = (err && err.message) || "Gagal mengunggah foto ke server.";
              if (formMsg) { formMsg.textContent = msg; formMsg.hidden = false; }
              uploadOne(idx + 1);
            });
        };
        reader.readAsDataURL(file);
      }
      uploadOne(0);
    });

    document.getElementById("pf-add-path-btn").addEventListener("click", function () {
      var v = document.getElementById("pf-image-path").value.trim();
      if (!v) return;
      if (state.modalGallery.length >= 6) {
        showToast("Maksimal 6 foto per produk.");
        return;
      }
      if (state.modalGallery.indexOf(v) === -1) {
        state.modalGallery.push(v);
        renderModalGallery();
      }
    });

    // Save Product (Create / Edit)
    document.getElementById("product-form").addEventListener("submit", function (e) {
      e.preventDefault();
      if (state.uploadingProdPhoto) {
        showToast("Tunggu foto selesai diunggah...");
        return;
      }
      var formMsg = document.getElementById("pf-form-msg");
      if (formMsg) formMsg.hidden = true;

      var manualPath = document.getElementById("pf-image-path").value.trim();
      var galleryPayload = state.modalGallery.slice();
      if (manualPath && galleryPayload.indexOf(manualPath) === -1 && galleryPayload.length === 0) {
        galleryPayload.push(manualPath);
      }

      var editId = document.getElementById("pf-edit-id").value.trim();
      var sizes = parseSizeListInput();
      var stockData = collectModalStockPayload();
      var specs = document.getElementById("pf-specs").value.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);

      var payload = {
        name: document.getElementById("pf-name").value.trim(),
        price: Number(document.getElementById("pf-price").value) || 0,
        category: document.getElementById("pf-category").value,
        color: document.getElementById("pf-color").value.trim(),
        image: galleryPayload[0] || "",
        gallery: galleryPayload,
        sizes: sizes,
        stock: stockData.stock,
        soldOutSizes: stockData.soldOutSizes,
        description: document.getElementById("pf-desc").value.trim(),
        specs: specs,
        isNew: document.getElementById("pf-isnew").checked,
        featured: document.getElementById("pf-featured").checked
      };

      var saveBtn = document.getElementById("pf-save-btn");
      if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Menyimpan..."; }

      var url = editId ? ("/api/admin/products/" + encodeURIComponent(editId)) : "/api/admin/products";
      var method = editId ? "PUT" : "POST";

      apiFetch(url, {
        method: method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })
        .then(function (res) {
          if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Simpan Produk"; }
          if (res && res.ok) {
            closeProductModal();
            showToast(editId ? "Produk & stok diperbarui di katalog." : "Produk baru & stok ditambahkan ke toko.");
            loadAllData();
          } else {
            var errTxt = (res && res.error) || "Gagal menyimpan produk.";
            if (formMsg) { formMsg.textContent = errTxt; formMsg.hidden = false; }
            showToast(errTxt);
          }
        })
        .catch(function (err) {
          if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Simpan Produk"; }
          var msg = (err && err.message) || "Gagal menghubungi server.";
          if (formMsg) { formMsg.textContent = msg; formMsg.hidden = false; }
        });
    });

    // Save Store Settings
    document.getElementById("store-settings-form").addEventListener("submit", function (e) {
      e.preventDefault();
      apiFetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeName: document.getElementById("set-store-name").value.trim(),
          whatsappNumber: document.getElementById("set-wa-number").value.trim(),
          contactEmail: document.getElementById("set-email").value.trim(),
          bankName: document.getElementById("set-bank-name").value.trim(),
          bankAccountNumber: document.getElementById("set-bank-acc").value.trim(),
          bankAccountHolder: document.getElementById("set-bank-holder").value.trim(),
          binderbyteApiKey: document.getElementById("set-binderbyte").value.trim()
        })
      }).then(function (res) {
        showToast(res && res.ok ? "Pengaturan toko berhasil disimpan." : "Gagal menyimpan pengaturan.");
        loadAllData();
      });
    });

    // Update Admin Account & Password
    document.getElementById("admin-pw-form").addEventListener("submit", function (e) {
      e.preventDefault();
      apiFetch("/api/admin/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: document.getElementById("pw-username").value.trim(),
          email: document.getElementById("pw-email").value.trim(),
          currentPassword: document.getElementById("pw-current").value,
          newPassword: document.getElementById("pw-new").value
        })
      }).then(function (res) {
        if (res && res.ok) {
          document.getElementById("pw-current").value = "";
          document.getElementById("pw-new").value = "";
          showToast("Akun & password Admin berhasil diperbarui.");
          loadAllData();
        } else {
          showToast((res && res.error) || "Gagal memperbarui password.");
        }
      });
    });

    // Logout
    document.getElementById("adm-logout-btn").addEventListener("click", function () {
      fetch("/api/auth/logout", { method: "POST" }).then(function () {
        window.location.href = "/account.html";
      });
    });

    // Site Media & Lookbook Handlers
    bindMediaUploadSlot("md-file-hero", "md-val-hero", "md-prev-hero");
    bindMediaUploadSlot("md-file-spotlight", "md-val-spotlight", "md-prev-spotlight");
    bindMediaUploadSlot("md-file-about", "md-val-about", "md-prev-about");
    bindMediaUploadSlot("md-file-logo", "md-val-logo", "md-prev-logo");
    bindMediaUploadSlot("md-file-qris", "md-val-qris", "md-prev-qris");

    document.getElementById("site-media-form").addEventListener("submit", function (e) {
      e.preventDefault();
      apiFetch("/api/admin/site-media", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          heroImage: document.getElementById("md-val-hero").value.trim(),
          heroCaption: document.getElementById("md-hero-caption").value.trim(),
          heroLinkText: document.getElementById("md-hero-cta").value.trim(),
          heroLink: document.getElementById("md-hero-link").value.trim(),
          spotlightImage: document.getElementById("md-val-spotlight").value.trim(),
          spotlightAutoProduct: document.getElementById("md-spot-auto").checked,
          spotlightCaption: document.getElementById("md-spot-caption").value.trim(),
          spotlightLinkText: document.getElementById("md-spot-cta").value.trim(),
          spotlightLink: document.getElementById("md-spot-link").value.trim(),
          aboutImage: document.getElementById("md-val-about").value.trim(),
          aboutCaption: document.getElementById("md-about-caption").value.trim(),
          aboutLinkText: document.getElementById("md-about-cta").value.trim(),
          logo: document.getElementById("md-val-logo").value.trim(),
          qrisImage: document.getElementById("md-val-qris").value.trim()
        })
      }).then(function (res) {
        if (res && res.ok) {
          state.media = res.media;
          populateMediaForm();
          showToast("Tampilan & foto website berhasil diperbarui.");
        } else {
          showToast((res && res.error) || "Gagal menyimpan tampilan.");
        }
      });
    });

    document.querySelectorAll("[data-reset-media]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var slot = btn.getAttribute("data-reset-media");
        apiFetch("/api/admin/site-media/reset", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slot: slot })
        }).then(function (res) {
          if (res && res.ok) {
            state.media = res.media;
            populateMediaForm();
            showToast("Foto dikembalikan ke pengaturan awal.");
          }
        });
      });
    });

    loadAllData();
  });
})();
