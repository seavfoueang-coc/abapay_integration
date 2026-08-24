import http from 'node:http';
import { config, validateConfig } from './config/index.js';
import { logger } from './lib/logger.js';
import { checkPaymentStatus, createCampaign, createPayment } from './modules/campaign/campaign.service.js';
import { startAbaListener, stopAbaListener } from './modules/payment/aba-telegram.listener.js';
import { createUser, getWallet, requestTopUp } from './modules/wallet/wallet.service.js';

const json = (response, status, body) => {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
};

async function body(request) {
  let raw = '';
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > 100_000) throw Object.assign(new Error('Request body too large'), { statusCode: 413 });
  }
  try { return raw ? JSON.parse(raw) : {}; }
  catch { throw Object.assign(new Error('Invalid JSON'), { statusCode: 400 }); }
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
    if (request.method === 'GET' && url.pathname === '/health') return json(response, 200, { ok: true });
    if (request.headers['x-api-key'] !== config.apiKey) {
      return json(response, 401, { error: 'Unauthorized' });
    }
    if (request.method === 'POST' && url.pathname === '/campaigns') {
      const input = await body(request);
      return json(response, 201, await createCampaign(input.budgetAmount));
    }
    if (request.method === 'POST' && url.pathname === '/users') {
      const input = await body(request);
      return json(response, 201, await createUser(input.name));
    }
    let match = url.pathname.match(/^\/users\/([^/]+)\/topups$/);
    if (request.method === 'POST' && match) {
      const input = await body(request);
      const result = await requestTopUp(match[1], input.amount);
      return json(response, result.status === 'waiting' ? 202 : 201, result);
    }
    match = url.pathname.match(/^\/users\/([^/]+)\/wallet$/);
    if (request.method === 'GET' && match) return json(response, 200, await getWallet(match[1]));
    match = url.pathname.match(/^\/campaigns\/([^/]+)\/payments$/);
    if (request.method === 'POST' && match) {
      const input = await body(request);
      return json(response, 201, await createPayment(match[1], input.method || 'aba'));
    }
    match = url.pathname.match(/^\/payments\/([^/]+)\/status$/);
    if (request.method === 'GET' && match) return json(response, 200, await checkPaymentStatus(match[1]));
    return json(response, 404, { error: 'Not found' });
  } catch (error) {
    logger.error({ error: error.message }, 'Request failed');
    return json(response, error.statusCode || 400, { error: error.message });
  }
});

validateConfig();
await startAbaListener();
server.listen(config.port, config.host, () => {
  logger.info({ host: config.host, port: config.port }, 'Server started');
});

async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down');
  server.close();
  await stopAbaListener();
}
process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
