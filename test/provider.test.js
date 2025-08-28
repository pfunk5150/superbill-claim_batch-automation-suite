// test/provider.test.js
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { handleProviderStep } from '../src/provider.js';
import * as dom from '../src/dom.js';
import * as audit from '../src/audit.js';
import { getProviderLookupPage, getProviderManualPage } from './fixtures/dom.js';
import { MOCK_PROVIDER_DATA } from './fixtures/data.js';

describe('Provider Module', () => {

    beforeEach(() => {
        // Reset spies before each test
        vi.restoreAllMocks();
    });

    it('should follow the "two-attempts-then-manual" flow correctly', async () => {
        // --- Setup ---
        const domWindow = getProviderLookupPage();
        global.document = domWindow.document;

        const logSpy = vi.spyOn(audit, 'logAudit');
        const fillSpy = vi.spyOn(dom, 'fillField');
        const clickSpy = vi.spyOn(dom.findElement('providerSearchButton'), 'click');

        // Mock findElement for providerTin to fail the first time, succeed the second
        let tinFindCount = 0;
        vi.spyOn(dom, 'findElement').mockImplementation(async (key) => {
            if (key === 'providerTin') {
                tinFindCount++;
                if (tinFindCount > 1) {
                    // Simulate manual page is loaded
                    global.document = getProviderManualPage().document;
                    return document.querySelector('label:contains("Tax ID")'); // a placeholder element
                }
                throw new dom.ElementNotFoundError('Element not found');
            }
            // Return actual elements from JSDOM for other keys
            return dom.findElement(key);
        });

        // --- Execution ---
        await handleProviderStep(MOCK_PROVIDER_DATA);

        // --- Assertions ---
        // 1. Acceptance Criterion: Exactly 2 lookup submits
        expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Lookup attempt 1/2'));
        expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Lookup attempt 2/2'));
        expect(clickSpy).toHaveBeenCalledTimes(2);

        // 2. Acceptance Criterion: Manual fields fully populated
        expect(fillSpy).toHaveBeenCalledWith('providerTin', MOCK_PROVIDER_DATA['Provider Tax Identification Number (TIN)']);
        expect(fillSpy).toHaveBeenCalledWith('providerNpi', MOCK_PROVIDER_DATA['National Provider Identification (NPI)']);
        expect(fillSpy).toHaveBeenCalledWith('providerFirstName', MOCK_PROVIDER_DATA['First Name']);
        expect(fillSpy).toHaveBeenCalledWith('providerAddress1', MOCK_PROVIDER_DATA['Address 1']);
    });

    it('should throw an error if the manual form never appears', async () => {
        // --- Setup ---
        global.document = getProviderLookupPage().document;

        // Mock findElement to always fail for the detector field
        vi.spyOn(dom, 'findElement').mockImplementation(async (key) => {
            if (key === 'providerTin') {
                throw new dom.ElementNotFoundError('Element not found');
            }
            return dom.findElement(key);
        });

        // --- Execution & Assertion ---
        await expect(handleProviderStep(MOCK_PROVIDER_DATA))
            .rejects.toThrow('Provider manual entry form did not appear after 2 attempts.');
    });
});
