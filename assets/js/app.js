/* =========================================================
   ROT N DIRT — Stussy-Style Storefront Engine
   ========================================================= */
(function () {
  "use strict";

  var BAG_KEY = "rnd_bag_v1";
  var ANNOUNCE_KEY = "rnd_hide_announce";
  var CONTACT_EMAIL = "seanse857@gmail.com";

  var PRODUCTS = window.RND_PRODUCTS || [];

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

  function getParams() {
    return new URLSearchParams(window.location.search);
  }

  function findProduct(id) {
    for (var i = 0; i < PRODUCTS.length; i++) {
      if (PRODUCTS[i].id === id) return PRODUCTS[i];
    }
    return null;
  }

  function getSizeStock(p, sz) {
    if (!p) return 0;
    if (p.stock && typeof p.stock === "object" && p.stock[sz] != null) {
      return Math.max(0, Math.floor(Number(p.stock[sz]) || 0));
    }
    if (Array.isArray(p.soldOutSizes) && p.soldOutSizes.indexOf(sz) !== -1) return 0;
    return 10;
  }

  function getTotalStock(p) {
    if (!p) return 0;
    if (p.totalStock != null && !isNaN(Number(p.totalStock))) {
      return Math.max(0, Math.floor(Number(p.totalStock)));
    }
    var sizes = Array.isArray(p.sizes) && p.sizes.length ? p.sizes : ["Satu Ukuran"];
    return sizes.reduce(function (sum, sz) { return sum + getSizeStock(p, sz); }, 0);
  }

  function getBagQty(productId, size) {
    var bag = readBag();
    for (var i = 0; i < bag.length; i++) {
      if (bag[i].id === productId && bag[i].size === size) return Number(bag[i].qty) || 0;
    }
    return 0;
  }

  /* ---------- Bag Storage ---------- */
  function readBag() {
    try {
      var raw = localStorage.getItem(BAG_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function writeBag(items) {
    try {
      localStorage.setItem(BAG_KEY, JSON.stringify(items));
    } catch (e) {}
    renderBag();
  }

  function addToBag(productId, size, qty) {
    var p = findProduct(productId);
    if (!p) return false;
    var chosenSize = size || (p.sizes && p.sizes[0]) || "Satu Ukuran";
    var maxAvail = getSizeStock(p, chosenSize);
    if (maxAvail <= 0) {
      showToast("Maaf, stok ukuran " + chosenSize + " sudah habis.");
      return false;
    }
    var addQty = Math.max(1, parseInt(qty, 10) || 1);
    var bag = readBag();
    var found = false;
    for (var i = 0; i < bag.length; i++) {
      if (bag[i].id === productId && bag[i].size === chosenSize) {
        var nextQ = (bag[i].qty || 1) + addQty;
        if (nextQ > maxAvail) {
          bag[i].qty = maxAvail;
          showToast("Maksimal " + maxAvail + " pcs sesuai sisa stok ukuran " + chosenSize + ".");
        } else {
          bag[i].qty = nextQ;
        }
        found = true;
        break;
      }
    }
    if (!found) {
      bag.push({ id: productId, size: chosenSize, qty: Math.min(maxAvail, addQty) });
    }
    writeBag(bag);
    return true;
  }

  function updateBagQty(productId, size, delta) {
    var p = findProduct(productId);
    var maxAvail = p ? getSizeStock(p, size) : 20;
    var bag = readBag();
    var next = [];
    for (var i = 0; i < bag.length; i++) {
      var item = bag[i];
      if (item.id === productId && item.size === size) {
        var q = (item.qty || 1) + delta;
        if (delta > 0 && q > maxAvail) {
          showToast("Stok ukuran " + size + " hanya tersedia " + maxAvail + " pcs.");
          q = maxAvail;
        }
        if (q > 0) {
          item.qty = Math.min(maxAvail, q);
          next.push(item);
        }
      } else {
        next.push(item);
      }
    }
    writeBag(next);
  }

  function removeBagItem(productId, size) {
    var bag = readBag().filter(function (item) {
      return !(item.id === productId && item.size === size);
    });
    writeBag(bag);
  }

  function bagTotalCount(bag) {
    return bag.reduce(function (sum, item) {
      return findProduct(item.id) ? sum + (item.qty || 0) : sum;
    }, 0);
  }

  /* ---------- Toast ---------- */
  var toastTimer = null;
  function showToast(msg) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove("is-show");
    }, 2600);
  }

  /* ---------- Shell (Stussy Left Sidebar + Minimal Topbar + Bottom Line Footer) ---------- */
  function currentRouteInfo() {
    var path = (window.location.pathname.split("/").pop() || "index.html").toLowerCase();
    var cat = (getParams().get("cat") || "").toLowerCase();
    return { path: path, cat: cat };
  }

  function renderShell() {
    var route = currentRouteInfo();
    var sidebarEl = document.getElementById("site-sidebar");
    var topbarEl = document.getElementById("site-topbar");
    var footerEl = document.getElementById("site-footer");

    var isLegalPage =
      route.path === "privacy-policy.html" ||
      route.path === "refund-policy.html" ||
      route.path === "terms-and-conditions.html";

    if (sidebarEl) {
      var shopNav = [
        { href: "shop.html?cat=new",       key: "new",       label: "Terbaru" },
        { href: "shop.html",               key: "all",       label: "Semua" },
        { href: "shop.html?cat=kaos",      key: "kaos",      label: "Kaos" },
        { href: "shop.html?cat=outerwear", key: "outerwear", label: "Outerwear" },
        { href: "shop.html?cat=sweats",    key: "sweats",    label: "Sweats" },
        { href: "shop.html?cat=celana",    key: "celana",    label: "Celana" },
        { href: "shop.html?cat=beanie",    key: "beanie",    label: "Beanie" },
        { href: "shop.html?cat=topi",      key: "topi",      label: "Topi" },
        { href: "shop.html?cat=aksesoris", key: "aksesoris", label: "Aksesoris" }
      ];

      var logoSrc = (window.RND_MEDIA && window.RND_MEDIA.logo) || "assets/img/logo.svg";
      sidebarEl.innerHTML =
        '<div class="sidebar__top">' +
          '<a href="index.html" class="brand-logo" aria-label="Rot n Dirt">' +
            '<img src="' + escapeHtml(logoSrc) + '" alt="Rot n Dirt">' +
          '</a>' +
          '<button type="button" class="sidebar__close" id="menu-close">Tutup</button>' +
        '</div>' +
        '<nav class="sidebar__nav" aria-label="Navigasi utama">' +
          '<ul class="nav-list" id="sidebar-shop-list">' +
            shopNav.map(function (it) {
              var active = route.path === "shop.html" && ((it.key === "all" && (!route.cat || route.cat === "all")) || route.cat === it.key);
              return '<li><a href="' + it.href + '" data-nav-cat="' + it.key + '"' + (active ? ' class="is-active"' : '') + '>' + escapeHtml(it.label) + '</a></li>';
            }).join("") +
          '</ul>' +
          '<div class="nav-sep" aria-hidden="true">&mdash;</div>' +
          '<ul class="nav-list">' +
            '<li><a href="track.html"' + (route.path === "track.html" ? ' class="is-active"' : '') + '>Lacak Pesanan</a></li>' +
            '<li><a href="about.html"' + (route.path === "about.html" ? ' class="is-active"' : '') + '>Tentang</a></li>' +
            '<li><a href="support.html"' + (route.path === "support.html" ? ' class="is-active"' : '') + '>Bantuan</a></li>' +
            '<li><a href="account.html" id="sidebar-account-link"' + (route.path === "account.html" ? ' class="is-active"' : '') + '>Akun</a></li>' +
            '<li>' +
              '<button type="button" class="nav-toggle" id="legal-nav-toggle" aria-expanded="' + (isLegalPage ? "true" : "false") + '">Legal</button>' +
              '<ul class="nav-sub" id="legal-nav-sub"' + (isLegalPage ? "" : " hidden") + '>' +
                '<li><a href="privacy-policy.html"' + (route.path === "privacy-policy.html" ? ' class="is-active"' : '') + '>Kebijakan Privasi</a></li>' +
                '<li><a href="refund-policy.html"' + (route.path === "refund-policy.html" ? ' class="is-active"' : '') + '>Kebijakan Pengembalian</a></li>' +
                '<li><a href="terms-and-conditions.html"' + (route.path === "terms-and-conditions.html" ? ' class="is-active"' : '') + '>Syarat &amp; Ketentuan</a></li>' +
              '</ul>' +
            '</li>' +
          '</ul>' +
        '</nav>' +
        '<div class="sidebar__foot">ID / Rp</div>';
    }

    if (topbarEl) {
      var hideAnnounce = false;
      try { hideAnnounce = sessionStorage.getItem(ANNOUNCE_KEY) === "1"; } catch (e) {}
      var isShop = route.path === "shop.html";

      topbarEl.innerHTML =
        '<div class="topbar__left">' +
          '<button type="button" class="menu-btn" id="menu-toggle" aria-expanded="false" aria-controls="site-sidebar">Menu</button>' +
          (isShop
            ? '<button type="button" class="topbar__action" id="filter-toggle" aria-expanded="false" aria-controls="filter-panel">Filter</button>'
            : '<a href="shop.html" class="topbar__action">Belanja</a>') +
        '</div>' +
        '<div class="topbar__center">' +
          '<a href="index.html" class="brand-logo brand-logo--sm" aria-label="Rot n Dirt">' +
            '<img src="' + escapeHtml((window.RND_MEDIA && window.RND_MEDIA.logo) || "assets/img/logo.svg") + '" alt="Rot n Dirt">' +
          '</a>' +
          '<div class="announce" id="announce-bar"' + (hideAnnounce ? " hidden" : "") + '>' +
            '<a href="support.html">Gratis Ongkir Area Tegal &middot; Pengiriman Dunia</a>' +
            '<span class="announce__sep">-</span>' +
            '<button type="button" id="announce-hide">Tutup</button>' +
          '</div>' +
        '</div>' +
        '<div class="topbar__right">' +
          '<button type="button" id="search-toggle" aria-expanded="false" aria-controls="search-drawer">Cari</button>' +
          '<button type="button" id="bag-toggle" aria-expanded="false" aria-controls="bag-drawer">Tas<span id="bag-count"></span></button>' +
        '</div>';
    }

    if (footerEl) {
      footerEl.innerHTML =
        '<div class="footer__bar">' +
          '<nav class="footer__links" aria-label="Halaman kebijakan dan kontak">' +
            '<a href="privacy-policy.html"' + (route.path === "privacy-policy.html" ? ' class="is-active"' : '') + '>Kebijakan Privasi</a>' +
            '<a href="refund-policy.html"' + (route.path === "refund-policy.html" ? ' class="is-active"' : '') + '>Kebijakan Pengembalian</a>' +
            '<a href="terms-and-conditions.html"' + (route.path === "terms-and-conditions.html" ? ' class="is-active"' : '') + '>Syarat &amp; Ketentuan</a>' +
            '<a href="support.html"' + (route.path === "support.html" ? ' class="is-active"' : '') + '>Pengiriman &amp; Retur 30 Hari</a>' +
            '<a href="mailto:' + CONTACT_EMAIL + '">' + CONTACT_EMAIL + '</a>' +
          '</nav>' +
          '<div class="footer__right">' +
            '<span>Tegal, ID &mdash; Worldwide</span>' +
            '<span>&copy; ' + new Date().getFullYear() + ' ROT N DIRT</span>' +
          '</div>' +
        '</div>';
    }

    ensureDrawers();
    bindShellEvents();
    renderBag();
  }

  function ensureDrawers() {
    if (document.getElementById("bag-drawer")) return;
    var wrap = document.createElement("div");
    wrap.innerHTML =
      '<div class="overlay" id="site-overlay"></div>' +
      '<aside class="drawer" id="bag-drawer" role="dialog" aria-modal="true" aria-labelledby="bag-title">' +
        '<div class="drawer__head">' +
          '<span id="bag-title">Tas Belanja</span>' +
          '<button type="button" class="drawer__close" id="bag-close">Tutup</button>' +
        '</div>' +
        '<div class="drawer__body" id="bag-body"></div>' +
        '<div class="drawer__foot" id="bag-foot"></div>' +
      '</aside>' +
      '<section class="search" id="search-drawer" role="dialog" aria-modal="true" aria-label="Pencarian">' +
        '<div class="search__bar">' +
          '<form class="search__form" id="search-form" action="shop.html" method="get">' +
            '<label for="search-input" class="visually-hidden">Cari produk</label>' +
            '<input class="search__input" id="search-input" name="q" type="search" placeholder="CARI PRODUK..." autocomplete="off">' +
          '</form>' +
          '<button type="button" class="drawer__close" id="search-close">Tutup</button>' +
        '</div>' +
        '<div class="search__meta" id="search-hint"></div>' +
        '<div class="search__results" id="search-results"></div>' +
      '</section>' +
      '<div class="modal" id="size-modal" role="dialog" aria-modal="true" aria-labelledby="size-modal-title">' +
        '<div class="modal__card">' +
          '<div class="modal__head">' +
            '<span id="size-modal-title">Panduan Ukuran (CM)</span>' +
            '<button type="button" class="drawer__close" id="size-modal-close">Tutup</button>' +
          '</div>' +
          '<p style="font-size:11.5px;color:#333;line-height:1.6;">Potongan Rot n Dirt menggunakan siluet <strong>relaxed / boxy streetwear fit</strong>. Pilih ukuran normal Anda untuk jatuh longgar, atau turun satu ukuran untuk potongan lebih pas.</p>' +
          '<p class="modal__sub">Kaos</p>' +
          '<table class="size-table"><thead><tr><th>Ukuran</th><th>Lebar Dada</th><th>Panjang</th><th>Bahu</th></tr></thead>' +
            '<tbody>' +
              '<tr><td>S</td><td>53</td><td>69</td><td>50</td></tr>' +
              '<tr><td>M</td><td>56</td><td>72</td><td>52</td></tr>' +
              '<tr><td>L</td><td>59</td><td>74</td><td>54</td></tr>' +
              '<tr><td>XL</td><td>62</td><td>77</td><td>56</td></tr>' +
              '<tr><td>XXL</td><td>65</td><td>79</td><td>58</td></tr>' +
            '</tbody></table>' +
          '<p class="modal__sub">Sweats, Hoodie &amp; Outerwear</p>' +
          '<table class="size-table"><thead><tr><th>Ukuran</th><th>Lebar Dada</th><th>Panjang</th><th>Lengan</th></tr></thead>' +
            '<tbody>' +
              '<tr><td>S</td><td>56</td><td>67</td><td>60</td></tr>' +
              '<tr><td>M</td><td>59</td><td>70</td><td>62</td></tr>' +
              '<tr><td>L</td><td>62</td><td>73</td><td>63</td></tr>' +
              '<tr><td>XL</td><td>65</td><td>76</td><td>65</td></tr>' +
            '</tbody></table>' +
          '<p class="modal__sub">Celana</p>' +
          '<table class="size-table"><thead><tr><th>Ukuran</th><th>Pinggang</th><th>Panjang</th><th>Bukaan Kaki</th></tr></thead>' +
            '<tbody>' +
              '<tr><td>28</td><td>76</td><td>101</td><td>21</td></tr>' +
              '<tr><td>30</td><td>81</td><td>103</td><td>22</td></tr>' +
              '<tr><td>32</td><td>86</td><td>105</td><td>23</td></tr>' +
              '<tr><td>34</td><td>91</td><td>106</td><td>24</td></tr>' +
              '<tr><td>36</td><td>96</td><td>107</td><td>25</td></tr>' +
            '</tbody></table>' +
        '</div>' +
      '</div>' +
      '<div class="toast" id="toast" role="status" aria-live="polite"></div>';

    while (wrap.firstChild) {
      document.body.appendChild(wrap.firstChild);
    }
  }

  function closeAllPanels() {
    var overlay = document.getElementById("site-overlay");
    var bag = document.getElementById("bag-drawer");
    var search = document.getElementById("search-drawer");
    var sidebar = document.getElementById("site-sidebar");
    var modal = document.getElementById("size-modal");
    if (overlay) overlay.classList.remove("is-open");
    if (bag) bag.classList.remove("is-open");
    if (search) search.classList.remove("is-open");
    if (sidebar) sidebar.classList.remove("is-open");
    if (modal) modal.classList.remove("is-open");
    document.body.classList.remove("no-scroll");
  }

  function openBag() {
    closeAllPanels();
    renderBag();
    document.getElementById("site-overlay").classList.add("is-open");
    document.getElementById("bag-drawer").classList.add("is-open");
    document.body.classList.add("no-scroll");
  }

  function openSearch() {
    closeAllPanels();
    document.getElementById("site-overlay").classList.add("is-open");
    document.getElementById("search-drawer").classList.add("is-open");
    document.body.classList.add("no-scroll");
    var input = document.getElementById("search-input");
    renderInstantSearch(input.value);
    setTimeout(function () { input.focus(); }, 40);
  }

  function openMenu() {
    closeAllPanels();
    document.getElementById("site-overlay").classList.add("is-open");
    document.getElementById("site-sidebar").classList.add("is-open");
    document.body.classList.add("no-scroll");
  }

  function openSizeModal() {
    var modal = document.getElementById("size-modal");
    if (!modal) return;
    modal.classList.add("is-open");
    document.body.classList.add("no-scroll");
  }

  function bindShellEvents() {
    var bagToggle = document.getElementById("bag-toggle");
    var bagClose = document.getElementById("bag-close");
    var searchToggle = document.getElementById("search-toggle");
    var searchClose = document.getElementById("search-close");
    var menuToggle = document.getElementById("menu-toggle");
    var menuClose = document.getElementById("menu-close");
    var overlay = document.getElementById("site-overlay");
    var announceHide = document.getElementById("announce-hide");
    var legalToggle = document.getElementById("legal-nav-toggle");
    var searchInput = document.getElementById("search-input");
    var sizeModal = document.getElementById("size-modal");
    var sizeModalClose = document.getElementById("size-modal-close");

    if (bagToggle) bagToggle.addEventListener("click", openBag);
    if (bagClose) bagClose.addEventListener("click", closeAllPanels);
    if (searchToggle) searchToggle.addEventListener("click", openSearch);
    if (searchClose) searchClose.addEventListener("click", closeAllPanels);
    if (menuToggle) menuToggle.addEventListener("click", openMenu);
    if (menuClose) menuClose.addEventListener("click", closeAllPanels);
    if (overlay) overlay.addEventListener("click", closeAllPanels);
    if (sizeModalClose) sizeModalClose.addEventListener("click", closeAllPanels);
    if (sizeModal) {
      sizeModal.addEventListener("click", function (e) {
        if (e.target === sizeModal) closeAllPanels();
      });
    }

    if (announceHide) {
      announceHide.addEventListener("click", function () {
        var bar = document.getElementById("announce-bar");
        if (bar) bar.hidden = true;
        try { sessionStorage.setItem(ANNOUNCE_KEY, "1"); } catch (e) {}
      });
    }

    if (legalToggle) {
      legalToggle.addEventListener("click", function () {
        var sub = document.getElementById("legal-nav-sub");
        if (!sub) return;
        var nextOpen = sub.hidden;
        sub.hidden = !nextOpen;
        legalToggle.setAttribute("aria-expanded", nextOpen ? "true" : "false");
      });
    }

    if (searchInput) {
      searchInput.addEventListener("input", function () {
        renderInstantSearch(searchInput.value);
      });
    }

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeAllPanels();
    });
  }

  /* ---------- Stussy Minimal Product Card (Name + Price + Stock) ---------- */
  function productCardHtml(p) {
    var total = getTotalStock(p);
    var gallery = (Array.isArray(p.gallery) && p.gallery.length) ? p.gallery : [p.image];
    var mainImg = gallery[0] || p.image;
    var hoverImg = gallery.length > 1 ? gallery[1] : "";
    var stockHtml = "";
    if (total <= 0) {
      stockHtml = '<div class="card__stock is-out">Stok Habis</div>';
    } else if (total <= 5) {
      stockHtml = '<div class="card__stock is-low">Sisa ' + total + ' Stok</div>';
    } else {
      stockHtml = '<div class="card__stock">Stok: ' + total + '</div>';
    }

    return (
      '<a class="card' + (total <= 0 ? ' is-soldout' : '') + '" href="product.html?id=' + encodeURIComponent(p.id) + '">' +
        '<div class="card__media">' +
          '<img class="card__img-primary" src="' + escapeHtml(mainImg) + '" alt="' + escapeHtml(p.name + " - " + p.color) + '" loading="lazy">' +
          (hoverImg ? '<img class="card__img-hover" src="' + escapeHtml(hoverImg) + '" alt="' + escapeHtml(p.name + " - Tampak lain") + '" loading="lazy">' : '') +
        '</div>' +
        '<div class="card__info">' +
          '<div class="card__name">' + escapeHtml(p.name) + '</div>' +
          '<div class="card__price">' + formatRp(p.price) + '</div>' +
          stockHtml +
        '</div>' +
      '</a>'
    );
  }

  /* ---------- Bag Drawer ---------- */
  function renderBag() {
    var bag = readBag();
    var totalQty = bagTotalCount(bag);
    var countEl = document.getElementById("bag-count");
    if (countEl) {
      countEl.textContent = totalQty > 0 ? " (" + totalQty + ")" : "";
    }

    var bodyEl = document.getElementById("bag-body");
    var footEl = document.getElementById("bag-foot");
    if (!bodyEl || !footEl) return;

    var validBag = bag.filter(function (item) { return Boolean(findProduct(item.id)); });
    if (validBag.length === 0) {
      bodyEl.innerHTML =
        '<div class="bag-empty">' +
          '<p>Tas belanja Anda kosong.</p>' +
          '<a href="shop.html" class="btn">Lanjut Belanja</a>' +
        '</div>';
      footEl.innerHTML =
        '<p class="bag-note">Gratis ongkir area Tegal &middot; Pengiriman ke seluruh dunia &middot; Retur 30 hari.</p>';
      return;
    }

    var subtotal = 0;
    var rows = validBag.map(function (item) {
      var p = findProduct(item.id);
      if (!p) return "";
      var lineTotal = p.price * item.qty;
      subtotal += lineTotal;
      return (
        '<li class="line-item">' +
          '<a class="line-item__img" href="product.html?id=' + encodeURIComponent(p.id) + '">' +
            '<img src="' + escapeHtml(p.image) + '" alt="' + escapeHtml(p.name) + '">' +
          '</a>' +
          '<div class="line-item__info">' +
            '<div class="line-item__top">' +
              '<a class="line-item__name" href="product.html?id=' + encodeURIComponent(p.id) + '">' + escapeHtml(p.name) + '</a>' +
              '<span>' + formatRp(lineTotal) + '</span>' +
            '</div>' +
            '<div class="line-item__meta">' + escapeHtml(p.color) + ' / ' + escapeHtml(item.size) + '</div>' +
            '<div class="line-item__row">' +
              '<div class="qty-inline" aria-label="Jumlah">' +
                '<button type="button" data-bag-act="dec" data-id="' + escapeHtml(p.id) + '" data-size="' + escapeHtml(item.size) + '" aria-label="Kurangi">&minus;</button>' +
                '<span>' + item.qty + '</span>' +
                '<button type="button" data-bag-act="inc" data-id="' + escapeHtml(p.id) + '" data-size="' + escapeHtml(item.size) + '" aria-label="Tambah">+</button>' +
              '</div>' +
              '<button type="button" class="line-item__remove" data-bag-act="rm" data-id="' + escapeHtml(p.id) + '" data-size="' + escapeHtml(item.size) + '">Hapus</button>' +
            '</div>' +
          '</div>' +
        '</li>'
      );
    }).join("");

    bodyEl.innerHTML = '<ul class="line-items">' + rows + '</ul>';
    footEl.innerHTML =
      '<div class="subtotal"><span>Subtotal</span><span>' + formatRp(subtotal) + '</span></div>' +
      '<p class="bag-note">Area Tegal: COD / Kurir Lokal (Gratis Ongkir). Luar Tegal: Ekspedisi dihitung di halaman Checkout.</p>' +
      '<a href="checkout.html" class="btn btn--block" id="go-checkout-btn">Lanjut ke Checkout</a>';

    bodyEl.querySelectorAll("[data-bag-act]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var act = btn.getAttribute("data-bag-act");
        var id = btn.getAttribute("data-id");
        var sz = btn.getAttribute("data-size");
        if (act === "inc") updateBagQty(id, sz, 1);
        else if (act === "dec") updateBagQty(id, sz, -1);
        else if (act === "rm") removeBagItem(id, sz);
      });
    });
  }

  /* ---------- Search ---------- */
  function renderInstantSearch(query) {
    var box = document.getElementById("search-results");
    var hint = document.getElementById("search-hint");
    if (!box) return;
    var q = (query || "").trim().toLowerCase();
    var matches = !q
      ? PRODUCTS.slice(0, 6)
      : PRODUCTS.filter(function (p) {
          var hay = (p.name + " " + p.color + " " + p.categoryLabel + " " + p.description).toLowerCase();
          return hay.indexOf(q) !== -1;
        }).slice(0, 6);

    if (hint) {
      hint.textContent = !q
        ? (matches.length ? "Rilisan Terbaru" : "Belum ada produk di katalog")
        : (matches.length ? matches.length + " Hasil untuk \"" + query + "\"" : "Tidak ada hasil untuk \"" + query + "\"");
    }
    box.innerHTML = matches.map(productCardHtml).join("");
  }

  /* ---------- Home Page ---------- */
  function initHomePage() {
    var media = window.RND_MEDIA || {};

    var heroLink = document.getElementById("home-hero-link");
    var heroImg = document.getElementById("home-hero-img");
    var heroCaption = document.getElementById("home-hero-caption");
    var heroCta = document.getElementById("home-hero-cta");
    if (heroImg && media.heroImage) heroImg.src = media.heroImage;
    if (heroLink && media.heroLink) heroLink.href = media.heroLink;
    if (heroCaption && media.heroCaption) heroCaption.textContent = media.heroCaption;
    if (heroCta && media.heroLinkText) heroCta.textContent = media.heroLinkText;

    var aboutImg = document.getElementById("home-about-img");
    var aboutTextCard = document.getElementById("home-about-text-card");
    var aboutCaption = document.getElementById("home-about-caption");
    var aboutCta = document.getElementById("home-about-cta");
    if (aboutImg && media.aboutImage) {
      aboutImg.src = media.aboutImage;
      aboutImg.hidden = false;
      if (aboutTextCard) aboutTextCard.hidden = true;
    } else {
      if (aboutImg) aboutImg.hidden = true;
      if (aboutTextCard) aboutTextCard.hidden = false;
    }
    if (aboutCaption && media.aboutCaption) aboutCaption.textContent = media.aboutCaption;
    if (aboutCta && media.aboutLinkText) aboutCta.textContent = media.aboutLinkText;

    var grid = document.getElementById("home-featured-grid");
    if (!grid) return;

    var picks = PRODUCTS.filter(function (p) { return p.featured !== false; }).slice(0, 8);
    if (!picks.length) picks = PRODUCTS.slice(0, 8);

    if (picks.length === 0) {
      grid.innerHTML =
        '<div class="empty-state" style="grid-column:1 / -1;padding:42px 0;">' +
          '<p>Koleksi terbaru segera hadir.</p>' +
          '<a href="shop.html" class="btn btn--outline">Lihat Katalog</a>' +
        '</div>';
    } else {
      grid.innerHTML = picks.map(productCardHtml).join("");
    }

    var spotTile = document.getElementById("home-spotlight-tile");
    var spotImg = document.getElementById("home-spotlight-img");
    var spotLabel = document.getElementById("home-spotlight-label");
    var spotCta = document.getElementById("home-spotlight-cta");
    if (spotTile && spotImg && spotLabel) {
      if (media.spotlightAutoProduct !== false && picks.length > 0) {
        var lead = picks[0];
        spotTile.href = "product.html?id=" + encodeURIComponent(lead.id);
        spotImg.src = lead.image;
        spotImg.alt = lead.name;
        spotLabel.textContent = lead.name + " — " + lead.color;
        if (spotCta) spotCta.textContent = "Belanja";
      } else {
        if (media.spotlightLink) spotTile.href = media.spotlightLink;
        if (media.spotlightImage) spotImg.src = media.spotlightImage;
        if (media.spotlightCaption) spotLabel.textContent = media.spotlightCaption;
        if (spotCta && media.spotlightLinkText) spotCta.textContent = media.spotlightLinkText;
      }
    }
  }

  function initAboutPage() {
    var img = document.getElementById("about-page-img");
    var wrap = document.getElementById("about-page-media");
    var split = document.getElementById("about-page-split");
    var media = window.RND_MEDIA || {};
    if (img && media.aboutImage) {
      img.src = media.aboutImage;
      if (wrap) wrap.hidden = false;
      if (split) split.classList.remove("is-text-only");
    } else {
      if (wrap) wrap.hidden = true;
      if (split) split.classList.add("is-text-only");
    }
  }

  /* ---------- Shop Page (Direct Stussy Grid + Collapsible Filter Panel) ---------- */
  function matchesCategory(product, catKey) {
    if (!catKey || catKey === "all") return true;
    if (catKey === "new") return Boolean(product.isNew);
    if (catKey === "beanie") return product.id.indexOf("beanie") !== -1;
    if (catKey === "topi") return product.category === "topi" && product.id.indexOf("beanie") === -1;
    return product.category === catKey;
  }

  function initShopPage() {
    var gridEl = document.getElementById("shop-grid");
    if (!gridEl) return;

    var filterPanel = document.getElementById("filter-panel");
    var filterToggle = document.getElementById("filter-toggle");
    var activeBar = document.getElementById("active-filter-bar");
    var emptyEl = document.getElementById("shop-empty");

    var params = getParams();
    var state = {
      cat: (params.get("cat") || "all").toLowerCase(),
      size: params.get("size") || "",
      sort: params.get("sort") || "featured",
      q: (params.get("q") || "").trim()
    };

    var catNames = {
      all: "Semua Produk",
      new: "Terbaru",
      kaos: "Kaos",
      outerwear: "Outerwear",
      sweats: "Sweats",
      celana: "Celana",
      beanie: "Beanie",
      topi: "Topi",
      aksesoris: "Aksesoris"
    };

    if (filterToggle && filterPanel) {
      filterToggle.addEventListener("click", function () {
        var open = filterPanel.hidden;
        filterPanel.hidden = !open;
        filterToggle.setAttribute("aria-expanded", open ? "true" : "false");
        filterToggle.textContent = open ? "Tutup Filter" : "Filter";
      });
    }

    function syncUrlAndSidebar() {
      var next = new URLSearchParams();
      if (state.cat && state.cat !== "all") next.set("cat", state.cat);
      if (state.size) next.set("size", state.size);
      if (state.sort && state.sort !== "featured") next.set("sort", state.sort);
      if (state.q) next.set("q", state.q);
      var qs = next.toString();
      window.history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : ""));

      document.querySelectorAll("#sidebar-shop-list a[data-nav-cat]").forEach(function (a) {
        var key = a.getAttribute("data-nav-cat");
        a.classList.toggle("is-active", key === state.cat);
      });
    }

    function renderFilterControls() {
      if (!filterPanel) return;
      var sizeChoices = ["S", "M", "L", "XL", "XXL", "28", "30", "32", "34", "36", "Satu Ukuran"];
      var sortChoices = [
        { id: "featured",   label: "Pilihan" },
        { id: "newest",     label: "Terbaru" },
        { id: "price-asc",  label: "Harga: Rendah - Tinggi" },
        { id: "price-desc", label: "Harga: Tinggi - Rendah" }
      ];
      var catChoices = Object.keys(catNames);

      filterPanel.innerHTML =
        '<div class="filter-group">' +
          '<div class="filter-group__title">Kategori</div>' +
          '<ul class="filter-opts">' +
            catChoices.map(function (k) {
              return '<li><button type="button" data-f-cat="' + k + '"' + (state.cat === k ? ' class="is-active"' : '') + '>' + escapeHtml(catNames[k]) + '</button></li>';
            }).join("") +
          '</ul>' +
        '</div>' +
        '<div class="filter-group">' +
          '<div class="filter-group__title">Ukuran</div>' +
          '<ul class="filter-opts">' +
            sizeChoices.map(function (sz) {
              return '<li><button type="button" data-f-size="' + escapeHtml(sz) + '"' + (state.size === sz ? ' class="is-active"' : '') + '>' + escapeHtml(sz) + '</button></li>';
            }).join("") +
          '</ul>' +
        '</div>' +
        '<div class="filter-group">' +
          '<div class="filter-group__title">Urutkan</div>' +
          '<ul class="filter-opts">' +
            sortChoices.map(function (s) {
              return '<li><button type="button" data-f-sort="' + s.id + '"' + (state.sort === s.id ? ' class="is-active"' : '') + '>' + escapeHtml(s.label) + '</button></li>';
            }).join("") +
          '</ul>' +
        '</div>' +
        '<div class="filter-panel__end">' +
          '<button type="button" class="filter-clear" id="filter-reset-btn">Reset</button>' +
        '</div>';

      filterPanel.querySelectorAll("[data-f-cat]").forEach(function (b) {
        b.addEventListener("click", function () {
          state.cat = b.getAttribute("data-f-cat");
          syncUrlAndSidebar();
          renderShop();
        });
      });
      filterPanel.querySelectorAll("[data-f-size]").forEach(function (b) {
        b.addEventListener("click", function () {
          var v = b.getAttribute("data-f-size");
          state.size = state.size === v ? "" : v;
          syncUrlAndSidebar();
          renderShop();
        });
      });
      filterPanel.querySelectorAll("[data-f-sort]").forEach(function (b) {
        b.addEventListener("click", function () {
          state.sort = b.getAttribute("data-f-sort");
          syncUrlAndSidebar();
          renderShop();
        });
      });
      var resetBtn = document.getElementById("filter-reset-btn");
      if (resetBtn) {
        resetBtn.addEventListener("click", function () {
          state.cat = "all";
          state.size = "";
          state.sort = "featured";
          state.q = "";
          syncUrlAndSidebar();
          renderShop();
        });
      }
    }

    function renderShop() {
      renderFilterControls();
      document.title = (catNames[state.cat] || "Belanja") + " — Rot n Dirt";

      var list = PRODUCTS.filter(function (p) {
        if (!matchesCategory(p, state.cat)) return false;
        if (state.size) {
          var hasSize = p.sizes.indexOf(state.size) !== -1 && (p.soldOutSizes || []).indexOf(state.size) === -1;
          if (!hasSize) return false;
        }
        if (state.q) {
          var hay = (p.name + " " + p.color + " " + p.categoryLabel + " " + p.description).toLowerCase();
          if (hay.indexOf(state.q.toLowerCase()) === -1) return false;
        }
        return true;
      });

      if (state.sort === "price-asc") {
        list.sort(function (a, b) { return a.price - b.price; });
      } else if (state.sort === "price-desc") {
        list.sort(function (a, b) { return b.price - a.price; });
      } else if (state.sort === "newest") {
        list.sort(function (a, b) { return (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0); });
      }

      var hasExtras = Boolean(state.q || state.size);
      if (activeBar) {
        if (hasExtras) {
          var parts = [];
          if (state.q) parts.push('Pencarian: "' + escapeHtml(state.q) + '"');
          if (state.size) parts.push("Ukuran: " + escapeHtml(state.size));
          activeBar.hidden = false;
          activeBar.innerHTML =
            '<span>' + parts.join(" &middot; ") + ' (' + list.length + ')</span>' +
            '<button type="button" id="clear-extra-filters">Hapus Filter</button>';
          var clr = document.getElementById("clear-extra-filters");
          if (clr) {
            clr.addEventListener("click", function () {
              state.q = "";
              state.size = "";
              syncUrlAndSidebar();
              renderShop();
            });
          }
        } else {
          activeBar.hidden = true;
        }
      }

      if (list.length === 0) {
        gridEl.innerHTML = "";
        if (emptyEl) {
          var emptyMsg = emptyEl.querySelector("p");
          var resetBtn = document.getElementById("shop-reset");
          if (PRODUCTS.length === 0) {
            if (emptyMsg) emptyMsg.textContent = "Belum ada produk di katalog. Koleksi terbaru segera hadir.";
            if (resetBtn) resetBtn.hidden = true;
          } else {
            if (emptyMsg) emptyMsg.textContent = "Tidak ada produk yang cocok dengan filter ini.";
            if (resetBtn) resetBtn.hidden = false;
          }
          emptyEl.hidden = false;
        }
      } else {
        if (emptyEl) emptyEl.hidden = true;
        gridEl.innerHTML = list.map(productCardHtml).join("");
      }
    }

    var emptyReset = document.getElementById("shop-reset");
    if (emptyReset) {
      emptyReset.addEventListener("click", function () {
        state.cat = "all";
        state.size = "";
        state.sort = "featured";
        state.q = "";
        syncUrlAndSidebar();
        renderShop();
      });
    }

    renderShop();
  }

  /* ---------- Product Detail Page (Stussy Split Stack) ---------- */
  function initProductPage() {
    var root = document.getElementById("pdp-root");
    if (!root) return;

    var id = getParams().get("id") || (PRODUCTS[0] && PRODUCTS[0].id);
    var product = findProduct(id);

    if (!product) {
      var relSection = document.getElementById("pdp-related-section");
      if (relSection) relSection.hidden = true;
      root.innerHTML =
        '<div class="empty-state">' +
          '<p>Produk tidak ditemukan.</p>' +
          '<a href="shop.html" class="btn">Kembali ke Katalog</a>' +
        '</div>';
      return;
    }

    document.title = product.name + " — Rot n Dirt";
    var ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute("content", product.name + " — Rot n Dirt");
    var ogImg = document.querySelector('meta[property="og:image"]');
    if (ogImg && product.image) ogImg.setAttribute("content", "/" + product.image.replace(/^\//, ""));

    // Highlight matching category in left Stussy sidebar
    var sidebarCatKey = product.id.indexOf("beanie") !== -1 ? "beanie" : product.category;
    document.querySelectorAll("#sidebar-shop-list a[data-nav-cat]").forEach(function (a) {
      a.classList.toggle("is-active", a.getAttribute("data-nav-cat") === sidebarCatKey);
    });

    var siblings = product.group
      ? PRODUCTS.filter(function (p) { return p.group === product.group; })
      : [product];

    var availSizes = product.sizes.filter(function (s) {
      return getSizeStock(product, s) > 0;
    });
    var totalStock = getTotalStock(product);
    var selectedSize = availSizes.length === 1 ? availSizes[0] : "";
    var qty = 1;

    function stockBannerData(sz) {
      if (totalStock <= 0) return { cls: "pdp__stock is-out", text: "Stok Habis" };
      if (!sz) {
        return {
          cls: totalStock <= 5 ? "pdp__stock is-low" : "pdp__stock",
          text: "Total Stok Tersedia: " + totalStock + " pcs — Pilih ukuran"
        };
      }
      var sQty = getSizeStock(product, sz);
      if (sQty <= 0) return { cls: "pdp__stock is-out", text: "Stok Ukuran " + sz + " Habis" };
      if (sQty <= 3) return { cls: "pdp__stock is-low", text: "Stok Ukuran " + sz + ": Tersisa " + sQty + " pcs" };
      return { cls: "pdp__stock", text: "Stok Ukuran " + sz + ": Tersedia " + sQty + " pcs" };
    }

    var initStock = stockBannerData(selectedSize);
    var gallery = (Array.isArray(product.gallery) && product.gallery.length) ? product.gallery : [product.image];
    var hasMultiPhotos = gallery.length > 1;
    var galleryHtml =
      '<div class="pdp__gallery">' +
        '<div class="pdp__frame">' +
          '<img id="pdp-main-img" src="' + escapeHtml(gallery[0]) + '" alt="' + escapeHtml(product.name + " - Foto utama") + '">' +
        '</div>' +
        (hasMultiPhotos
          ? '<div class="pdp__img-thumbs" id="pdp-img-thumbs" aria-label="Galeri foto produk">' +
              gallery.map(function (src, idx) {
                return (
                  '<button type="button" class="pdp__img-thumb' + (idx === 0 ? ' is-active' : '') + '" data-gallery-idx="' + idx + '" aria-label="Foto ' + (idx + 1) + '">' +
                    '<img src="' + escapeHtml(src) + '" alt="' + escapeHtml(product.name + " - Foto " + (idx + 1)) + '" loading="lazy">' +
                  '</button>'
                );
              }).join("") +
            '</div>'
          : '<div class="pdp__frame pdp__frame--detail">' +
              '<img src="' + escapeHtml(gallery[0]) + '" alt="' + escapeHtml(product.name + " - Detail tekstur dan material") + '" loading="lazy">' +
            '</div>') +
      '</div>';

    root.innerHTML =
      '<div class="pdp">' +
        galleryHtml +
        '<div class="pdp__info">' +
          '<h1 class="pdp__title">' + escapeHtml(product.name) + '</h1>' +
          '<div class="pdp__price">' + formatRp(product.price) + '</div>' +
          '<div class="pdp__color">' + escapeHtml(product.color) + '</div>' +
          '<div class="' + initStock.cls + '" id="pdp-stock-status">' + escapeHtml(initStock.text) + '</div>' +
          (siblings.length > 1
            ? '<div class="pdp__thumbs" aria-label="Pilihan warna">' +
                siblings.map(function (s) {
                  return (
                    '<a class="pdp__thumb' + (s.id === product.id ? ' is-active' : '') + '" href="product.html?id=' + encodeURIComponent(s.id) + '" title="' + escapeHtml(s.color) + '">' +
                      '<img src="' + escapeHtml(s.image) + '" alt="' + escapeHtml(s.color) + '">' +
                    '</a>'
                  );
                }).join("") +
              '</div>'
            : '') +
          '<div class="pdp__sizes-head">' +
            '<span>Ukuran' + (selectedSize ? ': ' + escapeHtml(selectedSize) : '') + '</span>' +
            (product.sizeType !== "onesize"
              ? '<button type="button" id="open-size-guide">Panduan Ukuran</button>'
              : '') +
          '</div>' +
          '<div class="pdp__sizes" id="pdp-sizes">' +
            product.sizes.map(function (sz) {
              var sQty = getSizeStock(product, sz);
              var sold = sQty <= 0;
              var sel = sz === selectedSize;
              return (
                '<button type="button" class="size-btn' + (sel ? ' is-selected' : '') + '" data-size="' + escapeHtml(sz) + '"' + (sold ? ' disabled title="Stok habis"' : '') + '>' +
                  escapeHtml(sz) + ' <span class="size-qty">(' + sQty + ')</span>' +
                '</button>'
              );
            }).join("") +
          '</div>' +
          '<div class="pdp__hint" id="pdp-hint" aria-live="polite"></div>' +
          '<div class="pdp__action-row">' +
            '<div class="pdp__qty" aria-label="Jumlah beli">' +
              '<button type="button" id="pdp-qty-dec" aria-label="Kurangi">&minus;</button>' +
              '<span id="pdp-qty-val">1</span>' +
              '<button type="button" id="pdp-qty-inc" aria-label="Tambah">+</button>' +
            '</div>' +
            '<button type="button" class="btn btn--block" id="add-bag-btn"' + (totalStock <= 0 ? ' disabled' : '') + '>' +
              (totalStock <= 0 ? 'Stok Habis' : 'Tambah ke Tas') +
            '</button>' +
          '</div>' +
          '<p class="pdp__ship-note">Gratis ongkir area Tegal &middot; Pengiriman ke seluruh dunia</p>' +
          '<p class="pdp__desc">' + escapeHtml(product.description) + '</p>' +
          '<div class="acc">' +
            '<details open>' +
              '<summary>Rincian Produk</summary>' +
              '<div class="acc__body"><ul>' +
                product.specs.map(function (sp) { return '<li>' + escapeHtml(sp) + '</li>'; }).join("") +
              '</ul></div>' +
            '</details>' +
            '<details>' +
              '<summary>Pengiriman &amp; Pengembalian 30 Hari</summary>' +
              '<div class="acc__body">' +
                '<p>Gratis ongkos kirim untuk wilayah Tegal. Tarif pengiriman domestik luar Tegal dan internasional dihitung saat checkout.</p>' +
                '<p>Pengembalian diterima dalam 30 hari sejak pesanan tiba (kondisi belum dipakai dengan tag asli utuh). Lihat <a class="u-link" href="refund-policy.html">Kebijakan Pengembalian</a>.</p>' +
              '</div>' +
            '</details>' +
          '</div>' +
        '</div>' +
      '</div>';

    var relSection = document.getElementById("pdp-related-section");
    var relGrid = document.getElementById("related-grid");
    if (relGrid) {
      var related = PRODUCTS.filter(function (p) { return p.id !== product.id && p.category === product.category; });
      var others = PRODUCTS.filter(function (p) { return p.id !== product.id && p.category !== product.category; });
      var relList = related.concat(others).slice(0, 4);
      if (relSection) relSection.hidden = relList.length === 0;
      relGrid.innerHTML = relList.map(productCardHtml).join("");
    }

    var hintEl = document.getElementById("pdp-hint");
    var stockStatusEl = document.getElementById("pdp-stock-status");
    var sizeHeadSpan = root.querySelector(".pdp__sizes-head span");
    var qtyValEl = document.getElementById("pdp-qty-val");
    var qtyDecBtn = document.getElementById("pdp-qty-dec");
    var qtyIncBtn = document.getElementById("pdp-qty-inc");
    var addBtn = document.getElementById("add-bag-btn");

    function updateQtyDisplay() {
      var maxForSize = selectedSize ? Math.max(1, getSizeStock(product, selectedSize)) : Math.max(1, totalStock);
      if (qty > maxForSize) qty = maxForSize;
      if (qtyValEl) qtyValEl.textContent = String(qty);
    }

    root.querySelectorAll("#pdp-sizes .size-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (btn.disabled) return;
        selectedSize = btn.getAttribute("data-size");
        root.querySelectorAll("#pdp-sizes .size-btn").forEach(function (b) {
          b.classList.toggle("is-selected", b === btn);
        });
        if (sizeHeadSpan) sizeHeadSpan.textContent = "Ukuran: " + selectedSize;
        if (hintEl) hintEl.textContent = "";
        var sd = stockBannerData(selectedSize);
        if (stockStatusEl) {
          stockStatusEl.className = sd.cls;
          stockStatusEl.textContent = sd.text;
        }
        updateQtyDisplay();
      });
    });

    if (qtyDecBtn) {
      qtyDecBtn.addEventListener("click", function () {
        qty = Math.max(1, qty - 1);
        updateQtyDisplay();
      });
    }
    if (qtyIncBtn) {
      qtyIncBtn.addEventListener("click", function () {
        var maxAllowed = selectedSize ? getSizeStock(product, selectedSize) : totalStock;
        if (qty >= maxAllowed) {
          if (hintEl) hintEl.textContent = "Maksimal sesuai sisa stok (" + maxAllowed + " pcs).";
          return;
        }
        qty += 1;
        if (hintEl) hintEl.textContent = "";
        updateQtyDisplay();
      });
    }

    var sizeGuideBtn = document.getElementById("open-size-guide");
    if (sizeGuideBtn) sizeGuideBtn.addEventListener("click", openSizeModal);

    var mainImgEl = document.getElementById("pdp-main-img");
    var thumbStrip = document.getElementById("pdp-img-thumbs");
    if (mainImgEl && thumbStrip) {
      thumbStrip.querySelectorAll("[data-gallery-idx]").forEach(function (tBtn) {
        tBtn.addEventListener("click", function () {
          var idx = Number(tBtn.getAttribute("data-gallery-idx")) || 0;
          if (gallery[idx]) {
            mainImgEl.src = gallery[idx];
            mainImgEl.alt = product.name + " - Foto " + (idx + 1);
          }
          thumbStrip.querySelectorAll("[data-gallery-idx]").forEach(function (b) {
            b.classList.toggle("is-active", b === tBtn);
          });
        });
      });
    }

    if (addBtn) {
      addBtn.addEventListener("click", function () {
        if (totalStock <= 0) return;
        if (!selectedSize) {
          if (hintEl) hintEl.textContent = "Pilih ukuran terlebih dahulu";
          return;
        }
        var maxAvail = getSizeStock(product, selectedSize);
        var inBag = getBagQty(product.id, selectedSize);
        if (inBag >= maxAvail) {
          if (hintEl) hintEl.textContent = "Semua stok ukuran " + selectedSize + " (" + maxAvail + " pcs) sudah ada di tas Anda.";
          return;
        }
        if (addToBag(product.id, selectedSize, qty)) {
          openBag();
        }
      });
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    renderShell();
    initHomePage();
    initAboutPage();
    initShopPage();
    initProductPage();
  });
})();
