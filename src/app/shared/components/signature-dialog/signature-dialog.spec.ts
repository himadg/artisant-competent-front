import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { LangService } from '../../../core/services/lang.service';
import { SignatureService } from '../../../core/services/signature.service';
import { SignatureView } from '../../interfaces/signature';
import { SignatureDialog } from './signature-dialog';

const VIEW: SignatureView = {
  reference: 'DV-2026-123456',
  version: 2,
  variant: null,
  sha256: 'a'.repeat(64),
  role: 'CLIENT',
  canSign: true,
  signerName: 'Camille Client',
  maskedEmail: 'c•••@example.com',
  consents: [
    { name: 'QuoteAgreement', required: true, text: 'Accord sur le devis' },
    { name: 'TermsAccepted', required: true, text: 'CGU et CGV' },
    { name: 'EarlyStart', required: false, text: 'Début anticipé' },
  ],
  signatures: [
    {
      role: 'PRO',
      name: 'Alex Artisan',
      signedAt: '2026-12-20T10:00:00.000Z',
      consents: [{ name: 'ProFeesAndWithdrawal', required: true, accepted: true, text: 'Choix de l’artisan' }],
    },
  ],
};

const refused = (code: string, extra = {}) =>
  Promise.reject(new HttpErrorResponse({ status: 400, error: { code, ...extra } }));

describe('SignatureDialog', () => {
  let service: jasmine.SpyObj<SignatureService>;
  let fixture: ComponentFixture<SignatureDialog>;
  let dialog: SignatureDialog;

  const el = () => fixture.nativeElement as HTMLElement;
  const primary = () => el().querySelector<HTMLButtonElement>('.sd-btn--primary')!;
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  async function open(view: SignatureView = VIEW): Promise<void> {
    service.view.and.resolveTo(view);
    fixture = TestBed.createComponent(SignatureDialog);
    fixture.componentRef.setInput('kind', 'quote');
    fixture.componentRef.setInput('targetId', 'quote-1');
    dialog = fixture.componentInstance;
    fixture.detectChanges();
    await settle();
    await settle();
  }

  /** Coche les cases obligatoires, tape le nom et demande le code. */
  async function readyWithCode(): Promise<void> {
    dialog.toggle('QuoteAgreement', true);
    dialog.toggle('TermsAccepted', true);
    dialog.method.set('TYPED');
    await dialog.sendCode();
    dialog.code.set('123456');
    fixture.detectChanges();
  }

  beforeEach(() => {
    service = jasmine.createSpyObj<SignatureService>('SignatureService', ['view', 'file', 'requestCode', 'sign']);
    service.file.and.resolveTo(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));
    service.requestCode.and.resolveTo({ maskedEmail: VIEW.maskedEmail, expiresAt: '' });
    service.sign.and.resolveTo({ signedAt: '', final: true });
    TestBed.configureTestingModule({
      imports: [SignatureDialog, TranslocoTestingModule.forRoot({ langs: { fr: {} }, preloadLangs: true })],
      providers: [
        { provide: SignatureService, useValue: service },
        { provide: LangService, useValue: { lang: () => 'fr' } },
      ],
    });
  });

  afterEach(() => fixture.destroy());

  it("montre en lecture seule ce que l'autre partie a accepté", async () => {
    await open();
    const other = el().querySelector('.sd-other')!;
    expect(other.textContent).toContain('Choix de l’artisan');
    expect(other.querySelector('input')).toBeNull();
  });

  it("n'envoie le code qu'une fois les cases obligatoires cochées et la signature faite", async () => {
    await open();
    expect(primary().disabled).toBeTrue();
    dialog.toggle('QuoteAgreement', true);
    dialog.method.set('TYPED');
    fixture.detectChanges();
    expect(primary().disabled).toBeTrue();
    dialog.toggle('TermsAccepted', true);
    fixture.detectChanges();
    expect(primary().disabled).toBeFalse();
    dialog.method.set('DRAWN');
    fixture.detectChanges();
    expect(primary().disabled).toBeTrue();
  });

  it("transmet l'empreinte lue, chaque choix et le nom tapé", async () => {
    await open();
    const signed = jasmine.createSpy('signed');
    dialog.signed.subscribe(signed);
    await readyWithCode();
    await dialog.sign();
    expect(service.sign).toHaveBeenCalledOnceWith('quote', 'quote-1', {
      code: '123456',
      sha256: VIEW.sha256,
      consents: { QuoteAgreement: true, TermsAccepted: true, EarlyStart: false },
      signature: { method: 'TYPED', text: 'Camille Client' },
    });
    expect(signed).toHaveBeenCalledTimes(1);
  });

  it('un double clic ne signe qu’une fois', async () => {
    await open();
    await readyWithCode();
    await Promise.all([dialog.sign(), dialog.sign()]);
    expect(service.sign).toHaveBeenCalledTimes(1);
  });

  it('un code faux laisse réessayer, un document modifié bloque', async () => {
    await open();
    await readyWithCode();
    service.sign.and.returnValue(refused('SIGNATURE_CODE_INVALID', { attemptsLeft: 4 }));
    await dialog.sign();
    expect(dialog.errorKey()).toBe('signature.errors.codeInvalid');
    expect(dialog.fatal()).toBeFalse();
    service.sign.and.returnValue(refused('SIGNATURE_DOCUMENT_CHANGED'));
    await dialog.sign();
    expect(dialog.fatal()).toBeTrue();
  });

  it('rouverte juste après un envoi, permet de saisir le code déjà reçu', async () => {
    await open();
    service.requestCode.and.returnValue(refused('SIGNATURE_CODE_TOO_SOON', { retryAfterSeconds: 42 }));
    await dialog.sendCode();
    expect(dialog.codeSentTo()).toBe(VIEW.maskedEmail);
    expect(dialog.resendIn()).toBe(42);
  });

  it("n'affiche aucune case ni signature quand ce n'est pas le tour de l'utilisateur", async () => {
    await open({ ...VIEW, canSign: false });
    expect(el().querySelector('canvas')).toBeNull();
    expect(el().querySelector('input')).toBeNull();
    expect(dialog.errorKey()).toBe('signature.errors.notYourTurn');
  });
});
