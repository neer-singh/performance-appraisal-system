import { Flex } from '@/components/ui/Layout';
/**
 * Official AndorTech PeoplePulse brand lockup matching the verified Stitch UI spec:
 * - Desktop Obsidian sidebar: crisp white rounded pill with AndorTech logo + PEOPLEPULSE label.
 * - Mobile Obsidian bar: compact 28x28 white rounded icon box (two-tone triangle) + stacked AndorTech / PEOPLEPULSE.
 */
export function BrandTriangleMark({ className = 'pp-icon' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <polygon points="16,4 28,26 16,20" className="fill-primary" />
      <polygon points="16,4 16,20 4,26" className="fill-sidebar-deep" />
    </svg>
  );
}

/** The official AndorTech wordmark (public/andortech-logo.png, 1716x146, transparent). */
export function AndorTechLogo({ className = 'pp-brand-mark' }: { className?: string }) {
  return <img src="/andortech-logo.png" alt="AndorTech" className={className} draggable={false} />;
}

/** Only the triangle of the wordmark, for the collapsed sidebar: the image is cropped to its left edge. */
export function BrandMarkTile() {
  return (
    <Flex className="pp-brand-tile">
      <AndorTechLogo className="pp-brand-mark-only" />
    </Flex>
  );
}

export function DesktopBrandPill() {
  return (
    <Flex direction="col" className="pp-brand-card">
      <AndorTechLogo className="pp-brand-inline" />
      <span className="pp-brand-caption">PEOPLEPULSE</span>
    </Flex>
  );
}

export function MobileBrandLockup() {
  return (
    <Flex direction="row" className="pp-brand-compact">
      <AndorTechLogo className="pp-brand-compact-img" />
    </Flex>
  );
}

export const BrandLockup = DesktopBrandPill;
