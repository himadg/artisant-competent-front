import { FormControl } from '@angular/forms';
import { formatFirstName, formatLastName } from './common-utils';
import { adultValidator, phoneFrValidator } from './validators';

const yearsAgo = (n: number, dayOffset = 0) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - n);
  d.setDate(d.getDate() + dayOffset);
  return d.toLocaleDateString('en-CA');
};

describe('validators', () => {
  describe('adultValidator', () => {
    it('accepts someone who turned 18 today', () => {
      expect(adultValidator(new FormControl(yearsAgo(18)))).toBeNull();
    });
    it('rejects someone who turns 18 tomorrow', () => {
      expect(adultValidator(new FormControl(yearsAgo(18, 1)))).toEqual({ underage: true });
    });
    it('ignores an empty value', () => {
      expect(adultValidator(new FormControl(''))).toBeNull();
    });
  });

  describe('phoneFrValidator', () => {
    it('accepts both XXXXXXXXXX and XX XX XX XX XX', () => {
      expect(phoneFrValidator(new FormControl('0612345678'))).toBeNull();
      expect(phoneFrValidator(new FormControl('06 12 34 56 78'))).toBeNull();
    });
    it('rejects an invalid prefix or length', () => {
      expect(phoneFrValidator(new FormControl('0512345678'))).toEqual({ phone: true });
      expect(phoneFrValidator(new FormControl('06123'))).toEqual({ phone: true });
    });
  });

  describe('name formatting', () => {
    it('uppercases the last name and capitalizes each part of the first name', () => {
      expect(formatLastName(' dupont ')).toBe('DUPONT');
      expect(formatFirstName('jean-luc')).toBe('Jean-Luc');
      expect(formatFirstName("o'NEIL")).toBe("O'Neil");
      expect(formatFirstName('élodie')).toBe('Élodie');
    });
  });
});
