import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import '@angular/compiler';
import { Injector, runInInjectionContext } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { of, throwError } from 'rxjs';
await mkdir('output/test-runtime', { recursive: true });
const outfile = resolve('output/test-runtime/client.mjs');
await build({ entryPoints: ['tests/client-test-exports.ts'], outfile, bundle: true, platform: 'node', format: 'esm', packages: 'external', tsconfig: 'tsconfig.app.json' });
const { StorefrontApi, StorefrontStore, BrandTheme, FormControl, Validators, Checkout, FormBuilder, CurrencyPipe, HttpErrorResponse, trackingError, OrderTracking } = await import(pathToFileURL(outfile));
function fixture() {
  const calls = [];
  let response = { order: { orderNumber: 'TEST-ONLY' } };
  const http = Object.fromEntries(['get','post','delete'].map(method => [method, (url, bodyOrOptions, options) => {
    calls.push({ method, url, body: method === 'post' ? bodyOrOptions : undefined, options: method === 'post' ? options : bodyOrOptions });
    return of(response);
  }]));
  const injector = Injector.create({ providers: [{provide: HttpClient, useValue: http}, StorefrontApi] });
  return { api: injector.get(StorefrontApi), calls, respond: value => response = value };
}
test('verified checkout sends guest and customer session headers, never tokens in URL/body', async () => {
  const f = fixture();
  const body = { cartId: 'cart', orderType: 'Pickup' };
  await f.api.checkout(body, 'test-guest', 'test-session');
  const call = f.calls[0];
  assert.equal(call.options.headers.get('X-Guest-Token'), 'test-guest');
  assert.equal(call.options.headers.get('X-Customer-Session'), 'test-session');
  assert.equal(call.url.endsWith('/ecommerceService/EcommerceOrder/place-order'), true);
  assert.deepEqual(call.body, body);
  assert.equal(call.url.includes('test-'), false);
});
test('guest checkout omits an absent customer session header', async () => {
  const f = fixture(); await f.api.checkout({cartId:'cart',orderType:'Delivery'}, 'test-guest');
  assert.equal(f.calls[0].options.headers.has('X-Customer-Session'), false);
});
test('order history sends only businessId and the customer session header', async () => {
  const f = fixture(); f.respond({ orders: [] }); await f.api.orders('business', 'test-session');
  const {options} = f.calls[0];
  assert.equal(options.headers.get('X-Customer-Session'), 'test-session');
  assert.equal(options.headers.has('X-Guest-Token'), false);
  assert.equal(options.params.get('businessId'), 'business');
  assert.deepEqual(options.params.keys(), ['businessId']);
});
test('cart mutations send ecommerce ID and quantity without client prices', async () => {
  const f = fixture(); await f.api.add('cart','guest','ecommerce-id',2);
  assert.deepEqual(f.calls[0].body,{ecommerceProductId:'ecommerce-id',quantity:2});
  assert.equal(f.calls[0].options.headers.get('X-Guest-Token'),'guest');
});
test('cart uses the backend subtotal and handles an empty cart', async () => {
  const f = fixture(); f.respond({cart:{cartId:'cart',guestToken:'guest',subTotal:0,itemCount:0,items:[]}});
  assert.equal((await f.api.cart('cart','guest')).subtotal,0);
});
test('Pakistani mobile validation accepts exactly 11 digits beginning 03', () => {
  const control = checkoutFixture().checkout.form.controls.customerMobile;
  for (const value of ['03001234567','03999999999']) { control.setValue(value); assert.equal(control.valid,true,value); }
  for (const value of ['', '0300123456','030012345678','02001234567','+923001234567','03abcdefghi','0300 1234567']) { control.setValue(value); assert.equal(control.valid,false,value); }
});
function stateFixture() {
  const branch = {id:'branch',name:'Branch',address:'Address',published:true,deleted:false};
  const api = { syncProducts: async()=>({}), products: async()=>[], categories:async()=>[],popularProducts:async()=>[],createCart:async()=>({cartId:'cart',guestToken:'guest',subtotal:0,itemCount:0,items:[]}) };
  const injector = Injector.create({providers:[{provide:StorefrontApi,useValue:api},{provide:BrandTheme,useValue:{}},StorefrontStore]});
  const store = injector.get(StorefrontStore);
  store.business.set({id:'business',businessLocations:[branch]});
  return {store,api};
}
const memory = () => { const data=new Map(); return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}; };
globalThis.localStorage=memory(); globalThis.sessionStorage=memory();
test('cart totals include backend delivery charge and zero charge for pickup', () => {
  const {store}=stateFixture(); store.cart.set({subtotal:650}); store.deliveryMapping.set({deliveryCharges:400});
  assert.equal(store.orderTotal(),1050); store.mode.set('pickup'); assert.equal(store.orderTotal(),650);
  store.mode.set('delivery');store.deliveryMapping.set(null); assert.equal(store.orderTotal(),null);
});
test('branch selection remains usable when optional browser storage is blocked', async () => {
  const {store}=stateFixture(); const saved=globalThis.localStorage;
  globalThis.localStorage={getItem(){throw new Error('Storage blocked');},setItem(){throw new Error('Storage blocked');}};
  try { await store.select('pickup','branch'); assert.equal(store.cart()?.cartId,'cart'); assert.equal(store.error(),''); }
  finally {globalThis.localStorage=saved;}
});
function checkoutFixture() {
  const {store,api}=stateFixture(); store.mode.set('pickup');store.locationId.set('branch');store.cart.set({cartId:'cart',items:[{id:'item'}],subtotal:650});store.guestToken.set('test-guest');store.sessionToken.set('test-session');
  let calls=0;
  api.checkout=async()=>{calls++;return {orderNumber:'TEST-MOCK'};};
  const injector=Injector.create({providers:[{provide:StorefrontStore,useValue:store},FormBuilder]});
  const checkout=runInInjectionContext(injector,()=>new Checkout());
  checkout.form.patchValue({customerName:'Test Customer',customerMobile:'03001234567'});
  return {checkout,store,api,calls:()=>calls};
}
test('checkout blocks invalid mobile, whitespace-only name, and invalid email before HTTP',async()=>{
  for(const patch of [{customerMobile:'02001234567'},{customerName:'   '},{customerEmail:'bad-email'}]) {
    const f=checkoutFixture();f.checkout.form.patchValue(patch);await f.checkout.submit();assert.equal(f.calls(),0);
  }
});
test('checkout forwards both tokens and clears cart only after confirmed success',async()=>{
  const f=checkoutFixture();let args;
  f.api.checkout=async(...values)=>{args=values;return {orderNumber:'TEST-MOCK'};};
  await f.checkout.submit();assert.equal(args[0].orderType,'Pickup');assert.equal(args[1],'test-guest');assert.equal(args[2],'test-session');assert.equal(f.store.cart(),null);assert.equal(f.checkout.order().orderNumber,'TEST-MOCK');
});
test('uncertain server failure preserves cart and blocks accidental duplicate order',async()=>{
  const f=checkoutFixture();let calls=0;f.api.checkout=async()=>{calls++;throw new Error('Network unavailable');};
  await f.checkout.submit();await f.checkout.submit();assert.equal(calls,1);assert.equal(f.checkout.uncertain(),true);assert.equal(f.store.cart().cartId,'cart');
});
test('duplicate submit is ignored while the first request is pending',async()=>{
  const f=checkoutFixture();let calls=0;let finish;f.api.checkout=()=>{calls++;return new Promise(resolve=>finish=resolve);};
  const first=f.checkout.submit();await f.checkout.submit();assert.equal(calls,1);finish({orderNumber:'TEST-MOCK'});await first;
});
test('decimal server fees remain visible and included in displayed totals',()=>{
 const {store}=stateFixture();store.cart.set({subtotal:650});store.deliveryMapping.set({deliveryCharges:399.87});assert.equal(store.orderTotal(),1049.87);
 const pipe=new CurrencyPipe('en-US');assert.equal(pipe.transform(store.orderTotal(),'PKR','Rs. ','1.0-2'),'Rs. 1,049.87');
});
test('explicit 4xx rejection keeps cart and allows a corrected retry',async()=>{
 const f=checkoutFixture();f.api.checkout=async()=>{throw new HttpErrorResponse({status:400});};await f.checkout.submit();assert.equal(f.checkout.uncertain(),false);assert.equal(f.store.cart().cartId,'cart');assert.match(f.checkout.error(),/not accepted/);
});
test('catalog outage surfaces an error and never creates a cart',async()=>{
 const f=stateFixture();f.api.products=async()=>{throw new Error('Catalog unavailable');};await f.store.select('pickup','branch');assert.equal(f.store.cart(),null);assert.match(f.store.error(),/Catalog unavailable/);assert.equal(f.store.loading(),false);
});
test('logout clears an in-memory session even if session storage is blocked',()=>{
 const {store}=stateFixture();const saved=globalThis.sessionStorage;globalThis.sessionStorage={setItem(){throw Error('blocked');},removeItem(){throw Error('blocked');}};
 try {store.saveSession('test-session');assert.equal(store.sessionToken(),'test-session');store.logout();assert.equal(store.sessionToken(),'');}finally{globalThis.sessionStorage=saved;}
});

test('product detail preserves catalog variant IDs and prices', async()=>{
 const f=fixture();f.respond({product:{id:'master'},hasVariants:true,variants:[{ecommerceProductId:'variant-row',productVariantId:'source-variant',name:'Large',sellingPrice:700}]});
 const detail=await f.api.product('coffee','business','branch');assert.equal(detail.hasVariants,true);assert.equal(detail.variants[0].ecommerceProductId,'variant-row');
});
test('variant cart add uses its catalog ID and accepts authoritative backend prices',async()=>{
 const f=stateFixture();f.store.locationId.set('branch');f.store.cart.set({cartId:'cart',items:[],subtotal:0});f.store.guestToken.set('guest');
 const variant={ecommerceProductId:'variant-row',productVariantId:'source',name:'Large',sellingPrice:700,maxOrderQuantity:2};let args;
 f.api.add=async(...v)=>{args=v;};f.api.cart=async()=>({cartId:'cart',items:[{ecommerceProductId:'variant-row',unitPrice:725,quantity:1}],subtotal:725});
 assert.equal(await f.store.add({id:'master',hasVariants:true,variants:[variant]},1,variant),true);
 assert.deepEqual(args,['cart','guest','variant-row',1]);assert.equal(f.store.cart().subtotal,725);
});
test('variant master, unavailable option, and excessive quantity never mutate cart',async()=>{
 const f=stateFixture();f.store.locationId.set('branch');f.store.cart.set({cartId:'cart',items:[],subtotal:0});let calls=0;f.api.add=async()=>{calls++;};
 const variant={ecommerceProductId:'variant-row',productVariantId:'source',name:'Large',sellingPrice:700,maxOrderQuantity:2};const product={id:'master',hasVariants:true,variants:[variant]};
 assert.equal(await f.store.add(product,1),false);assert.equal(await f.store.add(product,3,variant),false);
 assert.equal(await f.store.add({...product,variants:[{...variant,isAvailable:false}]},1,{...variant,isAvailable:false}),false);assert.equal(calls,0);
});
test('malformed or missing required variant options fail closed',async()=>{
 const f=fixture();f.respond({product:{id:'master'},hasVariants:true,variants:[]});await assert.rejects(f.api.product('coffee','business','branch'),/options are unavailable/);
});

test('tracking distinguishes missing orders from network, server and contract failures',()=>{
 assert.match(trackingError(new HttpErrorResponse({status:404})),/No order matched/);
 assert.match(trackingError(new HttpErrorResponse({status:0})),/Unable to reach/);
 assert.match(trackingError(new HttpErrorResponse({status:503})),/temporarily unavailable/);
 assert.match(trackingError(new Error('invalid contract')),/unexpected response/);
 assert.equal(trackingError(new HttpErrorResponse({status:400,error:{Message:'Invalid order reference.'}})),'Invalid order reference.');
});
test('simultaneous catalog loads share a request without caching later refreshes',async()=>{
 const f=fixture();f.respond({products:[]});await Promise.all([f.api.products('b','l'),f.api.products('b','l')]);assert.equal(f.calls.length,1);
 await f.api.products('b','l');assert.equal(f.calls.length,2);
 await Promise.all([f.api.products('b','l'),f.api.products('b','other')]);assert.equal(f.calls.length,4);
});

test('variant cart images use the selected option image or its master image across reload',async()=>{
 const f=fixture();f.respond({product:{id:'image-master',imageUrl:'/Images/Products/master.jpg'},hasVariants:true,variants:[
 {ecommerceProductId:'image-variant-a',productVariantId:'a',name:'Small',sellingPrice:500},
 {ecommerceProductId:'image-variant-b',productVariantId:'b',name:'Large',sellingPrice:700,imageUrl:'/Images/Products/large.jpg'}]});
 await f.api.product('coffee','b','l');
 assert.equal(f.api.cartImages()['image-variant-a'],'/Images/Products/master.jpg');
 const restored=fixture();restored.respond({cart:{cartId:'cart',subTotal:1200,items:[{ecommerceProductId:'image-variant-a'},{ecommerceProductId:'image-variant-b'}]}});
 const cart=await restored.api.cart('cart','guest');
 assert.equal(cart.items[0].imageUrl,'/Images/Products/master.jpg');assert.equal(cart.items[1].imageUrl,'/Images/Products/large.jpg');
 restored.respond({cart:{cartId:'cart',subTotal:500,items:[{ecommerceProductId:'image-variant-a',imageUrl:'/Images/Products/new.jpg'}]}});
 assert.equal((await restored.api.cart('cart','guest')).items[0].imageUrl,'/Images/Products/new.jpg');
});

test('card on pickup is shown and forwarded in supported order notes',async()=>{
 const f=checkoutFixture();let request;f.checkout.form.patchValue({paymentMethod:'card',notes:'Call on arrival'});
 f.api.checkout=async(body)=>{request=body;return {orderNumber:'TEST-CARD'};};
 assert.equal(f.checkout.paymentLabel(),'Pay by card at pickup');await f.checkout.submit();
 assert.equal(request.notes,'Pay by card at pickup\nCall on arrival');assert.equal('paymentMethod' in request,false);
});
test('card on delivery is shown and forwarded with the mapped delivery area',async()=>{
 const f=checkoutFixture();f.store.mode.set('delivery');f.store.deliveryMapping.set({id:'area',businessLocationId:'branch',deliveryCharges:100});
 const injector=Injector.create({providers:[{provide:StorefrontStore,useValue:f.store},FormBuilder]});
 const checkout=runInInjectionContext(injector,()=>new Checkout());
 checkout.form.patchValue({customerName:'Test Customer',customerMobile:'03001234567',deliveryAddress:'House 1',area:'Area',city:'City',paymentMethod:'card'});
 let request;f.api.checkout=async(body)=>{request=body;return {orderNumber:'TEST-CARD'};};
 assert.equal(checkout.paymentLabel(),'Card on delivery');await checkout.submit();assert.equal(request.notes,'Card on delivery');assert.equal(request.deliveryAreaId,'area');
});


test('tracking toast persists until dismissed or replaced by a new status change',()=>{
 const state=value=>{const f=()=>value;f.set=v=>{value=v;};return f;};
 const tracker=Object.create(OrderTracking.prototype);tracker.status=state(null);tracker.statusToast=state(null);
 const initial={orderNumber:'TEST',orderStatus:'Pending'};tracker.acceptStatus(initial);assert.equal(tracker.statusToast(),null);
 const confirmed={...initial,orderStatus:'Confirmed'};tracker.acceptStatus(confirmed);assert.equal(tracker.statusToast(),confirmed);
 tracker.acceptStatus({...confirmed,paymentStatus:'Paid'});assert.equal(tracker.statusToast(),confirmed);
 tracker.statusToast.set(null);tracker.acceptStatus(confirmed);assert.equal(tracker.statusToast(),null);
 const ready={...initial,orderStatus:'Ready'};tracker.acceptStatus(ready);assert.equal(tracker.statusToast(),ready);
 const delivered={...initial,orderStatus:'Delivered'};tracker.acceptStatus(delivered);assert.equal(tracker.statusToast(),delivered);
 assert.equal(tracker.status(),delivered);
});
