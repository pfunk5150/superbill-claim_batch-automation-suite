# Runbook: UHC Automation Script v3.0

This document provides instructions to install, test, and run the `tampermonkey-v3.0-patched.js` script.

## 1. Installation

1.  **Open Tampermonkey:** In your browser, open the Tampermonkey extension's dashboard.
2.  **Create New Script:** Click the `+` tab to create a new user script.
3.  **Paste Code:** Delete the default template and paste the entire contents of `tampermonkey-v3.0-patched.js` into the editor.
4.  **Save:** Click `File -> Save` or press `Ctrl+S`.
5.  **Enable:** Ensure the script is enabled in the Tampermonkey dashboard.

## 2. Running the Test Suite (Verification)

This script includes a full suite of headless tests to verify its logic before use.

**Prerequisites:**
* Node.js (v18 or newer)
* npm

**Setup:**
1.  Create a new directory for this project.
2.  Save all the `.js` files from the `src/` and `test/` directories.
3.  Create a `package.json` file with the following content:
    ```json
    {
      "name": "uhc-automation-tests",
      "version": "1.0.0",
      "type": "module",
      "scripts": {
        "test": "vitest"
      },
      "devDependencies": {
        "jsdom": "^24.0.0",
        "vitest": "^1.0.0"
      }
    }
    ```
4.  Run the setup command in your terminal:
    ```bash
    npm install
    ```

**Execution:**
1.  Run the test suite from your terminal:
    ```bash
    npm test
    ```
2.  **Expected Output:** All tests for `audit`, `provider`, and `session` modules should pass. This confirms the core logic is functioning according to the v3.0 contract.

## 3. Safe Usage

1.  Navigate to the [UHC Direct Medical Reimbursement Form](https://memberforms.uhc.com/DirectMedicalReimbursement.html).
2.  The "UHC Claim Automation Pro" panel will appear.
3.  Paste your CSV data and follow the UI prompts.
4.  The automation will pause at any manual step (like email verification) and at the final "Review and Submit" page.
5.  **NEVER** leave the script running unattended. **ALWAYS** manually review the form before clicking the final "Submit Claim" button.

## 4. Rollback

If you encounter issues, you can safely roll back:
1.  In the Tampermonkey dashboard, disable the v3.0 script.
2.  Re-install and enable the original v2.0 script.