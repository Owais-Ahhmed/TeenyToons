import { Product } from '../../core/models/storefront.models';
// Design samples only. Never passed to cart or order APIs.
export const PREVIEW_PRODUCTS: Product[] = [
  {
    id: 'preview-1',
    name: 'The signature smash',
    slug: 'signature-smash',
    description: 'Two smashed beef patties, melted cheddar, house sauce and a toasted brioche bun.',
    sellingPrice: 1090,
    originalPrice: 1290,
    categoryId: 'burgers',
    imageUrl:
      'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=700&q=80',
  },
  {
    id: 'preview-2',
    name: 'Creamy Alfredo',
    slug: 'creamy-alfredo',
    description: 'Fettuccine in a velvety parmesan sauce with flame-grilled chicken.',
    sellingPrice: 1290,
    categoryId: 'pasta',
    imageUrl:
      'https://images.unsplash.com/photo-1645112411341-6c4fd023714a?auto=format&fit=crop&w=700&q=80',
  },
  {
    id: 'preview-3',
    name: 'House special pizza',
    slug: 'house-pizza',
    description: 'Freshly baked crust, mozzarella, fresh basil and our signature tomato sauce.',
    sellingPrice: 1590,
    categoryId: 'pizza',
    imageUrl:
      'https://images.unsplash.com/photo-1579751626657-72bc17010498?auto=format&fit=crop&w=700&q=80',
  },
  {
    id: 'preview-4',
    name: 'Golden loaded fries',
    slug: 'loaded-fries',
    description: 'Crispy golden fries, warm cheese sauce and a little house-made magic.',
    sellingPrice: 590,
    categoryId: 'sides',
    imageUrl:
      'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=700&q=80',
  },
];
