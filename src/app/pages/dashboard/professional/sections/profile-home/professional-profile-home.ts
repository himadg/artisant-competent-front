import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { FlashMessageService } from '../../../../../core/services/flash-message.service';
import { MissingProfileField, ProfessionalStatus, UserApiService } from '../../../../../core/services/user-api.service';
import { SIRET_REGEXP } from '../../../../../core/utils/regexp';
import { ProfessionalDashboardStateService } from '../../professional-dashboard-state.service';
import { ProfessionalProfileSection } from '../profile/professional-profile-section';

export type ProfileHomeTab = 'personal' | 'company';

const WEEK_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;

interface HoursRow { day: string; open: boolean; start: string; end: string }
interface AddressForm { streetNumber: string; streetName: string; additionalInfo: string; postalCode: string; city: string }

const emptyAddress = (): AddressForm => ({ streetNumber: '', streetName: '', additionalInfo: '', postalCode: '', city: '' });
const toAddressForm = (a: Partial<Record<keyof AddressForm, unknown>> | null | undefined): AddressForm =>
  a
    ? {
        streetNumber: String(a.streetNumber ?? ''),
        streetName: String(a.streetName ?? ''),
        additionalInfo: String(a.additionalInfo ?? ''),
        postalCode: String(a.postalCode ?? ''),
        city: String(a.city ?? ''),
      }
    : emptyAddress();
const addressComplete = (a: AddressForm) => !!(a.streetNumber.trim() && a.streetName.trim() && /^\d{5}$/.test(a.postalCode.trim()) && a.city.trim());

/**
 * Page « Profil » du prestataire : deux onglets indépendants — Données personnelles et Profil
 * entreprise — dont chaque section se sauvegarde seule, à tout moment. Un profil déjà complet (comptes
 * existants) retrouve en plus la vue détaillée historique dans l'onglet Profil entreprise.
 */
@Component({
  selector: 'professional-profile-home',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TranslocoModule, ProfessionalProfileSection],
  templateUrl: './professional-profile-home.html',
})
export class ProfessionalProfileHome implements OnInit {
  private readonly state = inject(ProfessionalDashboardStateService);
  private readonly userApi = inject(UserApiService);
  private readonly flash = inject(FlashMessageService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly data = this.state.data;
  readonly tab = signal<ProfileHomeTab>('personal');
  readonly status = signal<ProfessionalStatus | null>(null);
  readonly weekDays = WEEK_DAYS;

  readonly profileComplete = computed(() => this.status()?.profileComplete ?? false);
  readonly missing = computed(() => new Set<MissingProfileField>(this.status()?.missingFields ?? []));
  /** « Ajouter un profil » : tant que rien de l'entreprise n'a été renseigné, on propose d'abord le bouton. */
  readonly companyStarted = signal(false);

  // ── Données personnelles ───────────────────────────────────────────────
  gender = '';
  birthDate = '';
  address: AddressForm = emptyAddress();
  readonly savingPersonal = signal(false);
  readonly uploadingPhoto = signal(false);
  readonly personalError = signal<string | null>(null);

  // ── Profil entreprise ─────────────────────────────────────────────────
  companyName = '';
  siret = '';
  companyStatus: '' | 'COMPANY' | 'INDIVIDUAL' = '';
  description = '';
  tradeIds = signal<string[]>([]);
  workAddress: AddressForm = emptyAddress();
  hours = signal<HoursRow[]>(WEEK_DAYS.map((day) => ({ day, open: false, start: '08:00', end: '18:00' })));
  readonly allTrades = signal<{ id: string; name: string }[]>([]);
  readonly savingCompany = signal(false);
  readonly companyError = signal<string | null>(null);
  docName = '';
  docExpiry = '';
  docFile: File | null = null;
  readonly savingDoc = signal(false);

  private hydrated = false;
  private savedSiret = '';

  constructor() {
    // Le formulaire est rempli une seule fois, quand les données arrivent : une frappe en cours n'est jamais écrasée.
    effect(() => {
      const d = this.data();
      if (d && !this.hydrated) {
        this.hydrated = true;
        this.hydrate();
      }
    });
  }

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.tab.set(params.get('tab') === 'company' ? 'company' : 'personal');
    });
    this.userApi.getAllTrades().subscribe((t) => this.allTrades.set(t));
    this.refreshStatus();
  }

  selectTab(tab: ProfileHomeTab): void {
    void this.router.navigate([], { queryParams: { tab }, queryParamsHandling: 'merge', replaceUrl: true });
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
    this.gender = d?.gender ?? '';
    this.birthDate = d?.birthDate ? String(d.birthDate).slice(0, 10) : '';
    this.address = toAddressForm(d?.address);
    this.companyName = p.companyName ?? '';
    this.siret = p.siret ?? '';
    this.savedSiret = this.siret;
    this.companyStatus = p.companyStatus ?? '';
    this.description = p.description ?? '';
    this.tradeIds.set((p.trades ?? []).map((t: { id: string }) => t.id));
    this.workAddress = toAddressForm(p.workAddress);
    const days: { day: string; closed: boolean; intervals: { start: string; end: string }[] }[] = p.openingHours?.days ?? [];
    if (days.length) {
      this.hours.set(
        WEEK_DAYS.map((day) => {
          const found = days.find((x) => x.day === day);
          const iv = found?.intervals?.[0];
          return { day, open: !!found && !found.closed && !!iv, start: iv?.start ?? '08:00', end: iv?.end ?? '18:00' };
        }),
      );
    }
    this.companyStarted.set(!!(p.siret || p.description || p.workAddress || (p.trades ?? []).length > 1));
  }

  photoUrl(): string | null {
    return (this.data() as any)?.professionalProfile?.photoUrl ?? null;
  }

  diplomas(): { id: string; documentName: string; expiryDate: string; url: string | null }[] {
    return (this.data() as any)?.professionalProfile?.diplomas ?? [];
  }

  // ── Sauvegardes ───────────────────────────────────────────────────────
  async savePersonal(): Promise<void> {
    const d = this.data();
    if (!d) return;
    this.personalError.set(null);
    if (this.address.streetNumber || this.address.streetName || this.address.postalCode || this.address.city) {
      if (!addressComplete(this.address)) {
        this.personalError.set('dashboard.profileHome.errors.address');
        return;
      }
    }
    const payload: Record<string, unknown> = {};
    if (this.gender) payload['gender'] = this.gender;
    if (this.birthDate) payload['birthDate'] = this.birthDate;
    if (addressComplete(this.address)) {
      payload['address'] = { ...this.address, additionalInfo: this.address.additionalInfo.trim() || null };
    }
    if (!Object.keys(payload).length) return;
    this.savingPersonal.set(true);
    try {
      await firstValueFrom(this.userApi.updateUser(d.id, payload as never));
      this.flash.set({ type: 'success', key: 'dashboard.profileHome.saved' });
      this.state.reload();
      this.refreshStatus();
    } catch {
      this.flash.set({ type: 'error', key: 'dashboard.profileHome.errors.generic' });
    } finally {
      this.savingPersonal.set(false);
    }
  }

  async onPhotoSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const d = this.data();
    input.value = '';
    if (!file || !d) return;
    if (!/^image\/(jpe?g|png|webp)$/.test(file.type)) {
      this.flash.set({ type: 'error', key: 'errors.invalidDocumentFormat' });
      return;
    }
    const form = new FormData();
    form.append('photo', file);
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

  toggleTrade(id: string): void {
    this.tradeIds.update((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));
  }

  setHour(index: number, patch: Partial<HoursRow>): void {
    this.hours.update((rows) => rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  async saveCompany(): Promise<void> {
    const d = this.data();
    if (!d) return;
    this.companyError.set(null);
    const payload: Record<string, unknown> = {};
    if (this.companyName.trim()) payload['companyName'] = this.companyName.trim();
    if (this.siret.trim()) {
      const siret = this.siret.replaceAll(/\s/g, '');
      if (!SIRET_REGEXP.test(siret)) {
        this.companyError.set('dashboard.profileHome.errors.siret');
        return;
      }
      // Un SIRET déjà enregistré n'est pas renvoyé : inutile de relancer la vérification INPI.
      if (siret !== this.savedSiret) payload['siret'] = siret;
    }
    if (this.companyStatus) payload['companyStatus'] = this.companyStatus;
    if (this.description.trim()) payload['description'] = this.description.trim();
    if (this.tradeIds().length) payload['tradeIds'] = this.tradeIds();
    const w = this.workAddress;
    if (w.streetNumber || w.streetName || w.postalCode || w.city) {
      if (!addressComplete(w)) {
        this.companyError.set('dashboard.profileHome.errors.address');
        return;
      }
      payload['workAddress'] = { ...w, additionalInfo: w.additionalInfo.trim() || null };
    }
    const rows = this.hours();
    if (rows.some((r) => r.open)) {
      if (rows.some((r) => r.open && r.start >= r.end)) {
        this.companyError.set('dashboard.profileHome.errors.hours');
        return;
      }
      payload['openingHours'] = {
        days: rows.map((r) => ({
          day: r.day,
          closed: !r.open,
          onCall: false,
          intervals: r.open ? [{ start: r.start, end: r.end }] : [],
        })),
      };
    }
    if (!Object.keys(payload).length) return;
    this.savingCompany.set(true);
    try {
      await firstValueFrom(this.userApi.patchProfessional(d.id, payload));
      this.savedSiret = this.siret.replaceAll(/\s/g, '') || this.savedSiret;
      this.flash.set({ type: 'success', key: 'dashboard.profileHome.saved' });
      this.state.reload();
      this.refreshStatus();
    } catch (err) {
      const code = (err as { error?: { code?: string } })?.error?.code;
      const keys: Record<string, string> = {
        SIRET_ALREADY_USED: 'dashboard.profileHome.errors.siretUsed',
        SIRET_VERIFICATION_UNAVAILABLE: 'dashboard.profileHome.errors.siretUnavailable',
      };
      this.companyError.set(keys[code ?? ''] ?? 'dashboard.profileHome.errors.company');
    } finally {
      this.savingCompany.set(false);
    }
  }

  onDocSelected(event: Event): void {
    this.docFile = (event.target as HTMLInputElement).files?.[0] ?? null;
  }

  async saveDocument(): Promise<void> {
    const d = this.data();
    if (!d || !this.docFile || !this.docName.trim() || !this.docExpiry) {
      this.companyError.set('dashboard.profileHome.errors.document');
      return;
    }
    this.companyError.set(null);
    const form = new FormData();
    form.append('diplomas', this.docFile);
    form.append('diplomasMeta', JSON.stringify([{ documentName: this.docName.trim(), expiryDate: this.docExpiry }]));
    this.savingDoc.set(true);
    try {
      await firstValueFrom(this.userApi.saveProfessionalFiles(d.id, form));
      this.docFile = null;
      const input = document.getElementById('doc-input') as HTMLInputElement | null;
      if (input) input.value = '';
      this.docName = '';
      this.docExpiry = '';
      this.flash.set({ type: 'success', key: 'dashboard.profileHome.saved' });
      this.state.reload();
      this.refreshStatus();
    } catch {
      this.companyError.set('dashboard.profileHome.errors.document');
    } finally {
      this.savingDoc.set(false);
    }
  }
}
