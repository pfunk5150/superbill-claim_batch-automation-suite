// test/audit.test.js
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { logAudit } from '../src/audit.js';

describe('Audit Module', () => {
    let consoleSpy;

    beforeEach(() => {
        // Spy on console.info to capture log output without printing to the test runner console
        consoleSpy = vi.spyOn(console, 'info').mockImplementation(() => { });
    });

    afterEach(() => {
        consoleSpy.mockRestore();
    });

    it('should log a simple message without data', () => {
        logAudit('System initialized');
        expect(consoleSpy).toHaveBeenCalledWith('[BMAD-AUDIT] System initialized');
    });

    it('should correctly mask known PHI keys in a data object', () => {
        const sensitiveData = {
            memberId: '123456789',
            npi: '9876543210',
            tin: '112233445',
            ssn: '555001111',
            userName: 'JohnDoe',
        };
        logAudit('User data processed', sensitiveData);
        expect(consoleSpy).toHaveBeenCalledWith(
            '[BMAD-AUDIT] User data processed | { memberId: *********, npi: *********, tin: *********, ssn: *********, userName: JohnDoe }'
        );
    });

    it('should correctly mask date strings in MM/DD/YYYY format', () => {
        const dateData = {
            dateOfBirth: '01/15/1990',
            serviceDate: '12/25/2023',
            notes: 'Appointment on 03-04-24'
        };
        logAudit('Date information', dateData);
        expect(consoleSpy).toHaveBeenCalledWith(
            '[BMAD-AUDIT] Date information | { dateOfBirth: *********, serviceDate: *********, notes: Appointment on 03-04-24 }'
        );
    });

    it('should not mask non-PHI data', () => {
        const nonSensitiveData = {
            cptCode: '90834',
            units: 1,
            charge: 150.00,
            stepName: 'providerInfo'
        };
        logAudit('Processing item', nonSensitiveData);
        expect(consoleSpy).toHaveBeenCalledWith(
            '[BMAD-AUDIT] Processing item | { cptCode: 90834, units: 1, charge: 150, stepName: providerInfo }'
        );
    });
});
