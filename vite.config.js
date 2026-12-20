import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  build: {
    target: 'es2020',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('react-dom') || id.includes('/react/')) return 'react-vendor';
          if (id.includes('lucide-react')) return 'icons';
          if (id.includes('leaflet')) return 'leaflet';
          if (id.includes('bootstrap')) return 'bootstrap';
          // Own chunk: only dynamically imported by LottieAnimation, so
          // pages without an animation never download the player.
          if (id.includes('lottie-web')) return 'lottie';
          return 'vendor';
        },
      },
    },
  },
});
