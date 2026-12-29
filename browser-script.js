
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 5 },
    { duration: '1m', target: 5 },
    { duration: '30s', target: 10 },
    { duration: '1m', target: 10 },
    { duration: '30s', target: 0 },
  ],

  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1000'],
  },
};

const BASE_URL = __ENV.BASE_URL;

export default function () {
  const response = http.get(`${BASE_URL}/api/health`);

  check(response, {
    'homepage returns 200': (r) => r.status === 200,
  });

  sleep(1);
}

export function handleSummary(data) {
  const metrics = [
    'http_req_blocked',
    'http_req_connecting',
    'http_req_tls_handshaking',
    'http_req_sending',
    'http_req_waiting',
    'http_req_receiving',
  ];

  let output = '\n--- HTTP TIMING BREAKDOWN ---\n';

  for (const name of metrics) {
    const metric = data.metrics[name];

    if (metric) {
      output += `${name}: avg=${metric.values.avg.toFixed(2)}ms, p95=${metric.values['p(95)'].toFixed(2)}ms\n`;
    }
  }

  return {
    stdout: output,
  };
}