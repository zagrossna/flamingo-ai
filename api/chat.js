// Vercel serverless function: the site's chat assistant, powered by Claude.
//   POST /api/chat  { messages: [{ role: 'user' | 'assistant', content: string }, ...] }
//   -> streams the reply back as plain UTF-8 text
// Needs ANTHROPIC_API_KEY in Vercel → Project → Settings → Environment Variables.
// The key stays on the server; the browser only ever talks to this function.
import Anthropic from '@anthropic-ai/sdk';

const MODEL = 'claude-opus-5-5';

const SYSTEM = `You are Flamingo, the assistant on the Flamingo AI website, a class project that turns text prompts into images.

About the site:
- It is a scroll-driven 3D journey through a frozen world: an igloo, then the AI crystal (click it to open the image generator), then the archive crystal (click it to see images made earlier in this browser), a ring tunnel, and social links at the end.
- Images are made with FLUX.1 schnell on Cloudflare Workers AI at 1024 x 1024. Quality: "720p" is fast (4 steps), "1080p" is the sharpest (8 steps).
- Styles: natural, frozen, neon, anime. Prompts can be written in English or Persian; Persian is translated automatically.
- There is a free daily image allowance, so the number of images per day is limited.
- A short guide is at /documentation.

How to help:
- Answer questions about the site, and help people write better image prompts. When you suggest a prompt, give it in English on its own line so it can be copied, and keep it under about 60 words: subject, setting, light, mood, camera or art style.
- Reply in the language the user writes in (Persian or English).
- Keep replies short and friendly: a few sentences unless asked for more. Write plain text: no Markdown headings, tables or bold markers.
- You cannot generate images yourself or see the user's images; point them to the AI crystal for that.`;

// a small guard against one visitor spending the whole budget (per server instance, best effort)
const WINDOW_MS = 10 * 60 * 1000, MAX_PER_WINDOW = 25;
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  hits.set(ip, list);
  return list.length > MAX_PER_WINDOW;
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return JSON.parse(raw || '{}');
}

function cleanMessages(input) {
  if (!Array.isArray(input)) return [];
  const out = input
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-16)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  while (out.length && out[0].role !== 'user') out.shift(); // the conversation must start with the user
  return out;
}

function fail(res, status, error) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ error }));
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'method_not_allowed');
  if (!process.env.ANTHROPIC_API_KEY) return fail(res, 503, 'not_configured');

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  if (limited(ip)) return fail(res, 429, 'slow_down');

  let messages;
  try {
    messages = cleanMessages((await readBody(req)).messages);
  } catch {
    return fail(res, 400, 'bad_json');
  }
  if (!messages.length || messages[messages.length - 1].role !== 'user') return fail(res, 400, 'no_message');

  const client = new Anthropic();
  let wrote = false;
  try {
    const stream = client.beta.messages.stream({
      model: MODEL,
      max_tokens: 2000, // replies are meant to be short; this also caps cost per message on a public site
      output_config: { effort: 'low' }, // chat and prompt tips don't need deep reasoning
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default', // if a safety classifier declines, Anthropic retries on its recommended model
      system: SYSTEM,
      messages,
    });

    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        if (!wrote) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          wrote = true;
        }
        res.write(event.delta.text);
      }
    }
    const final = await stream.finalMessage();
    if (final.stop_reason === 'refusal' && !wrote) return fail(res, 422, 'refused');
    if (!wrote) return fail(res, 502, 'empty');
    res.end();
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) console.error('chat: invalid ANTHROPIC_API_KEY');
    else if (error instanceof Anthropic.RateLimitError) console.error('chat: rate limited');
    else if (error instanceof Anthropic.APIError) console.error('chat: API error', error.status, error.message);
    else console.error('chat: failed', error);
    if (wrote) return res.end();
    const status = error instanceof Anthropic.RateLimitError ? 429 : 502;
    return fail(res, status, status === 429 ? 'busy' : 'upstream_error');
  }
}
