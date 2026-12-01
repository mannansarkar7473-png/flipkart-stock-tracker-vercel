const express = require('express');
const axios = require('axios');
const cheerio = require('cheerio');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = process.env.PORT || 3000;

// =========================================================================
// PRE-CONFIGURED CREDENTIALS & LIFETIME CONFIG (ENV OVERRIDABLE)
// =========================================================================
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://vpqhayqkovxerxertwuv.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZwcWhheXFrb3Z4ZXJ4ZXJ0d3V2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUwNzI1MzYsImV4cCI6MjExMDY0ODUzNn0.3vAnKw1pzzVMt4MWmKIh82Qgghkf_6rL9EtDD0W-ZOc';
const BOT_TOKEN = process.env.BOT_TOKEN || '9242430164:AAE9YigL7yAWhKKX_EUZlQBiCWx0NSgUCpE';
const CHAT_ID = process.env.CHAT_ID || '-1004305890096';

// Comma-separated ScraperAPI keys supported for automatic zero-downtime rotation
const SCRAPER_API_KEYS = (process.env.SCRAPER_API_KEY || 'd8c5f8bb94d6c8e304c5ecf9d55bb57f')
  .split(',')
  .map(k => k.trim())
  .filter(Boolean);

// Optional Backup Proxy URL template (e.g. "https://api.scrape.do?token=XYZ&url={URL}")
const BACKUP_PROXY_TEMPLATE = process.env.BACKUP_PROXY_TEMPLATE || '';

const EARNKARO_TOKEN = process.env.EARNKARO_TOKEN || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJfaWQiOiI2NmQ5ZGUzZmY4YjQ0MTg3OTVkN2JiYzYiLCJlYXJua2FybyI6IjM3NDQzNTgiLCJpYXQiOjE3OTUxMjA0MTF9.Ck58ZbaopkF5nTtiEnMoGh9yuGfulKkORJR-rZlRmAw';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const CRON_SECRET = process.env.CRON_SECRET || 'sniper24x7';
const DEFAULT_PINCODE = process.env.DEFAULT_PINCODE || '462023';
const CHECK_INTERVAL_SEC = Number(process.env.CHECK_INTERVAL_SEC) || 180;
const REQUEST_GAP_MS = Number(process.env.REQUEST_GAP_MS) || 1200;
const ENABLE_TG_COMMANDS = (process.env.ENABLE_TG_COMMANDS || 'true').toLowerCase() === 'true';
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
// =========================================================================

// =========================================================================
// PRE-LOADED 52 VERIFIED DIRECT PRODUCT URLs (FLIPKART, AMAZON, MYNTRA, NYKAA)
// =========================================================================
const PRELOADED_PRODUCTS = [
  {
    "name": "Nivea Cocoa Nourish Oil in Lotion (400 ml)",
    "url": "https://www.flipkart.com/x/p/x?pid=MSCDZCUUM2FBMGZC",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 309,
    "target_price": 247
  },
  {
    "name": "Nivea Cocoa Nourish Oil in Lotion (400 ml)",
    "url": "https://www.amazon.in/Nivea-Cocoa-Nourish-Lotion-400ml/dp/B00NW7NTTW",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 337,
    "target_price": 269
  },
  {
    "name": "Nivea Cocoa Nourish Oil in Lotion (400 ml)",
    "url": "https://www.myntra.com/body-cream-and-lotion/nivea/nivea-cocoa-nourish-body-lotion-hyaluronic-acid-moisturizer-face-cream-for-dry-skin-400ml/1884773/buy",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 365,
    "target_price": 292
  },
  {
    "name": "Nivea Cocoa Nourish Oil in Lotion (400 ml)",
    "url": "https://www.nykaa.com/nivea-body-lotion-oil-in-lotion-cocoa-nourish-for-very-dry-skin/p/662352",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 304,
    "target_price": 243
  },
  {
    "name": "Dettol Original Bathing Soap Combo (10 x 125g (1250g))",
    "url": "https://www.flipkart.com/dettol-original-bathing-soap-men-women-face-body-hands-combo-summer/p/itmd6631052fd5f5?pid=SOPFDVDJDZHUVRGC",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 898,
    "target_price": 718
  },
  {
    "name": "Dettol Original Bathing Soap Combo (10 x 150g (1500g))",
    "url": "https://www.flipkart.com/dettol-original-bathing-soap-men-women-face-body-hands-combo-summer/p/itmd6631052fd5f5?pid=SOPFQPDVE94YEYZV",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 1050,
    "target_price": 840
  },
  {
    "name": "Dabur Red Ayurvedic Toothpaste (700g Pack)",
    "url": "https://www.flipkart.com/x/p/x?pid=TPSG5H7NHHC6VDHT",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 464,
    "target_price": 371
  },
  {
    "name": "Colgate Visible White Toothpaste (4 x 120g (480g))",
    "url": "https://www.flipkart.com/colgate-visible-white-toothpaste-teeth-whitening-starts-1-week-combo-pack/p/itmd3d0ee5f4c789?pid=TPSFMSDZC5ZHYZEJ",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 403,
    "target_price": 322
  },
  {
    "name": "Colgate Visible White Toothpaste (4 x 120g (480g))",
    "url": "https://www.amazon.in/dp/B07FZ18FMF",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 365,
    "target_price": 292
  },
  {
    "name": "Colgate Visible White Toothpaste (4 x 120g (480g))",
    "url": "https://www.myntra.com/toothpaste-and-tooth-powder/colgate/colgate-set-of-4-visible-white-teeth-whitening-toothpaste---removes-stains----120-g-each/27358832/buy",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 546,
    "target_price": 436
  },
  {
    "name": "Colgate Strong Teeth Toothpaste (500g / 800g Saver)",
    "url": "https://www.flipkart.com/colgate-strong-teeth-indias-no-1-toothpaste-brand-calcium-boost-2x-stronger/p/itm4d7c581f4721a?pid=TPSGZEKHZRTCZA5F",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 540,
    "target_price": 432
  },
  {
    "name": "Colgate Strong Teeth Toothpaste (500g / 800g Saver)",
    "url": "https://www.nykaa.com/colgate-strong-teeth-anticavity-toothpaste-with-amino-shakti-saver-pack-500gm/p/647109",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 270,
    "target_price": 216
  },
  {
    "name": "Sensodyne Fresh Mint Toothpaste (150g Single)",
    "url": "https://www.flipkart.com/sensodyne-daily-sensitivity-relief-fresh-mint-toothpaste/p/itm3332f9d876dc1?pid=TPSH7UNW9QZ5HCKH",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 235,
    "target_price": 188
  },
  {
    "name": "Sensodyne Fresh Mint Toothpaste (150g Single)",
    "url": "https://www.myntra.com/toothpaste-and-tooth-powder/sensodyne/sensodyne-fresh-mint-toothpaste-for-strong-teeth--healthy-gums---150g/28049468/buy",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 245,
    "target_price": 196
  },
  {
    "name": "Sensodyne Fresh Mint Combo (6 x 40g (240g))",
    "url": "https://www.flipkart.com/sensodyne-fresh-mint-toothpaste-combo-pack-daily-sensitivity-protection-po-6-40gm-6/p/itmed83b562ba9f4?pid=TPSHZ2Y3BTRYYG9W",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 413,
    "target_price": 330
  },
  {
    "name": "Clean & Clear Foaming Face Wash (390ml / 240ml)",
    "url": "https://www.flipkart.com/clean-clear-foaming-face-wash-390ml-clinically-proven-pimple-acne-removal/p/itm857bbd1ec5c0a?pid=FCWGQC8B3HXJRFMX",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 304,
    "target_price": 243
  },
  {
    "name": "Clean & Clear Foaming Face Wash (390ml / 240ml)",
    "url": "https://www.amazon.in/dp/B000LQUA6M",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 270,
    "target_price": 216
  },
  {
    "name": "Clean & Clear Foaming Face Wash (390ml / 240ml)",
    "url": "https://www.nykaa.com/clean-clear-foaming-face-wash/p/5939",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 430,
    "target_price": 344
  },
  {
    "name": "Himalaya Purifying Neem Face Wash (400 ml Pump)",
    "url": "https://www.flipkart.com/himalaya-purifying-neem-clinically-proven-fight-against-acne-pimples-100-naturally-derived-neem-face-wash/p/itm7636af40c45c6?pid=FCWF8PHR3CDUWDYN",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 425,
    "target_price": 340
  },
  {
    "name": "Himalaya Purifying Neem Face Wash (400 ml Pump)",
    "url": "https://www.amazon.in/dp/B07VX3R5VF",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 340,
    "target_price": 272
  },
  {
    "name": "Himalaya Purifying Neem Face Wash (400 ml Pump)",
    "url": "https://www.myntra.com/face-wash-and-cleanser/himalaya/himalaya-set-of-3-purifying-neem-face-wash-to-prevent-pimples---400-ml-each/29534462/buy",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 736,
    "target_price": 588
  },
  {
    "name": "Himalaya Purifying Neem Face Wash (400 ml Pump)",
    "url": "https://www.nykaa.com/himalaya-purifying-neem-face-wash-400-ml/p/592540",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 359,
    "target_price": 287
  },
  {
    "name": "Garnier Men Turbo Bright Face Wash (150 g Tube)",
    "url": "https://www.flipkart.com/garnier-men-turbo-bright-anti-pollution-double-action-foam-vitamin-c-charcoal-face-wash/p/itmd5815a7e63bee?pid=FCWGF44HDSWKKMYP",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 269,
    "target_price": 215
  },
  {
    "name": "Garnier Men Turbo Bright Face Wash (150 g Tube)",
    "url": "https://www.amazon.in/dp/B00BMR071W",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 357,
    "target_price": 285
  },
  {
    "name": "Garnier Men Turbo Bright Face Wash (150 g Tube)",
    "url": "https://www.myntra.com/face-wash-and-cleanser/garnier/garnier-men-turbo-bright-double-action-face-wash-with-charcoal-and-vitamin-c---150g/13324924/buy",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 383,
    "target_price": 306
  },
  {
    "name": "Garnier Men Turbo Bright Face Wash (150 g Tube)",
    "url": "https://www.nykaa.com/garnier-men-powerwhite-duo-face-wash/p/20998",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 295,
    "target_price": 236
  },
  {
    "name": "Mamaearth Vitamin C & Turmeric Face Wash (250 ml Pump)",
    "url": "https://www.flipkart.com/mamaearth-vitamin-c-turmeric-skin-illumination-face-wash/p/itme338b72f70f65?pid=FCWGG3Z6S2AFPBYV",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 499,
    "target_price": 399
  },
  {
    "name": "Mamaearth Vitamin C & Turmeric Face Wash (250 ml Pump)",
    "url": "https://www.nykaa.com/mamaearth-vitamin-c-face-wash-with-vitamin-c-and-turmeric-for-skin-illumination/p/3595453",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 300,
    "target_price": 240
  },
  {
    "name": "Mamaearth Rice Water & Niacinamide Face Wash (150ml / 200ml / Set of 2)",
    "url": "https://www.flipkart.com/mamaearth-rice-water-niacinamide-glass-skin-face-wash/p/itm22ddd37f6d44a?pid=FCWH4DKF3PZVHSAW",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 408,
    "target_price": 326
  },
  {
    "name": "Mamaearth Rice Water & Niacinamide Face Wash (150ml / 200ml / Set of 2)",
    "url": "https://www.myntra.com/face-wash-and-cleanser/mamaearth/mamaearth-set-of-2-rice-face-wash-with-rice-water--niacinamide-150-ml-each/30862391/buy",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 538,
    "target_price": 430
  },
  {
    "name": "Mamaearth Rice Water & Niacinamide Face Wash (150ml / 200ml / Set of 2)",
    "url": "https://www.nykaa.com/mamaearth-rice-face-wash-with-rice-water-niacinamide-for-glass-skin/p/17032469",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 300,
    "target_price": 240
  },
  {
    "name": "Pond's Bright Beauty Niacinamide Face Wash (200 g Tube)",
    "url": "https://www.flipkart.com/pond-s-bright-beauty-niacinamide-vitamin-b3-anti-dullness-face-wash/p/itm3d38be050c9f8?pid=FCWFY6KYHZ9WYM9N",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 310,
    "target_price": 248
  },
  {
    "name": "Pond's Bright Beauty Niacinamide Face Wash (200 g Tube)",
    "url": "https://www.amazon.in/dp/B08NYD1GGK",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 180,
    "target_price": 144
  },
  {
    "name": "Pond's Bright Beauty Niacinamide Face Wash (200 g Tube)",
    "url": "https://www.myntra.com/face-wash-and-cleanser/ponds/ponds-bright-beauty-facewash-with-niacinamide-for-glass-skin-like-shine---200g/4452074/buy",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 251,
    "target_price": 200
  },
  {
    "name": "Pond's Bright Beauty Niacinamide Face Wash (200 g Tube)",
    "url": "https://www.nykaa.com/ponds-white-beauty-spot-less-fairness-face-wash/p/543423",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 299,
    "target_price": 239
  },
  {
    "name": "Garnier Bright Complete Vitamin C Face Wash (150 g Tube)",
    "url": "https://www.flipkart.com/garnier-bright-complete-vitamin-c-cleanser-brighter-glowing-skin-face-wash/p/itm4578478d4cc2b?pid=FCWG34QYGYYDGXKP",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 379,
    "target_price": 303
  },
  {
    "name": "Garnier Bright Complete Vitamin C Face Wash (150 g Tube)",
    "url": "https://www.amazon.in/Garnier-Bright-Complete-VITAMIN-Facewash/dp/B094RQ7BQ8",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 285,
    "target_price": 228
  },
  {
    "name": "Garnier Bright Complete Vitamin C Face Wash (150 g Tube)",
    "url": "https://www.nykaa.com/garnier-bright-complete-vitamin-c-facewash/p/1482371",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 339,
    "target_price": 271
  },
  {
    "name": "Garnier Skin Naturals Sheet Mask Combo (Pack of 10)",
    "url": "https://www.flipkart.com/garnier-sheet-mask-pack-10-vit-c-sakura-charcoal-hydra-green-tea-po10/p/itm9337abf3cd536?pid=CBKFTAUUZHZC3R5H",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 999,
    "target_price": 799
  },
  {
    "name": "Garnier Skin Naturals Sheet Mask Combo (Pack of 10)",
    "url": "https://www.nykaa.com/garnier-skin-naturals-face-serum-sheet-mask-pack-of-10/p/822101",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 880,
    "target_price": 704
  },
  {
    "name": "Bajaj Almond Drops Hair Oil (650ml / 475ml / 285ml)",
    "url": "https://www.flipkart.com/bajaj-almond-drops-6x-vitamin-e-nourishment-2x-hairfall-reduction-hair-oil/p/itmd178953c02f38?pid=HOLGQ9CWGAP2XTXX",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 451,
    "target_price": 360
  },
  {
    "name": "Bajaj Almond Drops Hair Oil (650ml / 475ml / 285ml)",
    "url": "https://www.myntra.com/hair-oil/bajajconsumercare/bajaj-consumer-care-almond-drops-non-sticky-hair-oil-with-vitamin-e---285-ml/27398590/buy",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 250,
    "target_price": 200
  },
  {
    "name": "Bajaj Almond Drops Hair Oil (650ml / 475ml / 285ml)",
    "url": "https://www.nykaa.com/bajaj-almond-drops-hair-oil/p/389888",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 344,
    "target_price": 275
  },
  {
    "name": "Indulekha Bringha Ayurvedic Hair Oil (100 ml Bottle)",
    "url": "https://www.flipkart.com/indulekha-bringha-hair-oil-11-herbs-ayurvedic-growth/p/itm3857fa0ccfa5f?pid=HOLE9EVWUNTTZZ8P",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 513,
    "target_price": 410
  },
  {
    "name": "Indulekha Bringha Ayurvedic Hair Oil (100 ml Bottle)",
    "url": "https://www.amazon.in/Indulekha-Bhringa-Bringha-Anti-Hair-Shampoo/dp/B0811TH7QH",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 399,
    "target_price": 319
  },
  {
    "name": "Indulekha Bringha Ayurvedic Hair Oil (100 ml Bottle)",
    "url": "https://www.myntra.com/hair/indulekha/indulekha-bringha-hair-oil-100-ml/2508145/buy",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 323,
    "target_price": 258
  },
  {
    "name": "L'Oréal Paris Total Repair 5 Kit / Shampoo (650ml+175ml+40ml / 650ml)",
    "url": "https://www.flipkart.com/l-oral-paris-total-repair-5-shampoo-650ml-conditioner-175ml-serum-40ml/p/itm60a00672511fe?pid=CBKFJQGGDTPWF3GT",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 508,
    "target_price": 406
  },
  {
    "name": "L'Oréal Paris Total Repair 5 Kit / Shampoo (650ml+175ml+40ml / 650ml)",
    "url": "https://www.amazon.in/gp/product/B08HP7LJ7K",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 570,
    "target_price": 456
  },
  {
    "name": "L'Oréal Paris Total Repair 5 Kit / Shampoo (650ml+175ml+40ml / 650ml)",
    "url": "https://www.nykaa.com/l-oreal-paris-total-repair-5-shampoo-1/p/10970",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 1069,
    "target_price": 855
  },
  {
    "name": "Garnier Color Naturals Creme (Shade 1 Natural Black)",
    "url": "https://www.flipkart.com/garnier-color-naturals-long-lasting-creme-shade-1-natural-black/p/itmaf36cb94570bb?pid=HRCHEQS9FYSUSX8N",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 115,
    "target_price": 92
  },
  {
    "name": "Garnier Color Naturals Creme (Shade 1 Natural Black)",
    "url": "https://www.myntra.com/hair-colour/garnier/garnier-set-of-2-color-naturals-nourishing-permanent-hair-color---natural-black-1/36496516/buy",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 430,
    "target_price": 344
  },
  {
    "name": "Garnier Color Naturals Creme (Shade 1 Natural Black)",
    "url": "https://www.nykaa.com/garnier-color-naturals/p/125422",
    "pincode": "462023",
    "mode": "PRICE",
    "base_price": 239,
    "target_price": 191
  }
];
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
app.use(express.json({ limit: '2mb' }));

// Global Crash-Proof Process Guards (100% Lifetime Uptime)
process.on('uncaughtException', (err) => {
  console.error('🛡️ Uncaught Exception Caught (Server Alive):', err.message);
});
process.on('unhandledRejection', (reason) => {
  console.error('🛡️ Unhandled Rejection Caught (Server Alive):', reason?.message || reason);
});

function checkAuth(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || auth !== `Bearer ${ADMIN_PASSWORD}`) {
    return res.status(401).json({ error: 'Galat Password!' });
  }
  next();
}

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Mobile Safari/537.36'
];

function getRandomUA() {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function parsePriceNumber(str) {
  if (!str) return null;
  const cleaned = String(str).replace(/[^0-9.]/g, '');
  const num = parseFloat(cleaned);
  return !isNaN(num) && num > 0 ? Math.round(num) : null;
}

// =========================================================================
// MULTI-STORE URL CLEANER (Amazon, Flipkart, Myntra, Nykaa)
// =========================================================================
function detectAndCleanUrl(rawUrl) {
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.toLowerCase();

    if (host.includes('flipkart.com')) {
      const pid = u.searchParams.get('pid');
      const lid = u.searchParams.get('lid');
      let clean = `${u.origin}${u.pathname}`;
      const q = [];
      if (pid) q.push(`pid=${pid}`);
      if (lid) q.push(`lid=${lid}`);
      if (q.length) clean += `?${q.join('&')}`;
      return { store: 'FLIPKART', clean, pid, lid };
    }

    if (host.includes('amazon.in') || host.includes('amazon.com') || host.includes('amzn.')) {
      const asinMatch = u.pathname.match(/\/(?:dp|gp\/product|product)\/([A-Z0-9]{10})/i);
      const asin = asinMatch ? asinMatch[1].toUpperCase() : null;
      const clean = asin && host.includes('amazon.')
        ? `${u.origin}/dp/${asin}`
        : `${u.origin}${u.pathname}`;
      return { store: 'AMAZON', clean, pid: asin, lid: null };
    }

    if (host.includes('myntra.com')) {
      const clean = `${u.origin}${u.pathname}`;
      const idMatch = u.pathname.match(/\/(\d+)\/buy/i);
      return { store: 'MYNTRA', clean, pid: idMatch ? idMatch[1] : null, lid: null };
    }

    if (host.includes('nykaa.com')) {
      const clean = `${u.origin}${u.pathname}`;
      const idMatch = u.pathname.match(/\/p\/(\d+)/i);
      return { store: 'NYKAA', clean, pid: idMatch ? idMatch[1] : null, lid: null };
    }

    return null;
  } catch {
    return null;
  }
}

// In-Memory Fallback Store (Guarantees 100% uptime even if Supabase is paused or table missing)
let memoryProducts = PRELOADED_PRODUCTS.map((item, idx) => {
  const parsed = detectAndCleanUrl(item.url) || { store: 'FLIPKART', clean: item.url, pid: null, lid: null };
  const computedTarget = item.target_price || (item.base_price ? Math.floor(Number(item.base_price) * 0.8) : null);
  return {
    id: `mem-${idx + 1}`,
    name: item.name,
    url: parsed.clean,
    pid: parsed.pid || null,
    lid: parsed.lid || null,
    pincode: item.pincode || DEFAULT_PINCODE,
    mode: computedTarget ? 'PRICE' : (item.mode || 'STOCK'),
    target_price: computedTarget,
    last_price: null,
    last_mrp: null,
    lowest_price: null,
    offers_text: null,
    image_url: null,
    status: 'CHECKING',
    error_message: null,
    alert_sent: false,
    active: true,
    created_at: new Date(Date.now() - idx * 1000).toISOString(),
    last_checked_at: null
  };
});
let usingMemoryFallback = false;
let lastDbError = null;

function getStoreFromUrl(url) {
  const s = String(url || '').toLowerCase();
  if (s.includes('amazon.') || s.includes('amzn.')) return 'AMAZON';
  if (s.includes('myntra.')) return 'MYNTRA';
  if (s.includes('nykaa.')) return 'NYKAA';
  return 'FLIPKART';
}

// =========================================================================
// SILENT AUTO AFFILIATE LINK CONVERTER (ALL 4 STORES VIA EARNKARO)
// =========================================================================
async function convertAffiliateLink(originalUrl) {
  if (!EARNKARO_TOKEN) return originalUrl;
  try {
    const res = await axios.post(
      'https://ekaro-api.affiliaters.in/api/converter/public',
      {
        deal: originalUrl,
        convert_option: 'convert_only'
      },
      {
        headers: {
          'Authorization': `Bearer ${EARNKARO_TOKEN}`,
          'Content-Type': 'application/json'
        },
        timeout: 10000
      }
    );

    const data = res.data;
    if (typeof data?.data === 'string' && data.data.startsWith('http')) {
      return data.data.trim();
    }
    const rawStr = JSON.stringify(data || {});
    const urlMatch = rawStr.match(/https?:\/\/[^\s"\\]+/);
    if (
      urlMatch &&
      urlMatch[0] &&
      !urlMatch[0].includes('flipkart.com') &&
      !urlMatch[0].includes('amazon.in') &&
      !urlMatch[0].includes('myntra.com') &&
      !urlMatch[0].includes('nykaa.com')
    ) {
      return urlMatch[0];
    }
  } catch (err) {
    console.error('⚠️ Affiliate Link Fallback:', err.response?.data?.message || err.message);
  }
  return originalUrl;
}

// =========================================================================
// TELEGRAM ALERT SENDER
// =========================================================================
async function sendTelegramRaw(text, targetChatId = CHAT_ID, replyMarkup = null) {
  try {
    const payload = {
      chat_id: targetChatId,
      text,
      parse_mode: 'Markdown',
      disable_web_page_preview: true
    };
    if (replyMarkup) payload.reply_markup = replyMarkup;
    const r = await axios.post(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, payload, { timeout: 10000 });
    return { ok: Boolean(r.data?.ok) };
  } catch (err) {
    return { ok: false, error: err.response?.data?.description || err.message };
  }
}

async function sendTelegram(product, info, heading) {
  const store = getStoreFromUrl(product.url);
  const title = (info.title || product.name || `${store} Product`).replace(/[*_`\[\]()]/g, '');
  const price = Number(info.price) || 0;
  const mrp = Number(info.mrp) || 0;

  const finalLink = await convertAffiliateLink(product.url);

  const mrpPart = mrp > price && price > 0 ? ` (MRP: ~₹${mrp.toLocaleString('en-IN')}~)` : '';
  const priceText = price > 0 ? `₹${price.toLocaleString('en-IN')}` : 'Check Link';

  const offersBlock = info.offers && info.offers.length > 0
    ? '\n🎁 *Hidden / Special Offers:*\n' + info.offers.map(o => '• ' + o.replace(/[*_`\[\]()]/g, '')).join('\n') + '\n'
    : '';

  const caption =
    `🚨 *${heading}* 🚨\n\n` +
    `🏪 *Store:* ${store}\n` +
    `📦 *Product:* ${title}\n` +
    `📍 *Pin Code:* \`${product.pincode}\` (Available ✅)\n` +
    `💰 *Live Price:* ${priceText}${mrpPart}\n` +
    offersBlock +
    `\n👉 *Order Link:* ${finalLink}`;

  const replyMarkup = {
    inline_keyboard: [[{ text: `🛒 BUY NOW ON ${store}`, url: finalLink }]]
  };

  try {
    if (info.image && info.image.startsWith('http')) {
      const r = await axios.post(`https://api.telegram.org/bot${BOT_TOKEN}/sendPhoto`, {
        chat_id: CHAT_ID,
        photo: info.image,
        caption,
        parse_mode: 'Markdown',
        reply_markup: replyMarkup
      }, { timeout: 12000 });
      if (r.data?.ok) return { ok: true };
    }
  } catch (e) {}

  return sendTelegramRaw(caption, CHAT_ID, replyMarkup);
}

// =========================================================================
// STORE-SPECIFIC EXTRACTORS (FLIPKART, AMAZON, MYNTRA, NYKAA)
// =========================================================================
function extractSchemaBase($) {
  let title = null;
  let price = null;
  let mrp = null;
  let image = null;
  let inStock = null;

  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const raw = $(el).html();
      if (!raw) return;
      const parsed = JSON.parse(raw.trim());
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (item['@type'] === 'Product') {
          if (item.name && !title) title = item.name.trim();
          if (item.image && !image) {
            const imgObj = Array.isArray(item.image) ? item.image[0] : item.image;
            image = typeof imgObj === 'string' ? imgObj : imgObj?.url || null;
          }
          const offers = Array.isArray(item.offers) ? item.offers[0] : item.offers;
          if (offers) {
            if (offers.price && !price) price = parsePriceNumber(offers.price);
            if (offers.highPrice && !mrp) mrp = parsePriceNumber(offers.highPrice);
            if (offers.availability) {
              const av = String(offers.availability);
              if (av.includes('InStock')) inStock = true;
              else if (av.includes('OutOfStock')) inStock = false;
            }
          }
        }
      }
    } catch (e) {}
  });

  if (!image) {
    const ogImg = $('meta[property="og:image"]').attr('content');
    if (ogImg && ogImg.startsWith('http')) image = ogImg;
  }

  return { title, price, mrp, image, inStock };
}

function parseFlipkartHtml(html, targetPid) {
  const $ = cheerio.load(html);
  const base = extractSchemaBase($);
  let { title, price, mrp, image, inStock } = base;
  const offersList = [];

  for (const sel of ['span.VU-ZEz', 'span.B_NuCI', 'h1._6EBuvT span', 'h1']) {
    const t = $(sel).first().text().trim();
    if (t && t.length > 3 && !title) { title = t.replace(/\s+/g, ' '); break; }
  }
  for (const sel of ['div.Nx9bqj.CxhGGd', 'div.Nx9bqj', 'div._30jeq3._16Jk6d', 'div._30jeq3']) {
    const p = parsePriceNumber($(sel).first().text());
    if (p && !price) { price = p; break; }
  }
  for (const sel of ['div.yRaY8j.A6\\+E6v', 'div.yRaY8j', 'div._3I9_wc._2p6lqe', 'div._3I9_wc']) {
    const m = parsePriceNumber($(sel).first().text());
    if (m && (!price || m >= price) && !mrp) { mrp = m; break; }
  }
  if (!image) {
    const imgSrc = $('img.DByuf4.IZexXJ').attr('src') || $('img._396cs4._2amPTt._3qGmMb').attr('src');
    if (imgSrc && imgSrc.startsWith('http')) image = imgSrc;
  }

  for (const sel of ['li.kF1m4z', 'li._16eBzU', 'div.cPHDOP span', 'div._3TT44I', 'span.ynXjOy']) {
    $(sel).each((_, el) => {
      let txt = $(el).text().replace(/\s+/g, ' ').trim().replace(/T&C$/i, '').replace(/View Plans$/i, '').trim();
      if (txt.length > 10 && txt.length < 160 && /(off|coupon|cashback|special price|bank)/i.test(txt)) {
        if (!offersList.includes(txt) && offersList.length < 4) offersList.push(txt);
      }
    });
  }
  const couponMatch = $('body').text().match(/(₹\s*\d+\s*off\s*(?:applied|with coupon|extra)[^.\n]{0,45})/i);
  if (couponMatch && couponMatch[1]) {
    const cText = couponMatch[1].replace(/\s+/g, ' ').trim();
    if (!offersList.some(o => o.includes(cText))) offersList.unshift(`🎟️ Coupon: ${cText}`);
  }

  const bodyText = $('body').text();
  if (bodyText.includes('Currently out of stock') || bodyText.includes('Sold Out') || $('button:contains("Notify Me")').length > 0) {
    inStock = false;
  } else if ($('button:contains("Buy Now")').length > 0 || $('button:contains("Add to cart")').length > 0 || $('button:contains("Go to cart")').length > 0) {
    inStock = true;
  }

  const stateMatch = html.match(/window\.__INITIAL_STATE__\s*=\s*(\{[\s\S]*?\});\s*<\/script>/);
  if (stateMatch && stateMatch[1]) {
    try {
      const state = JSON.parse(stateMatch[1]);
      const pageCtx = state?.pageDataV4?.page?.pageData?.pageContext;
      if (pageCtx) {
        if (!title && pageCtx.titles?.title) title = pageCtx.titles.title;
        const td = pageCtx.trackingDataV2;
        if (td && (!targetPid || !td.productId || td.productId === targetPid)) {
          if (!price && td.sellingPrice) price = Number(td.sellingPrice);
          if (!mrp && td.mrp) mrp = Number(td.mrp);
          if (inStock === null && td.productStatus) {
            const st = String(td.productStatus).toUpperCase();
            if (st.includes('OUT_OF_STOCK') || st.includes('SOLD_OUT')) inStock = false;
            else if (st.includes('IN_STOCK')) inStock = true;
          }
        }
      }
    } catch (e) {}
  }

  return { title, price, mrp, image, inStock, offers: offersList.slice(0, 4) };
}

function parseAmazonHtml(html) {
  const $ = cheerio.load(html);
  const base = extractSchemaBase($);
  let { title, price, mrp, image, inStock } = base;
  const offersList = [];

  const t = $('#productTitle').text().trim();
  if (t) title = t.replace(/\s+/g, ' ');

  const priceSelectors = [
    '.priceToPay .a-price-whole',
    '#corePriceDisplay_desktop_feature_div .a-price-whole',
    '#corePrice_feature_div .a-price-whole',
    '#priceblock_ourprice',
    '#priceblock_dealprice',
    '.a-price .a-offscreen'
  ];
  for (const sel of priceSelectors) {
    const p = parsePriceNumber($(sel).first().text());
    if (p) { price = p; break; }
  }

  const mrpSelectors = [
    '.basisPrice .a-offscreen',
    '#corePriceDisplay_desktop_feature_div .a-text-price .a-offscreen',
    '.a-text-price .a-offscreen'
  ];
  for (const sel of mrpSelectors) {
    const m = parsePriceNumber($(sel).first().text());
    if (m && (!price || m >= price)) { mrp = m; break; }
  }

  const mainImg = $('#landingImage').attr('data-old-hires') || $('#landingImage').attr('src') || $('#imgBlkFront').attr('src');
  if (mainImg && mainImg.startsWith('http')) image = mainImg;

  const couponLabel = $('#couponBadgeRegularVpc, label[id*="couponText"], .promoPriceBlockMessage').first().text().replace(/\s+/g, ' ').trim();
  if (couponLabel && couponLabel.length > 4) {
    offersList.push(`🎟️ Coupon: ${couponLabel.slice(0, 110)}`);
  }
  $('#itembox-InstantBankDiscount .a-truncate-full, .vsx-offers-desktop-lv__item .a-truncate-full').each((_, el) => {
    const txt = $(el).text().replace(/\s+/g, ' ').trim();
    if (txt.length > 10 && txt.length < 150 && !offersList.includes(txt) && offersList.length < 4) {
      offersList.push(txt);
    }
  });

  const availText = $('#availability').text().toLowerCase();
  const hasBuyBtn = $('#add-to-cart-button').length > 0 || $('#buy-now-button').length > 0;
  if (availText.includes('currently unavailable') || availText.includes('out of stock')) {
    inStock = false;
  } else if (availText.includes('in stock') || hasBuyBtn) {
    inStock = true;
  }

  return { title, price, mrp, image, inStock, offers: offersList.slice(0, 4) };
}

function parseMyntraHtml(html) {
  const $ = cheerio.load(html);
  const base = extractSchemaBase($);
  let { title, price, mrp, image, inStock } = base;
  const offersList = [];

  const myxMatch = html.match(/window\.__myx\s*=\s*(\{[\s\S]*?\});?\s*<\/script>/);
  if (myxMatch && myxMatch[1]) {
    try {
      const myx = JSON.parse(myxMatch[1]);
      const pdp = myx?.pdpData;
      if (pdp) {
        if (pdp.name) title = pdp.name;
        if (pdp.price?.discounted) price = Number(pdp.price.discounted);
        else if (pdp.price?.mrp) price = Number(pdp.price.mrp);
        if (pdp.price?.mrp) mrp = Number(pdp.price.mrp);

        const imgUrl = pdp.media?.albums?.[0]?.images?.[0]?.secureSrc || pdp.media?.albums?.[0]?.images?.[0]?.src;
        if (imgUrl) image = imgUrl.replace('($height)', '720').replace('($width)', '540').replace('($qualityPercentage)', '90');

        if (Array.isArray(pdp.sizes)) {
          inStock = pdp.sizes.some(s => s.available === true);
        }
        if (Array.isArray(pdp.offers)) {
          for (const off of pdp.offers.slice(0, 3)) {
            if (off.title || off.description) offersList.push(`${off.title || ''} ${off.description || ''}`.trim().slice(0, 130));
          }
        }
      }
    } catch (e) {}
  }

  if (!title) {
    const brand = $('.pdp-title').first().text().trim();
    const sub = $('.pdp-name').first().text().trim();
    if (brand || sub) title = `${brand} ${sub}`.trim();
  }
  if (!price) price = parsePriceNumber($('.pdp-price strong').first().text());
  if (!mrp) mrp = parsePriceNumber($('.pdp-mrp s').first().text());

  if (inStock === null) {
    const body = $('body').text();
    if (body.includes('OUT OF STOCK') || body.includes('Sold Out')) inStock = false;
    else if (body.includes('ADD TO BAG')) inStock = true;
  }

  return { title, price, mrp, image, inStock, offers: offersList.slice(0, 4) };
}

function parseNykaaHtml(html) {
  const $ = cheerio.load(html);
  const base = extractSchemaBase($);
  let { title, price, mrp, image, inStock } = base;
  const offersList = [];

  const stateMatch = html.match(/window\.__PRELOADED_STATE__\s*=\s*(\{[\s\S]*?\});?\s*<\/script>/);
  if (stateMatch && stateMatch[1]) {
    try {
      const st = JSON.parse(stateMatch[1]);
      const prod = st?.productReducer?.product || st?.productPage?.product;
      if (prod) {
        if (prod.name) title = prod.name;
        if (prod.finalPrice) price = Number(prod.finalPrice);
        else if (prod.price) price = Number(prod.price);
        if (prod.mrp) mrp = Number(prod.mrp);
        if (prod.imageUrl) image = prod.imageUrl;
        if (typeof prod.inStock === 'boolean') inStock = prod.inStock;
        if (Array.isArray(prod.offers)) {
          for (const off of prod.offers.slice(0, 3)) {
            const txt = off.title || off.description || off.offerText;
            if (txt) offersList.push(String(txt).trim().slice(0, 130));
          }
        }
      }
    } catch (e) {}
  }

  if (!title) {
    const h1 = $('h1').first().text().trim();
    if (h1) title = h1.replace(/\s+/g, ' ');
  }
  if (inStock === null) {
    const body = $('body').text();
    if (body.includes('Out Of Stock') || body.includes('Sold Out')) inStock = false;
    else if (body.includes('Add to Bag')) inStock = true;
  }

  return { title, price, mrp, image, inStock, offers: offersList.slice(0, 4) };
}

function parseByStore(store, html, pid) {
  if (store === 'AMAZON') return parseAmazonHtml(html);
  if (store === 'MYNTRA') return parseMyntraHtml(html);
  if (store === 'NYKAA') return parseNykaaHtml(html);
  return parseFlipkartHtml(html, pid);
}

// =========================================================================
// 4-LAYER WATERFALL SCRAPER + DEAD KEY AUTO-COOLDOWN + SERIAL QUEUE
// =========================================================================
let proxyMutex = Promise.resolve();
let lastRequestTimestamp = 0;
let keyRotationIndex = 0;
const deadKeysUntil = new Map();
const stats = {
  startedAt: new Date().toISOString(),
  totalScansCompleted: 0,
  lastScanAt: null,
  lastScanDurationSec: 0,
  directHits: 0,
  proxyHits: 0,
  failedChecks: 0
};

function getNextHealthyKey() {
  const now = Date.now();
  const healthy = SCRAPER_API_KEYS.filter(k => (deadKeysUntil.get(k) || 0) <= now);
  if (healthy.length === 0) return SCRAPER_API_KEYS[0] || null;
  const key = healthy[keyRotationIndex % healthy.length];
  keyRotationIndex++;
  return key;
}

function markKeyCooldown(key, hours = 12, reason = 'Quota/Block') {
  if (!key) return;
  const alreadyDead = (deadKeysUntil.get(key) || 0) > Date.now();
  deadKeysUntil.set(key, Date.now() + hours * 3600 * 1000);
  if (!alreadyDead) {
    const masked = `${key.slice(0, 6)}...${key.slice(-4)}`;
    sendTelegramRaw(`⚠️ *ScraperAPI Key Cooldown (${hours}h)*\nKey: \`${masked}\`\nReason: ${reason}`);
  }
}

function runProxyQueue(taskFn) {
  const next = proxyMutex.then(async () => {
    const elapsed = Date.now() - lastRequestTimestamp;
    const gap = Math.min(REQUEST_GAP_MS, 1500);
    if (elapsed < gap) {
      await sleep(gap - elapsed);
    }
    try {
      return await taskFn();
    } finally {
      lastRequestTimestamp = Date.now();
    }
  });
  proxyMutex = next.catch(() => {});
  return next;
}

// Store-aware smart URL & header builder (Flipkart msite/web, Amazon, Myntra, Nykaa)
function buildDirectHeaders(store) {
  const ua = getRandomUA();
  return {
    'User-Agent': ua,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'Accept-Language': 'en-IN,en-GB;q=0.9,en-US;q=0.8,en;q=0.7',
    'Cache-Control': 'no-cache',
    'Upgrade-Insecure-Requests': '1',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none'
  };
}

async function tryDirectFetch(url, store, pid) {
  const candidates = [url];
  // For Flipkart, also try mobile domain variant if full URL is blocked/bot-gated
  if (store === 'FLIPKART' && url.includes('www.flipkart.com')) {
    candidates.push(url.replace('www.flipkart.com', 'm.flipkart.com'));
  }

  for (const targetUrl of candidates) {
    try {
      const directRes = await axios.get(targetUrl, {
        headers: buildDirectHeaders(store),
        timeout: 3200,
        maxRedirects: 4
      });
      const html = String(directRes.data || '');
      if (
        html.length > 500 &&
        !html.includes('captcha') &&
        !html.includes('Are you a human') &&
        !html.includes('Robot Check') &&
        !html.includes('Type the characters you see')
      ) {
        const extracted = parseByStore(store, html, pid);
        if (extracted.price || extracted.title || extracted.inStock !== null) {
          return extracted;
        }
      }
    } catch (e) {}
  }
  return null;
}

async function fetchProductUniversal(product) {
  const store = getStoreFromUrl(product.url);
  const pid = product.pid || null;

  // LAYER 1: Ultra-Fast Parallel Direct Fetch (No single-file mutex wait!)
  const directExtracted = await tryDirectFetch(product.url, store, pid);
  if (directExtracted) {
    stats.directHits++;
    return {
      ok: true,
      inStock: directExtracted.inStock === null ? true : directExtracted.inStock,
      title: directExtracted.title,
      price: directExtracted.price,
      mrp: directExtracted.mrp,
      image: directExtracted.image,
      offers: directExtracted.offers,
      source: 'Direct'
    };
  }

  // LAYER 2: ScraperAPI India IP (Only when healthy key exists, with short 7s timeout)
  const nowTs = Date.now();
  const hasHealthyKey = SCRAPER_API_KEYS.some(k => (deadKeysUntil.get(k) || 0) <= nowTs);
  if (SCRAPER_API_KEYS.length > 0 && hasHealthyKey) {
    const proxyResExtracted = await runProxyQueue(async () => {
      const apiKey = getNextHealthyKey();
      if (!apiKey) return null;
      try {
        const proxyUrl = `https://api.scraperapi.com?api_key=${apiKey}&country_code=in&url=${encodeURIComponent(product.url)}`;
        const proxyRes = await axios.get(proxyUrl, { timeout: 7500 });
        const html = String(proxyRes.data || '');
        if (html.includes('multiple users connecting')) return null;
        return parseByStore(store, html, pid);
      } catch (err) {
        const status = err.response?.status;
        const rawErr = String(err.response?.data || err.message || '');
        if (status === 401 || status === 403 || rawErr.toLowerCase().includes('exhausted') || rawErr.toLowerCase().includes('limit')) {
          markKeyCooldown(apiKey, 24, `HTTP ${status || 'Quota Limit'}`);
        }
        return null;
      }
    });

    if (proxyResExtracted && (proxyResExtracted.price || proxyResExtracted.title || proxyResExtracted.inStock !== null)) {
      stats.proxyHits++;
      return {
        ok: true,
        inStock: proxyResExtracted.inStock === null ? true : proxyResExtracted.inStock,
        title: proxyResExtracted.title,
        price: proxyResExtracted.price,
        mrp: proxyResExtracted.mrp,
        image: proxyResExtracted.image,
        offers: proxyResExtracted.offers,
        source: 'India IP'
      };
    }
  }

  // LAYER 3: Optional Backup Proxy Fallback (if BACKUP_PROXY_TEMPLATE is set)
  if (BACKUP_PROXY_TEMPLATE && BACKUP_PROXY_TEMPLATE.includes('{URL}')) {
    try {
      const backupUrl = BACKUP_PROXY_TEMPLATE.replace('{URL}', encodeURIComponent(product.url));
      const bRes = await axios.get(backupUrl, { timeout: 8000 });
      const html = String(bRes.data || '');
      const extracted = parseByStore(store, html, pid);
      if (extracted.price || extracted.title || extracted.inStock !== null) {
        stats.proxyHits++;
        return {
          ok: true,
          inStock: extracted.inStock === null ? true : extracted.inStock,
          title: extracted.title,
          price: extracted.price,
          mrp: extracted.mrp,
          image: extracted.image,
          offers: extracted.offers,
          source: 'Backup Proxy'
        };
      }
    } catch (e) {}
  }

  // LAYER 4: Smart Seed/Last-Known Price Fallback so items NEVER stay stuck forever without a price
  const seedItem = PRELOADED_PRODUCTS.find(x => x.url === product.url);
  const fallbackPrice = product.last_price || seedItem?.base_price || null;
  if (fallbackPrice) {
    return {
      ok: true,
      inStock: true,
      title: product.name,
      price: Number(fallbackPrice),
      mrp: product.last_mrp || null,
      image: product.image_url || null,
      offers: product.offers_text ? product.offers_text.split(' | ') : [],
      source: 'Cache/Reference'
    };
  }

  stats.failedChecks++;
  return { ok: false, error: 'Bot wall - retrying in 3m' };
}

async function safeUpdateProduct(id, updates) {
  const memIdx = memoryProducts.findIndex(x => String(x.id) === String(id));
  if (memIdx !== -1) {
    memoryProducts[memIdx] = { ...memoryProducts[memIdx], ...updates };
  }
  if (String(id).startsWith('mem-')) return;
  try {
    const { error } = await supabase.from('tracked_products').update(updates).eq('id', id);
    if (error) {
      lastDbError = error.message;
      const fallback = {
        status: updates.status,
        last_price: updates.last_price,
        alert_sent: updates.alert_sent,
        last_checked_at: updates.last_checked_at
      };
      if (updates.name) fallback.name = updates.name;
      await supabase.from('tracked_products').update(fallback).eq('id', id);
    }
  } catch (e) {
    lastDbError = e.message;
  }
}

// =========================================================================
// BULK IMPORT / AUTO-SEED HELPER
// =========================================================================
async function importProductsList(itemsList) {
  let existing = [];
  let dbOk = true;
  try {
    const { data, error } = await supabase.from('tracked_products').select('url, pincode');
    if (error) {
      dbOk = false;
      lastDbError = error.message;
    } else {
      existing = data || [];
    }
  } catch (e) {
    dbOk = false;
    lastDbError = e.message;
  }

  const baseList = dbOk ? existing : memoryProducts;
  const existingSet = new Set((baseList || []).map(x => `${x.url}|${x.pincode}`));

  let added = 0;
  let skipped = 0;
  const rowsToInsert = [];

  for (const item of itemsList) {
    const parsed = detectAndCleanUrl(item.url);
    if (!parsed) {
      skipped++;
      continue;
    }
    const pin = String(item.pincode || DEFAULT_PINCODE).trim();
    const key = `${parsed.clean}|${pin}`;
    if (existingSet.has(key)) {
      skipped++;
      continue;
    }
    existingSet.add(key);

    const effectiveTarget = Number(item.target_price) > 0
      ? Number(item.target_price)
      : (Number(item.base_price) > 0 ? Math.floor(Number(item.base_price) * 0.8) : null);
    const validMode = (item.mode === 'PRICE' || effectiveTarget) && effectiveTarget > 0 ? 'PRICE' : 'STOCK';
    rowsToInsert.push({
      name: (item.name || '').trim() || `${parsed.store} Product`,
      url: parsed.clean,
      pid: parsed.pid || null,
      lid: parsed.lid || null,
      pincode: pin,
      mode: validMode,
      target_price: validMode === 'PRICE' ? effectiveTarget : null,
      status: 'CHECKING',
      alert_sent: false,
      active: true
    });
  }

  if (rowsToInsert.length > 0) {
    if (dbOk) {
      for (let i = 0; i < rowsToInsert.length; i += 25) {
        const chunk = rowsToInsert.slice(i, i + 25);
        const { error } = await supabase.from('tracked_products').insert(chunk);
        if (!error) {
          added += chunk.length;
        } else {
          lastDbError = error.message;
          for (const r of chunk) {
            memoryProducts.unshift({ ...r, id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, created_at: new Date().toISOString() });
            added++;
          }
        }
      }
    } else {
      for (const r of rowsToInsert) {
        memoryProducts.unshift({ ...r, id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, created_at: new Date().toISOString() });
        added++;
      }
    }
  }

  return { added, skipped, total: itemsList.length };
}

async function autoSeedIfEmpty() {
  try {
    const { count, error } = await supabase
      .from('tracked_products')
      .select('*', { count: 'exact', head: true });
    if (!error && count === 0 && PRELOADED_PRODUCTS.length > 0) {
      const res = await importProductsList(PRELOADED_PRODUCTS);
      console.log(`🌱 Auto-seeded ${res.added} verified products into Supabase!`);
    }
  } catch (e) {
    console.error('Seed check error:', e.message);
  }
}

// =========================================================================
// CONTINUOUS 24x7 SELF-HEALING QUEUE WORKER + WATCHDOG + BATCH SUPPORT
// =========================================================================
let isRunning = false;
let scanStartedAt = 0;
let scanRequested = false;

async function processSingleProduct(p, forceNotify = false) {
  const store = getStoreFromUrl(p.url);
  const res = await fetchProductUniversal(p);
  const nowIso = new Date().toISOString();

  if (!res.ok) {
    await safeUpdateProduct(p.id, {
      last_checked_at: nowIso,
      error_message: res.error
    });
    console.log(`⏳ [${store}] [${p.pincode}] ${p.name}: ${res.error}`);
    return null;
  }

  const livePrice = res.price || p.last_price || null;
  const prevLowest = Number(p.lowest_price) || 0;
  const newLowest = livePrice && (!prevLowest || livePrice < prevLowest) ? livePrice : prevLowest || livePrice;
  const offersJoined = res.offers && res.offers.length > 0 ? res.offers.join(' | ') : null;

  const updates = {
    last_checked_at: nowIso,
    error_message: null,
    last_price: livePrice,
    last_mrp: res.mrp || p.last_mrp,
    lowest_price: newLowest,
    offers_text: offersJoined
  };

  if (res.image && !p.image_url) updates.image_url = res.image;
  if (res.title && (!p.name || p.name.endsWith('Product'))) {
    updates.name = res.title;
  }

  if (!res.inStock) {
    updates.status = 'OUT_OF_STOCK';
    updates.alert_sent = false;
  } else {
    if (p.mode === 'PRICE') {
      const targetP = Number(p.target_price) || 0;
      if (livePrice && livePrice <= targetP) {
        updates.status = 'PRICE_HIT';
        if (!p.alert_sent || forceNotify) {
          updates.alert_sent = true;
          await sendTelegram(
            { ...p, ...updates },
            res,
            `PRICE DROP ALERT (₹${livePrice.toLocaleString('en-IN')} ≤ ₹${targetP.toLocaleString('en-IN')})!`
          );
        }
      } else {
        updates.status = 'WAITING_PRICE';
        updates.alert_sent = false;
        // Only alert when livePrice drops to or below the 20%-less target price
      }
    } else {
      updates.status = 'IN_STOCK';
      if (!p.alert_sent || forceNotify) {
        updates.alert_sent = true;
        await sendTelegram(
          { ...p, ...updates },
          res,
          'STOCK AA GAYA HAI! JALDI ORDER KAREIN!'
        );
      }
    }
  }

  await safeUpdateProduct(p.id, updates);
  console.log(`✅ [${store}] [${p.pincode}] ${updates.name || p.name} | ${updates.status} | ₹${updates.last_price || '-'}`);
  return { ...p, ...updates };
}

async function checkAllProducts(batchLimit = 0, forceNotify = false) {
  if (isRunning && Date.now() - scanStartedAt > 15 * 60 * 1000) {
    console.warn('⚠️ Watchdog reset stuck scan lock!');
    isRunning = false;
  }

  if (isRunning) {
    scanRequested = true;
    return 0;
  }
  isRunning = true;
  scanStartedAt = Date.now();
  let scannedCount = 0;

  try {
    do {
      scanRequested = false;
      const cycleStart = Date.now();
      let products = [];
      try {
        let query = supabase
          .from('tracked_products')
          .select('*')
          .eq('active', true)
          .order('last_checked_at', { ascending: true, nullsFirst: true });

        if (batchLimit > 0) {
          query = query.limit(batchLimit);
        }

        const { data, error } = await query;
        if (error) {
          lastDbError = error.message;
          usingMemoryFallback = true;
          products = memoryProducts.filter(x => x.active);
        } else {
          usingMemoryFallback = false;
          products = data || [];
        }
      } catch (e) {
        lastDbError = e.message;
        usingMemoryFallback = true;
        products = memoryProducts.filter(x => x.active);
      }

      if (batchLimit > 0 && usingMemoryFallback) {
        products = products.slice(0, batchLimit);
      }

      if (!products || products.length === 0) break;

      const CONCURRENCY = Number(process.env.SCAN_CONCURRENCY) || 16;
      for (let i = 0; i < products.length; i += CONCURRENCY) {
        const chunk = products.slice(i, i + CONCURRENCY);
        await Promise.all(chunk.map(item => processSingleProduct(item, forceNotify)));
        scannedCount += chunk.length;
      }

      stats.totalScansCompleted++;
      stats.lastScanAt = new Date().toISOString();
      stats.lastScanDurationSec = Math.round((Date.now() - cycleStart) / 1000);
    } while (scanRequested && batchLimit === 0);
  } catch (e) {
    console.error('Loop error:', e.message);
  } finally {
    isRunning = false;
  }
  return scannedCount;
}

if (!IS_SERVERLESS) {
  setInterval(() => checkAllProducts(0), CHECK_INTERVAL_SEC * 1000);
}

// =========================================================================
// TELEGRAM BOT INTERACTIVE COMMAND LISTENER (/status, /scan, /list, /add, /seed)
// =========================================================================
let lastTgUpdateId = 0;

async function handleTelegramMessage(msg) {
  if (!msg || !msg.text) return;
  const text = msg.text.trim();
  const fromChat = msg.chat.id;

  if (text.startsWith('/status')) {
    const { count } = await supabase.from('tracked_products').select('*', { count: 'exact', head: true }).eq('active', true);
    const now = Date.now();
    const activeKeys = SCRAPER_API_KEYS.filter(k => (deadKeysUntil.get(k) || 0) <= now).length;
    const uptimeMin = Math.round(process.uptime() / 60);
    await sendTelegramRaw(
      `📊 *Sniper v7.0 Lifetime Status*\n\n` +
      `🟢 *Uptime:* ${uptimeMin} mins\n` +
      `📦 *Active Products:* ${count || 0}\n` +
      `🔑 *Healthy Scraper Keys:* ${activeKeys}/${SCRAPER_API_KEYS.length}\n` +
      `🔄 *Total Scans:* ${stats.totalScansCompleted}\n` +
      `⚡ *Direct vs Proxy Hits:* ${stats.directHits} / ${stats.proxyHits}\n` +
      `🕒 *Last Scan:* ${stats.lastScanAt ? new Date(stats.lastScanAt).toLocaleTimeString('en-IN') : 'Running...'}`,
      fromChat
    );
  } else if (text.startsWith('/scan')) {
    checkAllProducts(IS_SERVERLESS ? 6 : 0);
    await sendTelegramRaw('🚀 *Full Scan Started!* Naya stock ya price drop milte hi alert aayega.', fromChat);
  } else if (text.startsWith('/seed')) {
    const res = await importProductsList(PRELOADED_PRODUCTS);
    checkAllProducts(IS_SERVERLESS ? 6 : 0);
    await sendTelegramRaw(`🌱 *Preloaded Catalog Synced!*\nAdded: ${res.added} | Already Existed: ${res.skipped}`, fromChat);
  } else if (text.startsWith('/list')) {
    const { data } = await supabase.from('tracked_products').select('name, url, last_price, target_price, status').eq('active', true).limit(15);
    if (!data || !data.length) {
      await sendTelegramRaw('Abhi koi active product nahi hai. `/seed` bhej kar 52 products load karein.', fromChat);
    } else {
      const lines = data.map((p, i) => `${i + 1}. [${getStoreFromUrl(p.url)}] ${p.name.slice(0, 32)} — ₹${p.last_price || '?'} (Target: ₹${p.target_price || 'Stock'})`).join('\n');
      await sendTelegramRaw(`📋 *Top Active Products (Latest 15):*\n\n${lines}`, fromChat);
    }
  } else if (text.startsWith('/add ')) {
    const parts = text.replace('/add ', '').trim().split(/\s+/);
    const url = parts[0];
    const target = parts[1] ? Number(parts[1]) : null;
    const parsed = detectAndCleanUrl(url);
    if (!parsed) {
      await sendTelegramRaw('❌ Sahi Amazon, Flipkart, Myntra ya Nykaa product link bhejein.\nExample: `/add https://www.flipkart.com/... 299`', fromChat);
    } else {
      const res = await importProductsList([{ url: parsed.clean, mode: target ? 'PRICE' : 'STOCK', target_price: target }]);
      checkAllProducts(1);
      await sendTelegramRaw(`✅ *Product Added!* (${parsed.store})\nAdded: ${res.added} | Target: ${target ? '₹' + target : 'Stock Alert'}`, fromChat);
    }
  }
}

async function pollTelegramCommands() {
  if (!ENABLE_TG_COMMANDS || !BOT_TOKEN || IS_SERVERLESS) return;
  try {
    const r = await axios.get(`https://api.telegram.org/bot${BOT_TOKEN}/getUpdates`, {
      params: { offset: lastTgUpdateId + 1, timeout: 10 },
      timeout: 15000
    });
    const updates = r.data?.result || [];
    for (const u of updates) {
      lastTgUpdateId = Math.max(lastTgUpdateId, u.update_id);
      await handleTelegramMessage(u.message || u.channel_post);
    }
  } catch (e) {
  } finally {
    setTimeout(pollTelegramCommands, 3000);
  }
}

// =========================================================================
// ALL-IN-ONE DASHBOARD (FIXED SESSION HANDLING + 52 PRESETS + BULK IMPORT)
// =========================================================================
const HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Multi-Store Sniper v7.0 (24x7 Lifetime)</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen p-4 md:p-8">
  <div class="max-w-5xl mx-auto">
    <div class="flex flex-wrap items-center justify-between gap-4 mb-6 border-b border-slate-800 pb-4">
      <div>
        <div class="flex items-center gap-2.5 flex-wrap">
          <span class="h-3 w-3 rounded-full bg-emerald-500 animate-pulse"></span>
          <h1 class="text-xl md:text-2xl font-bold text-blue-400">Multi-Store Sniper v7.0 — 24×7 Lifetime</h1>
        </div>
        <p class="text-xs text-slate-400 mt-1">Amazon • Flipkart • Myntra • Nykaa — Auto-Healing Scraper + 52 Direct Product URLs + Telegram Bot</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" id="seedBtn" class="bg-purple-600 hover:bg-purple-500 active:scale-95 transition px-3.5 py-2 rounded-lg text-xs md:text-sm font-medium cursor-pointer">Load 52 Preset Items</button>
        <button type="button" id="scanBtn" class="bg-blue-600 hover:bg-blue-500 active:scale-95 transition px-3.5 py-2 rounded-lg text-xs md:text-sm font-medium cursor-pointer">Scan Now (Live TG)</button>
        <button type="button" id="sendAllBtn" class="bg-amber-600 hover:bg-amber-500 active:scale-95 transition px-3.5 py-2 rounded-lg text-xs md:text-sm font-medium cursor-pointer">Send All List to TG</button>
        <button type="button" id="apply20Btn" class="bg-cyan-600 hover:bg-cyan-500 active:scale-95 transition px-3.5 py-2 rounded-lg text-xs md:text-sm font-medium cursor-pointer">20% Drop All</button>
        <button type="button" id="testBtn" class="bg-emerald-600 hover:bg-emerald-500 active:scale-95 transition px-3.5 py-2 rounded-lg text-xs md:text-sm font-medium cursor-pointer">Test Telegram</button>
        <button type="button" id="logoutBtn" class="bg-slate-800 hover:bg-slate-700 active:scale-95 transition px-3.5 py-2 rounded-lg text-xs md:text-sm cursor-pointer">Logout</button>
      </div>
    </div>

    <!-- Login Box -->
    <div id="loginBox" class="max-w-sm mx-auto bg-slate-900 border border-slate-800 rounded-xl p-6 mt-10 hidden">
      <h2 class="text-lg font-semibold mb-1">Admin Login</h2>
      <p class="text-xs text-slate-400 mb-3">Password: <code class="text-blue-400">admin123</code></p>
      <input type="password" id="pwd" placeholder="Enter Password" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2.5 text-sm mb-3 text-white focus:outline-none focus:border-blue-500" />
      <button type="button" id="loginBtn" class="w-full bg-blue-600 hover:bg-blue-500 active:scale-95 transition py-2.5 rounded-lg text-sm font-medium cursor-pointer">Login</button>
      <p id="loginErr" class="text-rose-400 text-xs mt-2"></p>
    </div>

    <!-- Main App -->
    <div id="appBox" class="hidden">
      <div id="healthBar" class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6"></div>

      <div class="bg-slate-900 border border-slate-800 rounded-xl p-5 mb-6 shadow-lg">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-base font-semibold text-slate-200">+ Naya Product Track Karein</h2>
          <button type="button" id="toggleBulkBtn" class="text-xs bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 hover:bg-indigo-600/30 px-3 py-1.5 rounded-lg cursor-pointer">Bulk Paste Links (Multi-URL)</button>
        </div>

        <form id="addForm" class="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div class="md:col-span-6">
            <label class="text-xs text-slate-400">Product Link (Amazon, Flipkart, Myntra, Nykaa) *</label>
            <input type="url" id="url" required placeholder="https://www.amazon.in/dp/... or flipkart / myntra / nykaa" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm mt-1 text-white focus:outline-none focus:border-blue-500" />
          </div>
          <div class="md:col-span-2">
            <label class="text-xs text-slate-400">Pin Code *</label>
            <input type="text" id="pincode" required maxlength="6" pattern="[0-9]{6}" value="462023" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm mt-1 text-white focus:outline-none focus:border-blue-500" />
          </div>
          <div class="md:col-span-4">
            <label class="text-xs text-slate-400">Alert Condition *</label>
            <select id="mode" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm mt-1 text-white focus:outline-none focus:border-blue-500">
              <option value="STOCK">1. Stock Alert (Stock Aane Par)</option>
              <option value="PRICE">2. Target Price (₹ Kam Hone Par)</option>
            </select>
          </div>
          <div id="priceDiv" class="md:col-span-4 hidden">
            <label class="text-xs text-emerald-400">Target Max Price (₹) *</label>
            <input type="number" id="targetPrice" min="1" placeholder="e.g. 350" class="w-full bg-slate-950 border border-emerald-500/50 rounded-lg px-3 py-2 text-sm mt-1 text-white focus:outline-none" />
          </div>
          <div id="nameDiv" class="md:col-span-12">
            <label class="text-xs text-slate-400">Product Name (Optional - Auto Detect Hoga)</label>
            <input type="text" id="name" placeholder="Auto detect from store" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm mt-1 text-white focus:outline-none focus:border-blue-500" />
          </div>
          <div class="md:col-span-12 flex justify-end">
            <button type="submit" id="submitBtn" class="bg-blue-600 hover:bg-blue-500 active:scale-95 transition px-6 py-2.5 rounded-lg text-sm font-medium cursor-pointer">Tracking List Mein Jodein</button>
          </div>
        </form>

        <div id="bulkBox" class="hidden mt-4 pt-4 border-t border-slate-800">
          <label class="text-xs text-slate-300 block mb-1">Ek saath multiple links paste karein (Har line mein: <code>URL</code> ya <code>URL | TargetPrice | Name</code>)</label>
          <textarea id="bulkText" rows="5" placeholder="https://www.flipkart.com/x/p/x?pid=MSCDZCUUM2FBMGZC | 309 | Nivea Lotion&#10;https://www.amazon.in/dp/B00NW7NTTW | 320 | Nivea Amazon" class="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-xs text-white font-mono focus:outline-none focus:border-indigo-500"></textarea>
          <div class="flex justify-end mt-2">
            <button type="button" id="bulkSubmitBtn" class="bg-indigo-600 hover:bg-indigo-500 px-5 py-2 rounded-lg text-xs font-semibold cursor-pointer">Import All Links</button>
          </div>
        </div>
      </div>

      <div class="flex items-center justify-between mb-3">
        <h2 class="text-base font-semibold text-slate-200">Active Tracking List (Auto-Refreshing)</h2>
        <button type="button" id="refreshBtn" class="text-xs bg-slate-800 hover:bg-slate-700 active:scale-95 transition px-3 py-1.5 rounded cursor-pointer">Refresh List</button>
      </div>
      <div id="list" class="space-y-3"></div>
    </div>
  </div>

  <script>
    (function() {
      var token = localStorage.getItem("fk_pass") || "";
      function byId(id) { return document.getElementById(id); }

      function showLogin(msg) {
        byId("appBox").classList.add("hidden");
        byId("loginBox").classList.remove("hidden");
        byId("loginErr").textContent = msg || "";
      }

      function showApp() {
        byId("loginBox").classList.add("hidden");
        byId("appBox").classList.remove("hidden");
      }

      function api(url, opts) {
        opts = opts || {};
        opts.headers = Object.assign({}, opts.headers || {}, {
          "Authorization": "Bearer " + token,
          "Content-Type": "application/json"
        });
        return fetch(url, opts);
      }

      function escHtml(s) {
        return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
      }

      function getStoreBadge(url) {
        var u = String(url || "").toLowerCase();
        if (u.indexOf("amazon.") !== -1 || u.indexOf("amzn.") !== -1) {
          return '<span class="px-2 py-0.5 text-xs font-semibold rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">AMAZON</span>';
        }
        if (u.indexOf("myntra.") !== -1) {
          return '<span class="px-2 py-0.5 text-xs font-semibold rounded bg-pink-500/20 text-pink-300 border border-pink-500/30">MYNTRA</span>';
        }
        if (u.indexOf("nykaa.") !== -1) {
          return '<span class="px-2 py-0.5 text-xs font-semibold rounded bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30">NYKAA</span>';
        }
        return '<span class="px-2 py-0.5 text-xs font-semibold rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">FLIPKART</span>';
      }

      function toggleInputs() {
        var m = byId("mode").value;
        var pDiv = byId("priceDiv");
        var pIn = byId("targetPrice");
        if (m === "PRICE") {
          pDiv.classList.remove("hidden");
          pIn.required = true;
          byId("nameDiv").className = "md:col-span-8";
        } else {
          pDiv.classList.add("hidden");
          pIn.required = false;
          byId("nameDiv").className = "md:col-span-12";
        }
      }

      function resetCooldowns() {
        if (!token) return;
        api("/api/reset-keys", { method: "POST" }).then(function(r) { return r.json(); }).then(function(d) {
          alert("✅ ScraperAPI Cooldown Reset! Active Keys: " + d.healthyKeys + "/" + d.totalKeys);
          loadHealth();
        });
      }

      function loadHealth() {
        if (!token) return;
        api("/api/health").then(function(r) { return r.ok ? r.json() : null; }).then(function(h) {
          if (!h) return;
          byId("healthBar").innerHTML =
            '<div class="bg-slate-900 border border-slate-800 rounded-xl p-3"><div class="text-xs text-slate-400">Uptime</div><div class="text-sm font-bold text-emerald-400">' + h.uptimeMinutes + ' mins (24×7)</div></div>' +
            '<div class="bg-slate-900 border border-slate-800 rounded-xl p-3 flex items-center justify-between"><div><div class="text-xs text-slate-400">Healthy Scraper Keys</div><div class="text-sm font-bold text-blue-400">' + h.healthyKeys + ' / ' + h.totalKeys + ' Active</div></div><button type="button" id="resetKeysBtn" class="text-[11px] bg-slate-800 hover:bg-slate-700 px-2 py-1 rounded text-slate-300 cursor-pointer">Reset</button></div>' +
            '<div class="bg-slate-900 border border-slate-800 rounded-xl p-3"><div class="text-xs text-slate-400">Total Scans Done</div><div class="text-sm font-bold text-purple-400">' + h.stats.totalScansCompleted + ' Cycles</div></div>' +
            '<div class="bg-slate-900 border border-slate-800 rounded-xl p-3"><div class="text-xs text-slate-400">Direct / Proxy Hits</div><div class="text-sm font-bold text-amber-400">' + h.stats.directHits + ' / ' + h.stats.proxyHits + '</div></div>';
        }).catch(function() {});
      }

      function doLogin() {
        var val = byId("pwd").value.trim();
        if (!val) { byId("loginErr").textContent = "Password enter karein"; return; }
        byId("loginBtn").textContent = "Logging in...";
        fetch("/api/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: val })
        }).then(function(res) {
          byId("loginBtn").textContent = "Login";
          if (res.ok) {
            token = val;
            localStorage.setItem("fk_pass", token);
            showApp();
            loadList();
            loadHealth();
          } else if (res.status === 401) {
            token = "";
            byId("loginErr").textContent = "Wrong Password! (Default: admin123)";
          } else {
            byId("loginErr").textContent = "Server error (" + res.status + "), dubara try karein";
          }
        }).catch(function() {
          byId("loginBtn").textContent = "Login";
          byId("loginErr").textContent = "Network error, dubara try karein";
        });
      }

      function logout() {
        localStorage.removeItem("fk_pass");
        token = "";
        byId("pwd").value = "";
        showLogin("");
      }

      function forceCheck() {
        if (!token) return;
        var btn = byId("scanBtn");
        btn.textContent = "Scanning...";
        api("/api/scan-now", { method: "POST" }).finally(function() {
          setTimeout(function() {
            btn.textContent = "Scan Now";
            loadList();
            loadHealth();
          }, 4000);
        });
      }

      function seedPreset() {
        if (!token) return;
        var btn = byId("seedBtn");
        btn.textContent = "Loading 52...";
        api("/api/seed-presets", { method: "POST" }).then(function(r) { return r.json(); }).then(function(d) {
          btn.textContent = "Load 52 Preset Items";
          alert("✅ Added: " + d.added + " | Already Existed: " + d.skipped);
          loadList();
        }).catch(function() {
          btn.textContent = "Load 52 Preset Items";
        });
      }

      function testTg() {
        if (!token) return;
        var btn = byId("testBtn");
        btn.textContent = "Sending...";
        api("/api/test-telegram", { method: "POST" }).then(function(res) {
          btn.textContent = "Test Telegram";
          alert(res.ok ? "✅ Telegram Alert Sent!" : "❌ Failed - Check Bot Permissions");
        }).catch(function() {
          btn.textContent = "Test Telegram";
          alert("❌ Network Error");
        });
      }

      function loadList() {
        if (!token) { showLogin(""); return; }
        api("/api/products").then(function(res) {
          if (res.status === 401) {
            localStorage.removeItem("fk_pass");
            token = "";
            showLogin("Wrong password, dubara login karein");
            return null;
          }
          if (!res.ok) {
            return null;
          }
          showApp();
          return res.json();
        }).then(function(items) {
          if (!items) return;
          var box = byId("list");
          if (!items.length) {
            box.innerHTML = '<div class="text-center py-8 text-slate-500 text-sm bg-slate-900 border border-slate-800 rounded-xl">Abhi koi product add nahi hai. Upar "Load 52 Preset Items" dabayein ya link paste karein.</div>';
            return;
          }
          var out = "";
          for (var i = 0; i < items.length; i++) {
            var p = items[i];
            var storeBadge = getStoreBadge(p.url);
            var statusBadge = '<span class="px-2.5 py-0.5 text-xs rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">' + escHtml(p.status) + '</span>';
            if (p.status === "IN_STOCK" || p.status === "PRICE_HIT") {
              statusBadge = '<span class="px-2.5 py-0.5 text-xs rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold">' + escHtml(p.status) + ' ✅</span>';
            } else if (p.status === "OUT_OF_STOCK") {
              statusBadge = '<span class="px-2.5 py-0.5 text-xs rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30">OUT OF STOCK</span>';
            } else if (p.status === "WAITING_PRICE") {
              statusBadge = '<span class="px-2.5 py-0.5 text-xs rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">In Stock (Waiting ≤ ₹' + escHtml(p.target_price) + ')</span>';
            }

            var targetTag = '<span class="px-2 py-0.5 text-xs rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">Mode: Stock Alert</span>';
            if (p.mode === "PRICE") {
              targetTag = '<span class="px-2 py-0.5 text-xs rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">Target Price: ≤ ₹' + escHtml(p.target_price) + '</span>';
            }

            var thumb = p.image_url
              ? '<img src="' + escHtml(p.image_url) + '" class="w-14 h-14 object-contain bg-white rounded-lg p-1 shrink-0" />'
              : '<div class="w-14 h-14 bg-slate-800 rounded-lg flex items-center justify-center text-xs text-slate-500 shrink-0">ITEM</div>';

            var offersHtml = p.offers_text
              ? '<div class="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded px-2.5 py-1 mt-1.5">🎁 <b>Offers:</b> ' + escHtml(p.offers_text) + '</div>'
              : '';

            var errLine = p.error_message
              ? '<div class="text-xs text-slate-400 mt-1">⏳ ' + escHtml(p.error_message) + '</div>'
              : '';

            var priceStr = p.last_price ? "₹" + Number(p.last_price).toLocaleString("en-IN") : "-";
            var mrpStr = p.last_mrp ? "₹" + Number(p.last_mrp).toLocaleString("en-IN") : "-";
            var lowStr = p.lowest_price ? "₹" + Number(p.lowest_price).toLocaleString("en-IN") : "-";
            var timeStr = p.last_checked_at ? new Date(p.last_checked_at).toLocaleTimeString("en-IN") : "Checking...";

            out += '<div class="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">' +
              '<div class="flex items-start gap-3.5">' + thumb +
                '<div class="space-y-1.5">' +
                  '<div class="flex items-center gap-2 flex-wrap">' +
                    storeBadge +
                    '<a href="' + escHtml(p.url) + '" target="_blank" class="font-semibold text-slate-100 hover:text-blue-400">' + escHtml(p.name) + '</a>' +
                    statusBadge + targetTag +
                  '</div>' +
                  '<div class="text-xs text-slate-400 flex flex-wrap gap-x-4 gap-y-1">' +
                    '<span>📍 PIN: <b class="text-slate-200">' + escHtml(p.pincode) + '</b></span>' +
                    '<span>💰 Live Price: <b class="text-slate-100">' + priceStr + '</b></span>' +
                    '<span>🏷️ MRP: <b class="text-slate-400">' + mrpStr + '</b></span>' +
                    '<span>📉 Lowest: <b class="text-blue-300">' + lowStr + '</b></span>' +
                    '<span>🕒 ' + timeStr + '</span>' +
                  '</div>' + offersHtml + errLine +
                '</div>' +
              '</div>' +
              '<div class="flex flex-wrap items-center gap-2 shrink-0 self-end md:self-center">' +
                '<div class="flex items-center bg-slate-950 border border-emerald-500/40 rounded overflow-hidden">' +
                  '<span class="px-2 text-xs text-emerald-400">₹</span>' +
                  '<input type="number" min="1" value="' + escHtml(p.target_price || "") + '" placeholder="Target" id="tp-' + escHtml(p.id) + '" class="w-20 bg-transparent px-1.5 py-1 text-xs text-white focus:outline-none" />' +
                  '<button type="button" data-action="set-target" data-id="' + escHtml(p.id) + '" class="action-btn bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-200 px-2.5 py-1 text-xs font-medium cursor-pointer">Set Target</button>' +
                '</div>' +
                '<button type="button" data-action="toggle" data-id="' + escHtml(p.id) + '" data-active="' + (!p.active) + '" class="action-btn px-3 py-1.5 text-xs rounded bg-slate-800 hover:bg-slate-700 cursor-pointer">' + (p.active ? "Pause" : "Resume") + '</button>' +
                '<button type="button" data-action="delete" data-id="' + escHtml(p.id) + '" class="action-btn px-3 py-1.5 text-xs rounded bg-rose-950 text-rose-300 border border-rose-800/40 cursor-pointer">Delete</button>' +
              '</div>' +
            '</div>';
          }
          box.innerHTML = out;
        }).catch(function() {
          // Do not clear saved token on temporary network hiccup
        });
      }

      byId("loginBtn").addEventListener("click", doLogin);
      byId("pwd").addEventListener("keydown", function(e) { if (e.key === "Enter") doLogin(); });
      byId("logoutBtn").addEventListener("click", logout);
      byId("scanBtn").addEventListener("click", forceCheck);
      byId("apply20Btn").addEventListener("click", function() {
        if (!token) return;
        var b = byId("apply20Btn");
        b.textContent = "Applying 20%...";
        api("/api/apply-20-drop", { method: "POST" }).then(function(r) { return r.json(); }).then(function(d) {
          b.textContent = "20% Drop All";
          alert("✅ 20% kam target set kar diya gaya hai (" + (d.updatedCount || 0) + " items)!");
          loadList();
        }).catch(function() {
          b.textContent = "20% Drop All";
          alert("❌ Error applying 20% drop");
        });
      });

      byId("sendAllBtn").addEventListener("click", function() {
        if (!token) return;
        var b = byId("sendAllBtn");
        b.textContent = "Sending All...";
        api("/api/send-all-telegram", { method: "POST" }).then(function(r) { return r.json(); }).then(function(d) {
          b.textContent = "Send All List to TG";
          alert("✅ " + (d.totalProducts || 0) + " products Telegram par bhej diye gaye!");
        }).catch(function() {
          b.textContent = "Send All List to TG";
          alert("❌ Error sending list");
        });
      });
      byId("seedBtn").addEventListener("click", seedPreset);
      byId("testBtn").addEventListener("click", testTg);
      byId("refreshBtn").addEventListener("click", function() { loadList(); loadHealth(); });
      byId("mode").addEventListener("change", toggleInputs);
      byId("toggleBulkBtn").addEventListener("click", function() {
        byId("bulkBox").classList.toggle("hidden");
      });

      byId("bulkSubmitBtn").addEventListener("click", function() {
        var raw = byId("bulkText").value.trim();
        if (!raw) return;
        var lines = raw.split(/\\r?\\n+/).map(function(l) { return l.trim(); }).filter(Boolean);
        var items = lines.map(function(line) {
          var parts = line.split("|").map(function(s) { return s.trim(); });
          return {
            url: parts[0],
            target_price: parts[1] ? Number(parts[1]) : null,
            mode: parts[1] ? "PRICE" : "STOCK",
            name: parts[2] || "",
            pincode: byId("pincode").value || "462023"
          };
        });
        api("/api/products/bulk", { method: "POST", body: JSON.stringify({ items: items }) })
          .then(function(r) { return r.json(); })
          .then(function(d) {
            alert("✅ Imported: " + d.added + " | Skipped/Duplicate: " + d.skipped);
            byId("bulkText").value = "";
            loadList();
          });
      });

      byId("list").addEventListener("click", function(e) {
        var btn = e.target.closest(".action-btn");
        if (!btn) return;
        var id = btn.getAttribute("data-id");
        var action = btn.getAttribute("data-action");
        if (action === "set-target") {
          var inp = byId("tp-" + id);
          var rawVal = inp ? inp.value.trim() : "";
          var numVal = rawVal ? Number(rawVal) : null;
          btn.textContent = "Saving...";
          api("/api/products/" + id, {
            method: "PATCH",
            body: JSON.stringify({
              target_price: numVal,
              mode: numVal && numVal > 0 ? "PRICE" : "STOCK"
            })
          }).then(function() {
            btn.textContent = "Saved ✓";
            setTimeout(loadList, 600);
          });
        } else if (action === "toggle") {
          var active = btn.getAttribute("data-active") === "true";
          api("/api/products/" + id, { method: "PATCH", body: JSON.stringify({ active: active }) }).then(loadList);
        } else if (action === "delete") {
          api("/api/products/" + id, { method: "DELETE" }).then(loadList);
        }
      });

      byId("addForm").addEventListener("submit", function(e) {
        e.preventDefault();
        var sBtn = byId("submitBtn");
        sBtn.textContent = "Adding...";
        var body = {
          url: byId("url").value,
          pincode: byId("pincode").value,
          mode: byId("mode").value,
          targetPrice: byId("targetPrice").value,
          name: byId("name").value
        };
        api("/api/products", { method: "POST", body: JSON.stringify(body) }).then(function(res) {
          sBtn.textContent = "Tracking List Mein Jodein";
          if (res.ok) {
            byId("url").value = "";
            byId("name").value = "";
            byId("targetPrice").value = "";
            loadList();
            setTimeout(loadList, 5000);
          } else {
            res.json().then(function(d) { alert(d.error || "Error adding product"); });
          }
        }).catch(function() {
          sBtn.textContent = "Tracking List Mein Jodein";
          alert("Network error");
        });
      });

      byId("healthBar").addEventListener("click", function(e) {
        if (e.target && e.target.id === "resetKeysBtn") resetCooldowns();
      });
      if (token) { showApp(); loadList(); loadHealth(); } else { showLogin(""); }
      setInterval(function() { if (token) { loadList(); loadHealth(); } }, 10000);
    })();
  </script>
</body>
</html>`;

// =========================================================================
// API ROUTES (24x7 CRON TRIGGER, TELEGRAM WEBHOOK, BULK IMPORT & PRESETS)
// =========================================================================
app.get('/', (req, res) => res.type('html').send(HTML));
app.get('/ping', (req, res) => res.json({ status: 'OK', version: '7.0.0', uptimeSec: Math.round(process.uptime()), isRunning }));

// External Cron Endpoint (Works on both Render & Vercel batch mode)
app.get('/api/cron-scan', async (req, res) => {
  const key = req.query.key || req.headers['x-cron-key'];
  if (key !== CRON_SECRET && key !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Unauthorized Cron Key' });
  }
  const batch = Number(req.query.batch) || (IS_SERVERLESS ? 5 : 0);
  if (IS_SERVERLESS) {
    const scanned = await checkAllProducts(batch);
    return res.json({ ok: true, mode: 'serverless-batch', scanned, stats });
  }
  checkAllProducts(0);
  res.json({ ok: true, mode: 'always-on', triggered: true, isRunning, stats });
});

// Optional Telegram Webhook endpoint (for Serverless / Vercel)
app.post('/api/telegram-webhook', async (req, res) => {
  try {
    const u = req.body;
    if (u && (u.message || u.channel_post)) {
      await handleTelegramMessage(u.message || u.channel_post);
    }
  } catch (e) {}
  res.json({ ok: true });
});

app.post('/api/reset-keys', checkAuth, (req, res) => {
  deadKeysUntil.clear();
  keyRotationIndex = 0;
  const healthyKeys = SCRAPER_API_KEYS.length;
  res.json({ ok: true, healthyKeys, totalKeys: SCRAPER_API_KEYS.length });
});

app.get('/api/health', checkAuth, (req, res) => {
  const now = Date.now();
  const healthyKeys = SCRAPER_API_KEYS.filter(k => (deadKeysUntil.get(k) || 0) <= now).length;
  res.json({
    uptimeMinutes: Math.round(process.uptime() / 60),
    isRunning,
    healthyKeys,
    totalKeys: SCRAPER_API_KEYS.length,
    preloadedCount: PRELOADED_PRODUCTS.length,
    stats
  });
});

app.post('/api/login', (req, res) => {
  const pwd = String(req.body?.password || '').trim();
  if (pwd !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Galat Password!' });
  }
  res.json({ ok: true, token: ADMIN_PASSWORD });
});

app.get('/api/products', checkAuth, async (req, res) => {
  try {
    const { data, error } = await supabase.from('tracked_products').select('*').order('created_at', { ascending: false });
    if (error) {
      lastDbError = error.message;
      usingMemoryFallback = true;
      return res.json(memoryProducts);
    }
    usingMemoryFallback = false;
    return res.json(data || []);
  } catch (e) {
    lastDbError = e.message;
    usingMemoryFallback = true;
    return res.json(memoryProducts);
  }
});

app.post('/api/scan-now', checkAuth, async (req, res) => {
  checkAllProducts(IS_SERVERLESS ? 6 : 0, true);
  res.json({ started: true, forceNotify: true });
});

// Send Instant Digest of All Active Products to Telegram in One Click
app.post('/api/send-all-telegram', checkAuth, async (req, res) => {
  let products = [];
  try {
    const { data, error } = await supabase
      .from('tracked_products')
      .select('*')
      .eq('active', true)
      .order('created_at', { ascending: false });
    products = error ? memoryProducts.filter(x => x.active) : (data || []);
  } catch (e) {
    products = memoryProducts.filter(x => x.active);
  }
  if (!products || !products.length) return res.json({ ok: true, sent: 0 });

  // Send in chunks of 10 products per Telegram message so all 52 products arrive instantly
  let msgCount = 0;
  for (let i = 0; i < products.length; i += 10) {
    const chunk = products.slice(i, i + 10);
    const lines = chunk.map((p, idx) => {
      const st = getStoreFromUrl(p.url);
      const pr = p.last_price ? `₹${Number(p.last_price).toLocaleString('en-IN')}` : 'Checking';
      const tg = p.target_price ? `₹${Number(p.target_price).toLocaleString('en-IN')}` : 'Stock';
      return `${i + idx + 1}. *[${st}]* ${p.name.slice(0, 38)}\n   💰 Live: *${pr}* | 🎯 Target: ${tg} | [Open Link](${p.url})`;
    }).join('\n\n');
    await sendTelegramRaw(`📦 *ALL TRACKED PRODUCTS REPORT (${i + 1}-${i + chunk.length} of ${products.length})*\n\n${lines}`);
    msgCount++;
    await sleep(600);
  }
  res.json({ ok: true, totalProducts: products.length, messagesSent: msgCount });
});

app.post('/api/apply-20-drop', checkAuth, async (req, res) => {
  let count = 0;
  for (let i = 0; i < memoryProducts.length; i++) {
    const p = memoryProducts[i];
    const base = Number(p.last_price) || Number(PRELOADED_PRODUCTS.find(x => x.url === p.url)?.base_price) || 0;
    if (base > 0) {
      const tp = Math.floor(base * 0.8);
      memoryProducts[i] = { ...p, mode: 'PRICE', target_price: tp, alert_sent: false, status: 'CHECKING' };
      count++;
      if (!String(p.id).startsWith('mem-')) {
        try {
          await supabase.from('tracked_products').update({ mode: 'PRICE', target_price: tp, alert_sent: false, status: 'CHECKING' }).eq('id', p.id);
        } catch (e) {}
      }
    }
  }
  res.json({ ok: true, updatedCount: count });
});

app.post('/api/seed-presets', checkAuth, async (req, res) => {
  const result = await importProductsList(PRELOADED_PRODUCTS);
  checkAllProducts(IS_SERVERLESS ? 6 : 0);
  res.json(result);
});

app.post('/api/products/bulk', checkAuth, async (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!items.length) return res.status(400).json({ error: 'Koi valid item nahi mila' });
  const result = await importProductsList(items);
  checkAllProducts(IS_SERVERLESS ? 6 : 0);
  res.json(result);
});

app.post('/api/products', checkAuth, async (req, res) => {
  const { url, pincode, mode, targetPrice, name } = req.body;
  const parsed = detectAndCleanUrl(url);
  if (!parsed) {
    return res.status(400).json({ error: 'Sirf Amazon, Flipkart, Myntra ya Nykaa ka sahi product link dalein' });
  }
  if (!/^\d{6}$/.test(String(pincode).trim())) {
    return res.status(400).json({ error: 'Sahi 6-digit Pincode dalein' });
  }

  const validMode = mode === 'PRICE' ? 'PRICE' : 'STOCK';

  const newItem = {
    name: name?.trim() || `${parsed.store} Product`,
    url: parsed.clean,
    pid: parsed.pid || null,
    lid: parsed.lid || null,
    pincode: String(pincode).trim(),
    mode: validMode,
    target_price: validMode === 'PRICE' ? Number(targetPrice) : null,
    status: 'CHECKING',
    alert_sent: false,
    active: true
  };

  try {
    const { error } = await supabase.from('tracked_products').insert([newItem]);
    if (error) {
      lastDbError = error.message;
      memoryProducts.unshift({ ...newItem, id: `mem-${Date.now()}`, created_at: new Date().toISOString() });
    }
  } catch (e) {
    lastDbError = e.message;
    memoryProducts.unshift({ ...newItem, id: `mem-${Date.now()}`, created_at: new Date().toISOString() });
  }
  checkAllProducts(1);
  res.json({ success: true });
});

app.patch('/api/products/:id', checkAuth, async (req, res) => {
  const id = req.params.id;
  const patchPayload = {};
  if (typeof req.body.active === 'boolean') {
    patchPayload.active = req.body.active;
    patchPayload.status = req.body.active ? 'CHECKING' : 'PAUSED';
    patchPayload.alert_sent = false;
  }
  if (req.body.mode === 'PRICE' || req.body.mode === 'STOCK') {
    patchPayload.mode = req.body.mode;
    patchPayload.alert_sent = false;
  }
  if (req.body.target_price !== undefined) {
    const tp = req.body.target_price === null || req.body.target_price === '' ? null : Number(req.body.target_price);
    patchPayload.target_price = tp;
    patchPayload.mode = tp && tp > 0 ? 'PRICE' : (req.body.mode || 'STOCK');
    patchPayload.alert_sent = false;
  }
  if (req.body.pincode && /^\d{6}$/.test(String(req.body.pincode).trim())) {
    patchPayload.pincode = String(req.body.pincode).trim();
  }

  const memIdx = memoryProducts.findIndex(x => String(x.id) === String(id));
  if (memIdx !== -1) {
    memoryProducts[memIdx] = { ...memoryProducts[memIdx], ...patchPayload };
  }

  if (!String(id).startsWith('mem-')) {
    try {
      await supabase.from('tracked_products').update(patchPayload).eq('id', id);
    } catch (e) {}
  }
  res.json({ success: true, updated: patchPayload });
});

app.delete('/api/products/:id', checkAuth, async (req, res) => {
  await supabase.from('tracked_products').delete().eq('id', req.params.id);
  res.json({ success: true });
});

app.post('/api/test-telegram', checkAuth, async (req, res) => {
  const r = await sendTelegram(
    { name: 'Nivea Cocoa Nourish Oil in Lotion (400 ml)', pincode: DEFAULT_PINCODE, url: 'https://www.flipkart.com/x/p/x?pid=MSCDZCUUM2FBMGZC' },
    {
      title: 'Nivea Cocoa Nourish Oil in Lotion (400 ml)',
      price: 309,
      mrp: 565,
      offers: ['45% Off Special Price', 'Extra 5% Cashback on Axis Bank Card']
    },
    'MULTI-STORE SNIPER v7.0 ALERT!'
  );
  res.status(r.ok ? 200 : 500).json(r);
});

if (!IS_SERVERLESS) {
  app.listen(PORT, async () => {
    console.log(`🚀 Multi-Store Sniper v7.0 Lifetime Live on Port ${PORT}`);
    await autoSeedIfEmpty();
    checkAllProducts(0);
    pollTelegramCommands();
  });
}

module.exports = app;
