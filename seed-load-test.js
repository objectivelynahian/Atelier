
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

// Per-page response-time measurements. k6's summary data only exposes the base
// Trend metric, not tagged submetrics, so each page gets its own named Trend.
const PAGE_NAMES = [
  'homepage',
  'shop',
  'collection',
  'product',
  'about',
  'policies',
  'contact',
  'cart',
];

const PAGE_DURATIONS = Object.fromEntries(
  PAGE_NAMES.map((page) => [
    page,
    new Trend(`page_duration_${page}`, true),
  ])
);


export const options = {
  scenarios: {
    browsing: {
      executor: 'constant-vus',
      vus: Number(__ENV.VUS || 10),
      duration: __ENV.DURATION || '5m',
      gracefulStop: '30s',
    },
  },

  thresholds: {
    http_req_failed: ['rate<0.01'],
  },
};


const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

const PRODUCTS = (
  __ENV.PRODUCT_SLUGS ||
  'ceramic-vessel-01,glass-carafe-02,linen-throw-03,brass-tray-04,oak-stand-05,slate-coaster-set-06,canvas-tote-07,stone-holder-08'
).split(',');

const COLLECTIONS = (
  __ENV.COLLECTION_SLUGS ||
  'essentials,signature,new-season,limited,studio'
).split(',');

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function visit(path, pageName) {
  const response = http.get(`${BASE_URL}${path}`, {
    tags: { page: pageName },
  });

  PAGE_DURATIONS[pageName]?.add(response.timings.duration);

  check(response, {
    [`${pageName} returns 200`]: (r) => r.status === 200,
    [`${pageName} returns HTML`]: (r) =>
      r.headers['Content-Type']?.includes('text/html'),
    [`${pageName} has a response body`]: (r) =>
      Boolean(r.body && r.body.length > 0),
  });

  return response;
}

function thinkTime() {
  sleep(Math.random() * 2 + 1);
}

export default function () {
  // Each VU behaves like a visitor following one browsing journey.
  const journey = Math.random();

  if (journey < 0.30) {
    // Journey 1: Discover products from the homepage.
    visit('/', 'homepage');
    thinkTime();

    visit('/shop', 'shop');
    thinkTime();

    visit(`/product/${randomItem(PRODUCTS)}`, 'product');

  } else if (journey < 0.55) {
    // Journey 2: Browse a collection.
    visit('/', 'homepage');
    thinkTime();

    visit(`/collections/${randomItem(COLLECTIONS)}`, 'collection');
    thinkTime();

    visit(`/product/${randomItem(PRODUCTS)}`, 'product');

  } else if (journey < 0.70) {
    // Journey 3: Browse and sort the catalogue.
    visit('/shop?sort=newest', 'shop');
    thinkTime();

    visit('/shop?sort=best-selling', 'shop');
    thinkTime();

    visit(`/product/${randomItem(PRODUCTS)}`, 'product');

  } else if (journey < 0.85) {
    // Journey 4: Explore informational pages.
    visit('/about', 'about');
    thinkTime();

    visit('/policies', 'policies');
    thinkTime();

    visit('/contact', 'contact');

  } else {
    // Journey 5: Product discovery and cart.
    visit(`/product/${randomItem(PRODUCTS)}`, 'product');
    thinkTime();

    visit('/cart', 'cart');
    thinkTime();

    visit('/shop', 'shop');
  }

  thinkTime();
}

export function handleSummary(data) {
  let output = '\n--- PER-PAGE RESPONSE TIMES ---\n';

  for (const page of PAGE_NAMES) {
    const pageMetric = data.metrics[`page_duration_${page}`];

    if (pageMetric) {
      output += `${page}: avg=${pageMetric.values.avg.toFixed(2)}ms, p95=${pageMetric.values['p(95)'].toFixed(2)}ms, max=${pageMetric.values.max.toFixed(2)}ms\n`;
    }
  }

  output += '\n--- OVERALL HTTP TIMING ---\n';

  for (const name of [
    'http_req_waiting',
    'http_req_receiving',
    'http_req_duration',
  ]) {
    const metric = data.metrics[name];

    if (metric) {
      output += `${name}: avg=${metric.values.avg.toFixed(2)}ms, p95=${metric.values['p(95)'].toFixed(2)}ms\n`;
    }
  }

  return { stdout: output };
}
