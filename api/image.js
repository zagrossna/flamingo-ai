// Vercel serverless function: makes images with Cloudflare Workers AI (FLUX.1 schnell)
// so the API token stays on the server.
//   GET /api/image?prompt=...&seed=123&model=fast|hq
// Needs CF_ACCOUNT_ID and CF_API_TOKEN (a token with Workers AI permission) in
// Vercel → Project → Settings → Environment Variables.
// FLUX.1 schnell makes 1024×1024 JPEGs; `seed` only keeps each URL unique, so the
// CDN can cache every image under its own address (the archive reloads it from there).

const STEPS = { fast: 4, hq: 8 }; // 8 is the model's maximum and the sharpest

const run = (id, token, model, body) => fetch(`https://api.cloudflare.com/client/v4/accounts/${id}/ai/run/${model}`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

// FLUX only understands English: Persian (or any Arabic-script) prompts are translated
// first. Gemini (the chat's key) translates when it is set up, because Cloudflare's m2m100
// gets common words wrong (it turned «روباه», fox, into "dwarf"); m2m100 is the fallback.
// Latin-script styles appended by the UI (", cinematic, ...") are kept as they are.
// If every translation fails, the original is used.
const NON_LATIN = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

async function geminiTranslate(text) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    signal: AbortSignal.timeout(12000),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: 'You translate image-generation prompts from Persian into English. Translate faithfully: keep every subject, animal, object, color, place, light and mood exactly as written, add nothing and drop nothing. Reply with the English prompt only, on one line, with no quotes or notes.' }] },
      contents: [{ role: 'user', parts: [{ text }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 400 },
    }),
  });
  if (!r.ok) throw new Error(`gemini ${r.status}`);
  const j = await r.json();
  const c = j.candidates?.[0];
  const out = (c?.content?.parts || []).map((p) => (p.thought ? '' : p.text || '')).join('').trim();
  // usable only if finished, not empty and in Latin script
  return c?.finishReason === 'STOP' && out && !NON_LATIN.test(out) ? out.replace(/^["“]|["”]$/g, '').trim() : null;
}

async function toEnglish(id, token, prompt) {
  if (!NON_LATIN.test(prompt)) return prompt;
  const cut = prompt.search(/,\s*[A-Za-z]/);
  const head = cut > 0 ? prompt.slice(0, cut) : prompt;
  const tail = cut > 0 ? prompt.slice(cut) : '';
  try {
    const out = await geminiTranslate(head);
    if (out) return out + tail;
  } catch (e) {
    console.error('gemini translate failed, using m2m100', e.message);
  }
  try {
    const r = await run(id, token, '@cf/meta/m2m100-1.2b', { text: head, source_lang: 'fa', target_lang: 'en' });
    const j = await r.json();
    const out = j && j.result && j.result.translated_text;
    return out ? out.trim() + tail : prompt;
  } catch {
    return prompt;
  }
}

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
    const english = (await toEnglish(id, token, prompt)).slice(0, 2048);
    // Cloudflare occasionally answers "capacity exceeded" or a 5xx for a moment: try up to 3 times
    let r, b64, detail;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) await new Promise((ok) => setTimeout(ok, 700 * attempt));
      r = await run(id, token, '@cf/black-forest-labs/flux-1-schnell', { prompt: english, steps });
      const j = await r.json().catch(() => null);
      b64 = j && j.result && j.result.image;
      if (r.ok && b64) break;
      detail = j && j.errors;
      if (r.status === 400 || r.status === 401 || r.status === 403) break; // retrying won't help
    }
    if (!r.ok || !b64) {
      console.error('flux failed', r.status, JSON.stringify(detail || '').slice(0, 300));
      const busy = r.status === 429;
      return json(res, busy ? 429 : 502, { error: busy ? 'busy' : 'upstream_error', status: r.status });
    }
    return send(res, 200, Buffer.from(b64, 'base64'), {
      'Content-Type': 'image/jpeg',
      'X-Prompt': encodeURIComponent(english).slice(0, 1500), // what the model actually saw
      // browser and Vercel's CDN keep each image, so reopening it never regenerates it
      'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
    });
  } catch (e) {
    console.error('image handler failed', e);
    return json(res, 502, { error: 'fetch_failed' });
  }
}
