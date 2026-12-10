if (typeof requireLogin === 'function' && !requireLogin('coordinator')) throw new Error('Not logged in');

(function () {
  const grid = document.getElementById('companyGrid');
  if (!grid) return;

  const API_BASE = window.OJT_API_BASE || 'https://ojtsystem-backend.vercel.app';
  const sess = typeof getSession === 'function' ? getSession() : null;
  const course = typeof myCourse === 'function' ? myCourse() : (sess?.course || '');

  if (!sess || !sess.token) {
    grid.innerHTML = '<p class="empty">Coordinator session token not found. Please log in again.</p>';
    return;
  }

  let companies = [];
  let query = '';

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function loadCompaniesFromDB() {
    const response = await fetch(API_BASE + '/api/coordinator/companies', {
      headers: {
        Authorization: 'Bearer ' + sess.token
      },
      cache: 'no-store'
    });

    const data = await response.json();
    if (!response.ok || data.success === false) {
      throw new Error(data.message || 'Unable to load companies.');
    }

    companies = Array.isArray(data.companies) ? data.companies : [];
  }

  function matchesSearch(c, q) {
    if (typeof companyMatches === 'function') return companyMatches(c, q);
    const clean = text => String(text == null ? '' : text).toLowerCase();
    const typed = clean(q).split(/\s+/).filter(Boolean);
    const hay = clean(c.name) + ' ' + clean(c.details);
    return typed.every(t => hay.includes(t));
  }

  function render() {
    const title = document.getElementById('pageTitle');
    if (title && course) title.textContent = 'Students’ Selected Companies · ' + course;

    let totalStudents = 0;
    companies.forEach(c => {
      totalStudents += (Array.isArray(c.selections) ? c.selections.length : 0);
    });

    const summary = document.getElementById('summary');
    if (summary) {
      summary.textContent = totalStudents + (totalStudents === 1 ? ' student has' : ' students have') + ' selected a company';
    }

    if (!companies.length) {
      grid.innerHTML = '<p class="empty">No companies yet. Add one in “Manage Company”.</p>';
      return;
    }

    const shown = companies.filter(c => matchesSearch(c, query));
    if (!shown.length) {
      grid.innerHTML = '<p class="empty">No company matches “' + esc(query) + '”.</p>';
      return;
    }

    grid.innerHTML = shown.map(c => {
      const list = Array.isArray(c.selections) ? c.selections : [];
      const rows = Math.max(Number(c.slots) || 0, list.length);

      const items = Array.from({ length: rows }, (_, i) => {
        const s = list[i];
        return s
          ? `<li title="${esc(s.name)} - ${esc(s.course)} - ${esc(s.section)} | ${esc(s.contact)}"><span class="nm">${esc(s.name)}</span><small>${esc(s.course)} - ${esc(s.section)} | ${esc(s.contact)}</small></li>`
          : '<li></li>';
      }).join('');

      return `
        <article class="card">
          <h3>${esc(c.name)}</h3>
          <p class="details">${esc(c.details)}</p>
          <p class="slot-title">Slot (${list.length}/${esc(c.slots)})</p>
          <ol class="slots${rows > 3 ? ' scroll' : ''}"${rows > 3 ? ' tabindex="0" aria-label="Students who selected this company"' : ''}>${items}</ol>
        </article>`;
    }).join('');
  }

  document.getElementById('companySearch')?.addEventListener('input', e => {
    query = e.target.value;
    render();
  });

  const nameEl = document.getElementById('userName');
  const coordName = sess ? sess.name : localStorage.getItem('ojt_coordinator_name');
  if (nameEl && coordName) nameEl.textContent = coordName;

  loadCompaniesFromDB()
    .then(() => {
      render();
      document.body.dataset.ready = '1';
    })
    .catch(error => {
      console.error('COORDINATOR DASH ERROR:', error);
      grid.innerHTML = '<p class="empty">' + esc(error.message) + '</p>';
    });

  setInterval(() => {
    if (!document.hidden) {
      loadCompaniesFromDB().then(render).catch(() => {});
    }
  }, 15000);
})();