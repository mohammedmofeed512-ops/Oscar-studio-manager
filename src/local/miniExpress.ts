// Tiny Express-compatible router so the same API route code runs inside the browser.
type Handler = (req: any, res: any, next: (err?: any) => void) => any;
interface Route { method: string; keys: string[]; re: RegExp; handlers: Handler[] }

function compile(path: string) {
  const keys: string[] = [];
  const re = new RegExp('^' + path.replace(/\/+$/, '').replace(/[.+*?^${}()|[\]\\]/g, '\\$&').replace(/:(\w+)/g, (_m, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  return { keys, re };
}

export function createApp() {
  const routes: Route[] = [];
  const middlewares: Handler[] = [];
  const add = (method: string) => (path: any, ...handlers: Handler[]) => {
    if (typeof path !== 'string') return;
    const flat = handlers.flat().filter((h) => typeof h === 'function');
    routes.push({ method, ...compile(path), handlers: flat });
  };
  const app: any = {
    get: add('GET'), post: add('POST'), put: add('PUT'), delete: add('DELETE'), patch: add('PATCH'),
    use: (...args: any[]) => { const h = args.find((a) => typeof a === 'function'); if (h && typeof args[0] === 'function') middlewares.push(h); },
    listen: () => ({ close() {} }),
  };

  app.handle = async (method: string, url: URL, body: any, headers: Record<string, string>): Promise<Response> => {
    const path = url.pathname.replace(/^.*?(\/api\/)/, '/api/');
    const route = routes.find((r) => r.method === method && r.re.test(path));
    if (!route) return new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
    const m = path.match(route.re)!;
    const params: Record<string, string> = {};
    route.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
    const query: Record<string, string> = {};
    url.searchParams.forEach((v, k) => { query[k] = v; });
    const req = { method, path, url: path + url.search, originalUrl: path + url.search, params, query, body: body ?? {}, headers };

    return new Promise<Response>((resolve) => {
      let status = 200; const outHeaders: Record<string, string> = {}; let done = false;
      const finish = (payload: BodyInit | null, type?: string) => {
        if (done) return; done = true;
        if (type && !outHeaders['Content-Type']) outHeaders['Content-Type'] = type;
        resolve(new Response(payload, { status, headers: outHeaders }));
      };
      const res: any = {
        status(c: number) { status = c; return res; },
        setHeader(k: string, v: string) { outHeaders[k] = String(v); return res; },
        set(k: string, v: string) { outHeaders[k] = String(v); return res; },
        json(o: any) { finish(JSON.stringify(o ?? null), 'application/json'); return res; },
        send(o: any) { finish(typeof o === 'string' || o instanceof Blob ? o : JSON.stringify(o), typeof o === 'string' ? 'text/plain; charset=utf-8' : 'application/json'); return res; },
        end() { finish(null); return res; },
        get headersSent() { return done; },
      };
      const chain = [...middlewares, ...route.handlers];
      let i = 0;
      const next = async (err?: any) => {
        if (err) { status = 500; return finish(JSON.stringify({ error: String(err?.message || err) }), 'application/json'); }
        const h = chain[i++];
        if (!h) return finish(JSON.stringify({ error: 'No response' }), 'application/json');
        try { await h(req, res, next); } catch (e: any) { console.error(e); if (!done) { status = 500; finish(JSON.stringify({ error: e?.message || 'error' }), 'application/json'); } }
      };
      next();
    });
  };
  return app;
}
