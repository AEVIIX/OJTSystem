if (typeof requireLogin === 'function' && !requireLogin('student')) throw new Error('Not logged in');

const grid = document.getElementById('companyGrid');
const searchInput = document.getElementById('companySearch') || document.getElementById('searchInput');

if (typeof fetchCompanies !== 'function') {
  if (grid) {
    grid.innerHTML = '<p class="empty">js/data.js was not found or outdated.</p>';
  }
  throw new Error('js/data.js is missing or outdated');
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let allCompanies = [];

function getCompanyId(c) {
  return c.id || c._id;
}

function getCurrentStudentUsername() {
  const u = typeof getCurrentUser === 'function' ? getCurrentUser() : {};
  return u.username || u.studentId || localStorage.getItem('ojt_username') || '';
}

function getSelectedCompanyId(companies) {
  const me = getCurrentStudentUsername();
  for (const c of companies) {
    const sels = Array.isArray(c.selections) ? c.selections : [];
    if (me && sels.some(s => String(s.username) === String(me))) {
      return getCompanyId(c);
    }
  }
  const mine = typeof loadMine === 'function' ? loadMine() : null;
  return mine && mine.companyId ? mine.companyId : null;
}

function renderList(companies) {
  if (!grid) return;
  grid.style.display = 'grid';

  const query = searchInput ? searchInput.value.trim() : '';

  const filtered = companies.filter(c => {
    return !query || typeof companyMatches !== 'function' || companyMatches(c, query);
  });

  if (!filtered.length) {
    grid.innerHTML = '<p class="empty">No companies available for your course yet.</p>';
    return;
  }

  const mySelectedId = getSelectedCompanyId(companies);

  grid.innerHTML = filtered.map(c => {
    const id = getCompanyId(c);
    const sels = Array.isArray(c.selections) ? c.selections : [];
    const slots = Number(c.slots) || 1;
    const isMine = String(mySelectedId) === String(id);
    const closed = typeof companyIsClosed === 'function' ? companyIsClosed(c) : !!c.closed;
    const statusText = typeof companyStateText === 'function' ? companyStateText(c) : (closed ? 'Closed' : 'Open');
    const full = sels.length >= slots && !isMine;

    let btnHtml = `<button class="select-btn" data-select="${esc(id)}">Select Company</button>`;
    if (isMine) {
      btnHtml = `<button class="cancel-btn" data-cancel="${esc(id)}">Cancel Selection</button>`;
    } else if (closed || full) {
      btnHtml = `<button class="select-btn" disabled>${closed ? 'Closed' : 'Full'}</button>`;
    }

    return `
      <article class="card">
        <h3>${esc(c.name)}</h3>
        <p class="details">${esc(c.details)}</p>
        <p class="slot-title">Slot (${sels.length}/${slots}) • ${esc(statusText)}</p>
        <div class="card-actions">
          ${btnHtml}
        </div>
      </article>`;
  }).join('');
}

async function refreshStudentCompanies() {
  try {
    allCompanies = await fetchCompanies('student');
    renderList(allCompanies);
  } catch (err) {
    console.error('STUDENT LOAD COMPANIES ERROR:', err);
    if (grid) {
      grid.innerHTML = `<p class="empty">${esc(err.message || 'Unable to load companies.')}</p>`;
    }
  }
}

if (searchInput) {
  searchInput.addEventListener('input', () => renderList(allCompanies));
}

if (grid) {
  grid.addEventListener('click', async e => {
    const selectBtn = e.target.closest('[data-select]');
    const cancelBtn = e.target.closest('[data-cancel]');

    if (selectBtn) {
      const id = selectBtn.dataset.select;
      try {
        await selectCompanyApi(id);
        await refreshStudentCompanies();
      } catch (err) {
        alert(err.message || 'Unable to select company.');
      }
    }

    if (cancelBtn) {
      const id = cancelBtn.dataset.cancel;
      try {
        await cancelCompanySelectionApi(id);
        await refreshStudentCompanies();
      } catch (err) {
        alert(err.message || 'Unable to cancel selection.');
      }
    }
  });
}

refreshStudentCompanies();