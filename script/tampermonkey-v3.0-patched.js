// ==UserScript==
// @name         UHC Direct Medical Reimbursement Automation Pro
// @namespace    http://tampermonkey.net/
// @version      3.0
// @description  Advanced automation for UHC Direct Medical Reimbursement forms with a deterministic state machine.
// @author       BMad-Method Architect
// @match        https://memberforms.uhc.com/DirectMedicalReimbursement.html*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addStyle
// ==/UserScript==

(function () {
    'use strict';

    // ============================================
    // V2.0 DATA & CONFIGURATION (Used by UI & passed to State Machine)
    // ============================================

    const CONFIG = {
        SUBSCRIBER: { memberId: '986614728', dateOfBirth: '06/20/1984', groupNumber: '0934063' },
        PROVIDER: { tin: '355444379', providerType: 'Individual Provider', lastName: 'Berger', firstName: 'Allen', npi: '1700226263', address1: '5655 Lindero Canyon Rd', address2: 'Bldg. 500, Suite 517', city: 'Westlake Village', state: 'CA', zipCode: '91362' },
        DEFAULTS: { patientType: 'Subscriber', otherInsurance: 'No', foreignCountry: 'No', submissionType: 'Mental Health', serviceLocation: 'Telehealth' },
        CPT_CODES: { '90834': { description: 'Individual Psychotherapy', diagnosisCode: 'F4323', units: 1, charge: 150.00 }, '90847': { description: 'Family Psychotherapy', diagnosisCode: 'F4323', units: 1, charge: 150.00 } }
    };

    let sessionsData = [];
    let currentBatch = {};

    // ============================================
    // V3.0 CORE LOGIC: DETERMINISTIC & SAFE MODULES
    // ============================================

    // --- Utility ---
    const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    // --- MODULE: src/audit.js ---
    const PHI_KEYS_TO_MASK = ['memberid', 'subscriberid', 'npi', 'ssn', 'tin', 'taxid'];
    const DATE_REGEX = /\b\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\b/g;
    const MASK = '*********';

    function sanitize(key, value) {
        const keyStr = String(key).toLowerCase();
        if (typeof value === 'string' && DATE_REGEX.test(value)) { return MASK; }
        if (PHI_KEYS_TO_MASK.includes(keyStr)) { return MASK; }
        return value;
    }

    function logAudit(message, data = {}, level = 'info') {
        let logMessage = message;
        if (data && Object.keys(data).length > 0) {
            const sanitizedData = Object.entries(data).map(([key, value]) => `${key}: ${sanitize(key, value)}`).join(', ');
            logMessage += ` | { ${sanitizedData} }`;
        }
        console[level](`[BMAD-AUDIT] ${logMessage}`);
        const statusLog = document.getElementById('uhc-status-log');
        if (statusLog) {
            const timestamp = new Date().toLocaleTimeString();
            const entry = document.createElement('div');
            entry.className = `status-${level}`;
            entry.textContent = `[${timestamp}] ${message}`; // Only show the core message in the UI for brevity
            if (statusLog.firstChild?.textContent.includes('Awaiting instructions...')) {
                statusLog.innerHTML = '';
            }
            statusLog.insertBefore(entry, statusLog.firstChild);
        }
    }

    // --- MODULE: src/selectors.js ---
    const SELECTORS = {
        nextButton: { label: ["Next", "Continue"] }, addServiceItemButton: { label: ["Add a Service Item"] }, providerSearchButton: { label: ["Search", "Find Provider"] }, yesRadio: { label: ["Yes"] },
        memberId: { label: ["Member ID", "Subscriber ID"], aria: ["member id", "subscriber id"] }, dateOfBirth: { label: ["Subscriber's date of birth", "Date of Birth"], placeholder: ["MM/DD/YYYY", "mm/dd/yyyy"] }, groupNumber: { label: ["Group Number"], aria: ["group number"] },
        providerLastName: { label: ["Last name"], aria: ["last name"] }, providerFirstName: { label: ["First name"], aria: ["first name"] }, providerTin: { label: ["Provider Tax Identification Number (TIN)", "Tax Identification Number (TIN)", "Tax ID"], aria: ["tax id", "tin"] }, providerNpi: { label: ["National Provider Identification (NPI)"], aria: ["npi"] }, providerAddress1: { label: ["Address 1", "Address line 1"], aria: ["address 1"] }, providerCity: { label: ["City"], aria: ["city"] }, providerState: { label: ["State"], aria: ["state"] }, providerZip: { label: ["ZIP", "ZIP code"], aria: ["zip", "zip code", "postal"] },
        diagnosisCode: { label: ["Diagnosis code(s) (ICD 10)"], placeholder: ["ICD 10"] }, procedureCode: { label: ["Procedure code (CPT/HCPCS code)"], placeholder: ["CPT/HCPCS"] }, units: { label: ["Units / quantity"], aria: ["units", "quantity"] }, dateOfService: { label: ["Date of service"], placeholder: ["MM/DD/YYYY", "mm/dd/yyyy"] }, chargeAmount: { label: ["Charge amount", "Fee amount"], placeholder: ["0.00", "$0.00"] },
        patientType: { label: ["Patient type", "Submission is for"] }, otherInsurance: { label: ["Other medical insurance"] }, foreignCountry: { label: ["Foreign country"] }, submissionType: { label: ["Submission type"] }, serviceLocation: { label: ["Where were the services rendered?"] }, providerType: { label: ["Individual provider or Provider group"] },
    };

    // --- MODULE: src/dom.js ---
    class ElementNotFoundError extends Error { constructor(message) { super(message); this.name = 'ElementNotFoundError'; } }
    function findInputByLabelText(labelText) { for (const label of Array.from(document.querySelectorAll('label'))) { if (label.textContent.trim().toLowerCase().includes(labelText.toLowerCase())) { const target = label.htmlFor ? document.getElementById(label.htmlFor) : label.querySelector('input, select, textarea'); if (target) return target; } } return null; }
    async function findElement(key, scope = document) { const s = SELECTORS[key]; if (!s) throw new ElementNotFoundError(`Selector key "${key}" not found.`); if (s.label) for (const t of s.label) { const e = findInputByLabelText(t); if (e) return e; } if (s.aria) for (const t of s.aria) { const e = scope.querySelector(`[aria-label*="${t}" i]`); if (e) return e; } if (s.placeholder) for (const t of s.placeholder) { const e = scope.querySelector(`[placeholder*="${t}" i]`); if (e) return e; } throw new ElementNotFoundError(`Element for key "${key}" could not be found.`); }
    async function fillField(key, value) { const el = await findElement(key); el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); el.dispatchEvent(new Event('blur', { bubbles: true })); logAudit(`[DOM] Filled field '${key}'`, { [key]: value }); }
    async function chooseOption(key, optionText) { const field = await findElement(key); const container = field.closest('fieldset, div, p, li'); if (!container) throw new ElementNotFoundError(`Container for '${key}' not found.`); for (const radio of Array.from(container.querySelectorAll('input[type="radio"]'))) { const label = radio.closest('label')?.textContent.trim(); if (label && label.toLowerCase().includes(optionText.toLowerCase())) { radio.click(); logAudit(`[DOM] Chose option '${optionText}' for '${key}'`); return; } } throw new ElementNotFoundError(`Option '${optionText}' for '${key}' not found.`); }
    async function clickNext() { const btn = await findElement('nextButton'); btn.click(); logAudit('[DOM] Clicked Next button.'); }
    async function expectVisible(anchor, timeout = 10000) { const start = Date.now(); const pattern = anchor.regex ? new RegExp(anchor.regex, 'i') : anchor.text.toLowerCase(); return new Promise((resolve, reject) => { const int = setInterval(() => { for (const el of document.querySelectorAll('h1, h2, h3, h4, p, span, legend')) { const text = el.textContent.trim().toLowerCase(); if (anchor.regex ? pattern.test(text) : text.includes(pattern)) { clearInterval(int); logAudit(`[EXPECT] Anchor found: "${el.textContent.trim()}"`); resolve(true); return; } } if (Date.now() - start > timeout) { clearInterval(int); reject(new Error(`Timeout: Anchor "${pattern}" not visible.`)); } }, 500); }); }

    // --- MODULE: src/provider.js ---
    async function handleProviderStep(providerData) { logAudit('[PROVIDER] Starting provider lookup step.'); await chooseOption('providerType', providerData.providerType); for (let attempt = 1; attempt <= 2; attempt++) { logAudit(`[PROVIDER] Lookup attempt ${attempt}/2.`); await fillField('providerLastName', providerData.lastName); await fillField('providerCity', providerData.city); await fillField('providerState', providerData.state); (await findElement('providerSearchButton')).click(); await delay(2000); try { await findElement('providerTin'); logAudit('[PROVIDER] Manual entry form detected.'); break; } catch (e) { if (attempt === 2) throw new Error('Provider manual form did not appear after 2 attempts.'); } } logAudit('[PROVIDER] Filling manual provider fields.'); await fillField('providerTin', providerData.tin); await fillField('providerNpi', providerData.npi); await fillField('providerFirstName', providerData.firstName); await fillField('providerAddress1', providerData.address1); await fillField('providerZip', providerData.zipCode); logAudit('[PROVIDER] Provider step completed.'); }

    // --- MODULE: src/session.js ---
    const MAX_SESSIONS = 18;
    async function handleServiceItemsStep(batchData) { const sessions = batchData.sessions.slice(0, MAX_SESSIONS); logAudit(`[SESSION] Starting service items step for ${sessions.length} sessions.`); if (sessions.length === 0) return; (await findElement('addServiceItemButton')).click(); await delay(500); const first = sessions[0]; await fillField('diagnosisCode', first.diagnosisCode); await fillField('procedureCode', first.cptCode); await fillField('units', first.units); await fillField('dateOfService', first.date); await fillField('chargeAmount', first.charge.toFixed(2)); for (let i = 1; i < sessions.length; i++) { const session = sessions[i], row = i + 1; logAudit(`[SESSION] Adding subsequent session #${row}.`); const fieldCount = document.querySelectorAll("input[placeholder*='mm/dd/yyyy' i]").length; (await findElement('addServiceItemButton')).click(); await delay(500); await chooseOption('yesRadio', 'Yes'); await delay(500); await new Promise((resolve, reject) => { const int = setInterval(() => { if (document.querySelectorAll("input[placeholder*='mm/dd/yyyy' i]").length === fieldCount + 1) { clearInterval(int); resolve(); } }, 250); setTimeout(() => { clearInterval(int); reject(new Error(`Timeout waiting for new date field for session ${row}.`)); }, 5000); }); const allDateFields = document.querySelectorAll("input[placeholder*='mm/dd/yyyy' i]"); const target = allDateFields[allDateFields.length - 1]; target.value = session.date; target.dispatchEvent(new Event('input', { bubbles: true })); logAudit(`[SESSION] Filled date for session #${row}`, { dateOfService: session.date }); } logAudit('[SESSION] Service items step completed.'); }

    // --- MODULE: src/state.js & Handlers ---
    const stepHandlers = {
        emailVerification: async () => { logAudit('[MANUAL] Awaiting email verification.'); return true; },
        subscriberInfo: async ({ subscriber }) => { await fillField('memberId', subscriber.memberId); await fillField('dateOfBirth', subscriber.dateOfBirth); await fillField('groupNumber', subscriber.groupNumber); },
        patientInfo: async ({ defaults }) => { await chooseOption('patientType', defaults.patientType); },
        payerInfo: async ({ defaults }) => { await chooseOption('otherInsurance', defaults.otherInsurance); },
        submissionType: async ({ defaults }) => { await chooseOption('submissionType', defaults.submissionType); await chooseOption('serviceLocation', defaults.serviceLocation); },
        providerInfo: async ({ provider }) => handleProviderStep(provider),
        serviceItems: async ({ batch }) => handleServiceItemsStep(batch),
        attachments: async () => { logAudit('[SKIP] Skipping optional attachments step.'); return true; },
        review: async () => { logAudit('[HALT] Reached final review page. User must submit manually.'); return true; },
    };
    const automationMachine = {
        steps: ['subscriberInfo', 'patientInfo', 'payerInfo', 'submissionType', 'providerInfo', 'serviceItems', 'attachments', 'review'],
        state: { currentStepIndex: 0, isRunning: false, isPaused: false, context: {} },
        run: async function (contextData) { this.state.isRunning = true; this.state.isPaused = false; this.state.context = contextData; while (this.state.currentStepIndex < this.steps.length && this.state.isRunning) { if (this.state.isPaused) { await delay(1000); continue; } const stepName = this.steps[this.state.currentStepIndex]; try { logAudit(`[STATE] Entering step: ${stepName}`); await stepHandlers[stepName](this.state.context); if (stepName === 'review') { this.pause(); continue; } await clickNext(); logAudit(`[STATE] Completed step: ${stepName}`); this.state.currentStepIndex++; } catch (error) { this.pause(); logAudit(`[ERROR] Pausing at step ${stepName}: ${error.message}`, 'error'); } } if (!this.state.isPaused) logAudit('[STATE] Automation sequence finished.'); this.state.isRunning = false; },
        pause: function () { this.state.isPaused = true; this.state.isRunning = false; logAudit('Automation paused by user.', 'warn'); }
    };

    // ============================================
    // V2.0 UI & HELPERS (FULLY INTEGRATED)
    // ============================================

    function createControlPanel() { const panel = document.createElement('div'); panel.id = 'uhc-automation-panel'; panel.innerHTML = `<div class="uhc-panel-header"><h3>🚀 UHC Claim Automation v3.0</h3><button id="uhc-minimize">_</button></div><div class="uhc-panel-body"><div class="uhc-section"><h4>📁 Data Source</h4><textarea id="uhc-data-input" placeholder="Paste CSV: Date,CPT Code..."></textarea><button id="uhc-load-data">Load & Preview Batch</button></div><div class="uhc-section"><h4>🎯 Batch to Process</h4><div id="uhc-batch-preview">Load data to see a preview.</div><div class="action-buttons"><button id="uhc-start-automation" disabled>🤖 Start Smart Fill</button><button id="uhc-pause-automation" disabled>⏸️ Pause</button></div></div><div class="uhc-section"><h4>📊 Automation Progress</h4><div id="uhc-status-log">Awaiting instructions...</div></div></div>`; document.body.appendChild(panel); addPanelStyles(); attachEventListeners(); }
    function addPanelStyles() { GM_addStyle(`#uhc-automation-panel { position: fixed; top: 20px; right: 20px; width: 380px; background: #f9fafb; border: 1px solid #d1d5db; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.1); z-index: 10000; font-family: sans-serif; } .uhc-panel-header { background: #4f46e5; color: white; padding: 12px; display: flex; justify-content: space-between; align-items: center; border-radius: 8px 8px 0 0; } .uhc-panel-header h3 { margin: 0; font-size: 16px; } #uhc-minimize { background: transparent; border: none; color: white; cursor: pointer; font-size: 20px; } .uhc-panel-body { padding: 16px; max-height: 80vh; overflow-y: auto; } .uhc-section { margin-bottom: 16px; } .uhc-section h4 { margin: 0 0 8px 0; color: #374151; } textarea { width: 100%; height: 80px; padding: 8px; border: 1px solid #d1d5db; border-radius: 4px; } button { background-color: #4f46e5; color: white; border: none; padding: 8px 12px; border-radius: 4px; cursor: pointer; margin-right: 8px; } button:disabled { background-color: #e5e7eb; cursor: not-allowed; } #uhc-batch-preview, #uhc-status-log { background: #f3f4f6; border: 1px solid #e5e7eb; padding: 8px; border-radius: 4px; font-size: 12px; min-height: 40px; max-height: 150px; overflow-y: auto; } .status-error { color: #dc2626; } .status-warn { color: #f59e0b; }`); }
    function parseCSVData(csv) { const lines = csv.trim().split('\n'); const headers = lines[0].split(',').map(h => h.trim().toUpperCase()); return lines.slice(1).map((line, i) => { const values = line.split(',').map(v => v.trim().replace(/"/g, '')); let session = {}; headers.forEach((h, idx) => session[h] = values[idx] || ''); const dateField = headers.find(h => h.includes('DATE')) || 'DATE OF SERVICE'; const cptField = headers.find(h => h.includes('CPT')) || 'CPT CODE'; const cpt = session[cptField]?.toString().replace('.0', '').trim(); return { date: session[dateField], cptCode: cpt, diagnosisCode: CONFIG.CPT_CODES[cpt]?.diagnosisCode || 'F4323', charge: CONFIG.CPT_CODES[cpt]?.charge || 150.00, units: CONFIG.CPT_CODES[cpt]?.units || 1 }; }); }
    function createSmartBatches(sessions) { const groups = {}; sessions.forEach(s => { if (!groups[s.cptCode]) groups[s.cptCode] = []; groups[s.cptCode].push(s); }); const batches = []; for (const cpt in groups) { const group = groups[cpt].sort((a, b) => new Date(a.date) - new Date(b.date)); for (let i = 0; i < group.length; i += 18) { batches.push({ cptCode: cpt, sessions: group.slice(i, i + 18) }); } } return batches; }
    function displayBatchPreview(batch) { const preview = document.getElementById('uhc-batch-preview'); preview.innerHTML = `<strong>CPT ${batch.cptCode}</strong> (${batch.sessions.length} sessions)<br>${batch.sessions[0].date} - ${batch.sessions[batch.sessions.length - 1].date}`; }

    function attachEventListeners() {
        document.getElementById('uhc-minimize').addEventListener('click', () => document.getElementById('uhc-automation-panel').classList.toggle('minimized'));
        document.getElementById('uhc-load-data').addEventListener('click', () => {
            const data = document.getElementById('uhc-data-input').value;
            if (data) {
                sessionsData = parseCSVData(data);
                const batches = createSmartBatches(sessionsData);
                if (batches.length > 0) {
                    currentBatch = batches[0];
                    displayBatchPreview(currentBatch);
                    document.getElementById('uhc-start-automation').disabled = false;
                    logAudit(`Data loaded. Ready to process batch for CPT ${currentBatch.cptCode}.`);
                } else { logAudit('No valid batches created.', 'error'); }
            }
        });
        document.getElementById('uhc-start-automation').addEventListener('click', () => {
            if (currentBatch.sessions?.length > 0 && confirm(`Ready to fill the form with ${currentBatch.sessions.length} sessions?`)) {
                document.getElementById('uhc-pause-automation').disabled = false;
                automationMachine.run({ batch: currentBatch, provider: CONFIG.PROVIDER, subscriber: CONFIG.SUBSCRIBER, defaults: CONFIG.DEFAULTS });
            }
        });
        document.getElementById('uhc-pause-automation').addEventListener('click', () => automationMachine.pause());
    }

    // --- INITIALIZATION ---
    function initialize() {
        logAudit("BMad v3.0 Automation Script Initialized.");
        createControlPanel();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialize);
    } else {
        initialize();
    }
})();
