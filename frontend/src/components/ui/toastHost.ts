const HOST_ID = 'pp-toasts';

export function getToastHost() {
  let host = document.getElementById(HOST_ID);
  if (!host) {
    host = document.createElement('section');
    host.id = HOST_ID;
    host.setAttribute('aria-label', 'Notifications');
    // Dialogs hide everything else from screen readers, but leave live regions alone.
    host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
  }
  return host;
}

/** Closing a notification must not count as a click outside an open dialog. */
export function handleOutsideInteraction(event: Event) {
  if (event.target instanceof Element && event.target.closest(`#${HOST_ID}`)) event.preventDefault();
}
