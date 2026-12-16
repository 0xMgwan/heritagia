// Long-stay pricing, shared by the site (calculator, booking) and the server (which charges it).
// Change the tiers here and both sides follow.
export const DISCOUNTS = [
  { min: 3, pct: 5, label: '3+ nights' },
  { min: 7, pct: 10, label: '1 week+' },
  { min: 14, pct: 15, label: '2 weeks+' },
]
/** Longest stay bookable online; longer stays ask the guest to contact the host for a monthly rate. */
export const MAX_ONLINE_NIGHTS = 29

export const tierFor = nights => [...DISCOUNTS].reverse().find(t => nights >= t.min) || null

/** Price for `nights` at a base nightly rate. Discounted nightly rates are rounded to the nearest TZS 100. */
export function quote(priceTzs, nights, priceUsd = 0) {
  const tier = tierFor(nights)
  const pct = tier?.pct ?? 0
  const nightly = pct ? Math.round(priceTzs * (100 - pct) / 100 / 100) * 100 : priceTzs
  const total = nightly * nights
  const full = priceTzs * nights
  return {
    nights, pct, tier, nightly, total, full, save: full - total,
    nightlyUsd: Math.round(priceUsd * (100 - pct) / 100), totalUsd: Math.round(priceUsd * (100 - pct) / 100 * nights),
    online: nights <= MAX_ONLINE_NIGHTS,
  }
}
