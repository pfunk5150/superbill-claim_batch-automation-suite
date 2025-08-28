// src/provider.js

import { logAudit } from './audit.js';
import { findElement, fillField, chooseOption } from './dom.js';

/**
 * A short delay utility.
 * @param {number} ms - Milliseconds to wait.
 */
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Implements the "two-attempts-then-manual" provider lookup policy.
 * @param {object} providerData - The static provider data object.
 * @throws {Error} If the manual form is not detected after two attempts.
 */
async function handleProviderStep(providerData) {
    logAudit('[PROVIDER] Starting provider lookup step.');

    await chooseOption('providerType', providerData['Provider Type']);

     // --- Lookup Phase ---
    for (let attempt = 1; attempt <= 2; attempt++) {
        logAudit(`[PROVIDER] Lookup attempt ${attempt}/2.`);
        
        await fillField('providerLastName', providerData['Last Name']);
        await fillField('providerCity', providerData['City']);
        await fillField('providerState', providerData['State']);

        const searchButton = await findElement('providerSearchButton');
        searchButton.click();
        
        await delay(1500); // Wait for the search to process.

        // Check if manual form has appeared.
        try {
            await findElement('providerTin'); // Use TIN as the detector field.
            logAudit('[PROVIDER] Manual entry form detected.');
            break; // Exit loop if manual form is found.
        } catch (e) {
            if (attempt === 2) {
                throw new Error('Provider manual entry form did not appear after 2 attempts.');
            }
        }
    }

    // --- Manual Fill Phase ---
    logAudit('[PROVIDER] Filling manual provider fields.');
    await fillField('providerTin', providerData['Provider Tax Identification Number (TIN)']);
    await fillField('providerNpi', providerData['National Provider Identification (NPI)']);
    await fillField('providerFirstName', providerData['First Name']);
    // Last name is already filled from the lookup phase.
    await fillField('providerAddress1', providerData['Address 1']);
    await fillField('providerCity', providerData['City']);
    await fillField('providerState', providerData['State']);
    await fillField('providerZip', providerData['ZIP']);

    logAudit('[PROVIDER] Provider step completed.');
}