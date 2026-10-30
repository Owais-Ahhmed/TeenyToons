import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import type { ErrorRequestHandler } from 'express';
import { join } from 'node:path';
import { businessProxy } from './server/business-proxy';
import { locationProxy } from './server/location-proxy';
import { productImageProxy } from './server/product-image-proxy';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
app.disable('x-powered-by');
const angularApp = new AngularNodeAppEngine({
  allowedHosts: [
    'localhost',
    '127.0.0.1',
    ...(process.env['STOREFRONT_ALLOWED_HOSTS'] || '')
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean),
  ],
});
app.use('/storefront-api', businessProxy);
app.use('/storefront-api', productImageProxy);
app.use('/storefront-api', express.json({ limit: '2kb' }), locationProxy);

/**
 * Example Express Rest API endpoints can be defined here.
 * Uncomment and define endpoints as necessary.
 *
 * Example:
 * ```ts
 * app.get('/api/{*splat}', (req, res) => {
 *   // Handle API request
 * });
 * ```
 */

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
    .catch(next);
});

const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) { next(error); return; }
  const status = error?.status === 400 ? 400 : error?.status === 413 ? 413 : 500;
  res.status(status).set('Cache-Control', 'no-store').json({
    message: status === 400 ? 'Invalid request body.' : status === 413 ? 'Request body is too large.' : 'Unable to complete this request.',
  });
};
app.use(handleError);

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
