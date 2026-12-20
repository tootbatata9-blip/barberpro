/**
 * Formats a number with the salon's configured currency suffix.
 * Always use this instead of hardcoding a currency symbol like '€',
 * so the displayed currency stays in sync with Settings > devise.
 */
export function formatMoney(amount: number, devise: string): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const formatted = safeAmount.toLocaleString('fr-FR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${formatted} ${devise}`;
}
