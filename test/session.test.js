// test/session.test.js
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { handleServiceItemsStep } from '../src/session.js';
import * as dom from '../src/dom.js';
import * as audit from '../src/audit.js';
import { getServiceItemsPage } from './fixtures/dom.js';
import { MOCK_BATCH_DATA } from './fixtures/data.js';

describe('Session Module', () => {

    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('should fill the first row completely and subsequent rows with date-only', async () => {
        // --- Setup ---
        const domWindow = getServiceItemsPage(0);
        global.document = domWindow.document;

        const fillSpy = vi.spyOn(dom, 'fillField');
        const chooseSpy = vi.spyOn(dom, 'chooseOption');

        // Simulate the DOM changing by adding a new date field
        const addDateField = () => {
            const panel = document.getElementById('service-items-panel');
            const newRow = document.createElement('div');
            newRow.innerHTML = `<label>Date of service</label><input placeholder="MM/DD/YYYY" />`;
            panel.appendChild(newRow);
        };

        vi.spyOn(dom.findElement('addServiceItemButton'), 'click').mockImplementation(addDateField);
        vi.spyOn(dom.findElement('yesRadio'), 'click').mockImplementation(() => { });


        // --- Execution ---
        await handleServiceItemsStep(MOCK_BATCH_DATA);

        // --- Assertions ---
        // 1. Acceptance Criterion: First row is complete
        expect(fillSpy).toHaveBeenCalledWith('diagnosisCode', 'F4323');
        expect(fillSpy).toHaveBeenCalledWith('procedureCode', '90834');
        expect(fillSpy).toHaveBeenCalledWith('dateOfService', '01/01/2024'); // First session
        expect(fillSpy).toHaveBeenCalledWith('chargeAmount', '150.00');

        // 2. Acceptance Criterion: Yes-loop adds one row at a time; subsequent rows date-only
        expect(chooseSpy).toHaveBeenCalledWith('yesRadio', 'Yes');
        expect(chooseSpy).toHaveBeenCalledTimes(2); // For session 2 and 3

        // Check date fields specifically
        const dateCalls = fillSpy.mock.calls.filter(call => call[0] === 'dateOfService');
        expect(dateCalls.length).toBe(3);
        expect(dateCalls[1][1]).toBe('01/08/2024'); // Second session
        expect(dateCalls[2][1]).toBe('01/15/2024'); // Third session

        const finalDateFields = document.querySelectorAll("input[placeholder*='mm/dd/yyyy' i]");
        expect(finalDateFields.length).toBe(3);
    });

    it('should adhere to the 18-session maximum', async () => {
        // --- Setup ---
        global.document = getServiceItemsPage(0).document;
        const logSpy = vi.spyOn(audit, 'logAudit');

        const largeBatch = { sessions: Array(25).fill({}).map((_, i) => ({ date: `01/${i + 1}/2024` })) };

        // --- Execution ---
        await handleServiceItemsStep(largeBatch);

        // --- Assertion ---
        expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Starting service items step for 18 sessions.'));
    });
});
