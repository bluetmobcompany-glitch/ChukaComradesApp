import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages hosts this app below /ChukaComradesApp/.
// Vercel serves the same app from the domain root.
const base = process.env.GITHUB_PAGES === 'true' ? '/ChukaComradesApp/' : '/'

export default defineConfig({
  plugins: [react()],
  base,
})
