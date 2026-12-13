// Cloudflare Pages serves the resulting 404.html for every unknown address. Because the address
// bar then shows something other than /404, the page must not try to start the client-side router.
export const csr = false;
