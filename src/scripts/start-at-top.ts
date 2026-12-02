/**
 * Every load and reload starts at the very top of the page, even the automatic reload for a
 * newer version or a shared link to one day (#day-3). Tidies the address bar on the way.
 * Returns the version an automatic reload asked for (`?v=`), or null for a normal visit.
 */
export function startAtTop(): string | null {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const reloadedTo = new URLSearchParams(location.search).get('v');
  if (location.search || location.hash) history.replaceState(null, '', location.pathname);
  window.scrollTo({ top: 0, behavior: 'instant' });
  return reloadedTo;
}
