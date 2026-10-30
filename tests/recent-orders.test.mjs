import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readRecentOrders,saveRecentOrder,ORDER_RETENTION_MS,recentOrdersKey} from '../src/app/features/tracking/recent-orders.ts';
const memory=()=>{const rows=new Map();return {getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};};
test('confirmed order survives a new read and expires exactly after 150 minutes',()=>{
 globalThis.localStorage=memory();saveRecentOrder('TGH','TEST-ONE',1000);
 assert.equal(readRecentOrders('TGH',1001)[0].orderNumber,'TEST-ONE');
 assert.equal(readRecentOrders('TGH',1000+ORDER_RETENTION_MS-1).length,1);
 assert.deepEqual(readRecentOrders('TGH',1000+ORDER_RETENTION_MS),[]);
 assert.equal(localStorage.getItem(recentOrdersKey('TGH')),null);
});
test('recent orders are business scoped, support multiple orders and do not extend expiry',()=>{
 globalThis.localStorage=memory();saveRecentOrder('TGH','ONE',1000);saveRecentOrder('TGH','TWO',2000);saveRecentOrder('TGH','ONE',3000);
 assert.deepEqual(readRecentOrders('TGH',3000).map(o=>o.orderNumber),['TWO','ONE']);
 assert.equal(readRecentOrders('TGH',3000)[1].expiresAt,1000+ORDER_RETENTION_MS);
 assert.deepEqual(readRecentOrders('OTHER',3000),[]);
});
test('malformed and blocked local storage cannot interrupt order success',()=>{
 globalThis.localStorage=memory();localStorage.setItem(recentOrdersKey('TGH'),'not json');assert.deepEqual(readRecentOrders('TGH'),[]);
 globalThis.localStorage={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
 assert.doesNotThrow(()=>saveRecentOrder('TGH','ONE'));assert.deepEqual(readRecentOrders('TGH'),[]);
});
