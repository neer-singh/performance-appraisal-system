import { SegmentedTabs } from '@/components/ui/Tabs';
import { SECTION_TABS, TAB_PERMISSION, type Can } from '@/lib/permissions';
import { NavTab } from '@/types/enums';

/** Sibling pages that share one menu entry, such as My goals and Team goals. */
export function SectionTabs({
  active,
  can,
  onSelect,
}: {
  active: NavTab;
  can: Can;
  onSelect: (tab: NavTab) => void;
}) {
  const group = SECTION_TABS.find((section) => section.tabs.some((tab) => tab.id === active));
  const options = group?.tabs.filter((tab) => TAB_PERMISSION[tab.id].some(can)) ?? [];
  const handleSelectSectionTab = (tab: NavTab) => onSelect(tab);
  if (options.length < 2) return null;
  return <SegmentedTabs options={options} value={active} onChange={handleSelectSectionTab} />;
}
