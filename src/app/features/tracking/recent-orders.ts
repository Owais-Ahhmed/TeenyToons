export interface RecentOrder { orderNumber: string; expiresAt: number; }
export const ORDER_RETENTION_MS = 150 * 60 * 1000;
export const recentOrdersKey = (businessCode: string) => `ecommerce:${businessCode}:recent-orders`;

export function readRecentOrders(code: string, now = Date.now()): RecentOrder[] {
  try {
    const key = recentOrdersKey(code);
    const raw = localStorage.getItem(key);
    const value: unknown = JSON.parse(raw || '[]');
    const orders = Array.isArray(value) ? value.filter((row): row is RecentOrder =>
      !!row && typeof row.orderNumber === 'string' && !!row.orderNumber.trim() &&
      typeof row.expiresAt === 'number' && Number.isFinite(row.expiresAt) &&
      row.expiresAt > now && row.expiresAt <= now + ORDER_RETENTION_MS) : [];
    if (orders.length) {
      const cleaned = JSON.stringify(orders);
      if (cleaned !== raw) localStorage.setItem(key, cleaned);
    } else if (raw !== null) localStorage.removeItem(key);
    return orders;
  } catch { return []; }
}

export function saveRecentOrder(code: string, orderNumber: string, now = Date.now()): void {
  if (!orderNumber.trim()) return;
  try {
    const orders = readRecentOrders(code, now);
    // Re-reading an order must not extend its original retention period.
    if (orders.some(order => order.orderNumber === orderNumber)) return;
    localStorage.setItem(recentOrdersKey(code), JSON.stringify([
      { orderNumber, expiresAt: now + ORDER_RETENTION_MS }, ...orders,
    ]));
  } catch { /* Order success must not depend on optional browser storage. */ }
}
