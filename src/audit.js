// src/audit.js

// Pre-compiled list of keys to mask, including a regex for dates.
const PHI_KEYS_TO_MASK = ['memberid', 'subscriberid', 'npi', 'ssn', 'tin', 'taxid'];
const DATE_REGEX = /\b\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\b/g;
const MASK = '*********';

/**
 * Sanitizes a value if its corresponding key is a known PHI field.
 * @param {string} key - The key of the value to check.
 * @param {*} value - The value to potentially sanitize.
 * @returns {string} The sanitized value.
 */
function sanitize(key, value) {
    if (typeof value === 'string' && DATE_REGEX.test(value)) {
        return MASK;
    }
    if (PHI_KEYS_TO_MASK.includes(key.toLowerCase())) {
        return MASK;
    }
    return value;
}

/**
 * The single, safe entry point for all logging. Automatically masks PHI.
 * @param {string} message - The log message.
 * @param {object} [data={}] - An optional data object to include in the log.
 * @param {'info'|'error'|'warn'} [level='info'] - The log level.
 */
function logAudit(message, data = {}, level = 'info') {
    let logMessage = message;
    if (data && Object.keys(data).length > 0) {
        const sanitizedData = Object.entries(data)
            .map(([key, value]) => `${key}: ${sanitize(key, value)}`)
            .join(', ');
        logMessage += ` | { ${sanitizedData} }`;
    }
    
    // In a real script, this would also write to the Tampermonkey UI panel.
    console[level](`[BMAD-AUDIT] ${logMessage}`);
}