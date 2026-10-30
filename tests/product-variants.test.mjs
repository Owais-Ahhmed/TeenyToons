import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectableVariants } from '../src/app/core/models/product-variants.ts';
const base={id:'variant',productId:'product',businessId:'business',businessLocationId:'branch',variantName:'Veteran',price:550,published:true,deleted:false};
test('default variant is hidden, including case and surrounding spaces',()=>{
 for(const name of ['Default Variant',' default variant ']) assert.deepEqual(selectableVariants([{...base,variantName:name}],'product','business','branch'),[]);
});
test('selected variant price and parent product ID are preserved',()=>{
 assert.deepEqual(selectableVariants([base,{...base,id:'variant-2',variantName:'Caturra',price:700}],'product','business','branch').map(v=>[v.productId,v.price]),[['product',550],['product',700]]);
});
test('variants exclude unpublished, deleted, unrelated and invalid prices',()=>{
 for(const patch of [{published:false},{deleted:true},{productId:'other'},{businessId:'other'},{businessLocationId:'other'},{price:-1},{price:NaN},{price:'550'}]) assert.equal(selectableVariants([{...base,...patch}],'product','business','branch').length,0);
});
test('business-wide variants are valid for the selected branch',()=>assert.equal(selectableVariants([{...base,businessLocationId:'00000000-0000-0000-0000-000000000000'}],'product','business','branch').length,1));
