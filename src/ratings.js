export function isRateable(entry) {
  return entry.type === 'oferta' && ['comercio', 'servicos'].includes(entry.category);
}

export function demoSummary(entry, rating) {
  const count = entry.demoRating?.count || 0;
  const total = entry.demoRating?.total || 0;
  return { count: count + (rating ? 1 : 0), total: total + (rating || 0) };
}

export function ratingScore({ count, total }) {
  return (total + 15) / (count + 5);
}

export function rankedListings(listings, summaries) {
  return listings.filter(entry => isRateable(entry) && (summaries[entry.id]?.count || 0) > 0)
    .sort((a, b) => ratingScore(summaries[b.id]) - ratingScore(summaries[a.id])
      || summaries[b.id].count - summaries[a.id].count || a.id.localeCompare(b.id));
}
