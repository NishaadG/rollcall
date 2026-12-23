import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // Relative paths, so the built site works from any folder.
  base: './',
  plugins: [react()],
  // Nearly all of the one script is Stellar's own library, which every page needs.
  build: { chunkSizeWarningLimit: 1_100 },
})
