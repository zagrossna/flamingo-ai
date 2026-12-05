// Vercel serverless function: makes images with Cloudflare Workers AI (FLUX.1 schnell)
// so the API token stays on the server.
//   GET /api/image?prompt=...&seed=123&model=fast|hq
// Needs CF_ACCOUNT_ID and CF_API_TOKEN (a token with Workers AI permission) in
// Vercel → Project → Settings → Environment Variables.
// FLUX.1 schnell makes 1024×1024 JPEGs; `seed` only keeps each URL unique, so the
// CDN can cache every image under its own address (the archive reloads it from there).

const STEPS = { fast: 4, hq: 8 }; // 8 is the model's maximum and the sharpest

function send(res, status, body, headers = {}) {
  res.statusCode = status;
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(body);
}
const json = (res, status, obj) => send(res, status, JSON.stringify(obj), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });

export default async function handler(req, res) {
  const q = new URL(req.url, 'http://localhost').searchParams;
  const id = process.env.CF_ACCOUNT_ID;
  const token = process.env.CF_API_TOKEN;
  if (!id || !token) return json(res, 503, { error: 'not_configured' });

  const prompt = (q.get('prompt') || '').trim().slice(0, 2048);
  if (!prompt) return json(res, 400, { error: 'prompt is required' });
  const steps = STEPS[q.get('model')] || STEPS.fast;

  try {
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${id}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, steps }),
    });
    const j = await r.json().catch(() => null);
    const b64 = j && j.result && j.result.image;
    if (!r.ok || !b64) {
      const busy = r.status === 429;
      return json(res, busy ? 429 : 502, { error: busy ? 'busy' : 'upstream_error', status: r.status });
    }
    return send(res, 200, Buffer.from(b64, 'base64'), {
      'Content-Type': 'image/jpeg',
      // browser and Vercel's CDN keep each image, so reopening it never regenerates it
      'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
    });
  } catch {
    return json(res, 502, { error: 'fetch_failed' });
  }
}
