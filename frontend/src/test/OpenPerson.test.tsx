import { describe, expect, it } from '@jest/globals';
import { renderHook } from '@testing-library/react';
import { openPersonPage, useOpenPerson } from '@/lib/openPerson';
import { NavTab } from '@/types/enums';

describe('admin opens a page for one person', () => {
  it('hands the person to that page once', () => {
    openPersonPage({ tab: NavTab.Idp, id: 'e1', name: 'Asha' });
    expect(window.location.hash).toBe('#idp');
    expect(renderHook(() => useOpenPerson(NavTab.GrowthPip)).result.current).toBeNull();
    expect(renderHook(() => useOpenPerson(NavTab.Idp)).result.current?.name).toBe('Asha');
    expect(renderHook(() => useOpenPerson(NavTab.Idp)).result.current).toBeNull();
    window.location.hash = '';
  });
});
