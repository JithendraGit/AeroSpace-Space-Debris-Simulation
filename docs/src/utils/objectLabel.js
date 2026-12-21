// Display helpers. Real objects show their catalog identity; synthetic ones say so.
export function objectLabel(info) {
  if (!info) return '';
  if (info.real && info.name) return `${info.name} (NORAD ${info.norad})`;
  return `Synthetic object #${info.id}`;
}

export function objectSubtitle(info) {
  if (!info || !info.real) return 'Synthetic placeholder (not a catalogued object)';
  const parts = [];
  if (info.intl) parts.push(`COSPAR ${info.intl}`);
  if (info.owner) parts.push(`Owner ${info.owner}`);
  if (info.launch) parts.push(`Launched ${info.launch}`);
  return parts.join(' · ');
}