/* eslint-env node */
// GET /api/orders?numbers=CH-2026-123456,CH-2026-654321
// Buyurtmalar holatini qaytaradi. Shaxsiy ma'lumot (ism, telefon, manzil) qaytarilmaydi.
import { dbReady, pipeline } from './_lib/db.js';
import { send } from './_lib/http.js';

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
  if (!dbReady()) return send(res, 503, { error: 'Database is not configured' });

  const url = new URL(req.url, 'http://x');
  const numbers = (url.searchParams.get('numbers') || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[A-Z0-9-]{4,40}$/i.test(s))
    .slice(0, 50);

  const rows = await pipeline(numbers.map((n) => ['GET', `order:${n}`]));
  const orders = rows
    .map((raw) => (raw ? JSON.parse(raw) : null))
    .filter(Boolean)
    .map((o) => ({ number: o.orderNumber, status: o.status, updatedAt: o.updatedAt }));
  return send(res, 200, { orders });
}
