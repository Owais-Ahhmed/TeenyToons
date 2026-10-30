/** Server-only login. No credentials or tokens are returned to storefront clients. */
export async function loginWithCredentials(
  baseUrl: string,
  credentials: { userName?: string; password?: string },
  request: typeof fetch = fetch,
): Promise<string> {
  const { userName, password } = credentials;
  if (!userName || !password) {
    throw new Error('Business authentication is not configured on the server.');
  }
  const response = await request(`${baseUrl}/authService/User/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userName, password }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Business authentication failed.');
  const data = await response.json();
  const token = data.token ?? data.accessToken ?? data.data?.token ?? data.data?.accessToken;
  if (typeof token !== 'string' || !token)
    throw new Error('The authentication response token field is not recognized.');
  return token;
}
