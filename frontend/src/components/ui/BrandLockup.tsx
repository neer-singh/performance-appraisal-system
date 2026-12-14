import { Flex } from '@/components/ui/Layout';
/**
 * Official AndorTech PeoplePulse brand lockup matching the verified Stitch UI spec:
 * - Desktop Obsidian sidebar: crisp white rounded pill with AndorTech logo + PEOPLEPULSE label.
 * - Mobile Obsidian bar: compact 28x28 white rounded icon box (two-tone triangle) + stacked AndorTech / PEOPLEPULSE.
 */
export function BrandTriangleMark({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <polygon points="16,4 28,26 16,20" className="fill-primary" />
      <polygon points="16,4 16,20 4,26" className="fill-sidebar-deep" />
    </svg>
  );
}

/** The official AndorTech wordmark (public/andortech-logo.png, 1716x146, transparent). */
export function AndorTechLogo({ className = 'h-5 w-auto' }: { className?: string }) {
  return <img src="/andortech-logo.png" alt="AndorTech" className={className} draggable={false} />;
}

export function DesktopBrandPill() {
  return (
    <Flex direction="col" className="w-full gap-1.5 rounded-xl bg-white px-3.5 py-3 shadow-sm">
      <AndorTechLogo className="h-[18px] w-auto self-start" />
      <span className="font-mono text-[9px] font-semibold tracking-[0.16em] text-muted-foreground uppercase leading-none">
        PEOPLEPULSE
      </span>
    </Flex>
  );
}

export function MobileBrandLockup() {
  return (
    <Flex direction="row" className="min-w-0 shrink items-center rounded-md bg-white px-2 py-1.5">
      <AndorTechLogo className="h-3.5 w-auto max-w-full" />
    </Flex>
  );
}

export const BrandLockup = DesktopBrandPill;
