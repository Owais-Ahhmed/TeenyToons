import { test } from 'node:test';
import assert from 'node:assert/strict';
const base=process.env.STOREFRONT_TEST_URL;
const smoke=(name,fn)=>test(name,{skip:!base},fn);
smoke('server renders branding gate before storefront scripts run',async()=>{
 const r=await fetch(base);const html=await r.text();assert.equal(r.status,200);assert.match(html,/data-branding-ready/);assert.match(html,/Loading your restaurant/);
});
smoke('business proxy rejects an unrelated business code',async()=>{
 const r=await fetch(base+'/storefront-api/business?code=NOT-TTN');assert.equal(r.status,400);
});
smoke('image proxy rejects traversal and unsupported sizes before upstream fetch',async()=>{
 for(const query of ['file=..%2F.env&width=480','file=valid.png&width=9999','file=https%3A%2F%2Fexample.com&width=480']) {
  const r=await fetch(base+'/storefront-api/product-image?'+query);assert.equal(r.status,400);
 }
});
smoke('reverse geocoder rejects malformed coordinates without third-party lookup',async()=>{
 const r=await fetch(base+'/storefront-api/reverse-location',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lat:200,lng:'invalid'})});assert.equal(r.status,400);assert.match(r.headers.get('cache-control'),/no-store/);
});
smoke('browser routes cannot expose environment variables or git config',async()=>{
 for(const path of ['/.env','/.git/config']) {
  const r=await fetch(base+path);const text=await r.text();assert.doesNotMatch(text,/POS_AUTH_PASSWORD\s*=|POS_AUTH_USERNAME\s*=|\[core\]/);
 }
});
smoke('invalid JSON receives a bounded response without internal stack details',async()=>{
 const r=await fetch(base+'/storefront-api/reverse-location',{method:'POST',headers:{'Content-Type':'application/json'},body:'{bad'});assert.equal(r.status,400);assert.doesNotMatch(await r.text(),/SyntaxError|node_modules|server\.mjs/);
});
