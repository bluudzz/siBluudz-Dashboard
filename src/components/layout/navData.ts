import {
  LayoutGrid,
  Star,
  Settings,
  ShieldCheck,
  Receipt,
  Sparkles,
  Download,
  Mail,
  Workflow,
  Gamepad2,
  PawPrint,
  Sun,
} from 'lucide-react'

interface NavItem {
  title: string
  id: string
  icon: React.ComponentType<{ className?: string }>
  badge?: string
  description: string
  adminOnly?: boolean
}

export interface NavSection {
  title: string
  adminOnly?: boolean
  items: NavItem[]
}

export const navigationSections: NavSection[] = [
  {
    title: 'Mission Control',
    items: [
      {
        title: 'App Launcher',
        id: 'overview',
        icon: LayoutGrid,
        badge: 'Home',
        description: 'Menu utama kotak icon ala smartphone',
      },
      {
        title: 'Favorit Pinned',
        id: 'favorites',
        icon: Star,
        badge: undefined,
        description: 'Tool dan project yang paling sering dibuka',
      },
    ],
  },
  {
    title: 'Aplikasi',
    items: [
      {
        title: 'AI Generator',
        id: 'ai-generator',
        icon: Sparkles,
        badge: 'AI',
        description: 'Generate prompt, struktur invoice & follow-up',
      },
      {
        title: 'Downloader',
        id: 'downloader',
        icon: Download,
        badge: 'Media',
        description: 'Unduh video, foto, reel & story dari TikTok dan Instagram',
      },
      {
        title: 'Auto Workflow',
        id: 'automation',
        icon: Workflow,
        badge: 'Bot',
        description: 'Visual automation drag & drop ala n8n untuk bot otonom',
      },
      {
        title: 'Invoice',
        id: 'invoice',
        icon: Receipt,
        badge: 'App',
        description: 'Daftar riwayat tagihan & editor invoice / penawaran PDF',
      },
      {
        title: 'Email Manager',
        id: 'email-manager',
        icon: Mail,
        badge: 'IMAP',
        description: 'Kelola akun email dan baca inbox melalui IMAP TLS',
      },
    ],
  },
  {
    title: 'Panel Admin',
    adminOnly: true,
    items: [
      {
        title: 'Pet Garden Realms',
        id: 'pet-garden-admin',
        icon: PawPrint,
        badge: 'Roblox',
        description: 'Live balancing Pet, Weight, Egg Drops, Senjata, Boss & Remote Admin Pet Garden Realms',
        adminOnly: true,
      },
      {
        title: 'siBluudz Hub',
        id: 'sibluudz-hub',
        icon: Gamepad2,
        badge: 'Hub',
        description: 'Kelola license key, status game, bot online & pengaturan Discord siBluudz Hub',
        adminOnly: true,
      },
      {
        title: 'Relight Studio',
        id: 'relight-admin',
        icon: Sun,
        badge: 'Web',
        description: 'Kelola akun klien, kuota, tampilan & sample relight.sibluudz.my.id',
        adminOnly: true,
      },
    ],
  },
  {
    title: 'Sistem Pribadi',
    items: [
      {
        title: 'Security Vault',
        id: 'security',
        icon: ShieldCheck,
        badge: undefined,
        description: 'API keys, password vault & 2FA',
      },
      {
        title: 'Pengaturan',
        id: 'settings',
        icon: Settings,
        badge: undefined,
        description: 'Preferensi profil, tema tampilan & kontrol sistem',
      },
    ],
  },
]
