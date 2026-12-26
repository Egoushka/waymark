// Runs once when the server starts: a missing required setting stops it here, not on a page.
export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.SITE_PUBLIC_URL?.trim()) return;
  console.error("SITE_PUBLIC_URL is not set. Set it to the public address of your site, for example https://<your-host>.");
  process.exit(1);
}
