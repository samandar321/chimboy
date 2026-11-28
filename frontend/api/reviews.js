/* eslint-env node */
// GET  /api/reviews?productId=11  — tasdiqlangan sharhlar
// POST /api/reviews {productId, name, rating, comment, source}
//   Sharh moderatsiyaga tushadi: botga "Chiqarish / O'chirish" tugmalari bilan yuboriladi.
import { dbReady, pipeline, rateLimited, redis, setJson } from './_lib/db.js';
import { esc, readBody, send, tg, tgConfigured } from './_lib/http.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  if (!dbReady()) return send(res, 503, { error: 'Database is not configured' });

  if (req.method === 'GET') {
    const url = new URL(req.url, 'http://x');
    const productId = Number(url.searchParams.get('productId'));
    const key = productId ? `reviews:p:${productId}` : 'reviews:all';
    const ids = await redis('ZREVRANGE', key, 0, 99);
    const rows = await pipeline(ids.map((id) => ['GET', `review:${id}`]));
    const reviews = rows
      .map((raw) => (raw ? JSON.parse(raw) : null))
      .filter((r) => r && r.status === 'approved')
      .map(({ id, productId: p, name, rating, comment, date }) => ({ id, productId: p, name, rating, comment, date }));
    return send(res, 200, { reviews });
  }

  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  if (!tgConfigured()) return send(res, 500, { error: 'Telegram is not configured' });

  let b;
  try {
    b = await readBody(req);
  } catch {
    return send(res, 400, { error: 'Invalid JSON' });
  }
  const productId = Number(b.productId);
  const rating = Math.round(Number(b.rating));
  const name = String(b.name || '').trim().slice(0, 40);
  const comment = String(b.comment || '').trim().slice(0, 400);
  if (!productId || !(rating >= 1 && rating <= 5) || !name || !comment) {
    return send(res, 400, { error: 'Invalid review' });
  }
  if (await rateLimited(req, 'review', 10)) return send(res, 429, { error: 'Too many reviews' });

  const id = String(await redis('INCR', 'review:seq'));
  const review = {
    id,
    productId,
    name,
    rating,
    comment,
    date: new Date().toISOString().slice(0, 10),
    status: 'pending',
    source: b.source === 'app' ? 'app' : 'web',
    productName: String(b.productName || '').slice(0, 80),
  };
  await setJson(`review:${id}`, review);

  try {
    await tg('sendMessage', {
      chat_id: process.env.TELEGRAM_CHAT_ID,
      parse_mode: 'HTML',
      text: [
        `💬 <b>Yangi sharh</b> (${review.source === 'app' ? 'Mobil ilova' : 'Sayt'})`,
        `🛍 ${esc(review.productName || `Mahsulot #${productId}`)}`,
        `${'⭐'.repeat(rating)}  —  ${esc(name)}`,
        '',
        esc(comment),
      ].join('\n'),
      reply_markup: {
        inline_keyboard: [[
          { text: '✅ Chiqarish', callback_data: `r:${id}:ok` },
          { text: '🗑 O\'chirish', callback_data: `r:${id}:no` },
        ]],
      },
    });
  } catch (e) {
    console.error('Review notify failed:', e);
  }
  return send(res, 200, { ok: true, status: 'pending' });
}
