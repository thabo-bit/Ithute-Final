import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import http from 'http';
import https from 'https';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function ithutengDevApiProxyPlugin(): Plugin {
  const sendUnavailable = (res: http.ServerResponse, message: string) => {
    if (res.headersSent || res.writableEnded) {
      return;
    }
    res.writeHead(503, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    });
    res.end(
      JSON.stringify({
        error: message,
        status: 503,
      })
    );
  };

  return {
    name: 'ithuteng-dev-api-proxy',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url || '';
        if (
          rawUrl !== '/api' &&
          !rawUrl.startsWith('/api/') &&
          !rawUrl.startsWith('/api?')
        ) {
          next();
          return;
        }

        // Break any reverse-proxy loop immediately
        if (req.headers['x-ithuteng-proxy-hop']) {
          sendUnavailable(
            res,
            'Backend server is not running on this port (proxy loop prevented).'
          );
          return;
        }

        const explicitTarget = (process.env.VITE_DEV_API_PROXY || '').trim();
        // In preview environments where PORT=8080 hosts the outer nginx proxy
        // forwarding back into Vite on port 3000, avoid looping into nginx.
        if (!explicitTarget && process.env.PORT === '8080') {
          sendUnavailable(
            res,
            'Backend server is not connected in this preview environment. Set VITE_DEV_API_PROXY or VITE_API_BASE_URL to reach your Spring Boot API.'
          );
          return;
        }

        let targetUrl: URL;
        try {
          targetUrl = new URL(explicitTarget || 'http://localhost:8080');
        } catch {
          sendUnavailable(
            res,
            'Invalid VITE_DEV_API_PROXY URL configured.'
          );
          return;
        }

        const isHttps = targetUrl.protocol === 'https:';
        const transport = isHttps ? https : http;
        const basePath = targetUrl.pathname.replace(/\/+$/, '');
        const upstreamPath = `${basePath}${rawUrl}`;

        const headers: http.OutgoingHttpHeaders = {
          ...req.headers,
          host: targetUrl.host,
          connection: 'close',
          'x-ithuteng-proxy-hop': '1',
        };

        const proxyReq = transport.request(
          {
            protocol: targetUrl.protocol,
            hostname: targetUrl.hostname,
            port: targetUrl.port || (isHttps ? 443 : 80),
            method: req.method || 'GET',
            path: upstreamPath,
            headers,
            agent: false,
            timeout: 300000,
          },
          (proxyRes) => {
            if (res.writableEnded) {
              proxyRes.resume();
              return;
            }
            const responseHeaders: http.OutgoingHttpHeaders = {
              ...proxyRes.headers,
            };
            delete responseHeaders['connection'];
            res.writeHead(proxyRes.statusCode ?? 502, responseHeaders);
            proxyRes.on('error', () => {
              if (!res.writableEnded) {
                res.end();
              }
            });
            proxyRes.pipe(res);
          }
        );

        proxyReq.setTimeout(300000, () => {
          proxyReq.destroy(new Error('Upstream request timed out'));
        });

        proxyReq.on('error', () => {
          sendUnavailable(
            res,
            `Backend server is unreachable or restarting at ${targetUrl.origin}.`
          );
        });

        res.on('close', () => {
          if (!res.writableEnded && !proxyReq.destroyed) {
            proxyReq.destroy();
          }
        });

        req.pipe(proxyReq);
      });
    },
  };
}

export default defineConfig(({command}) => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      ithutengDevApiProxyPlugin(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Ithuteng Extra Lessons',
          short_name: 'Ithuteng',
          description:
            'AI-powered Learning Management System for Ithuteng Extra Lessons in Lawley 2, South Africa.',
          theme_color: '#2457A6',
          background_color: '#F6F8FC',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          categories: ['education', 'productivity'],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallback: command === 'serve' ? null : 'index.html',
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: ({url}) => url.pathname.startsWith('/api/'),
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          suppressWarnings: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const rootDir = import.meta.dirname;
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
