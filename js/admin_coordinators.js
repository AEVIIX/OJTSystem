(() => {
    const COORD_API = window.OJT_API_BASE || 'https://ojtsystem-backend.vercel.app/api';
    const COORD_TOKEN_KEY = 'ojt_admin_token';

    const adminContent = document.getElementById('adminContent');
    const coModal = document.getElementById('coModal');
    const coForm = document.getElementById('coForm');
    const coMsg = document.getElementById('coMsg');

    const courseModal = document.getElementById('courseModal');
    const courseRows = document.getElementById('courseRows');
    const courseForm = document.getElementById('courseForm');
    const courseMessage = document.getElementById('courseMessage');
    const courseSearchInput = document.getElementById('courseSearchInput');

    let coordinators = [];
    let courses = [];
    let editingCourseId = null;
    let editingCourseIndex = null;
    let editingCoordinatorId = null;

    function addCoordinatorActionStyles() {
        if (document.getElementById('adminCoordActionStyles')) return;

        const style = document.createElement('style');
        style.id = 'adminCoordActionStyles';
        style.textContent = `
            .course-modal-box .course-modal-heading h2,
            .course-modal-box #courseTitle {
                color: #ffffff;
                opacity: 1;
            }

            .course-modal-box .course-modal-heading p {
                color: #fef2f2;
                opacity: 0.95;
            }

            .course-table-toolbar {
                display: flex;
                align-items: center;
                gap: 10px;
                margin-bottom: 12px;
            }

            .course-search-input {
                width: 100%;
                padding: 10px 14px;
                border: 1.5px solid #d1d5db;
                border-radius: 10px;
                background: #ffffff;
                color: #111827;
                font: inherit;
                font-size: 14px;
            }

            .course-search-input:focus {
                outline: none;
                border-color: #eab308;
                box-shadow: 0 0 0 3px rgba(234, 179, 8, 0.25);
            }

            .coordinator-actions,
            .course-row-actions {
                display: inline-flex;
                align-items: center;
                gap: 8px;
                flex-wrap: nowrap;
            }

            .edit-coordinator,
            .delete-coordinator,
            .edit-course,
            .delete-course {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                padding: 6px 12px;
                border-radius: 7px;
                border: 1px solid transparent;
                font-family: inherit;
                font-size: 12px;
                font-weight: 600;
                line-height: 1.2;
                white-space: nowrap;
                cursor: pointer;
                transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.12s ease;
            }

            .edit-coordinator,
            .edit-course {
                background: #fef3c7;
                color: #92400e;
                border-color: #f59e0b;
            }

            .edit-coordinator:hover,
            .edit-course:hover {
                background: #fde68a;
                border-color: #d97706;
                transform: translateY(-1px);
            }

            .delete-coordinator,
            .delete-course {
                background: #fee2e2;
                color: #991b1b;
                border-color: #ef4444;
            }

            .delete-coordinator:hover,
            .delete-course:hover {
                background: #fecaca;
                border-color: #dc2626;
                transform: translateY(-1px);
            }
        `;
        document.head.appendChild(style);
    }

    function getToken() {
        return (
            sessionStorage.getItem(COORD_TOKEN_KEY) ||
            localStorage.getItem(COORD_TOKEN_KEY) ||
            ''
        );
    }

    function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, char => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        })[char]);
    }

    function setCourseMessage(text, isError = false) {
        if (!courseMessage) return;
        courseMessage.textContent = text || '';
        courseMessage.style.color = isError ? '#fca5a5' : '#86efac';
    }

    function buildCandidateUrls(endpoint) {
        const cleanBase = String(COORD_API || '').replace(/\/+$/, '');
        const cleanPath = String(endpoint || '').startsWith('/')
            ? String(endpoint)
            : `/${endpoint}`;

        const urls = [`${cleanBase}${cleanPath}`];

        if (cleanBase.endsWith('/api')) {
            const rootBase = cleanBase.slice(0, -4);
            urls.push(`${rootBase}${cleanPath}`);
        } else {
            urls.push(`${cleanBase}/api${cleanPath}`);
        }

        return Array.from(new Set(urls));
    }

    async function apiRequest(endpoint, options = {}) {
        const token = getToken();

        const headers = {
            ...(options.body instanceof FormData
                ? {}
                : { 'Content-Type': 'application/json' }),
            ...(options.headers || {})
        };

        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }

        const urls = buildCandidateUrls(endpoint);
        let lastResponse = null;
        let lastData = {};

        for (let i = 0; i < urls.length; i++) {
            const response = await fetch(urls[i], {
                ...options,
                headers
            });

            const data = await response.json().catch(() => ({}));
            lastResponse = response;
            lastData = data;

            if (response.status === 401) {
                alert('Your admin session has expired. Please log in again.');
                sessionStorage.removeItem(COORD_TOKEN_KEY);
                localStorage.removeItem(COORD_TOKEN_KEY);
                window.location.href = 'admin_login.html';
                throw new Error('Admin session expired.');
            }

            if (response.status !== 404 || i === urls.length - 1) {
                break;
            }
        }

        if (!lastResponse.ok || lastData.success === false) {
            throw new Error(lastData.message || `Request failed (${lastResponse.status}).`);
        }

        return lastData;
    }

    async function syncCoursesAcrossPages() {
        if (typeof window.adminLoadCoordinatorCourses === 'function') {
            try {
                await window.adminLoadCoordinatorCourses();
            } catch (_) {}
        }
        window.dispatchEvent(new CustomEvent('admincoursesupdated', {
            detail: { courses }
        }));
    }

    function renderPage() {
        if (!adminContent) return;
        addCoordinatorActionStyles();

        adminContent.innerHTML = `
            <div class="coordinator-toolbar">
                <input
                    type="search"
                    id="coordinatorSearch"
                    placeholder="Search coordinators..."
                    aria-label="Search coordinators"
                >

                <div class="coordinator-toolbar-actions">
                    <button type="button" id="openCourseModal">
                        Course Codes
                    </button>

                    <button type="button" id="openAddCoordinator">
                        + Add Coordinator
                    </button>
                </div>
            </div>

            <div class="coordinator-table-wrap">
                <table class="coordinator-table">
                    <thead>
                        <tr>
                            <th>No.</th>
                            <th>Full Name</th>
                            <th>Course</th>
                            <th>Course Code</th>
                            <th>Email</th>
                            <th>Contact</th>
                            <th>Username</th>
                            <th>Action</th>
                        </tr>
                    </thead>

                    <tbody id="coordinatorRows">
                        <tr>
                            <td colspan="8">Loading coordinators...</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        `;

        document.getElementById('openAddCoordinator')
            ?.addEventListener('click', openAddModal);

        document.getElementById('openCourseModal')
            ?.addEventListener('click', openCourseModal);

        document.getElementById('coordinatorSearch')
            ?.addEventListener('input', event => {
                drawRows(event.target.value);
            });
    }

    async function loadCoordinators() {
        const rows = document.getElementById('coordinatorRows');
        if (!rows) return;

        rows.innerHTML = `
            <tr>
                <td colspan="8">Loading coordinators...</td>
            </tr>
        `;

        try {
            const data = await apiRequest('/coordinators');
            coordinators = Array.isArray(data.coordinators) ? data.coordinators : [];
            drawRows(document.getElementById('coordinatorSearch')?.value || '');
        } catch (error) {
            rows.innerHTML = `
                <tr>
                    <td colspan="8">${escapeHTML(error.message)}</td>
                </tr>
            `;
        }
    }

    function drawRows(search = '') {
        const rows = document.getElementById('coordinatorRows');
        if (!rows) return;

        const keyword = search.trim().toLowerCase();

        const filtered = coordinators.filter(item => {
            return [
                item.name,
                item.course,
                item.code,
                item.email,
                item.contact,
                item.username
            ].some(value =>
                String(value || '').toLowerCase().includes(keyword)
            );
        });

        if (!filtered.length) {
            rows.innerHTML = `
                <tr>
                    <td colspan="8">No coordinators found.</td>
                </tr>
            `;
            return;
        }

        rows.innerHTML = filtered.map((item, index) => `
            <tr>
                <td>${index + 1}</td>
                <td>${escapeHTML(item.name)}</td>
                <td>${escapeHTML(item.course)}</td>
                <td>${escapeHTML(item.code)}</td>
                <td>${escapeHTML(item.email || '-')}</td>
                <td>${escapeHTML(item.contact || '-')}</td>
                <td>${escapeHTML(item.username)}</td>
                <td>
                    <div class="coordinator-actions">
                        <button
                            type="button"
                            class="edit-coordinator"
                            data-id="${escapeHTML(item._id)}"
                        >
                            Edit
                        </button>

                        <button
                            type="button"
                            class="delete-coordinator"
                            data-id="${escapeHTML(item._id)}"
                        >
                            Delete
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');

        rows.querySelectorAll('.edit-coordinator').forEach(button => {
            button.addEventListener('click', () => {
                openEditCoordinator(button.dataset.id);
            });
        });

        rows.querySelectorAll('.delete-coordinator').forEach(button => {
            button.addEventListener('click', () => {
                deleteCoordinator(button.dataset.id);
            });
        });
    }

    function openAddModal() {
        if (!coModal || !coForm) return;
        editingCoordinatorId = null;
        coForm.reset();

        const titleEl = document.getElementById('coTitle');
        if (titleEl) titleEl.textContent = 'Add Coordinator';

        const submitBtn = coForm.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.textContent = 'Save';

        const password = coForm.querySelector('[name="password"]');
        if (password) password.required = true;

        if (coMsg) coMsg.textContent = '';
        coModal.hidden = false;
    }

    function closeCoordinatorModal() {
        if (!coModal) return;
        coModal.hidden = true;
        editingCoordinatorId = null;
    }

    document.getElementById('coCancel')
        ?.addEventListener('click', closeCoordinatorModal);

    coModal?.addEventListener('click', event => {
        if (event.target === coModal) {
            closeCoordinatorModal();
        }
    });

    coForm?.addEventListener('submit', async event => {
        event.preventDefault();

        const formData = new FormData(coForm);
        const account = {
            name: String(formData.get('name') || '').trim(),
            email: String(formData.get('email') || '').trim(),
            contact: String(formData.get('contact') || '').trim(),
            code: String(formData.get('code') || '').trim(),
            username: String(formData.get('username') || '').trim(),
            password: String(formData.get('password') || '')
        };

        const submitButton = coForm.querySelector('[type="submit"]');
        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = 'Saving...';
        }
        if (coMsg) coMsg.textContent = '';

        try {
            await apiRequest('/coordinators', {
                method: 'POST',
                body: JSON.stringify(account)
            });

            if (coMsg) {
                coMsg.textContent = 'Coordinator added successfully.';
                coMsg.style.color = '#16a34a';
            }

            await loadCoordinators();
            setTimeout(closeCoordinatorModal, 700);
        } catch (error) {
            if (coMsg) {
                coMsg.textContent = error.message;
                coMsg.style.color = '#dc2626';
            }
        } finally {
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = 'Save';
            }
        }
    });

    function openEditCoordinator(id) {
        const item = coordinators.find(coordinator => coordinator._id === id);
        if (!item) {
            alert('Coordinator not found.');
            return;
        }

        editingCoordinatorId = id;

        let editModal = document.getElementById('editCoordinatorModal');

        if (!editModal) {
            editModal = document.createElement('div');
            editModal.id = 'editCoordinatorModal';
            editModal.className = 'modal';

            editModal.innerHTML = `
                <div class="modal-box profile-box"
                     role="dialog"
                     aria-modal="true"
                     aria-labelledby="editCoordinatorTitle">

                    <h2 id="editCoordinatorTitle">Edit Coordinator</h2>

                    <form id="editCoordinatorForm">
                        <div class="form-grid">
                            <label>
                                Full Name
                                <input type="text" name="name" required>
                            </label>

                            <label>
                                Email
                                <input type="email" name="email">
                            </label>

                            <label>
                                Contact Number
                                <input type="tel" name="contact">
                            </label>

                            <label>
                                Course Code
                                <input type="text" name="code" required>
                            </label>

                            <label>
                                Username
                                <input type="text" name="username" required>
                            </label>

                            <label class="wide">
                                New Password
                                <input
                                    type="password"
                                    name="password"
                                    minlength="8"
                                    placeholder="Leave blank to keep current password"
                                    autocomplete="new-password"
                                >
                            </label>
                        </div>

                        <p id="editCoordinatorMessage" class="form-msg"></p>

                        <div class="modal-actions">
                            <button type="button" id="cancelEditCoordinator">
                                Cancel
                            </button>

                            <button type="submit" id="saveEditCoordinator">
                                Save Changes
                            </button>
                        </div>
                    </form>
                </div>
            `;

            document.body.appendChild(editModal);

            editModal.addEventListener('click', event => {
                if (event.target === editModal) {
                    editModal.hidden = true;
                }
            });

            document.getElementById('cancelEditCoordinator')
                ?.addEventListener('click', () => {
                    editModal.hidden = true;
                });

            document.getElementById('editCoordinatorForm')
                ?.addEventListener('submit', saveCoordinatorChanges);
        }

        const editForm = document.getElementById('editCoordinatorForm');
        if (editForm) {
            editForm.elements.name.value = item.name || '';
            editForm.elements.email.value = item.email || '';
            editForm.elements.contact.value = item.contact || '';
            editForm.elements.code.value = item.code || '';
            editForm.elements.username.value = item.username || '';
            editForm.elements.password.value = '';
        }

        const msgEl = document.getElementById('editCoordinatorMessage');
        if (msgEl) msgEl.textContent = '';

        editModal.hidden = false;
    }

    async function saveCoordinatorChanges(event) {
        event.preventDefault();

        const editForm = event.currentTarget;
        const formData = new FormData(editForm);

        const account = {
            name: String(formData.get('name') || '').trim(),
            email: String(formData.get('email') || '').trim(),
            contact: String(formData.get('contact') || '').trim(),
            code: String(formData.get('code') || '').trim(),
            username: String(formData.get('username') || '').trim(),
            password: String(formData.get('password') || '')
        };

        const button = document.getElementById('saveEditCoordinator');
        const message = document.getElementById('editCoordinatorMessage');

        if (button) {
            button.disabled = true;
            button.textContent = 'Saving...';
        }
        if (message) message.textContent = '';

        try {
            await apiRequest(`/coordinators/${editingCoordinatorId}`, {
                method: 'PUT',
                body: JSON.stringify(account)
            });

            if (message) {
                message.textContent = 'Coordinator updated successfully.';
                message.style.color = '#16a34a';
            }

            await loadCoordinators();
            setTimeout(() => {
                const modalEl = document.getElementById('editCoordinatorModal');
                if (modalEl) modalEl.hidden = true;
            }, 700);
        } catch (error) {
            if (message) {
                message.textContent = error.message;
                message.style.color = '#dc2626';
            }
        } finally {
            if (button) {
                button.disabled = false;
                button.textContent = 'Save Changes';
            }
        }
    }

    async function deleteCoordinator(id) {
        const item = coordinators.find(coordinator => coordinator._id === id);
        if (!item) {
            alert('Coordinator not found.');
            return;
        }

        const confirmed = confirm(
            `Are you sure you want to delete ${item.name}'s coordinator account?`
        );
        if (!confirmed) return;

        try {
            await apiRequest(`/coordinators/${id}`, {
                method: 'DELETE'
            });
            alert('Coordinator deleted successfully.');
            await loadCoordinators();
        } catch (error) {
            alert(error.message);
        }
    }

    async function openCourseModal() {
        if (!courseModal) return;
        addCoordinatorActionStyles();
        resetCourseForm();
        if (courseSearchInput) courseSearchInput.value = '';
        courseModal.hidden = false;
        setCourseMessage('');
        await loadCourseCodes();
    }

    document.getElementById('courseClose')
        ?.addEventListener('click', () => {
            if (courseModal) courseModal.hidden = true;
        });

    courseModal?.addEventListener('click', event => {
        if (event.target === courseModal) {
            courseModal.hidden = true;
        }
    });

    courseSearchInput?.addEventListener('input', event => {
        drawCourseRows(event.target.value);
    });

    async function loadCourseCodes() {
        if (!courseRows) return;

        courseRows.innerHTML = `
            <tr>
                <td colspan="4">Loading course codes...</td>
            </tr>
        `;

        try {
            const data = await apiRequest('/course-codes');

            if (Array.isArray(data.courseCodes)) {
                courses = data.courseCodes;
            } else if (Array.isArray(data.courses)) {
                courses = data.courses;
            } else if (Array.isArray(data.data)) {
                courses = data.data;
            } else {
                courses = [];
            }

            drawCourseRows(courseSearchInput?.value || '');
        } catch (error) {
            courseRows.innerHTML = `
                <tr>
                    <td colspan="4">${escapeHTML(error.message)}</td>
                </tr>
            `;
        }
    }

    function drawCourseRows(search = '') {
        if (!courseRows) return;

        const terms = String(search || '').trim().toLowerCase().split(/\s+/).filter(Boolean);

        const entries = courses.map((item, originalIndex) => ({
            item,
            originalIndex,
            courseName: item.course || item.courseName || '',
            courseCode: item.code || item.courseCode || ''
        }));

        const filtered = entries.filter(entry => {
            if (!terms.length) return true;
            const hay = `${entry.courseName} ${entry.courseCode}`.toLowerCase();
            return terms.every(term => hay.includes(term));
        });

        if (!filtered.length) {
            courseRows.innerHTML = `
                <tr>
                    <td colspan="4">${courses.length ? 'No matching course codes found.' : 'No registered course codes.'}</td>
                </tr>
            `;
            return;
        }

        courseRows.innerHTML = filtered.map((entry, idx) => {
            const { item, originalIndex, courseName, courseCode } = entry;
            const rowId = item._id || item.id || '';

            return `
                <tr>
                    <td>${idx + 1}</td>
                    <td>${escapeHTML(courseName)}</td>
                    <td>${escapeHTML(courseCode)}</td>
                    <td>
                        <div class="course-row-actions">
                            <button
                                type="button"
                                class="edit-course"
                                data-id="${escapeHTML(rowId)}"
                                data-index="${originalIndex}"
                            >
                                Edit
                            </button>

                            <button
                                type="button"
                                class="delete-course"
                                data-id="${escapeHTML(rowId)}"
                                data-index="${originalIndex}"
                            >
                                Delete
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

        courseRows.querySelectorAll('.edit-course').forEach(button => {
            button.addEventListener('click', () => {
                editCourse(button.dataset.id, Number(button.dataset.index));
            });
        });

        courseRows.querySelectorAll('.delete-course').forEach(button => {
            button.addEventListener('click', () => {
                deleteCourse(button.dataset.id, Number(button.dataset.index));
            });
        });
    }

    courseForm?.addEventListener('submit', async event => {
        event.preventDefault();

        const courseInput = document.getElementById('courseNameInput');
        const codeInput = document.getElementById('courseCodeInput');
        const button = document.getElementById('saveCourseBtn');

        const course = String(courseInput?.value || '').trim();
        const code = String(codeInput?.value || '').trim();

        if (!course || !code) {
            setCourseMessage('Please enter both Course Name and Course Code.', true);
            return;
        }

        if (button) button.disabled = true;
        setCourseMessage('');

        try {
            const targetId = editingCourseId ||
                (editingCourseIndex != null ? (courses[editingCourseIndex]?._id || courses[editingCourseIndex]?.id) : null);

            const endpoint = targetId
                ? `/course-codes/${encodeURIComponent(targetId)}`
                : '/course-codes';
            const method = targetId ? 'PUT' : 'POST';

            const data = await apiRequest(endpoint, {
                method,
                body: JSON.stringify({ course, code, courseName: course, courseCode: code })
            });

            setCourseMessage(data.message || 'Course code saved successfully.', false);
            resetCourseForm();
            await loadCourseCodes();
            await syncCoursesAcrossPages();
        } catch (error) {
            setCourseMessage(error.message, true);
        } finally {
            if (button) button.disabled = false;
        }
    });

    function editCourse(id, index) {
        const item = (id
            ? courses.find(course => String(course._id || course.id) === String(id))
            : null) || courses[index];

        if (!item) {
            setCourseMessage('Course item not found.', true);
            return;
        }

        editingCourseId = item._id || item.id || null;
        editingCourseIndex = Number.isInteger(index) ? index : courses.indexOf(item);

        const nameInput = document.getElementById('courseNameInput');
        const codeInput = document.getElementById('courseCodeInput');
        const titleEl = document.getElementById('courseFormTitle');
        const saveBtn = document.getElementById('saveCourseBtn');
        const cancelBtn = document.getElementById('cancelEditBtn');

        if (nameInput) nameInput.value = item.course || item.courseName || '';
        if (codeInput) codeInput.value = item.code || item.courseCode || '';
        if (titleEl) titleEl.textContent = 'Edit Course Code';
        if (saveBtn) saveBtn.textContent = 'Save Changes';
        if (cancelBtn) cancelBtn.hidden = false;

        setCourseMessage(`Editing "${item.course || item.courseName || ''}". Update fields above and click Save Changes.`, false);
        courseForm?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        nameInput?.focus();
    }

    function resetCourseForm() {
        editingCourseId = null;
        editingCourseIndex = null;
        courseForm?.reset();

        const titleEl = document.getElementById('courseFormTitle');
        const saveBtn = document.getElementById('saveCourseBtn');
        const cancelBtn = document.getElementById('cancelEditBtn');

        if (titleEl) titleEl.textContent = 'Add Course Manually';
        if (saveBtn) saveBtn.textContent = '+ Add Course';
        if (cancelBtn) cancelBtn.hidden = true;
    }

    document.getElementById('cancelEditBtn')
        ?.addEventListener('click', resetCourseForm);

    async function deleteCourse(id, index) {
        const item = (id
            ? courses.find(course => String(course._id || course.id) === String(id))
            : null) || courses[index];
        if (!item) return;

        const targetId = item._id || item.id || id;
        const courseLabel = item.course || item.courseName || 'this course';
        const confirmed = confirm(
            `Delete ${courseLabel} and its course code?`
        );
        if (!confirmed) return;

        try {
            const data = await apiRequest(`/course-codes/${encodeURIComponent(targetId)}`, {
                method: 'DELETE'
            });

            if (String(editingCourseId) === String(targetId)) {
                resetCourseForm();
            }

            setCourseMessage(data.message || 'Course code deleted successfully.', false);
            await loadCourseCodes();
            await syncCoursesAcrossPages();
        } catch (error) {
            setCourseMessage(error.message, true);
        }
    }

    document.getElementById('excelForm')
        ?.addEventListener('submit', async event => {
            event.preventDefault();

            const fileInput = document.getElementById('excelFile');
            const uploadButton = document.getElementById('uploadBtn');

            if (!fileInput || !fileInput.files.length) {
                setCourseMessage('Please select an Excel file.', true);
                return;
            }

            const formData = new FormData();
            formData.append('file', fileInput.files[0]);

            if (uploadButton) {
                uploadButton.disabled = true;
                uploadButton.textContent = 'Uploading...';
            }
            setCourseMessage('');

            try {
                const data = await apiRequest('/course-codes/upload', {
                    method: 'POST',
                    body: formData
                });

                const totalImported =
                    data.total ?? ((data.added || 0) + (data.updated || 0));

                setCourseMessage(
                    `${data.message || 'Uploaded.'} Total imported: ${totalImported}`,
                    false
                );

                fileInput.value = '';
                await loadCourseCodes();
                await syncCoursesAcrossPages();
            } catch (error) {
                setCourseMessage(error.message, true);
            } finally {
                if (uploadButton) {
                    uploadButton.disabled = false;
                    uploadButton.textContent = 'Upload Excel';
                }
            }
        });

    async function initializePage() {
        if (!getToken()) {
            alert('Please log in as Admin first.');
            window.location.href = 'admin_login.html';
            return;
        }

        renderPage();
        await loadCoordinators();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initializePage);
    } else {
        initializePage();
    }
})();