/* eslint-env node */
// Telegram bot webhook.
//   POST /api/telegram — bot tugmalari bosilganda Telegram shu yerga yuboradi.
//   GET  /api/telegram — webhookni o'rnatadi (bir marta brauzerda ochish kifoya).
import { dbReady, getJson, redis, setJson } from './_lib/db.js';
import { readBody, send, tg, tgConfigured, webhookSecret } from './_lib/http.js';
import { STATUS_LABELS, buildMessage, orderKeyboard } from './_lib/orders.js';

const NEXT = {
  new: ['confirmed', 'cancelled'],
  confirmed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
};

async function handleOrder(cb, number, status) {
  const key = `order:${number}`;
  const order = await getJson(key);
  if (!order) return 'Buyurtma topilmadi';
  if (!(NEXT[order.status] || []).includes(status)) return `Holati allaqachon: ${STATUS_LABELS[order.status]}`;

  order.status = status;
  order.updatedAt = new Date().toISOString();
  const who = [cb.from?.first_name, cb.from?.last_name].filter(Boolean).join(' ');
  order.history = [...(order.history || []), { status, at: order.updatedAt, by: who }];
  await setJson(key, order);

  await tg('editMessageText', {
    chat_id: cb.message.chat.id,
    message_id: cb.message.message_id,
    text: `${buildMessage(order)}\n<i>${who ? `${who} · ` : ''}${new Date().toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent' })}</i>`,
    parse_mode: 'HTML',
    reply_markup: orderKeyboard(number, status),
  });
  return STATUS_LABELS[status];
}

async function handleReview(cb, id, action) {
  const key = `review:${id}`;
  const review = await getJson(key);
  if (!review) return 'Sharh topilmadi';
  if (review.status !== 'pending') return 'Bu sharh allaqachon ko\'rib chiqilgan';

  review.status = action === 'ok' ? 'approved' : 'rejected';
  await setJson(key, review);
  if (review.status === 'approved') {
    const score = Date.now();
    await redis('ZADD', `reviews:p:${review.productId}`, score, id);
    await redis('ZADD', 'reviews:all', score, id);
  }
  await tg('editMessageText', {
    chat_id: cb.message.chat.id,
    message_id: cb.message.message_id,
    text: `${cb.message.text}\n\n${review.status === 'approved' ? '✅ Saytda va ilovada chiqarildi' : '🗑 O\'chirildi'}`,
  });
  return review.status === 'approved' ? 'Chiqarildi' : 'O\'chirildi';
}

export default async function handler(req, res) {
  if (!tgConfigured()) return send(res, 500, { error: 'Telegram is not configured' });

  if (req.method === 'GET') {
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    try {
      await tg('setWebhook', {
        url: `https://${host}/api/telegram`,
        secret_token: webhookSecret(),
        allowed_updates: ['callback_query'],
      });
      return send(res, 200, { ok: true, webhook: `https://${host}/api/telegram`, database: dbReady() });
    } catch (e) {
      return send(res, 502, { error: e.message });
    }
  }

  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  if (req.headers['x-telegram-bot-api-secret-token'] !== webhookSecret()) return send(res, 401, { error: 'Unauthorized' });

  let update;
  try {
    update = await readBody(req);
  } catch {
    return send(res, 200, { ok: true });
  }
  const cb = update.callback_query;
  if (!cb?.data || !cb.message) return send(res, 200, { ok: true });

  let answer = '';
  try {
    // Faqat buyurtmalar guruhi/chatidagi tugmalar qabul qilinadi
    if (String(cb.message.chat.id) !== String(process.env.TELEGRAM_CHAT_ID)) {
      answer = 'Ruxsat yo\'q';
    } else if (!dbReady()) {
      answer = 'Baza ulanmagan';
    } else {
      const [kind, id, value] = cb.data.split(':');
      if (kind === 'o') answer = await handleOrder(cb, id, value);
      else if (kind === 'r') answer = await handleReview(cb, id, value);
    }
  } catch (e) {
    console.error('Webhook error:', e);
    answer = 'Xatolik yuz berdi';
  }
  try {
    await tg('answerCallbackQuery', { callback_query_id: cb.id, text: answer });
  } catch {
    /* ignore */
  }
  return send(res, 200, { ok: true });
}
