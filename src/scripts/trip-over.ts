/** The "This trip is over" sign, shown each time someone opens the page after the trip. */
export function showTripOver() {
  const dialog = document.querySelector<HTMLDialogElement>('[data-trip-over]');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  dialog.showModal();
  // A tap outside the sign closes it too (but not a tap on its own scrollbar or padding).
  const sign = dialog.querySelector<HTMLElement>('.trip-over-sign');
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog || !sign) return;
    const r = sign.getBoundingClientRect();
    const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    if (!inside) dialog.close();
  });
  // Tapping the photo shows it full size, on top of the sign; tapping anywhere or Close goes back.
  const photo = document.querySelector<HTMLDialogElement>('[data-photo-view]');
  const opener = dialog.querySelector<HTMLButtonElement>('[data-photo-open]');
  if (photo && opener) {
    opener.addEventListener('click', () => photo.showModal());
    photo.addEventListener('click', (event) => {
      if (!(event.target as Element).closest('.photo-view-close')) photo.close();
    });
    photo.addEventListener('close', () => opener.focus({ preventScroll: true }));
  }

  // Afterwards, start at the top of the page: the next Tab goes to the first link, not nowhere.
  dialog.addEventListener('close', () => document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true }));
}
