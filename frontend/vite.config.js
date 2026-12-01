import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
    plugins: [react()],
    server: {
        port: 5176,
        host: true,
        // Dev-only convenience: prod routes /api via the host nginx (see nginx/default.conf),
        // this container has no such proxy. `npm run dev` needs somewhere to send it.
        proxy: {
            '/api': {
                target: 'http://localhost:8101',
                changeOrigin: true,
            },
        },
    },
});
