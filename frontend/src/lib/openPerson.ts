import { useEffect, useState } from 'react';
import { NavTab } from '@/types/enums';

const KEY = 'pp_open_person';

export interface OpenPerson {
  tab: NavTab;
  id: string;
  name: string;
}

/** Admin's "view and change anything": open a page already set to one person. */
export function openPersonPage(person: OpenPerson): void {
  sessionStorage.setItem(KEY, JSON.stringify(person));
  window.location.hash = person.tab;
}

function read(tab: NavTab): OpenPerson | null {
  const raw = sessionStorage.getItem(KEY);
  if (!raw) return null;
  const person = JSON.parse(raw) as OpenPerson;
  return person.tab === tab ? person : null;
}

/** The person this page was asked to open, used once: a later visit starts as usual. */
export function useOpenPerson(tab: NavTab): OpenPerson | null {
  const [person] = useState(() => read(tab));
  useEffect(() => {
    if (person) sessionStorage.removeItem(KEY);
  }, [person]);
  return person;
}
