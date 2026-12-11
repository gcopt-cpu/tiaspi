/** Path prefix when the app is served below the site root, such as GitHub Pages at /tiaspi (set at build time). */
export const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
/** A root-relative app path with the prefix; blob: and full URLs pass through. */
export const at = (p: string) => (p.startsWith("/") && !p.startsWith(BASE + "/") ? BASE + p : p);
