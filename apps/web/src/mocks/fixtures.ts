/**
 * DEMONSTRATION FIXTURES — synthetic data only.
 * Every value here is invented for interface development. Nothing is a
 * real patient, real measurement, real model output or real transfer.
 * Consumers receive these wrapped as { source: 'demo' } and must label them.
 */
import type {
  AIResult,
  AppNotification,
  AuditEvent,
  FollowUp,
  GrievanceDraft,
  HealthGoal,
  MedicalRecord,
  MedicationRecord,
  Scheme,
  SessionUser,
  ShareGrant,
  Study,
  Transfer,
  WoundEntry,
} from '@/types/domain'

const now = Date.now()
const day = 86_400_000
const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString()

export const DEMO_DISCLAIMER = 'AI-assisted research output - requires qualified professional review'

export function demoUser(role: SessionUser['roles'][number] = 'patient'): SessionUser {
  const names: Record<string, string> = {
    patient: 'Demo Patient',
    clinician: 'Dr. Demo Specialist',
    chw: 'Demo Health Worker',
    facility_operator: 'Demo Facility Operator',
    facility_admin: 'Demo Facility Admin',
  }
  return {
    id: 'demo-user-0001',
    displayName: names[role] ?? 'Demo User',
    email: 'demo@example.invalid',
    emailVerified: true,
    roles: [role],
    facilities: role === 'patient' ? [] : [{ facilityId: 'fac-demo-01', facilityName: 'Demo Taluk Hospital (synthetic)', roles: [role] }],
    mfaEnrolled: false,
  }
}

export const demoStudies: Study[] = [
  {
    id: 'study-demo-001',
    facilityId: 'fac-demo-01',
    patientRef: 'PSEUDO-7F3A',
    studyInstanceUid: '1.2.826.0.1.3680043.8.498.10442',
    modalitySummary: ['CT'],
    bodyPart: 'CHEST',
    studyDate: iso(-2 * day),
    description: 'Synthetic CT Chest — test study',
    seriesCount: 3,
    instanceCount: 412,
    totalBytes: 214_958_080,
    status: 'complete',
    validationWarnings: [],
    series: [
      { id: 's1', seriesInstanceUid: '1.2.826.0.1.3680043.8.498.10442.1', modality: 'CT', description: 'Axial 1.25mm', instanceCount: 290 },
      { id: 's2', seriesInstanceUid: '1.2.826.0.1.3680043.8.498.10442.2', modality: 'CT', description: 'Coronal reformat', instanceCount: 92 },
      { id: 's3', seriesInstanceUid: '1.2.826.0.1.3680043.8.498.10442.3', modality: 'CT', description: 'Scout', instanceCount: 30 },
    ],
  },
  {
    id: 'study-demo-002',
    facilityId: 'fac-demo-01',
    patientRef: 'PSEUDO-19C2',
    studyInstanceUid: '1.2.826.0.1.3680043.8.498.20981',
    modalitySummary: ['DX'],
    bodyPart: 'CHEST',
    studyDate: iso(-1 * day),
    description: 'Synthetic chest radiograph — PA',
    seriesCount: 1,
    instanceCount: 1,
    totalBytes: 9_437_184,
    status: 'warnings',
    validationWarnings: ['Missing optional tag: BodyPartExamined'],
  },
  {
    id: 'study-demo-003',
    facilityId: 'fac-demo-01',
    patientRef: 'PSEUDO-A804',
    studyInstanceUid: '1.2.826.0.1.3680043.8.498.33017',
    modalitySummary: ['MR'],
    bodyPart: 'BRAIN',
    studyDate: iso(-5 * day),
    description: 'Synthetic MRI Brain — multi-sequence',
    seriesCount: 4,
    instanceCount: 640,
    totalBytes: 168_820_736,
    status: 'complete',
    validationWarnings: [],
  },
]

export const demoTransfers: Transfer[] = [
  {
    id: 'tx-demo-7781',
    studyId: 'study-demo-001',
    studyDescription: 'Synthetic CT Chest — test study',
    sourceFacility: 'Demo Taluk Hospital',
    destination: 'Demo Tertiary Radiology Centre',
    recipientName: 'Dr. Demo Specialist',
    status: 'PAUSED',
    totalBytes: 214_958_080,
    transferredBytes: 131_072_000,
    verifiedBytes: 131_072_000,
    throughputBps: 0,
    missingChunks: 80,
    totalChunks: 205,
    retryCount: 2,
    expectedSha256: '9f2c4e1ab7d03c55e8a1f0b6c2d94e7a3b18f6c0d5e29a7b4c81f3e6d0a2b975',
    integrity: 'pending',
    reviewStatus: 'not_started',
    path: 'relay',
    createdAt: iso(-3 * 3600_000),
    updatedAt: iso(-12 * 60_000),
  },
  {
    id: 'tx-demo-7764',
    studyId: 'study-demo-003',
    studyDescription: 'Synthetic MRI Brain — multi-sequence',
    sourceFacility: 'Demo Taluk Hospital',
    destination: 'Demo Neuro Imaging Unit',
    recipientName: 'Dr. Demo Neuroradiologist',
    status: 'RECEIVED',
    totalBytes: 168_820_736,
    transferredBytes: 168_820_736,
    verifiedBytes: 168_820_736,
    missingChunks: 0,
    totalChunks: 161,
    retryCount: 0,
    expectedSha256: '4b7e1d93c0a2f5e86d17b3c94a0e2f58c61d7b9e3a40f2c85d16e7b9a3c0d4f1',
    computedSha256: '4b7e1d93c0a2f5e86d17b3c94a0e2f58c61d7b9e3a40f2c85d16e7b9a3c0d4f1',
    integrity: 'verified',
    reviewStatus: 'not_started',
    path: 'relay',
    createdAt: iso(-1 * day),
    updatedAt: iso(-20 * 3600_000),
  },
  {
    id: 'tx-demo-7702',
    studyId: 'study-demo-002',
    studyDescription: 'Synthetic chest radiograph — PA',
    sourceFacility: 'Demo Taluk Hospital',
    destination: 'Demo Tertiary Radiology Centre',
    recipientName: 'Dr. Demo Specialist',
    status: 'ACKNOWLEDGED',
    totalBytes: 9_437_184,
    transferredBytes: 9_437_184,
    verifiedBytes: 9_437_184,
    missingChunks: 0,
    totalChunks: 9,
    retryCount: 1,
    expectedSha256: 'c03e9a7f12b4d6e8a0c2e4f6a8b0d2c4e6f8a0b2c4d6e8f0a2b4c6d8e0f2a4b6',
    computedSha256: 'c03e9a7f12b4d6e8a0c2e4f6a8b0d2c4e6f8a0b2c4d6e8f0a2b4c6d8e0f2a4b6',
    integrity: 'verified',
    receiptAcknowledgedAt: iso(-2 * day + 3600_000),
    receiptAcknowledgedBy: 'Dr. Demo Specialist',
    reviewStatus: 'reviewed',
    path: 'webrtc',
    createdAt: iso(-2 * day),
    updatedAt: iso(-2 * day + 3600_000),
  },
]

export const demoRecords: MedicalRecord[] = [
  { id: 'rec-1', title: 'Discharge summary (synthetic)', category: 'discharge_summary', folder: 'Hospital visits', facility: 'Demo Taluk Hospital', recordDate: iso(-40 * day), uploadedAt: iso(-39 * day), mimeType: 'application/pdf', byteSize: 482_133, ocrStatus: 'extracted', tags: ['inpatient'], extractedFields: [{ key: 'Facility', value: 'Demo Taluk Hospital' }, { key: 'Date of discharge', value: new Date(now - 40 * day).toLocaleDateString() }, { key: 'Attending', value: 'Dr. Demo (synthetic)' }] },
  { id: 'rec-2', title: 'Prescription — follow-up visit', category: 'prescription', folder: 'Prescriptions', facility: 'Demo PHC', recordDate: iso(-12 * day), uploadedAt: iso(-12 * day), mimeType: 'image/jpeg', byteSize: 1_203_441, ocrStatus: 'pending', tags: [] },
  { id: 'rec-3', title: 'Synthetic CT Chest — study reference', category: 'imaging', folder: 'Imaging', facility: 'Demo Taluk Hospital', recordDate: iso(-2 * day), uploadedAt: iso(-2 * day), mimeType: 'application/dicom', byteSize: 214_958_080, ocrStatus: 'not_requested', tags: ['DICOM'] },
  { id: 'rec-4', title: 'Blood test report (synthetic)', category: 'lab', folder: 'Lab reports', facility: 'Demo Diagnostics', recordDate: iso(-20 * day), uploadedAt: iso(-19 * day), mimeType: 'application/pdf', byteSize: 220_510, ocrStatus: 'extracted', tags: ['lab'], extractedFields: [{ key: 'Lab', value: 'Demo Diagnostics' }, { key: 'Collected', value: new Date(now - 20 * day).toLocaleDateString() }] },
  { id: 'rec-5', title: 'Wound photo — left ankle', category: 'image', folder: 'WoundLens', recordDate: iso(-3 * day), uploadedAt: iso(-3 * day), mimeType: 'image/jpeg', byteSize: 2_841_002, ocrStatus: 'not_requested', tags: ['wound'] },
]

export const demoShares: ShareGrant[] = [
  { id: 'share-1', recordIds: ['rec-1', 'rec-4'], recipient: 'dr.demo@example.invalid', recipientRole: 'clinician', purpose: 'Specialist consultation', createdAt: iso(-5 * day), expiresAt: iso(2 * day) },
  { id: 'share-2', recordIds: ['rec-2'], recipient: 'caregiver@example.invalid', recipientRole: 'caregiver', purpose: 'Medication support', createdAt: iso(-15 * day), expiresAt: iso(-1 * day), revokedAt: iso(-3 * day) },
]

export const demoFollowUps: FollowUp[] = [
  { id: 'fu-1', title: 'Wound dressing review', dueAt: iso(1 * day + 4 * 3600_000), kind: 'appointment', status: 'upcoming', facility: 'Demo PHC' },
  { id: 'fu-2', title: 'Specialist teleconsult (synthetic)', dueAt: iso(4 * day), kind: 'referral', status: 'upcoming', facility: 'Demo Tertiary Radiology Centre' },
  { id: 'fu-3', title: 'Upload new wound photo', dueAt: iso(2 * day), kind: 'reminder', status: 'upcoming' },
  { id: 'fu-4', title: 'Lab sample collection', dueAt: iso(-6 * day), kind: 'appointment', status: 'done', facility: 'Demo Diagnostics' },
]

export const demoMedications: MedicationRecord[] = [
  { id: 'med-1', name: 'Medication A (synthetic)', dosage: 'As prescribed', schedule: 'Morning · after food', prescribedBy: 'Dr. Demo (synthetic)', nextReminder: iso(14 * 3600_000) },
  { id: 'med-2', name: 'Medication B (synthetic)', dosage: 'As prescribed', schedule: 'Night', prescribedBy: 'Dr. Demo (synthetic)', nextReminder: iso(5 * 3600_000) },
]

export const demoGoals: HealthGoal[] = [
  { id: 'g1', label: 'Walk', target: 30, progress: 18, unit: 'min' },
  { id: 'g2', label: 'Water', target: 8, progress: 5, unit: 'glasses' },
  { id: 'g3', label: 'Medication taken', target: 2, progress: 1, unit: 'doses' },
]

export const demoNotifications: AppNotification[] = [
  { id: 'n1', title: 'Transfer paused — network unavailable', body: 'Synthetic CT Chest is queued locally. 80 chunks remain.', kind: 'transfer', createdAt: iso(-12 * 60_000), read: false },
  { id: 'n2', title: 'Integrity verified', body: 'Synthetic MRI Brain — SHA-256 matched expected manifest digest.', kind: 'transfer', createdAt: iso(-20 * 3600_000), read: false },
  { id: 'n3', title: 'Follow-up tomorrow', body: 'Wound dressing review at Demo PHC.', kind: 'reminder', createdAt: iso(-2 * 3600_000), read: true },
  { id: 'n4', title: 'New sign-in', body: 'A new session started on this browser.', kind: 'security', createdAt: iso(-26 * 3600_000), read: true },
]

export const demoAudit: AuditEvent[] = [
  { id: 'a1', actor: 'Demo Facility Operator', action: 'study.import', resourceType: 'study', resourceId: 'study-demo-001', facility: 'Demo Taluk Hospital', eventTime: iso(-3.2 * 3600_000), outcome: 'success', requestId: 'req-demo-01' },
  { id: 'a2', actor: 'Demo Facility Operator', action: 'transfer.create', resourceType: 'transfer', resourceId: 'tx-demo-7781', facility: 'Demo Taluk Hospital', eventTime: iso(-3 * 3600_000), outcome: 'success', requestId: 'req-demo-02' },
  { id: 'a3', actor: 'system', action: 'transfer.paused_network', resourceType: 'transfer', resourceId: 'tx-demo-7781', eventTime: iso(-12 * 60_000), outcome: 'failure', requestId: 'req-demo-03' },
  { id: 'a4', actor: 'system', action: 'transfer.verify', resourceType: 'transfer', resourceId: 'tx-demo-7764', eventTime: iso(-20 * 3600_000), outcome: 'success', requestId: 'req-demo-04' },
  { id: 'a5', actor: 'Dr. Demo Specialist', action: 'transfer.acknowledge', resourceType: 'transfer', resourceId: 'tx-demo-7702', eventTime: iso(-2 * day + 3600_000), outcome: 'success', requestId: 'req-demo-05' },
  { id: 'a6', actor: 'Unknown user', action: 'study.read', resourceType: 'study', resourceId: 'study-other-facility', eventTime: iso(-30 * 3600_000), outcome: 'denied', requestId: 'req-demo-06' },
]

/** Demo wound entries: images are neutral generated placeholders, not photos. */
export const demoWounds: WoundEntry[] = [
  { id: 'w1', capturedAt: iso(-17 * day), location: 'Left ankle — lateral', imageUrl: '', scaleReference: true, quality: 'good' },
  { id: 'w2', capturedAt: iso(-10 * day), location: 'Left ankle — lateral', imageUrl: '', scaleReference: true, quality: 'good' },
  { id: 'w3', capturedAt: iso(-3 * day), location: 'Left ankle — lateral', imageUrl: '', scaleReference: false, quality: 'retake_suggested' },
]

/** Synthetic visible-area series for the timeline chart (demo only). */
export const demoWoundAreaSeries = [
  { date: iso(-17 * day), areaCm2: 6.1 },
  { date: iso(-10 * day), areaCm2: 5.2 },
]

export const demoAIResult: AIResult = {
  jobId: 'job-demo-0042',
  modelId: 'demo-unet-wound',
  modelVersion: '0.0.0-fixture',
  taskName: 'wound_segmentation',
  inputRef: 'rec-5',
  preprocessingVersion: 'fixture',
  timestamp: iso(-3 * day),
  status: 'succeeded',
  findings: [{ label: 'Visible wound region outlined (fixture)' }],
  outputArtifacts: [],
  qualityWarnings: ['No scale reference detected — area not estimated.'],
  disclaimer: DEMO_DISCLAIMER,
  measurements: { scaleReferenceDetected: false },
}

/**
 * Scheme catalogue seed. Names and official portals come from the dossier
 * (§9, §20). Descriptions are intentionally general and MUST be checked
 * against the official portal before publishing — lastVerified is null
 * until a human verifies the source.
 */
export const schemeCatalogue: Scheme[] = [
  {
    id: 'pmjay',
    name: 'Ayushman Bharat PM-JAY',
    level: 'central',
    summary: 'A central government health assurance scheme that supports hospital treatment costs for eligible families at empanelled hospitals.',
    benefits: ['Support for listed secondary and tertiary hospitalisation procedures at empanelled hospitals', 'Eligibility is determined by the scheme authority'],
    potentialEligibility: ['Families identified under the scheme’s official criteria', 'Check your status on the official beneficiary portal'],
    documents: ['Government photo identity (e.g. Aadhaar)', 'Ration card or family identity document', 'Mobile number for verification'],
    officialUrl: 'https://beneficiary.nha.gov.in',
    sourceName: 'National Health Authority — beneficiary portal',
    lastVerified: null,
  },
  {
    id: 'abark',
    name: 'Ayushman Bharat Arogya Karnataka',
    level: 'state',
    state: 'Karnataka',
    summary: 'Karnataka’s state health assurance programme, delivered alongside PM-JAY, for treatment at participating facilities.',
    benefits: ['Treatment support at participating public and empanelled facilities', 'Referral pathway rules may apply'],
    potentialEligibility: ['Residents of Karnataka meeting the programme’s criteria'],
    documents: ['Aadhaar', 'Ration card', 'Referral letter where required'],
    officialUrl: 'https://bengaluruurban.nic.in/en/healthdept/ayushman-bharth-arogya-karnataka/',
    sourceName: 'Bengaluru Urban district — Health department page',
    lastVerified: null,
  },
  {
    id: 'pmbjp',
    name: 'Pradhan Mantri Bhartiya Janaushadhi Pariyojana (PMBJP)',
    level: 'central',
    summary: 'Provides access to quality generic medicines through Janaushadhi Kendras.',
    benefits: ['Generic medicines available at Janaushadhi Kendras', 'Store locator on the official portal'],
    potentialEligibility: ['Open to the public — no enrolment typically required'],
    documents: ['Prescription for prescription medicines'],
    officialUrl: 'https://janaushadhi.gov.in',
    sourceName: 'PMBI — Janaushadhi official portal',
    lastVerified: null,
  },
  {
    id: 'nhm-free',
    name: 'NHM Free Drugs and Diagnostics Service Initiatives',
    level: 'central',
    summary: 'National Health Mission initiatives supporting free essential medicines and diagnostics at public health facilities.',
    benefits: ['Essential medicines and diagnostics at public facilities, as available locally'],
    potentialEligibility: ['Patients attending public health facilities'],
    documents: ['Facility registration / OPD slip'],
    officialUrl: 'https://nhm.gov.in',
    sourceName: 'National Health Mission',
    lastVerified: null,
  },
  {
    id: 'pmndp',
    name: 'Pradhan Mantri National Dialysis Programme',
    level: 'central',
    summary: 'Supports dialysis services at district hospitals under the National Health Mission.',
    benefits: ['Dialysis services at participating district facilities'],
    potentialEligibility: ['Patients requiring dialysis — facility determines eligibility and charges'],
    documents: ['Medical referral', 'Identity proof', 'Income/BPL documents where applicable'],
    officialUrl: 'https://pmndp.mohfw.gov.in/en',
    sourceName: 'Ministry of Health and Family Welfare — PMNDP',
    lastVerified: null,
  },
  {
    id: 'ran',
    name: 'Rashtriya Arogya Nidhi',
    level: 'central',
    summary: 'Financial assistance for treatment of specified life-threatening illnesses at listed government hospitals.',
    benefits: ['One-time financial assistance, subject to official approval'],
    potentialEligibility: ['Criteria set by the scheme; verify on official portal'],
    documents: ['Application form', 'Income certificate', 'Treatment cost estimate from the hospital'],
    officialUrl: 'https://rashtriyaarogyakosh.in',
    sourceName: 'Rashtriya Arogya Nidhi portal',
    lastVerified: null,
  },
]

export const demoGrievances: GrievanceDraft[] = [
  { id: 'gr-1', type: 'hygiene', category: 'Sanitation', description: 'Draft: washroom near OPD needs cleaning (synthetic example).', createdAt: iso(-4 * day), status: 'filed_externally', officialReference: 'USER-ENTERED-REF-001' },
]
