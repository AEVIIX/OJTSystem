(function () {
  const box = document.getElementById('adminContent');
  if (!box) return;

  if (typeof adminReady === 'function' && !adminReady(box)) return;

  const title = document.getElementById('pageTitle');
  const summary = document.getElementById('summary');
  const esc = typeof adminEsc === 'function'
    ? adminEsc
    : s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const API_ROOT =
    (typeof ADMIN_API !== 'undefined' && ADMIN_API) ||
    (typeof getApiBase === 'function' && getApiBase() + '/api') ||
    'https://ojtsystem-backend.vercel.app/api';

  const canonCourse = typeof adminCanonicalCourse === 'function'
    ? adminCanonicalCourse
    : c => String(c || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

  const getCodes = typeof adminCourseCodes === 'function'
    ? adminCourseCodes
    : () => [...new Set(companies.map(c => String(c.course || '').trim()).filter(Boolean))];

  const getFullName = typeof adminCourseFullName === 'function'
    ? adminCourseFullName
    : code => code;

  const getHashCourse = typeof adminHashCourse === 'function'
    ? adminHashCourse
    : () => decodeURIComponent((location.hash || '').replace(/^#/, ''));

  const setHashCourse = typeof adminSetCourse === 'function'
    ? adminSetCourse
    : code => { location.hash = code ? '#' + encodeURIComponent(code) : ''; };

  const showCourseTag = typeof adminShowCourseTag === 'function'
    ? adminShowCourseTag
    : () => {};

  const coursesLoadedFlag = () =>
    (typeof adminCoursesLoaded !== 'undefined' ? adminCoursesLoaded : true);

  const coursesErrorVal = () =>
    (typeof adminCoursesError !== 'undefined' ? adminCoursesError : '');

  let companies = [];
  let courseQuery = '';
  let lastError = '';

  function getTokenSafe() {
    if (typeof adminGetToken === 'function') return adminGetToken();
    const acc = typeof getAccount === 'function' ? getAccount() : null;
    return (acc && acc.token) || localStorage.getItem('token') || localStorage.getItem('ojt_token') || '';
  }

  async function api(path, options = {}) {
    const token = getTokenSafe();
    if (!token) throw new Error('Admin session token not found. Please log in again.');

    const res = await fetch(API_ROOT + path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token,
        ...(options.headers || {})
      }
    });

    let data = {};
    try {
      data = await res.json();
    } catch {
      throw new Error('Server returned an invalid response.');
    }

    if (!res.ok || data.success === false) {
      throw new Error(data.message || `Request failed (${res.status}).`);
    }
    return data;
  }

  async function loadCompaniesFromDB() {
    const data = await api('/admin/companies');
    companies = Array.isArray(data.companies)
      ? data.companies
      : Array.isArray(data)
        ? data
        : [];
  }

  function courseCompanies(code) {
    const target = canonCourse(code);
    return companies.filter(c => {
      const compCourse = canonCourse(c.course || '');
      return !!target && compCourse === target;
    });
  }

  function numbers(code) {
    const list = courseCompanies(code);
    let students = 0;
    list.forEach(c => {
      const picks = Array.isArray(c.selections) ? c.selections : [];
      students += picks.length;
    });
    return { companies: list, students };
  }

  function addDashCardStyles() {
    if (document.getElementById('adminDashCardStyles')) return;

    const style = document.createElement('style');
    style.id = 'adminDashCardStyles';
    style.textContent = `
      .dash-toolbar {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-top: 10px;
        margin-bottom: 16px;
      }

      .dash-search-input {
        width: 100%;
        max-width: 420px;
        padding: 10px 14px;
        border: 1px solid #d1d5db;
        border-radius: 10px;
        background: #ffffff;
        color: #111827;
        font: inherit;
        font-size: 14px;
      }

      .dash-search-input:focus {
        outline: none;
        border-color: #780000;
      }

      .dash-req-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
        gap: 18px;
        margin-top: 8px;
      }

      .dash-req-card {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        justify-content: center;
        gap: 6px;
        text-align: left;
        background: #ffffff;
        color: #111827;
        border: 1.5px solid #e5e7eb;
        border-left: 5px solid #780000;
        border-radius: 12px;
        padding: 18px 20px;
        cursor: pointer;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.06);
        transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
        font-family: inherit;
      }

      .dash-req-card:hover,
      .dash-req-card:focus-visible {
        transform: translateY(-2px);
        border-color: #780000;
        border-left: 5px solid #780000;
        box-shadow: 0 8px 20px rgba(120, 0, 0, 0.14);
        outline: none;
      }

      .dash-req-full {
        font-size: 15px;
        font-weight: 700;
        color: #780000;
        line-height: 1.3;
        text-transform: uppercase;
      }

      .dash-req-code {
        font-size: 13px;
        font-weight: 700;
        color: #111827;
        line-height: 1.3;
        letter-spacing: 0.02em;
      }

      .dash-req-meta {
        font-size: 12px;
        color: #6b7280;
        line-height: 1.35;
        margin-top: 2px;
      }
    `;

    document.head.appendChild(style);
  }

  function drawDashCards() {
    const container = document.getElementById('dashCourseCardsList');
    if (!container) return;

    const codes = getCodes();
    const items = codes.map(code => {
      const fullName = getFullName(code);
      const n = numbers(code);
      return {
        code,
        fullName,
        companiesCount: n.companies.length,
        studentsCount: n.students
      };
    });

    const terms = courseQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const filtered = items.filter(item => {
      if (!terms.length) return true;
      const hay = `${item.code} ${item.fullName}`.toLowerCase();
      return terms.every(t => hay.includes(t));
    });

    if (!filtered.length) {
      container.innerHTML = `
        <p class="empty">
          ${items.length ? 'No matching course found.' : 'No courses in database yet. Add course codes first.'}
        </p>
      `;
      return;
    }

    container.innerHTML = `
      <div class="dash-req-grid">
        ${filtered.map(item => `
          <button type="button" class="dash-req-card" data-course="${esc(item.code)}">
            <span class="dash-req-full">${esc(item.fullName)}</span>
            <strong class="dash-req-code">${esc(item.code)}</strong>
            <span class="dash-req-meta">${item.companiesCount} ${item.companiesCount === 1 ? 'company' : 'companies'} · ${item.studentsCount} ${item.studentsCount === 1 ? 'student' : 'students'}</span>
          </button>
        `).join('')}
      </div>
    `;
  }

  function showCourses() {
    if (title) title.textContent = 'Courses';
    showCourseTag('');
    if (summary) summary.textContent = 'Search or click a course to see its companies and students';
    addDashCardStyles();

    if (lastError) {
      box.innerHTML = `<p class="empty">${esc(lastError)}</p>`;
      return;
    }

    const errText = coursesErrorVal();
    if (errText) {
      box.innerHTML = `
        <div class="empty">
          ${esc(errText)}
          <br>
          <button type="button" class="admin-course-retry">Retry</button>
        </div>
      `;
      return;
    }

    if (!coursesLoadedFlag()) {
      box.innerHTML = '<p class="empty">Loading assigned courses...</p>';
      return;
    }

    box.innerHTML = `
      <div class="dash-toolbar">
        <input
          type="search"
          id="dashCourseSearch"
          class="dash-search-input"
          value="${esc(courseQuery)}"
          placeholder="Search short code or full course name"
          aria-label="Search course by short code or full name"
        >
      </div>
      <div id="dashCourseCardsList"></div>
    `;

    drawDashCards();
  }

  function showCourse(code) {
    const n = numbers(code);
    if (title) title.textContent = 'Students’ Selected Companies';
    showCourseTag(code);
    if (summary) summary.textContent = n.students + (n.students === 1 ? ' student has' : ' students have') + ' selected a company';

    const cards = n.companies.map(c => {
      const list = Array.isArray(c.selections) ? c.selections : [];
      const maxSlots = Math.max(1, Number(c.slots) || 1);
      const rows = Math.max(maxSlots, list.length);
      const items = Array.from({ length: rows }, (_, i) => {
        const s = list[i];
        return s
          ? `<li title="${esc(s.name || s.username || '')} - ${esc(s.course || '')} - ${esc(s.section || '')} | ${esc(s.contact || '')}"><span class="nm">${esc(s.name || s.username || '')}</span><small>${esc(s.course || '')} - ${esc(s.section || '')} | ${esc(s.contact || '')}</small></li>`
          : '<li></li>';
      }).join('');
      return `
        <article class="card">
          <h3>${esc(c.name)}</h3>
          <p class="details">${esc(c.details)}</p>
          <p class="slot-title">Slot (${list.length}/${maxSlots})</p>
          <ol class="slots${rows > 3 ? ' scroll' : ''}"${rows > 3 ? ' tabindex="0" aria-label="Students who selected this company"' : ''}>${items}</ol>
        </article>`;
    }).join('');

    box.innerHTML = '<button type="button" class="back-btn" id="backBtn">← All courses</button>' +
      (cards ? '<section class="grid">' + cards + '</section>'
             : '<p class="empty">This course has no companies yet. Add one in “Manage Company”.</p>');
  }

  function render() {
    const code = getHashCourse();
    if (code) showCourse(code);
    else showCourses();
  }

  box.addEventListener('click', e => {
    const card = e.target.closest('[data-course]');
    if (card) return setHashCourse(card.dataset.course);
    if (e.target.closest('#backBtn')) setHashCourse('');
  });

  box.addEventListener('input', e => {
    if (e.target.id === 'dashCourseSearch') {
      courseQuery = e.target.value;
      drawDashCards();
    }
  });

  window.addEventListener('admincoursesupdated', render);
  window.addEventListener('hashchange', render);

  const loadCoursesFn = typeof adminLoadCoordinatorCourses === 'function'
    ? adminLoadCoordinatorCourses
    : () => Promise.resolve();

  Promise.all([
    loadCompaniesFromDB().catch(err => {
      lastError = err.message || 'Unable to load companies.';
    }),
    loadCoursesFn().catch(() => {})
  ]).then(() => {
    render();
    document.body.dataset.ready = '1';
  });

  setInterval(() => {
    if (!document.hidden) {
      loadCompaniesFromDB()
        .then(() => {
          lastError = '';
          render();
        })
        .catch(() => {});
    }
  }, 15000);
})();