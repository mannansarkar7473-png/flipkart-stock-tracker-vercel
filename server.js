const express = require('express');
const axios = require('axios');
const cheerio = require('cheerio');
const { createClient } = require('@supabase/supabase-js');
let Pool = null;
try {
  ({ Pool } = require('pg'));
} catch (e) {
  console.warn('ℹ️ Optional pg module not installed; using Supabase/in-memory store.');
}

const app = express();
const PORT = process.env.PORT || 3000;
const SERVICE_ROLE = (process.env.SERVICE_ROLE || 'all').toLowerCase(); // 'web', 'worker', or 'all'

// =========================================================================
// CONFIGURATION & CREDENTIALS (ENV OVERRIDABLE)
// =========================================================================
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://vpqhayqkovxerxertwuv.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZwcWhheXFrb3Z4ZXJ4ZXJ0d3V2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUwNzI1MzYsImV4cCI6MjExMDY0ODUzNn0.3vAnKw1pzzVMt4MWmKIh82Qgghkf_6rL9EtDD0W-ZOc';
const DATABASE_URL = process.env.DATABASE_URL || ''; // Optional Render PostgreSQL connection string

const BOT_TOKEN = process.env.BOT_TOKEN || '9242430164:AAE9YigL7yAWhKKX_EUZlQBiCWx0NSgUCpE';
const CHAT_ID = process.env.CHAT_ID || '-1004305890096';

// Primary API / Affiliate Feed Credentials (Optional until partner keys are configured)
const FLIPKART_AFFILIATE_ID = process.env.FLIPKART_AFFILIATE_ID || '';
const FLIPKART_AFFILIATE_TOKEN = process.env.FLIPKART_AFFILIATE_TOKEN || '';
const AMAZON_CREATORS_API_KEY = process.env.AMAZON_CREATORS_API_KEY || '';
const AMAZON_CREATORS_SECRET = process.env.AMAZON_CREATORS_SECRET || '';
const AMAZON_PARTNER_TAG = process.env.AMAZON_PARTNER_TAG || '';
const MYNTRA_PARTNER_FEED_URL = process.env.MYNTRA_PARTNER_FEED_URL || '';
const NYKAA_PARTNER_FEED_URL = process.env.NYKAA_PARTNER_FEED_URL || '';
const SHOPSY_PARTNER_FEED_URL = process.env.SHOPSY_PARTNER_FEED_URL || '';

// Secondary Permitted Check Config
const SCRAPER_API_KEYS = (process.env.SCRAPER_API_KEY || 'd8c5f8bb94d6c8e304c5ecf9d55bb57f')
  .split(',')
  .map(k => k.trim())
  .filter(Boolean);

const EARNKARO_TOKEN = process.env.EARNKARO_TOKEN || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJfaWQiOiI2NmQ5ZGUzZmY4YjQ0MTg3OTVkN2JiYzYiLCJlYXJua2FybyI6IjM3NDQzNTgiLCJpYXQiOjE3OTUxMjA0MTF9.Ck58ZbaopkF5nTtiEnMoGh9yuGfulKkORJR-rZlRmAw';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const CRON_SECRET = process.env.CRON_SECRET || 'sniper24x7';
const DEFAULT_PINCODE = process.env.DEFAULT_PINCODE || '462023';
const CHECK_INTERVAL_SEC = Number(process.env.CHECK_INTERVAL_SEC) || 180; // Every 3 minutes
const SCAN_CONCURRENCY = Number(process.env.SCAN_CONCURRENCY) || 8;
const PER_DOMAIN_GAP_MS = Number(process.env.PER_DOMAIN_GAP_MS) || 1200;
const ENABLE_BROWSER_CHECKS = (process.env.ENABLE_BROWSER_CHECKS || 'true').toLowerCase() === 'true';
const ENABLE_TG_COMMANDS = (process.env.ENABLE_TG_COMMANDS || 'true').toLowerCase() === 'true';
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
// =========================================================================

// =========================================================================
// EXISTING 99 PRODUCTS (PRESERVED FROM India_Deal_Radar_99_Products.xlsx)
// =========================================================================
const INITIAL_99_PRODUCTS = [
  {
    "id": "IDR-01-FLIPKART",
    "sku": "IDR-01-FLIPKART",
    "merchant": "flipkart",
    "category": "Body Lotion",
    "name": "Nivea Cocoa Nourish Oil in Lotion (400 ml)",
    "variant": "400 ml",
    "url": "https://www.flipkart.com/x/p/x?pid=MSCDZCUUM2FBMGZC",
    "url_type": "direct_product",
    "product_id": "MSCDZCUUM2FBMGZC",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 565,
    "reference_price_inr": 309,
    "target_price": 247
  },
  {
    "id": "IDR-01-AMAZON",
    "sku": "IDR-01-AMAZON",
    "merchant": "amazon",
    "category": "Body Lotion",
    "name": "Nivea Cocoa Nourish Oil in Lotion (400 ml)",
    "variant": "400 ml",
    "url": "https://www.amazon.in/Nivea-Cocoa-Nourish-Lotion-400ml/dp/B00NW7NTTW",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 565,
    "reference_price_inr": 337,
    "target_price": 269
  },
  {
    "id": "IDR-01-MYNTRA",
    "sku": "IDR-01-MYNTRA",
    "merchant": "myntra",
    "category": "Body Lotion",
    "name": "Nivea Cocoa Nourish Oil in Lotion (400 ml)",
    "variant": "400 ml",
    "url": "https://www.myntra.com/body-cream-and-lotion/nivea/nivea-cocoa-nourish-body-lotion-hyaluronic-acid-moisturizer-face-cream-for-dry-skin-400ml/1884773/buy",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 565,
    "reference_price_inr": 365,
    "target_price": 292
  },
  {
    "id": "IDR-01-NYKAA",
    "sku": "IDR-01-NYKAA",
    "merchant": "nykaa",
    "category": "Body Lotion",
    "name": "Nivea Cocoa Nourish Oil in Lotion (400 ml)",
    "variant": "400 ml",
    "url": "https://www.nykaa.com/nivea-body-lotion-oil-in-lotion-cocoa-nourish-for-very-dry-skin/p/662352",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 565,
    "reference_price_inr": 395,
    "target_price": 316
  },
  {
    "id": "IDR-01-SHOPSY",
    "sku": "IDR-01-SHOPSY",
    "merchant": "shopsy",
    "category": "Body Lotion",
    "name": "Nivea Cocoa Nourish Oil in Lotion (400 ml)",
    "variant": "400 ml",
    "url": "https://www.shopsy.in/search?q=Nivea+Cocoa+Nourish+Body+Lotion+400ml",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 565,
    "reference_price_inr": 315,
    "target_price": 252
  },
  {
    "id": "IDR-02-FLIPKART",
    "sku": "IDR-02-FLIPKART",
    "merchant": "flipkart",
    "category": "Bathing Soap",
    "name": "Dettol Original Bathing Soap Combo (10 x 125g (1250g))",
    "variant": "10 x 125g (1250g)",
    "url": "https://www.flipkart.com/dettol-original-bathing-soap-men-women-face-body-hands-combo-summer/p/itmd6631052fd5f5?pid=SOPFQPDVE94YEYZV",
    "url_type": "direct_product",
    "product_id": "SOPFQPDVE94YEYZV",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 950,
    "reference_price_inr": 898,
    "target_price": 718
  },
  {
    "id": "IDR-02-AMAZON",
    "sku": "IDR-02-AMAZON",
    "merchant": "amazon",
    "category": "Bathing Soap",
    "name": "Dettol Original Bathing Soap Combo (10 x 125g (1250g))",
    "variant": "10 x 125g (1250g)",
    "url": "https://www.amazon.in/s?k=Dettol+Original+Bathing+Soap+125g+Pack+of+10",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 950,
    "reference_price_inr": 865,
    "target_price": 692
  },
  {
    "id": "IDR-02-MYNTRA",
    "sku": "IDR-02-MYNTRA",
    "merchant": "myntra",
    "category": "Bathing Soap",
    "name": "Dettol Original Bathing Soap Combo (10 x 125g (1250g))",
    "variant": "10 x 125g (1250g)",
    "url": "https://www.myntra.com/dettol-original-bathing-soap-125g-pack-of-10",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 950,
    "reference_price_inr": 910,
    "target_price": 728
  },
  {
    "id": "IDR-02-NYKAA",
    "sku": "IDR-02-NYKAA",
    "merchant": "nykaa",
    "category": "Bathing Soap",
    "name": "Dettol Original Bathing Soap Combo (10 x 125g (1250g))",
    "variant": "10 x 125g (1250g)",
    "url": "https://www.nykaa.com/search/result/?q=Dettol+Original+Bathing+Soap+125g+Pack+of+10",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 950,
    "reference_price_inr": 925,
    "target_price": 740
  },
  {
    "id": "IDR-02-SHOPSY",
    "sku": "IDR-02-SHOPSY",
    "merchant": "shopsy",
    "category": "Bathing Soap",
    "name": "Dettol Original Bathing Soap Combo (10 x 125g (1250g))",
    "variant": "10 x 125g (1250g)",
    "url": "https://www.shopsy.in/search?q=Dettol+Original+Bathing+Soap+125g+Pack+of+10",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 950,
    "reference_price_inr": 855,
    "target_price": 684
  },
  {
    "id": "IDR-03-AMAZON",
    "sku": "IDR-03-AMAZON",
    "merchant": "amazon",
    "category": "Bathing Soap",
    "name": "Dettol Original Bathing Soap Combo (10 x 150g (1500g))",
    "variant": "10 x 150g (1500g)",
    "url": "https://www.amazon.in/s?k=Dettol+Original+Bathing+Soap+150g+Pack+of+10",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 1150,
    "reference_price_inr": 1020,
    "target_price": 816
  },
  {
    "id": "IDR-03-MYNTRA",
    "sku": "IDR-03-MYNTRA",
    "merchant": "myntra",
    "category": "Bathing Soap",
    "name": "Dettol Original Bathing Soap Combo (10 x 150g (1500g))",
    "variant": "10 x 150g (1500g)",
    "url": "https://www.myntra.com/dettol-original-bathing-soap-150g-pack-of-10",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 1150,
    "reference_price_inr": 1080,
    "target_price": 864
  },
  {
    "id": "IDR-03-NYKAA",
    "sku": "IDR-03-NYKAA",
    "merchant": "nykaa",
    "category": "Bathing Soap",
    "name": "Dettol Original Bathing Soap Combo (10 x 150g (1500g))",
    "variant": "10 x 150g (1500g)",
    "url": "https://www.nykaa.com/search/result/?q=Dettol+Original+Bathing+Soap+150g+Pack+of+10",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 1150,
    "reference_price_inr": 1100,
    "target_price": 880
  },
  {
    "id": "IDR-03-SHOPSY",
    "sku": "IDR-03-SHOPSY",
    "merchant": "shopsy",
    "category": "Bathing Soap",
    "name": "Dettol Original Bathing Soap Combo (10 x 150g (1500g))",
    "variant": "10 x 150g (1500g)",
    "url": "https://www.shopsy.in/search?q=Dettol+Original+Bathing+Soap+150g+Pack+of+10",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 1150,
    "reference_price_inr": 999,
    "target_price": 799
  },
  {
    "id": "IDR-04-FLIPKART",
    "sku": "IDR-04-FLIPKART",
    "merchant": "flipkart",
    "category": "Toothpaste",
    "name": "Dabur Red Ayurvedic Toothpaste (700g Pack)",
    "variant": "700g Pack",
    "url": "https://www.flipkart.com/x/p/x?pid=TPSG5H7NHHC6VDHT",
    "url_type": "direct_product",
    "product_id": "TPSG5H7NHHC6VDHT",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 524,
    "reference_price_inr": 464,
    "target_price": 371
  },
  {
    "id": "IDR-04-AMAZON",
    "sku": "IDR-04-AMAZON",
    "merchant": "amazon",
    "category": "Toothpaste",
    "name": "Dabur Red Ayurvedic Toothpaste (700g Pack)",
    "variant": "700g Pack",
    "url": "https://www.amazon.in/s?k=Dabur+Red+Toothpaste+700g",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 524,
    "reference_price_inr": 385,
    "target_price": 308
  },
  {
    "id": "IDR-04-MYNTRA",
    "sku": "IDR-04-MYNTRA",
    "merchant": "myntra",
    "category": "Toothpaste",
    "name": "Dabur Red Ayurvedic Toothpaste (700g Pack)",
    "variant": "700g Pack",
    "url": "https://www.myntra.com/dabur-red-toothpaste-700g",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 524,
    "reference_price_inr": 450,
    "target_price": 360
  },
  {
    "id": "IDR-04-NYKAA",
    "sku": "IDR-04-NYKAA",
    "merchant": "nykaa",
    "category": "Toothpaste",
    "name": "Dabur Red Ayurvedic Toothpaste (700g Pack)",
    "variant": "700g Pack",
    "url": "https://www.nykaa.com/search/result/?q=Dabur+Red+Toothpaste+700g",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 524,
    "reference_price_inr": 470,
    "target_price": 376
  },
  {
    "id": "IDR-04-SHOPSY",
    "sku": "IDR-04-SHOPSY",
    "merchant": "shopsy",
    "category": "Toothpaste",
    "name": "Dabur Red Ayurvedic Toothpaste (700g Pack)",
    "variant": "700g Pack",
    "url": "https://www.shopsy.in/search?q=Dabur+Red+Toothpaste+700g",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 524,
    "reference_price_inr": 395,
    "target_price": 316
  },
  {
    "id": "IDR-05-FLIPKART",
    "sku": "IDR-05-FLIPKART",
    "merchant": "flipkart",
    "category": "Toothpaste",
    "name": "Colgate Visible White Toothpaste (4 x 120g (480g))",
    "variant": "4 x 120g (480g)",
    "url": "https://www.flipkart.com/colgate-visible-white-toothpaste-teeth-whitening-starts-1-week-combo-pack/p/itmd3d0ee5f4c789?pid=TPSFMSDZC5ZHYZEJ",
    "url_type": "direct_product",
    "product_id": "TPSFMSDZC5ZHYZEJ",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 781,
    "reference_price_inr": 403,
    "target_price": 322
  },
  {
    "id": "IDR-05-AMAZON",
    "sku": "IDR-05-AMAZON",
    "merchant": "amazon",
    "category": "Toothpaste",
    "name": "Colgate Visible White Toothpaste (4 x 120g (480g))",
    "variant": "4 x 120g (480g)",
    "url": "https://www.amazon.in/dp/B07FZ18FMF",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 781,
    "reference_price_inr": 403,
    "target_price": 322
  },
  {
    "id": "IDR-05-MYNTRA",
    "sku": "IDR-05-MYNTRA",
    "merchant": "myntra",
    "category": "Toothpaste",
    "name": "Colgate Visible White Toothpaste (4 x 120g (480g))",
    "variant": "4 x 120g (480g)",
    "url": "https://www.myntra.com/toothpaste-and-tooth-powder/colgate/colgate-set-of-4-visible-white-teeth-whitening-toothpaste---removes-stains----120-g-each/27358832/buy",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 781,
    "reference_price_inr": 546,
    "target_price": 436
  },
  {
    "id": "IDR-05-NYKAA",
    "sku": "IDR-05-NYKAA",
    "merchant": "nykaa",
    "category": "Toothpaste",
    "name": "Colgate Visible White Toothpaste (4 x 120g (480g))",
    "variant": "4 x 120g (480g)",
    "url": "https://www.nykaa.com/search/result/?q=Colgate+Visible+White+Toothpaste+120g+Pack+of+4",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 781,
    "reference_price_inr": 520,
    "target_price": 416
  },
  {
    "id": "IDR-05-SHOPSY",
    "sku": "IDR-05-SHOPSY",
    "merchant": "shopsy",
    "category": "Toothpaste",
    "name": "Colgate Visible White Toothpaste (4 x 120g (480g))",
    "variant": "4 x 120g (480g)",
    "url": "https://www.shopsy.in/search?q=Colgate+Visible+White+Toothpaste+120g+Pack+of+4",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 781,
    "reference_price_inr": 395,
    "target_price": 316
  },
  {
    "id": "IDR-06-FLIPKART",
    "sku": "IDR-06-FLIPKART",
    "merchant": "flipkart",
    "category": "Toothpaste",
    "name": "Colgate Strong Teeth Toothpaste (800g Family Saver)",
    "variant": "800g Family Saver",
    "url": "https://www.flipkart.com/colgate-strong-teeth-indias-no-1-toothpaste-brand-calcium-boost-2x-stronger/p/itm4d7c581f4721a?pid=TPSGZEKHZRTCZA5F",
    "url_type": "direct_product",
    "product_id": "TPSGZEKHZRTCZA5F",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 620,
    "reference_price_inr": 540,
    "target_price": 432
  },
  {
    "id": "IDR-06-AMAZON",
    "sku": "IDR-06-AMAZON",
    "merchant": "amazon",
    "category": "Toothpaste",
    "name": "Colgate Strong Teeth Toothpaste (800g Family Saver)",
    "variant": "800g Family Saver",
    "url": "https://www.amazon.in/s?k=Colgate+Strong+Teeth+Toothpaste+800g",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 620,
    "reference_price_inr": 495,
    "target_price": 396
  },
  {
    "id": "IDR-06-MYNTRA",
    "sku": "IDR-06-MYNTRA",
    "merchant": "myntra",
    "category": "Toothpaste",
    "name": "Colgate Strong Teeth Toothpaste (800g Family Saver)",
    "variant": "800g Family Saver",
    "url": "https://www.myntra.com/colgate-strong-teeth-toothpaste-800g",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 620,
    "reference_price_inr": 550,
    "target_price": 440
  },
  {
    "id": "IDR-06-NYKAA",
    "sku": "IDR-06-NYKAA",
    "merchant": "nykaa",
    "category": "Toothpaste",
    "name": "Colgate Strong Teeth Toothpaste (800g Family Saver)",
    "variant": "800g Family Saver",
    "url": "https://www.nykaa.com/colgate-strong-teeth-anticavity-toothpaste-with-amino-shakti-saver-pack-500gm/p/647109",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 620,
    "reference_price_inr": 560,
    "target_price": 448
  },
  {
    "id": "IDR-06-SHOPSY",
    "sku": "IDR-06-SHOPSY",
    "merchant": "shopsy",
    "category": "Toothpaste",
    "name": "Colgate Strong Teeth Toothpaste (800g Family Saver)",
    "variant": "800g Family Saver",
    "url": "https://www.shopsy.in/search?q=Colgate+Strong+Teeth+Toothpaste+800g",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 620,
    "reference_price_inr": 489,
    "target_price": 391
  },
  {
    "id": "IDR-07-FLIPKART",
    "sku": "IDR-07-FLIPKART",
    "merchant": "flipkart",
    "category": "Toothpaste",
    "name": "Sensodyne Fresh Mint Toothpaste (150g Single)",
    "variant": "150g Single",
    "url": "https://www.flipkart.com/sensodyne-daily-sensitivity-relief-fresh-mint-toothpaste/p/itm3332f9d876dc1?pid=TPSH7UNW9QZ5HCKH",
    "url_type": "direct_product",
    "product_id": "TPSH7UNW9QZ5HCKH",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 250,
    "reference_price_inr": 235,
    "target_price": 188
  },
  {
    "id": "IDR-07-AMAZON",
    "sku": "IDR-07-AMAZON",
    "merchant": "amazon",
    "category": "Toothpaste",
    "name": "Sensodyne Fresh Mint Toothpaste (150g Single)",
    "variant": "150g Single",
    "url": "https://www.amazon.in/s?k=Sensodyne+Fresh+Mint+Toothpaste+150g",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 250,
    "reference_price_inr": 225,
    "target_price": 180
  },
  {
    "id": "IDR-07-MYNTRA",
    "sku": "IDR-07-MYNTRA",
    "merchant": "myntra",
    "category": "Toothpaste",
    "name": "Sensodyne Fresh Mint Toothpaste (150g Single)",
    "variant": "150g Single",
    "url": "https://www.myntra.com/toothpaste-and-tooth-powder/sensodyne/sensodyne-fresh-mint-toothpaste-for-strong-teeth--healthy-gums---150g/28049468/buy",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 250,
    "reference_price_inr": 238,
    "target_price": 190
  },
  {
    "id": "IDR-07-NYKAA",
    "sku": "IDR-07-NYKAA",
    "merchant": "nykaa",
    "category": "Toothpaste",
    "name": "Sensodyne Fresh Mint Toothpaste (150g Single)",
    "variant": "150g Single",
    "url": "https://www.nykaa.com/search/result/?q=Sensodyne+Fresh+Mint+Toothpaste+150g",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 250,
    "reference_price_inr": 240,
    "target_price": 192
  },
  {
    "id": "IDR-07-SHOPSY",
    "sku": "IDR-07-SHOPSY",
    "merchant": "shopsy",
    "category": "Toothpaste",
    "name": "Sensodyne Fresh Mint Toothpaste (150g Single)",
    "variant": "150g Single",
    "url": "https://www.shopsy.in/search?q=Sensodyne+Fresh+Mint+Toothpaste+150g",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 250,
    "reference_price_inr": 220,
    "target_price": 176
  },
  {
    "id": "IDR-08-FLIPKART",
    "sku": "IDR-08-FLIPKART",
    "merchant": "flipkart",
    "category": "Toothpaste",
    "name": "Sensodyne Fresh Mint Combo (6 x 40g (240g))",
    "variant": "6 x 40g (240g)",
    "url": "https://www.flipkart.com/sensodyne-fresh-mint-toothpaste-combo-pack-daily-sensitivity-protection-po-6-40gm-6/p/itmed83b562ba9f4?pid=TPSHZ2Y3BTRYYG9W",
    "url_type": "direct_product",
    "product_id": "TPSHZ2Y3BTRYYG9W",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 510,
    "reference_price_inr": 413,
    "target_price": 330
  },
  {
    "id": "IDR-08-AMAZON",
    "sku": "IDR-08-AMAZON",
    "merchant": "amazon",
    "category": "Toothpaste",
    "name": "Sensodyne Fresh Mint Combo (6 x 40g (240g))",
    "variant": "6 x 40g (240g)",
    "url": "https://www.amazon.in/s?k=Sensodyne+Fresh+Mint+Toothpaste+40g+Pack+of+6",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 510,
    "reference_price_inr": 425,
    "target_price": 340
  },
  {
    "id": "IDR-08-MYNTRA",
    "sku": "IDR-08-MYNTRA",
    "merchant": "myntra",
    "category": "Toothpaste",
    "name": "Sensodyne Fresh Mint Combo (6 x 40g (240g))",
    "variant": "6 x 40g (240g)",
    "url": "https://www.myntra.com/sensodyne-fresh-mint-toothpaste-40g-pack-of-6",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 510,
    "reference_price_inr": 440,
    "target_price": 352
  },
  {
    "id": "IDR-08-NYKAA",
    "sku": "IDR-08-NYKAA",
    "merchant": "nykaa",
    "category": "Toothpaste",
    "name": "Sensodyne Fresh Mint Combo (6 x 40g (240g))",
    "variant": "6 x 40g (240g)",
    "url": "https://www.nykaa.com/search/result/?q=Sensodyne+Fresh+Mint+Toothpaste+40g+Pack+of+6",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 510,
    "reference_price_inr": 450,
    "target_price": 360
  },
  {
    "id": "IDR-08-SHOPSY",
    "sku": "IDR-08-SHOPSY",
    "merchant": "shopsy",
    "category": "Toothpaste",
    "name": "Sensodyne Fresh Mint Combo (6 x 40g (240g))",
    "variant": "6 x 40g (240g)",
    "url": "https://www.shopsy.in/search?q=Sensodyne+Fresh+Mint+Toothpaste+40g+Pack+of+6",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 510,
    "reference_price_inr": 405,
    "target_price": 324
  },
  {
    "id": "IDR-09-FLIPKART",
    "sku": "IDR-09-FLIPKART",
    "merchant": "flipkart",
    "category": "Face Wash",
    "name": "Clean & Clear Foaming Face Wash (390 ml (2x195ml))",
    "variant": "390 ml (2x195ml)",
    "url": "https://www.flipkart.com/clean-clear-foaming-face-wash-390ml-clinically-proven-pimple-acne-removal/p/itm857bbd1ec5c0a?pid=FCWGQC8B3HXJRFMX",
    "url_type": "direct_product",
    "product_id": "FCWGQC8B3HXJRFMX",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 690,
    "reference_price_inr": 304,
    "target_price": 243
  },
  {
    "id": "IDR-09-AMAZON",
    "sku": "IDR-09-AMAZON",
    "merchant": "amazon",
    "category": "Face Wash",
    "name": "Clean & Clear Foaming Face Wash (390 ml (2x195ml))",
    "variant": "390 ml (2x195ml)",
    "url": "https://www.amazon.in/dp/B000LQUA6M",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 690,
    "reference_price_inr": 349,
    "target_price": 279
  },
  {
    "id": "IDR-09-MYNTRA",
    "sku": "IDR-09-MYNTRA",
    "merchant": "myntra",
    "category": "Face Wash",
    "name": "Clean & Clear Foaming Face Wash (390 ml (2x195ml))",
    "variant": "390 ml (2x195ml)",
    "url": "https://www.myntra.com/clean-and-clear-foaming-face-wash-390ml",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 690,
    "reference_price_inr": 360,
    "target_price": 288
  },
  {
    "id": "IDR-09-NYKAA",
    "sku": "IDR-09-NYKAA",
    "merchant": "nykaa",
    "category": "Face Wash",
    "name": "Clean & Clear Foaming Face Wash (390 ml (2x195ml))",
    "variant": "390 ml (2x195ml)",
    "url": "https://www.nykaa.com/clean-clear-foaming-face-wash/p/5939",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 690,
    "reference_price_inr": 385,
    "target_price": 308
  },
  {
    "id": "IDR-09-SHOPSY",
    "sku": "IDR-09-SHOPSY",
    "merchant": "shopsy",
    "category": "Face Wash",
    "name": "Clean & Clear Foaming Face Wash (390 ml (2x195ml))",
    "variant": "390 ml (2x195ml)",
    "url": "https://www.shopsy.in/search?q=Clean+and+Clear+Foaming+Face+Wash+390ml",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 690,
    "reference_price_inr": 299,
    "target_price": 239
  },
  {
    "id": "IDR-10-FLIPKART",
    "sku": "IDR-10-FLIPKART",
    "merchant": "flipkart",
    "category": "Face Wash",
    "name": "Himalaya Purifying Neem Face Wash (400 ml Pump)",
    "variant": "400 ml Pump",
    "url": "https://www.flipkart.com/himalaya-purifying-neem-clinically-proven-fight-against-acne-pimples-100-naturally-derived-neem-face-wash/p/itm7636af40c45c6?pid=FCWF8PHR3CDUWDYN",
    "url_type": "direct_product",
    "product_id": "FCWF8PHR3CDUWDYN",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 599,
    "reference_price_inr": 425,
    "target_price": 340
  },
  {
    "id": "IDR-10-AMAZON",
    "sku": "IDR-10-AMAZON",
    "merchant": "amazon",
    "category": "Face Wash",
    "name": "Himalaya Purifying Neem Face Wash (400 ml Pump)",
    "variant": "400 ml Pump",
    "url": "https://www.amazon.in/dp/B07VX3R5VF",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 599,
    "reference_price_inr": 410,
    "target_price": 328
  },
  {
    "id": "IDR-10-MYNTRA",
    "sku": "IDR-10-MYNTRA",
    "merchant": "myntra",
    "category": "Face Wash",
    "name": "Himalaya Purifying Neem Face Wash (400 ml Pump)",
    "variant": "400 ml Pump",
    "url": "https://www.myntra.com/face-wash-and-cleanser/himalaya/himalaya-set-of-3-purifying-neem-face-wash-to-prevent-pimples---400-ml-each/29534462/buy",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 599,
    "reference_price_inr": 435,
    "target_price": 348
  },
  {
    "id": "IDR-10-NYKAA",
    "sku": "IDR-10-NYKAA",
    "merchant": "nykaa",
    "category": "Face Wash",
    "name": "Himalaya Purifying Neem Face Wash (400 ml Pump)",
    "variant": "400 ml Pump",
    "url": "https://www.nykaa.com/himalaya-purifying-neem-face-wash-400-ml/p/592540",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 599,
    "reference_price_inr": 449,
    "target_price": 359
  },
  {
    "id": "IDR-10-SHOPSY",
    "sku": "IDR-10-SHOPSY",
    "merchant": "shopsy",
    "category": "Face Wash",
    "name": "Himalaya Purifying Neem Face Wash (400 ml Pump)",
    "variant": "400 ml Pump",
    "url": "https://www.shopsy.in/search?q=Himalaya+Purifying+Neem+Face+Wash+400ml",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 599,
    "reference_price_inr": 399,
    "target_price": 319
  },
  {
    "id": "IDR-11-FLIPKART",
    "sku": "IDR-11-FLIPKART",
    "merchant": "flipkart",
    "category": "Face Wash",
    "name": "Garnier Men Turbo Bright Face Wash (150 g Tube)",
    "variant": "150 g Tube",
    "url": "https://www.flipkart.com/garnier-men-turbo-bright-anti-pollution-double-action-foam-vitamin-c-charcoal-face-wash/p/itmd5815a7e63bee?pid=FCWGF44HDSWKKMYP",
    "url_type": "direct_product",
    "product_id": "FCWGF44HDSWKKMYP",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 352,
    "reference_price_inr": 269,
    "target_price": 215
  },
  {
    "id": "IDR-11-AMAZON",
    "sku": "IDR-11-AMAZON",
    "merchant": "amazon",
    "category": "Face Wash",
    "name": "Garnier Men Turbo Bright Face Wash (150 g Tube)",
    "variant": "150 g Tube",
    "url": "https://www.amazon.in/dp/B00BMR071W",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 352,
    "reference_price_inr": 255,
    "target_price": 204
  },
  {
    "id": "IDR-11-MYNTRA",
    "sku": "IDR-11-MYNTRA",
    "merchant": "myntra",
    "category": "Face Wash",
    "name": "Garnier Men Turbo Bright Face Wash (150 g Tube)",
    "variant": "150 g Tube",
    "url": "https://www.myntra.com/face-wash-and-cleanser/garnier/garnier-men-turbo-bright-double-action-face-wash-with-charcoal-and-vitamin-c---150g/13324924/buy",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 352,
    "reference_price_inr": 275,
    "target_price": 220
  },
  {
    "id": "IDR-11-NYKAA",
    "sku": "IDR-11-NYKAA",
    "merchant": "nykaa",
    "category": "Face Wash",
    "name": "Garnier Men Turbo Bright Face Wash (150 g Tube)",
    "variant": "150 g Tube",
    "url": "https://www.nykaa.com/garnier-men-powerwhite-duo-face-wash/p/20998",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 352,
    "reference_price_inr": 285,
    "target_price": 228
  },
  {
    "id": "IDR-11-SHOPSY",
    "sku": "IDR-11-SHOPSY",
    "merchant": "shopsy",
    "category": "Face Wash",
    "name": "Garnier Men Turbo Bright Face Wash (150 g Tube)",
    "variant": "150 g Tube",
    "url": "https://www.shopsy.in/search?q=Garnier+Men+Turbo+Bright+Face+Wash+150g",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 352,
    "reference_price_inr": 249,
    "target_price": 199
  },
  {
    "id": "IDR-12-FLIPKART",
    "sku": "IDR-12-FLIPKART",
    "merchant": "flipkart",
    "category": "Face Wash",
    "name": "Mamaearth Vitamin C & Turmeric Face Wash (250 ml Pump)",
    "variant": "250 ml Pump",
    "url": "https://www.flipkart.com/mamaearth-vitamin-c-turmeric-skin-illumination-face-wash/p/itme338b72f70f65?pid=FCWGG3Z6S2AFPBYV",
    "url_type": "direct_product",
    "product_id": "FCWGG3Z6S2AFPBYV",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 549,
    "reference_price_inr": 499,
    "target_price": 399
  },
  {
    "id": "IDR-12-AMAZON",
    "sku": "IDR-12-AMAZON",
    "merchant": "amazon",
    "category": "Face Wash",
    "name": "Mamaearth Vitamin C & Turmeric Face Wash (250 ml Pump)",
    "variant": "250 ml Pump",
    "url": "https://www.amazon.in/s?k=Mamaearth+Vitamin+C+Face+Wash+250ml",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 549,
    "reference_price_inr": 465,
    "target_price": 372
  },
  {
    "id": "IDR-12-MYNTRA",
    "sku": "IDR-12-MYNTRA",
    "merchant": "myntra",
    "category": "Face Wash",
    "name": "Mamaearth Vitamin C & Turmeric Face Wash (250 ml Pump)",
    "variant": "250 ml Pump",
    "url": "https://www.myntra.com/mamaearth-vitamin-c-face-wash-250ml",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 549,
    "reference_price_inr": 440,
    "target_price": 352
  },
  {
    "id": "IDR-12-NYKAA",
    "sku": "IDR-12-NYKAA",
    "merchant": "nykaa",
    "category": "Face Wash",
    "name": "Mamaearth Vitamin C & Turmeric Face Wash (250 ml Pump)",
    "variant": "250 ml Pump",
    "url": "https://www.nykaa.com/mamaearth-vitamin-c-face-wash-with-vitamin-c-and-turmeric-for-skin-illumination/p/3595453",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 549,
    "reference_price_inr": 475,
    "target_price": 380
  },
  {
    "id": "IDR-12-SHOPSY",
    "sku": "IDR-12-SHOPSY",
    "merchant": "shopsy",
    "category": "Face Wash",
    "name": "Mamaearth Vitamin C & Turmeric Face Wash (250 ml Pump)",
    "variant": "250 ml Pump",
    "url": "https://www.shopsy.in/search?q=Mamaearth+Vitamin+C+Face+Wash+250ml",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 549,
    "reference_price_inr": 455,
    "target_price": 364
  },
  {
    "id": "IDR-13-FLIPKART",
    "sku": "IDR-13-FLIPKART",
    "merchant": "flipkart",
    "category": "Face Wash",
    "name": "Mamaearth Rice Water & Niacinamide Face Wash (150 ml / Set of 2)",
    "variant": "150 ml / Set of 2",
    "url": "https://www.flipkart.com/mamaearth-rice-water-niacinamide-glass-skin-face-wash/p/itm22ddd37f6d44a?pid=FCWH4DKF3PZVHSAW",
    "url_type": "direct_product",
    "product_id": "FCWH4DKF3PZVHSAW",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 449,
    "reference_price_inr": 408,
    "target_price": 326
  },
  {
    "id": "IDR-13-AMAZON",
    "sku": "IDR-13-AMAZON",
    "merchant": "amazon",
    "category": "Face Wash",
    "name": "Mamaearth Rice Water & Niacinamide Face Wash (150 ml / Set of 2)",
    "variant": "150 ml / Set of 2",
    "url": "https://www.amazon.in/s?k=Mamaearth+Rice+Water+Niacinamide+Face+Wash+150ml",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 449,
    "reference_price_inr": 389,
    "target_price": 311
  },
  {
    "id": "IDR-13-MYNTRA",
    "sku": "IDR-13-MYNTRA",
    "merchant": "myntra",
    "category": "Face Wash",
    "name": "Mamaearth Rice Water & Niacinamide Face Wash (150 ml / Set of 2)",
    "variant": "150 ml / Set of 2",
    "url": "https://www.myntra.com/face-wash-and-cleanser/mamaearth/mamaearth-set-of-2-rice-face-wash-with-rice-water--niacinamide-150-ml-each/30862391/buy",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 449,
    "reference_price_inr": 269,
    "target_price": 215
  },
  {
    "id": "IDR-13-NYKAA",
    "sku": "IDR-13-NYKAA",
    "merchant": "nykaa",
    "category": "Face Wash",
    "name": "Mamaearth Rice Water & Niacinamide Face Wash (150 ml / Set of 2)",
    "variant": "150 ml / Set of 2",
    "url": "https://www.nykaa.com/mamaearth-rice-face-wash-with-rice-water-niacinamide-for-glass-skin/p/17032469",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 449,
    "reference_price_inr": 395,
    "target_price": 316
  },
  {
    "id": "IDR-13-SHOPSY",
    "sku": "IDR-13-SHOPSY",
    "merchant": "shopsy",
    "category": "Face Wash",
    "name": "Mamaearth Rice Water & Niacinamide Face Wash (150 ml / Set of 2)",
    "variant": "150 ml / Set of 2",
    "url": "https://www.shopsy.in/search?q=Mamaearth+Rice+Water+Niacinamide+Face+Wash+150ml",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 449,
    "reference_price_inr": 375,
    "target_price": 300
  },
  {
    "id": "IDR-14-FLIPKART",
    "sku": "IDR-14-FLIPKART",
    "merchant": "flipkart",
    "category": "Face Wash",
    "name": "Pond's Bright Beauty Niacinamide Face Wash (200 g Tube)",
    "variant": "200 g Tube",
    "url": "https://www.flipkart.com/pond-s-bright-beauty-niacinamide-vitamin-b3-anti-dullness-face-wash/p/itm3d38be050c9f8?pid=FCWFY6KYHZ9WYM9N",
    "url_type": "direct_product",
    "product_id": "FCWFY6KYHZ9WYM9N",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 399,
    "reference_price_inr": 310,
    "target_price": 248
  },
  {
    "id": "IDR-14-AMAZON",
    "sku": "IDR-14-AMAZON",
    "merchant": "amazon",
    "category": "Face Wash",
    "name": "Pond's Bright Beauty Niacinamide Face Wash (200 g Tube)",
    "variant": "200 g Tube",
    "url": "https://www.amazon.in/dp/B08NYD1GGK",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 399,
    "reference_price_inr": 295,
    "target_price": 236
  },
  {
    "id": "IDR-14-MYNTRA",
    "sku": "IDR-14-MYNTRA",
    "merchant": "myntra",
    "category": "Face Wash",
    "name": "Pond's Bright Beauty Niacinamide Face Wash (200 g Tube)",
    "variant": "200 g Tube",
    "url": "https://www.myntra.com/face-wash-and-cleanser/ponds/ponds-bright-beauty-facewash-with-niacinamide-for-glass-skin-like-shine---200g/4452074/buy",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 399,
    "reference_price_inr": 305,
    "target_price": 244
  },
  {
    "id": "IDR-14-NYKAA",
    "sku": "IDR-14-NYKAA",
    "merchant": "nykaa",
    "category": "Face Wash",
    "name": "Pond's Bright Beauty Niacinamide Face Wash (200 g Tube)",
    "variant": "200 g Tube",
    "url": "https://www.nykaa.com/ponds-white-beauty-spot-less-fairness-face-wash/p/543423",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 399,
    "reference_price_inr": 319,
    "target_price": 255
  },
  {
    "id": "IDR-14-SHOPSY",
    "sku": "IDR-14-SHOPSY",
    "merchant": "shopsy",
    "category": "Face Wash",
    "name": "Pond's Bright Beauty Niacinamide Face Wash (200 g Tube)",
    "variant": "200 g Tube",
    "url": "https://www.shopsy.in/search?q=Ponds+Bright+Beauty+Face+Wash+200g",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 399,
    "reference_price_inr": 289,
    "target_price": 231
  },
  {
    "id": "IDR-15-FLIPKART",
    "sku": "IDR-15-FLIPKART",
    "merchant": "flipkart",
    "category": "Face Wash",
    "name": "Garnier Bright Complete Vitamin C Face Wash (150 g Tube)",
    "variant": "150 g Tube",
    "url": "https://www.flipkart.com/garnier-bright-complete-vitamin-c-cleanser-brighter-glowing-skin-face-wash/p/itm4578478d4cc2b?pid=FCWG34QYGYYDGXKP",
    "url_type": "direct_product",
    "product_id": "FCWG34QYGYYDGXKP",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 449,
    "reference_price_inr": 379,
    "target_price": 303
  },
  {
    "id": "IDR-15-AMAZON",
    "sku": "IDR-15-AMAZON",
    "merchant": "amazon",
    "category": "Face Wash",
    "name": "Garnier Bright Complete Vitamin C Face Wash (150 g Tube)",
    "variant": "150 g Tube",
    "url": "https://www.amazon.in/Garnier-Bright-Complete-VITAMIN-Facewash/dp/B094RQ7BQ8",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 449,
    "reference_price_inr": 349,
    "target_price": 279
  },
  {
    "id": "IDR-15-MYNTRA",
    "sku": "IDR-15-MYNTRA",
    "merchant": "myntra",
    "category": "Face Wash",
    "name": "Garnier Bright Complete Vitamin C Face Wash (150 g Tube)",
    "variant": "150 g Tube",
    "url": "https://www.myntra.com/garnier-bright-complete-vitamin-c-face-wash-150g",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 449,
    "reference_price_inr": 365,
    "target_price": 292
  },
  {
    "id": "IDR-15-NYKAA",
    "sku": "IDR-15-NYKAA",
    "merchant": "nykaa",
    "category": "Face Wash",
    "name": "Garnier Bright Complete Vitamin C Face Wash (150 g Tube)",
    "variant": "150 g Tube",
    "url": "https://www.nykaa.com/garnier-bright-complete-vitamin-c-facewash/p/1482371",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 449,
    "reference_price_inr": 375,
    "target_price": 300
  },
  {
    "id": "IDR-15-SHOPSY",
    "sku": "IDR-15-SHOPSY",
    "merchant": "shopsy",
    "category": "Face Wash",
    "name": "Garnier Bright Complete Vitamin C Face Wash (150 g Tube)",
    "variant": "150 g Tube",
    "url": "https://www.shopsy.in/search?q=Garnier+Bright+Complete+Vitamin+C+Face+Wash+150g",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 449,
    "reference_price_inr": 339,
    "target_price": 271
  },
  {
    "id": "IDR-16-FLIPKART",
    "sku": "IDR-16-FLIPKART",
    "merchant": "flipkart",
    "category": "Skincare Mask",
    "name": "Garnier Skin Naturals Sheet Mask Combo (Pack of 10)",
    "variant": "Pack of 10",
    "url": "https://www.flipkart.com/garnier-sheet-mask-pack-10-vit-c-sakura-charcoal-hydra-green-tea-po10/p/itm9337abf3cd536?pid=CBKFTAUUZHZC3R5H",
    "url_type": "direct_product",
    "product_id": "CBKFTAUUZHZC3R5H",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 1150,
    "reference_price_inr": 999,
    "target_price": 799
  },
  {
    "id": "IDR-16-AMAZON",
    "sku": "IDR-16-AMAZON",
    "merchant": "amazon",
    "category": "Skincare Mask",
    "name": "Garnier Skin Naturals Sheet Mask Combo (Pack of 10)",
    "variant": "Pack of 10",
    "url": "https://www.amazon.in/s?k=Garnier+Sheet+Mask+Pack+of+10",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 1150,
    "reference_price_inr": 899,
    "target_price": 719
  },
  {
    "id": "IDR-16-MYNTRA",
    "sku": "IDR-16-MYNTRA",
    "merchant": "myntra",
    "category": "Skincare Mask",
    "name": "Garnier Skin Naturals Sheet Mask Combo (Pack of 10)",
    "variant": "Pack of 10",
    "url": "https://www.myntra.com/garnier-sheet-mask-pack-of-10",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 1150,
    "reference_price_inr": 850,
    "target_price": 680
  },
  {
    "id": "IDR-16-NYKAA",
    "sku": "IDR-16-NYKAA",
    "merchant": "nykaa",
    "category": "Skincare Mask",
    "name": "Garnier Skin Naturals Sheet Mask Combo (Pack of 10)",
    "variant": "Pack of 10",
    "url": "https://www.nykaa.com/garnier-skin-naturals-face-serum-sheet-mask-pack-of-10/p/822101",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 1150,
    "reference_price_inr": 925,
    "target_price": 740
  },
  {
    "id": "IDR-16-SHOPSY",
    "sku": "IDR-16-SHOPSY",
    "merchant": "shopsy",
    "category": "Skincare Mask",
    "name": "Garnier Skin Naturals Sheet Mask Combo (Pack of 10)",
    "variant": "Pack of 10",
    "url": "https://www.shopsy.in/search?q=Garnier+Sheet+Mask+Pack+of+10",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 1150,
    "reference_price_inr": 880,
    "target_price": 704
  },
  {
    "id": "IDR-17-FLIPKART",
    "sku": "IDR-17-FLIPKART",
    "merchant": "flipkart",
    "category": "Hair Oil",
    "name": "Bajaj Almond Drops Hair Oil (650 ml / 725 ml)",
    "variant": "650 ml / 725 ml",
    "url": "https://www.flipkart.com/bajaj-almond-drops-6x-vitamin-e-nourishment-2x-hairfall-reduction-hair-oil/p/itmd178953c02f38?pid=HOLGQ9CWGAP2XTXX",
    "url_type": "direct_product",
    "product_id": "HOLGQ9CWGAP2XTXX",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 560,
    "reference_price_inr": 451,
    "target_price": 360
  },
  {
    "id": "IDR-17-AMAZON",
    "sku": "IDR-17-AMAZON",
    "merchant": "amazon",
    "category": "Hair Oil",
    "name": "Bajaj Almond Drops Hair Oil (650 ml / 725 ml)",
    "variant": "650 ml / 725 ml",
    "url": "https://www.amazon.in/s?k=Bajaj+Almond+Drops+Hair+Oil+650ml",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 560,
    "reference_price_inr": 435,
    "target_price": 348
  },
  {
    "id": "IDR-17-MYNTRA",
    "sku": "IDR-17-MYNTRA",
    "merchant": "myntra",
    "category": "Hair Oil",
    "name": "Bajaj Almond Drops Hair Oil (650 ml / 725 ml)",
    "variant": "650 ml / 725 ml",
    "url": "https://www.myntra.com/hair-oil/bajajconsumercare/bajaj-consumer-care-almond-drops-non-sticky-hair-oil-with-vitamin-e---285-ml/27398590/buy",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 560,
    "reference_price_inr": 460,
    "target_price": 368
  },
  {
    "id": "IDR-17-NYKAA",
    "sku": "IDR-17-NYKAA",
    "merchant": "nykaa",
    "category": "Hair Oil",
    "name": "Bajaj Almond Drops Hair Oil (650 ml / 725 ml)",
    "variant": "650 ml / 725 ml",
    "url": "https://www.nykaa.com/bajaj-almond-drops-hair-oil/p/389888",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 560,
    "reference_price_inr": 475,
    "target_price": 380
  },
  {
    "id": "IDR-17-SHOPSY",
    "sku": "IDR-17-SHOPSY",
    "merchant": "shopsy",
    "category": "Hair Oil",
    "name": "Bajaj Almond Drops Hair Oil (650 ml / 725 ml)",
    "variant": "650 ml / 725 ml",
    "url": "https://www.shopsy.in/search?q=Bajaj+Almond+Drops+Hair+Oil+650ml",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 560,
    "reference_price_inr": 429,
    "target_price": 343
  },
  {
    "id": "IDR-18-FLIPKART",
    "sku": "IDR-18-FLIPKART",
    "merchant": "flipkart",
    "category": "Hair Oil",
    "name": "Indulekha Bringha Ayurvedic Hair Oil (100 ml Bottle)",
    "variant": "100 ml Bottle",
    "url": "https://www.flipkart.com/indulekha-bringha-hair-oil-11-herbs-ayurvedic-growth/p/itm3857fa0ccfa5f?pid=HOLE9EVWUNTTZZ8P",
    "url_type": "direct_product",
    "product_id": "HOLE9EVWUNTTZZ8P",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 540,
    "reference_price_inr": 513,
    "target_price": 410
  },
  {
    "id": "IDR-18-AMAZON",
    "sku": "IDR-18-AMAZON",
    "merchant": "amazon",
    "category": "Hair Oil",
    "name": "Indulekha Bringha Ayurvedic Hair Oil (100 ml Bottle)",
    "variant": "100 ml Bottle",
    "url": "https://www.amazon.in/Indulekha-Bhringa-Bringha-Anti-Hair-Shampoo/dp/B0811TH7QH",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 540,
    "reference_price_inr": 465,
    "target_price": 372
  },
  {
    "id": "IDR-18-MYNTRA",
    "sku": "IDR-18-MYNTRA",
    "merchant": "myntra",
    "category": "Hair Oil",
    "name": "Indulekha Bringha Ayurvedic Hair Oil (100 ml Bottle)",
    "variant": "100 ml Bottle",
    "url": "https://www.myntra.com/hair/indulekha/indulekha-bringha-hair-oil-100-ml/2508145/buy",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 540,
    "reference_price_inr": 485,
    "target_price": 388
  },
  {
    "id": "IDR-18-NYKAA",
    "sku": "IDR-18-NYKAA",
    "merchant": "nykaa",
    "category": "Hair Oil",
    "name": "Indulekha Bringha Ayurvedic Hair Oil (100 ml Bottle)",
    "variant": "100 ml Bottle",
    "url": "https://www.nykaa.com/search/result/?q=Indulekha+Bringha+Hair+Oil+100ml",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 540,
    "reference_price_inr": 495,
    "target_price": 396
  },
  {
    "id": "IDR-18-SHOPSY",
    "sku": "IDR-18-SHOPSY",
    "merchant": "shopsy",
    "category": "Hair Oil",
    "name": "Indulekha Bringha Ayurvedic Hair Oil (100 ml Bottle)",
    "variant": "100 ml Bottle",
    "url": "https://www.shopsy.in/search?q=Indulekha+Bringha+Hair+Oil+100ml",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 540,
    "reference_price_inr": 459,
    "target_price": 367
  },
  {
    "id": "IDR-19-FLIPKART",
    "sku": "IDR-19-FLIPKART",
    "merchant": "flipkart",
    "category": "Hair Care Kit",
    "name": "L'Oréal Paris Total Repair 5 3-Item Kit (650ml+175ml+40ml)",
    "variant": "650ml+175ml+40ml",
    "url": "https://www.flipkart.com/l-oral-paris-total-repair-5-shampoo-650ml-conditioner-175ml-serum-40ml/p/itm60a00672511fe?pid=CBKFJQGGDTPWF3GT",
    "url_type": "direct_product",
    "product_id": "CBKFJQGGDTPWF3GT",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 1588,
    "reference_price_inr": 508,
    "target_price": 406
  },
  {
    "id": "IDR-19-AMAZON",
    "sku": "IDR-19-AMAZON",
    "merchant": "amazon",
    "category": "Hair Care Kit",
    "name": "L'Oréal Paris Total Repair 5 3-Item Kit (650ml+175ml+40ml)",
    "variant": "650ml+175ml+40ml",
    "url": "https://www.amazon.in/gp/product/B08HP7LJ7K",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 1588,
    "reference_price_inr": 570,
    "target_price": 456
  },
  {
    "id": "IDR-19-MYNTRA",
    "sku": "IDR-19-MYNTRA",
    "merchant": "myntra",
    "category": "Hair Care Kit",
    "name": "L'Oréal Paris Total Repair 5 3-Item Kit (650ml+175ml+40ml)",
    "variant": "650ml+175ml+40ml",
    "url": "https://www.myntra.com/loreal-paris-total-repair-5-shampoo-conditioner-serum",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 1588,
    "reference_price_inr": 620,
    "target_price": 496
  },
  {
    "id": "IDR-19-NYKAA",
    "sku": "IDR-19-NYKAA",
    "merchant": "nykaa",
    "category": "Hair Care Kit",
    "name": "L'Oréal Paris Total Repair 5 3-Item Kit (650ml+175ml+40ml)",
    "variant": "650ml+175ml+40ml",
    "url": "https://www.nykaa.com/search/result/?q=Loreal+Paris+Total+Repair+5+Shampoo+Conditioner+Serum",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 1588,
    "reference_price_inr": 650,
    "target_price": 520
  },
  {
    "id": "IDR-19-SHOPSY",
    "sku": "IDR-19-SHOPSY",
    "merchant": "shopsy",
    "category": "Hair Care Kit",
    "name": "L'Oréal Paris Total Repair 5 3-Item Kit (650ml+175ml+40ml)",
    "variant": "650ml+175ml+40ml",
    "url": "https://www.shopsy.in/search?q=Loreal+Paris+Total+Repair+5+Shampoo+Conditioner+Serum",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 1588,
    "reference_price_inr": 499,
    "target_price": 399
  },
  {
    "id": "IDR-20-FLIPKART",
    "sku": "IDR-20-FLIPKART",
    "merchant": "flipkart",
    "category": "Hair Color",
    "name": "Garnier Color Naturals Creme (Shade 1 Natural Black)",
    "variant": "Shade 1 Natural Black",
    "url": "https://www.flipkart.com/garnier-color-naturals-long-lasting-creme-shade-1-natural-black/p/itmaf36cb94570bb?pid=HRCHEQS9FYSUSX8N",
    "url_type": "direct_product",
    "product_id": "HRCHEQS9FYSUSX8N",
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 229,
    "reference_price_inr": 115,
    "target_price": 92
  },
  {
    "id": "IDR-20-AMAZON",
    "sku": "IDR-20-AMAZON",
    "merchant": "amazon",
    "category": "Hair Color",
    "name": "Garnier Color Naturals Creme (Shade 1 Natural Black)",
    "variant": "Shade 1 Natural Black",
    "url": "https://www.amazon.in/s?k=Garnier+Color+Naturals+Shade+1+Natural+Black",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 229,
    "reference_price_inr": 165,
    "target_price": 132
  },
  {
    "id": "IDR-20-MYNTRA",
    "sku": "IDR-20-MYNTRA",
    "merchant": "myntra",
    "category": "Hair Color",
    "name": "Garnier Color Naturals Creme (Shade 1 Natural Black)",
    "variant": "Shade 1 Natural Black",
    "url": "https://www.myntra.com/hair-colour/garnier/garnier-set-of-2-color-naturals-nourishing-permanent-hair-color---natural-black-1/36496516/buy",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 229,
    "reference_price_inr": 175,
    "target_price": 140
  },
  {
    "id": "IDR-20-NYKAA",
    "sku": "IDR-20-NYKAA",
    "merchant": "nykaa",
    "category": "Hair Color",
    "name": "Garnier Color Naturals Creme (Shade 1 Natural Black)",
    "variant": "Shade 1 Natural Black",
    "url": "https://www.nykaa.com/garnier-color-naturals/p/125422",
    "url_type": "direct_product",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 229,
    "reference_price_inr": 180,
    "target_price": 144
  },
  {
    "id": "IDR-20-SHOPSY",
    "sku": "IDR-20-SHOPSY",
    "merchant": "shopsy",
    "category": "Hair Color",
    "name": "Garnier Color Naturals Creme (Shade 1 Natural Black)",
    "variant": "Shade 1 Natural Black",
    "url": "https://www.shopsy.in/search?q=Garnier+Color+Naturals+Shade+1+Natural+Black",
    "url_type": "search_or_landing",
    "product_id": null,
    "pincode": "462023",
    "mode": "PRICE",
    "mrp_inr": 229,
    "reference_price_inr": 115,
    "target_price": 92
  }
];

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const pgPool = (DATABASE_URL && Pool)
  ? new Pool({
      connectionString: DATABASE_URL,
      ssl: DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false }
    })
  : null;

app.use(express.json({ limit: '2mb' }));

process.on('uncaughtException', (err) => {
  console.error('🛡️ Uncaught Exception Caught (Process Alive):', err.message);
});
process.on('unhandledRejection', (reason) => {
  console.error('🛡️ Unhandled Rejection Caught (Process Alive):', reason?.message || reason);
});

// =========================================================================
// RUNTIME SETTINGS, TELEMETRY & STATE ENGINE
// =========================================================================
const runtimeSettings = {
  alertsEnabled: true,
  alertOnPriceDropOnly: true,
  alertOnRestock: true,
  scanIntervalSec: CHECK_INTERVAL_SEC,
  browserChecksEnabled: ENABLE_BROWSER_CHECKS,
  defaultPincode: DEFAULT_PINCODE
};

const platformHealth = {
  amazon: { apiStatus: FLIPKART_AFFILIATE_ID ? 'Configured' : 'Pending Eligibility (10 sales/30d)', browserStatus: ENABLE_BROWSER_CHECKS ? 'Active (Public Pages)' : 'Disabled', quotaState: 'Normal' },
  flipkart: { apiStatus: FLIPKART_AFFILIATE_TOKEN ? 'Configured' : 'Pending Affiliate Token', browserStatus: ENABLE_BROWSER_CHECKS ? 'Active (Public Pages)' : 'Disabled', quotaState: '500-item feed / rate-limited' },
  myntra: { apiStatus: MYNTRA_PARTNER_FEED_URL ? 'Partner Feed Active' : 'No Public API (Partner Pending)', browserStatus: ENABLE_BROWSER_CHECKS ? 'Active (Public Pages)' : 'Disabled', quotaState: 'Normal' },
  nykaa: { apiStatus: NYKAA_PARTNER_FEED_URL ? 'Partner Feed Active' : 'No Public API (Partner Pending)', browserStatus: ENABLE_BROWSER_CHECKS ? 'Active (Public Pages)' : 'Disabled', quotaState: 'Normal' },
  shopsy: { apiStatus: SHOPSY_PARTNER_FEED_URL ? 'Partner Feed Active' : 'No Public API (Partner Pending)', browserStatus: ENABLE_BROWSER_CHECKS ? 'Active (Public Pages)' : 'Disabled', quotaState: 'Normal' }
};

const telemetry = {
  startedAt: new Date().toISOString(),
  totalScansCompleted: 0,
  lastSuccessfulScanAt: null,
  lastScanDurationMs: 0,
  nextScheduledScanAt: new Date(Date.now() + CHECK_INTERVAL_SEC * 1000).toISOString(),
  failedProductCount: 0,
  apiHits: 0,
  browserHits: 0,
  needsReviewCount: 0
};

const domainLastHit = new Map();
const deadProxyKeysUntil = new Map();
let proxyKeyIndex = 0;

function normalizePlatform(raw) {
  const s = String(raw || '').toLowerCase();
  if (s.includes('amazon') || s.includes('amzn')) return 'amazon';
  if (s.includes('flipkart')) return 'flipkart';
  if (s.includes('myntra')) return 'myntra';
  if (s.includes('nykaa')) return 'nykaa';
  if (s.includes('shopsy')) return 'shopsy';
  return 'flipkart';
}

function getStoreFromUrl(url) {
  const s = String(url || '').toLowerCase();
  if (s.includes('amazon.') || s.includes('amzn.')) return 'AMAZON';
  if (s.includes('myntra.')) return 'MYNTRA';
  if (s.includes('nykaa.')) return 'NYKAA';
  if (s.includes('shopsy.')) return 'SHOPSY';
  return 'FLIPKART';
}

function isDirectProductUrl(url) {
  const u = String(url || '').toLowerCase();
  if (u.includes('/s?k=') || u.includes('/search?') || u.includes('/search/result/')) return false;
  if (u.includes('flipkart.com') && (u.includes('/p/') || u.includes('pid='))) return true;
  if (u.includes('amazon.') && (u.includes('/dp/') || u.includes('/gp/product/'))) return true;
  if (u.includes('myntra.com') && u.includes('/buy')) return true;
  if (u.includes('nykaa.com') && u.includes('/p/')) return true;
  if (u.includes('shopsy.in') && (u.includes('/p/') || u.includes('pid='))) return true;
  return false;
}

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
      return { store: 'FLIPKART', merchant: 'flipkart', clean, pid, lid };
    }
    if (host.includes('amazon.in') || host.includes('amazon.com') || host.includes('amzn.')) {
      const m = u.pathname.match(/\/(?:dp|gp\/product|product)\/([A-Z0-9]{10})/i);
      const asin = m ? m[1].toUpperCase() : null;
      const clean = asin && host.includes('amazon.') ? `${u.origin}/dp/${asin}` : `${u.origin}${u.pathname}`;
      return { store: 'AMAZON', merchant: 'amazon', clean, pid: asin, lid: null };
    }
    if (host.includes('myntra.com')) {
      const m = u.pathname.match(/\/(\d+)\/buy/i);
      return { store: 'MYNTRA', merchant: 'myntra', clean: `${u.origin}${u.pathname}`, pid: m ? m[1] : null, lid: null };
    }
    if (host.includes('nykaa.com')) {
      const m = u.pathname.match(/\/p\/(\d+)/i);
      return { store: 'NYKAA', merchant: 'nykaa', clean: `${u.origin}${u.pathname}`, pid: m ? m[1] : null, lid: null };
    }
    if (host.includes('shopsy.in')) {
      const pid = u.searchParams.get('pid');
      return { store: 'SHOPSY', merchant: 'shopsy', clean: rawUrl.trim(), pid, lid: null };
    }
    return null;
  } catch {
    return null;
  }
}

// =========================================================================
// STATE STORE (99 PRE-LOADED PRODUCTS + POSTGRES / SUPABASE SYNC)
// =========================================================================
let productsState = INITIAL_99_PRODUCTS.map((item, idx) => {
  const merch = normalizePlatform(item.merchant || getStoreFromUrl(item.url));
  const refP = Number(item.reference_price_inr) || null;
  const tgtP = Number(item.target_price) || (refP ? Math.floor(refP * 0.8) : null);
  return {
    id: item.sku || `IDR-${idx + 1}`,
    sku: item.sku || `IDR-${idx + 1}`,
    merchant: merch,
    category: item.category || 'General',
    name: item.name,
    variant: item.variant || '',
    url: item.url,
    url_type: item.url_type || (isDirectProductUrl(item.url) ? 'direct_product' : 'search_or_landing'),
    pid: item.product_id || null,
    pincode: item.pincode || DEFAULT_PINCODE,
    mode: tgtP ? 'PRICE' : 'STOCK',
    target_price: tgtP,
    current_price: refP,
    previous_price: null,
    lowest_price: refP,
    mrp_inr: item.mrp_inr || null,
    reference_price_inr: refP,
    in_stock: true,
    status: 'READY',
    source: 'Reference Feed',
    confidence: 'Reference',
    last_checked_at: null,
    last_error: null,
    last_alerted_price: null,
    active: true
  };
});

async function ensurePgSchema() {
  if (!pgPool) return;
  try {
    await pgPool.query(`
      CREATE TABLE IF NOT EXISTS india_products_99 (
        sku TEXT PRIMARY KEY,
        merchant TEXT NOT NULL,
        category TEXT,
        name TEXT NOT NULL,
        variant TEXT,
        url TEXT NOT NULL,
        url_type TEXT,
        pid TEXT,
        pincode TEXT DEFAULT '462023',
        mode TEXT DEFAULT 'PRICE',
        target_price INTEGER,
        current_price INTEGER,
        previous_price INTEGER,
        lowest_price INTEGER,
        mrp_inr INTEGER,
        reference_price_inr INTEGER,
        in_stock BOOLEAN DEFAULT TRUE,
        status TEXT DEFAULT 'READY',
        source TEXT DEFAULT 'Reference Feed',
        confidence TEXT DEFAULT 'Reference',
        last_checked_at TIMESTAMPTZ,
        last_error TEXT,
        last_alerted_price INTEGER,
        active BOOLEAN DEFAULT TRUE,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS india_price_history (
        id SERIAL PRIMARY KEY,
        sku TEXT NOT NULL,
        merchant TEXT NOT NULL,
        price INTEGER NOT NULL,
        in_stock BOOLEAN DEFAULT TRUE,
        source TEXT NOT NULL,
        confidence TEXT NOT NULL,
        checked_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    for (const p of productsState) {
      await pgPool.query(`
        INSERT INTO india_products_99 (
          sku, merchant, category, name, variant, url, url_type, pid, pincode,
          mode, target_price, current_price, previous_price, lowest_price,
          mrp_inr, reference_price_inr, in_stock, status, source, confidence, active
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
        ON CONFLICT (sku) DO NOTHING
      `, [
        p.sku, p.merchant, p.category, p.name, p.variant, p.url, p.url_type, p.pid, p.pincode,
        p.mode, p.target_price, p.current_price, p.previous_price, p.lowest_price,
        p.mrp_inr, p.reference_price_inr, p.in_stock, p.status, p.source, p.confidence, p.active
      ]);
    }
  } catch (e) {
    console.error('PG schema init note:', e.message);
  }
}

async function persistProductToPg(p) {
  if (!pgPool) return;
  try {
    await pgPool.query(`
      UPDATE india_products_99 SET
        mode = $2,
        target_price = $3,
        current_price = $4,
        previous_price = $5,
        lowest_price = $6,
        in_stock = $7,
        status = $8,
        source = $9,
        confidence = $10,
        last_checked_at = $11,
        last_error = $12,
        last_alerted_price = $13,
        active = $14,
        updated_at = NOW()
      WHERE sku = $1
    `, [
      p.sku, p.mode, p.target_price, p.current_price, p.previous_price, p.lowest_price,
      p.in_stock, p.status, p.source, p.confidence, p.last_checked_at, p.last_error,
      p.last_alerted_price, p.active
    ]);

    if (p.current_price && p.last_checked_at) {
      await pgPool.query(`
        INSERT INTO india_price_history (sku, merchant, price, in_stock, source, confidence, checked_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `, [p.sku, p.merchant, p.current_price, p.in_stock, p.source, p.confidence, p.last_checked_at]);
    }
  } catch (e) {}
}

// =========================================================================
// AUTH, HELPERS & AFFILIATE / TELEGRAM ENGINE
// =========================================================================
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
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
];

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function parsePriceNumber(str) {
  if (!str) return null;
  const cleaned = String(str).replace(/[^0-9.]/g, '');
  const num = parseFloat(cleaned);
  return !isNaN(num) && num > 0 ? Math.round(num) : null;
}

async function waitDomainGap(domainKey) {
  const now = Date.now();
  const prev = domainLastHit.get(domainKey) || 0;
  const diff = now - prev;
  if (diff < PER_DOMAIN_GAP_MS) {
    await sleep(PER_DOMAIN_GAP_MS - diff);
  }
  domainLastHit.set(domainKey, Date.now());
}

async function convertAffiliateLink(originalUrl) {
  if (!EARNKARO_TOKEN) return originalUrl;
  try {
    const res = await axios.post(
      'https://ekaro-api.affiliaters.in/api/converter/public',
      { deal: originalUrl, convert_option: 'convert_only' },
      { headers: { Authorization: `Bearer ${EARNKARO_TOKEN}`, 'Content-Type': 'application/json' }, timeout: 8000 }
    );
    const d = res.data;
    if (typeof d?.data === 'string' && d.data.startsWith('http')) return d.data.trim();
    const m = JSON.stringify(d || {}).match(/https?:\/\/[^\s"\\]+/);
    if (m && m[0] && !m[0].includes('flipkart.com') && !m[0].includes('amazon.in') && !m[0].includes('myntra.com') && !m[0].includes('nykaa.com')) {
      return m[0];
    }
  } catch (e) {}
  return originalUrl;
}

async function sendTelegramAlert(product, reasonText) {
  if (!runtimeSettings.alertsEnabled || !BOT_TOKEN || !CHAT_ID) return { ok: false, skipped: true };
  const link = await convertAffiliateLink(product.url);
  const priceStr = product.current_price ? `₹${Number(product.current_price).toLocaleString('en-IN')}` : 'Check Link';
  const prevStr = product.previous_price ? `₹${Number(product.previous_price).toLocaleString('en-IN')}` : '-';
  const lowStr = product.lowest_price ? `₹${Number(product.lowest_price).toLocaleString('en-IN')}` : '-';
  const tgtStr = product.target_price ? `₹${Number(product.target_price).toLocaleString('en-IN')}` : 'Stock Alert';

  const msg =
    `🚨 *${reasonText}* 🚨\n\n` +
    `📦 *Product:* ${String(product.name).replace(/[*_`\[\]()]/g, '')}\n` +
    `🏪 *Platform:* ${product.merchant.toUpperCase()} (\`${product.sku}\`)\n` +
    `💰 *Current Price:* *${priceStr}* (Prev: ${prevStr} | Low: ${lowStr})\n` +
    `🎯 *Target:* ${tgtStr} | *Source:* ${product.source} (${product.confidence})\n` +
    `📍 *Pin Code:* \`${product.pincode || DEFAULT_PINCODE}\`\n` +
    `👉 *Link:* ${link}`;

  try {
    const r = await axios.post(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      chat_id: CHAT_ID,
      text: msg,
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
      reply_markup: { inline_keyboard: [[{ text: `🛒 BUY ON ${product.merchant.toUpperCase()}`, url: link }]] }
    }, { timeout: 9000 });
    return { ok: Boolean(r.data?.ok) };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// =========================================================================
// PRIMARY SOURCE: AUTHORIZED API / AFFILIATE FEED ADAPTERS
// =========================================================================
async function fetchPrimaryApiFeed(product) {
  const m = product.merchant;

  // 1. Flipkart Affiliate API (when FLIPKART_AFFILIATE_ID & FLIPKART_AFFILIATE_TOKEN are set)
  if (m === 'flipkart' && FLIPKART_AFFILIATE_ID && FLIPKART_AFFILIATE_TOKEN && product.pid) {
    try {
      await waitDomainGap('api:flipkart');
      const r = await axios.get(`https://affiliate-api.flipkart.net/affiliate/1.0/product.json?id=${encodeURIComponent(product.pid)}`, {
        headers: {
          'Fk-Affiliate-Id': FLIPKART_AFFILIATE_ID,
          'Fk-Affiliate-Token': FLIPKART_AFFILIATE_TOKEN
        },
        timeout: 8000
      });
      const summary = r.data?.productBaseInfo?.productAttributes;
      const price = parsePriceNumber(summary?.sellingPrice?.amount);
      if (price) {
        platformHealth.flipkart.apiStatus = 'Healthy (API)';
        return {
          ok: true,
          price,
          inStock: Boolean(summary?.inStock),
          source: 'Affiliate API',
          confidence: 'Verified'
        };
      }
    } catch (e) {
      platformHealth.flipkart.apiStatus = 'API Error / Fallback';
    }
  }

  // 2. Amazon Creators API (when AMAZON_CREATORS_API_KEY & AMAZON_CREATORS_SECRET are configured)
  if (m === 'amazon' && AMAZON_CREATORS_API_KEY && AMAZON_CREATORS_SECRET) {
    platformHealth.amazon.apiStatus = 'Configured (Pending Signed Endpoint)';
  }

  // 3. Optional Partner Feeds for Myntra / Nykaa / Shopsy (only if partner URL configured)
  const partnerFeedUrl = m === 'myntra' ? MYNTRA_PARTNER_FEED_URL : (m === 'nykaa' ? NYKAA_PARTNER_FEED_URL : (m === 'shopsy' ? SHOPSY_PARTNER_FEED_URL : ''));
  if (partnerFeedUrl) {
    try {
      await waitDomainGap(`api:${m}`);
      const r = await axios.get(partnerFeedUrl, { timeout: 8000 });
      const items = Array.isArray(r.data?.items) ? r.data.items : [];
      const match = items.find(x => x.sku === product.sku || x.url === product.url);
      const price = parsePriceNumber(match?.price);
      if (price) {
        platformHealth[m].apiStatus = 'Healthy (Partner Feed)';
        return {
          ok: true,
          price,
          inStock: match?.inStock !== false,
          source: 'Partner Feed',
          confidence: 'Verified'
        };
      }
    } catch (e) {}
  }

  return null;
}

// =========================================================================
// SECONDARY SOURCE: PERMITTED PUBLIC PAGE CHECKS (DIRECT PRODUCT PAGES ONLY)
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

function parsePublicProductHtml(store, html, pid) {
  const $ = cheerio.load(html);
  const bodyStr = $('body').text();
  if (
    html.includes('captcha') ||
    html.includes('Are you a human') ||
    html.includes('Robot Check') ||
    html.includes('Type the characters you see') ||
    bodyStr.includes('Access Denied')
  ) {
    return { blocked: true, error: 'CAPTCHA / Blocked page' };
  }

  if (store === 'AMAZON') {
    const r = parseAmazonHtml(html);
    return { blocked: false, price: r.price, inStock: r.inStock };
  }
  if (store === 'MYNTRA') {
    const r = parseMyntraHtml(html);
    return { blocked: false, price: r.price, inStock: r.inStock };
  }
  if (store === 'NYKAA') {
    const r = parseNykaaHtml(html);
    return { blocked: false, price: r.price, inStock: r.inStock };
  }
  const r = parseFlipkartHtml(html, pid);
  return { blocked: false, price: r.price, inStock: r.inStock };
}

async function fetchSecondaryPublicPage(product) {
  if (!runtimeSettings.browserChecksEnabled) return null;
  // Only scrape direct product URLs; never treat search/landing URLs as exact product stock/price
  if (!isDirectProductUrl(product.url)) {
    return { ok: false, error: 'Search/landing URL (awaiting direct/partner feed)' };
  }

  const domainKey = `web:${product.merchant}`;
  await waitDomainGap(domainKey);

  const ua = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
  const store = getStoreFromUrl(product.url);

  // Attempt 1: Direct public page request
  try {
    const res = await axios.get(product.url, {
      headers: {
        'User-Agent': ua,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-IN,en;q=0.9'
      },
      timeout: 4500,
      maxRedirects: 3
    });
    const parsed = parsePublicProductHtml(store, String(res.data || ''), product.pid);
    if (!parsed.blocked && parsed.price) {
      platformHealth[product.merchant].browserStatus = 'Healthy';
      return {
        ok: true,
        price: parsed.price,
        inStock: parsed.inStock === null ? true : parsed.inStock,
        source: 'Public Page Check',
        confidence: 'Verified'
      };
    }
  } catch (e) {}

  // Attempt 2: ScraperAPI fallback (with key rotation & cooldown on quota/403/401)
  const now = Date.now();
  const healthyKeys = SCRAPER_API_KEYS.filter(k => (deadProxyKeysUntil.get(k) || 0) <= now);
  if (healthyKeys.length > 0) {
    const key = healthyKeys[proxyKeyIndex % healthyKeys.length];
    proxyKeyIndex++;
    try {
      const pUrl = `https://api.scraperapi.com?api_key=${key}&country_code=in&url=${encodeURIComponent(product.url)}`;
      const pRes = await axios.get(pUrl, { timeout: 8500 });
      const parsed = parsePublicProductHtml(store, String(pRes.data || ''), product.pid);
      if (!parsed.blocked && parsed.price) {
        platformHealth[product.merchant].browserStatus = 'Healthy (Proxy)';
        return {
          ok: true,
          price: parsed.price,
          inStock: parsed.inStock === null ? true : parsed.inStock,
          source: 'Permitted Proxy Check',
          confidence: 'Verified'
        };
      }
    } catch (err) {
      const st = err.response?.status;
      if (st === 401 || st === 403) {
        deadProxyKeysUntil.set(key, Date.now() + 24 * 3600 * 1000);
      }
    }
  }

  return { ok: false, error: 'Page check unavailable (preserving prior price)' };
}

// =========================================================================
// PRICE VALIDATION ENGINE + RETRY WITH EXPONENTIAL BACKOFF
// =========================================================================
async function fetchWithRetry(fn, retries = 2) {
  let attempt = 0;
  let lastErr = 'Check failed';
  while (attempt <= retries) {
    const res = await fn();
    if (res && res.ok) return res;
    lastErr = res?.error || 'Check failed';
    if (attempt < retries) {
      const backoffMs = Math.min(4000, 600 * Math.pow(2, attempt));
      await sleep(backoffMs);
    }
    attempt++;
  }
  return { ok: false, error: lastErr };
}

async function evaluateProduct(product) {
  const checkedAt = new Date().toISOString();
  const apiRes = await fetchPrimaryApiFeed(product);
  const webRes = await fetchWithRetry(() => fetchSecondaryPublicPage(product), 1);

  let chosen = null;
  let confidence = product.confidence || 'Reference';
  let status = product.status || 'READY';
  let lastError = null;

  if (apiRes && apiRes.ok && webRes && webRes.ok) {
    const diffRatio = Math.abs(apiRes.price - webRes.price) / Math.max(apiRes.price, 1);
    if (diffRatio > 0.05) {
      // Rule 3: Disagreement between primary API and secondary source -> needs_review
      chosen = apiRes;
      confidence = 'needs_review';
      status = 'NEEDS_REVIEW';
      telemetry.needsReviewCount++;
    } else {
      chosen = apiRes;
      confidence = 'Verified';
      status = apiRes.inStock ? 'IN_STOCK' : 'OUT_OF_STOCK';
    }
    telemetry.apiHits++;
  } else if (apiRes && apiRes.ok) {
    // Rule 1: API price available -> use API result
    chosen = apiRes;
    confidence = 'Verified';
    status = apiRes.inStock ? 'IN_STOCK' : 'OUT_OF_STOCK';
    telemetry.apiHits++;
  } else if (webRes && webRes.ok) {
    // Rule 2: API unavailable -> permitted public page check
    chosen = webRes;
    confidence = 'Verified';
    status = webRes.inStock ? 'IN_STOCK' : 'OUT_OF_STOCK';
    telemetry.browserHits++;
  } else {
    // Rule 4: Do NOT overwrite existing price on CAPTCHA, block, missing price, or error
    lastError = webRes?.error || 'No live feed/page price';
    telemetry.failedProductCount++;
    const updated = {
      ...product,
      last_checked_at: checkedAt,
      last_error: lastError,
      confidence: product.current_price ? 'Cached' : 'Unverified'
    };
    await persistProductToPg(updated);
    return updated;
  }

  const prevPrice = product.current_price || product.reference_price_inr || null;
  const newPrice = chosen.price;
  const nextPrevPrice = prevPrice && prevPrice !== newPrice ? prevPrice : product.previous_price;
  const nextLowest = product.lowest_price ? Math.min(Number(product.lowest_price), newPrice) : newPrice;

  let shouldAlert = false;
  let alertHeading = '';

  if (confidence !== 'needs_review' && chosen.inStock && newPrice) {
    if (product.mode === 'PRICE' && product.target_price && newPrice <= Number(product.target_price)) {
      status = 'PRICE_HIT';
      if (Number(product.last_alerted_price) !== Number(newPrice)) {
        shouldAlert = runtimeSettings.alertsEnabled && runtimeSettings.alertOnPriceDropOnly;
        alertHeading = `PRICE DROP ALERT (₹${newPrice.toLocaleString('en-IN')} ≤ ₹${Number(product.target_price).toLocaleString('en-IN')})`;
      }
    } else if (product.mode === 'STOCK' && !product.in_stock && chosen.inStock) {
      if (Number(product.last_alerted_price) !== Number(newPrice)) {
        shouldAlert = runtimeSettings.alertsEnabled && runtimeSettings.alertOnRestock;
        alertHeading = 'RESTOCK ALERT';
      }
    }
  }

  const updated = {
    ...product,
    previous_price: nextPrevPrice,
    current_price: newPrice,
    lowest_price: nextLowest,
    in_stock: Boolean(chosen.inStock),
    status,
    source: chosen.source,
    confidence,
    last_checked_at: checkedAt,
    last_error: null
  };

  if (shouldAlert) {
    await sendTelegramAlert(updated, alertHeading);
    updated.last_alerted_price = newPrice;
  }

  await persistProductToPg(updated);
  return updated;
}

// =========================================================================
// 3-MINUTE JOB SCHEDULER + OVERLAP GUARD
// =========================================================================
let isScanRunning = false;
let scanQueuedAgain = false;

async function runScanCycle() {
  if (isScanRunning) {
    scanQueuedAgain = true;
    return { skippedOverlap: true };
  }
  isScanRunning = true;
  const startMs = Date.now();
  telemetry.failedProductCount = 0;
  telemetry.needsReviewCount = 0;

  try {
    do {
      scanQueuedAgain = false;
      const activeList = productsState.filter(p => p.active);
      for (let i = 0; i < activeList.length; i += SCAN_CONCURRENCY) {
        const batch = activeList.slice(i, i + SCAN_CONCURRENCY);
        const results = await Promise.all(batch.map(item => evaluateProduct(item)));
        for (const resItem of results) {
          const idx = productsState.findIndex(x => x.sku === resItem.sku);
          if (idx !== -1) productsState[idx] = resItem;
        }
      }
      telemetry.totalScansCompleted++;
      telemetry.lastSuccessfulScanAt = new Date().toISOString();
      telemetry.lastScanDurationMs = Date.now() - startMs;
      telemetry.nextScheduledScanAt = new Date(Date.now() + runtimeSettings.scanIntervalSec * 1000).toISOString();
    } while (scanQueuedAgain);
  } finally {
    isScanRunning = false;
  }

  return { ok: true, scanned: productsState.length, durationMs: telemetry.lastScanDurationMs };
}

// =========================================================================
// INDIA PRICE INTELLIGENCE DASHBOARD HTML
// =========================================================================
const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>India Price Intelligence — 99 Products Hybrid Engine</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen p-4 md:p-7">
  <div class="max-w-7xl mx-auto">
    <div class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4 mb-5">
      <div>
        <div class="flex items-center gap-2.5">
          <span class="h-3 w-3 rounded-full bg-emerald-400 animate-pulse"></span>
          <h1 class="text-xl md:text-2xl font-bold text-sky-400">India Price Intelligence</h1>
          <span class="text-xs px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">99 Preserved Products</span>
        </div>
        <p class="text-xs text-slate-400 mt-1">Primary: API / Affiliate Feeds • Secondary: Permitted Public Page Checks • Every 3 Minutes</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" id="scanNowBtn" class="bg-sky-600 hover:bg-sky-500 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer">Rescan All Now</button>
        <button type="button" id="testTgBtn" class="bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer">Test Telegram</button>
        <button type="button" id="logoutBtn" class="bg-slate-800 hover:bg-slate-700 px-3.5 py-2 rounded-lg text-xs cursor-pointer">Logout</button>
      </div>
    </div>

    <!-- Login Box -->
    <div id="loginCard" class="max-w-sm mx-auto bg-slate-900 border border-slate-800 rounded-xl p-6 mt-10 hidden">
      <h2 class="text-base font-bold mb-1">Admin Login</h2>
      <p class="text-xs text-slate-400 mb-3">Default Password: <code class="text-sky-400">admin123</code></p>
      <input type="password" id="pwdInput" placeholder="Enter Password" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm mb-3 text-white" />
      <button type="button" id="loginSubmit" class="w-full bg-sky-600 hover:bg-sky-500 py-2 rounded-lg text-sm font-semibold cursor-pointer">Login</button>
      <p id="loginMsg" class="text-rose-400 text-xs mt-2"></p>
    </div>

    <!-- Main Dashboard -->
    <div id="dashCard" class="hidden space-y-6">
      <!-- Telemetry Strip -->
      <div id="telemetryGrid" class="grid grid-cols-2 md:grid-cols-6 gap-3"></div>

      <!-- Platform API & Browser Status -->
      <div class="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <h2 class="text-sm font-bold text-slate-200 mb-3">Platform Hybrid Source & Quota Status</h2>
        <div id="platformGrid" class="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs"></div>
      </div>

      <!-- Tabs -->
      <div class="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        <button type="button" data-tab="products" class="tab-btn bg-sky-600 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer">Products (99)</button>
        <button type="button" data-tab="deals" class="tab-btn bg-slate-800 text-slate-300 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer">Deals & Review</button>
        <button type="button" data-tab="alerts" class="tab-btn bg-slate-800 text-slate-300 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer">Alerts & Settings</button>
      </div>

      <!-- Filter Bar -->
      <!-- Add Product Box (Stock Alert or Target Price) -->
      <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-bold text-white">+ Add Product (Stock Alert ya Target Price)</h2>
          <span class="text-[11px] text-slate-400">Flipkart • Amazon • Myntra • Nykaa • Shopsy</span>
        </div>
        <form id="addProdForm" class="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs">
          <div class="md:col-span-5">
            <label class="text-[11px] text-slate-400">Product URL *</label>
            <input type="url" id="newUrl" required placeholder="https://www.amazon.in/dp/... or flipkart / myntra / nykaa / shopsy" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-white mt-1" />
          </div>
          <div class="md:col-span-2">
            <label class="text-[11px] text-slate-400">Pin Code *</label>
            <input type="text" id="newPin" required maxlength="6" pattern="[0-9]{6}" value="462023" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-white mt-1" />
          </div>
          <div class="md:col-span-3">
            <label class="text-[11px] text-slate-400">Alert Mode *</label>
            <select id="newMode" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-white mt-1">
              <option value="PRICE">Target Price (₹ Kam Hone Par)</option>
              <option value="STOCK">Stock Alert (Stock Aane Par)</option>
            </select>
          </div>
          <div id="newTargetWrap" class="md:col-span-2">
            <label class="text-[11px] text-emerald-400">Target ₹ *</label>
            <input type="number" id="newTarget" min="1" placeholder="e.g. 299" class="w-full bg-slate-950 border border-emerald-500/40 rounded-lg px-2.5 py-2 text-white mt-1" />
          </div>
          <div class="md:col-span-9">
            <label class="text-[11px] text-slate-400">Product Name (Optional)</label>
            <input type="text" id="newName" placeholder="Optional custom name" class="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-white mt-1" />
          </div>
          <div class="md:col-span-3 flex items-end">
            <button type="submit" id="addProdBtn" class="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold py-2 px-3 rounded-lg cursor-pointer">Add Product</button>
          </div>
        </form>
        <div id="addProdStatus" class="text-xs text-emerald-300"></div>
      </div>

      <!-- Filter Bar -->
      <div id="filterBar" class="flex flex-wrap items-center gap-3">
        <select id="merchantFilter" class="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white">
          <option value="all">All Platforms (99)</option>
          <option value="flipkart">Flipkart</option>
          <option value="amazon">Amazon</option>
          <option value="myntra">Myntra</option>
          <option value="nykaa">Nykaa</option>
          <option value="shopsy">Shopsy</option>
        </select>
        <input type="text" id="searchFilter" placeholder="Search product or SKU..." class="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white w-60" />
      </div>

      <!-- Products Table / Cards -->
      <div id="productsView" class="space-y-2.5"></div>

      <!-- Deals & Needs Review View -->
      <div id="dealsView" class="hidden space-y-2.5"></div>

      <!-- Alerts & Settings View -->
      <div id="alertsView" class="hidden bg-slate-900 border border-slate-800 rounded-xl p-5 max-w-xl space-y-4 text-xs">
        <h3 class="text-sm font-bold text-white">Telegram & Scanner Settings</h3>
        <label class="flex items-center justify-between">
          <span>Enable Telegram Notifications</span>
          <input type="checkbox" id="setAlertsEnabled" class="w-4 h-4" />
        </label>
        <label class="flex items-center justify-between">
          <span>Alert When Price Drops Below Target</span>
          <input type="checkbox" id="setPriceDrop" class="w-4 h-4" />
        </label>
        <label class="flex items-center justify-between">
          <span>Enable Permitted Public Page Checks</span>
          <input type="checkbox" id="setBrowserChecks" class="w-4 h-4" />
        </label>
        <button type="button" id="saveSettingsBtn" class="bg-emerald-600 hover:bg-emerald-500 px-4 py-2 rounded-lg font-semibold cursor-pointer">Save Settings</button>
      </div>
    </div>
  </div>

  <script>
    (function() {
      var token = localStorage.getItem("idr_token") || "";
      var allItems = [];
      var currentTab = "products";

      function byId(id) { return document.getElementById(id); }
      function esc(s) { return String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
      function fmtRs(n) { return (n === null || n === undefined || n === "") ? "-" : "₹" + Number(n).toLocaleString("en-IN"); }

      function api(url, opts) {
        opts = opts || {};
        opts.headers = Object.assign({}, opts.headers || {}, {
          "Authorization": "Bearer " + token,
          "Content-Type": "application/json"
        });
        return fetch(url, opts);
      }

      function showLogin(msg) {
        byId("dashCard").classList.add("hidden");
        byId("loginCard").classList.remove("hidden");
        byId("loginMsg").textContent = msg || "";
      }

      function showDash() {
        byId("loginCard").classList.add("hidden");
        byId("dashCard").classList.remove("hidden");
      }

      function doLogin() {
        var pwd = byId("pwdInput").value.trim();
        if (!pwd) { byId("loginMsg").textContent = "Password enter karein"; return; }
        fetch("/api/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: pwd })
        }).then(function(r) {
          if (r.ok) {
            token = pwd;
            localStorage.setItem("idr_token", token);
            showDash();
            refreshAll();
          } else {
            byId("loginMsg").textContent = "Galat Password (default: admin123)";
          }
        }).catch(function() { byId("loginMsg").textContent = "Network error"; });
      }

      function renderTelemetry(d) {
        var t = d.telemetry || {};
        var lastScan = t.lastSuccessfulScanAt ? new Date(t.lastSuccessfulScanAt).toLocaleTimeString("en-IN") : "Pending";
        var nextScan = t.nextScheduledScanAt ? new Date(t.nextScheduledScanAt).toLocaleTimeString("en-IN") : "3m loop";
        var dur = t.lastScanDurationMs ? (t.lastScanDurationMs / 1000).toFixed(1) + "s" : "-";
        byId("telemetryGrid").innerHTML =
          '<div class="bg-slate-900 border border-slate-800 rounded-xl p-3"><div class="text-[11px] text-slate-400">Last Scan</div><div class="text-sm font-bold text-emerald-400">' + esc(lastScan) + '</div></div>' +
          '<div class="bg-slate-900 border border-slate-800 rounded-xl p-3"><div class="text-[11px] text-slate-400">Next Scan</div><div class="text-sm font-bold text-sky-400">' + esc(nextScan) + '</div></div>' +
          '<div class="bg-slate-900 border border-slate-800 rounded-xl p-3"><div class="text-[11px] text-slate-400">Scan Duration</div><div class="text-sm font-bold text-purple-400">' + esc(dur) + '</div></div>' +
          '<div class="bg-slate-900 border border-slate-800 rounded-xl p-3"><div class="text-[11px] text-slate-400">Failed Items</div><div class="text-sm font-bold text-amber-400">' + esc(t.failedProductCount || 0) + '</div></div>' +
          '<div class="bg-slate-900 border border-slate-800 rounded-xl p-3"><div class="text-[11px] text-slate-400">Needs Review</div><div class="text-sm font-bold text-rose-400">' + esc(t.needsReviewCount || 0) + '</div></div>' +
          '<div class="bg-slate-900 border border-slate-800 rounded-xl p-3"><div class="text-[11px] text-slate-400">API / Page Hits</div><div class="text-sm font-bold text-teal-400">' + esc(t.apiHits || 0) + ' / ' + esc(t.browserHits || 0) + '</div></div>';
      }

      function renderPlatforms(ph) {
        var keys = ["amazon", "flipkart", "myntra", "nykaa", "shopsy"];
        var html = "";
        for (var i = 0; i < keys.length; i++) {
          var k = keys[i];
          var info = (ph && ph[k]) || {};
          html += '<div class="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-1">' +
            '<div class="font-bold uppercase text-sky-300">' + esc(k) + '</div>' +
            '<div class="text-slate-300">Primary: ' + esc(info.apiStatus || "-") + '</div>' +
            '<div class="text-slate-400">Secondary: ' + esc(info.browserStatus || "-") + '</div>' +
            '<div class="text-slate-500">Quota: ' + esc(info.quotaState || "-") + '</div>' +
          '</div>';
        }
        byId("platformGrid").innerHTML = html;
      }

      function renderList() {
        var mFilter = byId("merchantFilter").value;
        var qFilter = byId("searchFilter").value.trim().toLowerCase();
        var list = allItems.filter(function(p) {
          if (mFilter !== "all" && p.merchant !== mFilter) return false;
          if (qFilter && (p.name + " " + p.sku + " " + p.merchant).toLowerCase().indexOf(qFilter) === -1) return false;
          if (currentTab === "deals") {
            var hit = p.target_price && p.current_price && Number(p.current_price) <= Number(p.target_price);
            return hit || p.confidence === "needs_review";
          }
          return true;
        });

        var targetBox = currentTab === "deals" ? byId("dealsView") : byId("productsView");
        if (!list.length) {
          targetBox.innerHTML = '<div class="bg-slate-900 border border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">Koi matching product nahi mila.</div>';
          return;
        }

        var out = "";
        for (var i = 0; i < list.length; i++) {
          var p = list[i];
          var confBadge = p.confidence === "needs_review"
            ? '<span class="px-2 py-0.5 text-[11px] rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">needs_review</span>'
            : '<span class="px-2 py-0.5 text-[11px] rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">' + esc(p.confidence || "Reference") + '</span>';

          out += '<div class="bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">' +
            '<div class="space-y-1">' +
              '<div class="flex flex-wrap items-center gap-2">' +
                '<span class="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">' + esc(p.sku) + '</span>' +
                '<span class="text-xs font-bold uppercase text-sky-300">' + esc(p.merchant) + '</span>' +
                '<a href="' + esc(p.url) + '" target="_blank" class="text-sm font-semibold text-white hover:text-sky-400">' + esc(p.name) + '</a>' +
                confBadge +
              '</div>' +
              '<div class="text-xs text-slate-400 flex flex-wrap gap-x-4 gap-y-1">' +
                '<span>Current: <b class="text-white">' + fmtRs(p.current_price) + '</b></span>' +
                '<span>Prev: <b>' + fmtRs(p.previous_price) + '</b></span>' +
                '<span>Lowest: <b class="text-emerald-300">' + fmtRs(p.lowest_price) + '</b></span>' +
                '<span>Source: <b class="text-slate-200">' + esc(p.source) + '</b></span>' +
                '<span>Stock: <b>' + (p.in_stock ? "In stock" : "Out of stock") + '</b></span>' +
              '</div>' +
            '</div>' +
            '<div class="flex flex-wrap items-center gap-2">' +
              '<select id="mode-' + esc(p.sku) + '" class="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-sky-300">' +
                '<option value="PRICE"' + (p.mode === "PRICE" ? " selected" : "") + '>Price ₹</option>' +
                '<option value="STOCK"' + (p.mode === "STOCK" ? " selected" : "") + '>Stock</option>' +
              '</select>' +
              '<div class="flex items-center bg-slate-950 border border-slate-700 rounded overflow-hidden">' +
                '<span class="px-2 text-xs text-emerald-400">₹</span>' +
                '<input type="number" id="tgt-' + esc(p.sku) + '" value="' + esc(p.target_price || "") + '" placeholder="Target" class="w-20 bg-transparent px-1.5 py-1 text-xs text-white" />' +
                '<button type="button" data-act="save-tgt" data-sku="' + esc(p.sku) + '" class="row-btn bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-200 px-2.5 py-1 text-xs cursor-pointer">Save</button>' +
              '</div>' +
              '<button type="button" data-act="rescan" data-sku="' + esc(p.sku) + '" class="row-btn bg-slate-800 hover:bg-slate-700 px-2.5 py-1 rounded text-xs cursor-pointer">Rescan</button>' +
            '</div>' +
          '</div>';
        }
        targetBox.innerHTML = out;
      }

      function refreshAll() {
        if (!token) { showLogin(""); return; }
        api("/api/state").then(function(r) {
          if (r.status === 401) { showLogin("Session reset"); return null; }
          return r.json();
        }).then(function(d) {
          if (!d) return;
          showDash();
          allItems = d.products || [];
          renderTelemetry(d);
          renderPlatforms(d.platformHealth);
          if (d.settings) {
            byId("setAlertsEnabled").checked = Boolean(d.settings.alertsEnabled);
            byId("setPriceDrop").checked = Boolean(d.settings.alertOnPriceDropOnly);
            byId("setBrowserChecks").checked = Boolean(d.settings.browserChecksEnabled);
          }
          renderList();
        });
      }

      byId("loginSubmit").addEventListener("click", doLogin);
      byId("pwdInput").addEventListener("keydown", function(e) { if (e.key === "Enter") doLogin(); });
      byId("logoutBtn").addEventListener("click", function() { localStorage.removeItem("idr_token"); token = ""; showLogin(""); });
      byId("scanNowBtn").addEventListener("click", function() {
        api("/api/scan-now", { method: "POST" }).then(function() { alert("Scan cycle started"); setTimeout(refreshAll, 2000); });
      });
      byId("testTgBtn").addEventListener("click", function() {
        api("/api/test-telegram", { method: "POST" }).then(function(r) { return r.json(); }).then(function(d) {
          alert(d.ok ? "✅ Telegram test sent!" : "⚠️ Telegram check: " + (d.error || "Not sent"));
        });
      });
      byId("merchantFilter").addEventListener("change", renderList);
      byId("searchFilter").addEventListener("input", renderList);

      document.querySelectorAll(".tab-btn").forEach(function(btn) {
        btn.addEventListener("click", function() {
          currentTab = btn.getAttribute("data-tab");
          document.querySelectorAll(".tab-btn").forEach(function(b) {
            b.className = "tab-btn bg-slate-800 text-slate-300 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer";
          });
          btn.className = "tab-btn bg-sky-600 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer";
          byId("productsView").classList.toggle("hidden", currentTab !== "products");
          byId("dealsView").classList.toggle("hidden", currentTab !== "deals");
          byId("alertsView").classList.toggle("hidden", currentTab !== "alerts");
          renderList();
        });
      });

      byId("saveSettingsBtn").addEventListener("click", function() {
        api("/api/settings", {
          method: "POST",
          body: JSON.stringify({
            alertsEnabled: byId("setAlertsEnabled").checked,
            alertOnPriceDropOnly: byId("setPriceDrop").checked,
            browserChecksEnabled: byId("setBrowserChecks").checked
          })
        }).then(function() { alert("✅ Settings saved!"); refreshAll(); });
      });

      function handleRowClick(e) {
        var btn = e.target.closest(".row-btn");
        if (!btn) return;
        var sku = btn.getAttribute("data-sku");
        var act = btn.getAttribute("data-act");
        if (act === "save-tgt") {
          var val = Number(byId("tgt-" + sku).value);
          var selMode = byId("mode-" + sku) ? byId("mode-" + sku).value : (val > 0 ? "PRICE" : "STOCK");
          api("/api/products/" + encodeURIComponent(sku), {
            method: "PATCH",
            body: JSON.stringify({ target_price: val > 0 ? val : null, mode: selMode })
          }).then(refreshAll);
        } else if (act === "rescan") {
          api("/api/products/" + encodeURIComponent(sku) + "/rescan", { method: "POST" }).then(refreshAll);
        }
      }
      byId("productsView").addEventListener("click", handleRowClick);
      byId("dealsView").addEventListener("click", handleRowClick);

      byId("newMode").addEventListener("change", function() {
        var isPrice = byId("newMode").value === "PRICE";
        byId("newTargetWrap").classList.toggle("hidden", !isPrice);
        byId("newTarget").required = isPrice;
      });

      byId("addProdForm").addEventListener("submit", function(e) {
        e.preventDefault();
        var modeVal = byId("newMode").value;
        var tgtVal = modeVal === "PRICE" ? Number(byId("newTarget").value) : null;
        if (modeVal === "PRICE" && (!tgtVal || tgtVal <= 0)) {
          byId("addProdStatus").textContent = "Target Price (₹) sahi dalein.";
          return;
        }
        byId("addProdBtn").textContent = "Adding...";
        api("/api/products", {
          method: "POST",
          body: JSON.stringify({
            url: byId("newUrl").value.trim(),
            pincode: byId("newPin").value.trim() || "462023",
            mode: modeVal,
            target_price: tgtVal,
            name: byId("newName").value.trim()
          })
        }).then(function(r) { return r.json().then(function(d) { return { ok: r.ok, d: d }; }); }).then(function(res) {
          byId("addProdBtn").textContent = "Add Product";
          if (res.ok) {
            byId("addProdStatus").textContent = "✅ Added (" + (res.d.product?.sku || "") + ") — Mode: " + modeVal;
            byId("newUrl").value = "";
            byId("newName").value = "";
            byId("newTarget").value = "";
            refreshAll();
          } else {
            byId("addProdStatus").textContent = "❌ " + (res.d.error || "Failed to add");
          }
        }).catch(function() {
          byId("addProdBtn").textContent = "Add Product";
          byId("addProdStatus").textContent = "❌ Network error";
        });
      });

      if (token) { refreshAll(); } else { showLogin(""); }
      setInterval(function() { if (token) refreshAll(); }, 10000);
    })();
  </script>
</body>
</html>`;

// =========================================================================
// ROUTES (WEB SERVICE, WORKER TRIGGER, CRON & POSTGRES HISTORY)
// =========================================================================
app.post('/api/login', (req, res) => {
  const pwd = String(req.body?.password || '').trim();
  if (pwd !== ADMIN_PASSWORD) return res.status(401).json({ error: 'Galat Password!' });
  res.json({ ok: true, token: ADMIN_PASSWORD });
});

app.get('/ping', (req, res) => {
  res.json({
    status: 'OK',
    serviceRole: SERVICE_ROLE,
    preservedProducts: productsState.length,
    isScanRunning,
    telemetry
  });
});

app.get('/', (req, res) => res.type('html').send(DASHBOARD_HTML));

app.get('/api/state', checkAuth, (req, res) => {
  res.json({
    products: productsState,
    platformHealth,
    telemetry,
    settings: runtimeSettings
  });
});

app.get('/api/history/:sku', checkAuth, async (req, res) => {
  if (!pgPool) return res.json({ sku: req.params.sku, history: [] });
  try {
    const r = await pgPool.query(
      'SELECT price, in_stock, source, confidence, checked_at FROM india_price_history WHERE sku = $1 ORDER BY checked_at DESC LIMIT 50',
      [req.params.sku]
    );
    res.json({ sku: req.params.sku, history: r.rows || [] });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/scan-now', checkAuth, (req, res) => {
  runScanCycle();
  res.json({ started: true });
});

app.get('/api/cron-scan', async (req, res) => {
  const key = req.query.key || req.headers['x-cron-key'];
  if (key !== CRON_SECRET && key !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Unauthorized Cron Key' });
  }
  const out = await runScanCycle();
  res.json(out);
});

app.patch('/api/products/:sku', checkAuth, async (req, res) => {
  const idx = productsState.findIndex(x => x.sku === req.params.sku);
  if (idx === -1) return res.status(404).json({ error: 'Product not found' });
  if (req.body.target_price !== undefined) {
    productsState[idx].target_price = req.body.target_price;
    productsState[idx].last_alerted_price = null;
  }
  if (req.body.mode === 'PRICE' || req.body.mode === 'STOCK') {
    productsState[idx].mode = req.body.mode;
  }
  if (typeof req.body.active === 'boolean') {
    productsState[idx].active = req.body.active;
  }
  await persistProductToPg(productsState[idx]);
  res.json({ ok: true, product: productsState[idx] });
});

app.post('/api/products/:sku/rescan', checkAuth, async (req, res) => {
  const idx = productsState.findIndex(x => x.sku === req.params.sku);
  if (idx === -1) return res.status(404).json({ error: 'Product not found' });
  productsState[idx] = await evaluateProduct(productsState[idx]);
  res.json({ ok: true, product: productsState[idx] });
});

app.post('/api/products', checkAuth, async (req, res) => {
  const rawUrl = String(req.body?.url || '').trim();
  const parsed = detectAndCleanUrl(rawUrl);
  if (!parsed) {
    return res.status(400).json({ error: 'Sahi Flipkart, Amazon, Myntra, Nykaa ya Shopsy link dalein' });
  }
  const pin = /^\d{6}$/.test(String(req.body?.pincode || '').trim()) ? String(req.body.pincode).trim() : DEFAULT_PINCODE;
  const mode = req.body?.mode === 'STOCK' ? 'STOCK' : 'PRICE';
  const targetPrice = mode === 'PRICE' && Number(req.body?.target_price) > 0 ? Math.round(Number(req.body.target_price)) : null;
  if (mode === 'PRICE' && !targetPrice) {
    return res.status(400).json({ error: 'Target Price mode ke liye valid target_price (₹) zaroori hai' });
  }

  const skuNum = productsState.length + 1;
  const sku = `IDR-CUSTOM-${skuNum}-${parsed.store}`;
  const customName = String(req.body?.name || '').trim() || `${parsed.store} Tracked Product`;

  const newProd = {
    id: sku,
    sku,
    merchant: parsed.merchant,
    category: 'Custom Added',
    name: customName,
    variant: '',
    url: parsed.clean,
    url_type: isDirectProductUrl(parsed.clean) ? 'direct_product' : 'search_or_landing',
    pid: parsed.pid || null,
    pincode: pin,
    mode,
    target_price: targetPrice,
    current_price: null,
    previous_price: null,
    lowest_price: null,
    mrp_inr: null,
    reference_price_inr: null,
    in_stock: true,
    status: 'CHECKING',
    source: 'Pending Check',
    confidence: 'Unverified',
    last_checked_at: null,
    last_error: null,
    last_alerted_price: null,
    active: true
  };

  productsState.unshift(newProd);
  await persistProductToPg(newProd);

  // Immediately run evaluation on the newly added item so status/price updates quickly
  const evaluated = await evaluateProduct(newProd);
  const idx = productsState.findIndex(x => x.sku === sku);
  if (idx !== -1) productsState[idx] = evaluated;

  res.json({ ok: true, product: productsState[idx] || evaluated });
});

app.post('/api/settings', checkAuth, (req, res) => {
  if (typeof req.body.alertsEnabled === 'boolean') runtimeSettings.alertsEnabled = req.body.alertsEnabled;
  if (typeof req.body.alertOnPriceDropOnly === 'boolean') runtimeSettings.alertOnPriceDropOnly = req.body.alertOnPriceDropOnly;
  if (typeof req.body.browserChecksEnabled === 'boolean') {
    runtimeSettings.browserChecksEnabled = req.body.browserChecksEnabled;
    for (const k of Object.keys(platformHealth)) {
      platformHealth[k].browserStatus = runtimeSettings.browserChecksEnabled ? 'Active (Public Pages)' : 'Disabled';
    }
  }
  res.json({ ok: true, settings: runtimeSettings });
});

app.post('/api/test-telegram', checkAuth, async (req, res) => {
  const sample = productsState[0];
  const r = await sendTelegramAlert(sample, 'INDIA PRICE INTELLIGENCE TEST ALERT');
  res.status(r.ok ? 200 : 500).json(r);
});

// =========================================================================
// STARTUP (WEB SERVICE / BACKGROUND WORKER / ALL-IN-ONE)
// =========================================================================
async function boot() {
  await ensurePgSchema();
  if (!IS_SERVERLESS && (SERVICE_ROLE === 'worker' || SERVICE_ROLE === 'all')) {
    runScanCycle();
    setInterval(() => {
      telemetry.nextScheduledScanAt = new Date(Date.now() + runtimeSettings.scanIntervalSec * 1000).toISOString();
      runScanCycle();
    }, runtimeSettings.scanIntervalSec * 1000);
  }
  if (SERVICE_ROLE === 'web' || SERVICE_ROLE === 'all') {
    app.listen(PORT, () => {
      console.log(`🚀 India Price Intelligence (${SERVICE_ROLE}) running on port ${PORT} with ${productsState.length} preserved products`);
    });
  } else {
    console.log(`⚙️ India Price Intelligence Background Worker active (${productsState.length} preserved products)`);
  }
}

boot();
module.exports = app;
