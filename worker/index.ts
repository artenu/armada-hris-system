// Cloudflare Workers entry point required by @cloudflare/vite-plugin
// (see the "main" field in vite.config.ts).
//
// This delegates every request to vinext's own request handler, which is
// what actually serves the Next.js app (routing, RSC, SSR, etc). Earlier
// version of this file returned a hardcoded 404 and was WRONG — the
// Cloudflare dev runtime uses this file as the real request entry point,
// it isn't just a formality.
//
// This project does not use custom Cloudflare bindings (D1/R2 are null in
// .openai/hosting.json) and does not deploy to Cloudflare Workers in
// production — deploy goes through vite.cpanel.config.ts to cPanel instead.
export { default } from "vinext/server/app-router-entry";
