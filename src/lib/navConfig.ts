import {
  Clapperboard,
  Compass,
  FolderOpen,
  Image as ImageIcon,
  Search,
  SlidersHorizontal,
  Tag,
  Wallet,
} from 'lucide-react';
import type React from 'react';

export type AppRoute = 'home' | 'image' | 'video' | 'library' | 'pricing' | 'wallet';
export type NavItemId = AppRoute | 'search' | 'settings';
export type NavGroupId = 'workspace' | 'billing' | 'system';

export interface NavItemDef {
  id: NavItemId;
  label: string;
  shortLabel: string;
  description: string;
  group: NavGroupId;
  kind: 'route' | 'action';
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

export const ALL_NAV_ITEMS: NavItemDef[] = [
  {
    id: 'home',
    label: 'Explore',
    shortLabel: 'Explore',
    description: 'Home showcase and prompt bar',
    group: 'workspace',
    kind: 'route',
    icon: Compass,
  },
  {
    id: 'image',
    label: 'Image Studio',
    shortLabel: 'Image',
    description: 'Generate stills with dynamic models',
    group: 'workspace',
    kind: 'route',
    icon: ImageIcon,
  },
  {
    id: 'video',
    label: 'Video Studio',
    shortLabel: 'Video',
    description: 'Create video clips with motion controls',
    group: 'workspace',
    kind: 'route',
    icon: Clapperboard,
  },
  {
    id: 'library',
    label: 'Library',
    shortLabel: 'Library',
    description: 'View generated media and active jobs',
    group: 'workspace',
    kind: 'route',
    icon: FolderOpen,
  },
  {
    id: 'pricing',
    label: 'Pricing',
    shortLabel: 'Pricing',
    description: 'Credits & real generation estimates in taka',
    group: 'billing',
    kind: 'route',
    icon: Tag,
  },
  {
    id: 'wallet',
    label: 'Wallet & Top-up',
    shortLabel: 'Wallet',
    description: 'Balance, bKash/Nagad top-ups & ledger',
    group: 'billing',
    kind: 'route',
    icon: Wallet,
  },
  {
    id: 'search',
    label: 'Search Models',
    shortLabel: 'Search',
    description: 'Quickly find video and image engines',
    group: 'system',
    kind: 'action',
    icon: Search,
  },
  {
    id: 'settings',
    label: 'Settings',
    shortLabel: 'Settings',
    description: 'Configure shortcuts & account',
    group: 'system',
    kind: 'action',
    icon: SlidersHorizontal,
  },
];

export const NAV_ITEM_MAP: Record<NavItemId, NavItemDef> = ALL_NAV_ITEMS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<NavItemId, NavItemDef>,
);

export const NAV_GROUPS: { id: NavGroupId; label: string }[] = [
  { id: 'workspace', label: 'workspace' },
  { id: 'billing', label: 'billing' },
  { id: 'system', label: 'system' },
];

export const DEFAULT_BOTTOM_NAV: NavItemId[] = ['home', 'video', 'image', 'library', 'wallet'];
export const MIN_BOTTOM_NAV_ITEMS = 2;
export const MAX_BOTTOM_NAV_ITEMS = 5;

const STORAGE_KEY = 'boooqd_bottom_nav_v1';

export function loadBottomNavItems(): NavItemId[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_BOTTOM_NAV;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_BOTTOM_NAV;
    const valid = Array.from(
      new Set(
        parsed.filter(
          (id): id is NavItemId =>
            typeof id === 'string' && Object.prototype.hasOwnProperty.call(NAV_ITEM_MAP, id),
        ),
      ),
    ).slice(0, MAX_BOTTOM_NAV_ITEMS);
    if (valid.length < MIN_BOTTOM_NAV_ITEMS) return DEFAULT_BOTTOM_NAV;
    return valid;
  } catch {
    return DEFAULT_BOTTOM_NAV;
  }
}

export function saveBottomNavItems(items: NavItemId[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}
