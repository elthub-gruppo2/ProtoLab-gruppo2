let currentProtoId = null;
let prototypes = [];
let currentRole = null;
let dialogResolve = null;

function showDialog(title, message, options = {}) {
    return new Promise(resolve => {
        dialogResolve = resolve;
        document.getElementById('dialogTitle').textContent = title;
        document.getElementById('dialogMessage').textContent = message;

        const iconEl = document.getElementById('dialogIcon');
        if (options.icon === 'warning') {
            iconEl.innerHTML = '&#9888;';
            iconEl.className = 'dialog-icon icon-warning';
        } else if (options.icon === 'error') {
            iconEl.innerHTML = '&#10007;';
            iconEl.className = 'dialog-icon icon-error';
        } else if (options.icon === 'success') {
            iconEl.innerHTML = '&#10003;';
            iconEl.className = 'dialog-icon icon-success';
        } else if (options.icon === 'question') {
            iconEl.innerHTML = '?';
            iconEl.className = 'dialog-icon icon-question';
        } else {
            iconEl.innerHTML = '';
            iconEl.className = 'dialog-icon';
        }

        const detailsEl = document.getElementById('dialogDetails');
        if (options.details && options.details.length > 0) {
            detailsEl.innerHTML = '<ul>' + options.details.map(d => `<li>${esc(d)}</li>`).join('') + '</ul>';
            detailsEl.style.display = 'block';
        } else {
            detailsEl.style.display = 'none';
        }

        const footer = document.getElementById('dialogFooter');
        if (options.type === 'confirm') {
            footer.innerHTML = `
                <button class="btn btn-outline" onclick="closeDialog(false)">Annulla</button>
                <button class="btn ${options.confirmClass || 'btn-primary'}" onclick="closeDialog(true)">${options.confirmText || 'Conferma'}</button>
            `;
        } else {
            footer.innerHTML = `<button class="btn btn-primary" onclick="closeDialog(true)">OK</button>`;
        }

        document.getElementById('dialogModal').classList.add('active');
    });
}

function closeDialog(result) {
    document.getElementById('dialogModal').classList.remove('active');
    if (dialogResolve) {
        dialogResolve(result);
        dialogResolve = null;
    }
}

function loginAs(role) {
    currentRole = role;
    sessionStorage.setItem('protolab_role', role);
    document.getElementById('loginView').style.display = 'none';
    document.getElementById('appView').style.display = 'block';
    applyRole();
    loadPrototypes();
}

function logout() {
    currentRole = null;
    sessionStorage.removeItem('protolab_role');
    document.getElementById('appView').style.display = 'none';
    document.getElementById('loginView').style.display = 'flex';
    document.getElementById('listView').classList.remove('hidden');
    document.getElementById('detailView').classList.remove('active');
}

function applyRole() {
    const isEngineer = currentRole === 'engineer';
    document.querySelectorAll('.engineer-only').forEach(el => {
        el.style.display = isEngineer ? '' : 'none';
    });
    const roleLabel = document.getElementById('roleLabel');
    if (currentRole === 'engineer') {
        roleLabel.textContent = 'Engineer';
        roleLabel.className = 'role-badge role-engineer';
    } else {
        roleLabel.textContent = 'Coordinator';
        roleLabel.className = 'role-badge role-coordinator';
    }
}

async function api(url, method = 'GET', data = null) {
    const opts = {
        method,
        headers: { 'Content-Type': 'application/json' }
    };
    if (data) opts.body = JSON.stringify(data);
    const res = await fetch(url, opts);
    return { status: res.status, data: await res.json() };
}

async function loadPrototypes() {
    const res = await api('/api/prototypes');
    prototypes = res.data;
    renderPrototypes();
}

function renderPrototypes() {
    const body = document.getElementById('protoBody');
    const table = document.getElementById('protoTable');
    const empty = document.getElementById('emptyState');
    const isEngineer = currentRole === 'engineer';

    if (prototypes.length === 0) {
        table.style.display = 'none';
        empty.style.display = 'block';
        return;
    }

    table.style.display = 'table';
    empty.style.display = 'none';

    body.innerHTML = prototypes.map(p => {
        const tests = p.tests || [];
        const total = tests.length;
        const passed = tests.filter(t => t.result === 'PASS').length;
        const pct = total > 0 ? Math.round(passed / total * 100) : 0;
        const barClass = pct >= 80 ? 'high' : pct >= 40 ? 'mid' : 'low';

        const actionsHtml = isEngineer ? `
            <td>
                <div class="proto-actions" onclick="event.stopPropagation()">
                    <button class="btn btn-outline btn-sm" onclick="openEditModal('${p.id}')">Modifica</button>
                    <button class="btn btn-danger btn-sm" onclick="deletePrototype('${p.id}')">Elimina</button>
                    ${p.status !== 'READY' ? `<button class="btn btn-success btn-sm" onclick="advancePrototype('${p.id}')">Avanzamento</button>` : ''}
                </div>
            </td>` : '';

        return `<tr class="clickable" onclick="showDetail('${p.id}')">
            <td><strong>${esc(p.id)}</strong></td>
            <td>${esc(p.name)}</td>
            <td><span class="area-label">${esc(p.area)}</span></td>
            <td>${esc(p.owner)}</td>
            <td>${p.target_date}</td>
            <td><span class="badge badge-${p.status.toLowerCase()}">${p.status}</span></td>
            <td>
                <div style="display:flex;align-items:center;gap:8px">
                    <span style="font-weight:600;min-width:36px">${pct}%</span>
                    <div class="readiness-bar" style="flex:1;min-width:60px">
                        <div class="readiness-fill ${barClass}" style="width:${pct}%"></div>
                    </div>
                </div>
            </td>
            ${actionsHtml}
        </tr>`;
    }).join('');
}

function esc(str) {
    const d = document.createElement('div');
    d.textContent = str || '';
    return d.innerHTML;
}

function openCreateModal() {
    document.getElementById('protoEditMode').value = 'create';
    document.getElementById('protoModalTitle').textContent = 'Nuovo Prototipo';
    document.getElementById('protoId').value = '';
    document.getElementById('protoId').disabled = false;
    document.getElementById('protoName').value = '';
    document.getElementById('protoArea').value = 'Space';
    document.getElementById('protoOwner').value = '';
    document.getElementById('protoDate').value = '';
    document.getElementById('protoStatus').value = 'DESIGN';
    document.getElementById('statusGroup').style.display = 'none';
    clearFormErrors();
    document.getElementById('protoModal').classList.add('active');
}

function openEditModal(id) {
    const p = prototypes.find(x => x.id === id);
    if (!p) return;
    document.getElementById('protoEditMode').value = 'edit';
    document.getElementById('protoModalTitle').textContent = 'Modifica Prototipo';
    document.getElementById('protoId').value = p.id;
    document.getElementById('protoId').disabled = true;
    document.getElementById('protoName').value = p.name;
    document.getElementById('protoArea').value = p.area;
    document.getElementById('protoOwner').value = p.owner;
    document.getElementById('protoDate').value = p.target_date;
    document.getElementById('protoStatus').value = p.status;
    document.getElementById('statusGroup').style.display = 'none';
    clearFormErrors();
    document.getElementById('protoModal').classList.add('active');
}

function validateProtoForm(data, mode) {
    const errors = [];
    clearFormErrors();

    if (mode === 'create' && !data.id) {
        errors.push('Campo "ID" obbligatorio');
        document.getElementById('protoId').classList.add('input-error');
    }

    if (!data.name) {
        errors.push('Campo "Nome" obbligatorio');
        document.getElementById('protoName').classList.add('input-error');
    } else if (data.name.length < 3) {
        errors.push('Il nome deve avere almeno 3 caratteri');
        document.getElementById('protoName').classList.add('input-error');
    }

    if (!data.owner) {
        errors.push('Campo "Owner" obbligatorio');
        document.getElementById('protoOwner').classList.add('input-error');
    } else if (data.owner.length < 2) {
        errors.push("L'owner deve avere almeno 2 caratteri");
        document.getElementById('protoOwner').classList.add('input-error');
    }

    if (!data.targetDate) {
        errors.push('Campo "Data Target" obbligatorio');
        document.getElementById('protoDate').classList.add('input-error');
    } else {
        const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
        if (!dateRegex.test(data.targetDate)) {
            errors.push('La data deve essere nel formato YYYY-MM-DD');
            document.getElementById('protoDate').classList.add('input-error');
        } else {
            const parsed = new Date(data.targetDate + 'T00:00:00');
            if (isNaN(parsed.getTime())) {
                errors.push('Data non valida');
                document.getElementById('protoDate').classList.add('input-error');
            } else {
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                if (parsed < today) {
                    errors.push('La data target non può essere nel passato');
                    document.getElementById('protoDate').classList.add('input-error');
                }
            }
        }
    }

    return errors;
}

function clearFormErrors() {
    const errDiv = document.getElementById('protoErrors');
    errDiv.style.display = 'none';
    errDiv.innerHTML = '';
    document.querySelectorAll('#protoModal .input-error').forEach(el => el.classList.remove('input-error'));
}

function showFormErrors(errors) {
    const errDiv = document.getElementById('protoErrors');
    errDiv.innerHTML = '<ul>' + errors.map(e => `<li>${esc(e)}</li>`).join('') + '</ul>';
    errDiv.style.display = 'block';
}

async function savePrototype() {
    const mode = document.getElementById('protoEditMode').value;
    const data = {
        id: document.getElementById('protoId').value.trim(),
        name: document.getElementById('protoName').value.trim(),
        area: document.getElementById('protoArea').value,
        owner: document.getElementById('protoOwner').value.trim(),
        targetDate: document.getElementById('protoDate').value,
        status: document.getElementById('protoStatus').value
    };

    const errors = validateProtoForm(data, mode);
    if (errors.length > 0) {
        showFormErrors(errors);
        return;
    }

    let res;
    if (mode === 'create') {
        res = await api('/api/prototypes', 'POST', data);
    } else {
        res = await api(`/api/prototypes/${data.id}`, 'PUT', data);
    }

    if (res.status >= 400) {
        const serverErrors = res.data.errors || [res.data.error || 'Errore'];
        showFormErrors(serverErrors);
        return;
    }

    closeModal('protoModal');
    await loadPrototypes();
}

async function advancePrototype(id) {
    const p = prototypes.find(x => x.id === id);
    if (!p) return;

    if (p.status === 'TEST') {
        const tests = p.tests || [];
        const notRun = tests.filter(t => t.result === 'NOT_RUN');

        if (notRun.length > 0) {
            openExecTestModal(id, notRun[0], tests);
            return;
        }
    }

    const statusLabels = { 'DESIGN': 'Build', 'BUILD': 'Test', 'TEST': 'Ready' };
    const nextLabel = statusLabels[p.status];

    const confirmed = await showDialog(
        'Avanzamento Stato',
        `Vuoi avanzare "${p.name}" allo stato ${nextLabel}?`,
        { type: 'confirm', icon: 'question', confirmText: 'Avanza', confirmClass: 'btn-success' }
    );
    if (!confirmed) return;

    const res = await api(`/api/prototypes/${id}/advance`, 'POST');
    if (res.status >= 400) {
        await showDialog(
            'Avanzamento non consentito',
            res.data.error || 'Errore',
            { icon: 'error', details: res.data.gate_reasons || [] }
        );
        return;
    }

    await showDialog(
        'Stato aggiornato',
        res.data.message,
        { icon: 'success' }
    );
    await loadPrototypes();
    if (currentProtoId === id) {
        await loadDetail();
    }
}

function openExecTestModal(protoId, test, allTests) {
    const total = allTests.length;
    const passed = allTests.filter(t => t.result === 'PASS').length;
    const notRunCount = allTests.filter(t => t.result === 'NOT_RUN').length;
    const pct = total > 0 ? Math.round(passed / total * 100) : 0;
    const barClass = pct >= 80 ? 'high' : pct >= 40 ? 'mid' : 'low';

    const typeLabels = { 'FUNCTIONAL': 'Funzionale', 'ENVIRONMENTAL': 'Ambientale', 'INTEGRATION': 'Integrazione' };

    document.getElementById('execTestInfo').innerHTML = `
        <div class="exec-test-label">Prossimo test da eseguire</div>
        <div class="exec-test-title">${esc(test.title)}</div>
        <div class="exec-test-meta">
            <span><strong>ID:</strong> ${esc(test.id)}</span>
            <span><strong>Tipo:</strong> <span class="badge badge-${test.type.toLowerCase()}">${typeLabels[test.type] || test.type}</span></span>
        </div>
    `;

    document.getElementById('execReadinessBar').innerHTML = `
        <div class="exec-readiness-label">
            <span>Readiness attuale</span>
            <span>${pct}%</span>
        </div>
        <div class="readiness-bar">
            <div class="readiness-fill ${barClass}" style="width:${pct}%"></div>
        </div>
        <div class="exec-remaining">${notRunCount} test ancora da eseguire su ${total} totali</div>
    `;

    document.getElementById('execTestId').value = test.id;
    document.getElementById('execProtoId').value = protoId;
    document.getElementById('execResult').value = '';
    document.getElementById('execSaveBtn').disabled = true;
    document.getElementById('execBtnPass').classList.remove('selected');
    document.getElementById('execBtnFail').classList.remove('selected');
    document.getElementById('execTestModal').classList.add('active');
}

function selectExecResult(result) {
    document.getElementById('execResult').value = result;
    document.getElementById('execSaveBtn').disabled = false;
    document.getElementById('execBtnPass').classList.toggle('selected', result === 'PASS');
    document.getElementById('execBtnFail').classList.toggle('selected', result === 'FAIL');
}

async function saveExecTest() {
    const testId = document.getElementById('execTestId').value;
    const protoId = document.getElementById('execProtoId').value;
    const result = document.getElementById('execResult').value;
    if (!result) return;

    const proto = prototypes.find(p => p.id === protoId);
    const test = proto?.tests?.find(t => t.id === testId);
    if (!test) return;

    const res = await api(`/api/prototypes/${protoId}/tests/${testId}`, 'PUT', {
        title: test.title,
        type: test.type,
        result: result
    });

    if (res.status >= 400) {
        await showDialog('Errore', res.data.error || 'Errore', { icon: 'error' });
        return;
    }

    closeModal('execTestModal');
    await loadPrototypes();
    if (currentProtoId === protoId) {
        await loadDetail();
    }
}

async function deletePrototype(id) {
    const p = prototypes.find(x => x.id === id);
    const confirmed = await showDialog(
        'Elimina Prototipo',
        `Sei sicuro di voler eliminare il prototipo "${p ? p.name : id}"? Questa azione è irreversibile.`,
        { type: 'confirm', icon: 'warning', confirmText: 'Elimina', confirmClass: 'btn-danger' }
    );
    if (!confirmed) return;
    await api(`/api/prototypes/${id}`, 'DELETE');
    await loadPrototypes();
}

async function showDetail(id) {
    currentProtoId = id;
    document.getElementById('listView').classList.add('hidden');
    document.getElementById('detailView').classList.add('active');
    await loadPrototypes();
    await loadDetail();
}

function showList() {
    currentProtoId = null;
    document.getElementById('listView').classList.remove('hidden');
    document.getElementById('detailView').classList.remove('active');
    loadPrototypes();
}

async function loadDetail() {
    const proto = prototypes.find(p => p.id === currentProtoId);
    if (!proto) return showList();

    document.getElementById('detailHeader').innerHTML = `
        <div style="display:flex;align-items:center;gap:16px;margin-bottom:16px">
            <h2>${esc(proto.name)}</h2>
            <span class="badge badge-${proto.status.toLowerCase()}">${proto.status}</span>
        </div>
        <p style="color:var(--gray-500);margin-bottom:16px">
            <strong>ID:</strong> ${esc(proto.id)} &nbsp;|&nbsp;
            <strong>Area:</strong> ${esc(proto.area)} &nbsp;|&nbsp;
            <strong>Owner:</strong> ${esc(proto.owner)} &nbsp;|&nbsp;
            <strong>Data Target:</strong> ${proto.target_date}
        </p>
    `;

    const rRes = await api(`/api/prototypes/${currentProtoId}/readiness`);
    const r = rRes.data;

    const barClass = r.readiness_percent >= 80 ? 'high' : r.readiness_percent >= 40 ? 'mid' : 'low';
    const gateClass = r.gate_passed ? 'gate-passed' : r.total_tests === 0 ? 'gate-none' : 'gate-failed';

    document.getElementById('gateStatus').innerHTML = `
        <div class="gate-status ${gateClass}">
            ${r.gate_passed ? '&#10003;' : r.total_tests === 0 ? '&#9888;' : '&#10007;'} Gate: ${esc(r.gate_message)}
        </div>
    `;

    document.getElementById('statsRow').innerHTML = `
        <div class="stat-card">
            <div class="stat-value">${r.readiness_percent}%</div>
            <div class="stat-label">Readiness</div>
            <div class="readiness-bar" style="margin-top:8px">
                <div class="readiness-fill ${barClass}" style="width:${r.readiness_percent}%"></div>
            </div>
        </div>
        <div class="stat-card">
            <div class="stat-value">${r.total_tests}</div>
            <div class="stat-label">Test Totali</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" style="color:var(--success)">${r.passed}</div>
            <div class="stat-label">Superati</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" style="color:var(--danger)">${r.failed}</div>
            <div class="stat-label">Falliti</div>
        </div>
        <div class="stat-card">
            <div class="stat-value" style="color:var(--gray-500)">${r.not_run}</div>
            <div class="stat-label">Non Eseguiti</div>
        </div>
    `;

    renderTests(proto.tests || []);
}

function renderTests(tests) {
    const table = document.getElementById('testsTable');
    const empty = document.getElementById('emptyTests');
    const body = document.getElementById('testsBody');
    const isEngineer = currentRole === 'engineer';

    if (tests.length === 0) {
        table.style.display = 'none';
        empty.style.display = 'block';
        return;
    }

    table.style.display = 'table';
    empty.style.display = 'none';

    body.innerHTML = tests.map(t => {
        const actionsHtml = isEngineer ? `
            <td>
                <div class="proto-actions">
                    <button class="btn btn-outline btn-sm" onclick="openEditTest('${t.id}')">Modifica</button>
                    <button class="btn btn-danger btn-sm" onclick="deleteTest('${t.id}')">Elimina</button>
                </div>
            </td>` : '';

        return `<tr>
            <td><strong>${esc(t.id)}</strong></td>
            <td>${esc(t.title)}</td>
            <td><span class="badge badge-${t.type.toLowerCase()}">${t.type}</span></td>
            <td><span class="badge badge-${t.result.toLowerCase()}">${resultLabel(t.result)}</span></td>
            ${actionsHtml}
        </tr>`;
    }).join('');
}

function resultLabel(r) {
    const labels = { 'NOT_RUN': 'Non Eseguito', 'PASS': 'Superato', 'FAIL': 'Fallito' };
    return labels[r] || r;
}

function openTestModal() {
    document.getElementById('testEditMode').value = 'create';
    document.getElementById('testModalTitle').textContent = 'Nuovo Test Case';
    document.getElementById('testId').value = '';
    document.getElementById('testId').disabled = false;
    document.getElementById('testTitle').value = '';
    document.getElementById('testType').value = 'FUNCTIONAL';
    document.getElementById('testResult').value = 'NOT_RUN';
    document.getElementById('testModal').classList.add('active');
}

function openEditTest(testId) {
    const proto = prototypes.find(p => p.id === currentProtoId);
    const t = proto?.tests?.find(x => x.id === testId);
    if (!t) return;
    document.getElementById('testEditMode').value = 'edit';
    document.getElementById('testModalTitle').textContent = 'Modifica Test Case';
    document.getElementById('testId').value = t.id;
    document.getElementById('testId').disabled = true;
    document.getElementById('testTitle').value = t.title;
    document.getElementById('testType').value = t.type;
    document.getElementById('testResult').value = t.result;
    document.getElementById('testModal').classList.add('active');
}

async function saveTest() {
    const mode = document.getElementById('testEditMode').value;
    const data = {
        id: document.getElementById('testId').value.trim(),
        title: document.getElementById('testTitle').value.trim(),
        type: document.getElementById('testType').value,
        result: document.getElementById('testResult').value
    };

    if (!data.id || !data.title) {
        await showDialog('Errore', 'Compila tutti i campi obbligatori', { icon: 'error' });
        return;
    }

    let res;
    if (mode === 'create') {
        res = await api(`/api/prototypes/${currentProtoId}/tests`, 'POST', data);
    } else {
        res = await api(`/api/prototypes/${currentProtoId}/tests/${data.id}`, 'PUT', data);
    }

    if (res.status >= 400) {
        await showDialog('Errore', res.data.error || 'Errore', { icon: 'error' });
        return;
    }

    closeModal('testModal');
    await loadPrototypes();
    await loadDetail();
}

async function deleteTest(testId) {
    const confirmed = await showDialog(
        'Elimina Test Case',
        `Sei sicuro di voler eliminare il test case "${testId}"?`,
        { type: 'confirm', icon: 'warning', confirmText: 'Elimina', confirmClass: 'btn-danger' }
    );
    if (!confirmed) return;
    await api(`/api/prototypes/${currentProtoId}/tests/${testId}`, 'DELETE');
    await loadPrototypes();
    await loadDetail();
}

function closeModal(id) {
    document.getElementById(id).classList.remove('active');
}

document.addEventListener('DOMContentLoaded', () => {
    const savedRole = sessionStorage.getItem('protolab_role');
    if (savedRole) {
        loginAs(savedRole);
    }
});
