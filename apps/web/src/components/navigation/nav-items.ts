import {
  Bell,
  Bot,
  BrainCircuit,
  CalendarClock,
  Camera,
  FilePlus2,
  FolderHeart,
  Landmark,
  LayoutDashboard,
  MonitorDot,
  QrCode,
  ScanLine,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Target,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import type { MessageKey } from '@/locales/en'

export interface NavItem {
  to: string
  key: MessageKey
  labelFallback?: string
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
      { to: '/app/healthbridge', key: 'nav.healthbridge', icon: FolderHeart },
      { to: '/app/passport', key: 'nav.passport', icon: QrCode },
      { to: '/app/specialists', key: 'nav.specialists', icon: Stethoscope },
      { to: '/app/schemebridge', key: 'nav.schemebridge', icon: Landmark },
      { to: '/app/grievances', key: 'nav.grievances', icon: ShieldAlert },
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
]

export const SCAN_SHEET_ACTIONS = [
  {
    to: '/app/woundlens?mode=camera',
    title: 'Check a wound photo',
    subtitle: 'Take photo or upload for real U-Net analysis',
    icon: Camera,
  },
  {
    to: '/app/radiology?mode=cxr',
    title: 'Check Chest X-ray',
    subtitle: 'Upload X-ray for AI heatmap & simple explanation',
    icon: ScanLine,
  },
  {
    to: '/app/viewer',
    title: 'Open Scan Viewer',
    subtitle: 'Zoom, pan, brightness & measure on DICOM / scans',
    icon: MonitorDot,
  },
  {
    to: '/app/healthbridge',
    title: 'Add Health Record',
    subtitle: 'Save lab reports or prescriptions securely',
    icon: FilePlus2,
  },
] as const
