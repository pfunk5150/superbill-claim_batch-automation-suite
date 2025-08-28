// test/fixtures/data.js
const MOCK_PROVIDER_DATA = {
    "Provider Type": "Individual Provider",
    "First Name": "Allen",
    "Last Name": "Berger, Ph.D",
    "Provider Tax Identification Number (TIN)": "355444379",
    "National Provider Identification (NPI)": "1700226263",
    "Address 1": "5655 Lindero Canyon Rd",
    "City": "Westlake Village",
    "State": "CA",
    "ZIP": "91361"
};

const MOCK_BATCH_DATA = {
    sessions: [
        { date: '01/01/2024', cptCode: '90834', diagnosisCode: 'F4323', units: 1, charge: 150.00 },
        { date: '01/08/2024', cptCode: '90834', diagnosisCode: 'F4323', units: 1, charge: 150.00 },
        { date: '01/15/2024', cptCode: '90834', diagnosisCode: 'F4323', units: 1, charge: 150.00 },
    ]
};