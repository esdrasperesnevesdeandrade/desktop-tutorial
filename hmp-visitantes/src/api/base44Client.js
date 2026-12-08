// Cliente da API local. Mantém o mesmo formato do SDK do Base44 (base44.entities.X.list, etc.)
// para que as telas funcionem sem alteração, mas fala com o servidor local (pasta server/).

async function request(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
    body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (res.status === 401 && !url.startsWith('/api/auth/')) {
    // Sessão expirou ou não existe: avisa o AuthContext para mostrar a tela de login
    window.dispatchEvent(new Event('hmp:unauthorized'));
  }
  if (!res.ok) {
    const err = new Error(data?.error || `Erro ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

const qs = (params) => {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.set(k, typeof v === 'object' ? JSON.stringify(v) : v); });
  const s = p.toString();
  return s ? `?${s}` : '';
};

function entityApi(name) {
  const base = `/api/entities/${name}`;
  return {
    list: (sort, limit, skip) => request('GET', `${base}${qs({ sort, limit, skip })}`),
    filter: (query, sort, limit, skip) => request('GET', `${base}${qs({ q: query, sort, limit, skip })}`),
    get: (id) => request('GET', `${base}/${id}`),
    create: (data) => request('POST', base, data),
    bulkCreate: (items) => Promise.all(items.map(i => request('POST', base, i))),
    update: (id, data) => request('PUT', `${base}/${id}`, data),
    delete: (id) => request('DELETE', `${base}/${id}`),
  };
}

const notAvailable = (what) => async () => { throw new Error(`${what} não está disponível na versão local`); };

export const base44 = {
  entities: new Proxy({}, { get: (_t, name) => entityApi(String(name)) }),

  functions: {
    // Mantém o formato { data } do SDK original
    invoke: async (name, payload) => ({ data: await request('POST', `/api/functions/${name}`, payload || {}) }),
  },

  integrations: {
    Core: {
      UploadFile: async ({ file }) => {
        const form = new FormData();
        form.append('file', file);
        return request('POST', '/api/upload', form);
      },
      InvokeLLM: notAvailable('InvokeLLM'),
      SendEmail: notAvailable('SendEmail'),
      SendSMS: notAvailable('SendSMS'),
      GenerateImage: notAvailable('GenerateImage'),
      ExtractDataFromUploadedFile: notAvailable('ExtractDataFromUploadedFile'),
    },
  },

  auth: {
    me: () => request('GET', '/api/me'),
    login: (username, password) => request('POST', '/api/auth/login', { username, password }),
    register: (data) => request('POST', '/api/auth/register', data),
    logout: () => request('POST', '/api/auth/logout'),
    changePassword: (password) => request('POST', '/api/me/password', { password }),
    redirectToLogin: () => window.dispatchEvent(new Event('hmp:unauthorized')),
  },

  users: {
    list: () => request('GET', '/api/users'),
    update: (id, data) => request('PUT', `/api/users/${id}`, data),
    delete: (id) => request('DELETE', `/api/users/${id}`),
    uploadSignature: (id, file) => {
      const form = new FormData();
      form.append('file', file);
      return request('POST', `/api/users/${id}/signature`, form);
    },
    removeSignature: (id) => request('DELETE', `/api/users/${id}/signature`),
  },

  sync: {
    getUnits: () => request('GET', '/api/sync/units'),
    setUnits: (active) => request('PUT', '/api/sync/units', { active }),
  },

  mv: {
    surgeries: (atendimento) => request('GET', `/api/mv/cirurgias/${encodeURIComponent(atendimento)}`),
  },

  patients: {
    swapSeen: (id) => request('POST', `/api/patients/${id}/swap-seen`),
  },

  backup: {
    list: () => request('GET', '/api/backup'),
    create: () => request('POST', '/api/backup'),
  },

  settings: {
    uploadLogo: (file) => { const f = new FormData(); f.append('file', file); return request('POST', '/api/logo', f); },
    removeLogo: () => request('DELETE', '/api/logo'),
  },

  appLogs: {
    logUserInApp: async () => {},
  },
};
