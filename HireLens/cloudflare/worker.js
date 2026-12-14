/**
 * HireLens API edge proxy + CDN cache (Cloudflare Workers, free plan).
 *
 *   Browser (Vercel site) --> https://hirelens-api.<you>.workers.dev  --> Railway backend
 *
 * - Public job listings (GET /api/jobs, /api/jobs/:slug, /api/meta) are cached at Cloudflare's
 *   edge for CACHE_SECONDS, so the job board loads fast worldwide and the backend gets fewer hits.
 * - Everything else (logins, uploads, HR routes, chatbot, webhooks) is passed straight through.
 * - The visitor's real IP is forwarded with a shared EDGE_SECRET so backend rate limits still work.
 *
 * Settings -> Variables (in the Cloudflare dashboard):
 *   BACKEND_ORIGIN  = https://your-backend.up.railway.app   (no trailing slash)
 *   CACHE_SECONDS   = 60
 *   EDGE_SECRET     = same value as EDGE_SECRET on the backend   (type: Secret)
 */
const CACHEABLE = [/^\/api\/jobs\/?$/, /^\/api\/jobs\/[^/]+\/?$/, /^\/api\/meta\/?$/];

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!env.BACKEND_ORIGIN) return new Response('BACKEND_ORIGIN is not configured', { status: 500 });

    const target = new URL(url.pathname + url.search, env.BACKEND_ORIGIN);
    const headers = new Headers(request.headers);
    headers.delete('host');
    headers.set('x-real-client-ip', request.headers.get('CF-Connecting-IP') || '');
    if (env.EDGE_SECRET) headers.set('x-edge-secret', env.EDGE_SECRET);

    const cacheable =
      request.method === 'GET' &&
      !request.headers.has('authorization') &&
      CACHEABLE.some((re) => re.test(url.pathname)) &&
      !url.pathname.startsWith('/api/jobs/manage');

    // Cache key includes the browser Origin so CORS headers always match the requesting site.
    const cacheKey = new Request(`${url.origin}${url.pathname}${url.search}${url.search ? '&' : '?'}__origin=${encodeURIComponent(request.headers.get('Origin') || '')}`);
    const cache = caches.default;

    if (cacheable) {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const res = new Response(hit.body, hit);
        res.headers.set('x-edge-cache', 'HIT');
        return res;
      }
    }

    const upstream = await fetch(target.toString(), {
      method: request.method,
      headers,
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
      redirect: 'manual',
    });

    const res = new Response(upstream.body, upstream);
    res.headers.set('x-edge-cache', cacheable ? 'MISS' : 'BYPASS');

    if (cacheable && upstream.status === 200) {
      const ttl = Number(env.CACHE_SECONDS || 60);
      const toCache = res.clone();
      const cached = new Response(toCache.body, toCache);
      cached.headers.set('Cache-Control', `public, max-age=${ttl}`);
      ctx.waitUntil(cache.put(cacheKey, cached));
    }
    return res;
  },
};
