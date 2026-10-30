import { environment } from '../../../environments/environment';

/** Only our catalog's product assets use the thumbnail service. */
export function productImage(source: string, width = 480): string {
  try {
    const url = new URL(source, new URL(environment.apiBaseUrl).origin);
    if (url.origin !== new URL(environment.apiBaseUrl).origin ||
        !/^\/Images\/Products\/[a-zA-Z0-9_-]+\.(png|jpe?g|webp)$/i.test(url.pathname)) return source;
    return `/storefront-api/product-image?file=${encodeURIComponent(url.pathname.split('/').pop()!)}&width=${width}`;
  } catch {
    return source;
  }
}
