// only a logged-in coordinator may see this page
if (typeof requireLogin === 'function' && !requireLogin('coordinator')) throw new Error('Not logged in');

(function () {
  const grid = document.getElementById('companyGrid');
  const modal = document.getElementById('modal');
  const form = document.getElementById('companyForm');
  const formMsg = document.getElementById('formMsg');
  const bulkSlotEl = document.getElementById('bulkSlot');
  const searchEl = document.getElementById('companySearch');

  if (!grid) return;

  if (typeof companyToolsWire !== 'function' || typeof companyToolsHTML !== 'function') {
    grid.innerHTML = '<p class="empty">js/company_tools.js was not found. Put company_tools.js inside the js folder.</p>';
    throw new Error('js/company_tools.js is missing');
  }

  const API_BASE = window.OJT_API_BASE || 'http://localhost:3000';
  const session = typeof getSession === 'function' ? getSession() : null;
  const course = typeof myCourse === 'function' ? myCourse() : (session?.course || '');

  if (!session || !session.token) {
    grid.innerHTML = '<p class="empty">Coordinator session token not found. Please log in again.</p>';
    return;
  }

  let companies = [];
  let editingId = null;     // null = adding a new company
  let query = '';           // what the coordinator typed in the search box
  let tools = null;

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const normId = c => String(c._id || c.id || '');

  async function apiRequest(endpoint, options = {}) {
    const response = await fetch(API_BASE + endpoint, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + session.token,
        ...(options.headers || {})
      }
    });

    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error('The server returned an invalid response.');
    }

    if (response.status === 401) {
      throw new Error('Your session has expired. Please log in again.');
    }

    if (!response.ok || data.success === false) {
      throw new Error(data.message || 'The request could not be completed.');
    }

    return data;
  }

  async function loadCompaniesFromDB() {
    const data = await apiRequest('/api/coordinator/companies', { cache: 'no-store' });
    companies = Array.isArray(data.companies)
      ? data.companies.map(c => ({ ...c, id: normId(c) }))
      : [];
  }

  function selectionsMap(list) {
    const map = {};
    list.forEach(c => {
      const id = normId(c);
      map[id] = Array.isArray(c.selections) ? c.selections : [];
    });
    return map;
  }

  function matchesSearch(c, q) {
    if (typeof companyMatches === 'function') return companyMatches(c, q);
    const clean = text => String(text == null ? '' : text).toLowerCase();
    const typed = clean(q).split(/\s+/).filter(Boolean);
    const hay = clean(c.name) + ' ' + clean(c.details);
    return typed.every(t => hay.includes(t));
  }

  function shownCompanies() {
    return companies.filter(c => matchesSearch(c, query));
  }

  function render() {
    const title = document.getElementById('pageTitle');
    if (title && course) title.textContent = 'Manage Companies · ' + course;

    const picks = selectionsMap(companies);
    const filtered = shownCompanies();

    if (!companies.length) {
      grid.innerHTML = '<p class="empty">No companies yet. Click “+ Add Company” to create one.</p>';
      if (tools) tools.refresh();
      return;
    }

    if (!filtered.length) {
      grid.innerHTML = '<p class="empty">No company matches “' + esc(query) + '”.</p>';
      if (tools) tools.refresh();
      return;
    }

    grid.innerHTML = filtered.map(c => {
      const id = normId(c);
      const taken = (picks[id] || []).length;
      const picked = tools ? tools.isChosen(id) : false;
      return `
        <article class="card${picked ? ' picked' : ''}">
          ${typeof companyPickHTML === 'function' ? companyPickHTML(c, picked) : ''}
          <h3>${esc(c.name)}</h3>
          <p class="details">${esc(c.details)}</p>
          ${typeof companyStateHTML === 'function' ? companyStateHTML(c) : ''}
          <p class="slot-title">Slots: ${esc(c.slots)} | Taken: ${taken}</p>
          <div class="card-actions">
            <button type="button" class="action-btn" data-edit="${esc(id)}">Edit</button>
            <button type="button" class="action-btn delete" data-delete="${esc(id)}">Delete</button>
          </div>
        </article>`;
    }).join('');

    if (tools) tools.refresh();
  }

  function openModal(company) {
    editingId = company ? normId(company) : null;
    document.getElementById('modalTitle').textContent = company ? 'Edit Company' : 'Add Company';
    form.reset();
    formMsg.textContent = '';

    const defaultSlots = typeof loadSettings === 'function'
      ? loadSettings(course).defaultSlots
      : 2;
    form.elements.slots.value = defaultSlots;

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

  document.getElementById('addBtn')?.addEventListener('click', () => openModal(null));
  document.getElementById('cancelBtn')?.addEventListener('click', closeModal);
  modal?.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modal && !modal.hidden) closeModal(); });

  form?.addEventListener('submit', async e => {
    e.preventDefault();
    const name = form.elements.name.value.trim();
    const details = form.elements.details.value.trim();
    const slots = parseInt(form.elements.slots.value, 10);

    if (!name || !details || Number.isNaN(slots) || slots < 1) {
      formMsg.textContent = 'Please fill out all fields with valid slot count.';
      return;
    }

    if (editingId) {
      const target = companies.find(c => normId(c) === editingId);
      const taken = (target?.selections || []).length;
      if (slots < taken) {
        formMsg.textContent = `${taken} student(s) already selected this company, so slots cannot be lower than ${taken}.`;
        return;
      }
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    formMsg.textContent = 'Saving...';

    try {
      if (editingId) {
        await apiRequest('/api/coordinator/companies/' + encodeURIComponent(editingId), {
          method: 'PUT',
          body: JSON.stringify({ name, details, slots })
        });
      } else {
        await apiRequest('/api/coordinator/companies', {
          method: 'POST',
          body: JSON.stringify({ name, details, slots })
        });
      }

      await loadCompaniesFromDB();
      closeModal();
      render();
    } catch (error) {
      formMsg.textContent = error.message;
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  grid.addEventListener('click', async e => {
    const editBtn = e.target.closest('[data-edit]');
    const delBtn = e.target.closest('[data-delete]');

    if (editBtn) {
      const id = editBtn.dataset.edit;
      openModal(companies.find(c => normId(c) === id));
      return;
    }

    if (delBtn) {
      const id = delBtn.dataset.delete;
      const target = companies.find(c => normId(c) === id);
      const count = (target?.selections || []).length;
      const msg = count
        ? `Delete this company? ${count} student(s) who selected it will be removed from it.`
        : 'Delete this company?';
      if (!confirm(msg)) return;

      delBtn.disabled = true;
      try {
        await apiRequest('/api/coordinator/companies/' + encodeURIComponent(id), {
          method: 'DELETE'
        });
        await loadCompaniesFromDB();
        render();
      } catch (error) {
        alert(error.message);
        delBtn.disabled = false;
      }
    }
  });

  if (bulkSlotEl) {
    bulkSlotEl.innerHTML = companyToolsHTML();
    tools = companyToolsWire(document.querySelector('main'), shownCompanies, () => {
      render();
    });
  }

  searchEl?.addEventListener('input', e => {
    query = e.target.value;
    render();
  });

  loadCompaniesFromDB()
    .then(() => {
      render();
      document.body.dataset.ready = '1';
    })
    .catch(error => {
      console.error('LOAD COORDINATOR COMPANIES ERROR:', error);
      grid.innerHTML = '<p class="empty">' + esc(error.message) + '</p>';
    });

  setInterval(() => {
    if (!document.hidden) {
      loadCompaniesFromDB().then(render).catch(() => {});
    }
  }, 15000);
})();