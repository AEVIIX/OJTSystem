const COMPANIES_KEY = 'ojt_companies';
const KEY = 'ojt_selections';
const MINE_KEY = 'ojt_my_entry';
const SETTINGS_KEY = 'ojt_settings';
const REQUESTS_KEY = 'ojt_requests';

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function getApiBase() {
  if (typeof API_BASE !== 'undefined' && API_BASE) return API_BASE;
  if (typeof window !== 'undefined' && window.API_BASE) return window.API_BASE;
  return 'https://ojtsystem-backend.vercel.app';
}

function getAuthToken() {
  const fromSessionObj = (() => {
    try {
      const raw = sessionStorage.getItem('ojt_session');
      const parsed = raw ? JSON.parse(raw) : null;
      return (parsed && parsed.token) || '';
    } catch {
      return '';
    }
  })();

  return (
    fromSessionObj ||
    localStorage.getItem('token') ||
    localStorage.getItem('ojt_token') ||
    localStorage.getItem('authToken') ||
    sessionStorage.getItem('token') ||
    ''
  );
}

function getCurrentUser() {
  if (typeof getSession === 'function') {
    const s = getSession();
    if (s && typeof s === 'object') return s;
  }
  const keys = ['ojt_user', 'user', 'student', 'coordinator', 'currentUser'];
  for (const k of keys) {
    const val = readJSON(k, null);
    if (val && typeof val === 'object') return val;
  }
  return {};
}

async function apiRequest(endpoint, options = {}) {
  const token = getAuthToken();
  const headers = Object.assign(
    { 'Content-Type': 'application/json' },
    options.headers || {}
  );
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${getApiBase()}${endpoint}`, Object.assign({}, options, { headers }));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

function normalizeCompanyItem(c) {
  return Object.assign({}, c, {
    id: c.id || c._id,
    course: c.course || (c.coordinator && c.coordinator.course) || '',
    slots: Number(c.slots) || 1,
    selections: Array.isArray(c.selections) ? c.selections : []
  });
}

function loadCompaniesSync() {
  const c = readJSON(COMPANIES_KEY, []);
  return Array.isArray(c) ? c.map(normalizeCompanyItem) : [];
}

function saveCompanies(list) {
  localStorage.setItem(COMPANIES_KEY, JSON.stringify(Array.isArray(list) ? list : []));
}

async function fetchCompanies(role = 'student') {
  try {
    const endpoint =
      role === 'coordinator'
        ? '/api/coordinator/companies'
        : role === 'admin'
          ? '/api/admin/companies'
          : '/api/student/companies';

    const data = await apiRequest(endpoint, { method: 'GET' });
    const list = Array.isArray(data.companies) ? data.companies.map(normalizeCompanyItem) : [];
    saveCompanies(list);
    return list;
  } catch (err) {
    console.error('FETCH COMPANIES FALLBACK ERROR:', err);
    return loadCompaniesSync();
  }
}

function loadCompanies() {
  return loadCompaniesSync();
}

function loadSelections() {
  const saved = readJSON(KEY, null);
  if (saved && typeof saved === 'object') return saved;

  const map = {};
  for (const c of loadCompaniesSync()) {
    const id = c.id || c._id;
    if (id) map[id] = Array.isArray(c.selections) ? c.selections : [];
  }
  return map;
}

function saveSelections(data) {
  localStorage.setItem(KEY, JSON.stringify(data || {}));
}

function loadMine() {
  return readJSON(MINE_KEY, null);
}

/* ---------------- course scope ---------------- */
const normCourse = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

function myCourse() {
  const u = getCurrentUser();
  if (u && u.course) return u.course;
  const s = (typeof getSession === 'function') ? getSession() : null;
  return s && s.course ? s.course : '';
}

function companyVisible(c, course) {
  const targetCourse = course || myCourse();
  const itemCourse = c.course || (c.coordinator && c.coordinator.course) || '';
  return !!targetCourse && normCourse(itemCourse) === normCourse(targetCourse);
}

function requestVisible(r, course) {
  const targetCourse = course || myCourse();
  return !!targetCourse && normCourse(r.course) === normCourse(targetCourse);
}

/* ---------------- search + open/closed state of a company ---------------- */
function companyMatches(c, query) {
  const clean = text => String(text == null ? '' : text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const typed = clean(query).split(/\s+/).filter(Boolean);
  const all = clean(c.name) + ' ' + clean(c.details);
  const words = all.split(/[^a-z0-9]+/).filter(Boolean);
  return typed.every(t => words.some(w => w.startsWith(t)) || (t.length >= 4 && all.includes(t)));
}

function endOfDay(dateText) {
  const p = String(dateText).split('-').map(Number);
  return new Date(p[0], p[1] - 1, p[2], 23, 59, 59, 999).getTime();
}

function todayPlus(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function companyIsClosed(c) {
  return !!c.closed || (!!c.closesAt && Date.now() > endOfDay(c.closesAt));
}

function companyStateText(c) {
  if (c.closed) return 'Closed (disabled)';
  if (c.closesAt) {
    if (Date.now() > endOfDay(c.closesAt)) return 'Closed (deadline passed)';
    const p = c.closesAt.split('-').map(Number);
    return 'Open until ' + new Date(p[0], p[1] - 1, p[2]).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  return 'Open';
}

function loadSettings(course) {
  const all = readJSON(SETTINGS_KEY, {});
  const mine = (course && all.byCourse && all.byCourse[normCourse(course)]) || {};
  return Object.assign({ selectionOpen: true, defaultSlots: 2 }, mine);
}

function saveSettings(s, course) {
  const all = readJSON(SETTINGS_KEY, {});
  all.byCourse = all.byCourse || {};
  all.byCourse[normCourse(course)] = { selectionOpen: s.selectionOpen, defaultSlots: s.defaultSlots };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(all));
}

function loadRequests() {
  const r = readJSON(REQUESTS_KEY, []);
  return Array.isArray(r) ? r : [];
}

function saveRequests(list) {
  localStorage.setItem(REQUESTS_KEY, JSON.stringify(Array.isArray(list) ? list : []));
}

async function fetchRequests(role = 'student') {
  try {
    const endpoint =
      role === 'coordinator'
        ? '/api/coordinator/requests'
        : role === 'admin'
          ? '/api/admin/requests'
          : '/api/student/requests';

    const data = await apiRequest(endpoint, { method: 'GET' });
    const list = Array.isArray(data.requests) ? data.requests : [];
    saveRequests(list);
    return list;
  } catch {
    return loadRequests();
  }
}

async function selectCompanyApi(companyId) {
  const data = await apiRequest(`/api/student/companies/${companyId}/select`, {
    method: 'POST'
  });
  return data.company ? normalizeCompanyItem(data.company) : null;
}

async function cancelCompanySelectionApi(companyId) {
  const data = await apiRequest(`/api/student/companies/${companyId}/select`, {
    method: 'DELETE'
  });
  return data.company ? normalizeCompanyItem(data.company) : null;
}

async function createCompanyRequestApi(payload) {
  const data = await apiRequest('/api/student/requests', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  return data.request || null;
}