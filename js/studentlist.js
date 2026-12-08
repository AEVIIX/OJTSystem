const SL_ALIASES = {
  studentId:  ['studentid', 'studentno', 'studentnumber', 'idnumber', 'idno', 'id'],
  lastName:   ['lastname', 'surname', 'familyname'],
  firstName:  ['firstname', 'givenname'],
  middleName: ['middlename', 'middleinitial', 'mi'],
  birthdate:  ['birthdate', 'dateofbirth', 'dob', 'birthday', 'birth'],
  course:     ['course', 'program', 'degree'],
  section:    ['section', 'block'],
  yearLevel:  ['yearlevel', 'year', 'level'],
  email:      ['email', 'emailaddress'],
  contact:    ['contactnumber', 'contact', 'mobile', 'mobilenumber', 'phone']
};

const SL_TEMPLATE =
  'Student ID,Last Name,First Name,Middle Name,Birthdate,Course,Section,Year Level,Email,Contact\r\n' +
  '2024-0101,Dela Cruz,Juan,Santos,05/20/2005,BSIT,1A,1st Year,juan@example.com,09123456789\r\n' +
  '2024-0102,Tan,Maria,,04/12/2006,BSIT,1B,1st Year,maria@example.com,09198765432\r\n';

/* ---------- CSV text -> rows (handles quotes, commas, Windows line ends) ---------- */
function parseCSV(text) {
  const clean = String(text == null ? '' : text).replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

/* ---------- birthdate -> 'YYYY-MM-DD' (or '' if not understood) ---------- */
function parseBirthdate(v) {
  let y, m, d;

  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    y = v.getUTCFullYear();
    m = v.getUTCMonth() + 1;
    d = v.getUTCDate();
    if (!y || y < 1940) {
      y = v.getFullYear();
      m = v.getMonth() + 1;
      d = v.getDate();
    }
  } else if (typeof v === 'number' && v > 20000 && v < 60000) {
    const dt = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
    y = dt.getUTCFullYear();
    m = dt.getUTCMonth() + 1;
    d = dt.getUTCDate();
  } else {
    const s = String(v == null ? '' : v).trim();
    if (!s) return '';

    let match;
    if ((match = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/.exec(s))) {
      y = +match[1];
      m = +match[2];
      d = +match[3];
    } else if ((match = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/.exec(s))) {
      y = +match[3];
      m = +match[1];
      d = +match[2];
      if (m > 12 && d <= 12) {
        const tmp = m;
        m = d;
        d = tmp;
      }
    } else if ((match = /^(\d{2})(\d{2})(\d{4})$/.exec(s))) {
      m = +match[1];
      d = +match[2];
      y = +match[3];
    } else if (/[a-z]/i.test(s) && !Number.isNaN(Date.parse(s))) {
      const dt = new Date(s);
      y = dt.getFullYear();
      m = dt.getMonth() + 1;
      d = dt.getDate();
    } else {
      return '';
    }
  }

  const real = new Date(Date.UTC(y, m - 1, d));
  if (
    real.getUTCFullYear() !== y ||
    real.getUTCMonth() !== m - 1 ||
    real.getUTCDate() !== d
  ) {
    return '';
  }

  const maxYear = new Date().getUTCFullYear() - 10;
  if (y < 1940 || y > maxYear) return '';

  return (
    String(y).padStart(4, '0') +
    '-' +
    String(m).padStart(2, '0') +
    '-' +
    String(d).padStart(2, '0')
  );
}

/* '3', '3rd', 'third year' -> '3rd Year' */
function normYear(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return '';
  const words = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5 };
  const match = /^(\d)/.exec(s);
  const n = match ? +match[1] : words[s.toLowerCase().split(/\s+/)[0]];
  if (!n || n < 1 || n > 5) return s;
  const suffix = ['th', 'st', 'nd', 'rd', 'th', 'th'][n] || 'th';
  return `${n}${suffix} Year`;
}

const slHead = s => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, '');
const slText = s => String(s == null ? '' : s).trim().replace(/\s+/g, ' ');
const slKey = s =>
  String(s == null ? '' : s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

/* ---------- rows -> students of THIS course, plus a list of problems ---------- */
function buildRecords(rows, course, existing) {
  const out = {
    valid: [],
    problems: [],
    newCount: 0,
    updateCount: 0,
    error: ''
  };

  if (!Array.isArray(rows) || !rows.length) {
    out.error = 'The file is empty.';
    return out;
  }

  let headIdx = -1;
  let cols = {};

  for (let i = 0; i < Math.min(rows.length, 10) && headIdx < 0; i++) {
    const rowArr = Array.isArray(rows[i]) ? rows[i] : [];
    const map = {};
    rowArr.forEach((h, c) => {
      const k = slHead(h);
      Object.keys(SL_ALIASES).forEach(field => {
        if (map[field] === undefined && SL_ALIASES[field].includes(k)) {
          map[field] = c;
        }
      });
    });
    if (map.studentId !== undefined && map.lastName !== undefined) {
      headIdx = i;
      cols = map;
    }
  }

  if (headIdx < 0) {
    out.error = 'Could not find the column headings. The file needs at least: Student ID, Last Name, First Name, Birthdate.';
    return out;
  }

  const missing = ['firstName', 'birthdate'].filter(f => cols[f] === undefined);
  if (missing.length) {
    out.error =
      'Missing column: ' +
      missing.map(f => (f === 'firstName' ? 'First Name' : 'Birthdate')).join(', ') +
      '.';
    return out;
  }

  const targetCourse = slText(course).toUpperCase();
  const mine = slKey(targetCourse);
  const seen = {};
  const have = {};

  (Array.isArray(existing) ? existing : []).forEach(s => {
    const k = slKey(s && s.studentId);
    if (k) have[k] = s;
  });

  for (let r = headIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row) || row.every(c => String(c == null ? '' : c).trim() === '')) {
      continue;
    }

    const cell = f => (cols[f] === undefined ? '' : row[cols[f]]);
    const num = r + 1;

    const rawCourse = slText(cell('course'));
    const rec = {
      studentId: slText(cell('studentId')),
      lastName: slText(cell('lastName')),
      firstName: slText(cell('firstName')),
      middleName: slText(cell('middleName')),
      birthdate: parseBirthdate(cell('birthdate')),
      course: rawCourse || targetCourse,
      section: slText(cell('section')),
      yearLevel: normYear(cell('yearLevel')),
      email: slText(cell('email')),
      contact: slText(cell('contact'))
    };

    const bad = reason => out.problems.push({
      row: num,
      id: rec.studentId || '(no ID)',
      reason
    });

    if (!rec.studentId) { bad('Missing Student ID'); continue; }
    if (!rec.lastName) { bad('Missing Last Name'); continue; }
    if (!rec.firstName) { bad('Missing First Name'); continue; }

    const rawBirth = cell('birthdate');
    if (rawBirth === '' || rawBirth == null || String(rawBirth).trim() === '') {
      bad('Missing Birthdate');
      continue;
    }
    if (!rec.birthdate) {
      bad('Birthdate not understood (use MM/DD/YYYY)');
      continue;
    }
    if (mine && slKey(rec.course) !== mine) {
      bad(`Course ${rec.course} is not ${targetCourse} (skipped)`);
      continue;
    }

    const k = slKey(rec.studentId);
    if (seen[k]) {
      bad(`Duplicate Student ID in the file (also row ${seen[k]})`);
      continue;
    }
    if (mine && have[k] && have[k].course && slKey(have[k].course) !== mine) {
      bad('This Student ID belongs to another course (skipped)');
      continue;
    }

    seen[k] = num;
    rec.course = targetCourse || rec.course;
    out.valid.push(rec);

    if (have[k]) out.updateCount++;
    else out.newCount++;
  }

  return out;
}

/* ---------- add / update students; optionally remove course students not in valid ---------- */
function mergeStudents(list, valid, course, replace) {
  const baseList = Array.isArray(list) ? list : [];
  const validList = Array.isArray(valid) ? valid : [];
  const mine = slKey(course);

  const byKey = {};
  validList.forEach(v => {
    const k = slKey(v && v.studentId);
    if (k) byKey[k] = v;
  });

  let out = baseList.filter(s => {
    if (!replace || !mine) return true;
    const isSameCourse = slKey(s && s.course) === mine;
    const inFile = Boolean(byKey[slKey(s && s.studentId)]);
    return !(isSameCourse && !inFile);
  });

  const idx = {};
  out.forEach((s, i) => {
    const k = slKey(s && s.studentId);
    if (k) idx[k] = i;
  });

  validList.forEach(v => {
    const k = slKey(v && v.studentId);
    if (!k) return;
    if (idx[k] !== undefined) {
      out[idx[k]] = Object.assign({}, out[idx[k]], v);
    } else {
      out.push(Object.assign({}, v));
      idx[k] = out.length - 1;
    }
  });

  return out;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SL_ALIASES,
    SL_TEMPLATE,
    parseCSV,
    parseBirthdate,
    normYear,
    buildRecords,
    mergeStudents
  };
}