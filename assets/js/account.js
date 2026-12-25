/* =========================================================
   ROT N DIRT — Account Page Controller
   ========================================================= */
(function () {
  "use strict";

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

  document.addEventListener("DOMContentLoaded", function () {
    var guestView = document.getElementById("acc-guest-view");
    var sessionView = document.getElementById("acc-session-view");
    var customerView = document.getElementById("acc-customer-view");
    var topLogoutBtn = document.getElementById("acc-top-logout");
    var pageTitle = document.getElementById("acc-page-title");

    if (!guestView) return;

    var params = new URLSearchParams(window.location.search);

    function doLogout() {
      fetch("/api/auth/logout", { method: "POST" }).then(function () {
        window.location.href = "account.html";
      });
    }

    if (topLogoutBtn) topLogoutBtn.addEventListener("click", doLogout);

    /* ---------- Single-Box Mode Switch (Masuk <-> Daftar Akun Baru) ---------- */
    var tabBtnLogin = document.getElementById("tab-btn-login");
    var tabBtnRegister = document.getElementById("tab-btn-register");
    var panelLogin = document.getElementById("panel-login");
    var panelRegister = document.getElementById("panel-register");
    var switchToRegister = document.getElementById("switch-to-register");
    var switchToLogin = document.getElementById("switch-to-login");

    function setAuthMode(mode) {
      var isReg = mode === "register";
      if (panelLogin) panelLogin.hidden = isReg;
      if (panelRegister) panelRegister.hidden = !isReg;
      if (tabBtnLogin) {
        tabBtnLogin.classList.toggle("is-active", !isReg);
        tabBtnLogin.setAttribute("aria-selected", !isReg ? "true" : "false");
      }
      if (tabBtnRegister) {
        tabBtnRegister.classList.toggle("is-active", isReg);
        tabBtnRegister.setAttribute("aria-selected", isReg ? "true" : "false");
      }
      if (pageTitle && !guestView.hidden) {
        pageTitle.textContent = isReg ? "Daftar Akun Baru" : "Masuk ke Akun";
      }
    }

    if (tabBtnLogin) tabBtnLogin.addEventListener("click", function () { setAuthMode("login"); });
    if (tabBtnRegister) tabBtnRegister.addEventListener("click", function () { setAuthMode("register"); });
    if (switchToRegister) switchToRegister.addEventListener("click", function () { setAuthMode("register"); });
    if (switchToLogin) switchToLogin.addEventListener("click", function () { setAuthMode("login"); });

    function renderCustomerOrders(orders) {
      var box = document.getElementById("acc-orders-container");
      var countEl = document.getElementById("acc-orders-count");
      var list = Array.isArray(orders) ? orders : [];
      if (countEl) countEl.textContent = list.length + " Pesanan";

      if (!list.length) {
        box.innerHTML =
          '<div style="padding:28px 0;text-align:center;color:var(--muted);">' +
            '<p style="margin-bottom:14px;">Belum ada pesanan yang terhubung dengan akun atau nomor WhatsApp Anda.</p>' +
            '<a href="shop.html" class="btn">Mulai Belanja</a>' +
          '</div>';
        return;
      }

      box.innerHTML = '<ul class="acc-orders">' + list.map(function (o) {
        var awb = (o.tracking && o.tracking.awb) || "-";
        var curCity = (o.tracking && o.tracking.currentCity) || "-";
        return (
          '<li class="acc-order-card">' +
            '<div class="acc-order-card__top">' +
              '<span class="acc-order-id">' + escapeHtml(o.id) + '</span>' +
              '<span class="acc-order-status">' + escapeHtml(o.status) + '</span>' +
            '</div>' +
            '<div class="acc-order-meta">' +
              '<div>Tanggal: ' + escapeHtml(formatDateId(o.createdAt)) + ' &middot; Total: <strong style="color:var(--fg);">' + formatRp(o.total) + '</strong></div>' +
              '<div>Tujuan: ' + escapeHtml(o.customer.city) + ' &middot; Resi: <strong style="color:var(--fg);">' + escapeHtml(awb) + '</strong></div>' +
              '<div>Posisi Paket Saat Ini: <strong style="color:var(--fg);">' + escapeHtml(curCity) + '</strong></div>' +
            '</div>' +
            '<div class="acc-order-actions">' +
              '<a class="btn" style="height:32px;padding:0 12px;font-size:10.5px;" href="track.html?id=' + encodeURIComponent(o.id) + '">Lacak Live Lokasi</a>' +
              '<a class="btn btn--outline" style="height:32px;padding:0 12px;font-size:10.5px;" href="invoice.html?id=' + encodeURIComponent(o.id) + '">Lihat Invoice</a>' +
            '</div>' +
          '</li>'
        );
      }).join("") + '</ul>';
    }

    function checkSession() {
      fetch("/api/auth/me")
        .then(function (r) { return r.json(); })
        .then(function (data) {
          guestView.hidden = true;
          if (sessionView) sessionView.hidden = true;
          customerView.hidden = true;
          topLogoutBtn.hidden = true;

          if (data && data.authenticated && data.panelUrl) {
            window.location.href = data.panelUrl;
            return;
          }

          if (data && data.authenticated && data.user) {
            customerView.hidden = false;
            topLogoutBtn.hidden = false;
            pageTitle.textContent = "Akun Saya — " + data.user.name;

            document.getElementById("pf-user-email").value = data.user.email || "";
            document.getElementById("pf-user-name").value = data.user.name || "";
            document.getElementById("pf-user-wa").value = data.user.whatsapp || "";
            document.getElementById("pf-user-city").value = data.user.city || "";
            document.getElementById("pf-user-addr").value = data.user.address || "";
            renderCustomerOrders(data.orders || []);
            return;
          }

          guestView.hidden = false;
          setAuthMode(params.get("mode") === "register" ? "register" : "login");
        })
        .catch(function () {
          guestView.hidden = false;
          setAuthMode("login");
        });
    }

    /* ---------- Sign In Submit ---------- */
    var loginForm = document.getElementById("unified-login-form");
    var loginMsg = document.getElementById("login-msg");
    var loginBtn = document.getElementById("li-submit-btn");

    loginForm.addEventListener("submit", function (e) {
      e.preventDefault();
      loginMsg.hidden = true;
      var identifier = document.getElementById("li-identifier").value.trim();
      var password = document.getElementById("li-password").value;
      if (!identifier || !password) {
        loginMsg.textContent = "Masukkan Email dan Password.";
        loginMsg.hidden = false;
        return;
      }

      loginBtn.disabled = true;
      loginBtn.textContent = "Memverifikasi...";

      fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: identifier, password: password })
      })
        .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
        .then(function (res) {
          loginBtn.disabled = false;
          loginBtn.textContent = "Masuk";
          if (res.status === 200 && res.data && res.data.ok) {
            window.location.href = res.data.redirect || "account.html";
            return;
          }
          loginMsg.textContent = (res.data && res.data.error) || "Gagal masuk.";
          loginMsg.hidden = false;
        })
        .catch(function () {
          loginBtn.disabled = false;
          loginBtn.textContent = "Masuk";
          loginMsg.textContent = "Gagal menghubungi server.";
          loginMsg.hidden = false;
        });
    });

    /* ---------- Register Submit ---------- */
    var regForm = document.getElementById("customer-register-form");
    var regMsg = document.getElementById("reg-msg");
    var regBtn = document.getElementById("rg-submit-btn");

    regForm.addEventListener("submit", function (e) {
      e.preventDefault();
      regMsg.hidden = true;
      var payload = {
        name: document.getElementById("rg-name").value.trim(),
        email: document.getElementById("rg-email").value.trim(),
        whatsapp: document.getElementById("rg-whatsapp").value.trim(),
        password: document.getElementById("rg-password").value
      };

      regBtn.disabled = true;
      regBtn.textContent = "Membuat Akun...";

      fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })
        .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
        .then(function (res) {
          regBtn.disabled = false;
          regBtn.textContent = "Buat Akun";
          if ((res.status === 201 || res.status === 200) && res.data && res.data.ok) {
            window.location.href = "account.html";
            return;
          }
          regMsg.textContent = (res.data && res.data.error) || "Gagal mendaftar.";
          regMsg.hidden = false;
        })
        .catch(function () {
          regBtn.disabled = false;
          regBtn.textContent = "Buat Akun";
          regMsg.textContent = "Gagal menghubungi server.";
          regMsg.hidden = false;
        });
    });

    /* ---------- Profile Save ---------- */
    var profForm = document.getElementById("customer-profile-form");
    var profMsg = document.getElementById("prof-msg");
    profForm.addEventListener("submit", function (e) {
      e.preventDefault();
      profMsg.hidden = true;
      fetch("/api/auth/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: document.getElementById("pf-user-name").value.trim(),
          whatsapp: document.getElementById("pf-user-wa").value.trim(),
          city: document.getElementById("pf-user-city").value.trim(),
          address: document.getElementById("pf-user-addr").value.trim()
        })
      })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (res && res.ok) {
            profMsg.textContent = "Profil & alamat tersimpan.";
            profMsg.hidden = false;
            pageTitle.textContent = "Akun Saya — " + res.user.name;
          }
        });
    });

    checkSession();
  });
})();
