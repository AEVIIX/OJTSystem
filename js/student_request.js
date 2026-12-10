(function () {
  const form = document.getElementById('reqForm');
  const reqMsg = document.getElementById('reqMsg');
  const asInfo = document.getElementById('asInfo');
  const listEl = document.getElementById('myRequests');

  const popup = document.getElementById('requestPopup');
  const closePopupBtn = document.getElementById('closeRequestPopup');
  const popCancelBtn = document.getElementById('popCancelBtn');

  if (typeof requireLogin === 'function' && !requireLogin('student')) return;

  const API_BASE =
    (typeof getApiBase === 'function' && getApiBase()) ||
    window.OJT_API_BASE ||
    window.API_BASE ||
    'https://ojtsystem-backend.vercel.app';

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const when = t => {
    try {
      return t ? new Date(t).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : '';
    } catch {
      return '';
    }
  };

  function getToken() {
    const sess = typeof getSession === 'function' ? getSession() : null;
    const acc = typeof getAccount === 'function' ? getAccount() : null;
    return (
      (sess && sess.token) ||
      (acc && acc.token) ||
      localStorage.getItem('token') ||
      localStorage.getItem('ojt_token') ||
      localStorage.getItem('authToken') ||
      sessionStorage.getItem('token') ||
      ''
    );
  }

  async function api(endpoint, options = {}) {
    const token = getToken();
    const res = await fetch(API_BASE + endpoint, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(options.headers || {})
      }
    });

    let data = {};
    try {
      data = await res.json();
    } catch {
      throw new Error('The server returned an invalid response.');
    }

    if (!res.ok || data.success === false) {
      throw new Error(data.message || `Request failed (${res.status}).`);
    }
    return data;
  }

  function setMsg(text, ok = false) {
    if (!reqMsg) return;
    reqMsg.className = 'msg' + (ok ? ' ok' : '');
    reqMsg.textContent = text;
  }

  let myRequests = [];
  let activePopupId = null;

  function renderUserHeader() {
    const acc = typeof getAccount === 'function' ? getAccount() : null;
    const sess = typeof getSession === 'function' ? getSession() : null;
    const u = acc || sess || {};

    const nameEl = document.getElementById('userName');
    if (nameEl && (u.name || u.firstName || u.username)) {
      nameEl.textContent = u.name || [u.firstName, u.lastName].filter(Boolean).join(' ') || u.username;
    }

    const course = u.course || '';
    const courseTag = document.getElementById('courseTag');
    const courseName = document.getElementById('courseName');
    if (courseTag && courseName && course) {
      courseName.textContent = course;
      courseTag.hidden = false;
    }

    if (asInfo) {
      asInfo.textContent = u.email
        ? `Replies will be sent to: ${u.email}`
        : 'Tip: Make sure your email is saved in Settings so the coordinator can reply.';
    }
  }

  function renderRequests() {
    if (!listEl) return;
    if (!myRequests.length) {
      listEl.innerHTML = '<p class="empty-note">You have not sent any company requests yet.</p>';
      return;
    }

    const labelMap = { pending: 'Pending', approved: 'Approved', declined: 'Declined' };

    listEl.innerHTML = myRequests.map((r, idx) => {
      const rawId = String(r._id || r.id || idx);
      const id = esc(rawId);
      const st = ['pending', 'approved', 'declined'].includes(r.status) ? r.status : 'pending';
      return `
        <article class="req-item" data-req-key="${id}" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div class="req-main">
            <strong class="req-company" style="display:block;">${esc(r.company)}</strong>
            <span class="status ${st}" style="display:inline-block;margin-top:4px;">${labelMap[st]}</span>
          </div>
          <button type="button" class="btn-main outline btn-view-req" data-view="${id}">View</button>
        </article>`;
    }).join('');
  }

  async function loadMyRequests() {
    try {
      const data = await api('/api/student/requests', { cache: 'no-store' });
      myRequests = Array.isArray(data.requests) ? data.requests : [];
      renderRequests();
    } catch (err) {
      if (listEl) {
        listEl.innerHTML = `<p class="empty-note">${esc(err.message || 'Unable to load requests.')}</p>`;
      }
    }
  }

  function openPopup(reqItem) {
    if (!popup || !reqItem) return;
    activePopupId = reqItem._id || reqItem.id || null;
    const st = ['pending', 'approved', 'declined'].includes(reqItem.status) ? reqItem.status : 'pending';

    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val || '-';
    };

    setText('popCompany', reqItem.company);
    setText('popAddress', reqItem.address);
    setText('popPerson', reqItem.contactPerson);
    setText('popPosition', reqItem.position);
    setText('popPhone', reqItem.contactNumber);
    setText('popStatus', st.charAt(0).toUpperCase() + st.slice(1));
    setText('popSent', when(reqItem.createdAt));

    const noteWrap = document.getElementById('popNoteWrap');
    const noteLabel = document.getElementById('popNoteLabel');
    const noteText = document.getElementById('popNote');
    if (noteWrap && noteLabel && noteText) {
      if (st === 'declined' && reqItem.reason) {
        noteLabel.textContent = 'Reason';
        noteText.textContent = reqItem.reason;
        noteWrap.hidden = false;
      } else if (st === 'approved' && reqItem.decidedBy) {
        noteLabel.textContent = 'Approved by';
        noteText.textContent = reqItem.decidedBy;
        noteWrap.hidden = false;
      } else {
        noteWrap.hidden = true;
      }
    }

    if (popCancelBtn) {
      popCancelBtn.hidden = st !== 'pending';
    }

    popup.hidden = false;
    popup.style.display = 'flex';
  }

  function closePopup() {
    if (!popup) return;
    popup.hidden = true;
    popup.style.display = 'none';
    activePopupId = null;
  }

  if (popup) {
    closePopup();
  }

  if (form) {
    form.addEventListener('submit', async e => {
      e.preventDefault();
      setMsg('');

      const payload = {
        company: form.elements.company.value.trim(),
        address: form.elements.address.value.trim(),
        contactPerson: form.elements.person.value.trim(),
        position: form.elements.position.value.trim(),
        contactNumber: form.elements.phone.value.trim()
      };

      const btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;

      try {
        await api('/api/student/requests', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        form.reset();
        setMsg('Company request sent!', true);
        await loadMyRequests();
      } catch (err) {
        setMsg(err.message || 'Unable to send request.');
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }

  if (listEl) {
    listEl.addEventListener('click', e => {
      const viewBtn = e.target.closest('[data-view]');
      if (!viewBtn) return;
      e.preventDefault();
      e.stopPropagation();

      const key = String(viewBtn.dataset.view || '');
      const found = myRequests.find((x, idx) => String(x._id || x.id || idx) === key);
      if (found) openPopup(found);
    });
  }

  if (popCancelBtn) {
    popCancelBtn.addEventListener('click', async () => {
      if (!activePopupId) return;
      if (!confirm('Cancel this pending company request?')) return;
      popCancelBtn.disabled = true;
      try {
        await api('/api/student/requests/' + encodeURIComponent(activePopupId), {
          method: 'DELETE'
        });
        closePopup();
        await loadMyRequests();
      } catch (err) {
        alert(err.message || 'Unable to cancel request.');
      } finally {
        popCancelBtn.disabled = false;
      }
    });
  }

  if (closePopupBtn) closePopupBtn.addEventListener('click', closePopup);
  if (popup) {
    popup.addEventListener('click', e => { if (e.target === popup) closePopup(); });
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && popup && !popup.hidden) closePopup();
  });

  renderUserHeader();
  loadMyRequests();
})();