// Buyurtmalar: /api/order (bazaga yozadi + Telegram bot), /api/orders (holatlar).
// Sayt va mobil ilova bitta server va bitta botdan foydalanadi.
const HISTORY_KEY = 'chimboy_orders';

export const createOrder = async (order) => {
  const res = await fetch('/api/order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...order, source: 'web' }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return res.json(); // { ok, orderNumber, status }
};

// Shu brauzerda berilgan buyurtmalar ro'yxati (shaxsiy ma'lumotsiz)
export const getOrderHistory = () => {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch {
    return [];
  }
};

export const saveOrderToHistory = (entry) => {
  const list = [entry, ...getOrderHistory().filter((o) => o.id !== entry.id)].slice(0, 50);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
};

// Server holatlari → profil sahifasidagi belgilar
const STATUS_MAP = { new: 'processing', confirmed: 'processing', shipped: 'shipped', delivered: 'delivered', cancelled: 'cancelled' };

export const getOrderStatuses = async (numbers) => {
  if (!numbers.length) return {};
  try {
    const res = await fetch(`/api/orders?numbers=${encodeURIComponent(numbers.join(','))}`);
    if (!res.ok) return {};
    const { orders } = await res.json();
    return Object.fromEntries(orders.map((o) => [o.number, STATUS_MAP[o.status] || 'processing']));
  } catch {
    return {};
  }
};
