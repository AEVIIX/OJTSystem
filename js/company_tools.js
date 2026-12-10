function companyToolsEsc(text) {
  return String(text == null ? '' : text).replace(/[&<>"']/g, ch =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function companyToolsHTML() {
  return `
    <section class="bulk-bar" aria-label="Choose companies">
      <div class="bulk-row">
        <label class="bulk-all"><input type="checkbox" id="selectAll"> Select all</label>
        <span class="bulk-count" id="bulkCount">0 selected</span>
        <button type="button" class="bulk-btn" id="bulkDisable" disabled>Disable selection</button>
        <button type="button" class="bulk-btn outline" id="bulkEnable" disabled>Enable selection</button>
      </div>
      <div class="bulk-row">
        <label class="bulk-date">Close on <input type="date" id="bulkDate"></label>
        <button type="button" class="bulk-btn outline" id="bulkWeek">In 1 week</button>
        <button type="button" class="bulk-btn" id="bulkSetDeadline" disabled>Set deadline</button>
        <button type="button" class="bulk-btn outline" id="bulkClearDeadline" disabled>Remove deadline</button>
      </div>
      <p class="msg" id="bulkMsg" role="status"></p>
    </section>`;
}

function companyPickHTML(c, isChosen) {
  const id = String(c._id || c.id || '');
  return `<input type="checkbox" class="pick-box" data-pick="${companyToolsEsc(id)}" aria-label="Select ${companyToolsEsc(c.name)}"${isChosen ? ' checked' : ''}>`;
}

function companyToolsEndOfDay(dateText) {
  if (typeof endOfDay === 'function') return endOfDay(dateText);
  const p = String(dateText).split('-').map(Number);
  return new Date(p[0], (p[1] || 1) - 1, p[2] || 1, 23, 59, 59, 999).getTime();
}

function companyToolsTodayPlus(days) {
  if (typeof todayPlus === 'function') return todayPlus(days);
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function companyToolsIsClosed(c) {
  if (typeof companyIsClosed === 'function') return companyIsClosed(c);
  return !!(c && (c.closed || (c.closesAt && Date.now() > companyToolsEndOfDay(c.closesAt))));
}

function companyToolsStateText(c) {
  if (typeof companyStateText === 'function') return companyStateText(c);
  if (!c) return 'Open';
  if (c.closed) return 'Closed (disabled)';
  if (c.closesAt) {
    if (Date.now() > companyToolsEndOfDay(c.closesAt)) return 'Closed (deadline passed)';
    return 'Open until ' + c.closesAt;
  }
  return 'Open';
}

function companyStateHTML(c) {
  return `<p class="state${companyToolsIsClosed(c) ? ' closed' : ''}">${companyToolsEsc(companyToolsStateText(c))}</p>`;
}

function companyToolsResolveTokenAndBase() {
  const session = typeof getSession === 'function' ? getSession() : null;
  const isAdmin = document.body?.dataset?.role === 'admin' || session?.role === 'admin';
  const apiBase = window.OJT_API_BASE || (isAdmin && typeof ADMIN_API === 'string' ? ADMIN_API.replace(/\/api$/, '') : 'https://ojtsystem-backend.vercel.app');
  const token = isAdmin
    ? (typeof adminGetToken === 'function' ? adminGetToken() : (sessionStorage.getItem('ojt_admin_token') || session?.token || ''))
    : (session?.token || '');

  return { isAdmin, apiBase, token };
}

async function companyToolsApplyAsync(action, ids, dateText, items = []) {
  const { isAdmin, apiBase, token } = companyToolsResolveTokenAndBase();
  const byId = new Map(items.map(c => [String(c._id || c.id || ''), c]));
  const picked = ids.map(id => byId.get(id)).filter(Boolean);

  if (token) {
    const endpointPrefix = isAdmin ? '/api/admin/companies/' : '/api/coordinator/companies/';

    for (const id of ids) {
      const current = byId.get(id) || {};
      const patch = {};

      if (action === 'disable') {
        patch.closed = true;
      } else if (action === 'enable') {
        patch.closed = false;
        if (current.closesAt && Date.now() > companyToolsEndOfDay(current.closesAt)) {
          patch.closesAt = '';
        }
      } else if (action === 'deadline') {
        patch.closesAt = dateText;
        patch.closed = false;
      } else if (action === 'clear') {
        patch.closesAt = '';
      }

      const res = await fetch(apiBase + endpointPrefix + encodeURIComponent(id), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token
        },
        body: JSON.stringify(patch)
      });

      const data = await res.json();
      if (!res.ok || data.success === false) {
        throw new Error(data.message || 'Unable to update company status.');
      }
    }
  } else if (typeof loadCompanies === 'function' && typeof saveCompanies === 'function') {
    const all = loadCompanies();
    all.filter(c => ids.includes(String(c._id || c.id || ''))).forEach(c => {
      if (action === 'disable') c.closed = true;
      if (action === 'enable') {
        c.closed = false;
        if (c.closesAt && Date.now() > companyToolsEndOfDay(c.closesAt)) delete c.closesAt;
      }
      if (action === 'deadline') { c.closesAt = dateText; c.closed = false; }
      if (action === 'clear') delete c.closesAt;
    });
    saveCompanies(all);
  }

  const n = picked.length || ids.length;
  const what = n + (n === 1 ? ' company' : ' companies');
  if (action === 'disable') return 'Selection is disabled for ' + what + '.';
  if (action === 'enable') return 'Selection is enabled for ' + what + '.';
  if (action === 'deadline') return what + (n === 1 ? ' closes' : ' close') + ' after ' + dateText + '.';
  return 'The deadline was removed for ' + what + '.';
}

function companyToolsWire(root, getShown, onChange) {
  const chosen = new Set();
  const el = id => document.getElementById(id);

  function currentShown() {
    const list = typeof getShown === 'function' ? getShown() : [];
    return Array.isArray(list) ? list : [];
  }

  function refresh() {
    const shownList = currentShown();
    const exist = new Set(shownList.map(c => String(c._id || c.id || '')));
    chosen.forEach(id => { if (!exist.has(id)) chosen.delete(id); });
    if (!el('bulkCount')) return;

    const shownIds = shownList.map(c => String(c._id || c.id || ''));
    const n = chosen.size;
    el('bulkCount').textContent = n + ' selected';
    ['bulkDisable', 'bulkEnable', 'bulkClearDeadline'].forEach(id => {
      if (el(id)) el(id).disabled = n === 0;
    });
    if (el('bulkSetDeadline')) {
      el('bulkSetDeadline').disabled = n === 0 || !el('bulkDate')?.value;
    }
    const all = shownIds.length > 0 && shownIds.every(id => chosen.has(id));
    if (el('selectAll')) {
      el('selectAll').checked = all;
      el('selectAll').indeterminate = !all && shownIds.some(id => chosen.has(id));
    }
  }

  root.addEventListener('change', e => {
    const pick = e.target.closest('[data-pick]');
    if (pick) {
      if (e.target.checked) chosen.add(pick.dataset.pick);
      else chosen.delete(pick.dataset.pick);
      const card = e.target.closest('.card');
      if (card) card.classList.toggle('picked', e.target.checked);
      return refresh();
    }
    if (e.target.closest('#selectAll')) {
      currentShown().forEach(c => {
        const id = String(c._id || c.id || '');
        if (!id) return;
        if (e.target.checked) chosen.add(id);
        else chosen.delete(id);
      });
      if (typeof onChange === 'function') onChange();
      return refresh();
    }
    if (e.target.closest('#bulkDate')) refresh();
  });

  root.addEventListener('input', e => {
    if (e.target.closest('#bulkDate')) refresh();
  });

  root.addEventListener('click', async e => {
    const names = ['bulkDisable', 'bulkEnable', 'bulkWeek', 'bulkSetDeadline', 'bulkClearDeadline'];
    const id = names.find(x => e.target.closest('#' + x));
    if (!id) return;
    const say = text => {
      const m = el('bulkMsg');
      if (m) m.textContent = text;
    };

    if (id === 'bulkWeek') {
      if (el('bulkDate')) el('bulkDate').value = companyToolsTodayPlus(7);
      return refresh();
    }

    const ids = [...chosen];
    if (!ids.length) return say('Tick at least one company first.');
    const action = {
      bulkDisable: 'disable',
      bulkEnable: 'enable',
      bulkSetDeadline: 'deadline',
      bulkClearDeadline: 'clear'
    }[id];
    const date = el('bulkDate')?.value || '';
    if (action === 'deadline') {
      if (!date) return say('Pick a date first.');
      if (date < companyToolsTodayPlus(0)) return say('The date cannot be in the past.');
    }

    try {
      const text = await companyToolsApplyAsync(action, ids, date, currentShown());
      chosen.clear();
      if (typeof onChange === 'function') await onChange();
      refresh();
      say(text);
    } catch (error) {
      say(error.message || 'Unable to apply changes.');
    }
  });

  return {
    refresh,
    isChosen: id => chosen.has(String(id)),
    clear: () => chosen.clear()
  };
}