import http from 'node:http';
import https from 'node:https';

/** Dev-only: forward `/api/*` to the API gateway (Vite 8 `server.proxy` is unreliable here). */
export function dealPulseApiProxyPlugin(target) {
  const targetUrl = new URL(target);

  return {
    name: 'dealpulse-api-proxy',
    enforce: 'pre',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '';
        if (!url.startsWith('/api')) {
          next();
          return;
        }

        const headers = { ...req.headers, host: targetUrl.host };
        const transport = targetUrl.protocol === 'https:' ? https : http;
        const proxyReq = transport.request(
          {
            hostname: targetUrl.hostname,
            port: targetUrl.port,
            method: req.method,
            path: url,
            headers,
          },
          (proxyRes) => {
            res.writeHead(proxyRes.statusCode ?? 502, proxyRes.headers);
            proxyRes.pipe(res);
          },
        );

        proxyReq.on('error', (err) => {
          if (!res.headersSent) {
            res.statusCode = 502;
            res.setHeader('Content-Type', 'application/json');
          }
          res.end(JSON.stringify({ message: `Gateway proxy error: ${err.message}` }));
        });

        req.pipe(proxyReq);
      });
    },
  };
}