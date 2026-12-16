const fuelItems = new Set(['diesel csp', 'diesel main store', 'petrol (litter)']);

export function requiresMaterialPurpose(formClass: unknown, itemName: unknown): boolean {
  return formClass === 'consumable' && typeof itemName === 'string' &&
    fuelItems.has(itemName.trim().toLowerCase().replace(/\s+/g, ' '));
}
