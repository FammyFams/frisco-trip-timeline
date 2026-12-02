/**
 * Stay current: phones keep a tab around for hours, so check for a newer published version on
 * open, on coming back to the tab, and every few minutes while it's on screen, and reload once
 * if there is one.
 */
const CHECK_EVERY_MS = 5 * 60_000;
const RELOADED_FOR = 'trip-reloaded-for';

const session = {
  get: (key: string) => {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string) => {
    try {
      sessionStorage.setItem(key, value);
    } catch {
      // Storage blocked (private mode): the ?v= check below still prevents a loop.
    }
  },
};

/** `reloadedTo`: the version this load was reloaded to, if any. `onReturn`: runs when the tab comes back. */
export function keepCurrent({ reloadedTo, onReturn }: { reloadedTo: string | null; onReturn?: () => void }) {
  const build = document.body.dataset.build;
  if (!build) return;
  const versionUrl = `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}version.json`;
  let checking = false;

  async function check() {
    if (checking) return;
    checking = true;
    try {
      const res = await fetch(`${versionUrl}?t=${Date.now()}`, { cache: 'no-store' });
      const latest: string | null = res.ok ? (await res.json()).build : null;
      // Reload at most once per new version, so a slow cache can't cause a loop.
      if (latest && latest !== build && latest !== reloadedTo && session.get(RELOADED_FOR) !== latest) {
        session.set(RELOADED_FOR, latest);
        location.replace(`${location.pathname}?v=${latest}`); // ?v= skips any cached copy
      }
    } catch {
      // Offline or blocked: keep showing what's here.
    } finally {
      checking = false;
    }
  }

  const returned = () => {
    onReturn?.();
    check();
  };
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && returned());
  window.addEventListener('pageshow', (event) => event.persisted && returned());
  setInterval(() => document.visibilityState === 'visible' && check(), CHECK_EVERY_MS);
  check();
}
