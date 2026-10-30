import type { ProductVariant } from './storefront.models';

export function selectableVariants(rows: unknown, productId: string, businessId: string, locationId: string): ProductVariant[] {
  if (!Array.isArray(rows)) throw new Error('Invalid variant response.');
  return rows.filter(v => v && v.productId === productId && v.businessId === businessId &&
    (v.businessLocationId === locationId || v.businessLocationId === '00000000-0000-0000-0000-000000000000') &&
    v.published === true && v.deleted === false && typeof v.id === 'string' &&
    typeof v.variantName === 'string' && v.variantName.trim() &&
    v.variantName.trim().toLowerCase() !== 'default variant' &&
    typeof v.price === 'number' && Number.isFinite(v.price) && v.price >= 0
  ).map(v => ({ id: v.id, productId: v.productId, variantName: v.variantName.trim(), price: v.price }));
}
