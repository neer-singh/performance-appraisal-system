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

export function DesktopBrandPill() {
  return (
    <Flex
      direction="row"
      className="flex w-full items-center gap-2.5 rounded-xl bg-white px-3.5 py-2.5 shadow-sm"
    >
      <BrandTriangleMark className="h-5 w-5 shrink-0" />
      <Flex direction="col" className="min-w-0">
        <Flex className="font-display text-sm font-bold tracking-tight text-primary leading-none">
          AndorTech
        </Flex>
        <Flex className="mt-1 font-mono text-[9px] font-semibold tracking-[0.16em] text-muted-foreground uppercase leading-none">
          PEOPLEPULSE
        </Flex>
      </Flex>
    </Flex>
  );
}

export function MobileBrandLockup() {
  return (
    <Flex direction="row" className="flex min-w-0 items-center gap-2">
      <Flex className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white">
        <BrandTriangleMark className="h-4 w-4" />
      </Flex>
      <Flex direction="col" className="flex min-w-0 flex-col leading-tight">
        <span className="font-display text-[13px] font-bold tracking-tight text-white leading-none">
          AndorTech
        </span>
        <span className="mt-0.5 font-mono text-[8.5px] font-medium tracking-[0.14em] text-zinc-400 uppercase leading-none">
          PEOPLEPULSE
        </span>
      </Flex>
    </Flex>
  );
}

export const BrandLockup = DesktopBrandPill;
