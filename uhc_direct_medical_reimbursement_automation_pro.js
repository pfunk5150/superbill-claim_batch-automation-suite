// ==UserScript==
// @name         UHC Direct Medical Reimbursement Automation Pro
// @namespace    http://tampermonkey.net/
// @version      2.0
// @description  Advanced automation for UHC Direct Medical Reimbursement forms with smart batching
// @author       Assistant
// @match        https://memberforms.uhc.com/DirectMedicalReimbursement.html*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addStyle
// ==/UserScript==

(function () {
    'use strict';

    // ============================================
    // CONFIGURATION SECTION
    // ============================================

    const CONFIG = {
        // Static subscriber information (Amy Strand)
        SUBSCRIBER: {
            memberId: '986614728',
            dateOfBirth: '06/20/1984',
            groupNumber: '0934063'
        },

        // Static provider information (Dr. Allen Berger)
        PROVIDER: {
            tin: '355444379', // Using SSN from superbill template
            providerType: 'Individual Provider',
            lastName: 'Berger',
            firstName: 'Allen',
            npi: '1700226263',
            address1: '5655 Lindero Canyon Rd',
            address2: 'Bldg. 500, Suite 517',
            city: 'Westlake Village',
            state: 'CA',
            zipCode: '91362'
        },

        // Form defaults
        DEFAULTS: {
            patientType: 'Subscriber',
            otherInsurance: 'No',
            foreignCountry: 'No',
            submissionType: 'Mental Health',
            serviceLocation: 'Telehealth'
        },

        // CPT Code configurations
        CPT_CODES: {
            '90834': {
                description: 'Individual Psychotherapy',
                diagnosisCode: 'F4323',
                units: 1,
                charge: 150.00
            },
            '90847': {
                description: 'Family Psychotherapy',
                diagnosisCode: 'F4323',
                units: 1,
                charge: 150.00
            }
        }
    };

    // ============================================
    // DATA STRUCTURE FOR SESSIONS
    // ============================================

    let sessionsData = [];
    let currentBatch = [];
    let automationState = {
        isRunning: false,
        currentStep: '',
        currentSessionIndex: 0,
        errors: []
    };

    // ============================================
    // UI OVERLAY CREATION
    // ============================================

    function createControlPanel() {
        const panel = document.createElement('div');
        panel.id = 'uhc-automation-panel';
        panel.innerHTML = `
            <div class="uhc-panel-header">
                <h3>🚀 UHC Claim Automation Pro</h3>
                <button id="uhc-minimize">_</button>
            </div>
            <div class="uhc-panel-body">
                <div class="uhc-section">
                    <h4>📁 Data Source</h4>
                    <textarea id="uhc-data-input" placeholder="Paste CSV data here (Date,CPT,Diagnosis,Charge,Units)"></textarea>
                    <input type="file" id="uhc-file-input" accept=".csv">
                    <button id="uhc-load-data">Load Session Data</button>
                </div>

                <div class="uhc-section">
                    <h4>🎯 Smart Batch Configuration</h4>
                    <div class="batch-info">
                        <div id="uhc-data-summary"></div>
                    </div>
                    <label>Select Batch to Process:</label>
                    <select id="uhc-batch-selector">
                        <option value="">-- Select Batch --</option>
                    </select>
                    <button id="uhc-prepare-batch" disabled>Prepare Batch</button>
                </div>

                <div class="uhc-section">
                    <h4>📋 Current Batch Preview</h4>
                    <div id="uhc-batch-preview"></div>
                    <div class="action-buttons">
                        <button id="uhc-start-automation" disabled>🤖 Start Smart Fill</button>
                        <button id="uhc-pause-automation" disabled>⏸️ Pause</button>
                        <button id="uhc-verify-form" disabled>✔️ Verify All Fields</button>
                    </div>
                </div>

                <div class="uhc-section">
                    <h4>📊 Automation Progress</h4>
                    <div class="progress-bar">
                        <div id="uhc-progress-fill" class="progress-fill"></div>
                    </div>
                    <div id="uhc-status-log"></div>
                </div>

                <div class="uhc-section">
                    <h4>📝 Submission Log</h4>
                    <div id="uhc-submission-log"></div>
                    <button id="uhc-export-log">Export Full Log</button>
                </div>

                <div class="uhc-tips">
                    <h4>💡 Pro Tips</h4>
                    <ul>
                        <li>Sessions are auto-batched by CPT code (max 18)</li>
                        <li>The script uses the "Yes" button for faster entry</li>
                        <li>Review each batch before final submission</li>
                        <li>Keep this panel open during automation</li>
                    </ul>
                </div>
            </div>
        `;

        document.body.appendChild(panel);
        addPanelStyles();
        attachEventListeners();
    }

    function addPanelStyles() {
        GM_addStyle(`
            #uhc-automation-panel {
                position: fixed;
                top: 20px;
                right: 20px;
                width: 420px;
                max-height: 85vh;
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                border-radius: 12px;
                box-shadow: 0 10px 40px rgba(0,0,0,0.2);
                z-index: 10000;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            }

            .uhc-panel-header {
                background: rgba(255,255,255,0.1);
                color: white;
                padding: 15px;
                display: flex;
                justify-content: space-between;
                align-items: center;
                border-radius: 12px 12px 0 0;
                backdrop-filter: blur(10px);
            }

            .uhc-panel-header h3 {
                margin: 0;
                font-size: 18px;
                font-weight: 600;
            }

            #uhc-minimize {
                background: rgba(255,255,255,0.2);
                color: white;
                border: none;
                width: 30px;
                height: 30px;
                border-radius: 6px;
                cursor: pointer;
                font-size: 16px;
            }

            .uhc-panel-body {
                background: white;
                padding: 20px;
                max-height: calc(85vh - 60px);
                overflow-y: auto;
                border-radius: 0 0 12px 12px;
            }

            .uhc-section {
                margin-bottom: 25px;
                padding-bottom: 20px;
                border-bottom: 1px solid #e5e7eb;
            }

            .uhc-section:last-child {
                border-bottom: none;
            }

            .uhc-section h4 {
                margin: 0 0 12px 0;
                color: #4c1d95;
                font-size: 15px;
                font-weight: 600;
            }

            .uhc-section label {
                display: block;
                margin: 8px 0 4px;
                font-size: 13px;
                font-weight: 500;
                color: #4b5563;
            }

            .uhc-section input[type="text"],
            .uhc-section select,
            .uhc-section textarea {
                width: 100%;
                padding: 8px 12px;
                margin: 5px 0;
                border: 1px solid #d1d5db;
                border-radius: 6px;
                font-size: 13px;
                transition: border-color 0.2s;
            }

            .uhc-section input:focus,
            .uhc-section select:focus,
            .uhc-section textarea:focus {
                outline: none;
                border-color: #7c3aed;
                box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.1);
            }

            .uhc-section textarea {
                height: 100px;
                resize: vertical;
                font-family: 'Courier New', monospace;
            }

            .uhc-section button {
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
                border: none;
                padding: 10px 16px;
                border-radius: 6px;
                cursor: pointer;
                font-size: 13px;
                font-weight: 500;
                margin: 5px 5px 5px 0;
                transition: transform 0.2s, box-shadow 0.2s;
            }

            .uhc-section button:hover:not(:disabled) {
                transform: translateY(-1px);
                box-shadow: 0 4px 12px rgba(124, 58, 237, 0.3);
            }

            .uhc-section button:disabled {
                background: #e5e7eb;
                color: #9ca3af;
                cursor: not-allowed;
                transform: none;
            }

            .action-buttons {
                display: flex;
                gap: 8px;
                margin-top: 12px;
            }

            .action-buttons button {
                flex: 1;
            }

            #uhc-batch-preview {
                background: #f9fafb;
                padding: 12px;
                border-radius: 8px;
                max-height: 200px;
                overflow-y: auto;
                font-size: 12px;
                margin: 10px 0;
                border: 1px solid #e5e7eb;
            }

            .batch-info {
                background: #fef3c7;
                padding: 10px;
                border-radius: 6px;
                margin: 10px 0;
                font-size: 12px;
                border: 1px solid #fcd34d;
            }

            #uhc-data-summary {
                font-size: 13px;
                line-height: 1.6;
            }

            .progress-bar {
                width: 100%;
                height: 20px;
                background: #f3f4f6;
                border-radius: 10px;
                overflow: hidden;
                margin: 10px 0;
            }

            .progress-fill {
                height: 100%;
                background: linear-gradient(90deg, #10b981 0%, #059669 100%);
                width: 0%;
                transition: width 0.3s ease;
                display: flex;
                align-items: center;
                justify-content: center;
                color: white;
                font-size: 11px;
                font-weight: 600;
            }

            #uhc-status-log,
            #uhc-submission-log {
                background: #f9fafb;
                padding: 12px;
                border-radius: 8px;
                max-height: 120px;
                overflow-y: auto;
                font-size: 12px;
                border: 1px solid #e5e7eb;
            }

            .status-success {
                color: #059669;
                font-weight: 500;
            }

            .status-error {
                color: #dc2626;
                font-weight: 500;
            }

            .status-warning {
                color: #d97706;
            }

            .status-info {
                color: #6366f1;
            }

            .uhc-tips {
                background: #eff6ff;
                padding: 12px;
                border-radius: 8px;
                border: 1px solid #bfdbfe;
            }

            .uhc-tips h4 {
                color: #1e40af;
                margin-bottom: 8px;
            }

            .uhc-tips ul {
                margin: 0;
                padding-left: 20px;
                font-size: 12px;
                color: #3730a3;
            }

            .uhc-tips li {
                margin: 4px 0;
            }

            .minimized .uhc-panel-body {
                display: none;
            }

            .minimized {
                width: auto;
            }

            .session-item {
                padding: 4px 0;
                border-bottom: 1px solid #f0f0f0;
            }

            .session-item:last-child {
                border-bottom: none;
            }

            @keyframes pulse {
                0% { opacity: 1; }
                50% { opacity: 0.5; }
                100% { opacity: 1; }
            }

            .processing {
                animation: pulse 1.5s infinite;
            }
        `);
    }

    // ============================================
    // DATA PROCESSING FUNCTIONS
    // ============================================

    function parseCSVData(csvText) {
        const lines = csvText.trim().split('\n');
        const headers = lines[0].split(',').map(h => h.trim().toUpperCase());
        const sessions = [];

        for (let i = 1; i < lines.length; i++) {
            if (!lines[i].trim()) continue;

            const values = lines[i].split(',').map(v => v.trim().replace(/"/g, ''));
            const session = {};

            headers.forEach((header, index) => {
                session[header] = values[index] || '';
            });

            // Transform to expected format with flexible header matching
            const dateField = headers.find(h => h.includes('DATE')) || 'DATE OF SERVICE';
            const cptField = headers.find(h => h.includes('CPT')) || 'CPT CODE';

            sessions.push({
                date: formatDate(session[dateField]),
                cptCode: session[cptField].toString().replace('.0', '').trim(),
                diagnosisCode: CONFIG.CPT_CODES['90834'].diagnosisCode,
                charge: 150.00,
                units: 1,
                originalIndex: i
            });
        }

        return sessions;
    }

    function formatDate(dateStr) {
        // Handle various date formats and ensure MM/DD/YYYY output
        if (!dateStr) return '';

        // Remove any quotes
        dateStr = dateStr.replace(/['"]/g, '').trim();

        // If already in MM/DD/YYYY format
        if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) {
            return dateStr;
        }

        // If in M/D/YYYY format, pad with zeros
        if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(dateStr)) {
            const parts = dateStr.split('/');
            return `${parts[0].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[2]}`;
        }

        // Try to parse other formats
        const date = new Date(dateStr);
        if (!isNaN(date)) {
            const month = (date.getMonth() + 1).toString().padStart(2, '0');
            const day = date.getDate().toString().padStart(2, '0');
            const year = date.getFullYear();
            return `${month}/${day}/${year}`;
        }

        return dateStr; // Return as-is if can't parse
    }

    function createSmartBatches(sessions) {
        // Group sessions by CPT code
        const cptGroups = {};

        sessions.forEach(session => {
            const cpt = session.cptCode;
            if (!cptGroups[cpt]) {
                cptGroups[cpt] = [];
            }
            cptGroups[cpt].push(session);
        });

        // Create batches of max 18 sessions per CPT code
        const batches = [];

        Object.keys(cptGroups).forEach(cpt => {
            const group = cptGroups[cpt];

            // Sort by date within each CPT group
            group.sort((a, b) => {
                const dateA = new Date(a.date);
                const dateB = new Date(b.date);
                return dateA - dateB;
            });

            // Create batches of 18
            for (let i = 0; i < group.length; i += 18) {
                const batch = group.slice(i, Math.min(i + 18, group.length));

                batches.push({
                    id: `batch_${batches.length + 1}`,
                    cptCode: cpt,
                    description: CONFIG.CPT_CODES[cpt]?.description || 'Psychotherapy',
                    sessions: batch,
                    dateRange: `${batch[0].date} - ${batch[batch.length - 1].date}`,
                    totalAmount: batch.reduce((sum, s) => sum + s.charge, 0),
                    sessionCount: batch.length
                });
            }
        });

        return batches;
    }

    // ============================================
    // SMART FORM FILLING FUNCTIONS
    // ============================================

    async function startSmartAutomation(batch) {
        automationState.isRunning = true;
        automationState.currentSessionIndex = 0;
        automationState.errors = [];

        logStatus('🤖 Starting Smart Automation...', 'info');
        updateProgress(0);

        try {
            // Step 1: Fill static information
            await fillStaticFields();
            await delay(500);

            // Step 2: Add first service item with full details
            await addFirstServiceItem(batch.sessions[0], batch.cptCode);
            updateProgress(10);

            // Step 3: Add remaining items using "Yes" workflow
            for (let i = 1; i < batch.sessions.length; i++) {
                if (!automationState.isRunning) break;

                await addSubsequentServiceItem(batch.sessions[i], i);
                updateProgress(10 + (i / batch.sessions.length) * 80);

                // Small delay between items
                await delay(300);
            }

            updateProgress(100);
            logStatus(`✅ Batch complete! ${batch.sessions.length} sessions added.`, 'success');

            // Log the submission
            logSubmission(batch);

            // Enable verification
            document.getElementById('uhc-verify-form').disabled = false;

        } catch (error) {
            logStatus(`❌ Automation error: ${error.message}`, 'error');
            automationState.errors.push(error.message);
        } finally {
            automationState.isRunning = false;
        }
    }

    async function fillStaticFields() {
        logStatus('📝 Filling subscriber information...', 'info');

        // Try to fill fields by various selectors
        await fillFieldSmart('Member ID', CONFIG.SUBSCRIBER.memberId);
        await fillFieldSmart('date of birth', CONFIG.SUBSCRIBER.dateOfBirth);
        await fillFieldSmart('Group number', CONFIG.SUBSCRIBER.groupNumber);

        logStatus('📝 Filling provider information...', 'info');

        await fillFieldSmart('Tax Identification Number', CONFIG.PROVIDER.tin);
        await fillFieldSmart('Last name', CONFIG.PROVIDER.lastName);
        await fillFieldSmart('First name', CONFIG.PROVIDER.firstName);
        await fillFieldSmart('NPI', CONFIG.PROVIDER.npi);
        await fillFieldSmart('Address 1', CONFIG.PROVIDER.address1);
        await fillFieldSmart('Address 2', CONFIG.PROVIDER.address2);
        await fillFieldSmart('City', CONFIG.PROVIDER.city);
        await fillFieldSmart('State', CONFIG.PROVIDER.state);
        await fillFieldSmart('ZIP', CONFIG.PROVIDER.zipCode);

        // Select radio buttons and dropdowns
        await selectRadioOrDropdown('submission is for', CONFIG.DEFAULTS.patientType);
        await selectRadioOrDropdown('other medical insurance', CONFIG.DEFAULTS.otherInsurance);
        await selectRadioOrDropdown('foreign country', CONFIG.DEFAULTS.foreignCountry);
        await selectRadioOrDropdown('Submission type', CONFIG.DEFAULTS.submissionType);
        await selectRadioOrDropdown('services rendered', CONFIG.DEFAULTS.serviceLocation);
        await selectRadioOrDropdown('Individual provider', CONFIG.PROVIDER.providerType);
    }

    async function addFirstServiceItem(session, cptCode) {
        logStatus('➕ Adding first service item...', 'info');

        // Click "Add a Service Item" button
        const addButton = await findElement([
            'button:contains("Add a Service Item")',
            'button:contains("Add Service")',
            '.add-service-button',
            '[aria-label*="Add a Service"]'
        ]);

        if (addButton) {
            addButton.click();
            await delay(500);
        }

        // Fill in the first item with full details
        await fillFieldSmart('Diagnosis code', session.diagnosisCode);
        await fillFieldSmart('Procedure code', cptCode);
        await fillFieldSmart('Units', '1');
        await fillFieldSmart('Date of service', session.date);
        await fillFieldSmart('Charge amount', `${session.charge.toFixed(2)}`);
    }

    async function addSubsequentServiceItem(session, index) {
        logStatus(`➕ Adding session ${index + 1}...`, 'info');

        // Click "Add a Service Item"
        const addButton = await findElement([
            'button:contains("Add a Service Item")',
            'button:contains("Add Service")'
        ]);

        if (addButton) {
            addButton.click();
            await delay(400);
        }

        // Click "Yes" for same procedure code
        const yesRadio = await findElement([
            'input[type="radio"][value="Yes"]',
            'input[type="radio"]:first-of-type',
            'label:contains("Yes") input'
        ]);

        if (yesRadio && !yesRadio.checked) {
            yesRadio.click();
            await delay(300);
        }

        // Only fill the date field (others should auto-populate)
        const dateFields = document.querySelectorAll('input[placeholder*="mm/dd/yyyy"], input[placeholder*="MM/DD/YYYY"]');
        const lastDateField = dateFields[dateFields.length - 1];

        if (lastDateField) {
            lastDateField.value = session.date;
            lastDateField.dispatchEvent(new Event('input', { bubbles: true }));
            lastDateField.dispatchEvent(new Event('change', { bubbles: true }));
        }
    }

    async function fillFieldSmart(fieldName, value) {
        const field = await findElement([
            `input[placeholder*="${fieldName}" i]`,
            `input[aria-label*="${fieldName}" i]`,
            `input[name*="${fieldName}" i]`,
            `label:contains("${fieldName}") + input`,
            `label:contains("${fieldName}") input`
        ]);

        if (field) {
            field.value = value;
            field.dispatchEvent(new Event('input', { bubbles: true }));
            field.dispatchEvent(new Event('change', { bubbles: true }));
            field.dispatchEvent(new Event('blur', { bubbles: true }));
            return true;
        }

        console.warn(`Field not found: ${fieldName}`);
        return false;
    }

    async function selectRadioOrDropdown(fieldName, value) {
        // Try dropdown first
        const selects = document.querySelectorAll('select');
        for (let select of selects) {
            const label = select.getAttribute('aria-label') || '';
            const text = select.parentElement?.textContent || '';

            if (label.toLowerCase().includes(fieldName.toLowerCase()) ||
                text.toLowerCase().includes(fieldName.toLowerCase())) {

                // Find option by value or text
                const option = Array.from(select.options).find(opt =>
                    opt.value === value || opt.text.includes(value)
                );

                if (option) {
                    select.value = option.value;
                    select.dispatchEvent(new Event('change', { bubbles: true }));
                    return true;
                }
            }
        }

        // Try radio buttons
        const radios = document.querySelectorAll('input[type="radio"]');
        for (let radio of radios) {
            const label = radio.parentElement?.textContent || '';
            if (label.includes(value)) {
                radio.checked = true;
                radio.dispatchEvent(new Event('change', { bubbles: true }));
                return true;
            }
        }

        return false;
    }

    async function findElement(selectors) {
        for (let selector of selectors) {
            try {
                // Handle jQuery-style :contains selector
                if (selector.includes(':contains')) {
                    const [base, text] = selector.split(':contains');
                    const searchText = text.replace(/[()'"]/g, '');
                    const elements = document.querySelectorAll(base || '*');

                    for (let el of elements) {
                        if (el.textContent.includes(searchText)) {
                            return el;
                        }
                    }
                } else {
                    const el = document.querySelector(selector);
                    if (el) return el;
                }
            } catch (e) {
                // Continue to next selector
            }
        }
        return null;
    }

    // ============================================
    // UTILITY FUNCTIONS
    // ============================================

    function delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    function updateProgress(percent) {
        const fill = document.getElementById('uhc-progress-fill');
        if (fill) {
            fill.style.width = `${percent}%`;
            if (percent > 0 && percent < 100) {
                fill.textContent = `${Math.round(percent)}%`;
            } else if (percent === 100) {
                fill.textContent = 'Complete!';
            }
        }
    }

    function logStatus(message, type = 'info') {
        const statusLog = document.getElementById('uhc-status-log');
        if (!statusLog) return;

        const timestamp = new Date().toLocaleTimeString();
        const entry = document.createElement('div');
        entry.className = `status-${type}`;
        entry.textContent = `[${timestamp}] ${message}`;

        statusLog.insertBefore(entry, statusLog.firstChild);

        // Keep only last 10 entries
        while (statusLog.children.length > 10) {
            statusLog.removeChild(statusLog.lastChild);
        }
    }

    function logSubmission(batch) {
        const log = {
            timestamp: new Date().toISOString(),
            batchId: batch.id,
            cptCode: batch.cptCode,
            sessionCount: batch.sessionCount,
            dateRange: batch.dateRange,
            totalAmount: batch.totalAmount,
            sessions: batch.sessions.map(s => ({
                date: s.date,
                charge: s.charge
            }))
        };

        // Save to storage
        const submissions = JSON.parse(GM_getValue('submissions', '[]'));
        submissions.push(log);
        GM_setValue('submissions', JSON.stringify(submissions));

        // Update UI
        updateSubmissionLog();
    }

    function updateSubmissionLog() {
        const submissions = JSON.parse(GM_getValue('submissions', '[]'));
        const logDiv = document.getElementById('uhc-submission-log');

        if (!logDiv) return;

        const recent = submissions.slice(-5).reverse();

        logDiv.innerHTML = recent.map(sub => `
            <div style="margin-bottom: 8px; padding: 8px; background: white; border-radius: 4px; border: 1px solid #e5e7eb;">
                <div style="font-weight: 500; color: #1f2937;">
                    ${new Date(sub.timestamp).toLocaleDateString()} - ${new Date(sub.timestamp).toLocaleTimeString()}
                </div>
                <div style="font-size: 11px; color: #6b7280; margin-top: 4px;">
                    CPT ${sub.cptCode} • ${sub.sessionCount} sessions • $${sub.totalAmount.toFixed(2)}
                </div>
                <div style="font-size: 10px; color: #9ca3af; margin-top: 2px;">
                    ${sub.dateRange}
                </div>
            </div>
        `).join('') || '<div style="color: #9ca3af; text-align: center;">No submissions yet</div>';
    }

    function exportLog() {
        const submissions = JSON.parse(GM_getValue('submissions', '[]'));

        // Create detailed CSV
        let csv = 'Timestamp,Batch ID,CPT Code,Sessions,Date Range,Total Amount,Session Details\n';

        submissions.forEach(sub => {
            const sessionDetails = sub.sessions.map(s => `${s.date}:$${s.charge}`).join('; ');
            csv += `"${sub.timestamp}","${sub.batchId}","${sub.cptCode}","${sub.sessionCount}","${sub.dateRange}","${sub.totalAmount}","${sessionDetails}"\n`;
        });

        // Download
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `uhc_submissions_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        URL.revokeObjectURL(url);

        logStatus('📥 Log exported successfully!', 'success');
    }

    // ============================================
    // EVENT LISTENERS
    // ============================================

    function attachEventListeners() {
        // Minimize panel
        document.getElementById('uhc-minimize').addEventListener('click', () => {
            document.getElementById('uhc-automation-panel').classList.toggle('minimized');
        });

        // Load data from textarea
        document.getElementById('uhc-load-data').addEventListener('click', () => {
            const textData = document.getElementById('uhc-data-input').value;
            if (textData) {
                sessionsData = parseCSVData(textData);
                displayDataSummary();
                logStatus(`✅ Loaded ${sessionsData.length} sessions`, 'success');
            }
        });

        // File input
        document.getElementById('uhc-file-input').addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    sessionsData = parseCSVData(e.target.result);
                    displayDataSummary();
                    logStatus(`✅ Loaded ${sessionsData.length} sessions from ${file.name}`, 'success');
                };
                reader.readAsText(file);
            }
        });

        // Prepare batch
        document.getElementById('uhc-prepare-batch').addEventListener('click', () => {
            const selectedBatchId = document.getElementById('uhc-batch-selector').value;
            const batches = createSmartBatches(sessionsData);
            currentBatch = batches.find(b => b.id === selectedBatchId);

            if (currentBatch) {
                displayBatchPreview(currentBatch);
                document.getElementById('uhc-start-automation').disabled = false;
            }
        });

        // Start automation
        document.getElementById('uhc-start-automation').addEventListener('click', () => {
            if (currentBatch && confirm(`Ready to fill form with ${currentBatch.sessionCount} sessions?\n\nCPT Code: ${currentBatch.cptCode}\nDate Range: ${currentBatch.dateRange}\nTotal: $${currentBatch.totalAmount.toFixed(2)}\n\nMake sure you're on the claim form page.`)) {
                startSmartAutomation(currentBatch);
                document.getElementById('uhc-pause-automation').disabled = false;
            }
        });

        // Pause automation
        document.getElementById('uhc-pause-automation').addEventListener('click', () => {
            automationState.isRunning = false;
            logStatus('⏸️ Automation paused', 'warning');
        });

        // Verify form
        document.getElementById('uhc-verify-form').addEventListener('click', () => {
            verifyAllFields();
        });

        // Export log
        document.getElementById('uhc-export-log').addEventListener('click', exportLog);
    }

    // ============================================
    // DISPLAY FUNCTIONS
    // ============================================

    function displayDataSummary() {
        const summaryDiv = document.getElementById('uhc-data-summary');
        const batchSelector = document.getElementById('uhc-batch-selector');

        if (!sessionsData.length) {
            summaryDiv.innerHTML = 'No data loaded';
            return;
        }

        // Create smart batches
        const batches = createSmartBatches(sessionsData);

        // Count by CPT
        const cptCounts = {};
        sessionsData.forEach(s => {
            cptCounts[s.cptCode] = (cptCounts[s.cptCode] || 0) + 1;
        });

        // Display summary
        summaryDiv.innerHTML = `
            <strong>📊 Data Summary:</strong><br>
            Total Sessions: ${sessionsData.length}<br>
            ${Object.entries(cptCounts).map(([cpt, count]) =>
            `CPT ${cpt}: ${count} sessions`
        ).join('<br>')}<br>
            <strong>Smart Batches: ${batches.length}</strong>
        `;

        // Populate batch selector
        batchSelector.innerHTML = '<option value="">-- Select Batch --</option>';
        batches.forEach(batch => {
            const option = document.createElement('option');
            option.value = batch.id;
            option.textContent = `Batch ${batch.id.split('_')[1]}: CPT ${batch.cptCode} (${batch.sessionCount} sessions)`;
            batchSelector.appendChild(option);
        });

        document.getElementById('uhc-prepare-batch').disabled = false;
    }

    function displayBatchPreview(batch) {
        const preview = document.getElementById('uhc-batch-preview');

        preview.innerHTML = `
            <div style="background: white; padding: 10px; border-radius: 6px; margin-bottom: 10px;">
                <strong>📋 Batch Details:</strong><br>
                CPT Code: ${batch.cptCode} - ${batch.description}<br>
                Sessions: ${batch.sessionCount}<br>
                Date Range: ${batch.dateRange}<br>
                Total Amount: $${batch.totalAmount.toFixed(2)}
            </div>
            <div style="max-height: 120px; overflow-y: auto;">
                <strong>Session Dates:</strong><br>
                ${batch.sessions.map((s, i) =>
            `<div class="session-item">${i + 1}. ${s.date} - $${s.charge.toFixed(2)}</div>`
        ).join('')}
            </div>
        `;
    }

    async function verifyAllFields() {
        logStatus('🔍 Verifying all fields...', 'info');

        const verificationResults = [];

        // Check static fields
        const fieldsToCheck = [
            { name: 'Member ID', expected: CONFIG.SUBSCRIBER.memberId },
            { name: 'Group number', expected: CONFIG.SUBSCRIBER.groupNumber },
            { name: 'TIN', expected: CONFIG.PROVIDER.tin },
            { name: 'NPI', expected: CONFIG.PROVIDER.npi }
        ];

        for (let field of fieldsToCheck) {
            const element = await findElement([
                `input[value="${field.expected}"]`,
                `input[placeholder*="${field.name}" i]`
            ]);

            if (element && element.value === field.expected) {
                verificationResults.push(`✅ ${field.name}: Correct`);
            } else {
                verificationResults.push(`❌ ${field.name}: Check needed`);
            }
        }

        // Check session count
        const dateFields = document.querySelectorAll('input[placeholder*="mm/dd/yyyy" i]');
        const filledDates = Array.from(dateFields).filter(f => f.value).length;

        verificationResults.push(`📊 Sessions filled: ${filledDates}`);

        // Display results
        alert(`Verification Complete:\n\n${verificationResults.join('\n')}\n\nPlease review the form before submitting.`);
    }

    // ============================================
    // INITIALIZATION
    // ============================================

    function init() {
        console.log('🚀 UHC Automation Pro Script Loaded');

        // Wait for page to load
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', createControlPanel);
        } else {
            setTimeout(createControlPanel, 500);
        }

        // Load previous submissions
        setTimeout(updateSubmissionLog, 1000);
    }

    // Start the script
    init();

})();
