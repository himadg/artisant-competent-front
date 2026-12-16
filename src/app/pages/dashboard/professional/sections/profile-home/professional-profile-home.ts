import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslocoModule, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { FlashMessageService } from '../../../../../core/services/flash-message.service';
import { MissingProfileField, ProfessionalStatus, UserApiService } from '../../../../../core/services/user-api.service';
import { SIRET_REGEXP } from '../../../../../core/utils/regexp';
import { ProfessionalDashboardStateService, ProTab } from '../../professional-dashboard-state.service';
import { ProfessionalProfileSection } from '../profile/professional-profile-section';

const WEEK_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;

interface HoursRow { day: string; open: boolean; start: string; end: string; changed?: boolean }
interface SavedDay { day: string; closed: boolean; onCall: boolean; intervals: { start: string; end: string }[] }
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
 * Contenu de « Infos personnelles » : les onglets Données personnelles, Entreprise, Documents et Avis
 * (affichés par le shell) ; chacun se sauvegarde seul, à tout moment.
 */
@Component({
  selector: 'professional-profile-home',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, TranslocoModule, ProfessionalProfileSection],
  templateUrl: './professional-profile-home.html',
})
export class ProfessionalProfileHome implements OnInit {
  private readonly state = inject(ProfessionalDashboardStateService);
  private readonly transloco = inject(TranslocoService);
  private readonly userApi = inject(UserApiService);
  private readonly flash = inject(FlashMessageService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly data = this.state.data;
  readonly tab = this.state.activeTab;
  readonly status = signal<ProfessionalStatus | null>(null);
  readonly weekDays = WEEK_DAYS;

  readonly profileComplete = computed(() => this.status()?.profileComplete ?? false);
  readonly missing = computed(() => new Set<MissingProfileField>(this.status()?.missingFields ?? []));
  /** « Ajouter un profil » : tant que rien de l'entreprise n'a été renseigné, on propose d'abord le bouton. */
  readonly companyStarted = signal(false);

  // ── Données personnelles ───────────────────────────────────────────────
  firstName = '';
  lastName = '';
  email = '';
  managerPhone = '';
  professionalEmail = '';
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
  yearsExperience: number | null = null;
  onCall = false;
  private savedDays: SavedDay[] = [];
  private hoursDirty = false;
  hours = signal<HoursRow[]>(WEEK_DAYS.map((day) => ({ day, open: false, start: '08:00', end: '18:00' })));
  readonly allTrades = signal<{ id: string; name: string }[]>([]);
  readonly savingCompany = signal(false);
  readonly companyError = signal<string | null>(null);
  /** Deux envois distincts : l'attestation RC Pro (obligatoire) et les documents facultatifs. */
  readonly rcPro = { name: '', expiry: '', file: null as File | null };
  readonly other = { name: '', expiry: '', file: null as File | null };
  readonly savingDoc = signal(false);

  private hydrated = false;
  private savedSiret = '';
  /** Valeurs chargées : adresse, expérience et astreinte ne sont envoyées que si elles ont changé. */
  private saved = { address: '', workAddress: '', yearsExperience: null as number | null, onCall: false };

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
      const tab = params.get('tab') as ProTab | null;
      if (tab && ['personal', 'company', 'documents', 'reviews'].includes(tab)) this.tab.set(tab);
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
    this.firstName = d?.firstName ?? '';
    this.lastName = d?.lastName ?? '';
    this.email = d?.email ?? '';
    this.managerPhone = p.managerPhone ?? '';
    this.professionalEmail = p.professionalEmail ?? '';
    this.yearsExperience = p.yearsExperience ?? null;
    this.onCall = !!p.onCall;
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
    this.saved = {
      address: JSON.stringify(this.address),
      workAddress: JSON.stringify(this.workAddress),
      yearsExperience: this.yearsExperience,
      onCall: this.onCall,
    };
    const days: SavedDay[] = p.openingHours?.days ?? [];
    this.savedDays = days;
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

  logoUrl(): string | null {
    return (this.data() as any)?.professionalProfile?.logoUrl ?? null;
  }

  diplomas(): { id: string; documentName: string; expiryDate: string; url: string | null; isRcPro?: boolean }[] {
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
    if (!this.firstName.trim() || !this.lastName.trim() || !this.email.trim() || !this.managerPhone.trim()) {
      this.personalError.set('dashboard.profileHome.errors.identity');
      return;
    }
    const payload: Record<string, unknown> = {
      firstName: this.firstName.trim(),
      lastName: this.lastName.trim(),
      email: this.email.trim(),
    };
    const profilePayload = {
      managerPhone: this.managerPhone.replaceAll(/[\s.\-()]/g, ''),
      professionalEmail: this.professionalEmail.trim() || null,
    };
    if (this.gender) payload['gender'] = this.gender;
    if (this.birthDate) payload['birthDate'] = this.birthDate;
    if (addressComplete(this.address) && JSON.stringify(this.address) !== this.saved.address) {
      payload['address'] = { ...this.address, additionalInfo: this.address.additionalInfo.trim() || null };
    }
    this.savingPersonal.set(true);
    try {
      await firstValueFrom(this.userApi.updateUser(d.id, payload as never));
      await firstValueFrom(this.userApi.patchProfessional(d.id, profilePayload));
      this.saved.address = JSON.stringify(this.address);
      this.flash.set({ type: 'success', key: 'dashboard.profileHome.saved' });
      this.state.reload();
      this.refreshStatus();
    } catch (err) {
      const code = (err as { error?: { code?: string } })?.error?.code;
      const keys: Record<string, string> = {
        EMAIL_ALREADY_USED: 'dashboard.profileHome.errors.emailUsed',
        PHONE_ALREADY_USED: 'dashboard.profileHome.errors.phoneUsed',
      };
      if (keys[code ?? '']) this.personalError.set(keys[code!]);
      else this.flash.set({ type: 'error', key: 'dashboard.profileHome.errors.generic' });
    } finally {
      this.savingPersonal.set(false);
    }
  }

  async onPhotoSelected(event: Event, field: 'photo' | 'logo' = 'photo'): Promise<void> {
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

  toggleTrade(id: string): void {
    this.tradeIds.update((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));
  }

  setHour(index: number, patch: Partial<HoursRow>): void {
    this.hoursDirty = true;
    this.hours.update((rows) => rows.map((r, i) => (i === index ? { ...r, ...patch, changed: true } : r)));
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
      if (JSON.stringify(w) !== this.saved.workAddress) {
        payload['workAddress'] = { ...w, additionalInfo: w.additionalInfo.trim() || null };
      }
    }
    const years = this.yearsExperience;
    if (years !== null && years >= 0 && years !== this.saved.yearsExperience) payload['yearsExperience'] = years;
    if (this.onCall !== this.saved.onCall) payload['onCall'] = this.onCall;
    const rows = this.hours();
    // Envoyés seulement s'ils ont été modifiés : l'astreinte et les créneaux multiples existants sont préservés.
    if (this.hoursDirty) {
      if (!rows.some((r) => r.open)) {
        this.companyError.set('dashboard.profileHome.errors.hours');
        return;
      }
      if (rows.some((r) => r.open && r.start >= r.end)) {
        this.companyError.set('dashboard.profileHome.errors.hours');
        return;
      }
      payload['openingHours'] = {
        days: rows.map((r) => {
          const saved = this.savedDays.find((x) => x.day === r.day);
          if (saved && !r.changed) return saved;
          return {
            day: r.day,
            closed: !r.open,
            onCall: saved?.onCall ?? false,
            intervals: r.open ? [{ start: r.start, end: r.end }] : [],
          };
        }),
      };
    }
    if (!Object.keys(payload).length) return;
    this.savingCompany.set(true);
    try {
      await firstValueFrom(this.userApi.patchProfessional(d.id, payload));
      this.savedSiret = this.siret.replaceAll(/\s/g, '') || this.savedSiret;
      this.hoursDirty = false;
      this.saved.workAddress = JSON.stringify(this.workAddress);
      this.saved.yearsExperience = this.yearsExperience;
      this.saved.onCall = this.onCall;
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

  onDocSelected(event: Event, target: { file: File | null }): void {
    target.file = (event.target as HTMLInputElement).files?.[0] ?? null;
  }

  async saveDocument(kind: 'rcPro' | 'other', input: HTMLInputElement): Promise<void> {
    const d = this.data();
    const doc = kind === 'rcPro' ? this.rcPro : this.other;
    const name = kind === 'rcPro' ? 'Attestation RC Pro' : doc.name.trim();
    if (!d || !doc.file || !name || !doc.expiry) {
      this.companyError.set('dashboard.profileHome.errors.document');
      return;
    }
    this.companyError.set(null);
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
      const expired = (err as { error?: { code?: string } })?.error?.code === 'RC_PRO_EXPIRED';
      this.companyError.set(expired ? 'dashboard.profileHome.errors.rcProExpired' : 'dashboard.profileHome.errors.document');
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
