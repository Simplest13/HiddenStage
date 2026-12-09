import type { CSSProperties } from 'react'
import ArrowLeft from 'kubai-icons-react/icons/arrow-left'
import ArrowRight from 'kubai-icons-react/icons/arrow-right'
import ArrowUpRight from 'kubai-icons-react/icons/arrow-up-right'
import Award from 'kubai-icons-react/icons/award'
import Bell from 'kubai-icons-react/icons/bell'
import Briefcase from 'kubai-icons-react/icons/briefcase'
import Building from 'kubai-icons-react/icons/building'
import Calendar from 'kubai-icons-react/icons/calendar'
import CalendarCheck from 'kubai-icons-react/icons/calendar-check'
import CalendarDays from 'kubai-icons-react/icons/calendar-days'
import Camera from 'kubai-icons-react/icons/camera'
import ChevronDown from 'kubai-icons-react/icons/chevron-down'
import CircleAlert from 'kubai-icons-react/icons/circle-alert'
import CircleCheck from 'kubai-icons-react/icons/circle-check'
import CircleX from 'kubai-icons-react/icons/circle-x'
import ClipboardCheck from 'kubai-icons-react/icons/clipboard-check'
import CreditCard from 'kubai-icons-react/icons/credit-card'
import ExternalLink from 'kubai-icons-react/icons/external-link'
import FileText from 'kubai-icons-react/icons/file-text'
import Flower from 'kubai-icons-react/icons/flower'
import Globe from 'kubai-icons-react/icons/globe'
import LayoutDashboard from 'kubai-icons-react/icons/layout-dashboard'
import ListChecks from 'kubai-icons-react/icons/list-checks'
import LockKeyhole from 'kubai-icons-react/icons/lock-keyhole'
import LogOut from 'kubai-icons-react/icons/log-out'
import Mail from 'kubai-icons-react/icons/mail'
import MapPin from 'kubai-icons-react/icons/map-pin'
import Menu from 'kubai-icons-react/icons/menu'
import MessageCircle from 'kubai-icons-react/icons/message-circle'
import Moon from 'kubai-icons-react/icons/moon'
import Music from 'kubai-icons-react/icons/music'
import Network from 'kubai-icons-react/icons/network'
import Paperclip from 'kubai-icons-react/icons/paperclip'
import Phone from 'kubai-icons-react/icons/phone'
import Play from 'kubai-icons-react/icons/play'
import Quote from 'kubai-icons-react/icons/quote'
import Receipt from 'kubai-icons-react/icons/receipt'
import Search from 'kubai-icons-react/icons/search'
import Settings from 'kubai-icons-react/icons/settings'
import Shield from 'kubai-icons-react/icons/shield'
import ShieldCheck from 'kubai-icons-react/icons/shield-check'
import Sparkles from 'kubai-icons-react/icons/sparkles'
import Star from 'kubai-icons-react/icons/star'
import Sun from 'kubai-icons-react/icons/sun'
import UserRound from 'kubai-icons-react/icons/user-round'
import Users from 'kubai-icons-react/icons/users'
import Video from 'kubai-icons-react/icons/video'

const iconComponents = {
  arrowLeft: ArrowLeft,
  arrowRight: ArrowRight,
  arrowUpRight: ArrowUpRight,
  award: Award,
  bell: Bell,
  briefcase: Briefcase,
  building: Building,
  calendar: Calendar,
  calendarCheck: CalendarCheck,
  calendarDays: CalendarDays,
  camera: Camera,
  chevronDown: ChevronDown,
  circleAlert: CircleAlert,
  circleCheck: CircleCheck,
  close: CircleX,
  clipboardCheck: ClipboardCheck,
  creditCard: CreditCard,
  externalLink: ExternalLink,
  fileText: FileText,
  flower: Flower,
  globe: Globe,
  layoutDashboard: LayoutDashboard,
  listChecks: ListChecks,
  lock: LockKeyhole,
  logOut: LogOut,
  mail: Mail,
  mapPin: MapPin,
  menu: Menu,
  message: MessageCircle,
  moon: Moon,
  music: Music,
  network: Network,
  paperclip: Paperclip,
  phone: Phone,
  play: Play,
  quote: Quote,
  receipt: Receipt,
  search: Search,
  settings: Settings,
  shield: Shield,
  shieldCheck: ShieldCheck,
  sparkles: Sparkles,
  star: Star,
  sun: Sun,
  user: UserRound,
  users: Users,
  video: Video,
}

export type IconName = keyof typeof iconComponents

export function Icon({
  name,
  size = 18,
  color = 'currentColor',
  className,
  style,
}: {
  name: IconName
  size?: number
  color?: string
  className?: string
  style?: CSSProperties
}) {
  const IconComponent = iconComponents[name]
  return <IconComponent size={size} color={color} className={className} style={style} aria-hidden="true" focusable="false" />
}
