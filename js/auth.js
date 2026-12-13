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

function logout() {
    const s = getSession();
    sessionStorage.removeItem(SESSION_KEY);
    window.location.href = (s ? s.role : 'student') + '_login.html';
}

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