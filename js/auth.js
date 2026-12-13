const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
window.OJT_API_BASE = window.OJT_API_BASE || (
    isLocalHost ? 'http://localhost:3000' : 'https://ojtsystem-backend.vercel.app'
);

const SESSION_KEY = 'ojt_session';

const COURSE_NAMES = {
    BSIT: 'BS Information Technology',
    BSCS: 'BS Computer Science',
    BSIS: 'BS Information Systems',
    BSBA: 'BS Business Administration',
    BSA: 'BS Accountancy',
    BSED: 'Bachelor of Secondary Education',
    BEED: 'Bachelor of Elementary Education',
    BSHM: 'BS Hospitality Management',
    BSTM: 'BS Tourism Management',
    BSCRIM: 'BS Criminology',
    BSCE: 'BS Civil Engineering',
    BSEE: 'BS Electrical Engineering',
    BSME: 'BS Mechanical Engineering',
    BSN: 'BS Nursing',
    BSAGRI: 'BS Agriculture',
    BSFI: 'BS Fisheries'
};

function courseName(code) {
    const k = String(code == null ? '' : code)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');

    return COURSE_NAMES[k] || String(code || '');
}

function authParse(storage, key) {
    try {
        return JSON.parse(storage.getItem(key));
    } catch {
        return null;
    }
}

function normText(s) {
    return String(s == null ? '' : s)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');
}

function titleCase(s) {
    return String(s || '')
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
}

function setSession(acc) {
    const prev = getSession() || {};
    const src = acc && acc.student ? { ...acc.student, ...acc }
        : acc && acc.coordinator ? { ...acc.coordinator, ...acc }
        : acc && acc.admin ? { ...acc.admin, ...acc }
        : (acc || {});

    sessionStorage.setItem(SESSION_KEY, JSON.stringify({
        role: src.role || prev.role,
        username: src.username || prev.username,
        name: src.name || prev.name || src.username || '',
        id: src.id || src._id || prev.id,
        code: src.code !== undefined ? src.code : (prev.code || ''),
        course: src.course !== undefined ? src.course : (prev.course || ''),
        token: src.token || prev.token || '',
        studentId: src.studentId || prev.studentId || src.username || prev.username || '',
        section: src.section !== undefined ? src.section : (prev.section || ''),
        yearLevel: src.yearLevel !== undefined ? src.yearLevel : (prev.yearLevel || ''),
        yearlevel: src.yearlevel !== undefined ? src.yearlevel : (src.yearLevel !== undefined ? src.yearLevel : (prev.yearlevel || prev.yearLevel || '')),
        birthdate: src.birthdate !== undefined ? src.birthdate : (prev.birthdate || ''),
        address: src.address !== undefined ? src.address : (prev.address || ''),
        department: src.department !== undefined ? src.department : (prev.department || ''),
        contact: src.contact !== undefined ? src.contact : (prev.contact || ''),
        email: src.email !== undefined ? src.email : (prev.email || ''),
        photo: src.photo !== undefined ? src.photo : (prev.photo || ''),
        fromList: src.fromList !== undefined ? src.fromList : (prev.fromList !== undefined ? prev.fromList : true)
    }));
}

function getSession() {
    return authParse(sessionStorage, SESSION_KEY);
}

function requireLogin(role) {
    const s = getSession();

    if (!s || s.role !== role || !s.token) {
        sessionStorage.removeItem(SESSION_KEY);
        window.location.replace(role + '_login.html');
        return false;
    }

    return true;
}

const OJT_MODAL_THEMES = {
    info: {
        accent: '#f2b705',
        badgeBg: 'rgba(242, 183, 5, 0.18)',
        badgeColor: '#ffd54f',
        btnBg: '#f2b705',
        btnColor: '#111111',
        icon: 'i'
    },
    success: {
        accent: '#22c55e',
        badgeBg: 'rgba(34, 197, 94, 0.2)',
        badgeColor: '#86efac',
        btnBg: '#22c55e',
        btnColor: '#0b2414',
        icon: '✓'
    },
    error: {
        accent: '#ef4444',
        badgeBg: 'rgba(239, 68, 68, 0.22)',
        badgeColor: '#fca5a5',
        btnBg: '#ef4444',
        btnColor: '#ffffff',
        icon: '!'
    },
    danger: {
        accent: '#ef4444',
        badgeBg: 'rgba(239, 68, 68, 0.22)',
        badgeColor: '#fca5a5',
        btnBg: '#ef4444',
        btnColor: '#ffffff',
        icon: '!'
    },
    warning: {
        accent: '#f59e0b',
        badgeBg: 'rgba(245, 158, 11, 0.22)',
        badgeColor: '#fcd34d',
        btnBg: '#f59e0b',
        btnColor: '#111111',
        icon: '!'
    }
};

function ensureAlertModal() {
    let backdrop = document.getElementById('ojtCustomModalBackdrop');
    if (backdrop) return backdrop;

    if (!document.getElementById('ojtCustomModalStyle')) {
        const style = document.createElement('style');
        style.id = 'ojtCustomModalStyle';
        style.textContent = `
            .ojt-modal-backdrop {
                position: fixed;
                inset: 0;
                z-index: 9999;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 16px;
                background: rgba(0, 0, 0, 0.6);
            }
            .ojt-modal-backdrop[hidden] {
                display: none;
            }
            .ojt-modal-card {
                --ojt-accent: #f2b705;
                --ojt-badge-bg: rgba(242, 183, 5, 0.18);
                --ojt-badge-color: #ffd54f;
                --ojt-btn-bg: #f2b705;
                --ojt-btn-color: #111111;
                width: 100%;
                max-width: 380px;
                background: #800000;
                color: #ffffff;
                border: 2px solid #000000;
                border-top: 5px solid var(--ojt-accent);
                border-radius: 14px;
                padding: 20px;
                box-shadow: 0 16px 36px rgba(0, 0, 0, 0.35);
                font-family: "Poppins", "Segoe UI", Arial, sans-serif;
            }
            .ojt-modal-header {
                display: flex;
                align-items: center;
                gap: 10px;
                margin-bottom: 10px;
            }
            .ojt-modal-badge {
                width: 28px;
                height: 28px;
                border-radius: 999px;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                font-size: 0.9rem;
                font-weight: 800;
                background: var(--ojt-badge-bg);
                color: var(--ojt-badge-color);
                border: 1px solid var(--ojt-accent);
                flex-shrink: 0;
            }
            .ojt-modal-title {
                margin: 0;
                font-size: 1.08rem;
                font-weight: 700;
                color: var(--ojt-badge-color);
            }
            .ojt-modal-message {
                margin: 0 0 18px;
                font-size: 0.88rem;
                line-height: 1.45;
                color: #f8fafc;
            }
            .ojt-modal-actions {
                display: flex;
                justify-content: flex-end;
                gap: 10px;
            }
            .ojt-modal-btn {
                height: 38px;
                padding: 0 16px;
                border: 2px solid #000000;
                border-radius: 8px;
                font-family: inherit;
                font-size: 0.85rem;
                font-weight: 700;
                cursor: pointer;
            }
            .ojt-modal-btn.secondary {
                background: #ffffff;
                color: #111111;
            }
            .ojt-modal-btn.primary {
                background: var(--ojt-btn-bg);
                color: var(--ojt-btn-color);
            }
        `;
        document.head.appendChild(style);
    }

    backdrop = document.createElement('div');
    backdrop.id = 'ojtCustomModalBackdrop';
    backdrop.className = 'ojt-modal-backdrop';
    backdrop.hidden = true;
    backdrop.innerHTML = `
        <div id="ojtModalCard" class="ojt-modal-card" role="dialog" aria-modal="true" aria-labelledby="ojtModalTitle">
            <div class="ojt-modal-header">
                <span id="ojtModalBadge" class="ojt-modal-badge" aria-hidden="true">i</span>
                <h3 id="ojtModalTitle" class="ojt-modal-title"></h3>
            </div>
            <p id="ojtModalMessage" class="ojt-modal-message"></p>
            <div id="ojtModalActions" class="ojt-modal-actions"></div>
        </div>
    `;

    function mountModal() {
        if (document.body && !backdrop.isConnected) {
            document.body.appendChild(backdrop);
        }
    }

    if (document.body) {
        mountModal();
    } else {
        document.addEventListener('DOMContentLoaded', mountModal, { once: true });
    }

    return backdrop;
}

function applyModalVariant(variant = 'info') {
    const card = document.getElementById('ojtModalCard');
    const badge = document.getElementById('ojtModalBadge');
    const theme = OJT_MODAL_THEMES[variant] || OJT_MODAL_THEMES.info;

    if (card) {
        card.style.setProperty('--ojt-accent', theme.accent);
        card.style.setProperty('--ojt-badge-bg', theme.badgeBg);
        card.style.setProperty('--ojt-badge-color', theme.badgeColor);
        card.style.setProperty('--ojt-btn-bg', theme.btnBg);
        card.style.setProperty('--ojt-btn-color', theme.btnColor);
    }
    if (badge) {
        badge.textContent = theme.icon;
    }
}

function showOjtConfirm({
    title = 'Confirm Action',
    message = 'Are you sure?',
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    variant = 'warning'
} = {}) {
    const backdrop = ensureAlertModal();
    if (document.body && !backdrop.isConnected) {
        document.body.appendChild(backdrop);
    }
    applyModalVariant(variant);

    const titleEl = document.getElementById('ojtModalTitle');
    const msgEl = document.getElementById('ojtModalMessage');
    const actionsEl = document.getElementById('ojtModalActions');

    titleEl.textContent = title;
    msgEl.textContent = message;
    actionsEl.innerHTML = `
        <button type="button" id="ojtModalCancelBtn" class="ojt-modal-btn secondary">${cancelText}</button>
        <button type="button" id="ojtModalConfirmBtn" class="ojt-modal-btn primary">${confirmText}</button>
    `;

    backdrop.hidden = false;
    const cancelBtn = document.getElementById('ojtModalCancelBtn');
    const confirmBtn = document.getElementById('ojtModalConfirmBtn');
    confirmBtn.focus();

    return new Promise((resolve) => {
        function cleanup(result) {
            backdrop.hidden = true;
            cancelBtn.removeEventListener('click', onCancel);
            confirmBtn.removeEventListener('click', onConfirm);
            document.removeEventListener('keydown', onKeyDown);
            resolve(result);
        }

        function onCancel() {
            cleanup(false);
        }

        function onConfirm() {
            cleanup(true);
        }

        function onKeyDown(e) {
            if (e.key === 'Escape') cleanup(false);
        }

        cancelBtn.addEventListener('click', onCancel);
        confirmBtn.addEventListener('click', onConfirm);
        document.addEventListener('keydown', onKeyDown);
    });
}

function showOjtAlert(message, title = 'Notice', variant = 'info') {
    const backdrop = ensureAlertModal();
    if (document.body && !backdrop.isConnected) {
        document.body.appendChild(backdrop);
    }
    applyModalVariant(variant);

    const titleEl = document.getElementById('ojtModalTitle');
    const msgEl = document.getElementById('ojtModalMessage');
    const actionsEl = document.getElementById('ojtModalActions');

    titleEl.textContent = title;
    msgEl.textContent = String(message || '');
    actionsEl.innerHTML = `
        <button type="button" id="ojtModalOkBtn" class="ojt-modal-btn primary">OK</button>
    `;

    backdrop.hidden = false;
    const okBtn = document.getElementById('ojtModalOkBtn');
    okBtn.focus();

    return new Promise((resolve) => {
        function onOk() {
            backdrop.hidden = true;
            okBtn.removeEventListener('click', onOk);
            resolve();
        }
        okBtn.addEventListener('click', onOk);
    });
}

function resolveLoginPageForUser(sessionObj) {
    const role = String(sessionObj?.role || '').toLowerCase();
    if (role === 'coordinator') return 'coordinator_login.html';
    if (role === 'admin') return 'admin_login.html';
    if (role === 'student') return 'student_login.html';

    const path = String(window.location.pathname || '').toLowerCase();
    if (path.includes('coordinator')) return 'coordinator_login.html';
    if (path.includes('admin')) return 'admin_login.html';
    return 'student_login.html';
}

let isLogoutPromptOpen = false;

async function logout(options = {}) {
    if (isLogoutPromptOpen) return false;
    isLogoutPromptOpen = true;

    try {
        const confirmed = await showOjtConfirm({
            title: options.title || 'Confirm Logout',
            message: options.message || 'Are you sure you want to log out of your account?',
            confirmText: options.confirmText || 'Logout',
            cancelText: options.cancelText || 'Cancel',
            variant: options.variant || 'warning'
        });

        if (!confirmed) return false;

        const s = getSession();
        const targetLogin = resolveLoginPageForUser(s);
        sessionStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem('ojt_coordinator_token');
        window.location.href = targetLogin;
        return true;
    } finally {
        isLogoutPromptOpen = false;
    }
}

window.showOjtAlert = showOjtAlert;
window.showOjtConfirm = showOjtConfirm;
window.logout = logout;

function getAccount() {
    const s = getSession();
    if (!s) return null;

    return {
        role: s.role,
        id: s.id,
        name: s.name || s.username || '',
        username: s.username,
        code: s.code || '',
        course: s.course || '',
        token: s.token,
        studentId: s.studentId || s.username,
        section: s.section || '',
        yearLevel: s.yearLevel || s.yearlevel || '',
        yearlevel: s.yearlevel || s.yearLevel || '',
        birthdate: s.birthdate || '',
        address: s.address || '',
        department: s.department || '',
        contact: s.contact || '',
        email: s.email || '',
        photo: s.photo || '',
        fromList: s.fromList !== undefined ? s.fromList : true
    };
}

function updateAccount(changes) {
    const s = getSession();
    if (!s) return 'You are not logged in.';
    setSession({ ...s, ...changes });
    return '';
}