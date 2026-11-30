// @ts-check
import { defineConfig } from 'astro/config';

// GitHub Pages serves this repo at its custom domain (set under Settings → Pages).
// The old https://fammyfams.github.io/frisco-trip-timeline/ address redirects here.
export default defineConfig({
  site: 'https://travel.thehoodiethathoodies.com',
  vite: {
    // A new ID on every build, so an open page can tell a newer version has been published.
    define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
  },
});
