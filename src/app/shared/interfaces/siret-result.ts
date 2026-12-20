export interface SiretResult {
  valid: boolean;
  companyName?: string;
  /** Tous les noms officiels acceptés (nom commercial, enseigne, raison sociale, nom civil). */
  companyNames?: string[];
  closed?: boolean;
}
