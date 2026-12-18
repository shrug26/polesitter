'use strict';
/* ============================== 2. API ================================= */
/* Every rule that decides a result lives on the server. This file only moves requests. */
async function api(path, { method = 'GET', body } = {}){
  const res = await fetch(CONFIG.apiBase + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}
