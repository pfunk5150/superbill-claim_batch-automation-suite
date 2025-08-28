// src/state.js

import { logAudit } from './audit.js';
import { getStepContract } from './contract.js';
import { clickNext } from './dom.js';
import { handleProviderStep } from './provider.js';
import { handleServiceItemsStep } from './session.js';
// ... other handler imports

// --- Core State Machine ---
const automationMachine = {
    // Defines the sequence of operations from contract.json.
    steps: [
        'emailVerification',
        'subscriberInfo',
        'patientInfo',
         'payerInfo',
        'submissionType',
        'providerInfo',
        'serviceItems',
        'attachments',
        'review'
    ],

    // The current state of the automation.
    state: {
        currentStepIndex: 0,
        isRunning: false,
        isPaused: false,
        errors: [],
        context: {} // Holds batch data, provider data, etc.
    },

    // A utility to wait for an element to be visible.
    // This is the core of the 'advanceWaitVerify' guardrail.
    async expect(anchor, timeout = 10000) {
        // ... implementation to poll for the anchor element ...
        // Throws an error on timeout, triggering 'pauseOnDesync'.
        logAudit(`[EXPECT] Verifying anchor for step: ${this.steps[this.state.currentStepIndex]}`);
        // Placeholder for actual implementation in dom.js
        if (!anchor) {
            throw new Error(`Anchor for step not found.`);
        }
        return true;
    },

    // The main execution loop.
    async run(batchData, providerData) {
        this.state.isRunning = true;
        this.state.context = { batch: batchData, provider: providerData };
        
        while (this.state.currentStepIndex < this.steps.length && this.state.isRunning) {
            if (this.state.isPaused) {
                logAudit('[STATE] Automation is paused. Waiting...');
                await new Promise(resolve => setTimeout(resolve, 2000));
                continue;
            }

            const currentStepName = this.steps[this.state.currentStepIndex];
            
            try {
                 logAudit(`[STATE] Entering step: ${currentStepName}`);
                
                const stepContract = getStepContract(currentStepName);
                if (!stepContract) throw new Error(`Contract not found for step: ${currentStepName}`);

                // 1. VERIFY: Wait for the step's anchor to be visible.
                 await this.expect(stepContract.anchor);

                // 2. EXECUTE: Call the specific handler for this step.
                const completed = await stepHandlers[currentStepName](this.state.context);

                // For human-only steps, pause execution.
                if (stepContract.mode === 'human_only' || stepContract.mode === 'manual_pause') {
                    this.state.isPaused = true;
                    this.state.isRunning = false;
                    logAudit(`[STATE] Paused for manual user action at step: ${currentStepName}`);
                    continue;
                 }
                
                // 3. ADVANCE: Click the 'Next' button and move to the next state.
                await clickNext();
                logAudit(`[STATE] Completed step: ${currentStepName}`);
                 this.state.currentStepIndex++;

            } catch (error) {
                this.state.isRunning = false;
                this.state.isPaused = true;
                this.state.errors.push(error.message);
                logAudit(`[ERROR] Pausing on desync at step '${currentStepName}': ${error.message}`, 'error');
             }
        }
        
        if (!this.state.isPaused) {
            logAudit('[STATE] Automation sequence finished.');
         }
        this.state.isRunning = false;
    }
};

// Handlers for each step, mapping step names to functions.
const stepHandlers = {
    emailVerification: async (context) => { logAudit('[MANUAL] Awaiting email verification.'); return true; },
    subscriberInfo: async (context) => { /* Fill static fields */ },
    patientInfo: async (context) => { /* Choose default patient type */ },
    payerInfo: async (context) => { /* Choose default insurance option */ },
    submissionType: async (context) => { /* Choose default submission type */ },
    providerInfo: async (context) => handleProviderStep(context.provider),
    serviceItems: async (context) => handleServiceItemsStep(context.batch),
    attachments: async (context) => { logAudit('[SKIP] Skipping optional attachments step.'); return true; },
    review: async (context) => { logAudit('[HALT] Reached final review page. User must submit manually.'); return true; },
};