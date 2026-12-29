import React from 'react';
import { GoogleIcon } from '../components/GoogleIcon';

export type AppRoute = 'home' | 'image' | 'video' | 'library' | 'pricing' | 'wallet';
export type NavItemId = AppRoute | 'search' | 'settings';
export type NavGroupId = 'workspace' | 'billing' | 'system';

export type DockSurfaceStyle = 'frosted' | 'clear' | 'solid' | 'borderless';
export type DockLayoutStyle = 'floating' | 'compact' | 'full';
export type DockIndicatorStyle = 'pill' | 'dot' | 'bar' | 'none';
export type DockIconSize = 'sm' | 'md' | 'lg';
export type DockAccentColor = 'lime' | 'white' | 'blue' | 'mint';

export interface BottomDockPrefs {
  surface: DockSurfaceStyle;
  layout: DockLayoutStyle;
  indicator: DockIndicatorStyle;
  iconSize: DockIconSize;
  accent: DockAccentColor;
  showLabels: boolean;
  iconOverrides: Partial<Record<NavItemId, string>>;
}

export const DEFAULT_DOCK_PREFS: BottomDockPrefs = {
  surface: 'frosted',
  layout: 'floating',
  indicator: 'pill',
  iconSize: 'md',
  accent: 'lime',
  showLabels: false,
  iconOverrides: {},
};

export const DOCK_ACCENT_HEX: Record<DockAccentColor, { fg: string; soft: string; border: string; glow: string }> = {
  lime: {
    fg: '#D7FF00',
    soft: 'rgba(215, 255, 0, 0.16)',
    border: 'rgba(215, 255, 0, 0.36)',
    glow: 'rgba(215, 255, 0, 0.35)',
  },
  white: {
    fg: '#FFFFFF',
    soft: 'rgba(255, 255, 255, 0.14)',
    border: 'rgba(255, 255, 255, 0.34)',
    glow: 'rgba(255, 255, 255, 0.25)',
  },
  blue: {
    fg: '#8AB4F8',
    soft: 'rgba(138, 180, 248, 0.18)',
    border: 'rgba(138, 180, 248, 0.42)',
    glow: 'rgba(138, 180, 248, 0.35)',
  },
  mint: {
    fg: '#4ADE80',
    soft: 'rgba(74, 222, 128, 0.16)',
    border: 'rgba(74, 222, 128, 0.38)',
    glow: 'rgba(74, 222, 128, 0.32)',
  },
};

export const DOCK_ICON_SIZE_PX: Record<DockIconSize, number> = {
  sm: 19,
  md: 22,
  lg: 25,
};

export interface NavItemDef {
  id: NavItemId;
  label: string;
  shortLabel: string;
  description: string;
  group: NavGroupId;
  kind: 'route' | 'action';
  materialIcon: string;
  iconChoices: string[];
  icon: React.ComponentType<{ className?: string; strokeWidth?: number; filled?: boolean }>;
}

function makeMaterialNavIcon(defaultName: string) {
  return function NavMaterialIcon({
    className,
    filled = false,
  }: {
    className?: string;
    strokeWidth?: number;
    filled?: boolean;
  }) {
    return React.createElement(GoogleIcon, {
      name: defaultName,
      filled,
      size: 20,
      className,
    });
  };
}

export const ALL_NAV_ITEMS: NavItemDef[] = [
  {
    id: 'home',
    label: 'Explore',
    shortLabel: 'Explore',
    description: 'Home showcase and prompt bar',
    group: 'workspace',
    kind: 'route',
    materialIcon: 'explore',
    iconChoices: ['explore', 'home', 'public', 'auto_awesome', 'rocket_launch'],
    icon: makeMaterialNavIcon('explore'),
  },
  {
    id: 'image',
    label: 'Image Studio',
    shortLabel: 'Image',
    description: 'Generate stills with dynamic models',
    group: 'workspace',
    kind: 'route',
    materialIcon: 'image',
    iconChoices: ['image', 'photo_library', 'palette', 'brush', 'crop_original'],
    icon: makeMaterialNavIcon('image'),
  },
  {
    id: 'video',
    label: 'Video Studio',
    shortLabel: 'Video',
    description: 'Create video clips with motion controls',
    group: 'workspace',
    kind: 'route',
    materialIcon: 'videocam',
    iconChoices: ['videocam', 'movie', 'smart_display', 'play_circle', 'theaters'],
    icon: makeMaterialNavIcon('videocam'),
  },
  {
    id: 'library',
    label: 'Library',
    shortLabel: 'Library',
    description: 'View generated media and active jobs',
    group: 'workspace',
    kind: 'route',
    materialIcon: 'video_library',
    iconChoices: ['video_library', 'collections', 'folder', 'grid_view', 'bookmarks'],
    icon: makeMaterialNavIcon('video_library'),
  },
  {
    id: 'pricing',
    label: 'Pricing',
    shortLabel: 'Pricing',
    description: 'Credits & real generation estimates in taka',
    group: 'billing',
    kind: 'route',
    materialIcon: 'sell',
    iconChoices: ['sell', 'payments', 'bolt', 'workspace_premium', 'token'],
    icon: makeMaterialNavIcon('sell'),
  },
  {
    id: 'wallet',
    label: 'Wallet & Top-up',
    shortLabel: 'Wallet',
    description: 'Balance, bKash/Nagad top-ups & ledger',
    group: 'billing',
    kind: 'route',
    materialIcon: 'account_balance_wallet',
    iconChoices: ['account_balance_wallet', 'credit_card', 'savings', 'paid', 'receipt_long'],
    icon: makeMaterialNavIcon('account_balance_wallet'),
  },
  {
    id: 'search',
    label: 'Search Models',
    shortLabel: 'Search',
    description: 'Quickly find video and image engines',
    group: 'system',
    kind: 'action',
    materialIcon: 'search',
    iconChoices: ['search', 'manage_search', 'travel_explore', 'zoom_in', 'find_in_page'],
    icon: makeMaterialNavIcon('search'),
  },
  {
    id: 'settings',
    label: 'Settings',
    shortLabel: 'Settings',
    description: 'Customize dock, shortcuts & account',
    group: 'system',
    kind: 'action',
    materialIcon: 'tune',
    iconChoices: ['tune', 'settings', 'dashboard_customize', 'widgets', 'palette'],
    icon: makeMaterialNavIcon('tune'),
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
const PREFS_STORAGE_KEY = 'boooqd_bottom_dock_prefs_v1';

export function resolveNavIconName(id: NavItemId, prefs?: BottomDockPrefs): string {
  const override = prefs?.iconOverrides?.[id];
  const def = NAV_ITEM_MAP[id];
  if (override && def?.iconChoices.includes(override)) return override;
  return def?.materialIcon || 'circle';
}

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

const VALID_SURFACES: DockSurfaceStyle[] = ['frosted', 'clear', 'solid', 'borderless'];
const VALID_LAYOUTS: DockLayoutStyle[] = ['floating', 'compact', 'full'];
const VALID_INDICATORS: DockIndicatorStyle[] = ['pill', 'dot', 'bar', 'none'];
const VALID_SIZES: DockIconSize[] = ['sm', 'md', 'lg'];
const VALID_ACCENTS: DockAccentColor[] = ['lime', 'white', 'blue', 'mint'];

export function loadBottomDockPrefs(): BottomDockPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_DOCK_PREFS;
    const p = JSON.parse(raw) as Partial<BottomDockPrefs>;
    const iconOverrides: Partial<Record<NavItemId, string>> = {};
    if (p.iconOverrides && typeof p.iconOverrides === 'object') {
      for (const [k, v] of Object.entries(p.iconOverrides)) {
        const def = NAV_ITEM_MAP[k as NavItemId];
        if (def && typeof v === 'string' && def.iconChoices.includes(v)) {
          iconOverrides[k as NavItemId] = v;
        }
      }
    }
    return {
      surface: p.surface && VALID_SURFACES.includes(p.surface) ? p.surface : DEFAULT_DOCK_PREFS.surface,
      layout: p.layout && VALID_LAYOUTS.includes(p.layout) ? p.layout : DEFAULT_DOCK_PREFS.layout,
      indicator: p.indicator && VALID_INDICATORS.includes(p.indicator) ? p.indicator : DEFAULT_DOCK_PREFS.indicator,
      iconSize: p.iconSize && VALID_SIZES.includes(p.iconSize) ? p.iconSize : DEFAULT_DOCK_PREFS.iconSize,
      accent: p.accent && VALID_ACCENTS.includes(p.accent) ? p.accent : DEFAULT_DOCK_PREFS.accent,
      showLabels: typeof p.showLabels === 'boolean' ? p.showLabels : DEFAULT_DOCK_PREFS.showLabels,
      iconOverrides,
    };
  } catch {
    return DEFAULT_DOCK_PREFS;
  }
}

export function saveBottomDockPrefs(prefs: BottomDockPrefs): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}
