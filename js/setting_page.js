(function () {
  const root = document.getElementById('settingsContent');
  const fail = html => { if (root) root.innerHTML = '<p class="panel">' + html + '</p>'; };

  window.addEventListener('error', e => {
    if (root && !root.children.length) {
      fail('Script error: <b>' + String(e.message || 'Unknown error').replace(/</g, '&lt;') + '</b>');
    }
  });

  window.addEventListener('unhandledrejection', e => {
    const msg = e && e.reason ? (e.reason.message || String(e.reason)) : 'Promise rejected';
    if (root && !root.children.length) {
      fail('Async error: <b>' + String(msg).replace(/</g, '&lt;') + '</b>');
    }
  });

  init().catch(err => {
    console.error(err);
    fail('Something went wrong: <b>' + String(err.message).replace(/</g, '&lt;') + '</b>');
  });

  async function init() {
    const role = document.body.dataset.role;
    if (typeof requireLogin !== 'function' || typeof getAccount !== 'function')
      return fail('js/auth.js is missing or old.');
    if (typeof loadSelections !== 'function' || typeof loadSettings !== 'function')
      return fail('js/data.js is missing or old.');
    if (!requireLogin(role)) return;

    let acc = getAccount();
    if (!acc || !root) return fail('Your account was not found. Please log in again.');

    const ojtSettings = window.ojtSettings;
    if (!ojtSettings) return fail('js/setting.js was not found or is old.');

    const API_BASE = (typeof getApiBase === 'function' ? getApiBase() : '') || window.OJT_API_BASE || window.API_BASE || 'https://ojtsystem-backend.vercel.app';
    const isStudent = role === 'student';
    const getToken = () => (typeof getAuthToken === 'function' && getAuthToken()) || acc.token || '';
    const hasServerProfile = ['student', 'coordinator', 'admin'].includes(role) && Boolean(getToken());
    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const say = (id, text, ok) => {
      const m = $(id);
      if (!m) return;
      m.textContent = String(text == null ? '' : text);
      m.className = 'msg' + (ok ? ' ok' : '');
    };

    function saveSessionAcc(nextAcc) {
      if (!nextAcc) return;
      const token = getToken();
      const payload = token ? { ...nextAcc, token } : { ...nextAcc };
      if (typeof setSession === 'function') {
        setSession(payload);
      } else if (typeof updateAccount === 'function') {
        updateAccount(payload);
      }
      try {
        const cur = JSON.parse(sessionStorage.getItem('ojt_session') || 'null');
        if (cur && typeof cur === 'object') {
          sessionStorage.setItem('ojt_session', JSON.stringify({
            ...cur,
            ...payload,
            token: payload.token || cur.token || ''
          }));
        }
      } catch {
        // ignore storage errors
      }
    }

    async function api(endpoint, options = {}) {
      const token = getToken();
      const headers = {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      };
      if (token) headers.Authorization = 'Bearer ' + token;

      const res = await fetch(API_BASE + endpoint, {
        ...options,
        headers
      });

      let data = {};
      try {
        data = await res.json();
      } catch {
        data = {};
      }

      if (!res.ok || data.success === false) {
        throw new Error(data.message || `Request failed (${res.status}).`);
      }
      return data;
    }

    let pendingPhoto = null;

    if (hasServerProfile) {
      try {
        const profRes = await api(`/api/${role}/profile`, { cache: 'no-store' });
        const serverProf = profRes.profile || profRes.data || profRes.user || null;
        if (serverProf && typeof serverProf === 'object') {
          const cleaned = {};
          Object.keys(serverProf).forEach(k => {
            if (serverProf[k] !== undefined && serverProf[k] !== null && serverProf[k] !== '') {
              cleaned[k] = serverProf[k];
            }
          });
          acc = {
            ...acc,
            ...cleaned,
            photo: (serverProf.photo !== undefined ? serverProf.photo : (cleaned.photo || acc.photo || ''))
          };
          saveSessionAcc(acc);
        }
      } catch (e) {
        console.warn('Could not refresh profile from server:', e.message);
      }
    }

    const roleSection = isStudent ? `
    <section class="panel">
      <h2>My Company Selection</h2>
      <div id="selBody"></div>
    </section>` : '';

    root.innerHTML = `
    <section class="panel wide-panel">
      <h2>Profile</h2>
      <form id="pForm" autocomplete="off">
        <div class="photo-row">
          <div class="avatar big" id="pPhoto" role="img" aria-label="Profile photo"></div>
          <div>
            <button type="button" class="photo-btn" id="pPhotoBtn">Add / Change Photo</button>
            <p class="hint">Square photos look best.</p>
          </div>
          <input type="file" id="pPhotoInput" accept="image/*" hidden>
        </div>
        <div class="form-grid">${ojtSettings.fieldsHTML(acc)}</div>
        <p class="info">Username: ${esc(acc.username)} &nbsp;|&nbsp; ID: ${esc(acc.id)} (cannot be changed)</p>
        <p class="msg" id="pMsg" role="alert"></p>
        <button type="submit" class="btn-main">Save Profile</button>
      </form>
    </section>

    ${role === 'student' ? '' : `
    <section class="panel">
      <h2>Change Password</h2>
      <form id="pwForm" autocomplete="off">
        <label>Current Password <input type="password" name="current" required autocomplete="current-password"></label>
        <label>New Password <input type="password" name="next" minlength="4" required autocomplete="new-password"></label>
        <label>Confirm New Password <input type="password" name="confirm" required autocomplete="new-password"></label>
        <p class="msg" id="pwMsg" role="alert"></p>
        <button type="submit" class="btn-main">Update Password</button>
      </form>
    </section>`}

    ${roleSection}
    `;

    const pForm = $('pForm');
    ojtSettings.fillFields(pForm, acc);
    ojtSettings.setAvatar($('pPhoto'), acc.photo);
    if (typeof ojtSettings.refreshHeader === 'function') ojtSettings.refreshHeader();

    $('pPhotoBtn').addEventListener('click', () => $('pPhotoInput').click());
    $('pPhotoInput').addEventListener('change', async e => {
      const file = e.target.files[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) return say('pMsg', 'Please choose an image file.');
      if (file.size > 8 * 1024 * 1024) return say('pMsg', 'That photo is too big (max 8 MB).');
      try {
        pendingPhoto = await ojtSettings.readPhoto(file);
        ojtSettings.setAvatar($('pPhoto'), pendingPhoto);
        say('pMsg', 'Photo ready. Click Save Profile to keep it.', true);
      } catch {
        say('pMsg', 'Could not read that photo. Try another one.');
      }
    });

    pForm.addEventListener('submit', async e => {
      e.preventDefault();
      const changes = ojtSettings.readFields(pForm);
      if (pendingPhoto) changes.photo = pendingPhoto;

      try {
        let savedProf = changes;
        if (hasServerProfile) {
          const res = await api(`/api/${role}/profile`, {
            method: 'PUT',
            body: JSON.stringify(changes)
          });
          savedProf = res.profile || res.data || res.user || changes;
        } else if (typeof ojtSettings.applyProfile === 'function') {
          const err = await ojtSettings.applyProfile(changes);
          if (err) return say('pMsg', err);
        }

        const finalPhoto = (savedProf && savedProf.photo !== undefined ? savedProf.photo : undefined)
          ?? changes.photo
          ?? pendingPhoto
          ?? acc.photo
          ?? '';

        const merged = {
          ...acc,
          ...changes,
          ...savedProf,
          photo: finalPhoto
        };

        acc = merged;
        saveSessionAcc(acc);

        if (role === 'student' && typeof loadSelections === 'function' && typeof saveSelections === 'function') {
          const selData = loadSelections();
          let touched = false;
          Object.keys(selData).forEach(id => (selData[id] || []).forEach(entry => {
            if (entry.username !== acc.username) return;
            if (changes.name) entry.name = changes.name;
            if (changes.course) entry.course = changes.course;
            if (changes.section) entry.section = changes.section;
            if (changes.contact) entry.contact = changes.contact;
            touched = true;
          }));
          if (touched) saveSelections(selData);
        }

        pendingPhoto = null;
        if ($('pPhotoInput')) $('pPhotoInput').value = '';
        ojtSettings.fillFields(pForm, acc);
        ojtSettings.setAvatar($('pPhoto'), acc.photo);
        if (typeof ojtSettings.refreshHeader === 'function') ojtSettings.refreshHeader();
        say('pMsg', 'Profile saved to database!', true);
      } catch (err) {
        say('pMsg', err && err.message ? err.message : 'Unable to save profile.');
      }
    });

    const pwForm = $('pwForm');
    if (pwForm) {
      pwForm.addEventListener('submit', async e => {
        e.preventDefault();
        const p = pwForm.elements;
        if (p.next.value.length < 4) return say('pwMsg', 'New password must be at least 4 characters.');
        if (p.next.value !== p.confirm.value) return say('pwMsg', 'The new passwords do not match.');

        try {
          if (hasServerProfile) {
            await api(`/api/${role}/password`, {
              method: 'PUT',
              body: JSON.stringify({
                currentPassword: p.current.value,
                newPassword: p.next.value
              })
            });
          } else {
            if (getAccount().password !== p.current.value) return say('pwMsg', 'Your current password is wrong.');
            const err = typeof updateAccount === 'function' ? await Promise.resolve(updateAccount({ password: p.next.value })) : '';
            if (err) return say('pwMsg', err);
          }

          pwForm.reset();
          say('pwMsg', 'Password updated!', true);
        } catch (err) {
          say('pwMsg', err && err.message ? err.message : 'Unable to update password.');
        }
      });
    }

    async function renderSelection() {
      const body = $('selBody');
      if (!body) return;
      const data = await loadSelections();
      let companyId = null, entry = null;
      for (const id in data) {
        const e = (data[id] || []).find(x => x.username === acc.username);
        if (e) { companyId = id; entry = e; break; }
      }
      if (!entry) {
        body.innerHTML = '<p>You have not selected a company yet.</p><p class="hint">Go to the Dashboard and tap Select on a company.</p>';
        return;
      }
      const companyList = await loadCompanies();
      const c = companyList.find(x => x.id === companyId);
      body.innerHTML = `
        <div class="status-box"><b>${esc(c ? c.name : 'Company was removed')}</b><br>${esc(c ? c.details : '')}</div>
        <button type="button" class="btn-main mt" id="cancelSel">Cancel Selection</button>`;
      $('cancelSel').addEventListener('click', async () => {
        if (!confirm('Cancel your selection for this company?')) return;
        const d = await loadSelections();
        d[companyId] = (d[companyId] || []).filter(x => x.id !== entry.id);
        await saveSelections(d);
        await renderSelection();
      });
    }

    if (isStudent) await renderSelection();
  }
})();