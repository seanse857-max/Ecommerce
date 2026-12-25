/* =========================================================
   ROT N DIRT — Real-Time Live GPS Package Tracking &
   Automatic City-Hop Notifications Engine
   ========================================================= */
(function () {
  "use strict";

  // Simplified real lat/lng coastline outlines for Indonesian islands (Java, Sumatera, Bali, Kalimantan, Sulawesi)
  var ISLAND_POLYGONS = [
    // Pulau Jawa
    [
      [-5.95, 105.95], [-6.05, 106.75], [-6.25, 107.65], [-6.70, 108.55],
      [-6.86, 109.14], [-6.89, 109.75], [-6.95, 110.45], [-6.65, 111.05],
      [-6.90, 112.15], [-7.22, 112.78], [-7.72, 113.55], [-8.15, 114.42],
      [-8.65, 114.05], [-8.42, 112.65], [-8.18, 111.05], [-7.95, 110.15],
      [-7.75, 109.00], [-7.72, 107.85], [-7.42, 106.55], [-6.75, 105.35]
    ],
    // Pulau Bali & Lombok
    [
      [-8.12, 114.55], [-8.32, 115.55], [-8.80, 115.22], [-8.45, 114.60]
    ],
    // Pulau Sumatera
    [
      [5.55, 95.32], [3.65, 98.75], [1.45, 101.45], [-0.85, 103.65],
      [-2.95, 105.85], [-5.88, 105.78], [-5.45, 104.20], [-3.75, 102.25],
      [-0.95, 100.35], [1.75, 98.65], [4.25, 96.10]
    ],
    // Pulau Kalimantan (Selatan-Timur)
    [
      [1.20, 109.10], [1.85, 117.85], [-1.25, 116.90], [-3.45, 116.10],
      [-3.55, 114.45], [-2.95, 111.65], [-0.85, 109.35]
    ],
    // Pulau Sulawesi
    [
      [1.45, 124.85], [0.55, 120.45], [-2.95, 118.90], [-5.55, 119.45],
      [-5.35, 120.45], [-3.95, 122.55], [-1.45, 121.85]
    ]
  ];

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatTimeId(iso) {
    try {
      var d = new Date(iso);
      return d.toLocaleString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      });
    } catch (e) {
      return iso || "-";
    }
  }

  // Subtle Web Audio two-tone notification chime when courier enters a new city
  function playArrivalChime() {
    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      var ctx = new AudioCtx();
      var now = ctx.currentTime;
      [660, 880].forEach(function (freq, i) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, now + i * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.06, now + i * 0.11 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.11 + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.11);
        osc.stop(now + i * 0.11 + 0.2);
      });
    } catch (e) {}
  }

  document.addEventListener("DOMContentLoaded", function () {
    var searchForm = document.getElementById("trk-search-form");
    var queryInput = document.getElementById("trk-query-input");
    var recentBar = document.getElementById("trk-recent-bar");
    var emptyBox = document.getElementById("trk-empty");
    var emptyTitle = document.getElementById("trk-empty-title");
    var emptySub = document.getElementById("trk-empty-sub");
    var dashboard = document.getElementById("trk-dashboard");

    if (!searchForm || !dashboard) return;

    var currentOrder = null;
    var eventSource = null;
    var mapZoomMode = "corridor"; // "corridor" | "nusantara"
    var animatedPos = null;       // Smoothly interpolated live GPS { lat, lng }
    var animFrame = null;
    var autoDriveTimer = null;
    var autoDriving = false;
    var browserNotifEnabled = false;
    var seenNotifIds = {};

    var statAwb = document.getElementById("stat-awb");
    var statCourier = document.getElementById("stat-courier");
    var statCurrentCity = document.getElementById("stat-current-city");
    var statDestCity = document.getElementById("stat-dest-city");

    var svgMap = document.getElementById("trk-svg-map");
    var hudCoords = document.getElementById("hud-coords");
    var hudHub = document.getElementById("hud-hub");
    var hudProgress = document.getElementById("hud-progress");
    var hudOsmLink = document.getElementById("hud-osm-link");
    var corridorEl = document.getElementById("trk-corridor");
    var timelineEl = document.getElementById("trk-timeline");
    var notifsEl = document.getElementById("trk-notifs");
    var ntfCountEl = document.getElementById("ntf-count");
    var invoiceLink = document.getElementById("trk-invoice-link");

    var zoomCorridorBtn = document.getElementById("zoom-corridor-btn");
    var zoomNusantaraBtn = document.getElementById("zoom-nusantara-btn");
    var browserNotifBtn = document.getElementById("browser-notif-btn");
    var autoDriveBtn = document.getElementById("btn-auto-drive");
    var nextCityBtn = document.getElementById("btn-next-city");
    var resetRouteBtn = document.getElementById("btn-reset-route");
    var sseText = document.getElementById("sse-status-text");

    /* ---------- Push Notification Banner ("Paket tiba di [Kota]...") ---------- */
    function triggerCityArrivalAlert(notif) {
      if (!notif || seenNotifIds[notif.id]) return;
      seenNotifIds[notif.id] = true;

      playArrivalChime();

      // 1. In-app real-time push banner
      var stack = document.getElementById("city-push-stack");
      if (stack) {
        var card = document.createElement("div");
        card.className = "city-push";
        card.innerHTML =
          '<div class="city-push__head">' +
            '<span>Notifikasi Paket &middot; Baru Saja</span>' +
            '<button type="button" class="city-push__close">Tutup</button>' +
          '</div>' +
          '<div class="city-push__title">' + escapeHtml(notif.message) + '</div>' +
          '<div class="city-push__sub">' + escapeHtml(notif.detail || "") + '</div>';

        stack.prepend(card);
        while (stack.children.length > 3) {
          stack.removeChild(stack.lastChild);
        }

        var closeBtn = card.querySelector(".city-push__close");
        var removeCard = function () {
          if (card.parentNode) card.parentNode.removeChild(card);
        };
        if (closeBtn) closeBtn.addEventListener("click", removeCard);
        setTimeout(removeCard, 7500);
      }

      // 2. Native OS / Browser Notification if permitted
      if (browserNotifEnabled && "Notification" in window && Notification.permission === "granted") {
        try {
          new Notification("Rot n Dirt — Update Paket", {
            body: notif.message + "\n" + (notif.detail || ""),
            icon: "assets/img/favicon.svg"
          });
        } catch (e) {}
      }
    }

    /* ---------- SVG Live GPS Map Projection & Renderer ---------- */
    function computeBounds(route) {
      if (mapZoomMode === "nusantara") {
        return { minLat: -9.5, maxLat: 6.0, minLng: 95.0, maxLng: 125.0 };
      }
      var minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
      route.forEach(function (pt) {
        if (pt.lat < minLat) minLat = pt.lat;
        if (pt.lat > maxLat) maxLat = pt.lat;
        if (pt.lng < minLng) minLng = pt.lng;
        if (pt.lng > maxLng) maxLng = pt.lng;
      });
      var latSpan = Math.max(0.55, maxLat - minLat);
      var lngSpan = Math.max(1.1, maxLng - minLng);
      var padLat = latSpan * 0.42;
      var padLng = lngSpan * 0.28;
      return {
        minLat: minLat - padLat,
        maxLat: maxLat + padLat,
        minLng: minLng - padLng,
        maxLng: maxLng + padLng
      };
    }

    function renderMap(tr, liveOverride) {
      if (!svgMap || !tr || !Array.isArray(tr.route)) return;
      var W = 880, H = 340;
      var b = computeBounds(tr.route);

      function project(lat, lng) {
        var x = ((lng - b.minLng) / (b.maxLng - b.minLng)) * (W - 80) + 40;
        var y = ((b.maxLat - lat) / (b.maxLat - b.minLat)) * (H - 72) + 36;
        return [Number(x.toFixed(1)), Number(y.toFixed(1))];
      }

      // 1. Coastline polygons
      var islandsSvg = ISLAND_POLYGONS.map(function (poly) {
        var pts = poly.map(function (ll) { return project(ll[0], ll[1]).join(","); }).join(" ");
        return '<polygon points="' + pts + '" fill="#efede8" stroke="#d8d4cc" stroke-width="1.2"/>';
      }).join("");

      // 2. Route polylines (pending dashed + completed solid)
      var projectedStops = tr.route.map(function (s) {
        var xy = project(s.lat, s.lng);
        return { x: xy[0], y: xy[1], stop: s };
      });

      var allPts = projectedStops.map(function (p) { return p.x + "," + p.y; }).join(" ");
      var doneStops = projectedStops.slice(0, tr.currentIndex + 1);
      var livePos = liveOverride || tr.livePos || { lat: tr.route[tr.currentIndex].lat, lng: tr.route[tr.currentIndex].lng };
      var liveXY = project(livePos.lat, livePos.lng);

      var donePts = doneStops.map(function (p) { return p.x + "," + p.y; });
      donePts.push(liveXY[0] + "," + liveXY[1]);

      var routesSvg =
        '<polyline points="' + allPts + '" fill="none" stroke="#a8a49c" stroke-width="2" stroke-dasharray="5 5"/>' +
        '<polyline points="' + donePts.join(" ") + '" fill="none" stroke="#000000" stroke-width="2.8"/>';

      // 3. City checkpoint markers & staggered labels
      var stopsSvg = projectedStops.map(function (p, idx) {
        var isDone = idx <= tr.currentIndex;
        var isCurrent = idx === tr.currentIndex && !liveOverride;
        var labelY = (idx % 2 === 0) ? (p.y - 13) : (p.y + 21);
        return (
          '<g>' +
            '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + (isCurrent ? 6 : 4.5) + '" fill="' + (isDone ? "#000000" : "#ffffff") + '" stroke="#000000" stroke-width="1.8"/>' +
            '<text x="' + p.x + '" y="' + labelY + '" text-anchor="middle" font-family="Inter, Helvetica Neue, Arial, sans-serif" font-size="10" font-weight="' + (isDone ? "700" : "500") + '" fill="' + (isDone ? "#000000" : "#666666") + '">' +
              escapeHtml(p.stop.city.toUpperCase()) +
            '</text>' +
          '</g>'
        );
      }).join("");

      // 4. Live Pulsing GPS Courier Beacon
      var badgeText = (tr.isDelivered ? "TERKIRIM: " : "LIVE KURIR: ") + tr.currentCity.toUpperCase();
      var badgeW = Math.max(132, badgeText.length * 6.5 + 20);
      var bx = Math.min(W - badgeW - 10, Math.max(10, liveXY[0] - badgeW / 2));
      var by = Math.max(10, liveXY[1] - 42);

      var beaconSvg =
        '<g>' +
          '<circle cx="' + liveXY[0] + '" cy="' + liveXY[1] + '" r="15" fill="rgba(31,168,85,0.18)"/>' +
          '<circle cx="' + liveXY[0] + '" cy="' + liveXY[1] + '" r="7" fill="#1fa855" stroke="#ffffff" stroke-width="2"/>' +
          '<rect x="' + bx + '" y="' + by + '" width="' + badgeW + '" height="22" fill="#000000"/>' +
          '<text x="' + (bx + badgeW / 2) + '" y="' + (by + 14.5) + '" text-anchor="middle" font-family="Inter, Helvetica Neue, Arial, sans-serif" font-size="9.5" font-weight="600" letter-spacing="0.5" fill="#ffffff">' +
            escapeHtml(badgeText) +
          '</text>' +
        '</g>';

      svgMap.innerHTML = islandsSvg + routesSvg + stopsSvg + beaconSvg;

      // Update HUD coordinates & external OpenStreetMap deep link
      var latStr = Number(livePos.lat).toFixed(4);
      var lngStr = Number(livePos.lng).toFixed(4);
      if (hudCoords) hudCoords.textContent = latStr + ", " + lngStr;
      var activeStop = tr.route[tr.currentIndex] || tr.route[0];
      if (hudHub) hudHub.textContent = activeStop.hub;
      if (hudProgress) hudProgress.textContent = (tr.currentIndex + 1) + " / " + tr.route.length + " Titik";
      if (hudOsmLink) {
        hudOsmLink.href = "https://www.openstreetmap.org/?mlat=" + latStr + "&mlon=" + lngStr + "#map=12/" + latStr + "/" + lngStr;
      }
    }

    /* ---------- Smooth GPS Movement Between Previous & New City ---------- */
    function animateCourierTransition(fromPos, toPos, tr) {
      if (animFrame) cancelAnimationFrame(animFrame);
      var start = performance.now();
      var duration = 1150;

      function step(now) {
        var t = Math.min(1, (now - start) / duration);
        var eased = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
        animatedPos = {
          lat: fromPos.lat + (toPos.lat - fromPos.lat) * eased,
          lng: fromPos.lng + (toPos.lng - fromPos.lng) * eased
        };
        renderMap(tr, t < 1 ? animatedPos : null);
        if (t < 1) {
          animFrame = requestAnimationFrame(step);
        } else {
          animatedPos = null;
        }
      }
      animFrame = requestAnimationFrame(step);
    }

    /* ---------- Render Full Dashboard ---------- */
    function renderOrderDashboard(order, incomingNotif, prevPos) {
      currentOrder = order;
      var tr = order.tracking;
      emptyBox.hidden = true;
      dashboard.hidden = false;

      // Mark existing notifications as seen on initial load so only NEW hops pop toast
      if (!incomingNotif && Array.isArray(tr.notifications)) {
        tr.notifications.forEach(function (n) { seenNotifIds[n.id] = true; });
      }

      statAwb.textContent = tr.awb + " / " + order.id;
      statCourier.textContent = tr.courierName;
      statCurrentCity.textContent = tr.currentCity + (tr.isDelivered ? " (Diterima)" : "");
      statDestCity.textContent = order.customer.city;
      if (invoiceLink) invoiceLink.href = "invoice.html?id=" + encodeURIComponent(order.id);

      // Horizontal corridor stops
      corridorEl.innerHTML = tr.route.map(function (stop, idx) {
        var cls = idx < tr.currentIndex ? "is-done" : (idx === tr.currentIndex ? "is-current" : "is-pending");
        var stateLabel = idx < tr.currentIndex
          ? "Selesai Transit"
          : (idx === tr.currentIndex ? (tr.isDelivered ? "Paket Diterima" : "Posisi Paket Sekarang") : "Menunggu Kurir");
        return (
          '<div class="trk-stop ' + cls + '">' +
            '<div class="trk-stop__idx">Titik 0' + (idx + 1) + '</div>' +
            '<div class="trk-stop__city">' + escapeHtml(stop.city) + '</div>' +
            '<div class="trk-stop__state">' + escapeHtml(stateLabel) + '</div>' +
          '</div>'
        );
      }).join("");

      // Map (animate if moving from previous city!)
      if (prevPos && (prevPos.lat !== tr.livePos.lat || prevPos.lng !== tr.livePos.lng)) {
        animateCourierTransition(prevPos, tr.livePos, tr);
      } else {
        renderMap(tr, null);
      }

      // Timeline
      timelineEl.innerHTML = (tr.history || []).map(function (h, i) {
        return (
          '<li class="trk-tl-item' + (i === 0 ? ' is-latest' : '') + '">' +
            '<span class="trk-tl-dot" aria-hidden="true"></span>' +
            '<div class="trk-tl-time">' + escapeHtml(formatTimeId(h.timestamp)) + ' &middot; ' + escapeHtml(h.hub) + '</div>' +
            '<div class="trk-tl-title">' + escapeHtml(h.title) + '</div>' +
            '<div class="trk-tl-desc">' + escapeHtml(h.desc) + '</div>' +
            '<div class="trk-tl-coords">GPS: ' + Number(h.lat).toFixed(4) + ', ' + Number(h.lng).toFixed(4) + '</div>' +
          '</li>'
        );
      }).join("");

      // City arrival notifications feed
      var notifs = tr.notifications || [];
      ntfCountEl.textContent = notifs.length + " Notif";
      notifsEl.innerHTML = notifs.map(function (n, i) {
        return (
          '<li class="trk-notif-item' + (i === 0 ? ' is-fresh' : '') + '">' +
            '<div class="trk-notif-item__top">' +
              '<span class="trk-notif-item__badge">' + (n.type === "DELIVERED" ? "Tiba di Tujuan" : "Update Kota") + '</span>' +
              '<span>' + escapeHtml(formatTimeId(n.timestamp)) + '</span>' +
            '</div>' +
            '<div class="trk-notif-item__msg">' + escapeHtml(n.message) + '</div>' +
            '<div class="trk-notif-item__sub">' + escapeHtml(n.detail || "") + '</div>' +
          '</li>'
        );
      }).join("");

      // Buttons state
      if (nextCityBtn) {
        nextCityBtn.disabled = Boolean(tr.isDelivered);
        nextCityBtn.textContent = tr.isDelivered ? "Paket Sudah Tiba di Tujuan" : "Pindah Kota Berikutnya";
      }
      if (tr.isDelivered && autoDriving) {
        stopAutoDrive();
      }

      if (incomingNotif) {
        triggerCityArrivalAlert(incomingNotif);
      }

      // Highlight active quick button
      if (recentBar) {
        recentBar.querySelectorAll("[data-pick-order]").forEach(function (b) {
          b.classList.toggle("is-active", b.getAttribute("data-pick-order") === order.id);
        });
      }
    }

    /* ---------- Connect Real-Time SSE Stream ---------- */
    function connectSse(orderId) {
      if (eventSource) {
        try { eventSource.close(); } catch (e) {}
        eventSource = null;
      }
      if (!window.EventSource) return;

      eventSource = new EventSource("/api/tracking/stream?id=" + encodeURIComponent(orderId));
      eventSource.onmessage = function (ev) {
        try {
          var msg = JSON.parse(ev.data);
          if (msg.type === "CONNECTED" && sseText) {
            sseText.textContent = "Live Real-Time Terhubung";
          } else if (msg.type === "TRACKING_UPDATE" && currentOrder && msg.orderId === currentOrder.id) {
            var prevPos = currentOrder.tracking ? currentOrder.tracking.livePos : null;
            currentOrder.tracking = msg.tracking;
            currentOrder.status = msg.status;
            renderOrderDashboard(currentOrder, msg.notification, prevPos);
          }
        } catch (e) {}
      };
      eventSource.onerror = function () {
        if (sseText) sseText.textContent = "Menyambungkan Ulang...";
      };
    }

    /* ---------- Lookup Order by Invoice ID or AWB ---------- */
    function loadTracking(query) {
      var q = String(query || "").trim();
      if (!q) return;
      queryInput.value = q;

      var nextUrl = window.location.pathname + "?id=" + encodeURIComponent(q);
      window.history.replaceState(null, "", nextUrl);

      fetch("/api/tracking/" + encodeURIComponent(q))
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (!data || !data.ok || !data.order) {
            dashboard.hidden = true;
            emptyBox.hidden = false;
            emptyTitle.textContent = 'Resi atau Invoice "' + q + '" Tidak Ditemukan';
            emptySub.textContent = "Periksa kembali penulisan Nomor Invoice (RND-...) atau Nomor Resi pengiriman Anda.";
            return;
          }
          renderOrderDashboard(data.order, null, null);
          connectSse(data.order.id);
        })
        .catch(function () {
          dashboard.hidden = true;
          emptyBox.hidden = false;
          emptyTitle.textContent = "Gagal Memuat Data Pelacakan";
        });
    }

    /* ---------- Advance / Reset Courier Endpoint ---------- */
    function stepCourier(action) {
      if (!currentOrder) return Promise.resolve();
      var prevPos = currentOrder.tracking ? Object.assign({}, currentOrder.tracking.livePos) : null;
      return fetch("/api/tracking/" + encodeURIComponent(currentOrder.id) + "/advance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: action || "advance" })
      })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (data && data.ok && data.order) {
            renderOrderDashboard(data.order, data.notification, action === "reset" ? null : prevPos);
          }
        });
    }

    function stopAutoDrive() {
      autoDriving = false;
      if (autoDriveTimer) {
        clearInterval(autoDriveTimer);
        autoDriveTimer = null;
      }
      if (autoDriveBtn) {
        autoDriveBtn.textContent = "Mulai Live Jalan Otomatis";
      }
    }

    function toggleAutoDrive() {
      if (!currentOrder) return;
      if (autoDriving) {
        stopAutoDrive();
        return;
      }
      var applyStart = function () {
        autoDriving = true;
        if (autoDriveBtn) autoDriveBtn.textContent = "Hentikan Simulasi Otomatis";
        stepCourier("advance");
        autoDriveTimer = setInterval(function () {
          if (!currentOrder || currentOrder.tracking.isDelivered) {
            stopAutoDrive();
            return;
          }
          stepCourier("advance");
        }, 2800);
      };

      if (currentOrder.tracking.isDelivered) {
        stepCourier("reset").then(function () {
          setTimeout(applyStart, 600);
        });
      } else {
        applyStart();
      }
    }

    /* ---------- Bind UI Events ---------- */
    searchForm.addEventListener("submit", function (e) {
      e.preventDefault();
      stopAutoDrive();
      loadTracking(queryInput.value);
    });

    if (nextCityBtn) {
      nextCityBtn.addEventListener("click", function () {
        stopAutoDrive();
        stepCourier("advance");
      });
    }

    if (resetRouteBtn) {
      resetRouteBtn.addEventListener("click", function () {
        stopAutoDrive();
        stepCourier("reset");
      });
    }

    if (autoDriveBtn) {
      autoDriveBtn.addEventListener("click", toggleAutoDrive);
    }

    if (zoomCorridorBtn && zoomNusantaraBtn) {
      zoomCorridorBtn.addEventListener("click", function () {
        mapZoomMode = "corridor";
        zoomCorridorBtn.classList.add("is-active");
        zoomNusantaraBtn.classList.remove("is-active");
        if (currentOrder) renderMap(currentOrder.tracking, null);
      });
      zoomNusantaraBtn.addEventListener("click", function () {
        mapZoomMode = "nusantara";
        zoomNusantaraBtn.classList.add("is-active");
        zoomCorridorBtn.classList.remove("is-active");
        if (currentOrder) renderMap(currentOrder.tracking, null);
      });
    }

    if (browserNotifBtn) {
      browserNotifBtn.addEventListener("click", function () {
        if (!("Notification" in window)) {
          browserNotifBtn.textContent = "Notif Browser Tidak Didukung";
          return;
        }
        Notification.requestPermission().then(function (perm) {
          browserNotifEnabled = perm === "granted";
          browserNotifBtn.classList.toggle("is-active", browserNotifEnabled);
          browserNotifBtn.textContent = browserNotifEnabled ? "Notif Browser Aktif" : "Notif Ditolak";
        });
      });
    }

    /* ---------- Load Recent Orders Bar & Initial Query ---------- */
    var initialId = (new URLSearchParams(window.location.search).get("id") || "").trim();
    var simBar = document.getElementById("trk-sim-bar");

    fetch("/api/auth/me")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (me) {
        if (simBar && me && me.authenticated && me.panelUrl === "/admin") {
          simBar.hidden = false;
        }
      })
      .catch(function () {});

    fetch("/api/tracking")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        var list = (data && Array.isArray(data.orders)) ? data.orders : [];
        if (list.length > 0 && recentBar) {
          recentBar.hidden = false;
          recentBar.innerHTML =
            '<span>Pesanan Anda / Terbaru:</span>' +
            list.map(function (o) {
              return (
                '<button type="button" data-pick-order="' + escapeHtml(o.id) + '">' +
                  escapeHtml(o.id) + ' &middot; ' + escapeHtml(o.awb) + ' (' + escapeHtml(o.city) + ')' +
                '</button>'
              );
            }).join("");

          recentBar.querySelectorAll("[data-pick-order]").forEach(function (btn) {
            btn.addEventListener("click", function () {
              stopAutoDrive();
              loadTracking(btn.getAttribute("data-pick-order"));
            });
          });
        }

        if (initialId) {
          loadTracking(initialId);
        } else if (list.length > 0) {
          loadTracking(list[0].id);
        } else {
          emptyBox.hidden = false;
        }
      })
      .catch(function () {
        if (initialId) loadTracking(initialId);
        else emptyBox.hidden = false;
      });
  });
})();
