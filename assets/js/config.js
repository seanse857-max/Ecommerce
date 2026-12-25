/* =========================================================
   KONFIGURASI CHECKOUT ROT N DIRT
   ---------------------------------------------------------
   Anda dapat mengubah nomor WhatsApp Admin di file `.env`
   (WHATSAPP_NUMBER=...) atau langsung pada nilai default di
   bawah ini. Format: gunakan awalan 62 tanpa tanda + / spasi.
   Contoh: "6281234567890"
   ========================================================= */
window.RND_CONFIG = {
  whatsappNumber: "6281234567890",
  storeName: "Rot n Dirt",
  contactEmail: "seanse857@gmail.com",

  // Tarif simulasi ongkir flat-rate untuk Luar Kota Tegal
  couriers: [
    {
      id: "jne-reg",
      name: "JNE Regular",
      eta: "2-3 hari",
      label: "JNE Regular (2-3 hari)",
      cost: 20000
    },
    {
      id: "jnt-exp",
      name: "J&T Express",
      eta: "2-3 hari",
      label: "J&T Express (2-3 hari)",
      cost: 22000
    },
    {
      id: "sicepat-best",
      name: "SiCepat BEST",
      eta: "1-2 hari",
      label: "SiCepat BEST (1-2 hari)",
      cost: 30000
    }
  ],

  // Pilihan Metode Pembayaran Standar (Luar Kota Tegal)
  paymentMethods: [
    {
      id: "va-bca",
      group: "Transfer Bank",
      name: "Transfer Bank BCA",
      desc: "Transfer nominal invoice ke rekening BCA toko & konfirmasi via WhatsApp",
      vaPrefix: "BCA"
    },
    {
      id: "va-mandiri",
      group: "Transfer Bank",
      name: "Transfer Bank Mandiri",
      desc: "Transfer melalui Livin' / ATM Mandiri & konfirmasi via WhatsApp Admin",
      vaPrefix: "MDR"
    },
    {
      id: "va-bni",
      group: "Transfer Bank",
      name: "Transfer Bank BNI",
      desc: "Transfer ke rekening BNI / kode invoice & konfirmasi via WhatsApp Admin",
      vaPrefix: "BNI"
    },
    {
      id: "ewallet-qris",
      group: "E-Wallet & QRIS",
      name: "QRIS / GoPay / OVO / DANA / ShopeePay",
      desc: "Scan kode QRIS resmi toko & kirim bukti pembayaran ke WhatsApp Admin",
      vaPrefix: "QRIS"
    },
    {
      id: "payment-gateway",
      group: "Konfirmasi Pembayaran Lainnya",
      name: "Kartu Debit / Kredit / Link Pembayaran Admin",
      desc: "Admin akan mengirimkan tautan pembayaran terenkripsi melalui WhatsApp",
      vaPrefix: "PAY"
    }
  ],

  // Daftar Kota / Kabupaten (Area Tegal + Kota-kota di Indonesia)
  cities: [
    { name: "Kota Tegal", province: "Jawa Tengah", isTegal: true },
    { name: "Kabupaten Tegal", province: "Jawa Tengah", isTegal: true },
    { name: "Jakarta Pusat", province: "DKI Jakarta", isTegal: false },
    { name: "Jakarta Selatan", province: "DKI Jakarta", isTegal: false },
    { name: "Jakarta Barat", province: "DKI Jakarta", isTegal: false },
    { name: "Jakarta Timur", province: "DKI Jakarta", isTegal: false },
    { name: "Jakarta Utara", province: "DKI Jakarta", isTegal: false },
    { name: "Kota Bandung", province: "Jawa Barat", isTegal: false },
    { name: "Kabupaten Bandung", province: "Jawa Barat", isTegal: false },
    { name: "Kota Semarang", province: "Jawa Tengah", isTegal: false },
    { name: "Kota Surabaya", province: "Jawa Timur", isTegal: false },
    { name: "Kota Yogyakarta", province: "DI Yogyakarta", isTegal: false },
    { name: "Kabupaten Sleman", province: "DI Yogyakarta", isTegal: false },
    { name: "Kota Surakarta (Solo)", province: "Jawa Tengah", isTegal: false },
    { name: "Kota Malang", province: "Jawa Timur", isTegal: false },
    { name: "Kabupaten Brebes", province: "Jawa Tengah", isTegal: false },
    { name: "Kabupaten Pemalang", province: "Jawa Tengah", isTegal: false },
    { name: "Kota Pekalongan", province: "Jawa Tengah", isTegal: false },
    { name: "Kota Purwokerto (Banyumas)", province: "Jawa Tengah", isTegal: false },
    { name: "Kota Cirebon", province: "Jawa Barat", isTegal: false },
    { name: "Kota Bogor", province: "Jawa Barat", isTegal: false },
    { name: "Kota Depok", province: "Jawa Barat", isTegal: false },
    { name: "Kota Tangerang", province: "Banten", isTegal: false },
    { name: "Kota Tangerang Selatan", province: "Banten", isTegal: false },
    { name: "Kota Bekasi", province: "Jawa Barat", isTegal: false },
    { name: "Kota Denpasar", province: "Bali", isTegal: false },
    { name: "Kota Medan", province: "Sumatera Utara", isTegal: false },
    { name: "Kota Palembang", province: "Sumatera Selatan", isTegal: false },
    { name: "Kota Makassar", province: "Sulawesi Selatan", isTegal: false },
    { name: "Kota Balikpapan", province: "Kalimantan Timur", isTegal: false },
    { name: "Kota Banjarmasin", province: "Kalimantan Selatan", isTegal: false },
    { name: "International / Luar Negeri", province: "Worldwide Shipping (DHL / EMS)", isTegal: false, isInternational: true }
  ]
};
