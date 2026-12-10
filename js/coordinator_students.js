(function () {
  const msg = document.getElementById('uploadMsg');

  const fail = message => {
    msg.className = 'msg';
    msg.textContent = message;
  };

  init().catch(error => {
    console.error('STUDENT PAGE ERROR:', error);
    fail('Something went wrong: ' + error.message);
  });

  async function init() {
    if (
      typeof requireLogin !== 'function' ||
      typeof getSession !== 'function'
    ) {
      return fail('js/auth.js is missing or outdated.');
    }

    if (
      typeof myCourse !== 'function' ||
      typeof normCourse !== 'function'
    ) {
      return fail('js/data.js is missing or outdated.');
    }

    if (
      typeof buildRecords !== 'function' ||
      typeof parseCSV !== 'function' ||
      typeof mergeStudents !== 'function'
    ) {
      return fail('js/studentlist.js is missing or outdated.');
    }

    if (!requireLogin('coordinator')) return;

    const session = getSession();
    const course = myCourse();

    if (!session || !session.token) {
      return fail('Your login session has expired. Please log in again.');
    }

    if (!course) {
      return fail('Your login has no assigned course. Please log in again.');
    }

    const API_BASE = window.OJT_API_BASE || 'https://ojtsystem-backend.vercel.app';

    const $ = id => document.getElementById(id);

    const esc = value =>
      String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      })[char]);

    const say = (text, success = false) => {
      msg.className = 'msg' + (success ? ' ok' : '');
      msg.textContent = text;
    };

    const mine = student =>
      normCourse(student.course) === normCourse(course);

    const isoDate = value => {
      if (!value) return '';

      const date = new Date(value);

      if (Number.isNaN(date.getTime())) return '';

      return date.toISOString().slice(0, 10);
    };

    const displayDate = value => {
      const iso = isoDate(value);
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);

      return match
        ? match[2] + '/' + match[3] + '/' + match[1]
        : '';
    };

    const nameOf = student =>
      String(student.lastName || '') +
      ', ' +
      String(student.firstName || '') +
      (student.middleName
        ? ' ' + String(student.middleName).charAt(0) + '.'
        : '');

    // --------------------------------------------------
    // API REQUEST HELPER
    // --------------------------------------------------

    async function apiRequest(endpoint, options = {}) {
      const response = await fetch(API_BASE + endpoint, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + session.token,
          ...(options.headers || {})
        }
      });

      let data;

      try {
        data = await response.json();
      } catch {
        throw new Error('The server returned an invalid response.');
      }

      if (response.status === 401) {
        throw new Error('Your session has expired. Please log in again.');
      }

      if (!response.ok || data.success === false) {
        throw new Error(data.message || 'The request could not be completed.');
      }

      return data;
    }

    // --------------------------------------------------
    // STUDENT DATA
    // --------------------------------------------------

    let students = [];
    let limit = 50;
    let query = '';
    let pending = null;

    async function loadFromDatabase() {
      const data = await apiRequest('/api/coordinator/students');

      students = Array.isArray(data.students)
        ? data.students.map(student => ({
            ...student,
            birthdate: isoDate(student.birthdate)
          }))
        : [];

      renderList();
    }

    // --------------------------------------------------
    // PAGE HEADER
    // --------------------------------------------------

    $('pageTitle').textContent = 'Student List · ' + course;

    // --------------------------------------------------
    // RENDER STUDENT LIST
    // --------------------------------------------------

    function renderList() {
      const all = students.filter(mine);

      $('countLine').textContent =
        all.length +
        (all.length === 1 ? ' student' : ' students') +
        ' in ' + course;

      const searchText = query.trim().toLowerCase();

      const found = all
        .filter(student => {
          const searchable = [
            student.studentId,
            student.lastName,
            student.firstName,
            student.middleName,
            student.section,
            student.yearLevel
          ].join(' ').toLowerCase();

          return !searchText || searchable.includes(searchText);
        })
        .sort((a, b) =>
          (a.lastName + a.firstName).localeCompare(
            b.lastName + b.firstName
          )
        );

      $('rows').innerHTML = found
        .slice(0, limit)
        .map(student => `
          <tr>
            <td>${esc(student.studentId)}</td>
            <td>${esc(nameOf(student))}</td>
            <td>${esc(student.section)}</td>
            <td>${esc(student.yearLevel)}</td>
            <td>${esc(displayDate(student.birthdate))}</td>
            <td>
              <button
                type="button"
                class="rm-btn"
                data-remove="${esc(student._id)}"
                data-student-id="${esc(student.studentId)}"
              >
                Remove
              </button>
            </td>
          </tr>
        `)
        .join('');

      $('emptyNote').hidden = found.length > 0;

      $('emptyNote').textContent = all.length
        ? 'No student matches your search.'
        : 'No students yet. Upload your list or add a student manually.';

      $('moreBtn').hidden = found.length <= limit;

      $('moreBtn').textContent =
        'Show more (' + (found.length - limit) + ' left)';

      $('clearBtn').hidden = !all.length;
    }

    $('search').addEventListener('input', event => {
      query = event.target.value;
      limit = 50;
      renderList();
    });

    $('moreBtn').addEventListener('click', () => {
      limit += 50;
      renderList();
    });

    // --------------------------------------------------
    // REMOVE ONE STUDENT
    // --------------------------------------------------

    $('rows').addEventListener('click', async event => {
      const button = event.target.closest('[data-remove]');

      if (!button) return;

      const id = button.dataset.remove;
      const studentId = button.dataset.studentId;

      if (!id) {
        return alert('Student database ID is missing. Refresh the page.');
      }

      if (!confirm(
        'Remove student ' + studentId + ' from the list?\n\n' +
        'They will no longer be able to log in.'
      )) {
        return;
      }

      button.disabled = true;

      try {
        await apiRequest(
          '/api/coordinator/students/' + encodeURIComponent(id),
          { method: 'DELETE' }
        );

        await loadFromDatabase();
        say('Student ' + studentId + ' was removed successfully.', true);

      } catch (error) {
        alert(error.message);
        button.disabled = false;
      }
    });

    // --------------------------------------------------
    // REMOVE ALL STUDENTS
    // --------------------------------------------------

    $('clearBtn').addEventListener('click', async () => {
      const count = students.filter(mine).length;

      if (!count) return;

      if (!confirm(
        'Remove all ' + count + ' students of ' + course + '?\n\n' +
        'They will no longer be able to log in.'
      )) {
        return;
      }

      $('clearBtn').disabled = true;

      try {
        const result = await apiRequest(
          '/api/coordinator/students',
          { method: 'DELETE' }
        );

        await loadFromDatabase();

        say(
          result.deleted + ' students were removed successfully.',
          true
        );

      } catch (error) {
        alert(error.message);

      } finally {
        $('clearBtn').disabled = false;
      }
    });

    // --------------------------------------------------
    // DOWNLOAD TEMPLATE
    // --------------------------------------------------

    $('templateBtn').addEventListener('click', () => {
      const file = new Blob([SL_TEMPLATE], {
        type: 'text/csv;charset=utf-8;'
      });

      const url = URL.createObjectURL(file);
      const link = document.createElement('a');

      link.href = url;
      link.download = 'student_list_template.csv';

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(url);
    });

    // --------------------------------------------------
    // READ CSV / EXCEL
    // --------------------------------------------------

    async function readRows(file) {
      const name = file.name.toLowerCase();

      if (/\.(csv|txt)$/.test(name)) {
        return parseCSV(await file.text());
      }

      if (/\.(xlsx|xls)$/.test(name)) {
        if (typeof XLSX === 'undefined') {
          throw new Error(
            'The Excel reader could not load. Save your file as CSV and upload it again.'
          );
        }

        const workbook = XLSX.read(
          await file.arrayBuffer(),
          { type: 'array' }
        );

        return XLSX.utils.sheet_to_json(
          workbook.Sheets[workbook.SheetNames[0]],
          {
            header: 1,
            raw: true,
            defval: ''
          }
        );
      }

      throw new Error('Please choose a .csv, .xlsx or .xls file.');
    }

    // --------------------------------------------------
    // UPLOAD PREVIEW
    // --------------------------------------------------

    function showPreview(result, total) {
      const previewRows = result.valid
        .slice(0, 5)
        .map(student => `
          <tr>
            <td>${esc(student.studentId)}</td>
            <td>${esc(nameOf(student))}</td>
            <td>${esc(displayDate(student.birthdate))}</td>
            <td>${esc(student.section)}</td>
          </tr>
        `)
        .join('');

      const problems = result.problems
        .slice(0, 15)
        .map(problem => `
          <li>
            Row ${problem.row}
            (${esc(problem.id)}):
            ${esc(problem.reason)}
          </li>
        `)
        .join('');

      $('preview').innerHTML = `
        <div class="preview">

          <p>
            <b>${total}</b> rows read:
            <b>${result.newCount}</b> new,
            <b>${result.updateCount}</b> will be updated,
            <b>${result.problems.length}</b> skipped.
          </p>

          ${previewRows ? `
            <div class="table-wrap">
              <table class="mini">
                <thead>
                  <tr>
                    <th>Student ID</th>
                    <th>Name</th>
                    <th>Birthdate</th>
                    <th>Section</th>
                  </tr>
                </thead>
                <tbody>${previewRows}</tbody>
              </table>
            </div>

            <p class="hint">
              ${result.valid.length > 5
                ? 'Showing the first 5 of ' + result.valid.length + '.'
                : ''}
            </p>
          ` : ''}

          ${problems ? `
            <div class="problems">
              <b>Skipped rows:</b>
              <ul>${problems}</ul>
              ${result.problems.length > 15
                ? '<p>...and ' + (result.problems.length - 15) + ' more.</p>'
                : ''}
            </div>
          ` : ''}

          <label class="check">
            <input type="checkbox" class="chk" id="replaceChk">
            Replace my whole list (remove ${esc(course)} students who are not in this file)
          </label>

          <div class="upload-actions">
            <button
              type="button"
              class="btn-main"
              id="importBtn"
              ${result.valid.length ? '' : 'disabled'}
            >
              Import ${result.valid.length} student${result.valid.length === 1 ? '' : 's'}
            </button>

            <button
              type="button"
              class="btn-main outline"
              id="cancelImport"
            >
              Cancel
            </button>
          </div>

        </div>
      `;
    }

    function clearPreview() {
      pending = null;
      $('preview').innerHTML = '';
      $('fileName').textContent = '';
      $('fileInput').value = '';
    }

    $('chooseBtn').addEventListener('click', () => {
      $('fileInput').click();
    });

    $('fileInput').addEventListener('change', async event => {
      const file = event.target.files[0];

      if (!file) return;

      $('fileName').textContent = 'File: ' + file.name;
      $('preview').innerHTML = '';

      say('');

      try {
        const rows = await readRows(file);

        const result = buildRecords(
          rows,
          course,
          students
        );

        if (result.error) {
          return say(result.error);
        }

        pending = result;

        showPreview(
          result,
          result.valid.length + result.problems.length
        );

      } catch (error) {
        say(error.message);
      }
    });

    // --------------------------------------------------
    // IMPORT CSV / EXCEL INTO MONGODB
    // --------------------------------------------------

    $('preview').addEventListener('click', async event => {
      if (event.target.closest('#cancelImport')) {
        clearPreview();
        say('');
        return;
      }

      const importButton = event.target.closest('#importBtn');

      if (!importButton || !pending) return;

      const replace = $('replaceChk').checked;

      const payload = {
        replace,
        students: pending.valid.map(student => ({
          studentId: String(student.studentId || '').trim(),
          firstName: String(student.firstName || '').trim(),
          lastName: String(student.lastName || '').trim(),
          middleName: String(student.middleName || '').trim(),
          birthdate: isoDate(student.birthdate),
          course: course,
          section: String(student.section || '').trim(),
          yearLevel: String(student.yearLevel || '').trim(),
          email: String(student.email || '').trim(),
          contact: String(student.contact || '').trim()
        }))
      };

      importButton.disabled = true;
      importButton.textContent = 'Importing...';

      try {
        const result = await apiRequest(
          '/api/coordinator/students/bulk',
          {
            method: 'POST',
            body: JSON.stringify(payload)
          }
        );

        clearPreview();
        await loadFromDatabase();

        say(
          'Import successful! ' +
          result.added + ' added, ' +
          result.updated + ' updated' +
          (result.removed ? ', ' + result.removed + ' removed' : '') +
          '.',
          true
        );

      } catch (error) {
        alert(error.message);
        importButton.disabled = false;
        importButton.textContent = 'Try Import Again';
      }
    });

    // --------------------------------------------------
    // MANUALLY ADD STUDENT
    // --------------------------------------------------

    const modal = $('manualStudentModal');
    const form = $('manualStudentForm');
    const manualMsg = $('manualMsg');
    const saveButton = $('saveManualBtn');

    function openManualModal() {
      form.reset();
      manualMsg.textContent = '';
      manualMsg.style.color = '';
      saveButton.disabled = false;
      saveButton.textContent = 'Save Student';

      modal.classList.add('show');
      $('manualStudentId').focus();
    }

    function closeManualModal() {
      if (!saveButton.disabled) {
        modal.classList.remove('show');
      }
    }

    $('manualAddBtn').addEventListener('click', openManualModal);

    $('closeManualModal').addEventListener('click', closeManualModal);
    $('cancelManualBtn').addEventListener('click', closeManualModal);

    modal.addEventListener('click', event => {
      if (event.target === modal) {
        closeManualModal();
      }
    });

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && modal.classList.contains('show')) {
        closeManualModal();
      }
    });

    form.addEventListener('submit', async event => {
      event.preventDefault();

      manualMsg.textContent = '';

      const student = {
        studentId: $('manualStudentId').value.trim(),
        firstName: $('manualFirstName').value.trim(),
        lastName: $('manualLastName').value.trim(),
        middleName: $('manualMiddleName').value.trim(),
        birthdate: $('manualBirthdate').value,
        section: $('manualSection').value.trim(),
        yearLevel: $('manualYearLevel').value.trim(),
        email: $('manualEmail').value.trim(),
        contact: $('manualContact').value.trim()
      };

      if (
        !student.studentId ||
        !student.firstName ||
        !student.lastName ||
        !student.birthdate
      ) {
        manualMsg.style.color = '#c62828';
        manualMsg.textContent = 'Please complete all required fields.';
        return;
      }

      // Preserve the hyphen in Student IDs, e.g. 24-01411.
      if (!/^[A-Za-z0-9-]+$/.test(student.studentId)) {
        manualMsg.style.color = '#c62828';
        manualMsg.textContent = 'Student ID may contain letters, numbers, and hyphens only.';
        return;
      }

      const birthdate = new Date(student.birthdate + 'T00:00:00.000Z');

      if (
        Number.isNaN(birthdate.getTime()) ||
        birthdate.toISOString().slice(0, 10) !== student.birthdate
      ) {
        manualMsg.style.color = '#c62828';
        manualMsg.textContent = 'Please enter a valid birthdate.';
        return;
      }

      saveButton.disabled = true;
      saveButton.textContent = 'Saving...';

      try {
        await apiRequest('/api/coordinator/students', {
          method: 'POST',
          body: JSON.stringify(student)
        });

        await loadFromDatabase();

        modal.classList.remove('show');
        form.reset();

        say(
          'Student ' + student.studentId + ' was added successfully.',
          true
        );

      } catch (error) {
        manualMsg.style.color = '#c62828';
        manualMsg.textContent = error.message;

      } finally {
        saveButton.disabled = false;
        saveButton.textContent = 'Save Student';
      }
    });

    // --------------------------------------------------
    // INITIALIZE PAGE
    // --------------------------------------------------

    try {
      await loadFromDatabase();
      document.body.dataset.ready = '1';

    } catch (error) {
      console.error('LOAD STUDENTS ERROR:', error);
      fail(error.message);
    }
  }
})();