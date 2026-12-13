export async function api(path, { token, method = 'GET', body, signal } = {}) {
  const response = await fetch((import.meta.env.VITE_API_URL || '/api') + path, {
    method, signal, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.message || 'Request failed (' + response.status + ')'), { status: response.status });
  return data;
}
