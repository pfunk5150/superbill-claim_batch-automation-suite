// src/selectors.js

/**
 * @description Centralized map of all selectors, derived from selectors.map.json.
 * This is the single source of truth for identifying elements on the page,
 * enforcing a strict, maintainable, and deterministic selection policy.
 */
const SELECTORS = {
    // --- Buttons ---
    nextButton: {
        label: ["Next", "Continue"],
    },
    addServiceItemButton: {
        label: ["Add a Service Item"],
     },
    providerSearchButton: {
        label: ["Search", "Find Provider"],
    },
    yesRadio: {
        label: ["Yes"],
    },

    // --- Subscriber Info ---
    memberId: {
        label: ["Member ID", "Subscriber ID"],
        aria: ["member id", "subscriber id"],
    },
    dateOfBirth: {
        label: ["Subscriber's date of birth", "Date of Birth"],
        placeholder: ["MM/DD/YYYY", "mm/dd/yyyy"],
    },
    groupNumber: {
        label: ["Group Number"],
        aria: ["group number"],
    },

    // --- Provider Info (Lookup & Manual) ---
    providerLastName: {
        label: ["Last name"],
        aria: ["last name"],
    },
    providerFirstName: {
        label: ["First name"],
        aria: ["first name"],
    },
    providerTin: {
        label: ["Provider Tax Identification Number (TIN)", "Tax Identification Number (TIN)", "Tax ID"],
        aria: ["tax id", "tin"],
    },
    providerNpi: {
         label: ["National Provider Identification (NPI)"],
        aria: ["npi"],
    },
    providerAddress1: {
        label: ["Address 1", "Address line 1"],
        aria: ["address 1"],
     },
    providerCity: {
        label: ["City"],
        aria: ["city"],
    },
    providerState: {
        label: ["State"],
        aria: ["state"],
    },
    providerZip: {
         label: ["ZIP", "ZIP code"],
        aria: ["zip", "zip code", "postal"],
    },
    
    // --- Service Items ---
    diagnosisCode: {
        label: ["Diagnosis code(s) (ICD 10)"],
        placeholder: ["ICD 10"],
    },
    procedureCode: {
        label: ["Procedure code (CPT/HCPCS code)"],
        placeholder: ["CPT/HCPCS"],
    },
    units: {
        label: ["Units / quantity"],
        aria: ["units", "quantity"],
    },
    dateOfService: {
        label: ["Date of service"],
        placeholder: ["MM/DD/YYYY", "mm/dd/yyyy"],
    },
    chargeAmount: {
        label: ["Charge amount", "Fee amount"],
         placeholder: ["0.00", "$0.00"],
    },

    // --- Defaults & Radios ---
    patientType: {
        label: ["Patient type", "Submission is for"],
    },
    otherInsurance: {
        label: ["Other medical insurance"],
    },
    foreignCountry: {
        label: ["Foreign country"],
    },
    submissionType: {
        label: ["Submission type"],
    },
    serviceLocation: {
        label: ["Where were the services rendered?"],
    },
    providerType: {
        label: ["Individual provider or Provider group"],
    },
};