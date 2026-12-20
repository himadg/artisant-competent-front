import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormArray, FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { FlashMessageService } from '../../../../../core/services/flash-message.service';
import { SiretService } from '../../../../../core/services/siret.service';
import { MissingProfileField, ProfessionalStatus, UserApiService } from '../../../../../core/services/user-api.service';
import { formatFirstName, formatLastName, matchesCompanyName, normalizePhone } from '../../../../../core/utils/common-utils';
import { NAME_REGEXP, SIRET_REGEXP } from '../../../../../core/utils/regexp';
import {
  ADULT_AGE,
  adultValidator,
  addressValidator,
  hourValidator,
  nameValidator,
  openingAtLeastOne,
  optionalEmailValidator,
  optionalPhoneFrValidator,
  pastDateValidator,
  phoneFrValidator,
  trustedContactValidator,
  urlValidator,
} from '../../../../../core/utils/validators';
import { ALLOWED_DOCUMENT_TYPES, ALLOWED_IMAGE_TYPES, isFileTypeAllowed } from '../../../../../core/utils/file-types';
import { AddressFields, addressGroupControls } from '../../../../../shared/components/address-fields/address-fields';
import { ProfessionalDashboardStateService, ProTab } from '../../professional-dashboard-state.service';

const WEEK_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
const DESCRIPTION_MAX = 2000;

interface SavedDay { day: string; closed: boolean; onCall: boolean; intervals: { start: string; end: string }[] }
type SiretStatus = 'idle' | 'loading' | 'valid' | 'invalid' | 'closed';

/** Onglet où chaque information manquante se renseigne. */
const TAB_OF_FIELD: Record<MissingProfileField, ProTab> = {
  photo: 'personal',
  birthDate: 'personal',
  gender: 'personal',
  personalAddress: 'personal',
  companyName: 'company',
  siret: 'company',
  companyStatus: 'company',
  workAddress: 'company',
  description: 'company',
  trade: 'company',
  openingHours: 'company',
  document: 'documents',
};
const TAB_LABELS: [ProTab, string][] = [
  ['personal', 'dashboard.profileHome.tabs.personal'],
  ['company', 'dashboard.profileHome.tabs.company'],
  ['documents', 'dashboard.pro.tabs.documents'],
];

const addressValue = (a: Partial<Record<string, unknown>> | null | undefined) => ({
  streetNumber: String(a?.['streetNumber'] ?? ''),
  streetName: String(a?.['streetName'] ?? ''),
  additionalInfo: String(a?.['additionalInfo'] ?? ''),
  postalCode: String(a?.['postalCode'] ?? ''),
  city: String(a?.['city'] ?? ''),
});

const siretFormat: ValidatorFn = (c: AbstractControl): ValidationErrors | null => {
  const v = String(c.value ?? '').replaceAll(/\s/g, '');
  return !v || SIRET_REGEXP.test(v) ? null : { pattern: true };
};

/** Médiateur : soit tous les champs, soit aucun. */
const mediatorAllOrNone: ValidatorFn = (g: AbstractControl): ValidationErrors | null => {
  const values = ['mediatorName', 'mediatorAddress', 'mediatorWebsite', 'mediatorContactMethod'].map((k) => String(g.get(k)?.value ?? '').trim());
  return values.some(Boolean) && !values.every(Boolean) ? { mediatorIncomplete: true } : null;
};

/**
 * Contenu de « Infos personnelles » : les onglets Données personnelles, Entreprise, Documents et Avis
 * (affichés par le shell). Données personnelles et Entreprise sont chacun un seul formulaire validé,
 * enregistré d'un seul coup par le bouton « Enregistrer » en bas de l'onglet.
 */
@Component({
  selector: 'professional-profile-home',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, ReactiveFormsModule, RouterLink, TranslocoModule, AddressFields],
  templateUrl: './professional-profile-home.html',
})
export class ProfessionalProfileHome implements OnInit {
  private readonly state = inject(ProfessionalDashboardStateService);
  private readonly transloco = inject(TranslocoService);
  private readonly userApi = inject(UserApiService);
  private readonly siretService = inject(SiretService);
  private readonly flash = inject(FlashMessageService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly data = this.state.data;
  readonly tab = this.state.activeTab;
  readonly status = signal<ProfessionalStatus | null>(null);
  readonly weekDays = WEEK_DAYS;
  readonly descriptionMax = DESCRIPTION_MAX;
  readonly hoursOptions = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
  readonly minutesOptions = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
  /** Dernière date de naissance acceptée : aujourd'hui, il y a 18 ans (format yyyy-MM-dd pour l'input date). */
  readonly maxBirthDate = (() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - ADULT_AGE);
    return d.toLocaleDateString('en-CA');
  })();

  readonly profileComplete = computed(() => this.status()?.profileComplete ?? false);
  readonly missingByTab = computed(() => {
    const fields = this.status()?.missingFields ?? [];
    return TAB_LABELS.map(([tab, label]) => ({ tab, label, fields: fields.filter((f) => TAB_OF_FIELD[f] === tab) })).filter(
      (group) => group.fields.length,
    );
  });
  /** Dossier complet en attente de validation : plus rien n'est modifiable (le serveur le refuse aussi). */
  readonly locked = computed(() => this.data()?.status === 'PENDING_VALIDATION' && this.profileComplete());
  /** « Ajouter un profil » : tant que rien de l'entreprise n'a été renseigné, on propose d'abord le bouton. */
  readonly companyStarted = signal(false);

  // ── Données personnelles ───────────────────────────────────────────────
  readonly personalForm = this.fb.nonNullable.group({
    firstName: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(NAME_REGEXP)]],
    lastName: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(NAME_REGEXP)]],
    email: ['', [Validators.required, Validators.email]],
    managerPhone: ['', [Validators.required, phoneFrValidator]],
    professionalEmail: ['', optionalEmailValidator],
    gender: ['', Validators.required],
    birthDate: ['', [Validators.required, pastDateValidator, adultValidator]],
    address: this.fb.nonNullable.group(addressGroupControls()),
  });
  readonly savingPersonal = signal(false);
  readonly uploadingPhoto = signal(false);
  readonly personalError = signal<string | null>(null);

  // ── Profil entreprise ─────────────────────────────────────────────────
  readonly siretStatus = signal<SiretStatus>('idle');
  private readonly siretNames = signal<string[]>([]);

  readonly companyForm = this.fb.nonNullable.group(
    {
      companyName: ['', [Validators.required, Validators.maxLength(150), (c: AbstractControl) => this.companyNameMatchesSiret(c)]],
      siret: ['', [Validators.required, siretFormat, () => this.siretStatusError()]],
      companyStatus: ['', Validators.required],
      description: ['', [Validators.required, Validators.maxLength(DESCRIPTION_MAX)]],
      tradeIds: [[] as string[], Validators.required],
      workAddress: this.fb.nonNullable.group(addressGroupControls()),
      yearsExperience: this.fb.control<number | null>(null, [Validators.min(0), Validators.max(100)]),
      onCall: [false],
      hours: this.fb.array(
        WEEK_DAYS.map((day) =>
          this.fb.nonNullable.group(
            { day, openHour: '', openMinute: '', closeHour: '', closeMinute: '', closed: false, onCallDay: false },
            { validators: [hourValidator] },
          ),
        ),
        { validators: [openingAtLeastOne] },
      ),
      // Sous l'ancien bouton « Enregistrer » : désormais enregistrés avec le reste de l'onglet.
      mediatorName: ['', nameValidator],
      mediatorAddress: ['', addressValidator],
      mediatorWebsite: ['', urlValidator],
      mediatorContactMethod: [''],
      mediatorAdditionalInfo: ['', Validators.maxLength(500)],
      additionalRemarks: ['', Validators.maxLength(500)],
      trustName: [''],
      trustPhone: ['', optionalPhoneFrValidator],
      suppliers: [[] as string[]],
      companyRemarks: ['', Validators.maxLength(500)],
    },
    { validators: [trustedContactValidator, mediatorAllOrNone] },
  );
  readonly allTrades = signal<{ id: string; name: string }[]>([]);
  readonly savingCompany = signal(false);
  readonly companyError = signal<string | null>(null);
  readonly hoursTouched = signal(false);
  readonly descriptionLength = signal(0);
  supplierInput = '';
  /** Deux envois distincts : l'attestation RC Pro (obligatoire) et les documents facultatifs. */
  readonly rcPro = { name: '', expiry: '', file: null as File | null };
  readonly other = { name: '', expiry: '', file: null as File | null };
  readonly savingDoc = signal(false);
  readonly docError = signal<string | null>(null);

  private hydrated = false;
  private savedSiret = '';
  private savedName = '';
  /** « Fermé » / « astreinte » de chaque jour avant de cocher l'astreinte globale, pour les rendre au décochage. */
  private beforeOnCall: { closed: boolean; onCallDay: boolean }[] | null = null;
  private savedDays: SavedDay[] = [];
  /** Valeurs chargées : les adresses ne sont renvoyées que si elles ont changé. */
  private saved = { address: '', workAddress: '' };

  constructor() {
    // Le formulaire est rempli une seule fois, quand les données arrivent : une frappe en cours n'est jamais écrasée.
    effect(() => {
      const d = this.data();
      if (d && !this.hydrated) {
        this.hydrated = true;
        this.hydrate();
      }
    });
    // « Astreinte 24h/24 » coche (ou décoche) l'astreinte de chaque jour. Les heures saisies sont conservées :
    // elles sont seulement masquées, et la base ne change qu'à l'enregistrement.
    this.companyForm.controls.onCall.valueChanges.pipe(takeUntilDestroyed()).subscribe((on) => this.onGlobalOnCall(on));
    this.companyForm.controls.description.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((v) => this.descriptionLength.set(v.length));
  }

  get hours(): FormArray<FormGroup> {
    return this.companyForm.controls.hours as unknown as FormArray<FormGroup>;
  }

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const tab = params.get('tab') as ProTab | null;
      this.tab.set(tab && ['personal', 'company', 'documents', 'reviews'].includes(tab) ? tab : 'personal');
    });
    this.userApi.getAllTrades().subscribe((t) => this.allTrades.set(t));
    this.refreshStatus();
  }

  refreshStatus(): void {
    const id = this.data()?.id;
    const apply = (userId: string) => this.userApi.getProfessionalStatus(userId).subscribe((s) => this.status.set(s));
    if (id) apply(id);
    else {
      const stop = effect(() => {
        const d = this.data();
        if (d) { apply(d.id); stop.destroy(); }
      }, { manualCleanup: true });
    }
  }

  private hydrate(): void {
    const d = this.data() as any;
    const p = d?.professionalProfile ?? {};
    const address = addressValue(d?.address);
    const workAddress = addressValue(p.workAddress);
    this.personalForm.reset({
      firstName: d?.firstName ?? '',
      lastName: d?.lastName ?? '',
      email: d?.email ?? '',
      managerPhone: p.managerPhone ?? '',
      professionalEmail: p.professionalEmail ?? '',
      gender: d?.gender ?? '',
      birthDate: d?.birthDate ? String(d.birthDate).slice(0, 10) : '',
      address,
    });
    this.savedSiret = p.siret ?? '';
    this.savedName = p.companyName ?? '';
    this.saved = { address: JSON.stringify(address), workAddress: JSON.stringify(workAddress) };
    this.companyForm.patchValue(
      {
        companyName: p.companyName ?? '',
        siret: p.siret ?? '',
        companyStatus: p.companyStatus ?? '',
        description: p.description ?? '',
        tradeIds: (p.trades ?? []).map((t: { id: string }) => t.id),
        workAddress,
        yearsExperience: p.yearsExperience ?? null,
        mediatorName: p.mediatorName ?? '',
        mediatorAddress: p.mediatorAddress ?? '',
        mediatorWebsite: p.mediatorWebsite ?? '',
        mediatorContactMethod: p.mediatorContactMethod ?? '',
        mediatorAdditionalInfo: p.mediatorAdditionalInfo ?? '',
        additionalRemarks: p.additionalRemarks ?? '',
        trustName: p.trustedContactName ?? '',
        trustPhone: p.trustedContactPhone ?? '',
        suppliers: p.suppliers ?? [],
        companyRemarks: p.companyRemarks ?? '',
      },
      { emitEvent: false },
    );
    this.companyForm.controls.onCall.setValue(!!p.onCall, { emitEvent: false });
    this.descriptionLength.set((p.description ?? '').length);
    const days: SavedDay[] = p.openingHours?.days ?? [];
    this.savedDays = days;
    if (days.length) {
      WEEK_DAYS.forEach((day, i) => {
        const found = days.find((x) => x.day === day);
        const iv = found?.intervals?.[0];
        const [oh, om] = (iv?.start ?? '').split(':');
        const [ch, cm] = (iv?.end ?? '').split(':');
        this.hours.at(i).reset({
          day,
          closed: found ? found.closed || (!found.onCall && !iv) : false,
          onCallDay: !!found?.onCall,
          openHour: oh ?? '',
          openMinute: om ?? '',
          closeHour: ch ?? '',
          closeMinute: cm ?? '',
        });
      });
    }
    this.companyForm.updateValueAndValidity({ emitEvent: false });
    this.companyStarted.set(!!(p.siret || p.description || p.workAddress || (p.trades ?? []).length > 1));
    if (p.siret) this.siretStatus.set('valid');
  }

  // ── Messages d'erreur par champ ───────────────────────────────────────
  /** Clé de traduction de l'erreur à afficher sous un champ (null si le champ est valide ou pas encore touché). */
  err(form: AbstractControl, path: string): string | null {
    const c = form.get(path);
    if (!c || !c.errors || !(c.touched || c.dirty)) return null;
    const e = c.errors;
    const last = path.split('.').pop() ?? path;
    const base = 'dashboard.profileHome.fieldErrors.';
    if (e['used']) return base + (last === 'siret' ? 'siretUsed' : last === 'email' ? 'emailUsed' : 'phoneUsed');
    if (e['unavailable']) return base + 'siretUnavailable';
    if (e['siretClosed']) return base + 'siretClosed';
    if (e['siretInvalid']) return base + 'siretInvalid';
    if (e['siretMismatch']) return base + 'siretMismatch';
    if (e['underage']) return base + 'underage';
    if (e['futureDate'] || e['invalidDate']) return base + 'date';
    if (e['required']) return base + 'required';
    if (e['phone']) return base + 'phone';
    if (e['email']) return base + 'email';
    if (e['invalidAddress']) return base + 'address';
    if (e['maxlength']) return base + 'tooLong';
    if (e['min'] || e['max']) return base + 'years';
    if (e['pattern']) {
      if (last === 'siret') return base + 'siretFormat';
      if (['firstName', 'lastName', 'mediatorName'].includes(last)) return base + 'name';
      if (last === 'mediatorWebsite') return base + 'url';
      if (last === 'postalCode') return base + 'postalCode';
      if (last === 'streetNumber') return base + 'streetNumber';
      if (last === 'city') return base + 'city';
      return base + 'invalid';
    }
    return base + 'invalid';
  }

  invalid(form: AbstractControl, path: string): boolean {
    const c = form.get(path);
    return !!c && c.invalid && (c.touched || c.dirty);
  }

  addressInvalid(form: AbstractControl, path: string): boolean {
    const g = form.get(path);
    return !!g && g.invalid && (g.touched || g.dirty);
  }

  /** Les prénoms et noms n'acceptent que des lettres, `-` et `'` : le reste est retiré dès la frappe. */
  filterName(name: 'firstName' | 'lastName'): void {
    const c = this.personalForm.controls[name];
    const cleaned = c.value.replaceAll(/[^A-Za-zÀ-ÖØ-öø-ÿ' -]/g, '');
    if (cleaned !== c.value) c.setValue(cleaned);
  }

  // ── Sauvegarde : Données personnelles ─────────────────────────────────
  async savePersonal(): Promise<void> {
    const d = this.data();
    if (!d) return;
    this.personalError.set(null);
    if (this.personalForm.invalid) {
      this.personalForm.markAllAsTouched();
      this.personalError.set('dashboard.profileHome.fieldErrors.formInvalid');
      this.scrollToFirstError();
      return;
    }
    const v = this.personalForm.getRawValue();
    const payload: Record<string, unknown> = {
      firstName: formatFirstName(v.firstName),
      lastName: formatLastName(v.lastName),
      email: v.email.trim(),
      gender: v.gender,
      birthDate: v.birthDate,
    };
    if (JSON.stringify(v.address) !== this.saved.address) {
      payload['address'] = { ...v.address, additionalInfo: v.address.additionalInfo.trim() || null };
    }
    this.savingPersonal.set(true);
    try {
      // updateUser en dernier : il peut compléter le dossier, qui devient alors non modifiable.
      await firstValueFrom(
        this.userApi.patchProfessional(d.id, {
          managerPhone: normalizePhone(v.managerPhone),
          professionalEmail: v.professionalEmail.trim() || null,
        }),
      );
      await firstValueFrom(this.userApi.updateUser(d.id, payload as never));
      this.saved.address = JSON.stringify(v.address);
      this.flash.set({ type: 'success', key: 'dashboard.profileHome.saved' });
      this.state.reload();
      this.refreshStatus();
    } catch (err) {
      this.handleSaveError(err, this.personalForm, this.personalError);
    } finally {
      this.savingPersonal.set(false);
      this.cdr.markForCheck();
    }
  }

  async onPhotoSelected(event: Event, field: 'photo' | 'logo' = 'photo'): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const d = this.data();
    input.value = '';
    if (!file || !d) return;
    if (!(await isFileTypeAllowed(file, ALLOWED_IMAGE_TYPES))) {
      this.flash.set({ type: 'error', key: 'errors.invalidDocumentFormat' });
      return;
    }
    const form = new FormData();
    form.append(field, file);
    this.uploadingPhoto.set(true);
    try {
      await firstValueFrom(this.userApi.saveProfessionalFiles(d.id, form));
      this.flash.set({ type: 'success', key: 'dashboard.profileHome.saved' });
      this.state.reload();
      this.refreshStatus();
    } catch {
      this.flash.set({ type: 'error', key: 'dashboard.profileHome.errors.generic' });
    } finally {
      this.uploadingPhoto.set(false);
    }
  }

  /**
   * Erreur d'enregistrement : on encadre le champ fautif (code métier ou chemin de l'erreur de validation du serveur).
   * Le message générique n'est affiché que si aucun champ n'est identifiable.
   */
  private handleSaveError(err: unknown, form: AbstractControl, errorSignal: { set(v: string | null): void }): void {
    const body = (err as { error?: { code?: string; errors?: { path?: (string | number)[] }[] } })?.error;
    const code = body?.code;
    const byCode: Record<string, [string, ValidationErrors]> = {
      EMAIL_ALREADY_USED: ['email', { used: true }],
      PHONE_ALREADY_USED: ['managerPhone', { used: true }],
      SIRET_ALREADY_USED: ['siret', { used: true }],
      SIRET_VERIFICATION_UNAVAILABLE: ['siret', { unavailable: true }],
      COMPANY_NAME_MISMATCH: ['companyName', { siretMismatch: true }],
    };
    let matched = false;
    const mark = (path: string, errors: ValidationErrors) => {
      const c = form.get(path);
      if (!c) return;
      c.setErrors(errors);
      c.markAsTouched();
      matched = true;
    };
    if (code === 'PROFILE_LOCKED') this.refreshStatus();
    if (code && byCode[code]) mark(byCode[code][0], byCode[code][1]);
    for (const issue of body?.errors ?? []) {
      const path = (issue.path ?? []).join('.');
      if (path) mark(path, { server: true });
    }
    if (matched) {
      errorSignal.set('dashboard.profileHome.fieldErrors.formInvalid');
      this.scrollToFirstError();
    } else if (code === 'RC_PRO_EXPIRED') {
      errorSignal.set('dashboard.profileHome.errors.rcProExpired');
    } else {
      this.flash.set({ type: 'error', key: 'dashboard.profileHome.errors.generic' });
    }
  }

  private scrollToFirstError(): void {
    setTimeout(() => {
      document
        .querySelector<HTMLElement>('.border-red-500, .force-invalid')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  }

  // ── Entreprise : SIRET ────────────────────────────────────────────────
  private siretStatusError(): ValidationErrors | null {
    const s = this.siretStatus();
    if (s === 'closed') return { siretClosed: true };
    if (s === 'invalid') return { siretInvalid: true };
    return null;
  }

  private companyNameMatchesSiret(c: AbstractControl): ValidationErrors | null {
    const names = this.siretNames?.() ?? [];
    const value = String(c.value ?? '');
    if (!names.length || !value.trim()) return null;
    // Un couple nom + SIRET déjà enregistré n'est pas remis en cause : il ne doit pas bloquer le reste.
    if (value === this.savedName && this.typedSiret() === this.savedSiret) return null;
    return matchesCompanyName(value, names) ? null : { siretMismatch: true };
  }

  private typedSiret(): string {
    return this.companyForm?.controls.siret.value.replaceAll(/\s/g, '') ?? '';
  }

  private revalidateSiretRelated(): void {
    this.companyForm.controls.siret.updateValueAndValidity({ emitEvent: false });
    this.companyForm.controls.companyName.updateValueAndValidity({ emitEvent: false });
    this.cdr.markForCheck();
  }

  onSiretInput(): void {
    this.siretStatus.set('idle');
    this.siretNames.set([]);
    this.revalidateSiretRelated();
  }

  async onSiretBlur(): Promise<void> {
    const siret = this.typedSiret();
    if (!SIRET_REGEXP.test(siret)) return;
    // Un SIRET déjà enregistré a déjà été vérifié : inutile de relancer l'appel.
    if (siret === this.savedSiret) {
      this.siretStatus.set('valid');
      this.revalidateSiretRelated();
      return;
    }
    this.siretStatus.set('loading');
    const result = await firstValueFrom(this.siretService.verify(siret));
    if (siret !== this.typedSiret()) return;
    if (result.valid) {
      this.siretStatus.set('valid');
      this.siretNames.set(result.companyNames ?? []);
      if (result.companyName) this.companyForm.controls.companyName.setValue(result.companyName);
    } else {
      this.siretStatus.set(result.closed ? 'closed' : 'invalid');
    }
    this.revalidateSiretRelated();
  }

  async onCompanyNameBlur(): Promise<void> {
    await this.loadSavedSiretNames();
    this.revalidateSiretRelated();
  }

  /** Nom modifié sur un SIRET déjà enregistré : on relit ses noms officiels pour contrôler la saisie. */
  private async loadSavedSiretNames(): Promise<void> {
    const siret = this.typedSiret();
    const name = this.companyForm.controls.companyName.value;
    if (!siret || siret !== this.savedSiret || name === this.savedName || this.siretNames().length) return;
    const result = await firstValueFrom(this.siretService.verify(siret));
    if (siret === this.typedSiret() && result.valid) this.siretNames.set(result.companyNames ?? []);
  }

  // ── Entreprise : métiers, partenaires, horaires ───────────────────────
  isTradeSelected(id: string): boolean {
    return this.companyForm.controls.tradeIds.value.includes(id);
  }

  toggleTrade(id: string): void {
    const ctrl = this.companyForm.controls.tradeIds;
    ctrl.setValue(ctrl.value.includes(id) ? ctrl.value.filter((i) => i !== id) : [...ctrl.value, id]);
    ctrl.markAsTouched();
  }

  addSupplier(event?: Event): void {
    event?.preventDefault();
    const name = this.supplierInput.trim();
    const ctrl = this.companyForm.controls.suppliers;
    if (!name || ctrl.value.includes(name)) return;
    ctrl.setValue([...ctrl.value, name]);
    this.supplierInput = '';
  }

  removeSupplier(name: string): void {
    const ctrl = this.companyForm.controls.suppliers;
    ctrl.setValue(ctrl.value.filter((s) => s !== name));
  }

  private onGlobalOnCall(on: boolean): void {
    const before = this.beforeOnCall;
    if (on) {
      this.beforeOnCall = this.hours.controls.map((g) => ({ closed: !!g.value.closed, onCallDay: !!g.value.onCallDay }));
    }
    this.hours.controls.forEach((g, i) => {
      g.patchValue(on ? { onCallDay: true, closed: false } : (before?.[i] ?? { onCallDay: false }));
      g.markAsDirty();
    });
    if (!on) this.beforeOnCall = null;
  }

  /** « Fermé » et « Astreinte ce jour » sont exclusifs ; les heures saisies sont gardées si on revient en arrière. */
  onDayFlagChange(g: AbstractControl, changed: 'closed' | 'onCallDay'): void {
    if (g.get(changed)?.value) g.get(changed === 'closed' ? 'onCallDay' : 'closed')?.setValue(false);
    g.markAsDirty();
    this.hoursTouched.set(true);
  }

  /** Verrou : l'heure de fin doit rester après l'heure de début. */
  onTimeChange(g: AbstractControl): void {
    g.markAsDirty();
    const v = g.value as { openHour: string; openMinute: string; closeHour: string; closeMinute: string };
    if (!v.openHour || !v.openMinute || !v.closeHour || !v.closeMinute) return;
    const start = `${v.openHour}:${v.openMinute}`;
    const end = `${v.closeHour}:${v.closeMinute}`;
    if (start >= end) g.patchValue({ closeHour: '', closeMinute: '' });
  }

  closeHourDisabled(g: AbstractControl, h: string): boolean {
    const open = g.get('openHour')?.value as string;
    return h === '00' || (!!open && h < open);
  }

  closeMinuteDisabled(g: AbstractControl, m: string): boolean {
    const v = g.value as { openHour: string; openMinute: string; closeHour: string };
    return !!v.closeHour && v.closeHour === v.openHour && !!v.openMinute && m <= v.openMinute;
  }

  // ── Sauvegarde : Entreprise (tout l'onglet d'un coup) ─────────────────
  async saveCompany(): Promise<void> {
    const d = this.data();
    if (!d) return;
    this.companyError.set(null);
    this.hoursTouched.set(true);
    // Un SIRET modifié qu'on n'a pas encore vérifié (pas de blur) est vérifié maintenant.
    const siret = this.companyForm.controls.siret.value.replaceAll(/\s/g, '');
    if (siret !== this.savedSiret && this.siretStatus() === 'idle') await this.onSiretBlur();
    await this.loadSavedSiretNames();
    this.revalidateSiretRelated();
    if (this.companyForm.invalid || this.siretStatus() === 'loading') {
      this.companyForm.markAllAsTouched();
      this.companyError.set('dashboard.profileHome.fieldErrors.formInvalid');
      this.cdr.markForCheck();
      this.scrollToFirstError();
      return;
    }
    const v = this.companyForm.getRawValue();
    const payload: Record<string, unknown> = {
      companyName: v.companyName.trim(),
      companyStatus: v.companyStatus,
      description: v.description.trim(),
      tradeIds: v.tradeIds,
      onCall: v.onCall,
      suppliers: v.suppliers,
      mediatorName: v.mediatorName.trim() || null,
      mediatorAddress: v.mediatorAddress.trim() || null,
      mediatorWebsite: v.mediatorWebsite.trim() || null,
      mediatorContactMethod: v.mediatorContactMethod || null,
      mediatorAdditionalInfo: v.mediatorAdditionalInfo.trim() || null,
      additionalRemarks: v.additionalRemarks.trim() || null,
      companyRemarks: v.companyRemarks.trim() || null,
      trustedContactName: v.trustName.trim() || null,
      trustedContactPhone: normalizePhone(v.trustPhone) || null,
    };
    // Un SIRET déjà enregistré n'est pas renvoyé : inutile de relancer la vérification INPI.
    if (siret !== this.savedSiret) payload['siret'] = siret;
    if (v.yearsExperience !== null && v.yearsExperience >= 0) payload['yearsExperience'] = v.yearsExperience;
    if (JSON.stringify(v.workAddress) !== this.saved.workAddress) {
      payload['workAddress'] = { ...v.workAddress, additionalInfo: v.workAddress.additionalInfo.trim() || null };
    }
    const days = this.buildOpeningHours();
    payload['openingHours'] = { days };

    this.savingCompany.set(true);
    try {
      await firstValueFrom(this.userApi.patchProfessional(d.id, payload));
      this.savedSiret = siret;
      this.savedName = v.companyName;
      // Sans cela, un second enregistrement renverrait les horaires d'avant le premier.
      this.savedDays = days;
      this.saved.workAddress = JSON.stringify(v.workAddress);
      this.companyForm.markAsPristine();
      this.flash.set({ type: 'success', key: 'dashboard.profileHome.saved' });
      this.state.reload();
      this.refreshStatus();
    } catch (err) {
      this.handleSaveError(err, this.companyForm, this.companyError);
    } finally {
      this.savingCompany.set(false);
      this.cdr.markForCheck();
    }
  }

  private buildOpeningHours(): SavedDay[] {
    return this.hours.controls.map((g) => {
      const v = g.getRawValue() as { day: string; openHour: string; openMinute: string; closeHour: string; closeMinute: string; closed: boolean; onCallDay: boolean };
      const saved = this.savedDays.find((x) => x.day === v.day);
      // Jour inchangé : on renvoie tel quel (préserve les créneaux multiples enregistrés ailleurs).
      if (saved && !g.dirty) return saved;
      const interval =
        !v.closed && !v.onCallDay && v.openHour && v.openMinute && v.closeHour && v.closeMinute
          ? [{ start: `${v.openHour}:${v.openMinute}`, end: `${v.closeHour}:${v.closeMinute}` }]
          : [];
      return { day: v.day, closed: v.closed, onCall: v.onCallDay, intervals: interval };
    });
  }

  // ── Documents ─────────────────────────────────────────────────────────
  photoUrl(): string | null {
    return (this.data() as any)?.professionalProfile?.photoUrl ?? null;
  }

  logoUrl(): string | null {
    return (this.data() as any)?.professionalProfile?.logoUrl ?? null;
  }

  diplomas(): { id: string; documentName: string; expiryDate: string; url: string | null; isRcPro?: boolean }[] {
    return (this.data() as any)?.professionalProfile?.diplomas ?? [];
  }

  /** Une seule attestation à la fois : le formulaire ne revient que si elle expire ou est supprimée. */
  hasValidRcPro(): boolean {
    const today = new Date().toLocaleDateString('en-CA');
    return this.diplomas().some((d) => d.isRcPro && d.expiryDate.slice(0, 10) >= today);
  }

  async onDocSelected(event: Event, target: { file: File | null }): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    // Le type est contrôlé sur le contenu du fichier, pas seulement sur son extension.
    if (file && !(await isFileTypeAllowed(file, ALLOWED_DOCUMENT_TYPES))) {
      input.value = '';
      target.file = null;
      this.flash.set({ type: 'error', key: 'errors.invalidDocumentFormat' });
      return;
    }
    target.file = file;
  }

  async saveDocument(kind: 'rcPro' | 'other', input: HTMLInputElement): Promise<void> {
    const d = this.data();
    const doc = kind === 'rcPro' ? this.rcPro : this.other;
    const name = kind === 'rcPro' ? 'Attestation RC Pro' : doc.name.trim();
    if (!d || !doc.file || !name || !doc.expiry) {
      this.docError.set('dashboard.profileHome.errors.document');
      return;
    }
    if (doc.expiry < new Date().toLocaleDateString('en-CA')) {
      this.docError.set('dashboard.profileHome.errors.documentExpired');
      return;
    }
    this.docError.set(null);
    const form = new FormData();
    form.append('diplomas', doc.file);
    form.append('diplomasMeta', JSON.stringify([{ documentName: name, expiryDate: doc.expiry, isRcPro: kind === 'rcPro' }]));
    this.savingDoc.set(true);
    try {
      await firstValueFrom(this.userApi.saveProfessionalFiles(d.id, form));
      doc.file = null;
      doc.name = '';
      doc.expiry = '';
      input.value = '';
      this.flash.set({ type: 'success', key: 'dashboard.profileHome.saved' });
      this.state.reload();
      this.refreshStatus();
    } catch (err) {
      const code = (err as { error?: { code?: string } })?.error?.code;
      const byCode: Record<string, string> = { RC_PRO_EXPIRED: 'rcProExpired', RC_PRO_ALREADY_EXISTS: 'rcProExists' };
      this.docError.set('dashboard.profileHome.errors.' + ((code && byCode[code]) || 'document'));
      this.state.reload();
      this.refreshStatus();
    } finally {
      this.savingDoc.set(false);
    }
  }

  async deleteDocument(id: string): Promise<void> {
    const d = this.data();
    if (!d || !confirm(this.transloco.translate('dashboard.profileHome.documents.confirmDelete'))) return;
    try {
      await firstValueFrom(this.userApi.deleteProfessionalDocument(d.id, id));
      this.state.reload();
      this.refreshStatus();
    } catch {
      this.flash.set({ type: 'error', key: 'dashboard.profileHome.errors.generic' });
    }
  }
}
