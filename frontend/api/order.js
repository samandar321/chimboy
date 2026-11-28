/* eslint-env node */
// POST /api/order — sayt va mobil ilova buyurtmalari shu yerga keladi.
// Buyurtma bazaga yoziladi va Telegram botga holat tugmalari bilan yuboriladi.
// Baza ulanmagan bo'lsa ham ishlaydi (faqat botga xabar, tugmasiz).
// Env: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, KV_REST_API_URL, KV_REST_API_TOKEN
import { dbReady, redis, setJson } from './_lib/db.js';
import { readBody, send, tg, tgConfigured } from './_lib/http.js';
import { buildMessage, orderKeyboard } from './_lib/orders.js';

export { buildMessage };

const randomNumber = () => `CH-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  if (!tgConfigured()) return send(res, 500, { error: 'Telegram is not configured' });

  let order;
  try {
    order = await readBody(req);
  } catch {
    return send(res, 400, { error: 'Invalid JSON' });
  }
  if (!order?.orderNumber || !order?.delivery?.phone || !Array.isArray(order.items) || !order.items.length) {
    return send(res, 400, { error: 'Invalid order' });
  }

  const useDb = dbReady();
  try {
    if (useDb) {
      // Raqam band bo'lsa — yangisini beramiz (bir xil raqamli ikki buyurtma bo'lmasin)
      let number = String(order.orderNumber).slice(0, 40);
      for (let i = 0; i < 5; i++) {
        if (await redis('SET', `ordlock:${number}`, '1', 'NX')) break;
        number = randomNumber();
      }
      order.orderNumber = number;
      order.status = 'new';
      order.createdAt = new Date().toISOString();
      order.updatedAt = order.createdAt;
    }

    const msg = await tg('sendMessage', {
      chat_id: process.env.TELEGRAM_CHAT_ID,
      text: buildMessage(order),
      parse_mode: 'HTML',
      ...(useDb ? { reply_markup: orderKeyboard(order.orderNumber, 'new') } : {}),
    });

    if (useDb) {
      order.tgMessageId = msg.message_id;
      await setJson(`order:${order.orderNumber}`, order);
      await redis('ZADD', 'orders', Date.now(), order.orderNumber);
    }
    return send(res, 200, { ok: true, orderNumber: order.orderNumber, status: order.status || 'new' });
  } catch (e) {
    console.error('Order failed:', e);
    return send(res, 502, { error: 'Order could not be delivered' });
  }
}
