(function () {
  const box = document.getElementById('adminContent');
  if (!adminReady(box)) return;
  if (typeof emailStudent !== 'function') {
    box.innerHTML = '<p class="panel">js/notify.js was not found. Put notify.js inside the js folder.</p>';
    return;
  }

  const me = getAccount();
  if (!me) {
    box.innerHTML = '<p class="panel">Your account was not found. Please log in again.</p>';
    return;
  }

  const title = document.getElementById('pageTitle');
  const summary = document.getElementById('summary');
  const esc = adminEsc;
  const LABEL = { pending: 'Pending', approved: 'Approved', declined: 'Declined' };

  let requests = [];
  let tab = 'pending';
  let courseQuery = '';
  let requestQuery = '';
  let decliningId = null;
  let noticeText = '';
  const selectedIds = new Set();

  const getId = r => String((r && (r._id || r.id)) || '');

  const when = t => {
    try { return t ? new Date(t).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : ''; }
    catch { return ''; }
  };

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

  async function loadAllRequests() {
    const data = await api('/admin/requests');
    requests = Array.isArray(data.requests) ? data.requests : [];
    const valid = new Set(requests.map(getId));
    Array.from(selectedIds).forEach(id => {
      if (!valid.has(id)) selectedIds.delete(id);
    });
  }

  function forCourse(code) {
    if (code === 'UNASSIGNED') return requests.filter(r => !adminCanonicalCourse(r.course || ''));
    const target = adminCanonicalCourse(code);
    return requests.filter(r => !!target && adminCanonicalCourse(r.course || '') === target);
  }

  function addRequestCardStyles() {
    if (document.getElementById('adminRequestCardStyles')) return;

    const style = document.createElement('style');
    style.id = 'adminRequestCardStyles';
    style.textContent = `
      .req-course-toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 12px;
        margin-top: 10px;
        margin-bottom: 16px;
      }

      .req-course-search {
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

      .req-course-search:focus {
        outline: none;
        border-color: #780000;
      }

      .req-select-toggle {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
      }

      .req-delete-btn {
        background: #991b1b;
        color: #ffffff;
        border: none;
        border-radius: 8px;
        padding: 8px 14px;
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
      }

      .req-delete-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }

      .req-card-select {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }

      .req-course-list-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
        gap: 18px;
        margin-top: 8px;
      }

      .req-course-item-card {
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

      .req-course-item-card:hover,
      .req-course-item-card:focus-visible {
        transform: translateY(-2px);
        border-color: #780000;
        border-left: 5px solid #780000;
        box-shadow: 0 8px 20px rgba(120, 0, 0, 0.14);
        outline: none;
      }

      .req-course-item-full {
        font-size: 15px;
        font-weight: 700;
        color: #780000;
        line-height: 1.3;
        text-transform: uppercase;
      }

      .req-course-item-code {
        font-size: 13px;
        font-weight: 700;
        color: #111827;
        line-height: 1.3;
        letter-spacing: 0.02em;
      }

      .req-course-item-meta {
        font-size: 12px;
        color: #6b7280;
        line-height: 1.35;
        margin-top: 2px;
      }
    `;

    document.head.appendChild(style);
  }

  function drawCourseCards() {
    const container = document.getElementById('reqCourseCardsList');
    if (!container) return;

    const codes = typeof adminCourseCodes === 'function' ? adminCourseCodes() : [];
    const noCourseList = forCourse('UNASSIGNED');

    const items = codes.map(code => {
      const fullName = typeof adminCourseFullName === 'function'
        ? adminCourseFullName(code)
        : code;
      const list = forCourse(code);
      const waiting = list.filter(r => r.status === 'pending').length;
      return {
        code,
        fullName,
        meta: waiting + ' waiting · ' + list.length + ' in total'
      };
    });

    const terms = courseQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const filtered = items.filter(item => {
      if (!terms.length) return true;
      const hay = `${item.code} ${item.fullName}`.toLowerCase();
      return terms.every(t => hay.includes(t));
    });

    const unassignedHTML = noCourseList.length && !terms.length
      ? `
        <button type="button" class="req-course-item-card" data-course="UNASSIGNED">
          <span class="req-course-item-full">REQUESTS WITHOUT A COURSE</span>
          <strong class="req-course-item-code">UNASSIGNED</strong>
          <span class="req-course-item-meta">${noCourseList.length} ${noCourseList.length === 1 ? 'request has' : 'requests have'} no course</span>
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
      <div class="req-course-list-grid">
        ${filtered.map(item => `
          <button type="button" class="req-course-item-card" data-course="${esc(item.code)}">
            <span class="req-course-item-full">${esc(item.fullName)}</span>
            <strong class="req-course-item-code">${esc(item.code)}</strong>
            <span class="req-course-item-meta">${esc(item.meta)}</span>
          </button>
        `).join('')}
        ${unassignedHTML}
      </div>
    `;
  }

  function showCourses() {
    title.textContent = 'Requests';
    adminShowCourseTag('');
    summary.textContent = 'Search or click a course to see its student requests';
    addRequestCardStyles();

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
      <div class="req-course-toolbar">
        <input
          type="search"
          id="reqCourseSearch"
          class="req-course-search"
          value="${esc(courseQuery)}"
          placeholder="Search short code or full course name"
          aria-label="Search course by short code or full name"
        >
      </div>
      <div id="reqCourseCardsList"></div>
    `;

    drawCourseCards();
  }

  function card(r) {
    const rawId = getId(r);
    const id = esc(rawId);
    const checked = selectedIds.has(rawId) ? 'checked' : '';
    const st = ['pending', 'approved', 'declined'].includes(r.status) ? r.status : 'pending';
    const who = esc(r.studentName) + (r.course ? ' (' + esc(r.course) + (r.section ? ' - ' + esc(r.section) : '') + ')' : '');
    let extra;
    if (st === 'pending') {
      extra = `<div class="req-actions">
        <button type="button" class="btn-main" data-approve="${id}">Approve</button>
        <button type="button" class="btn-main outline" data-decline="${id}">Decline</button>
        <button type="button" class="req-delete-btn" data-delete="${id}">Delete</button>
      </div>`;
    } else {
      extra = `
        <p class="req-meta"><b>${LABEL[st]}</b> on ${esc(when(r.decidedAt))} by ${esc(r.decidedBy || '')}</p>
        ${st === 'declined' ? `<p class="reason"><b>Message to the student:</b><br>${esc(r.reason)}</p>` : ''}
        <div class="req-actions">
          <button type="button" class="btn-main outline" data-email="${id}">Email the student again</button>
          <button type="button" class="req-delete-btn" data-delete="${id}">Delete</button>
        </div>`;
    }
    return `
      <article class="req-card">
        <div class="req-head">
          <label class="req-card-select"><input type="checkbox" data-select="${id}" ${checked}> Select</label>
          <span class="status ${st}">${LABEL[st]}</span>
        </div>
        <h3>${esc(r.company)}</h3>
        <p class="req-meta">${esc(r.address)}</p>
        <dl class="req-info">
          <div><dt>Contact Person</dt><dd>${esc(r.contactPerson)}</dd></div>
          <div><dt>Contact Number</dt><dd>${esc(r.contactNumber)}</dd></div>
          <div><dt>Requested by</dt><dd>${who}</dd></div>
          <div><dt>Student Email</dt><dd>${esc(r.studentEmail || 'No email on file')}</dd></div>
          <div><dt>Sent</dt><dd>${esc(when(r.createdAt))}</dd></div>
        </dl>
        ${extra}
      </article>`;
  }

  function matchesRequestSearch(r, q) {
    const terms = String(q || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return true;
    const hay = [
      r.company,
      r.address,
      r.contactPerson,
      r.contactNumber,
      r.studentName,
      r.studentEmail,
      r.course,
      r.section
    ].join(' ').toLowerCase();
    return terms.every(t => hay.includes(t));
  }

  function getVisibleRequests(code) {
    return forCourse(code)
      .filter(r => tab === 'all' || r.status === tab)
      .filter(r => matchesRequestSearch(r, requestQuery))
      .sort((a, b) => ((a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1)) || ((b.createdAt || 0) - (a.createdAt || 0)));
  }

  function syncSelectionControls(visible) {
    const allCb = document.getElementById('reqSelectAll');
    const delBtn = document.getElementById('reqDeleteSelected');
    const visibleIds = visible.map(getId).filter(Boolean);
    const selectedVisible = visibleIds.filter(id => selectedIds.has(id)).length;

    if (allCb) {
      allCb.checked = visibleIds.length > 0 && selectedVisible === visibleIds.length;
      allCb.indeterminate = selectedVisible > 0 && selectedVisible < visibleIds.length;
    }
    if (delBtn) {
      delBtn.disabled = selectedIds.size === 0;
      delBtn.textContent = `Delete Selected (${selectedIds.size})`;
    }
  }

  function drawRequestList(code) {
    const host = document.getElementById('reqFilteredList');
    if (!host) return;

    const shown = getVisibleRequests(code);
    host.innerHTML = shown.length
      ? '<div class="req-grid">' + shown.map(card).join('') + '</div>'
      : '<p class="empty-note">No matching ' + (tab === 'all' ? '' : LABEL[tab].toLowerCase() + ' ') + 'requests.</p>';

    syncSelectionControls(shown);
  }

  function showCourse(code) {
    const all = forCourse(code);
    title.textContent = 'Student Requests';
    summary.textContent = code === 'UNASSIGNED' ? 'Requests that have no course yet' : all.filter(r => r.status === 'pending').length + ' waiting';
    adminShowCourseTag(code);
    addRequestCardStyles();

    const count = k => all.filter(r => k === 'all' || r.status === k).length;
    const tabs = ['pending', 'approved', 'declined', 'all'].map(k =>
      `<button type="button" class="tab" data-tab="${k}" aria-pressed="${k === tab}">${k === 'all' ? 'All' : LABEL[k]} (${count(k)})</button>`).join('');

    box.innerHTML = `
      <button type="button" class="back-btn" id="backBtn">← All courses</button>
      <div class="tabs">${tabs}</div>
      <div class="req-course-toolbar">
        <input
          type="search"
          id="reqListSearch"
          class="req-course-search"
          value="${esc(requestQuery)}"
          placeholder="Search student, company, or section"
          aria-label="Search student requests"
        >
        <label class="req-select-toggle"><input type="checkbox" id="reqSelectAll"> Select all visible</label>
        <button type="button" id="reqDeleteSelected" class="req-delete-btn" disabled>Delete Selected (0)</button>
      </div>
      <p class="msg ok" id="notice" role="status">${esc(noticeText)}</p>
      <div id="reqFilteredList"></div>`;

    drawRequestList(code);
  }

  function render() {
    const code = adminHashCourse();
    if (code) showCourse(code);
    else showCourses();
  }

  async function decide(id, status, reason) {
    const res = await api('/admin/requests/' + encodeURIComponent(id) + '/decide', {
      method: 'PUT',
      body: JSON.stringify({ status, reason: reason || '' })
    });
    await loadAllRequests();
    const updatedReq = res.request || requests.find(x => getId(x) === String(id));
    const sent = updatedReq ? emailStudent(updatedReq) : false;
    noticeText = sent
      ? 'Saved. An email for ' + updatedReq.studentEmail + ' was opened in your email app. Press Send to tell the student.'
      : 'Saved, but this student has no email address.';
    render();
  }

  async function deleteByIds(ids) {
    for (const id of ids) {
      await api('/admin/requests/' + encodeURIComponent(id), { method: 'DELETE' });
      selectedIds.delete(id);
    }
    await loadAllRequests();
    noticeText = `${ids.length} request${ids.length === 1 ? '' : 's'} deleted.`;
    render();
  }

  const modal = document.getElementById('declineModal');
  const dform = document.getElementById('declineForm');
  const closeDecline = () => { modal.hidden = true; decliningId = null; };

  document.getElementById('declineCancel').addEventListener('click', closeDecline);
  modal.addEventListener('click', e => { if (e.target === modal) closeDecline(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeDecline(); });

  dform.addEventListener('submit', async e => {
    e.preventDefault();
    const reason = dform.elements.reason.value.trim();
    if (reason.length < 5) {
      document.getElementById('declineMsg').textContent = 'Please write a short reason for the student.';
      return;
    }
    const id = decliningId;
    closeDecline();
    try { await decide(id, 'declined', reason); }
    catch (err) { alert(err.message); }
  });

  box.addEventListener('change', e => {
    if (e.target.id === 'reqSelectAll') {
      const visible = getVisibleRequests(adminHashCourse());
      if (e.target.checked) {
        visible.forEach(r => { const id = getId(r); if (id) selectedIds.add(id); });
      } else {
        visible.forEach(r => selectedIds.delete(getId(r)));
      }
      drawRequestList(adminHashCourse());
      return;
    }

    const cb = e.target.closest('[data-select]');
    if (cb) {
      if (cb.checked) selectedIds.add(cb.dataset.select);
      else selectedIds.delete(cb.dataset.select);
      syncSelectionControls(getVisibleRequests(adminHashCourse()));
    }
  });

  box.addEventListener('click', async e => {
    const pick = e.target.closest('[data-course]');
    if (pick) { noticeText = ''; requestQuery = ''; return adminSetCourse(pick.dataset.course); }
    if (e.target.closest('#backBtn')) { noticeText = ''; requestQuery = ''; return adminSetCourse(''); }

    const tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) { tab = tabBtn.dataset.tab; return render(); }

    if (e.target.closest('#reqDeleteSelected')) {
      const ids = Array.from(selectedIds);
      if (!ids.length) return;
      if (confirm(`Delete ${ids.length} selected request${ids.length === 1 ? '' : 's'}?`)) {
        try { await deleteByIds(ids); }
        catch (err) { alert(err.message); }
      }
      return;
    }

    const delBtn = e.target.closest('[data-delete]');
    if (delBtn) {
      const id = delBtn.dataset.delete;
      const r = requests.find(x => getId(x) === id);
      const label = r ? `${r.company} (${r.studentName})` : 'this request';
      if (confirm(`Delete ${label}?`)) {
        try { await deleteByIds([id]); }
        catch (err) { alert(err.message); }
      }
      return;
    }

    const approve = e.target.closest('[data-approve]');
    if (approve) {
      const id = approve.dataset.approve;
      const r = requests.find(x => getId(x) === id);
      if (r && confirm('Approve the request for “' + r.company + '”?\n\nThe student will be told to wait for the Letter of Intent.')) {
        try { await decide(id, 'approved', ''); }
        catch (err) { alert(err.message); }
      }
      return;
    }

    const decline = e.target.closest('[data-decline]');
    if (decline) {
      const id = decline.dataset.decline;
      const r = requests.find(x => getId(x) === id);
      if (!r) return;
      decliningId = id;
      document.getElementById('declineFor').textContent = r.company + ' | ' + r.studentName;
      dform.reset();
      document.getElementById('declineMsg').textContent = '';
      modal.hidden = false;
      dform.elements.reason.focus();
      return;
    }

    const again = e.target.closest('[data-email]');
    if (again) {
      const r = requests.find(x => getId(x) === again.dataset.email);
      if (r) emailStudent(r);
    }
  });

  box.addEventListener('input', e => {
    if (e.target.id === 'reqCourseSearch') {
      courseQuery = e.target.value;
      drawCourseCards();
      return;
    }

    if (e.target.id === 'reqListSearch') {
      requestQuery = e.target.value;
      drawRequestList(adminHashCourse());
    }
  });

  window.addEventListener('admincoursesupdated', render);
  window.addEventListener('hashchange', render);

  Promise.all([loadAllRequests(), adminLoadCoordinatorCourses()])
    .then(() => {
      render();
      document.body.dataset.ready = '1';
    })
    .catch(err => {
      console.error('ADMIN REQUEST INIT ERROR:', err);
      box.innerHTML = '<p class="empty">' + esc(err.message) + '</p>';
    });

  setInterval(() => {
    if (!document.hidden) {
      loadAllRequests().then(render).catch(() => {});
    }
  }, 15000);
})();