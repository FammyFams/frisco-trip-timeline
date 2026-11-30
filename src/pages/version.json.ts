import type { APIRoute } from 'astro';

// The current build's ID. An open page polls this to notice a newer version and reload.
export const GET: APIRoute = () =>
  new Response(JSON.stringify({ build: __BUILD_ID__ }), { headers: { 'Content-Type': 'application/json' } });
