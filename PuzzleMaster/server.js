import { createServer } from 'node:http';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const production = process.argv.includes('--production') || process.env.NODE_ENV === 'production';
const host = process.env.HOST || '0.0.0.0';
const port = Number(process.env.PORT || 5173);
const sessionLifetime = 60 * 60 * 1000;
const sessions = new Map();
const loginAttempts = new Map();
const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp'
};

function isLoopbackHostname(hostname = '') {
  const name = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return name === 'localhost' || name === '::1' || /^127(?:\.\d{1,3}){3}$/.test(name);
}

function isLoopbackRequest(request) {
  const address = request.socket.remoteAddress || '';
  const normalized = address.startsWith('::ffff:') ? address.slice(7) : address;
  let hostname = '';
  try { hostname = new URL(`http://${request.headers.host || ''}`).hostname; }
  catch { return false; }
  return (normalized === '::1' || /^127(?:\.\d{1,3}){3}$/.test(normalized)) && isLoopbackHostname(hostname);
}

function hasSameLocalOrigin(request) {
  try {
    const origin = new URL(request.headers.origin || '');
    const requestedHost = new URL(`http://${request.headers.host || ''}`).host;
    return origin.host.toLowerCase() === requestedHost.toLowerCase() && isLoopbackHostname(origin.hostname);
  } catch {
    return false;
  }
}

function sendJson(response, status, payload, headers = {}) {
  response.writeHead(status, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    ...headers
  });
  response.end(JSON.stringify(payload));
}

function configuredPassword() {
  const password = process.env.PUZZLEMASTER_ADMIN_PASSWORD || '';
  return password.length >= 16 ? password : null;
}

function readCookie(request, name) {
  const prefix = `${name}=`;
  return (request.headers.cookie || '').split(';').map(value => value.trim()).find(value => value.startsWith(prefix))?.slice(prefix.length) || '';
}

function getSession(request) {
  const token = readCookie(request, 'pm_admin');
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    sessions.delete(token);
    return null;
  }
  return session;
}

async function readJson(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > 4096) throw new Error('Request body is too large.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function attemptState(address) {
  const existing = loginAttempts.get(address);
  if (!existing || existing.resetAt <= Date.now()) {
    const reset = { count: 0, resetAt: Date.now() + 60_000, blockedUntil: 0 };
    loginAttempts.set(address, reset);
    return reset;
  }
  return existing;
}

async function handleAdminRequest(request, response, pathname) {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  if (!isLoopbackRequest(request)) {
    sendJson(response, 403, { error: 'Admin endpoints are only available from localhost.' });
    return;
  }

  if (pathname === '/api/admin/session' && request.method === 'GET') {
    sendJson(response, 200, {
      authenticated: Boolean(getSession(request)),
      configured: Boolean(configuredPassword())
    });
    return;
  }

  if (pathname === '/api/admin/login' && request.method === 'POST') {
    if (!hasSameLocalOrigin(request)) {
      sendJson(response, 403, { error: 'Sign-in requests must come from this local application.' });
      return;
    }
    const password = configuredPassword();
    if (!password) {
      sendJson(response, 503, { error: 'Set a strong PUZZLEMASTER_ADMIN_PASSWORD of at least 16 characters, then restart the server.' });
      return;
    }
    const address = request.socket.remoteAddress || 'local';
    const attempts = attemptState(address);
    if (attempts.blockedUntil > Date.now()) {
      sendJson(response, 429, { error: 'Too many sign-in attempts. Wait a minute and try again.' });
      return;
    }
    let suppliedPassword = '';
    try {
      const body = await readJson(request);
      suppliedPassword = typeof body.password === 'string' ? body.password : '';
    } catch {
      sendJson(response, 400, { error: 'A valid sign-in request is required.' });
      return;
    }
    const suppliedHash = createHash('sha256').update(suppliedPassword).digest();
    const configuredHash = createHash('sha256').update(password).digest();
    if (!timingSafeEqual(suppliedHash, configuredHash)) {
      attempts.count++;
      if (attempts.count >= 5) attempts.blockedUntil = Date.now() + 60_000;
      sendJson(response, 401, { error: 'Administrator sign-in failed.' });
      return;
    }

    loginAttempts.delete(address);
    for (const [sessionToken, session] of sessions) {
      if (session.expiresAt <= Date.now()) sessions.delete(sessionToken);
    }
    const token = randomBytes(32).toString('hex');
    sessions.set(token, { expiresAt: Date.now() + sessionLifetime });
    const secure = request.socket.encrypted ? '; Secure' : '';
    sendJson(response, 200, { authenticated: true }, {
      'Set-Cookie': `pm_admin=${token}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=${sessionLifetime / 1000}${secure}`
    });
    return;
  }

  if (pathname === '/api/admin/logout' && request.method === 'POST') {
    if (!hasSameLocalOrigin(request)) {
      sendJson(response, 403, { error: 'Sign-out requests must come from this local application.' });
      return;
    }
    sessions.delete(readCookie(request, 'pm_admin'));
    sendJson(response, 200, { authenticated: false }, {
      'Set-Cookie': 'pm_admin=; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=0'
    });
    return;
  }

  sendJson(response, 404, { error: 'Admin endpoint not found.' });
}

async function serveProductionFile(request, response, pathname) {
  let decodedPath;
  try { decodedPath = decodeURIComponent(pathname); }
  catch {
    response.writeHead(400).end('Invalid URL.');
    return;
  }
  const root = resolve('dist');
  let filePath = resolve(root, `.${decodedPath}`);
  if (filePath !== root && !filePath.startsWith(root + sep)) {
    response.writeHead(403).end('Forbidden.');
    return;
  }
  try {
    const info = await stat(filePath);
    if (info.isDirectory()) filePath = resolve(filePath, 'index.html');
    const contents = await readFile(filePath);
    response.writeHead(200, {
      'Cache-Control': extname(filePath) === '.html' ? 'no-cache' : 'public, max-age=3600',
      'Content-Type': contentTypes[extname(filePath)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff'
    });
    response.end(request.method === 'HEAD' ? undefined : contents);
  } catch {
    if (request.headers.accept?.includes('text/html')) {
      const contents = await readFile(resolve(root, 'index.html'));
      response.writeHead(200, { 'Content-Type': contentTypes['.html'], 'Cache-Control': 'no-cache' });
      response.end(contents);
      return;
    }
    response.writeHead(404).end('Not found.');
  }
}

async function main() {
  let vite;
  const server = createServer((request, response) => {
    const pathname = new URL(request.url || '/', 'http://localhost').pathname;
    const handler = pathname.startsWith('/api/admin/')
      ? handleAdminRequest(request, response, pathname)
      : production
        ? serveProductionFile(request, response, pathname)
        : new Promise(resolveNext => vite.middlewares(request, response, error => {
          if (error) {
            console.error('Vite request failed:', error);
            if (!response.headersSent) response.writeHead(500).end('Internal server error.');
          } else if (!response.writableEnded) {
            response.writeHead(404).end('Not found.');
          }
          resolveNext();
        }));
    Promise.resolve(handler).catch(error => {
      console.error('PuzzleMaster server request failed:', error);
      if (!response.headersSent) response.writeHead(500).end('Internal server error.');
      else if (!response.writableEnded) response.end();
    });
  });

  if (!production) {
    const { createServer: createViteServer } = await import('vite');
    vite = await createViteServer({
      appType: 'spa',
      server: { middlewareMode: true, hmr: { server } }
    });
  }

  server.requestTimeout = 15_000;
  server.listen(port, host, () => {
    console.log(`PuzzleMaster ${production ? 'production' : 'development'} server listening on http://${host}:${port}`);
    console.log('Admin API accepts requests only from loopback clients.');
  });

  const shutdown = async () => {
    server.close();
    if (vite) await vite.close();
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

main().catch(error => {
  console.error('Unable to start PuzzleMaster server:', error);
  process.exitCode = 1;
});
