import { ChangeDetectionStrategy, Component } from '@angular/core';

import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoModule } from '@jsverse/transloco';
import { RegisterIndividual } from './individual/individual';
// Pré-inscription courte : l'ancien formulaire complet (./professional/professional) est conservé, non utilisé.
import { RegisterProfessionalShort } from './professional-short/professional-short';
import { RegisterSupplier } from './supplier/supplier';
import { UserType } from '../../../core/utils/common-utils';

@Component({
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslocoModule, RegisterIndividual, RegisterProfessionalShort, RegisterSupplier],
  templateUrl: './register.html',
  styleUrl: './register.scss',
})
export class RegisterPage {
  userType: UserType | null = null;

  constructor(route: ActivatedRoute) {
    route.queryParamMap.subscribe((params) => {
      const type = params.get('t') as UserType;
      this.userType = Object.values(UserType).includes(type) ? type : null;
    });
  }
}
