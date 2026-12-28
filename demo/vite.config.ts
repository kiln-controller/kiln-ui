import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

// Separate from the normal build: a kiln loads assets/index.js as a classic script, a second page in
// that build would split it into chunks with imports and break it
export default defineConfig({
  root: 'demo', // the other paths are relative to this
  base: './', // works from any folder
  plugins: [svelte({ configFile: '../svelte.config.js' })],
  define: { 'import.meta.env.VITE_KILN_URL': JSON.stringify('/') },
  server: { fs: { allow: ['..'] } },
  build: { outDir: '../dist/demo', emptyOutDir: true },
})
