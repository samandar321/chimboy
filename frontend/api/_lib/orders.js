/* eslint-env node */
import { esc, money } from './http.js';

const PAYMENT_LABELS = {
  cash: 'Naqd (yetkazib berishda)',
  card: 'Uzcard / Humo',
  payme: 'Payme',
  click: 'Click',
};

const TIME_LABELS = {
  morning: '9:00 - 12:00',
  afternoon: '12:00 - 17:00',
  evening: '17:00 - 21:00',
};

// Buyurtma holatlari (sayt ham, ilova ham shu nomlarni ishlatadi)
export const STATUSES = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'];

export const STATUS_LABELS = {
  new: '🆕 Yangi',
  confirmed: '✅ Tasdiqlandi',
  shipped: '🚚 Yo\'lda',
  delivered: '📦 Yetkazildi',
  cancelled: '❌ Bekor qilindi',
};

export function buildMessage(o) {
  const d = o.delivery || {};
  const items = Array.isArray(o.items) ? o.items.slice(0, 50) : [];
  const lines = [
    `🛒 <b>Yangi buyurtma #${esc(o.orderNumber)}</b>`,
    o.source ? `📲 Manba: ${esc(o.source === 'app' ? 'Mobil ilova' : 'Sayt')}` : null,
    '',
    `👤 ${esc(d.firstName)} ${esc(d.lastName)}`,
    `📞 +998 ${esc(d.phone)}`,
    `📍 ${esc(d.city)}, ${esc(d.address)}`,
    `🕒 ${esc(TIME_LABELS[d.timeSlot] || d.timeSlot)}`,
    `💳 ${esc(PAYMENT_LABELS[o.payment] || o.payment)}`,
    '',
    ...items.map((i) => `• ${esc(i.name)} × ${Number(i.quantity) || 0} — ${money(i.price * i.quantity)}`),
    '',
    `Mahsulotlar: ${money(o.subtotal)}`,
    `Yetkazib berish: ${Number(o.deliveryFee) === 0 ? 'bepul' : money(o.deliveryFee)}`,
  ].filter((l) => l !== null);
  if (Number(o.discount) > 0) lines.push(`Chegirma: −${money(o.discount)}`);
  lines.push(`💰 <b>Jami: ${money(o.total)}</b>`);
  if (o.status) lines.push('', `Holati: <b>${STATUS_LABELS[o.status] || o.status}</b>`);
  return lines.join('\n');
}

/** Buyurtma ostidagi tugmalar — joriy holatga qarab keyingi qadamlar. */
export function orderKeyboard(number, status) {
  const b = (text, s) => ({ text, callback_data: `o:${number}:${s}` });
  const rows = {
    new: [[b('✅ Tasdiqlash', 'confirmed'), b('❌ Bekor qilish', 'cancelled')]],
    confirmed: [[b('🚚 Yo\'lga chiqdi', 'shipped'), b('❌ Bekor qilish', 'cancelled')]],
    shipped: [[b('📦 Yetkazildi', 'delivered')]],
  }[status];
  return { inline_keyboard: rows || [] };
}
