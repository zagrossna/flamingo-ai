import { defineConfig, loadEnv } from 'vite';
import handler from './api/image.js';

// In dev, serve /api/image with the same handler Vercel uses in production.
export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''));
  return {
    plugins: [
      {
        name: 'local-api',
        configureServer(server) {
          server.middlewares.use('/api/image', (req, res) => {
            req.url = '/api/image' + req.url;
            handler(req, res);
          });
        },
      },
    ],
  };
});
