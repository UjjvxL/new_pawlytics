import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Lets an ngrok tunnel reach the dev and preview servers (e.g. `ngrok http 5173`),
// without switching Vite's host check off for every other domain.
const tunnelHosts = ['.ngrok-free.dev', '.ngrok-free.app', '.ngrok.dev', '.ngrok.app', '.ngrok.io']

export default defineConfig({
  plugins: [react()],
  preview: {
    allowedHosts: tunnelHosts,
  },
  server: {
    allowedHosts: tunnelHosts,
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem}',
        '**/.git/**',
        '**/.setup.local.mjs',
        '**/.secret.local',
        '**/.gemini-secret',
      ],
    },
  },
})
