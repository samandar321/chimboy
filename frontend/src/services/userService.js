import { delay } from '../utils/helpers';
import { pointsHistory } from './mockData';
import { getOrderHistory, getOrderStatuses } from './orderService';

const MOCK_PASSWORD = 'chimboy123';

export const login = async ({ email, password }) => {
  await delay(700);
  if (password === MOCK_PASSWORD && email) {
    return {
      id: 1,
      name: email.split('@')[0] || 'Foydalanuvchi',
      email,
      phone: '+998 90 123 45 67',
      bonusPoints: 278,
    };
  }
  throw new Error('INVALID_CREDENTIALS');
};

export const register = async ({ firstName, lastName, email, phone }) => {
  await delay(800);
  return {
    id: Date.now(),
    name: `${firstName} ${lastName}`.trim(),
    email,
    phone,
    bonusPoints: 50, // welcome bonus
  };
};

// Haqiqiy buyurtmalar: shu brauzerdagi ro'yxat + serverdagi joriy holati
export const getOrders = async () => {
  const history = getOrderHistory();
  const statuses = await getOrderStatuses(history.map((o) => o.id));
  return history.map((o) => ({ ...o, status: statuses[o.id] || o.status || 'processing' }));
};

export const getPointsHistory = async () => {
  await delay(500);
  return pointsHistory;
};
