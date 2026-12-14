// Vite resolves server/db.js to this module only in the standalone demo build.
export const id = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const later = (ms) => new Date(Date.now() + ms).toISOString();
