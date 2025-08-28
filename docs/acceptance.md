- **Each step follows:** anchor → fill/verify → clickNext → next anchor, strictly.
- **Provider lookup:** Exactly two search attempts on name/city/state—then manual entry fieldset must be filled.
- **Session items:** First row uses all batch fields; each additional row entered via “Yes” loop, date field only, up to limit of 18.
- **Selectors:** Label- or aria-label-first, never :contains().
- **Safety:** Script cannot programmatically click Submit—must leave review/submit page for user only.
- **Logging:** All actions and events logged, masking PHI in logs, but not in UI or on form.



#### **Acceptance Criteria to Test Mapping**

| Acceptance Criterion | Primary Test File  | Key Assertion                                                                                                                                   |
|:---------------------|:-------------------|:------------------------------------------------------------------------------------------------------------------------------------------------|
| Step Navigation      | `state.test.js`    | Machine advances state only after `expectVisible` resolves.                                                                                     |
| Provider Lookup      | `provider.test.js` | Audit log shows 2 search clicks; `fillField` is called for all manual fields.                                                                   |
| Session Handling     | `session.test.js`  | Loop runs N-1 times; `fillField` is called for *all* first-row fields once, and only for `dateOfService` N-1 times on the *last* visible input. |
| Audit Trail          | `audit.test.js`    | Assert that log output for a sample PHI object contains only masked values.                                                                     |

---

### **Move 3: Implementation Next Steps**

With the architecture defined and the state machine nucleus in place, I will now proceed with **Move 3**.

My next output will contain the fully implemented `selectors.js` and `dom.js` files. This will establish the foundational layer for all subsequent modules.
