(function () {
  const list = document.getElementById('reqList');
  const fail = html => { if (list) list.innerHTML = '<p class="panel">' + html + '</p>'; };

  init().catch(err => {
    console.error(err);
    fail('Something went wrong: <b>' + String(err.message).replace(/</g, '&lt;') + '</b>');
  });

  function getToken(me) {
    const sess = typeof getSession === 'function' ? getSession() : null;
    return (
      (me && me.token) ||
      (sess && sess.token) ||
      localStorage.getItem('token') ||
      localStorage.getItem('ojt_token') ||
      localStorage.getItem('authToken') ||
      sessionStorage.getItem('token') ||
      ''
    );
  }

  async function init() {
    if (typeof requireLogin !== 'function' || typeof getAccount !== 'function') {
      return fail('js/auth.js is missing or old.');
    }
    if (typeof emailStudent !== 'function') {
      return fail('js/notify.js was not found. Put notify.js inside the js folder.');
    }
    if (!requireLogin('coordinator')) return;

    const me = getAccount() || {};
    const token = getToken(me);
    if (!token) {
      return fail('Your coordinator session has expired. Please log in again.');
    }

    const API_BASE = window.OJT_API_BASE || window.API_BASE || 'https://ojtsystem-backend.vercel.app';
    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const when = t => {
      try { return t ? new Date(t).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : ''; }
      catch { return ''; }
    };
    const LABEL = { pending: 'Pending', approved: 'Approved', declined: 'Declined' };
    const notice = text => { const el = $('notice'); if (el) el.textContent = text; };

    let requests = [];
    let tab = 'pending';
    let decliningId = null;

    async function api(endpoint, options = {}) {
      const res = await fetch(API_BASE + endpoint, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token,
          ...(options.headers || {})
        }
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.message || 'Request failed.');
      }
      return data;
    }

    async function loadRequestsFromDB() {
      const data = await api('/api/coordinator/requests', { cache: 'no-store' });
      requests = Array.isArray(data.requests) ? data.requests : [];
    }

    function drawTabs(all) {
      const tabsEl = $('tabs');
      if (!tabsEl) return;
      const count = k => all.filter(r => k === 'all' || r.status === k).length;
      tabsEl.innerHTML = ['pending', 'approved', 'declined', 'all'].map(k =>
        `<button type="button" class="tab" data-tab="${k}" aria-pressed="${k === tab}">${k === 'all' ? 'All' : LABEL[k]} (${count(k)})</button>`).join('');
    }

    function card(r) {
      const id = esc(r._id || r.id || '');
      const st = ['pending', 'approved', 'declined'].includes(r.status) ? r.status : 'pending';
      const who = esc(r.studentName) + (r.course ? ' (' + esc(r.course) + (r.section ? ' - ' + esc(r.section) : '') + ')' : '');
      let extra = '';

      if (st === 'pending') {
        extra = `<div class="req-actions">
          <button type="button" class="btn-main" data-approve="${id}">Approve</button>
          <button type="button" class="btn-main outline" data-decline="${id}">Decline</button>
        </div>`;
      } else {
        extra = `
          <p class="req-meta"><b>${LABEL[st]}</b> on ${esc(when(r.decidedAt))} by ${esc(r.decidedBy || '')}</p>
          ${st === 'declined' ? `<p class="reason"><b>Your message:</b><br>${esc(r.reason)}</p>` : ''}
          <div class="req-actions"><button type="button" class="btn-main outline" data-email="${id}">Email the student again</button></div>`;
      }

      return `
        <article class="req-card">
          <div class="req-head"><h3>${esc(r.company)}</h3><span class="status ${st}">${LABEL[st]}</span></div>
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

    function render() {
      const all = requests.slice();
      drawTabs(all);
      const shown = all
        .filter(r => tab === 'all' || r.status === tab)
        .sort((a, b) => ((a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1)) || ((b.createdAt || 0) - (a.createdAt || 0)));

      list.innerHTML = shown.length
        ? '<div class="req-grid">' + shown.map(card).join('') + '</div>'
        : '<p class="empty-note">No ' + (tab === 'all' ? '' : LABEL[tab].toLowerCase() + ' ') + 'requests.</p>';
    }

    async function decide(id, status, reason) {
      const res = await api('/api/coordinator/requests/' + encodeURIComponent(id) + '/decide', {
        method: 'PUT',
        body: JSON.stringify({ status, reason: reason || '' })
      });
      await loadRequestsFromDB();
      render();
      const updatedReq = res.request || requests.find(x => String(x._id || x.id) === String(id));
      const ok = updatedReq ? emailStudent(updatedReq) : false;
      notice(ok
        ? 'Saved. An email for ' + updatedReq.studentEmail + ' was opened in your email app. Press Send to notify the student.'
        : 'Saved, but this student has no email address.');
    }

    const tabsEl = $('tabs');
    if (tabsEl) {
      tabsEl.addEventListener('click', e => {
        const b = e.target.closest('[data-tab]');
        if (b) { tab = b.dataset.tab; render(); }
      });
    }

    list.addEventListener('click', async e => {
      const ap = e.target.closest('[data-approve]');
      const dn = e.target.closest('[data-decline]');
      const em = e.target.closest('[data-email]');

      if (ap) {
        const id = ap.dataset.approve;
        const r = requests.find(x => String(x._id || x.id) === id);
        if (r && confirm('Approve the request for “' + r.company + '”?\n\nThe student will be told to wait for the Letter of Intent.')) {
          try { await decide(id, 'approved', ''); }
          catch (err) { alert(err.message); }
        }
      }
      if (dn) {
        const id = dn.dataset.decline;
        const r = requests.find(x => String(x._id || x.id) === id);
        if (!r) return;
        decliningId = id;
        $('declineFor').textContent = r.company + ' | ' + r.studentName;
        $('declineForm').reset();
        $('declineMsg').textContent = '';
        $('declineModal').hidden = false;
        $('declineForm').elements.reason.focus();
      }
      if (em) {
        const r = requests.find(x => String(x._id || x.id) === em.dataset.email);
        if (r) emailStudent(r);
      }
    });

    const closeDecline = () => { $('declineModal').hidden = true; decliningId = null; };
    $('declineCancel').addEventListener('click', closeDecline);
    $('declineModal').addEventListener('click', e => { if (e.target === $('declineModal')) closeDecline(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('declineModal').hidden) closeDecline(); });

    $('declineForm').addEventListener('submit', async e => {
      e.preventDefault();
      const reason = $('declineForm').elements.reason.value.trim();
      if (reason.length < 5) {
        $('declineMsg').textContent = 'Please write a short reason for the student.';
        return;
      }
      const id = decliningId;
      closeDecline();
      try { await decide(id, 'declined', reason); }
      catch (err) { alert(err.message); }
    });

    await loadRequestsFromDB();
    render();
    document.body.dataset.ready = '1';

    setInterval(() => {
      if (!document.hidden) {
        loadRequestsFromDB().then(render).catch(() => {});
      }
    }, 15000);
  }
})();