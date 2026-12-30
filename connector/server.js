'use strict';

const { createServer } = require('node:http');
const { randomUUID } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const { join, extname } = require('node:path');
const { begin, complete, ConnectorError } = require('./auth.js');
const { graph, readJson, maxBytes } = require('./graph.js');

const content = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json' };

function connector({ clientId, tenant, create, request } = {}) {
  const sessions = new Map();
  const disconnect = id => {
    const session = sessions.get(id);
    if (!session) return;
    sessions.delete(id);
    session.stop.abort(new ConnectorError('Session ended. Reopen Microsoft 365.'));
  };
  const expire = () => {
    for (const [id, session] of sessions) if (session.until <= Date.now()) disconnect(id);
  };
  const timer = setInterval(expire, 60_000).unref();
  const server = createServer(async (req, res) => {
    const { port } = server.address();
    const host = 'localhost:' + port;
    const origin = 'http://' + host;
    const cookie = 'desk365_' + port;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const send = (value, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(value));
    };
    const deny = () => send({ error: 'Open the local Decision Desk address in your browser.' }, 403);
    if (req.headers.host !== host || !/^\/(?!\/)/.test(req.url)) return deny();
    try {
      const url = new URL(req.url, origin);
      if (url.origin !== origin) return deny();
      if (!url.pathname.startsWith('/m365/')) {
        const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
        const type = content[extname(name)];
        if (req.method !== 'GET' || !type || !/^[\w-]+\.\w+$/.test(name)) return send({}, 404);
        let data;
        try { data = await readFile(join(__dirname, '..', 'docs', name)); }
        catch { return send({}, 404); }
        if (name === 'index.html') {
          data = data.toString().replace("connect-src 'none'", "connect-src 'self'")
            .replace('<html lang="en">', '<html lang="en" data-connector="local">');
        }
        res.writeHead(200, { 'Content-Type': type });
        return res.end(data);
      }

      expire();
      const id = req.headers.cookie?.split(/;\s*/).find(c => c.startsWith(cookie + '='))?.slice(cookie.length + 1);
      const session = sessions.get(id);
      const action = url.pathname.slice('/m365/'.length);
      if (action === 'callback' && req.method === 'GET') {
        const pending = session?.pending;
        let success = false;
        if (pending && pending.request.state === url.searchParams.get('state')) {
          delete session.pending;
          try {
            const account = await complete(pending, url.searchParams);
            if (sessions.get(id) === session && session.until > Date.now() && !session.pending && !session.account) {
              session.account = account;
              session.graph = graph(account, request, session);
              success = true;
            }
          } catch { /* Strip the authorization response before returning to the desk. */ }
        }
        res.writeHead(303, { Location: '/?m365=' + (success ? 'ready' : 'failed') + '#today-own' });
        return res.end();
      }
      if (req.method !== 'POST' || req.headers.origin !== origin ||
          req.headers['content-type'] !== 'application/json') return deny();
      const body = await readJson(req, action === 'publish' ? maxBytes + 4096 : 16384);
      if (action === 'status') {
        if (!session) {
          if (sessions.size >= 32) throw new ConnectorError('Too many sessions. Restart the connector.');
          const key = randomUUID();
          sessions.set(key, { until: Date.now() + 3_600_000, stop: new AbortController() });
          res.setHeader('Set-Cookie', cookie + '=' + key + '; HttpOnly; Path=/m365/; SameSite=Lax');
        }
        return send({ clientId, tenant, account: session?.account?.info });
      }
      if (!session) throw new ConnectorError('Session expired. Reopen Microsoft 365 and sign in again.');
      if (action === 'signin' && !session.account) {
        const result = await begin(body, origin, { clientId, tenant }, create);
        session.pending = result.pending;
        return send({ url: result.url });
      }
      if (!session.account || body.connection !== session.account.info.connection) {
        throw new ConnectorError('The connected account changed. Reopen Microsoft 365.');
      }
      if (action === 'disconnect') {
        disconnect(id);
        res.setHeader('Set-Cookie', cookie + '=; HttpOnly; Path=/m365/; SameSite=Lax; Max-Age=0');
        return send({});
      }
      const result = action === 'preview' ? await session.graph.preview(body.source, body.chat) :
        await session.graph.sync(action, body);
      if (sessions.get(id) !== session || session.until <= Date.now()) throw new ConnectorError('Session ended. Reopen Microsoft 365.');
      send(result);
    } catch (error) {
      send({ error: error instanceof ConnectorError ? error.message :
        'Could not finish the request. Check your connection and registration, then try again. Compare before retrying a publish.' }, 400);
    }
  });
  server.on('close', () => {
    clearInterval(timer);
    for (const id of sessions.keys()) disconnect(id);
  });
  return server;
}

if (require.main === module) {
  const { DD_CLIENT_ID: clientId, DD_TENANT_ID: tenant } = process.env;
  const server = connector({ clientId, tenant });
  server.listen(43127, '127.0.0.1', () => console.log('Decision Desk: http://localhost:43127/ · Stop with Ctrl+C'));
}

module.exports = connector;
