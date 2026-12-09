import { defineConfig, loadEnv } from 'vite';
import handler from './api/image.js';
import chatHandler from './api/chat.js';

// In dev, serve /api/image with the same handler Vercel uses in production.
export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''));
  return {
    // two pages: the site and /documentation
    build: { rollupOptions: { input: { main: 'index.html', documentation: 'documentation.html' } } },
    plugins: [
      {
        name: 'local-api',
        configureServer(server) {
          server.middlewares.use('/api/image', (req, res) => {
            req.url = '/api/image' + req.url;
            handler(req, res);
          });
          server.middlewares.use('/api/chat', (req, res) => chatHandler(req, res));
        },
      },
    ],
  };
});
