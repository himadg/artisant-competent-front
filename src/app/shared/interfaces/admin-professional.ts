export interface AdminProfessionalListItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  createdAt: string;
  role: { code: string };
  professionalProfile: { companyName: string; isCmod: boolean } | null;
}
