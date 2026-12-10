(function () {
  const box = document.getElementById('adminContent');

  if (!adminReady(box)) return;

  const title = document.getElementById('pageTitle');
  const summary = document.getElementById('summary');

  const API_BASE = window.OJT_API_BASE || 'https://ojtsystem-backend.vercel.app';
  const STUDENTS_API = `${API_BASE}/api/admin/students`;
  const COMPANIES_API = `${API_BASE}/api/admin/companies`;

  let students = [];
  let companies = [];
  let selectedCourse = '';
  let courseQuery = '';
  let query = '';
  let limit = 50;

  const esc = value =>
    String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[char]);

  const norm = value =>
    String(value || '').trim().toUpperCase();

  function canonical(value) {
    return typeof adminCanonicalCourse === 'function'
      ? norm(adminCanonicalCourse(value))
      : norm(value);
  }

  function fullCourseName(code) {
    return typeof adminCourseFullName === 'function'
      ? adminCourseFullName(code)
      : norm(code);
  }

  function getToken() {
    return typeof adminGetToken === 'function'
      ? adminGetToken()
      : '';
  }

  async function api(url, options = {}) {
    const token = getToken();

    if (!token) {
      throw new Error('Admin token not found. Please log in again.');
    }

    const response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token,
        ...(options.headers || {})
      }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || data.success === false) {
      throw new Error(data.message || 'Request failed.');
    }

    return data;
  }

  function studentCourse(student) {
    return canonical(student.course);
  }

  function companyCourse(company) {
    return canonical(company.course);
  }

  function fullName(student) {
    return [
      student.lastName,
      student.firstName,
      student.middleName
    ].filter(Boolean).join(', ');
  }

  function formatDate(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-US', {
      month: '2-digit',
      day: '2-digit',
      year: 'numeric',
      timeZone: 'UTC'
    });
  }

  function inputDate(value) {
    if (!value) return '';
    return String(value).slice(0, 10);
  }

  function showMessage(message, error = false) {
    let note = document.getElementById('studentApiMessage');

    if (!note) {
      note = document.createElement('p');
      note.id = 'studentApiMessage';
      note.style.padding = '12px';
      note.style.borderRadius = '8px';
      note.style.marginBottom = '15px';
      box.prepend(note);
    }

    note.textContent = message;
    note.style.background = error ? '#fee2e2' : '#dcfce7';
    note.style.color = error ? '#991b1b' : '#166534';
  }

  async function fetchAllData() {
    const [stuData, compData] = await Promise.all([
      api(STUDENTS_API, { cache: 'no-store' }),
      api(COMPANIES_API, { cache: 'no-store' }).catch(() => ({ companies: [] }))
    ]);

    students = Array.isArray(stuData.students) ? stuData.students : [];
    companies = Array.isArray(compData.companies) ? compData.companies : [];
  }

  async function loadStudents() {
    box.innerHTML = '<p class="panel">Loading students...</p>';

    try {
      await fetchAllData();
      render();
    } catch (error) {
      box.innerHTML = `
        <div class="panel">
          <h3>Unable to load students</h3>
          <p>${esc(error.message)}</p>
          <button type="button" id="retryStudents">Try Again</button>
        </div>
      `;
    }
  }

  async function refreshStudents() {
    await fetchAllData();
    render();
  }

  function getCourseList() {
    const allowedCodes = typeof adminCourseCodes === 'function'
      ? Array.from(
          new Set(
            adminCourseCodes()
              .map(c => canonical(c))
              .filter(Boolean)
          )
        )
      : [];

    return allowedCodes
      .sort((a, b) => a.localeCompare(b))
      .map(code => {
        const studentCount = students.filter(s => studentCourse(s) === code).length;
        const companyCount = companies.filter(c => companyCourse(c) === code).length;
        return {
          code,
          fullName: fullCourseName(code),
          studentCount,
          companyCount
        };
      });
  }

  function drawCourseCards() {
    const container = document.getElementById('courseCardsList');
    if (!container) return;

    const allCourses = getCourseList();
    const q = courseQuery.trim().toLowerCase();
    const terms = q.split(/\s+/).filter(Boolean);

    const filtered = allCourses.filter(c => {
      if (!terms.length) return true;
      const hay = `${c.code} ${c.fullName}`.toLowerCase();
      return terms.every(t => hay.includes(t));
    });

    if (!filtered.length) {
      container.innerHTML = `
        <p class="empty">
          ${allCourses.length ? 'No matching course found.' : 'No courses found in database yet.'}
        </p>
      `;
      return;
    }

    container.innerHTML = `
      <div class="req-course-grid">
        ${filtered.map(c => `
          <button
            type="button"
            class="req-course-card"
            data-course="${esc(c.code)}"
          >
            <span class="req-course-full">${esc(c.fullName)}</span>
            <strong class="req-course-code">${esc(c.code)}</strong>
            <span class="req-course-meta">
              ${c.companyCount} ${c.companyCount === 1 ? 'company' : 'companies'} · ${c.studentCount} ${c.studentCount === 1 ? 'student' : 'students'}
            </span>
          </button>
        `).join('')}
      </div>
    `;
  }

  function showCourses() {
    selectedCourse = '';
    title.textContent = 'Student List';
    summary.textContent = 'Search or click a course to see its students';
    adminShowCourseTag('');

    if (!adminCoursesLoaded && !students.length && !companies.length) {
      box.innerHTML = '<p class="panel">Loading assigned courses...</p>';
      return;
    }

    box.innerHTML = `
      <div class="course-toolbar">
        <input
          type="search"
          id="courseSearch"
          class="course-search-input"
          value="${esc(courseQuery)}"
          placeholder="Search short code or full course name"
          aria-label="Search course by short code or full name"
        >
      </div>
      <div id="courseCardsList"></div>
    `;

    drawCourseCards();
    addStudentStyles();
  }

  function drawRows() {
    const targetCourse = canonical(selectedCourse);
    const all = students.filter(student => studentCourse(student) === targetCourse);
    const q = query.trim().toLowerCase();

    const found = all.filter(student => {
      const text = [
        student.studentId,
        student.firstName,
        student.lastName,
        student.middleName,
        student.section,
        student.yearLevel || student.yearlevel || '',
        student.email || '',
        student.contact || ''
      ].join(' ').toLowerCase();

      return !q || text.includes(q);
    }).sort((a, b) =>
      String(a.lastName || '').localeCompare(String(b.lastName || ''))
    );

    const rows = document.getElementById('studentRows');
    if (!rows) return;

    rows.innerHTML = found.slice(0, limit).map(student => `
      <tr>
        <td>${esc(student.studentId)}</td>
        <td>${esc(fullName(student))}</td>
        <td>${esc(student.section)}</td>
        <td>${esc(student.yearLevel || student.yearlevel || '')}</td>
        <td>${esc(formatDate(student.birthdate))}</td>
        <td>
          <div class="student-actions">
            <button type="button" class="edit-btn" data-edit="${esc(student._id)}">Edit</button>
            <button type="button" class="delete-btn" data-delete="${esc(student._id)}">Delete</button>
          </div>
        </td>
      </tr>
    `).join('');

    const empty = document.getElementById('studentEmpty');
    if (empty) {
      empty.hidden = found.length > 0;
      empty.textContent = all.length
        ? 'No student matches your search.'
        : 'No students in this course yet.';
    }

    const more = document.getElementById('studentMore');
    if (more) {
      more.hidden = found.length <= limit;
      more.textContent = `Show more (${found.length - limit} left)`;
    }

    summary.textContent = `${found.length} ${found.length === 1 ? 'student' : 'students'}`;
  }

  function showCourse(code) {
    selectedCourse = canonical(code);
    query = '';
    limit = 50;

    const all = students.filter(student => studentCourse(student) === selectedCourse);
    title.textContent = `${selectedCourse} Student List`;
    summary.textContent = `${all.length} ${all.length === 1 ? 'student' : 'students'}`;

    adminShowCourseTag(selectedCourse);

    box.innerHTML = `
      <button type="button" class="back-btn" id="backBtn">← All Courses</button>

      <section class="list-card">
        <div class="list-head">
          <h2>Enrolled Students</h2>
          <input
            type="search"
            class="search"
            id="studentSearch"
            placeholder="Search ID, name or section"
            aria-label="Search students"
          >
        </div>

        <div class="table-wrap">
          <table class="students">
            <thead>
              <tr>
                <th>Student ID</th>
                <th>Name</th>
                <th>Section</th>
                <th>Year</th>
                <th>Birthdate</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="studentRows"></tbody>
          </table>
        </div>

        <p class="empty-note" id="studentEmpty" hidden></p>

        <div class="list-foot">
          <button type="button" class="more-btn" id="studentMore" hidden>Show more</button>
        </div>
      </section>
    `;

    drawRows();
    addStudentStyles();
  }

  function render() {
    const validCodes = getCourseList().map(c => c.code);
    if (selectedCourse && !validCodes.includes(selectedCourse)) {
      selectedCourse = '';
    }
    if (selectedCourse) {
      showCourse(selectedCourse);
    } else {
      showCourses();
    }
  }

  function openEditForm(id) {
    const student = students.find(item => String(item._id) === String(id));
    if (!student) return;

    const modal = document.createElement('div');
    modal.className = 'student-modal';
    modal.id = 'studentEditModal';

    modal.innerHTML = `
      <div class="student-modal-content">
        <h2>Edit Student</h2>
        <p>Update the student's information below.</p>

        <form id="studentEditForm" class="student-form">
          <label class="full">
            Student ID
            <input name="studentId" value="${esc(student.studentId)}" required>
          </label>
          <label>
            First Name
            <input name="firstName" value="${esc(student.firstName)}" required>
          </label>
          <label>
            Last Name
            <input name="lastName" value="${esc(student.lastName)}" required>
          </label>
          <label>
            Middle Name
            <input name="middleName" value="${esc(student.middleName || '')}">
          </label>
          <label>
            Birthdate
            <input type="date" name="birthdate" value="${esc(inputDate(student.birthdate))}" required>
          </label>
          <label>
            Section
            <input name="section" value="${esc(student.section || '')}">
          </label>
          <label>
            Year Level
            <input name="yearLevel" value="${esc(student.yearLevel || student.yearlevel || '')}">
          </label>
          <label>
            Email
            <input type="email" name="email" value="${esc(student.email || '')}">
          </label>
          <label>
            Contact
            <input name="contact" value="${esc(student.contact || '')}">
          </label>
          <div class="modal-actions full">
            <button type="button" id="cancelEdit">Cancel</button>
            <button type="submit" id="saveStudent">Save Changes</button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(modal);

    modal.querySelector('#cancelEdit').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', event => {
      if (event.target === modal) modal.remove();
    });

    modal.querySelector('#studentEditForm').addEventListener('submit', async event => {
      event.preventDefault();
      const button = modal.querySelector('#saveStudent');
      const formData = new FormData(event.target);
      const updated = {
        ...Object.fromEntries(formData.entries()),
        course: student.course
      };

      button.disabled = true;
      button.textContent = 'Saving...';

      try {
        await api(`${STUDENTS_API}/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: JSON.stringify(updated)
        });
        modal.remove();
        await refreshStudents();
        showMessage('Student updated successfully.');
      } catch (error) {
        alert(error.message);
        button.disabled = false;
        button.textContent = 'Save Changes';
      }
    });
  }

  async function deleteStudent(id) {
    const student = students.find(item => String(item._id) === String(id));
    if (!student) return;

    const confirmed = confirm(
      `Delete student ${student.studentId} - ${fullName(student)}?\n\nThis action cannot be undone.`
    );
    if (!confirmed) return;

    try {
      await api(`${STUDENTS_API}/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      await refreshStudents();
      showMessage('Student deleted successfully.');
    } catch (error) {
      alert(error.message);
    }
  }

  function addStudentStyles() {
    if (document.getElementById('adminStudentStyles')) return;

    const style = document.createElement('style');
    style.id = 'adminStudentStyles';
    style.textContent = `
      .course-toolbar {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-top: 10px;
        margin-bottom: 16px;
      }

      .course-search-input {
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

      .course-search-input:focus {
        outline: none;
        border-color: #780000;
      }

      .req-course-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
        gap: 18px;
        margin-top: 8px;
      }

      .req-course-card {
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

      .req-course-card:hover,
      .req-course-card:focus-visible {
        transform: translateY(-2px);
        border-color: #780000;
        border-left: 5px solid #780000;
        box-shadow: 0 8px 20px rgba(120, 0, 0, 0.14);
        outline: none;
      }

      .req-course-full {
        font-size: 15px;
        font-weight: 700;
        color: #780000;
        line-height: 1.3;
        text-transform: uppercase;
      }

      .req-course-code {
        font-size: 13px;
        font-weight: 700;
        color: #111827;
        line-height: 1.3;
        letter-spacing: 0.02em;
      }

      .req-course-meta {
        font-size: 12px;
        color: #6b7280;
        line-height: 1.35;
        margin-top: 2px;
      }

      .back-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin-bottom: 16px;
        padding: 9px 16px;
        border-radius: 8px;
        border: 1px solid #d1d5db;
        background: #ffffff;
        color: #111827;
        font: inherit;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
      }

      .back-btn:hover {
        background: #f9fafb;
      }

      .student-actions {
        display: flex;
        gap: 7px;
      }

      .edit-btn,
      .delete-btn {
        border: 0;
        border-radius: 6px;
        padding: 7px 11px;
        cursor: pointer;
        font: inherit;
        font-size: 12px;
      }

      .edit-btn {
        background: #dbeafe;
        color: #1d4ed8;
      }

      .delete-btn {
        background: #fee2e2;
        color: #b91c1c;
      }

      .student-modal {
        position: fixed;
        inset: 0;
        z-index: 9999;
        background: rgba(0,0,0,.55);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 15px;
        overflow-y: auto;
      }

      .student-modal-content {
        background: white;
        width: 100%;
        max-width: 550px;
        max-height: 90vh;
        overflow-y: auto;
        border-radius: 12px;
        padding: 24px;
      }

      .student-form {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 13px;
      }

      .student-form label {
        display: flex;
        flex-direction: column;
        gap: 6px;
        font-size: 13px;
      }

      .student-form input {
        width: 100%;
        box-sizing: border-box;
        padding: 10px;
        border: 1px solid #d1d5db;
        border-radius: 6px;
        font: inherit;
      }

      .student-form .full {
        grid-column: 1 / -1;
      }

      .modal-actions {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
        margin-top: 20px;
      }

      .modal-actions button {
        padding: 10px 16px;
        border: 0;
        border-radius: 6px;
        cursor: pointer;
      }

      @media(max-width: 500px) {
        .student-form {
          grid-template-columns: 1fr;
        }

        .student-form .full {
          grid-column: auto;
        }
      }
    `;

    document.head.appendChild(style);
  }

  box.addEventListener('click', event => {
    const course = event.target.closest('[data-course]');
    if (course) {
      const code = canonical(course.dataset.course);
      const validCodes = getCourseList().map(c => c.code);
      if (validCodes.includes(code)) {
        query = '';
        limit = 50;
        showCourse(code);
      }
      return;
    }

    if (event.target.closest('#backBtn')) {
      selectedCourse = '';
      query = '';
      showCourses();
      return;
    }

    if (event.target.closest('#studentMore')) {
      limit += 50;
      drawRows();
      return;
    }

    const edit = event.target.closest('[data-edit]');
    if (edit) {
      openEditForm(edit.dataset.edit);
      return;
    }

    const remove = event.target.closest('[data-delete]');
    if (remove) {
      deleteStudent(remove.dataset.delete);
      return;
    }

    if (event.target.closest('#retryStudents')) {
      loadStudents();
    }
  });

  box.addEventListener('input', event => {
    if (event.target.id === 'courseSearch') {
      courseQuery = event.target.value;
      drawCourseCards();
      return;
    }

    if (event.target.id === 'studentSearch') {
      query = event.target.value;
      limit = 50;
      drawRows();
    }
  });

  window.addEventListener('admincoursesupdated', () => {
    render();
  });

  window.addEventListener('hashchange', () => {
    const code = canonical(adminHashCourse());
    const validCodes = getCourseList().map(c => c.code);
    selectedCourse = validCodes.includes(code) ? code : '';
    render();
  });

  loadStudents();
})();