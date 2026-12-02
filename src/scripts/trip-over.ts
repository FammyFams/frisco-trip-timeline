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
}
