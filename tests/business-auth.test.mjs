import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loginWithCredentials } from '../src/server/business-auth.ts';
test('valid configured credentials reach the auth endpoint instead of throwing unconditionally', async () => {
  let calls = 0;
  const token = await loginWithCredentials(
    'https://example.test/apigateway',
    { userName: 'test-admin', password: 'fake-password' },
    async (url, options) => {
      calls++;
      assert.equal(url, 'https://example.test/apigateway/authService/User/login');
      assert.equal(options.method, 'POST');
      assert.deepEqual(JSON.parse(options.body), {
        userName: 'test-admin',
        password: 'fake-password',
      });
      return new Response(JSON.stringify({ token: 'fake-test-token' }), { status: 200 });
    },
  );
  assert.equal(calls, 1);
  assert.equal(token, 'fake-test-token');
});
test('missing server credentials fail before any network request', async () => {
  for (const credentials of [{}, { userName: 'test-admin' }, { password: 'fake-password' }])
    await assert.rejects(
      loginWithCredentials('https://example.test', credentials, async () => {
        assert.fail('Network should not be called');
      }),
      /not configured/,
    );
});
test('invalid credentials and unrecognized token responses do not create authenticated sessions', async () => {
  const credentials = { userName: 'test-admin', password: 'fake-password' };
  await assert.rejects(
    loginWithCredentials(
      'https://example.test',
      credentials,
      async () => new Response('{}', { status: 401 }),
    ),
    /authentication failed/,
  );
  await assert.rejects(
    loginWithCredentials(
      'https://example.test',
      credentials,
      async () => new Response('{}', { status: 200 }),
    ),
    /token field/,
  );
});
