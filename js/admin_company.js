(function () {
  const box = document.getElementById('adminContent');
  if (!adminReady(box)) return;

  const title = document.getElementById('pageTitle');
  const summary = document.getElementById('summary');
  const modal = document.getElementById('modal');
  const form = document.getElementById('companyForm');
  const formMsg = document.getElementById('formMsg');
  const esc = adminEsc;

  let companies = [];
  let editingId = null;
  let query = '';
  let courseQuery = '';
  let tools = null;

  const normId = c => String(c._id || c.id || '');
  const companyCourse = c => adminCanonicalCourse(c.course || '');

  async function api(path, options = {}) {
    const token = adminGetToken();
    if (!token) throw new Error('Admin session token not found. Please log in again.');

    const res = await fetch(ADMIN_API + path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token,
        ...(options.headers || {})
      }
    });

    const data = await res.json();
    if (!res.ok || data.success === false) {
      throw new Error(data.message || 'Request failed.');
    }
    return data;
  }

  async function loadAllCompanies() {
    const data = await api('/admin/companies');
    companies = Array.isArray(data.companies)
      ? data.companies.map(c => ({ ...c, id: normId(c) }))
      : [];
  }

  function matchesCourse(c, code) {
    if (code === 'UNASSIGNED') return !companyCourse(c);
    return !!code && companyCourse(c) === adminCanonicalCourse(code);
  }

  function matchesQuery(c, q) {
    if (typeof companyMatches === 'function') return companyMatches(c, q);
    const clean = text => String(text == null ? '' : text).toLowerCase();
    const typed = clean(q).split(/\s+/).filter(Boolean);
    const hay = clean(c.name) + ' ' + clean(c.details);
    return typed.every(t => hay.includes(t));
  }

  function shownCompanies(code) {
    if (code === 'UNASSIGNED') return companies.filter(c => !companyCourse(c));
    return companies.filter(c => matchesCourse(c, code) && matchesQuery(c, query));
  }

  function addCompanyCardStyles() {
    if (document.getElementById('adminCompanyCardStyles')) return;

    const style = document.createElement('style');
    style.id = 'adminCompanyCardStyles';
    style.textContent = `
      .comp-course-toolbar {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-top: 10px;
        margin-bottom: 16px;
      }

      .comp-course-search {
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

      .comp-course-search:focus {
        outline: none;
        border-color: #780000;
      }

      .comp-req-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
        gap: 18px;
        margin-top: 8px;
      }

      .comp-req-card {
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

      .comp-req-card:hover,
      .comp-req-card:focus-visible {
        transform: translateY(-2px);
        border-color: #780000;
        border-left: 5px solid #780000;
        box-shadow: 0 8px 20px rgba(120, 0, 0, 0.14);
        outline: none;
      }

      .comp-req-full {
        font-size: 15px;
        font-weight: 700;
        color: #780000;
        line-height: 1.3;
        text-transform: uppercase;
      }

      .comp-req-code {
        font-size: 13px;
        font-weight: 700;
        color: #111827;
        line-height: 1.3;
        letter-spacing: 0.02em;
      }

      .comp-req-meta {
        font-size: 12px;
        color: #6b7280;
        line-height: 1.35;
        margin-top: 2px;
      }
    `;

    document.head.appendChild(style);
  }

  function drawCourseCards() {
    const container = document.getElementById('compCourseCardsList');
    if (!container) return;

    const codes = typeof adminCourseCodes === 'function' ? adminCourseCodes() : [];
    const noCourse = companies.filter(c => !companyCourse(c)).length;

    const items = codes.map(code => {
      const fullName = typeof adminCourseFullName === 'function'
        ? adminCourseFullName(code)
        : code;
      const count = companies.filter(c => matchesCourse(c, code)).length;
      return {
        code,
        fullName,
        meta: count + (count === 1 ? ' company' : ' companies'),
        isUnassigned: false
      };
    });

    const terms = courseQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const filtered = items.filter(item => {
      if (!terms.length) return true;
      const hay = `${item.code} ${item.fullName}`.toLowerCase();
      return terms.every(t => hay.includes(t));
    });

    const unassignedHTML = noCourse && !terms.length
      ? `
        <button type="button" class="comp-req-card" data-course="UNASSIGNED">
          <span class="comp-req-full">COMPANIES WITHOUT A COURSE</span>
          <strong class="comp-req-code">UNASSIGNED</strong>
          <span class="comp-req-meta">${noCourse} ${noCourse === 1 ? 'company needs' : 'companies need'} a course</span>
        </button>
      `
      : '';

    if (!filtered.length && !unassignedHTML) {
      container.innerHTML = `
        <p class="empty">
          ${items.length ? 'No matching course found.' : 'No courses in database yet. Add course codes first.'}
        </p>
      `;
      return;
    }

    container.innerHTML = `
      <div class="comp-req-grid">
        ${filtered.map(item => `
          <button type="button" class="comp-req-card" data-course="${esc(item.code)}">
            <span class="comp-req-full">${esc(item.fullName)}</span>
            <strong class="comp-req-code">${esc(item.code)}</strong>
            <span class="comp-req-meta">${esc(item.meta)}</span>
          </button>
        `).join('')}
        ${unassignedHTML}
      </div>
    `;
  }

  function showCourses() {
    title.textContent = 'Manage Company';
    adminShowCourseTag('');
    summary.textContent = 'Search or click a course to manage its companies';
    addCompanyCardStyles();

    if (adminCoursesError) {
      box.innerHTML = `
        <div class="empty">
          ${esc(adminCoursesError)}
          <br>
          <button type="button" class="admin-course-retry">Retry</button>
        </div>
      `;
      return;
    }

    if (!adminCoursesLoaded) {
      box.innerHTML = '<p class="empty">Loading assigned courses...</p>';
      return;
    }

    box.innerHTML = `
      <div class="comp-course-toolbar">
        <input
          type="search"
          id="compCourseSearch"
          class="comp-course-search"
          value="${esc(courseQuery)}"
          placeholder="Search short code or full course name"
          aria-label="Search course by short code or full name"
        >
      </div>
      <div id="compCourseCardsList"></div>
    `;

    drawCourseCards();
  }

  function drawCards(code) {
    const cardsHost = document.getElementById('cards');
    if (!code || !cardsHost) return;

    const noCourse = code === 'UNASSIGNED';
    const list = shownCompanies(code);
    const total = companies.filter(c => matchesCourse(c, code)).length;

    const cards = list.map(c => {
      const id = normId(c);
      const taken = (Array.isArray(c.selections) ? c.selections : []).length;
      const picked = !noCourse && tools ? tools.isChosen(id) : false;
      const coordLabel = c.coordinator?.name ? ` · Coord: ${c.coordinator.name}` : '';
      return `
        <article class="card${picked ? ' picked' : ''}">
          ${!noCourse && typeof companyPickHTML === 'function' ? companyPickHTML(c, picked) : ''}
          <h3>${esc(c.name)}</h3>
          <p class="details">${esc(c.details)}</p>
          ${!noCourse && typeof companyStateHTML === 'function' ? companyStateHTML(c) : ''}
          <p class="slot-title">Slots: ${esc(c.slots)} | Taken: ${taken}${esc(coordLabel)}</p>
          <div class="card-actions">
            <button type="button" class="action-btn" data-edit="${esc(id)}">Edit</button>
            ${companyCourse(c) ? `<button type="button" class="action-btn" data-copy="${esc(id)}">Copy</button>` : ''}
            <button type="button" class="action-btn delete" data-delete="${esc(id)}">Delete</button>
          </div>
        </article>`;
    }).join('');

    let empty = 'No companies yet. Click “+ Add Company”.';
    if (noCourse) empty = 'Nothing here. Every company has a course.';
    else if (total) empty = 'No company matches “' + esc(query) + '”.';

    cardsHost.innerHTML = cards
      ? '<section class="grid">' + cards + '</section>'
      : '<p class="empty">' + empty + '</p>';

    if (!noCourse && tools) tools.refresh();
  }

  function showCourse(code) {
    const noCourse = code === 'UNASSIGNED';
    title.textContent = noCourse ? 'Companies with no course' : 'Manage Companies';
    const count = companies.filter(c => matchesCourse(c, code)).length;
    summary.textContent = noCourse
      ? 'Click Edit and choose a course for each company'
      : count + (count === 1 ? ' company' : ' companies');
    adminShowCourseTag(code);

    const panel = `
      <div class="company-search-row">
        <input type="search" class="company-search" id="companySearch" placeholder="Search company or location" aria-label="Search company or location" value="${esc(query)}">
      </div>
      ${typeof companyToolsHTML === 'function' ? companyToolsHTML() : ''}
      <div class="toolbar-row"><button type="button" class="add-btn" id="addBtn">+ Add Company</button></div>`;

    box.innerHTML = `
      <button type="button" class="back-btn" id="backBtn">← All courses</button>
      ${noCourse ? '' : panel}
      <div id="cards"></div>`;

    if (!noCourse && typeof companyToolsWire === 'function') {
      tools = companyToolsWire(box, () => shownCompanies(adminHashCourse()), () => {
        drawCards(adminHashCourse());
      });
    }

    drawCards(code);
  }

  function render() {
    const code = adminHashCourse();
    if (code) showCourse(code);
    else showCourses();
  }

  function say(text) {
    const m = document.getElementById('bulkMsg');
    if (m) m.textContent = text;
  }

  function openModal(company) {
    editingId = company ? normId(company) : null;
    document.getElementById('modalTitle').textContent = company ? 'Edit Company' : 'Add Company';
    form.reset();
    formMsg.textContent = '';

    const defaultSlots = typeof loadSettings === 'function'
      ? loadSettings(adminHashCourse()).defaultSlots
      : 2;
    form.elements.slots.value = defaultSlots;

    const codes = adminCourseCodes();
    const current = company ? companyCourse(company) : adminHashCourse();
    form.elements.course.innerHTML = '<option value="">Choose a course...</option>' +
      codes.map(c => `<option value="${esc(c)}">${esc(adminCourseFullName(c))} (${esc(c)})</option>`).join('');
    form.elements.course.value = codes.includes(current) ? current : '';

    if (company) {
      form.elements.name.value = company.name;
      form.elements.details.value = company.details;
      form.elements.slots.value = company.slots;
    }

    modal.hidden = false;
    form.elements.name.focus();
  }

  function closeModal() {
    modal.hidden = true;
  }

  document.getElementById('cancelBtn')?.addEventListener('click', closeModal);
  modal?.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modal && !modal.hidden) closeModal(); });

  form?.addEventListener('submit', async e => {
    e.preventDefault();
    const name = form.elements.name.value.trim();
    const details = form.elements.details.value.trim();
    const slots = parseInt(form.elements.slots.value, 10);
    const course = adminCanonicalCourse(form.elements.course.value);

    if (!course) {
      formMsg.textContent = 'Please choose a course.';
      return;
    }

    if (editingId) {
      const company = companies.find(c => normId(c) === editingId);
      const taken = (company?.selections || []).length;
      if (slots < taken) {
        formMsg.textContent = taken + ' student(s) already chose this company, so slots cannot be lower than ' + taken + '.';
        return;
      }
      if (taken > 0 && companyCourse(company) !== course) {
        formMsg.textContent = 'Students already chose this company, so it cannot move to another course.';
        return;
      }
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    formMsg.textContent = 'Saving...';

    try {
      if (editingId) {
        await api('/admin/companies/' + encodeURIComponent(editingId), {
          method: 'PUT',
          body: JSON.stringify({ name, details, slots, course })
        });
      } else {
        await api('/admin/companies', {
          method: 'POST',
          body: JSON.stringify({ name, details, slots, course })
        });
      }

      await loadAllCompanies();
      await adminLoadCoordinatorCourses();
      closeModal();
      render();
    } catch (error) {
      formMsg.textContent = error.message;
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  const copyModal = document.getElementById('copyModal');
  const copyForm = document.getElementById('copyForm');
  const copyList = document.getElementById('copyList');
  const copyMsg = document.getElementById('copyMsg');
  let copying = null;
  const picked = new Set();

  function openCopy(company) {
    if (!company) return;
    copying = company;
    picked.clear();
    copyMsg.textContent = '';
    document.getElementById('copyFor').textContent = company.name + ' (' + companyCourse(company) + ')';
    const others = adminCourseCodes().filter(code => code !== companyCourse(company));
    copyList.innerHTML = others.length
      ? others.map(code => `<label class="pick"><input type="checkbox" value="${esc(code)}"> ${esc(adminCourseFullName(code))} (${esc(code)})</label>`).join('')
      : '<p>There are no other courses yet.</p>';
    copyModal.hidden = false;
  }

  const closeCopy = () => {
    if (copyModal) copyModal.hidden = true;
    copying = null;
  };

  document.getElementById('copyCancel')?.addEventListener('click', closeCopy);
  copyModal?.addEventListener('click', e => { if (e.target === copyModal) closeCopy(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && copyModal && !copyModal.hidden) closeCopy(); });

  copyList?.addEventListener('change', e => {
    if (e.target.checked) picked.add(e.target.value);
    else picked.delete(e.target.value);
  });

  copyForm?.addEventListener('submit', async e => {
    e.preventDefault();
    if (!picked.size || !copying) {
      copyMsg.textContent = 'Tick at least one course.';
      return;
    }

    try {
      const result = await api('/admin/companies/' + encodeURIComponent(normId(copying)) + '/copy', {
        method: 'POST',
        body: JSON.stringify({ courses: [...picked] })
      });

      await loadAllCompanies();
      await adminLoadCoordinatorCourses();
      closeCopy();
      render();
      say('Copied to ' + (result.added || []).join(', ') + '.');
    } catch (error) {
      copyMsg.textContent = error.message;
    }
  });

  box.addEventListener('click', async e => {
    const card = e.target.closest('[data-course]');
    if (card) {
      query = '';
      if (tools && tools.clear) tools.clear();
      return adminSetCourse(card.dataset.course);
    }
    if (e.target.closest('#backBtn')) {
      query = '';
      if (tools && tools.clear) tools.clear();
      return adminSetCourse('');
    }
    if (e.target.closest('#addBtn')) return openModal(null);

    const edit = e.target.closest('[data-edit]');
    if (edit) {
      const id = edit.dataset.edit;
      return openModal(companies.find(c => normId(c) === id));
    }

    const copy = e.target.closest('[data-copy]');
    if (copy) {
      const id = copy.dataset.copy;
      return openCopy(companies.find(c => normId(c) === id));
    }

    const del = e.target.closest('[data-delete]');
    if (del) {
      const id = del.dataset.delete;
      const target = companies.find(c => normId(c) === id);
      const count = (target?.selections || []).length;
      const text = count
        ? 'Delete this company? ' + count + ' student(s) who chose it will be removed from it.'
        : 'Delete this company?';
      if (!confirm(text)) return;

      try {
        await api('/admin/companies/' + encodeURIComponent(id), { method: 'DELETE' });
        await loadAllCompanies();
        await adminLoadCoordinatorCourses();
        render();
      } catch (error) {
        alert(error.message);
      }
    }
  });

  box.addEventListener('input', e => {
    if (e.target.id === 'compCourseSearch') {
      courseQuery = e.target.value;
      drawCourseCards();
      return;
    }

    if (e.target.id !== 'companySearch') return;
    query = e.target.value;
    drawCards(adminHashCourse());
  });

  window.addEventListener('admincoursesupdated', () => {
    render();
  });

  window.addEventListener('hashchange', () => {
    render();
  });

  Promise.all([loadAllCompanies(), adminLoadCoordinatorCourses()])
    .then(() => {
      render();
      document.body.dataset.ready = '1';
    })
    .catch(error => {
      console.error('ADMIN COMPANY INIT ERROR:', error);
      box.innerHTML = '<p class="empty">' + esc(error.message) + '</p>';
    });

  setInterval(() => {
    if (!document.hidden) {
      loadAllCompanies().then(() => drawCards(adminHashCourse())).catch(() => {});
    }
  }, 15000);
})();