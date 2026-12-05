// Vercel serverless function: proxies image generation so the API key stays on the server.
//   GET /api/image?prompt=...&w=1024&h=1024&seed=1&model=fast
//   GET /api/image?status=1   -> { keyed: boolean }
// Main engine: Cloudflare Workers AI (FLUX.1 schnell, fast, free daily allowance).
// Set CF_ACCOUNT_ID and CF_API_TOKEN (a token with Workers AI permission) in Vercel.
// It only makes square 1024px images, so other ratios go to Pollinations first.
// Pollinations is also the fallback whenever Cloudflare is missing or fails.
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

// FLUX.1 schnell on Workers AI: 4 steps is fast, 8 (the max) is the sharpest
const CF_STEPS = { fast: 4, flux: 8 };
async function cloudflare(prompt, steps) {
  const id = process.env.CF_ACCOUNT_ID, token = process.env.CF_API_TOKEN;
  if (!id || !token) return null;
  try {
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${id}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: prompt.slice(0, 2048), steps }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    const b64 = j && j.result && j.result.image;
    return b64 ? { buf: Buffer.from(b64, 'base64'), type: 'image/jpeg' } : null;
  } catch {
    return null;
  }
}
const sendImage = (res, img, engine) => send(res, 200, img.buf, {
  'Content-Type': img.type,
  'Cache-Control': 'public, max-age=31536000, immutable',
  'X-Engine': engine,
});

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const q = url.searchParams;
  const key = process.env.POLLINATIONS_KEY;

  const cfReady = Boolean(process.env.CF_ACCOUNT_ID && process.env.CF_API_TOKEN);
  if (q.get('status')) return json(res, 200, { keyed: Boolean(key) || cfReady, cloudflare: cfReady });

  const prompt = (q.get('prompt') || '').trim().slice(0, 1500);
  if (!prompt) return json(res, 400, { error: 'prompt is required' });
  const width = clampInt(q.get('w'), 256, 2048, 1024);
  const height = clampInt(q.get('h'), 256, 2048, 1024);
  const seed = clampInt(q.get('seed'), 0, 2147483647, 0);
  const modelId = MODELS[q.get('model')] ? q.get('model') : 'fast';
  const model = MODELS[modelId];

  // square: Cloudflare first (fast); if it is missing or fails, fall through to Pollinations
  const square = width === height;
  if (square) {
    const img = await cloudflare(prompt, CF_STEPS[modelId]);
    if (img) return sendImage(res, img, 'cloudflare');
  }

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
      // other ratios: if Pollinations is busy, a square Cloudflare image beats an error
      if (!square) {
        const img = await cloudflare(prompt, CF_STEPS[modelId]);
        if (img) return sendImage(res, img, 'cloudflare');
      }
      const busy = r.status === 429 || r.status === 402 || r.status === 503;
      return json(res, busy ? 429 : 502, { error: busy ? 'busy' : 'upstream_error', status: r.status });
    }
    return sendImage(res, { buf: Buffer.from(await r.arrayBuffer()), type }, 'pollinations');
  } catch (e) {
    if (!square) {
      const img = await cloudflare(prompt, CF_STEPS[modelId]);
      if (img) return sendImage(res, img, 'cloudflare');
    }
    return json(res, 502, { error: 'fetch_failed' });
  }
}
