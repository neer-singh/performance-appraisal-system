/** Wraps camel-cased workflow statuses onto two lines for chart axes (ChangesRequested → Changes / Requested). */
export const splitStatusLabel = (status: string): string => status.replace(/([a-z])([A-Z])/g, '$1\n$2');
