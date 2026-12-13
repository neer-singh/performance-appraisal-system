import { screen } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

/** Open a shared `Select` trigger and pick the option with the given accessible name. */
export async function chooseOption(user: UserEvent, trigger: HTMLElement, optionName: string | RegExp) {
  await user.click(trigger);
  await user.click(await screen.findByRole('option', { name: optionName }));
}
