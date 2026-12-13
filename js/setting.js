(function () {
  if (typeof getSession !== 'function' || typeof getAccount !== 'function') return;
  const session = getSession();
  const nav = document.querySelector('.bottom-nav');
  if (!session || !nav) return;
  const role = session.role;

  const NAV_STYLE = `
#siteNav {
  --bar-bg-1: #800000;
  --bar-bg-2: #6a0000;
  --bar-border: #5f0000;
  --bar-text: #ffffff;
  --bar-hover-bg: rgba(255, 255, 255, 0.16);
  --bar-active-bg: var(--mine, #f2b705);
  --bar-active-text: #4a0000;
  --bar-active-icon: #4a0000;
  --bar-glow: rgba(128, 0, 0, 0.35);
  --bar-menu-text: #4a0000;
  --bar-menu-hover: #f7e3e3;

  position: fixed;
  left: 50%;
  bottom: 16px;
  z-index: 999;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: max-content;
  max-width: calc(100vw - 28px);
  padding: 10px 14px;
  background: linear-gradient(135deg, var(--bar-bg-1) 0%, var(--bar-bg-2) 100%);
  border: 2px solid var(--bar-border);
  border-radius: 999px;
  box-shadow: 0 12px 30px var(--bar-glow);
  transform: translateX(-50%);
  overflow: visible;
  animation: siteNavRise 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
}

body.no-nav #siteNav { display: none; }

#siteNav .nav-link {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 10px 20px;
  background: none;
  border: 0;
  border-radius: 999px;
  color: var(--bar-text);
  font: 500 0.95rem var(--font, "Poppins", "Segoe UI", Arial, sans-serif);
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: background 0.2s, color 0.2s, transform 0.2s, box-shadow 0.2s;
}

#siteNav .nav-link svg {
  flex: none;
  width: 22px;
  height: 22px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  pointer-events: none;
  transition: transform 0.25s, color 0.2s;
}

#siteNav .nav-link:hover { background: var(--bar-hover-bg); box-shadow: 0 6px 14px var(--bar-glow); transform: translateY(-3px); }
#siteNav .nav-link:hover svg { transform: scale(1.15) rotate(-6deg); }
#siteNav .nav-link:active { transform: translateY(0) scale(0.97); }
#siteNav .nav-link:focus-visible { outline: 3px solid var(--mine, #f2b705); outline-offset: 2px; }

#siteNav .nav-link[aria-current="page"] {
  background: var(--bar-active-bg);
  color: var(--bar-active-text);
  font-weight: 600;
  box-shadow: 0 6px 16px var(--bar-glow);
}
#siteNav .nav-link[aria-current="page"] svg { color: var(--bar-active-icon); }
#siteNav .nav-link[aria-expanded="true"] { background: var(--bar-hover-bg); box-shadow: 0 6px 14px var(--bar-glow); }
#siteNav .nav-link[aria-expanded="true"] svg { transform: rotate(90deg); }

#siteNav .nav-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  background: var(--bar-active-bg);
  color: var(--bar-active-text);
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 700;
  pointer-events: none;
  animation: siteBadgePulse 1.8s ease-out infinite;
}
#siteNav .nav-badge[hidden] { display: none; }
#siteNav .nav-link[aria-current="page"] .nav-badge { background: var(--bar-active-icon); color: var(--bar-active-bg); }

#siteNav .settings-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
}

#siteNav .dropup {
  position: absolute;
  right: 0;
  bottom: calc(100% + 16px);
  z-index: 1000;
  min-width: 210px;
  max-width: calc(100vw - 32px);
  padding: 8px;
  background: #ffffff;
  border: 2px solid var(--bar-border);
  border-radius: 16px;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.25);
  animation: siteDropUp 0.2s ease;
}
#siteNav .dropup[hidden] { display: none !important; }

#siteNav .dropup button {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 14px;
  background: none;
  border: 0;
  border-radius: 10px;
  color: var(--bar-menu-text);
  font: 500 0.95rem var(--font, "Poppins", "Segoe UI", Arial, sans-serif);
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
}
#siteNav .dropup button:hover,
#siteNav .dropup button:active { background: var(--bar-menu-hover); }

#siteNav .dropup svg {
  flex: none;
  width: 22px;
  height: 22px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  pointer-events: none;
}

@keyframes siteNavRise {
  from { opacity: 0; transform: translate(-50%, 24px); }
  to   { opacity: 1; transform: translate(-50%, 0); }
}
@keyframes siteBadgePulse {
  0%   { box-shadow: 0 0 0 0 var(--bar-glow); }
  70%  { box-shadow: 0 0 0 8px transparent; }
  100% { box-shadow: 0 0 0 0 transparent; }
}
@keyframes siteDropUp {
  from { opacity: 0; transform: translateY(10px); }
  to   { opacity: 1; transform: translateY(0); }
}

@media (prefers-reduced-motion: reduce) {
  #siteNav, #siteNav .nav-badge, #siteNav .dropup { animation: none; }
  #siteNav .nav-link, #siteNav .nav-link svg { transition: none; }
}

@media (max-width: 1000px) {
  #siteNav.nav-wide .nav-link { padding: 10px 14px; }
  #siteNav.nav-wide .nav-link > span:not(.nav-badge) { display: none; }
  #siteNav.nav-wide .nav-link[aria-current="page"] > span:not(.nav-badge) { display: inline; }
}

@media (max-width: 1120px) {
  #siteNav.nav-xwide .nav-link { padding: 10px 14px; }
  #siteNav.nav-xwide .nav-link > span:not(.nav-badge) { display: none; }
  #siteNav.nav-xwide .nav-link[aria-current="page"] > span:not(.nav-badge) { display: inline; }
}

@media (max-width: 650px) {
  #siteNav { gap: 4px; padding: 8px 10px; bottom: 12px; }
  #siteNav .nav-link { padding: 10px 13px; }
  #siteNav .nav-link:hover { transform: none; }
  #siteNav .nav-link > span:not(.nav-badge) { display: none; }
  #siteNav .nav-link[aria-current="page"] > span:not(.nav-badge) { display: inline; }
  #siteNav .dropup { right: 0; bottom: calc(100% + 12px); min-width: 195px; }
}
`;
  const existingStyle = document.getElementById('siteNavStyle');
  if (existingStyle) existingStyle.remove();
  if (document.head) {
    const st = document.createElement('style');
    st.id = 'siteNavStyle';
    st.textContent = NAV_STYLE;
    document.head.appendChild(st);
  }
  nav.id = 'siteNav';

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const svg = inner => '<svg viewBox="0 0 24 24" aria-hidden="true">' + inner + '</svg>';
  const ICON = {
    dashboard: svg('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'),
    settings: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>'),
    sliders: svg('<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>'),
    request: svg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/>'),
    inbox: svg('<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>'),
    briefcase: svg('<rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>'),
    users: svg('<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'),
    userCheck: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/>'),
    logout: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>')
  };

  const FIELDS = [
    { key: 'name',       label: 'Full Name',           type: 'text',   required: true, placeholder: 'Juan Dela Cruz' },
    { key: 'email',      label: 'Email',               type: 'email',  placeholder: 'example@gmail.com' },
    { key: 'contact',    label: 'Contact Number',      type: 'tel',    placeholder: '09123456789', pattern: '(09|\\+639)[0-9]{9}', title: 'Example: 09123456789' },
    { key: 'birthdate',  lock: true, label: 'Birthdate', type: 'date' },
    { key: 'address',    label: 'Address',             type: 'text',   placeholder: 'House no., Street, Barangay, City', wide: true },
    { key: 'course',     lock: true, label: 'Course',      type: 'text',   placeholder: 'BSIT', role: 'student' },
    { key: 'section',    lock: true, label: 'Section',     type: 'text',   placeholder: '3A',   role: 'student' },
    { key: 'yearlevel',  lock: true, label: 'Year Level',  type: 'select', role: 'student',
      options: ['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year'] },
    { key: 'department', label: 'Department / Office', type: 'text',   placeholder: 'OJT Office', role: 'coordinator' }
  ].filter(f => !f.role || f.role === role);

  function fieldsHTML(acc) {
    const fixed = f => !!(acc && acc.fromList && f.lock);
    return FIELDS.map(f => {
      let input;
      if (f.type === 'select') {
        const opts = f.options.slice();
        const cur = acc && (acc[f.key] || (f.key === 'yearlevel' ? acc.yearLevel : ''));
        if (cur && !opts.includes(cur)) opts.push(cur);
        input = `<select name="${f.key}"${fixed(f) ? ' disabled' : ''}><option value="">Select...</option>${opts.map(o => `<option>${esc(o)}</option>`).join('')}</select>`;
      } else {
        input = `<input type="${f.type}" name="${f.key}"${f.required ? ' required' : ''}` +
          `${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}` +
          `${f.pattern ? ` pattern="${f.pattern}" title="${esc(f.title || '')}"` : ''}` +
          `${fixed(f) ? ' readonly' : ''}>`;
      }
      return `<label${f.wide ? ' class="wide"' : ''}>${esc(f.label)}${fixed(f) ? ' <small>(from school records)</small>' : ''} ${input}</label>`;
    }).join('');
  }

  function fillFields(form, acc) {
    FIELDS.forEach(f => {
      if (!form.elements[f.key]) return;
      const val = acc[f.key] || (f.key === 'yearlevel' ? acc.yearLevel : '') || '';
      form.elements[f.key].value = val;
    });
  }

  function readFields(form) {
    const out = {};
    FIELDS.forEach(f => {
      if (form.elements[f.key]) out[f.key] = form.elements[f.key].value.trim();
    });
    if (out.yearlevel && !out.yearLevel) out.yearLevel = out.yearlevel;
    return out;
  }

  const here = ((window.location && window.location.pathname) || '').split('/').pop();
  const PAGES = role === 'student'
    ? [{ href: 'student_dash.html',        icon: ICON.dashboard, label: 'Dashboard' },
       { href: 'student_request.html',     icon: ICON.request,   label: 'Request' }]
    : role === 'admin'
    ? [{ href: 'admin_dash.html',          icon: ICON.dashboard, label: 'Dashboard' },
       { href: 'admin_request.html',       icon: ICON.inbox,     label: 'Request', badge: true },
       { href: 'admin_company.html',       icon: ICON.briefcase, label: 'Manage Company' },
       { href: 'admin_students.html',      icon: ICON.users,     label: 'Student List' },
       { href: 'admin_coordinators.html',  icon: ICON.userCheck, label: 'Coordinator List' }]
    : [{ href: 'coordinator_dash.html',    icon: ICON.dashboard, label: 'Dashboard' },
       { href: 'coordinator_request.html', icon: ICON.inbox,     label: 'Student Request', badge: true },
       { href: 'coordinator_company.html', icon: ICON.briefcase, label: 'Manage Company' },
       { href: 'coordinator_students.html', icon: ICON.users,    label: 'Student List' }];

  nav.innerHTML = PAGES.map(p => `
    <a href="${p.href}" class="nav-link" title="${p.label}" aria-label="${p.label}"${here === p.href ? ' aria-current="page"' : ''}>${p.icon}<span>${p.label}</span>${p.badge ? '<span class="nav-badge" id="reqBadge" hidden></span>' : ''}</a>`).join('') + `
    <div class="settings-wrap">
      <button type="button" class="nav-link" id="settingsBtn" title="Settings" aria-label="Settings" aria-haspopup="true" aria-expanded="false">${ICON.settings}<span>Settings</span></button>
      <div class="dropup" id="dropup" role="menu" hidden>
        <button type="button" role="menuitem" id="accountBtn">${ICON.sliders}<span>Account Settings</span></button>
        <button type="button" role="menuitem" id="logoutBtn">${ICON.logout}<span>Logout</span></button>
      </div>
    </div>`;
  if (nav.classList && PAGES.length > 2) nav.classList.add('nav-wide');
  if (nav.classList && PAGES.length > 4) nav.classList.add('nav-xwide');

  const $ = id => document.getElementById(id);
  const dropup = $('dropup'), settingsBtn = $('settingsBtn');

  function updateBadge() {
    const b = $('reqBadge');
    if (!b || typeof loadRequests !== 'function') return;
    const norm = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const n = loadRequests().filter(r => r.status === 'pending' && (!r.course || !session.course || norm(r.course) === norm(session.course))).length;
    b.textContent = n;
    b.hidden = n === 0;
  }
  updateBadge();
  window.addEventListener('storage', updateBadge);
  setInterval(updateBadge, 1500);

  function setAvatar(el, photo) {
    if (!el) return;
    el.style.background = photo ? 'url("' + photo + '") center / cover no-repeat' : '';
  }

  function refreshHeader() {
    const acc = getAccount();
    if (!acc) return;
    const nameEl = $('userName');
    if (nameEl) nameEl.textContent = acc.name || acc.username || 'Admin';
    const tag = $('courseTag');
    if (tag) {
      const full = (typeof courseName === 'function') ? courseName(acc.course) : (acc.course || '');
      const label = $('courseName');
      if (label) label.textContent = full;
      tag.hidden = !full;
    }
    setAvatar(document.querySelector('.welcome .avatar'), acc.photo);
  }

  function toggleDropup(open) {
    const isOpen = Boolean(open);
    dropup.hidden = !isOpen;
    dropup.style.display = isOpen ? 'block' : 'none';
    settingsBtn.setAttribute('aria-expanded', String(isOpen));
  }

  settingsBtn.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    toggleDropup(dropup.hidden);
  });

  document.addEventListener('click', e => {
    if (!e.target.closest('#siteNav .settings-wrap')) {
      toggleDropup(false);
    }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') toggleDropup(false); });

  $('accountBtn').addEventListener('click', () => { window.location.href = role + '_setting.html'; });

  $('logoutBtn').addEventListener('click', () => {
    toggleDropup(false);
    if (typeof logout === 'function') {
      logout();
    } else {
      sessionStorage.removeItem('ojt_session');
      window.location.href = role + '_login.html';
    }
  });

  function readPhoto(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const SIZE = 256, canvas = document.createElement('canvas');
          canvas.width = canvas.height = SIZE;
          const m = Math.min(img.width, img.height);
          canvas.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, SIZE, SIZE);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function saveLocalAccount(acc, changes) {
    const updated = { ...acc, ...changes };
    if (typeof updateAccount === 'function') {
      const err = updateAccount(changes);
      if (err) return err;
    }
    if (typeof setSession === 'function') {
      setSession(updated);
    } else if (role === 'admin') {
      sessionStorage.setItem('ojt_session', JSON.stringify(updated));
    }
    return '';
  }

  async function syncProfileFromServer() {
    const API_BASE = window.OJT_API_BASE || 'https://ojtsystem-backend.vercel.app';
    const acc = getAccount();
    if (!acc || !acc.token) return;
    if (!['student', 'coordinator', 'admin'].includes(role)) return;

    const endpoint = `/api/${role}/profile`;
    try {
      const res = await fetch(API_BASE + endpoint, {
        headers: { Authorization: 'Bearer ' + acc.token },
        cache: 'no-store'
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.profile && typeof setSession === 'function') {
        setSession({ ...acc, ...data.profile });
        refreshHeader();
      }
    } catch {
      // ignore if offline
    }
  }

  async function applyProfile(changes) {
    const API_BASE = window.OJT_API_BASE || 'https://ojtsystem-backend.vercel.app';
    const acc = getAccount();
    if (!acc) return 'You are not logged in.';

    if (['student', 'coordinator', 'admin'].includes(role) && acc.token) {
      const endpoint = `/api/${role}/profile`;
      try {
        const res = await fetch(API_BASE + endpoint, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + acc.token
          },
          body: JSON.stringify(changes)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.success === false) {
          return data.message || 'Unable to save profile.';
        }
        const savedProfile = data.profile || changes;
        if (typeof setSession === 'function') {
          setSession({ ...acc, ...changes, ...savedProfile });
        }
      } catch (err) {
        return err.message || 'Unable to save profile.';
      }
    } else {
      const err = saveLocalAccount(acc, changes);
      if (err) return err;
    }

    if (role === 'student' && typeof loadSelections === 'function') {
      const data = loadSelections();
      let touched = false;
      Object.keys(data).forEach(id => (data[id] || []).forEach(entry => {
        if (entry.username !== session.username) return;
        if (changes.name) entry.name = changes.name;
        if (changes.course) entry.course = changes.course;
        if (changes.section) entry.section = changes.section;
        if (changes.contact) entry.contact = changes.contact;
        touched = true;
      }));
      if (touched && typeof saveSelections === 'function') saveSelections(data);
    }

    refreshHeader();
    return '';
  }

  refreshHeader();
  syncProfileFromServer();
  window.ojtSettings = { updateBadge, readPhoto, refreshHeader, setAvatar, applyProfile, syncProfileFromServer, fieldsHTML, fillFields, readFields };
})();
