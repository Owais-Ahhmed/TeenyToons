import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCheckoutRequest,
  readPlacedOrder,
} from '../src/app/features/checkout/checkout-request.ts';
import { readTracking } from '../src/app/core/models/tracking-contract.ts';
const details = {
  customerName: 'Test Customer',
  customerMobile: '03001234567',
  customerEmail: '',
  deliveryAddress: 'Customer street address',
  area: 'Tampered area',
  city: 'Tampered city',
  notes: 'No onions.',
};
const branch = {
  id: 'branch-1',
  name: 'Gulshan-e-Iqbal',
  address: 'Green House Block-7',
  city: 'Karachi',
  phone: '',
  published: true,
  deleted: false,
};
const deliveryArea = {
  id: 'area-1',
  areaName: 'North Karachi',
  cityName: 'Karachi',
  businessLocationId: 'branch-1',
  branchName: 'North Branch',
  deliveryCharges: 400,
};
test('pickup sends its explicit order type and omits all delivery fields', () => {
  const request = buildCheckoutRequest(details, 'cart-1', 'pickup', branch, null);
  assert.deepEqual(request, {
    cartId: 'cart-1', orderType: 'Pickup', customerName: details.customerName,
    customerMobile: details.customerMobile, customerEmail: details.customerEmail, notes: details.notes,
  });
  for (const key of ['deliveryAddress', 'deliveryAreaId', 'area', 'city', 'deliveryCharges', 'paymentMethod'])
    assert.equal(key in request, false);
});
test('pickup requires a selected branch', () =>
  assert.throws(
    () => buildCheckoutRequest(details, 'cart-1', 'pickup', undefined, null),
    /pickup branch/,
  ));
test('delivery sends the mapped area ID and never submits client price, city or area', () => {
  const request = buildCheckoutRequest(details, 'cart-1', 'delivery', branch, deliveryArea);
  assert.equal(request.orderType, 'Delivery');
  assert.equal(request.deliveryAreaId, 'area-1');
  assert.equal(request.deliveryAddress, details.deliveryAddress);
  for (const key of ['area', 'city', 'deliveryCharges']) assert.equal(key in request, false);
  assert.deepEqual(
    Object.keys(request).sort(),
    [
      'cartId',
      'orderType',
      'deliveryAreaId',
      'customerName',
      'customerMobile',
      'customerEmail',
      'deliveryAddress',
      'notes',
    ].sort(),
  );
});
test('a delivery-area mapping cannot be used with another branch cart', () =>
  assert.throws(
    () =>
      buildCheckoutRequest(
        details,
        'cart-1',
        'delivery',
        { ...branch, id: 'branch-2' },
        deliveryArea,
      ),
    /does not match/,
  ));
test('delivery requires an available mapping with a valid server fee', () => {
  for (const area of [
    null,
    { ...deliveryArea, id: '' },
    { ...deliveryArea, deliveryCharges: -1 },
    { ...deliveryArea, deliveryCharges: NaN },
  ])
    assert.throws(
      () => buildCheckoutRequest(details, 'cart-1', 'delivery', branch, area),
      /delivery area/,
    );
});
test('zero-fee delivery is valid when returned by the backend', () =>
  assert.equal(
    buildCheckoutRequest(details, 'cart-1', 'delivery', branch, {
      ...deliveryArea,
      deliveryCharges: 0,
    }).deliveryAreaId,
    'area-1',
  ));
test('success requires a confirmed order reference', () => {
  assert.equal(readPlacedOrder({ order: { orderNumber: 'TGH-123' } }).orderNumber, 'TGH-123');
  assert.equal(readPlacedOrder({ orderNumber: 'TGH-456' }).orderNumber, 'TGH-456');
  for (const value of [null, {}, { message: 'OK' }, { order: { orderNumber: '' } }])
    assert.throws(() => readPlacedOrder(value), /confirmation/);
});
test('REST and SignalR tracking accept documented data and reject partial or malformed updates', () => {
  const status = {
    orderNumber: 'TGH-123',
    orderStatus: 'Processing',
    paymentStatus: 'Pending',
    totalAmount: 1400,
    orderDate: '2026-10-28T12:00:00Z',
  };
  assert.deepEqual(readTracking(status), status);
  assert.deepEqual(readTracking({ tracking: status }), status);
  assert.deepEqual(readTracking({ orderTracking: status }), status);
  assert.deepEqual(readTracking({ order: status }), status);
  for (const value of [null, {}, { ...status, totalAmount: NaN }, { ...status, orderStatus: null }])
    assert.throws(() => readTracking(value));
});

test('post-checkout tracking accepts the deployed order envelope',()=>{
 const order={orderNumber:'TEST-ORDER',orderStatus:'Pending',paymentStatus:'Pending',totalAmount:800,riderName:null,dispatchedAt:null,deliveredAt:null};
 assert.deepEqual(readTracking({order}),order);
 assert.throws(()=>readTracking({order:{...order,totalAmount:null}}));
});
