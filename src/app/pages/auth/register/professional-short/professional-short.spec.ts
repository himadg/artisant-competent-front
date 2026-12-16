import { normalizePhone, toPreRegistrationError } from './professional-short';

describe('pré-inscription prestataire', () => {
  describe('normalizePhone', () => {
    it('retire espaces, points, tirets et parenthèses', () => {
      expect(normalizePhone('06 12 34 56 78')).toBe('0612345678');
      expect(normalizePhone('06.12.34.56.78')).toBe('0612345678');
      expect(normalizePhone('06-12-34-56-78')).toBe('0612345678');
    });

    it("ne plante pas sur une valeur vide", () => {
      expect(normalizePhone('')).toBe('');
    });
  });

  describe('toPreRegistrationError', () => {
    it("reconnaît un email déjà utilisé", () => {
      expect(toPreRegistrationError({ status: 409, error: { code: 'EMAIL_ALREADY_USED' } })).toBe('email');
    });

    it('reconnaît un téléphone déjà utilisé', () => {
      expect(toPreRegistrationError({ status: 409, error: { code: 'PHONE_ALREADY_USED' } })).toBe('phone');
    });

    it('reconnaît un code de parrainage invalide', () => {
      expect(toPreRegistrationError({ status: 400, error: { code: 'INVALID_REFERRAL_CODE' } })).toBe('referral');
    });

    it('distingue la limite de débit et le captcha refusé', () => {
      expect(toPreRegistrationError({ status: 429 })).toBe('rateLimited');
      expect(toPreRegistrationError({ status: 401 })).toBe('captcha');
    });

    it('retombe sur une erreur générique', () => {
      expect(toPreRegistrationError({ status: 500 })).toBe('generic');
      expect(toPreRegistrationError(null)).toBe('generic');
    });
  });
});
