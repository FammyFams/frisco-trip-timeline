// @ts-check
import { defineConfig } from 'astro/config';

// GitHub Pages serves this repo at https://fammyfams.github.io/frisco-trip-timeline/
// If you add a custom domain later, set `site` to it and delete `base`.
export default defineConfig({
  site: 'https://fammyfams.github.io',
  base: '/frisco-trip-timeline',
  vite: {
    // A new ID on every build, so an open page can tell a newer version has been published.
    define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
  },
});
