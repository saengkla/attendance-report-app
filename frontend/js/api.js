const API_BASE = window.__API_BASE__ || '/api';

function getToken() { return localStorage.getItem('token'); }

function requireAuth() {
  if (!getToken()) { location.href = '/index.html'; return false; }
  return true;
}

async function api(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  const t = getToken();
  if (t) headers.Authorization = `Bearer ${t}`;

  const res = await fetch(`${API_BASE}${path}`, { ...opts, headers });
  if (res.status === 401) {
    localStorage.clear();
    location.href = '/index.html';
    throw new Error('Session หมดอายุ');
  }
  const ct = res.headers.get('content-type') || '';
  if (!res.ok) {
    const msg = ct.includes('json') ? (await res.json()).error : await res.text();
    throw new Error(msg || 'เกิดข้อผิดพลาด');
  }
  if (ct.includes('json')) return res.json();
  return res;
}

async function downloadFile(path, filename) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  if (!res.ok) throw new Error('ดาวน์โหลดไม่สำเร็จ');
  const blob = await res.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}