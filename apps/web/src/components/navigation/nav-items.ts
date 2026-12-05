import {
  Bell,
  Bot,
  BrainCircuit,
  Building2,
  CalendarClock,
  Camera,
  FilePlus2,
  FileText,
  FolderHeart,
  HeartHandshake,
  Landmark,
  LayoutDashboard,
  MonitorDot,
  Radio,
  ScanLine,
  Settings,
  ShieldCheck,
  Stethoscope,
  Target,
  Upload,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import type { MessageKey } from '@/locales/en'

export interface NavItem {
  to: string
  key: MessageKey
  icon: LucideIcon
  end?: boolean
}

export interface NavGroup {
  groupKey: MessageKey
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    groupKey: 'nav.overview',
    items: [{ to: '/app', key: 'nav.dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    groupKey: 'nav.medicalIntelligence',
    items: [
      { to: '/app/woundlens', key: 'nav.woundlens', icon: Camera },
      { to: '/app/radiology', key: 'nav.radiology', icon: BrainCircuit },
      { to: '/app/viewer', key: 'nav.viewer', icon: MonitorDot },
      { to: '/app/assistant', key: 'nav.assistant', icon: Bot },
    ],
  },
  {
    groupKey: 'nav.connectedCare',
    items: [
      { to: '/app/carelink', key: 'nav.carelink', icon: Radio },
      { to: '/app/specialists', key: 'nav.specialists', icon: Stethoscope },
      { to: '/app/healthbridge', key: 'nav.healthbridge', icon: FolderHeart },
      { to: '/app/schemebridge', key: 'nav.schemebridge', icon: Landmark },
      { to: '/app/communitycare', key: 'nav.communitycare', icon: HeartHandshake },
    ],
  },
  {
    groupKey: 'nav.personal',
    items: [
      { to: '/app/appointments', key: 'nav.appointments', icon: CalendarClock },
      { to: '/app/goals', key: 'nav.goals', icon: Target },
      { to: '/app/notifications', key: 'nav.notifications', icon: Bell },
      { to: '/app/profile', key: 'nav.profile', icon: UserRound },
      { to: '/app/privacy', key: 'nav.privacy', icon: ShieldCheck },
      { to: '/app/settings', key: 'nav.settings', icon: Settings },
    ],
  },
  {
    groupKey: 'nav.workspace',
    items: [
      { to: '/app/clinician', key: 'nav.clinician', icon: Stethoscope },
      { to: '/app/facility', key: 'nav.facility', icon: Building2 },
    ],
  },
]

export const SCAN_SHEET_ACTIONS = [
  {
    to: '/app/woundlens?mode=camera',
    title: 'Capture wound photo',
    subtitle: 'Guided camera capture with scale reference',
    icon: Camera,
  },
  {
    to: '/app/radiology?mode=cxr',
    title: 'Upload chest X-ray',
    subtitle: '2D radiograph technical check & routing',
    icon: ScanLine,
  },
  {
    to: '/app/radiology?mode=dicom',
    title: 'Import DICOM study',
    subtitle: 'Preserve Study/Series/SOP UIDs for relay',
    icon: Upload,
  },
  {
    to: '/app/healthbridge?action=upload',
    title: 'Upload medical report',
    subtitle: 'Store PDF or summary in HealthBridge',
    icon: FilePlus2,
  },
  {
    to: '/app/healthbridge?action=scan',
    title: 'Scan document',
    subtitle: 'Capture prescription or lab sheet for OCR',
    icon: FileText,
  },
] as const
