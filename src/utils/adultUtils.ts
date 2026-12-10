import { Game, UserProfile } from '../types';

export const ADULT_MINIMUM_AGE = 18;
export const ADULT_CATEGORY_LABEL = 'Adulto 18+';

const ADULT_LABEL_REGEX = /(?:^|\b)(?:adulto\s*18\+|adulto|adult|18\+|nsfw|hentai|erotic)(?:\b|$)/i;

export function hasAdultMarker(
  categories?: string[] | null,
  tags?: string[] | null,
  genres?: string[] | null
): boolean {
  const all = [
    ...(Array.isArray(categories) ? categories : []),
    ...(Array.isArray(tags) ? tags : []),
    ...(Array.isArray(genres) ? genres : [])
  ];
  return all.some(item => ADULT_LABEL_REGEX.test(String(item || '').trim()));
}

export function isAdultGame(game?: Partial<Game> | null): boolean {
  if (!game) return false;
  if (game.isAdult === true) return true;
  return hasAdultMarker(game.categories, game.tags, game.genres);
}

export function calculateAgeFromBirthDate(birthDate?: string | null): number | null {
  if (!birthDate) return null;
  const clean = String(birthDate).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) return null;

  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }

  const now = new Date();
  if (parsed.getTime() > now.getTime()) return null;

  let age = now.getUTCFullYear() - year;
  const currentMonth = now.getUTCMonth() + 1;
  const currentDay = now.getUTCDate();
  if (currentMonth < month || (currentMonth === month && currentDay < day)) {
    age--;
  }
  return age >= 0 && age <= 125 ? age : null;
}

export type AdultGateStatus = 'verified' | 'not_logged_in' | 'missing_birthdate' | 'underage';

export function getAdultGateStatus(
  isLoggedIn: boolean,
  userProfile?: UserProfile | null
): AdultGateStatus {
  if (!isLoggedIn) return 'not_logged_in';
  const age = calculateAgeFromBirthDate(userProfile?.birthDate);
  if (age === null) return 'missing_birthdate';
  if (age < ADULT_MINIMUM_AGE) return 'underage';
  return 'verified';
}

export function isUserAdultVerified(
  isLoggedIn: boolean,
  userProfile?: UserProfile | null
): boolean {
  return getAdultGateStatus(isLoggedIn, userProfile) === 'verified';
}
