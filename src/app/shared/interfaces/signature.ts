export type SignatureKind = 'quote' | 'completion-report' | 'levee';
export type SignerRole = 'PRO' | 'CLIENT';

export interface SignatureConsent {
  name: string;
  text: string;
  required: boolean;
}

/** Réponse de `GET /signatures/:kind/:targetId` : le document figé et ce que l'utilisateur doit accepter. */
export interface SignatureView {
  reference: string;
  version: number;
  variant: string | null;
  sha256: string;
  role: SignerRole;
  canSign: boolean;
  signerName: string;
  maskedEmail: string;
  consents: SignatureConsent[];
  signatures: {
    role: SignerRole;
    name: string;
    signedAt: string;
    consents: (SignatureConsent & { accepted: boolean })[];
  }[];
}

export type SignatureInput = { method: 'DRAWN'; image: string } | { method: 'TYPED'; text: string };

export interface SignPayload {
  code: string;
  sha256: string;
  consents: Record<string, boolean>;
  signature: SignatureInput;
}

/** Dossier de preuve, réservé à l'administration. */
export interface SignatureEvidence {
  documents: {
    id: string;
    version: number;
    status: string;
    variant: string | null;
    createdAt: string;
    files: { id: string; stage: string; sha256: string; createdAt: string; url: string }[];
  }[];
  events: {
    id: string;
    type: string;
    createdAt: string;
    documentVersion: number | null;
    documentSha256: string | null;
    actorName: string | null;
    actorEmail: string | null;
    actorRole: SignerRole | null;
    ip: string | null;
    userAgent: string | null;
    consents: (SignatureConsent & { accepted: boolean })[] | null;
    signatureText: string | null;
    signatureImageUrl: string | null;
  }[];
}
