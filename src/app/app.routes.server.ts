import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  { path: 'product/:slug', renderMode: RenderMode.Client },
  { path: 'products/:kind/:value', renderMode: RenderMode.Client },
  { path: 'products/:kind', renderMode: RenderMode.Client },
  {
    path: '**',
    renderMode: RenderMode.Prerender,
  },
];
