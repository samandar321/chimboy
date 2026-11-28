/* eslint-env node */
// Upstash Redis (REST) — Vercel → Storage → "Upstash for Redis" orqali ulanadi.
// Vercel o'zi KV_REST_API_URL / KV_REST_API_TOKEN (yoki UPSTASH_REDIS_REST_*) o'rnatadi.
// Fayl nomi "_" bilan boshlangani uchun Vercel uni alohida API qilib ochmaydi.

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const dbReady = () => Boolean(URL_ && TOKEN);

// Baza boshqa loyiha (maktab-22) bilan umumiy — barcha kalitlar "chimboy:" bilan boshlanadi.
const PREFIX = 'chimboy:';
const withPrefix = ([c, key, ...rest]) => (key === undefined ? [c] : [c, `${PREFIX}${key}`, ...rest]);

/** Bitta buyruq: await redis('SET', 'key', 'value') */
export async function redis(...cmd) {
  const res = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(withPrefix(cmd).map(String)),
  });
  const data = await res.json();
  if (data.error) throw new Error(`Redis: ${data.error}`);
  return data.result;
}

/** Bir nechta buyruq bitta so'rovda: await pipeline([['GET','a'],['GET','b']]) */
export async function pipeline(cmds) {
  if (!cmds.length) return [];
  const res = await fetch(`${URL_}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds.map((c) => withPrefix(c).map(String))),
  });
  const data = await res.json();
  return data.map((r) => r.result);
}

export const getJson = async (key) => {
  const v = await redis('GET', key);
  return v ? JSON.parse(v) : null;
};

export const setJson = (key, value) => redis('SET', key, JSON.stringify(value));

/** IP bo'yicha oddiy cheklov: soatiga `limit` tadan ko'p emas. */
export async function rateLimited(req, bucket, limit) {
  const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  const key = `rl:${bucket}:${ip}`;
  const n = await redis('INCR', key);
  if (n === 1) await redis('EXPIRE', key, 3600);
  return n > limit;
}
