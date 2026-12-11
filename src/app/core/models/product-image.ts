import { environment } from '../../../environments/environment';

/** Only our catalog's product assets use the thumbnail service. */
export function productImage(source: string, width = 480): string {
  try {
    const url = new URL(source, new URL(environment.apiBaseUrl).origin);
    if (url.origin !== new URL(environment.apiBaseUrl).origin ||
        !/^\/Images\/Products\/.+\.(png|jpe?g|webp)$/i.test(url.pathname)) return source;
    const fileName = decodeURIComponent(url.pathname.slice(url.pathname.lastIndexOf('/') + 1));
    return `/storefront-api/product-image?file=${encodeURIComponent(fileName)}&width=${width}`;
  } catch {
    return source;
  }
}
