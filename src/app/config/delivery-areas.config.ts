/** Map navigation shortcuts only. Delivery coverage and prices come from the API. */
export const DELIVERY_CITIES = [
  { name: 'Karachi', lat: 24.8607, lng: 67.0011 },
  { name: 'Lahore', lat: 31.5204, lng: 74.3587 },
  { name: 'Islamabad', lat: 33.6844, lng: 73.0479 },
  { name: 'Rawalpindi', lat: 33.5651, lng: 73.0169 },
] as const;
export interface DeliveryAddress {
  deliveryAreaId: string;
  lat: number | null;
  lng: number | null;
  pinConfirmed?: boolean;
  city: string;
  area: string;
}
