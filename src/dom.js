// src/dom.js

import { SELECTORS } from './selectors.js';
import { logAudit } from './audit.js';

// --- Custom Error for Desync ---
class ElementNotFoundError extends Error {
    constructor(message) {
        super(message);
        this.name = 'ElementNotFoundError';
    }
}

/**
 * Finds a form input element associated with a label containing the given text.
 * @param {string} labelText - The text to search for within a <label>.
 * @returns {HTMLElement|null} The associated input element or null if not found.
 */
function findInputByLabelText(labelText) {
    const labels = Array.from(document.querySelectorAll('label'));
    for (const label of labels) {
        if (label.textContent.trim().toLowerCase().includes(labelText.toLowerCase())) {
            if (label.htmlFor) {
                const element = document.getElementById(label.htmlFor);
                if (element) return element;
            }
             const nestedInput = label.querySelector('input, select, textarea');
            if (nestedInput) return nestedInput;
        }
    }
    return null;
}

/**
 * The core deterministic element finder, strictly following the v3.0 selector policy.
 * @param {string} key - The key from the SELECTORS map (e.g., 'memberId').
 * @param {HTMLElement} [scope=document] - Optional element to scope the search within.
 * @returns {Promise<HTMLElement>} The found DOM element.
 * @throws {ElementNotFoundError} If the element cannot be found after trying all strategies.
 */
async function findElement(key, scope = document) {
    const selector = SELECTORS[key];
    if (!selector) {
        throw new ElementNotFoundError(`Selector key "${key}" not found in map.`);
    }

    // 1. Find by Label Text
    if (selector.label) {
        for (const labelText of selector.label) {
            const element = findInputByLabelText(labelText);
            if (element) return element;
        }
    }

    // 2. Find by aria-label
    if (selector.aria) {
        for (const ariaText of selector.aria) {
            const element = scope.querySelector(`[aria-label*="${ariaText}" i]`);
            if (element) return element;
        }
    }
    
    // 3. Find by placeholder
    if (selector.placeholder) {
        for (const placeholderText of selector.placeholder) {
            const element = scope.querySelector(`[placeholder*="${placeholderText}" i]`);
            if (element) return element;
        }
    }

    throw new ElementNotFoundError(`Element for key "${key}" could not be found.`);
}


/**
 * Fills a form field with a given value, simulating user input.
 * @param {string} key - The selector key for the target field.
 * @param {string|number} value - The value to enter into the field.
 */
async function fillField(key, value) {
    const element = await findElement(key);
    element.value = value;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
    element.dispatchEvent(new Event('blur', { bubbles: true }));
    logAudit(`[DOM] Filled field '${key}'`, { [`${key}`]: value });
}

/**
 * Chooses a radio button or dropdown option by its visible text.
 * @param {string} key - The selector key for the fieldset/container.
 * @param {string} optionText - The visible text of the option to select.
 */
async function chooseOption(key, optionText) {
    const container = await findElement(key).then(el => el.closest('fieldset, div, p'));
    if (!container) throw new ElementNotFoundError(`Container for '${key}' not found.`);

    const radios = Array.from(container.querySelectorAll('input[type="radio"]'));
    for (const radio of radios) {
        const label = radio.closest('label')?.textContent.trim();
        if (label && label.toLowerCase().includes(optionText.toLowerCase())) {
            radio.click();
            logAudit(`[DOM] Chose option '${optionText}' for '${key}'`);
             return;
        }
    }
    throw new ElementNotFoundError(`Option '${optionText}' for '${key}' not found.`);
}


/**
 * Clicks the primary "Next" or "Continue" button on the page.
 */
async function clickNext() {
    const nextButton = await findElement('nextButton');
    nextButton.click();
    logAudit('[DOM] Clicked Next button.');
}

/**
 * Core of the 'advanceWaitVerify' guardrail. Waits for an element matching
 * the anchor text/regex to become visible.
 * @param {{text?: string, regex?: string}} anchor - The anchor object from the contract.
 * @param {number} timeout - Milliseconds to wait before failing.
 * @returns {Promise<boolean>} Resolves true on success.
 * @throws {Error} Throws on timeout, triggering pauseOnDesync.
 */
async function expectVisible(anchor, timeout = 10000) {
    const startTime = Date.now();
    const pattern = anchor.regex ? new RegExp(anchor.regex, 'i') : anchor.text.toLowerCase();

    return new Promise((resolve, reject) => {
        const intervalId = setInterval(() => {
            const elements = document.querySelectorAll('h1, h2, h3, h4, p, span, legend');
            for (const el of elements) {
                const text = el.textContent.trim().toLowerCase();
                const match = anchor.regex ? pattern.test(text) : text.includes(pattern);
                if (match) {
                    clearInterval(intervalId);
                    logAudit(`[EXPECT] Anchor found: "${el.textContent.trim()}"`);
                    resolve(true);
                     return;
                }
            }

            if (Date.now() - startTime > timeout) {
                clearInterval(intervalId);
                reject(new Error(`Timeout: Anchor "${pattern}" not visible after ${timeout}ms.`));
            }
        }, 500); // Poll every 500ms
    });
}