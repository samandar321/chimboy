// Product data service. Returns Promises with simulated latency so it can be
// swapped for real API calls later without changing component code.
import { delay } from '../utils/helpers';
import { products, categories, reviews } from './mockData';

export const getProducts = async (filters = {}) => {
  await delay(700);
  let result = [...products];

  const { category, categories: cats, minPrice, maxPrice, weights, onSale, search, sort } = filters;

  if (category) result = result.filter((p) => p.category === category);
  if (cats && cats.length) result = result.filter((p) => cats.includes(p.category));
  if (minPrice != null) result = result.filter((p) => p.price >= minPrice);
  if (maxPrice != null) result = result.filter((p) => p.price <= maxPrice);
  if (onSale) result = result.filter((p) => !!p.discount);
  if (weights && weights.length) {
    result = result.filter((p) => weights.some((w) => matchWeight(p.weight, w)));
  }
  if (search) {
    const q = search.toLowerCase();
    result = result.filter(
      (p) =>
        p.name_uz.toLowerCase().includes(q) ||
        p.name_ru.toLowerCase().includes(q) ||
        p.category.includes(q),
    );
  }

  switch (sort) {
    case 'price-low':
      result.sort((a, b) => a.price - b.price);
      break;
    case 'price-high':
      result.sort((a, b) => b.price - a.price);
      break;
    case 'newest':
      result.sort((a, b) => Number(b.isNew) - Number(a.isNew) || b.id - a.id);
      break;
    default:
      result.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
  }

  return result;
};

const matchWeight = (weight, bucket) => {
  switch (bucket) {
    case '100':
      return weight <= 100;
    case '200':
      return weight > 100 && weight <= 200;
    case '300':
      return weight > 200 && weight <= 300;
    case '500':
      return weight > 300 && weight <= 500;
    case '900':
      return weight > 500 && weight <= 900;
    case '1000+':
      return weight >= 1000;
    default:
      return true;
  }
};

export const getProductById = async (id) => {
  await delay(600);
  return products.find((p) => p.id === Number(id)) || null;
};

export const getProductBySlug = async (slug) => {
  await delay(600);
  return products.find((p) => p.slug === slug) || null;
};

export const getFeaturedProducts = async (limit = 8) => {
  await delay(600);
  return products.filter((p) => p.isFeatured).slice(0, limit);
};

export const getRelatedProducts = async (productId, limit = 4) => {
  await delay(500);
  const product = products.find((p) => p.id === Number(productId));
  if (!product) return [];
  // Same-category items first, then fill with other products so the block is never empty.
  const others = products.filter((p) => p.id !== product.id);
  const sameCategory = others.filter((p) => p.category === product.category);
  const rest = others.filter((p) => p.category !== product.category);
  return [...sameCategory, ...rest].slice(0, limit);
};

export const getCategories = async () => {
  await delay(400);
  return categories;
};

// Tasdiqlangan haqiqiy sharhlar (serverdan) + namunaviy sharhlar
export const getReviewsByProduct = async (productId) => {
  const local = reviews.filter((r) => r.productId === Number(productId));
  try {
    const res = await fetch(`/api/reviews?productId=${Number(productId)}`);
    if (!res.ok) return local;
    const data = await res.json();
    const remote = data.reviews.map((r) => ({
      id: `s${r.id}`,
      productId: r.productId,
      userName: r.name,
      rating: r.rating,
      comment: r.comment,
      date: r.date,
    }));
    return [...remote, ...local];
  } catch {
    return local;
  }
};

// Sharh moderatsiyaga yuboriladi (Telegram botda tasdiqlanadi)
export const submitReview = async ({ productId, productName, name, rating, comment }) => {
  const res = await fetch('/api/reviews', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId, productName, name, rating, comment, source: 'web' }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};

export const getProductsByIds = async (ids = []) => {
  await delay(400);
  return products.filter((p) => ids.includes(p.id));
};
