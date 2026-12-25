const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");

const PUBLIC_FILES = [
  "404.html",
  "about.html",
  "account.html",
  "checkout.html",
  "index.html",
  "invoice.html",
  "privacy-policy.html",
  "product.html",
  "refund-policy.html",
  "robots.txt",
  "shop.html",
  "support.html",
  "terms-and-conditions.html",
  "track.html"
];

const DEFAULT_CATEGORIES = [
  { id: "all",       label: "Semua Produk" },
  { id: "new",       label: "Terbaru" },
  { id: "kaos",      label: "Kaos" },
  { id: "sweats",    label: "Sweats & Hoodie" },
  { id: "outerwear", label: "Jaket & Outerwear" },
  { id: "celana",    label: "Celana" },
  { id: "topi",      label: "Topi & Beanie" },
  { id: "aksesoris", label: "Aksesoris" }
];

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

for (const file of PUBLIC_FILES) {
  const src = path.join(ROOT, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(OUT, file));
  }
}

const assetsSrc = path.join(ROOT, "assets");
if (fs.existsSync(assetsSrc)) {
  copyRecursive(assetsSrc, path.join(OUT, "assets"));
}

// Bake live products.json + site-media.json into public/assets/js/products.js
let products = [];
let media = {};
try {
  const pFile = path.join(DATA_DIR, "products.json");
  if (fs.existsSync(pFile)) products = JSON.parse(fs.readFileSync(pFile, "utf8"));
} catch (e) {}
try {
  const mFile = path.join(DATA_DIR, "site-media.json");
  if (fs.existsSync(mFile)) media = JSON.parse(fs.readFileSync(mFile, "utf8"));
} catch (e) {}

const outProductsJs = path.join(OUT, "assets", "js", "products.js");
fs.mkdirSync(path.dirname(outProductsJs), { recursive: true });
fs.writeFileSync(
  outProductsJs,
  "window.RND_CATEGORIES = " + JSON.stringify(DEFAULT_CATEGORIES) + ";\n" +
  "window.RND_PRODUCTS = " + JSON.stringify(Array.isArray(products) ? products : []) + ";\n" +
  "window.RND_MEDIA = " + JSON.stringify(media || {}) + ";\n",
  "utf8"
);

console.log("Vercel public/ output generated successfully.");
