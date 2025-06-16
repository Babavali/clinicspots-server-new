import { parsePhoneNumberFromString } from 'libphonenumber-js';
import countries from 'i18n-iso-countries';
import enLocale from 'i18n-iso-countries/langs/en.json';

// Register English locale
countries.registerLocale(enLocale);

export function getCountryFromPhone(phoneNumber: string): string | null {
  if (!phoneNumber) return null;
  
  try {
    const phoneNumberObj = parsePhoneNumberFromString(phoneNumber);
    const countryCode = phoneNumberObj?.country;
    return countryCode ? countries.getName(countryCode, "en") ?? null : null;
  } catch (error) {
    return null;
  }
}