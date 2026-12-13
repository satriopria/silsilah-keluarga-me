declare const __APP_VERSION__: string;

/** Commit dan waktu build (diisi Vite saat build); 'dev' saat tes atau pengembangan tanpa define. */
export const APP_VERSION: string = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
