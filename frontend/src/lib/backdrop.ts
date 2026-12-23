import type { MouseEvent } from 'react';

/**
 * Closes a dialog when its backdrop is clicked, except by the second click of
 * a double click: the first one opened the dialog, and the backdrop is what
 * then lies under the pointer, so the dialog used to close as it appeared.
 */
export const backdropClick = (close: () => void) => (event: MouseEvent) => {
  if (event.detail < 2) close();
};
