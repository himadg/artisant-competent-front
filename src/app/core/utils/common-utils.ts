export enum UserType {
  INDIVIDUAL = 'individual',
  PROFESSIONAL = 'professional',
  SUPPLIER = 'supplier',
}

// --- SIRET ---
export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Même règle que le backend : le nom saisi doit être contenu, en mots entiers, dans l'un des noms
 * officiels du SIRET (aux espaces près). « My family Feu Vert » est refusé pour « Feu Vert ».
 */
export function matchesCompanyName(input: string, officialNames: readonly string[]): boolean {
  const typed = normalizeName(input);
  if (!typed) return false;
  return officialNames.some((name) => {
    const official = normalizeName(name);
    return ` ${official} `.includes(` ${typed} `) || official.replaceAll(' ', '') === typed.replaceAll(' ', '');
  });
}

/** Retire espaces, points, tirets et parenthèses d'un numéro saisi à la main ("06 12 34 56 78" → "0612345678"). */
export function normalizePhone(value: string): string {
  return (value ?? '').replaceAll(/[\s.\-()]/g, '');
}

/** Nom de famille en majuscules, comme à l'ancienne inscription. */
export const formatLastName = (name: string): string => name.trim().toUpperCase();

/** Prénom avec une majuscule à chaque partie ("jean-luc" → "Jean-Luc"). */
export const formatFirstName = (name: string): string =>
  name.trim().toLowerCase().replaceAll(/(^|[\s'-])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase());

export const capitalize = (str: string): string => `${str.charAt(0).toUpperCase()}${str.slice(1).toLowerCase()}`;

export function evaluatePasswordCriteria(safePwd = '') {
  return {
    length: safePwd.length >= 12,
    lower: /[a-z]/.test(safePwd),
    upper: /[A-Z]/.test(safePwd),
    number: /\d/.test(safePwd),
    special: /[^a-zA-Z0-9]/.test(safePwd),
  };
}

export function getAffiliateCode(): string | null {
  if (globalThis.window === undefined) return null;
  return sessionStorage.getItem('affiliate_ref');
}

export function setAffiliateCode(code: string): void {
  if (globalThis.window === undefined) return;
  sessionStorage.setItem('affiliate_ref', code);
}

export function clearAffiliateCode(): void {
  if (globalThis.window === undefined) return;
  sessionStorage.removeItem('affiliate_ref');
}

/** Extrait un nom de fichier lisible d'une clé S3 du type `folder/abcd1234_mon-fichier.webp`. */
export function extractDocNameFromS3(key: string): string {
  const rawName = key.split('/').pop() ?? key;
  return rawName.replace(/^[0-9a-f]{8}_/, '').replace(/\.[^.]+$/, '');
}
