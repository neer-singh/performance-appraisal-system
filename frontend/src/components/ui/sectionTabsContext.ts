import { createContext, type ReactNode } from 'react';

/** Tabs that belong under the current page's heading; the router decides which ones. */
export const SectionTabsContext = createContext<ReactNode>(null);
