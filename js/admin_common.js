const ADMIN_API = (window.OJT_API_BASE || 'https://ojtsystem-backend.vercel.app') + '/api';

let adminCourseCatalog = [];
let adminAssignedCourses = [];
let adminCoursesLoaded = false;
let adminCoursesError = '';

function adminEsc(text) {
  return String(text == null ? '' : text).replace(/[&<>"']/g, ch =>
    ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch])
  );
}

function adminCanonicalCourse(course) {
  const raw = String(course || '').trim().toUpperCase();
  if (!raw) return '';

  const compact = raw.replace(/[^A-Z0-9]/g, '');

  const found = adminCourseCatalog.find(item => {
    const itemCode = String(item.code || '').trim().toUpperCase();
    const itemFull = String(item.fullName || '').trim().toUpperCase();
    return (
      itemCode === raw ||
      itemCode.replace(/[^A-Z0-9]/g, '') === compact ||
      itemFull === raw ||
      itemFull.replace(/[^A-Z0-9]/g, '') === compact
    );
  });

  if (found && found.code) {
    return String(found.code).trim().toUpperCase();
  }

  return raw;
}

function adminCourseFullName(code) {
  const raw = String(code || '').trim().toUpperCase();
  if (!raw) return '';

  const canonical = adminCanonicalCourse(raw);
  const found = adminCourseCatalog.find(item => {
    const itemCode = String(item.code || '').trim().toUpperCase();
    const itemFull = String(item.fullName || '').trim().toUpperCase();
    return itemCode === canonical || itemFull === raw;
  });

  if (found && found.fullName) {
    return String(found.fullName).trim();
  }

  return canonical;
}

function adminGetToken() {
  return sessionStorage.getItem('ojt_admin_token') ||
    (typeof getSession === 'function' && getSession()?.token) ||
    '';
}

function adminGetSession() {
  return typeof getSession === 'function' ? getSession() : null;
}

async function adminLoadCoordinatorCourses() {
  const token = adminGetToken();

  if (!token) {
    adminCoursesError = 'Admin session not found. Please log in again.';
    adminCoursesLoaded = true;
    adminCourseCatalog = [];
    adminAssignedCourses = [];
    window.dispatchEvent(new Event('admincoursesupdated'));
    return;
  }

  const headers = { Authorization: `Bearer ${token}` };
  const catalogMap = new Map();
  const activeSet = new Set();

  const registerCourse = (rawCourse, rawCode) => {
    const cStr = String(rawCourse || '').trim();
    const kStr = String(rawCode || '').trim().toUpperCase();

    const shortCode = kStr || cStr.toUpperCase();
    const fullName = cStr || kStr;

    if (!shortCode) return;

    if (!catalogMap.has(shortCode)) {
      catalogMap.set(shortCode, {
        code: shortCode,
        fullName: fullName || shortCode
      });
    } else if (fullName && fullName !== shortCode) {
      catalogMap.get(shortCode).fullName = fullName;
    }

    activeSet.add(shortCode);
  };

  try {
    const codeRes = await fetch(`${ADMIN_API}/admin/course-codes`, {
      headers,
      cache: 'no-store'
    });

    if (codeRes && codeRes.ok) {
      const codeData = await codeRes.json().catch(() => ({}));
      const list = Array.isArray(codeData.courseCodes)
        ? codeData.courseCodes
        : (Array.isArray(codeData.courses) ? codeData.courses : []);

      list.forEach(item => {
        if (typeof item === 'string') {
          registerCourse(item, '');
        } else {
          registerCourse(item.course || item.courseName, item.code || item.courseCode);
        }
      });
    } else {
      const pubRes = await fetch(`${ADMIN_API}/coordinator/courses`, {
        cache: 'no-store'
      }).catch(() => null);

      if (pubRes && pubRes.ok) {
        const pubData = await pubRes.json().catch(() => ({}));
        (pubData.courses || []).forEach(item => {
          const val = typeof item === 'string' ? item : item.course;
          if (val) registerCourse(val, item.code || '');
        });
      }
    }

    adminCourseCatalog = Array.from(catalogMap.values());
    adminAssignedCourses = Array.from(activeSet).sort((a, b) =>
      a.localeCompare(b)
    );
    adminCoursesError = '';
  } catch (error) {
    console.error('ADMIN COURSE LOAD ERROR:', error);
    adminCoursesError = error.message || 'Unable to load courses from database.';
    adminCourseCatalog = [];
    adminAssignedCourses = [];
  }

  adminCoursesLoaded = true;
  window.dispatchEvent(new Event('admincoursesupdated'));
}

function adminCourseCodes() {
  return adminAssignedCourses.slice();
}

function adminCourseCardsHTML(infoOf, extra) {
  const codes = adminCourseCodes();

  if (adminCoursesError) {
    return `
      <div class="empty">
        ${adminEsc(adminCoursesError)}
        <br>
        <button type="button" class="admin-course-retry">
          Retry
        </button>
      </div>
    `;
  }

  if (!adminCoursesLoaded) {
    return '<p class="empty">Loading assigned courses...</p>';
  }

  if (!codes.length && !extra) {
    return '<p class="empty">No courses in database yet. Add course codes first.</p>';
  }

  return `
    <div class="course-grid">
      ${codes.map(code => `
        <button
          type="button"
          class="course-card"
          data-course="${adminEsc(code)}"
        >
          <span class="course-name">
            ${adminEsc(adminCourseFullName(code))}
          </span>

          <strong class="course-code">
            ${adminEsc(code)}
          </strong>

          <small>
            ${adminEsc(infoOf ? infoOf(code) : '')}
          </small>
        </button>
      `).join('')}

      ${extra || ''}
    </div>
  `;
}

function adminUnassignedCardHTML(info) {
  if (!info) return '';

  return `
    <button
      type="button"
      class="course-card unassigned-card"
      data-course="UNASSIGNED"
    >
      <span class="course-name">
        Companies without a course
      </span>

      <strong class="course-code">
        Unassigned
      </strong>

      <small>
        ${adminEsc(info)}
      </small>
    </button>
  `;
}

function adminShowCourseTag(code) {
  const tag = document.getElementById('courseTag');
  const name = document.getElementById('courseName');

  if (!tag || !name) return;

  if (!code || code === 'UNASSIGNED') {
    tag.hidden = true;
    name.textContent = '';
    return;
  }

  tag.hidden = false;
  name.textContent = adminCourseFullName(code);
}

function adminHashCourse() {
  const hash = window.location.hash.replace(/^#/, '');

  return hash
    ? adminCanonicalCourse(decodeURIComponent(hash))
    : '';
}

function adminSetCourse(code) {
  const newHash = code
    ? encodeURIComponent(adminCanonicalCourse(code))
    : '';

  if (window.location.hash.replace(/^#/, '') === newHash) {
    window.dispatchEvent(new Event('hashchange'));
    return;
  }

  window.location.hash = newHash;
}

function adminReady(box) {
  if (!box) return false;

  const session = adminGetSession();

  if (!session || session.role !== 'admin') {
    box.innerHTML = `
      <p class="empty">
        Admin session not found. Please log in again.
      </p>

      <button
        type="button"
        class="admin-login-retry"
        onclick="window.location.href='admin_login.html'"
      >
        Go to Admin Login
      </button>
    `;

    return false;
  }

  const userName = document.getElementById('userName');

  if (userName) {
    userName.textContent = session.name || 'System Admin';
  }

  return true;
}

function adminKeepFresh(keys, render) {
  let refreshing = false;

  async function refreshCourses() {
    if (refreshing) return;

    refreshing = true;

    try {
      await adminLoadCoordinatorCourses();
      render();
    } finally {
      refreshing = false;
    }
  }

  refreshCourses();

  window.addEventListener('hashchange', render);
  window.addEventListener('focus', refreshCourses);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      refreshCourses();
    }
  });

  window.addEventListener('storage', event => {
    if (!event.key || keys.includes(event.key)) {
      refreshCourses();
    }
  });

  window.addEventListener('admincoursesupdated', () => {
    render();
  });

  setInterval(() => {
    if (!document.hidden) {
      refreshCourses();
    }
  }, 30000);

  return function remember() {
    render();
  };
}

document.addEventListener('click', event => {
  if (event.target.closest('.admin-course-retry')) {
    adminLoadCoordinatorCourses();
  }
});

adminLoadCoordinatorCourses();