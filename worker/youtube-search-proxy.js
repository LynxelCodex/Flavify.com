// Cloudflare Worker: Cached YouTube Search Proxy for Flavify
// Deploy with: wrangler deploy
// Set secret:  wrangler secret put YT_API_KEY
export default {
  async fetch(request, env, ctx) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Content-Type': 'application/json; charset=utf-8'
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

    const url = new URL(request.url);
    const q = (url.searchParams.get('q') || '').trim();
    if (!q) return new Response(JSON.stringify({ items: [] }), { headers: cors });

    const cache = caches.default;
    const cacheKey = new Request(url.toString(), request);
    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    if (!env.YT_API_KEY) {
      return new Response(JSON.stringify({ error: 'Missing YT_API_KEY secret' }), { status: 500, headers: cors });
    }

    const ytUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=16&q=${encodeURIComponent(q)}&key=${encodeURIComponent(env.YT_API_KEY)}`;
    const ytRes = await fetch(ytUrl);
    if (!ytRes.ok) {
      return new Response(JSON.stringify({ error: 'YouTube API error', status: ytRes.status }), { status: 502, headers: cors });
    }
    const data = await ytRes.json();
    const items = (data.items || []).map(it => ({
      vid: it.id?.videoId,
      title: it.snippet?.title,
      artist: it.snippet?.channelTitle || 'YouTube'
    })).filter(x => x.vid && x.title);

    const out = new Response(JSON.stringify({ items }), {
      headers: { ...cors, 'Cache-Control': 'public, max-age=600' }
    });
    ctx.waitUntil(cache.put(cacheKey, out.clone()));
    return out;
  }
};
