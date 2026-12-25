/* =========================================================
   ROT N DIRT — Order Confirmation & Invoice Renderer
   ========================================================= */
(function () {
  "use strict";

  var ORDERS_BACKUP_KEY = "rnd_orders_v1";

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
      var d = new Date(iso);
      return d.toLocaleString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch (e) {
      return iso || "-";
    }
  }

  function readBackupOrder(id) {
    try {
      var raw = localStorage.getItem(ORDERS_BACKUP_KEY);
      var list = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(list) || !list.length) return null;
      if (!id) return list[0];
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) return list[i];
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  function updateBackupOrder(order) {
    try {
      var raw = localStorage.getItem(ORDERS_BACKUP_KEY);
      var list = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(list)) list = [];
      var replaced = false;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === order.id) {
          list[i] = order;
          replaced = true;
          break;
        }
      }
      if (!replaced) list.unshift(order);
      localStorage.setItem(ORDERS_BACKUP_KEY, JSON.stringify(list));
    } catch (e) {}
  }

  var runtimeCfg = {
    whatsappNumber: String((window.RND_CONFIG && window.RND_CONFIG.whatsappNumber) || "6281234567890").replace(/\D/g, ""),
    paymentConfig: {
      bankName: "BCA",
      accountNumber: "",
      accountHolder: "Rot n Dirt Studio",
      qrisImage: ""
    }
  };

  function buildPaymentWaUrl(order) {
    var waNum = runtimeCfg.whatsappNumber || "6281234567890";
    var lines;
    if (order.channel === "INTERNATIONAL_WA") {
      lines = [
        "Halo Admin Rot n Dirt, saya konfirmasi pesanan Worldwide Shipping:",
        "Invoice: " + order.id,
        "Nama: " + order.customer.name,
        "Negara Tujuan: " + (order.customer.country || order.customer.city),
        "Subtotal Produk: " + formatRp(order.subtotal),
        "",
        "Mohon informasi total ongkos kirim internasionalnya. Terima kasih!"
      ];
    } else if (order.channel === "WHATSAPP_TEGAL") {
      lines = [
        "Halo Admin Rot n Dirt, saya konfirmasi pesanan Area Tegal:",
        "Invoice: " + order.id,
        "Nama: " + order.customer.name,
        "Kota: " + order.customer.city,
        "Total Bayar: " + formatRp(order.total) + " (COD / Kurir Lokal)"
      ];
    } else {
      lines = [
        "Halo Admin Rot n Dirt, saya sudah melakukan pembayaran untuk pesanan:",
        "Invoice: " + order.id,
        "Nama: " + order.customer.name,
        "Metode: " + ((order.payment && order.payment.name) || "Transfer Manual"),
        "Total Bayar: " + formatRp(order.total),
        "",
        "Berikut saya lampirkan bukti pembayarannya."
      ];
    }
    return "https://wa.me/" + waNum + "?text=" + encodeURIComponent(lines.join("\n"));
  }

  document.addEventListener("DOMContentLoaded", function () {
    var root = document.getElementById("invoice-root");
    if (!root) return;

    var params = new URLSearchParams(window.location.search);
    var id = (params.get("id") || "").trim();

    function renderNotFound() {
      root.innerHTML =
        '<div class="ck-empty">' +
          '<p class="ck-eyebrow" style="margin:0;">Invoice Tidak Ditemukan</p>' +
          '<h2 style="font-size:16px;text-transform:uppercase;">Data Pesanan Tidak Tersedia</h2>' +
          '<p style="color:var(--muted);">Pastikan tautan invoice benar atau buat pesanan baru melalui katalog kami.</p>' +
          '<a href="shop.html" class="btn">Kembali Belanja</a>' +
        '</div>';
    }

    function renderOrder(order) {
      document.title = "Invoice " + order.id + " — Rot n Dirt";
      var isPaid = String(order.status || "").indexOf("LUNAS") !== -1 || String(order.status || "").indexOf("TERKIRIM") !== -1;
      var isIntl = order.channel === "INTERNATIONAL_WA";
      var isTegal = order.channel === "WHATSAPP_TEGAL";
      var pCfg = runtimeCfg.paymentConfig || {};
      var hasBankAcc = Boolean(pCfg.accountNumber && String(pCfg.accountNumber).trim());
      var hasQris = Boolean(pCfg.qrisImage && String(pCfg.qrisImage).trim());
      var qrisSrc = hasQris ? (pCfg.qrisImage.charAt(0) === "/" ? pCfg.qrisImage : ("/" + pCfg.qrisImage)) : "";
      var waConfirmUrl = buildPaymentWaUrl(order);

      var paySectionHtml = "";
      if (isIntl) {
        paySectionHtml =
          '<section class="ck-card" aria-label="Instruksi Worldwide">' +
            '<div class="ck-card__head">' +
              '<h2 class="ck-card__title">Konfirmasi Ongkir &amp; Pembayaran Worldwide</h2>' +
              '<span class="ck-card__step">International</span>' +
            '</div>' +
            '<p style="font-size:12px;color:var(--muted);line-height:1.6;">Tujuan pengiriman: <strong style="color:var(--fg);">' + escapeHtml((order.customer && order.customer.country) || order.customer.city) + '</strong>. Subtotal produk adalah <strong style="color:var(--fg);">' + formatRp(order.subtotal) + '</strong> (belum termasuk tarif DHL / EMS / Pos Ekspor). Hubungi Admin via WhatsApp untuk rincian total final &amp; link pembayaran internasional.</p>' +
          '</section>';
      } else if (isTegal) {
        paySectionHtml =
          '<section class="ck-card" aria-label="Instruksi COD Tegal">' +
            '<div class="ck-card__head">' +
              '<h2 class="ck-card__title">Pengiriman Lokal / COD Area Tegal</h2>' +
              '<span class="ck-card__step">COD / Lokal</span>' +
            '</div>' +
            '<p style="font-size:12px;color:var(--muted);line-height:1.6;">Gratis ongkos kirim untuk wilayah Tegal. Total bayar di tempat: <strong style="color:var(--fg);">' + formatRp(order.total) + '</strong>. Konfirmasi jadwal pengantaran kurir lokal melalui WhatsApp Admin.</p>' +
          '</section>';
      } else {
        paySectionHtml =
          '<section class="ck-card" aria-label="Instruksi Pembayaran">' +
            '<div class="ck-card__head">' +
              '<h2 class="ck-card__title">Instruksi Pembayaran</h2>' +
              '<span class="ck-card__step">' + escapeHtml((order.payment && order.payment.group) || "Transfer") + '</span>' +
            '</div>' +
            '<p style="font-size:12.5px;color:var(--muted);">Metode dipilih: <strong style="color:var(--fg);">' + escapeHtml((order.payment && order.payment.name) || "-") + '</strong></p>' +
            (hasBankAcc
              ? '<div class="inv-paybox">' +
                  '<div>' +
                    '<div style="font-size:10.5px;text-transform:uppercase;color:var(--muted);margin-bottom:3px;">Rekening Resmi Toko (' + escapeHtml(pCfg.bankName || "Bank") + ')</div>' +
                    '<div class="inv-code" id="inv-bank-num">' + escapeHtml(pCfg.accountNumber) + '</div>' +
                    '<div style="font-size:11.5px;color:var(--fg);margin-top:3px;">a.n. <strong>' + escapeHtml(pCfg.accountHolder || "Rot n Dirt") + '</strong></div>' +
                  '</div>' +
                  '<button type="button" class="btn btn--outline" id="copy-bank-btn">Salin Rekening</button>' +
                '</div>'
              : '') +
            '<div class="inv-paybox">' +
              '<div>' +
                '<div style="font-size:10.5px;text-transform:uppercase;color:var(--muted);margin-bottom:3px;">Kode Referensi Invoice (Cantumkan di Berita Transfer)</div>' +
                '<div class="inv-code" id="inv-pay-code">' + escapeHtml((order.payment && order.payment.paymentCode) || order.id) + '</div>' +
              '</div>' +
              '<button type="button" class="btn btn--outline" id="copy-code-btn">Salin Kode</button>' +
            '</div>' +
            (hasQris
              ? '<div class="inv-qris-box">' +
                  '<img src="' + escapeHtml(qrisSrc) + '" alt="QRIS Pembayaran Rot n Dirt">' +
                  '<div>' +
                    '<div style="font-size:11px;font-weight:700;text-transform:uppercase;">QRIS Resmi Rot n Dirt</div>' +
                    '<p style="font-size:11.5px;color:var(--muted);margin-top:4px;line-height:1.5;">Scan QRIS di samping menggunakan GoPay, OVO, DANA, ShopeePay, atau Mobile Banking sebesar <strong>' + formatRp(order.total) + '</strong>.</p>' +
                  '</div>' +
                '</div>'
              : '') +
            '<p style="font-size:11.5px;color:var(--muted);margin-top:12px;line-height:1.55;">' +
              (isPaid
                ? '<strong style="color:#1fa855;">Pembayaran Anda sudah terverifikasi Lunas oleh Admin.</strong> Pantau posisi paket Anda melalui tombol Lacak Live Lokasi di bawah.'
                : 'Transfer tepat sebesar <strong style="color:var(--fg);">' + formatRp(order.total) + '</strong>' + (!hasBankAcc && !hasQris ? ' sesuai instruksi Admin, lalu kirim bukti transfer lewat tombol WhatsApp Admin di bawah.' : ', lalu klik tombol <strong>Kirim Bukti Pembayaran via WhatsApp</strong> di bawah agar Admin segera memproses resi pengiriman Anda.')) +
            '</p>' +
          '</section>';
      }

      root.innerHTML =
        '<div class="inv-wrap">' +
          '<div class="inv-banner' + (isPaid ? ' is-paid' : '') + '">' +
            '<div>' +
              '<div class="ck-eyebrow" style="margin-bottom:4px;">Nomor Invoice</div>' +
              '<div style="font-size:20px;font-weight:700;letter-spacing:0.05em;">' + escapeHtml(order.id) + '</div>' +
              '<div style="font-size:11.5px;color:var(--muted);margin-top:4px;">Dibuat: ' + escapeHtml(formatDateId(order.createdAt)) + '</div>' +
            '</div>' +
            '<div style="text-align:right;">' +
              '<span class="inv-status' + (isPaid ? ' is-paid' : '') + '" id="inv-status-badge">' + escapeHtml(order.status) + '</span>' +
              (!isPaid && order.expiresAt
                ? '<div style="font-size:11px;color:var(--muted);margin-top:6px;">Batas konfirmasi: ' + escapeHtml(formatDateId(order.expiresAt)) + '</div>'
                : '') +
            '</div>' +
          '</div>' +

          paySectionHtml +

          '<div class="inv-grid">' +
            '<section class="ck-card" aria-label="Alamat Pengiriman">' +
              '<div class="ck-card__head">' +
                '<h2 class="ck-card__title">Tujuan Pengiriman</h2>' +
                '<span class="ck-card__step">Penerima</span>' +
              '</div>' +
              '<div class="inv-kv">' +
                '<div><strong>Nama Penerima</strong>' + escapeHtml(order.customer.name) + '</div>' +
                '<div><strong>Nomor WhatsApp</strong>' + escapeHtml(order.customer.whatsapp) + '</div>' +
                (order.customer.country && isIntl ? '<div><strong>Negara Tujuan</strong>' + escapeHtml(order.customer.country) + '</div>' : '') +
                '<div><strong>Kota / Tujuan</strong>' + escapeHtml(order.customer.city) + '</div>' +
                '<div><strong>Alamat Lengkap</strong>' + escapeHtml(order.customer.address) + '</div>' +
                (order.customer.notes ? '<div><strong>Catatan</strong>' + escapeHtml(order.customer.notes) + '</div>' : '') +
              '</div>' +
            '</section>' +

            '<section class="ck-card" aria-label="Ekspedisi & Rincian Biaya">' +
              '<div class="ck-card__head">' +
                '<h2 class="ck-card__title">Ekspedisi &amp; Tagihan</h2>' +
                '<span class="ck-card__step">Ringkasan</span>' +
              '</div>' +
              '<div class="inv-kv" style="margin-bottom:16px;">' +
                '<div><strong>Kurir Ekspedisi</strong>' + escapeHtml((order.shipping && order.shipping.label) || (order.shipping && order.shipping.name) || "-") + '</div>' +
                (order.tracking && order.tracking.awb
                  ? '<div><strong>Nomor Resi Pengiriman</strong>' + escapeHtml(order.tracking.awb) + ' &mdash; <a class="u-link" href="track.html?id=' + encodeURIComponent(order.id) + '">Lacak Live Lokasi</a></div>'
                  : '') +
              '</div>' +
              '<div class="ck-totals">' +
                '<div class="ck-totals__row"><span>Subtotal Produk</span><span>' + formatRp(order.subtotal) + '</span></div>' +
                '<div class="ck-totals__row"><span>Ongkos Kirim</span><span>' + (isIntl ? "Dihitung Admin" : formatRp(order.shippingCost)) + '</span></div>' +
                '<div class="ck-totals__grand"><span>Total Bayar</span><span>' + (isIntl ? (formatRp(order.subtotal) + " + Ongkir") : formatRp(order.total)) + '</span></div>' +
              '</div>' +
            '</section>' +
          '</div>' +

          '<section class="ck-card" aria-label="Daftar Produk">' +
            '<div class="ck-card__head">' +
              '<h2 class="ck-card__title">Detail Produk Dipesan</h2>' +
              '<span class="ck-card__step">' + order.items.length + ' Baris Produk</span>' +
            '</div>' +
            '<ul class="ck-items" style="max-height:none;margin-bottom:0;">' +
              order.items.map(function (it) {
                var line = (Number(it.price) || 0) * (Number(it.qty) || 1);
                return (
                  '<li class="ck-item">' +
                    '<div class="ck-item__img">' + (it.image ? '<img src="' + escapeHtml(it.image) + '" alt="' + escapeHtml(it.name) + '">' : '') + '</div>' +
                    '<div>' +
                      '<div class="ck-item__name">' + escapeHtml(it.name) + '</div>' +
                      '<div class="ck-item__meta">' + escapeHtml(it.color || "") + ' &middot; Ukuran ' + escapeHtml(it.size) + ' &times; ' + it.qty + ' (' + formatRp(it.price) + ')</div>' +
                    '</div>' +
                    '<div class="ck-item__price">' + formatRp(line) + '</div>' +
                  '</li>'
                );
              }).join("") +
            '</ul>' +
          '</section>' +

          '<div class="inv-actions">' +
            (!isPaid
              ? '<a href="' + escapeHtml(waConfirmUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn--wa" id="wa-confirm-pay-btn">' +
                  (isIntl ? 'Konfirmasi Ongkir via WhatsApp Admin' : (isTegal ? 'Konfirmasi Pengiriman via WhatsApp' : 'Kirim Bukti Pembayaran via WhatsApp')) +
                '</a>'
              : '') +
            '<a href="track.html?id=' + encodeURIComponent(order.id) + '" class="btn">Lacak Live Lokasi Paket</a>' +
            '<button type="button" class="btn btn--outline" id="print-inv-btn">Cetak / Simpan PDF</button>' +
            '<a href="shop.html" class="btn btn--outline">Belanja Lagi</a>' +
          '</div>' +
        '</div>';

      var copyBankBtn = document.getElementById("copy-bank-btn");
      if (copyBankBtn) {
        copyBankBtn.addEventListener("click", function () {
          var num = String(pCfg.accountNumber || "");
          if (navigator.clipboard && num) navigator.clipboard.writeText(num).catch(function () {});
          copyBankBtn.textContent = "Tersalin";
          setTimeout(function () { copyBankBtn.textContent = "Salin Rekening"; }, 1800);
        });
      }

      var copyBtn = document.getElementById("copy-code-btn");
      if (copyBtn) {
        copyBtn.addEventListener("click", function () {
          var code = (order.payment && order.payment.paymentCode) || order.id;
          if (navigator.clipboard && code) {
            navigator.clipboard.writeText(code).catch(function () {});
          }
          copyBtn.textContent = "Tersalin";
          setTimeout(function () { copyBtn.textContent = "Salin Kode"; }, 1800);
        });
      }

      var printBtn = document.getElementById("print-inv-btn");
      if (printBtn) {
        printBtn.addEventListener("click", function () { window.print(); });
      }
    }

    var configReady = fetch("/api/config")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (cfg) {
          if (cfg.whatsappNumber) runtimeCfg.whatsappNumber = String(cfg.whatsappNumber).replace(/\D/g, "");
          if (cfg.paymentConfig) runtimeCfg.paymentConfig = cfg.paymentConfig;
        }
      })
      .catch(function () {});

    configReady.then(function () {
      if (!id) {
        var latest = readBackupOrder("");
        if (latest) renderOrder(latest);
        else renderNotFound();
        return;
      }

      fetch("/api/orders/" + encodeURIComponent(id))
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (data && data.ok && data.order) {
            updateBackupOrder(data.order);
            renderOrder(data.order);
          } else {
            var local = readBackupOrder(id);
            if (local) renderOrder(local);
            else renderNotFound();
          }
        })
        .catch(function () {
          var local = readBackupOrder(id);
          if (local) renderOrder(local);
          else renderNotFound();
        });
    });
  });
})();
