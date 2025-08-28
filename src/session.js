// src/session.js

import { logAudit } from './audit.js';
import { findElement, fillField, chooseOption } from './dom.js';

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const MAX_SESSIONS = 18;

/**
 * Implements the "Yes-driven" loop for adding service items.
 * @param {object} batchData - The batch data containing an array of sessions.
 */
async function handleServiceItemsStep(batchData) {
    const sessions = batchData.sessions.slice(0, MAX_SESSIONS);
    logAudit(`[SESSION] Starting service items step for ${sessions.length} sessions.`);

    if (sessions.length === 0) return;

    //  --- First Row ---
    logAudit('[SESSION] Filling first service item.');
    const addButton = await findElement('addServiceItemButton');
    addButton.click();
    await delay(500);

    const firstSession = sessions[0];
    await fillField('diagnosisCode', firstSession.diagnosisCode);
    await fillField('procedureCode', firstSession.cptCode);
    await fillField('units', firstSession.units);
    await fillField('dateOfService', firstSession.date);
    await fillField('chargeAmount', firstSession.charge.toFixed(2));

    // --- Subsequent Rows Loop ---
    for (let i = 1; i < sessions.length; i++) {
        const session = sessions[i];
        const currentRow = i + 1;
        logAudit(`[SESSION] Adding subsequent session #${currentRow}.`);
        
        const currentFieldCount = document.querySelectorAll("input[placeholder*='mm/dd/yyyy' i]").length;

        const subsequentAddButton = await findElement('addServiceItemButton');
        subsequentAddButton.click();
        await delay(500);
        
         await chooseOption('yesRadio', 'Yes');
        await delay(500);

        // CRITICAL WAIT: Ensure a new date field has been added.
        await new Promise((resolve, reject) => {
            const timeout = 5000;
            const pollInterval = 250;
            let elapsedTime = 0;
             const intervalId = setInterval(() => {
                const newFieldCount = document.querySelectorAll("input[placeholder*='mm/dd/yyyy' i]").length;
                if (newFieldCount === currentFieldCount + 1) {
                    clearInterval(intervalId);
                    resolve();
                 }
                elapsedTime += pollInterval;
                if (elapsedTime >= timeout) {
                    clearInterval(intervalId);
                    reject(new Error(`Timeout waiting for new date field for session ${currentRow}.`));
                 }
            }, pollInterval);
        });

        // SCOPED FILL: Find the last date input on the page and fill it.
        const allDateFields = document.querySelectorAll("input[placeholder*='mm/dd/yyyy' i]");
        const targetDateField = allDateFields[allDateFields.length - 1];
        
        targetDateField.value = session.date;
         targetDateField.dispatchEvent(new Event('input', { bubbles: true }));
        targetDateField.dispatchEvent(new Event('change', { bubbles: true }));
        logAudit(`[SESSION] Filled date for session #${currentRow}`, { dateOfService: session.date });
    }
    
    logAudit('[SESSION] Service items step completed.');
}