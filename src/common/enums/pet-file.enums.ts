export enum VaccineType {
  MANDATORY = 'mandatory',
  OPTIONAL = 'optional',
  BOOSTER = 'booster',
}

export enum VaccineRecordStatus {
  DONE = 'done',
  PENDING = 'pending',
  CANCELLED = 'cancelled',
}

export enum PetDocumentType {
  VACCINATION_CERTIFICATE = 'vaccination_certificate',
  LAB_RESULT = 'lab_result',
  IMAGING = 'imaging',
  PRESCRIPTION = 'prescription',
  OTHER = 'other',
}

export enum PetTransferReason {
  SALE = 'sale',
  ADOPTION = 'adoption',
  FAMILY = 'family',
  CORRECTION = 'correction',
  OTHER = 'other',
}
