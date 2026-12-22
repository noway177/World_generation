import { defineConfig } from 'vite'
export default defineConfig({
  server: {
    host: '127.0.0.1',
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem}',
        '**/.git/**',
        '**/local/**',
        '**/.tools/**',
        '**/exports/**',
      ],
    },
    watch: { ignored: ['**/local/**', '**/.tools/**', '**/exports/**'] },
  },
  build: { chunkSizeWarningLimit: 900 },
})
