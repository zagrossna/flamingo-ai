// Vercel serverless function: proxies image generation so the API key stays on the server.
//   GET /api/image?prompt=...&w=1024&h=1024&seed=1&model=fast
//   GET /api/image?status=1   -> { keyed: boolean }
// Set POLLINATIONS_KEY (an sk_ secret key from https://enter.pollinations.ai/keys)
// in Vercel → Project → Settings → Environment Variables. Without it the
// anonymous (rate-limited) endpoint is used.

const MODELS = {
  fast: { keyed: 'tongyi-mai/z-image-turbo', anon: 'turbo' },
  flux: { keyed: 'black-forest-labs/flux.1-schnell', anon: 'flux' },
};

function send(res, status, body, headers = {}) {
  res.statusCode = status;
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(body);
}
const json = (res, status, obj) => send(res, status, JSON.stringify(obj), { 'Content-Type': 'application/json' });
const clampInt = (v, min, max, d) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d;
};

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const q = url.searchParams;
  const key = process.env.POLLINATIONS_KEY;

  if (q.get('status')) return json(res, 200, { keyed: Boolean(key) });

  const prompt = (q.get('prompt') || '').trim().slice(0, 1500);
  if (!prompt) return json(res, 400, { error: 'prompt is required' });
  const width = clampInt(q.get('w'), 256, 2048, 1024);
  const height = clampInt(q.get('h'), 256, 2048, 1024);
  const seed = clampInt(q.get('seed'), 0, 2147483647, 0);
  const model = MODELS[q.get('model')] || MODELS.fast;

  const params = new URLSearchParams({ width, height, seed });
  let upstream;
  const headers = {};
  if (key) {
    params.set('model', model.keyed);
    upstream = `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?${params}`;
    headers.Authorization = `Bearer ${key}`;
  } else {
    params.set('model', model.anon);
    params.set('nologo', 'true');
    params.set('referrer', 'flamingo-ai');
    upstream = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?${params}`;
  }

  try {
    const r = await fetch(upstream, { headers });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !type.startsWith('image/')) {
      const busy = r.status === 429 || r.status === 402 || r.status === 503;
      return json(res, busy ? 429 : 502, { error: busy ? 'busy' : 'upstream_error', status: r.status });
    }
    const buf = Buffer.from(await r.arrayBuffer());
    return send(res, 200, buf, {
      'Content-Type': type,
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
  } catch (e) {
    return json(res, 502, { error: 'fetch_failed' });
  }
}
