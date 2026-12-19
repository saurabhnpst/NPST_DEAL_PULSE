import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { dealPulseApiProxyPlugin } from './vite-api-proxy.js';

const gatewayPort = process.env.VITE_GATEWAY_PORT || process.env.GATEWAY_PORT || '3010';
const gatewayTarget = `http://127.0.0.1:${gatewayPort}`;

export default defineConfig({
  plugins: [dealPulseApiProxyPlugin(gatewayTarget), react()],
  base: './',
  server: {
    watch: {
      usePolling: true,
      interval: 1000,
    },
    host: 'localhost',
    port: 5173,
    strictPort: true,
    open: 'http://localhost:5173/',
  },
});
