/** Formats stored account type values for display without changing their database values. */
export function formatAccountType(accountType: string): string {
  const normalizedType = accountType.trim().toLowerCase().replace(/[\s_-]+/g, '');
  const knownTypes: Record<string, string> = {
    brand: 'Brand Account',
    individual: 'Personal Account',
    dependent: 'Dependent Account',
    subbrand: 'Sub-brand Account',
    branch: 'Branch Account',
  };

  return knownTypes[normalizedType] ?? accountType
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
