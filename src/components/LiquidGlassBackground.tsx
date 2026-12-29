import React from 'react';
import { SCREEN_ART } from '../lib/studioAssets';
import type { AppRoute } from './ShellChrome';

interface RouteAtmosphere {
  artSrc: string;
  artPosition: string;
  orbA: string;
  orbB: string;
  orbC: string;
}

const ROUTE_ATMOSPHERE: Record<AppRoute, RouteAtmosphere> = {
  home: {
    artSrc: SCREEN_ART.homeHeroVideo.src,
    artPosition: SCREEN_ART.homeHeroVideo.position || '50% 42%',
    orbA: 'rgba(215, 255, 0, 0.16)',
    orbB: 'rgba(130, 165, 225, 0.14)',
    orbC: 'rgba(245, 240, 225, 0.08)',
  },
  video: {
    artSrc: SCREEN_ART.videoStudio.src,
    artPosition: SCREEN_ART.videoStudio.position || '52% 48%',
    orbA: 'rgba(215, 255, 0, 0.14)',
    orbB: 'rgba(235, 175, 95, 0.13)',
    orbC: 'rgba(110, 145, 210, 0.12)',
  },
  image: {
    artSrc: SCREEN_ART.imageStudio.src,
    artPosition: SCREEN_ART.imageStudio.position || '50% 50%',
    orbA: 'rgba(150, 190, 245, 0.16)',
    orbB: 'rgba(215, 255, 0, 0.13)',
    orbC: 'rgba(238, 198, 145, 0.12)',
  },
  library: {
    artSrc: SCREEN_ART.libraryArchive.src,
    artPosition: SCREEN_ART.libraryArchive.position || '56% 52%',
    orbA: 'rgba(220, 185, 130, 0.12)',
    orbB: 'rgba(140, 170, 215, 0.13)',
    orbC: 'rgba(215, 255, 0, 0.10)',
  },
  pricing: {
    artSrc: SCREEN_ART.homeHeroImage.src,
    artPosition: SCREEN_ART.homeHeroImage.position || '50% 46%',
    orbA: 'rgba(215, 255, 0, 0.19)',
    orbB: 'rgba(120, 175, 220, 0.13)',
    orbC: 'rgba(245, 210, 165, 0.10)',
  },
  wallet: {
    artSrc: SCREEN_ART.walletVault.src,
    artPosition: SCREEN_ART.walletVault.position || '50% 50%',
    orbA: 'rgba(74, 222, 128, 0.14)',
    orbB: 'rgba(215, 255, 0, 0.12)',
    orbC: 'rgba(215, 175, 110, 0.11)',
  },
};

/**
 * Persistent full-viewport liquid glass atmospheric canvas sitting beneath all
 * views. Combines route-matched blurred artwork, slow drifting caustic light
 * orbs, specular prism bands, and delicate optical grain for authentic depth.
 */
export function LiquidGlassBackground({ route }: { route: AppRoute }) {
  const atmosphere = ROUTE_ATMOSPHERE[route] ?? ROUTE_ATMOSPHERE.home;

  return (
    <div
      aria-hidden="true"
      className="liquid-glass-backdrop pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Layer 1: Deep obsidian-to-slate liquid base */}
      <div className="liquid-glass-base absolute inset-0" />

      {/* Layer 2: Softly refracted route artwork bleeding through the glass */}
      <img
        key={atmosphere.artSrc}
        src={atmosphere.artSrc}
        alt=""
        referrerPolicy="no-referrer"
        style={{ objectPosition: atmosphere.artPosition }}
        className="liquid-glass-art absolute inset-0 h-full w-full object-cover"
      />

      {/* Layer 3: Drifting liquid caustic light pools (compositor-only transform) */}
      <div
        className="liquid-orb liquid-orb-a"
        style={{ background: `radial-gradient(circle, ${atmosphere.orbA} 0%, transparent 68%)` }}
      />
      <div
        className="liquid-orb liquid-orb-b"
        style={{ background: `radial-gradient(circle, ${atmosphere.orbB} 0%, transparent 68%)` }}
      />
      <div
        className="liquid-orb liquid-orb-c"
        style={{ background: `radial-gradient(circle, ${atmosphere.orbC} 0%, transparent 70%)` }}
      />

      {/* Layer 4: Subtle diagonal liquid glass sheen / refraction streaks */}
      <div className="liquid-glass-sheen absolute inset-0" />

      {/* Layer 5: Frosted micro-diffusion veil + optical grain */}
      <div className="liquid-glass-grain absolute inset-0" />

      {/* Layer 6: Soft contrast vignette preserving crisp text legibility */}
      <div className="liquid-glass-vignette absolute inset-0" />
    </div>
  );
}
