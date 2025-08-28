/**
 * Google Apps Script - Smart Superbill Batch Generator v6.0
 * FIXED VERSION - Correct Amount Paid, Archive, 15-month check
 */

const CONFIG = {
  // Main project folder
  PROJECT_FOLDER: "Dr Berger Stuff",

  // Template and client info
  TEMPLATE_NAME: "pollasky_superbill_template_2025",
  CLIENT_NAME: "Amy Strand",
  OUTPUT_PREFIX: "Amy_Strand_Superbill_",

  // Source data
  CSV_FILENAME: "berger_session_datesdata_2024_150.csv",

  // Provider info
  PROVIDER: {
    name: "Allen Berger, Ph.D.",
    address1: "5655 Lindero Canyon Rd",
    address2: "Bldg. 500, Suite 517",
    city: "Westlake Village",
    state: "CA",
    zip: "91362",
    phone: "818-584-4795",
    license: "PSY12869",
    npi: "1700226263",
    ssn: "355-44-4379"
  },

  // Diagnosis info
  DIAGNOSIS: {
    code: "F43.23",
    description: "Adjustment Disorder with Mixed Emotional Features"
  },

  // CPT codes and fees
  CPT_CODES: {
    "90834": {
      description: "Individual Psychotherapy",
      fee: 150.00
    },
    "90847": {
      description: "Family Psychotherapy",
      fee: 150.00
    }
  },

  // Batching rules
  MAX_SESSIONS_PER_BATCH: 18,

  // Insurance timing
  MONTHS_CUTOFF: 15, // Sessions older than 15 months are flagged

  // Output options
  CREATE_SUPERBILLS: true,
  CREATE_AUTOMATION_FILES: true,
  CREATE_SUMMARY_REPORT: true
};

// Track flagged sessions globally
let flaggedSessions = [];

function generateSmartBatchesAndSuperbills() {
  console.log("🚀 Starting Smart Batch Generation v6.0");
  console.log("📁 Project folder: " + CONFIG.PROJECT_FOLDER);
  console.log("================================================");

  try {
    // Get project folder
    const projectFolder = getProjectFolder();

    // Archive previous run
    const archiveInfo = archivePreviousRun(projectFolder);
    if (archiveInfo) {
      console.log(`📦 Archived previous run to: ${archiveInfo.folderName}`);
    }

    // Load and validate data
    const sessionData = loadAndValidateSessionData();
    console.log(`✅ Loaded ${sessionData.length} sessions`);

    // Check for old sessions (15-month rule)
    flaggedSessions = checkSessionDates(sessionData);
    if (flaggedSessions.length > 0) {
      console.log(`⚠️ Found ${flaggedSessions.length} sessions older than 15 months`);
    }

    // Create smart batches
    const batches = createSmartBatches(sessionData);
    console.log(`📊 Created ${batches.length} optimized batches`);

    // Generate outputs
    const results = {
      superbills: [],
      automationFiles: [],
      summary: null
    };

    // Create output folder
    const outputFolderName = "Amy_Strand_Claims_" + getCurrentDateString();
    const outputFolder = getOrCreateSubfolder(projectFolder, outputFolderName);
    console.log(`📂 Output folder: ${outputFolderName}`);

    // Process each batch
    batches.forEach((batch, index) => {
      const batchNum = index + 1;
      console.log(`\n📋 Processing Batch ${batchNum}...`);

      if (CONFIG.CREATE_SUPERBILLS) {
        const superbill = createSuperbillFromBatch(batch, batchNum, outputFolder);
        results.superbills.push(superbill);
      }

      if (CONFIG.CREATE_AUTOMATION_FILES) {
        const automationFile = createAutomationDataFile(batch, batchNum, outputFolder);
        results.automationFiles.push(automationFile);
      }
    });

    // Generate summary report
    if (CONFIG.CREATE_SUMMARY_REPORT) {
      results.summary = createSummaryReport(batches, outputFolder);
    }

    // Create run manifest
    createRunManifest(outputFolder, results, batches, archiveInfo);

    // Display results
    displayResults(results, batches, archiveInfo);

  } catch (error) {
    console.error("❌ Error in batch generation:", error.toString());
    throw error;
  }
}

function createSuperbillFromBatch(batch, batchNum, folder) {
  try {
    // Find template
    const templateFile = findFileInProject(CONFIG.TEMPLATE_NAME);
    if (!templateFile) {
      throw new Error(`Template '${CONFIG.TEMPLATE_NAME}' not found`);
    }

    // Create copy
    const fileName = `${CONFIG.OUTPUT_PREFIX}Batch${batchNum}_CPT${batch.cptCode}_${batch.sessionCount}sessions`;
    const copiedFile = templateFile.makeCopy(fileName, folder);

    // Open document
    const doc = DocumentApp.openById(copiedFile.getId());
    const body = doc.getBody();

    // Calculate totals (Amount Paid = Fee for each session)
    const totalFee = batch.totalAmount;
    const totalPaid = batch.totalAmount; // Client paid full amount

    // Replace placeholders with actual values
    const replacements = {
      '{{BATCH_PERIOD}}': batch.dateRange,
      '{{SESSION_COUNT}}': batch.sessionCount.toString(),
      '{{BATCH_NUMBER}}': batchNum.toString(),
      '{{TOTAL_FEE}}': `$${totalFee.toFixed(2)}`,
      '{{TOTAL_PAID}}': `$${totalPaid.toFixed(2)}`,
      '{{CPT_DESCRIPTION}}': batch.cptDescription,
      '{{CPT_CODE}}': batch.cptCode
    };

    // Apply replacements
    Object.keys(replacements).forEach(placeholder => {
      try {
        body.replaceText(placeholder, replacements[placeholder]);
      } catch (e) {
        console.log(`Could not replace ${placeholder}: ${e.toString()}`);
      }
    });

    // Populate the session table with Amount Paid = Fee
    populateSessionTableFixed(body, batch);

    // Save document
    doc.saveAndClose();

    console.log(`✅ Created superbill: ${fileName}`);

    return {
      name: fileName,
      id: copiedFile.getId(),
      url: copiedFile.getUrl()
    };

  } catch (error) {
    console.error(`❌ Error creating batch ${batchNum}:`, error.toString());
    throw error;
  }
}

function populateSessionTableFixed(body, batch) {
  try {
    const tables = body.getTables();

    if (tables.length === 0) {
      console.warn("⚠️ No tables found - adding as text");
      addSessionsAsText(body, batch);
      return;
    }

    // Find the session table
    let sessionTable = null;
    for (let i = 0; i < tables.length; i++) {
      const table = tables[i];
      if (table.getNumRows() > 0) {
        const headerText = table.getRow(0).getText().toUpperCase();
        if (headerText.includes('DATE') && headerText.includes('SERVICE')) {
          sessionTable = table;
          break;
        }
      }
    }

    if (!sessionTable) {
      sessionTable = tables[0];
    }

    console.log(`   Found table with ${sessionTable.getNumRows()} rows`);

    // Clear existing data rows (keep header)
    for (let i = sessionTable.getNumRows() - 1; i > 0; i--) {
      sessionTable.removeRow(i);
    }

    // Add session data rows
    batch.sessions.forEach((session) => {
      const row = sessionTable.appendTableRow();

      // Date of Service
      row.appendTableCell(session.date);

      // Description
      row.appendTableCell(batch.cptDescription);

      // CPT Code
      row.appendTableCell(session.cptCode);

      // Fee
      row.appendTableCell(`$${session.fee.toFixed(2)}`);

      // Amount Paid - NOW EQUALS FEE
      row.appendTableCell(`$${session.fee.toFixed(2)}`);
    });

    // Add totals row
    const totalsRow = sessionTable.appendTableRow();
    totalsRow.appendTableCell('Totals:');
    totalsRow.appendTableCell('');
    totalsRow.appendTableCell('');

    // Total Fee
    totalsRow.appendTableCell(`$${batch.totalAmount.toFixed(2)}`);

    // Total Amount Paid - EQUALS TOTAL FEE
    totalsRow.appendTableCell(`$${batch.totalAmount.toFixed(2)}`);

    console.log(`   ✅ Added ${batch.sessions.length} sessions with Amount Paid = Fee`);

  } catch (error) {
    console.error(`❌ Error populating table: ${error.toString()}`);
    addSessionsAsText(body, batch);
  }
}

function checkSessionDates(sessions) {
  const flagged = [];
  const cutoffDate = new Date();
  cutoffDate.setMonth(cutoffDate.getMonth() - CONFIG.MONTHS_CUTOFF);

  console.log(`📅 Checking for sessions older than ${cutoffDate.toLocaleDateString()}`);

  sessions.forEach(session => {
    const sessionDate = new Date(session.date);
    if (sessionDate < cutoffDate) {
      flagged.push({
        date: session.date,
        rowNum: session.rowNum,
        cptCode: session.cptCode,
        monthsOld: Math.floor((new Date() - sessionDate) / (1000 * 60 * 60 * 24 * 30))
      });
    }
  });

  return flagged;
}

function archivePreviousRun(projectFolder) {
  try {
    // Look for existing Amy_Strand_Claims folders
    const folders = projectFolder.getFolders();
    let latestClaimsFolder = null;
    let latestDate = null;

    while (folders.hasNext()) {
      const folder = folders.next();
      const name = folder.getName();
      if (name.startsWith('Amy_Strand_Claims_')) {
        const dateStr = name.replace('Amy_Strand_Claims_', '');
        if (!latestDate || dateStr > latestDate) {
          latestDate = dateStr;
          latestClaimsFolder = folder;
        }
      }
    }

    if (!latestClaimsFolder) {
      console.log('📁 No previous run to archive');
      return null;
    }

    // Create archive folder
    const archiveFolder = getOrCreateSubfolder(projectFolder, 'Archive');
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
    const archiveName = `Run_${latestDate}_archived_${timestamp}`;

    // Move the folder to archive
    archiveFolder.addFolder(latestClaimsFolder);
    projectFolder.removeFolder(latestClaimsFolder);
    latestClaimsFolder.setName(archiveName);

    return {
      folderName: archiveName,
      originalName: `Amy_Strand_Claims_${latestDate}`,
      timestamp: timestamp
    };

  } catch (error) {
    console.error('⚠️ Could not archive previous run:', error.toString());
    return null;
  }
}

function createRunManifest(folder, results, batches, archiveInfo) {
  const manifest = {
    run_id: Utilities.getUuid(),
    timestamp: new Date().toISOString(),
    input_files: {
      template: CONFIG.TEMPLATE_NAME,
      csv: CONFIG.CSV_FILENAME
    },
    output_files: {
      superbills: results.superbills.map(s => s.name),
      automation_files: results.automationFiles.map(a => a.name),
      summary: results.summary ? results.summary.name : null
    },
    statistics: {
      total_batches: batches.length,
      total_sessions: batches.reduce((sum, b) => sum + b.sessionCount, 0),
      total_amount: batches.reduce((sum, b) => sum + b.totalAmount, 0),
      flagged_sessions: flaggedSessions.length
    },
    archive_info: archiveInfo,
    template_version: '2025',
    script_version: '6.0',
    notes: flaggedSessions.length > 0 ?
      `${flaggedSessions.length} sessions flagged as older than 15 months` :
      'All sessions within 15-month window'
  };

  const manifestBlob = Utilities.newBlob(
    JSON.stringify(manifest, null, 2),
    'application/json',
    'run_manifest.json'
  );

  folder.createFile(manifestBlob);
  console.log('📄 Created run manifest');
}

// Helper functions remain the same...
function getProjectFolder() {
  let folder;
  const folders = DriveApp.getFoldersByName(CONFIG.PROJECT_FOLDER);

  if (folders.hasNext()) {
    folder = folders.next();
  } else {
    folder = DriveApp.createFolder(CONFIG.PROJECT_FOLDER);
  }

  return folder;
}

function getOrCreateSubfolder(parentFolder, folderName) {
  const subfolders = parentFolder.getFoldersByName(folderName);

  if (subfolders.hasNext()) {
    return subfolders.next();
  } else {
    return parentFolder.createFolder(folderName);
  }
}

function findFileInProject(fileName) {
  const projectFolder = getProjectFolder();

  let files = projectFolder.getFilesByName(fileName);
  if (files.hasNext()) {
    return files.next();
  }

  const subfolders = projectFolder.getFolders();
  while (subfolders.hasNext()) {
    const subfolder = subfolders.next();
    files = subfolder.getFilesByName(fileName);
    if (files.hasNext()) {
      return files.next();
    }
  }

  files = DriveApp.getFilesByName(fileName);
  if (files.hasNext()) {
    const file = files.next();
    projectFolder.addFile(file);
    DriveApp.getRootFolder().removeFile(file);
    return file;
  }

  return null;
}

function getCurrentDateString() {
  const now = new Date();
  const month = (now.getMonth() + 1).toString().padStart(2, '0');
  const day = now.getDate().toString().padStart(2, '0');
  const year = now.getFullYear();
  return `${year}${month}${day}`;
}

function displayResults(results, batches, archiveInfo) {
  console.log("\n================================================");
  console.log("✅ BATCH GENERATION COMPLETE!");
  console.log("================================================");

  const totalSessions = batches.reduce((sum, b) => sum + b.sessionCount, 0);
  const totalAmount = batches.reduce((sum, b) => sum + b.totalAmount, 0);

  console.log(`\n📊 SUMMARY:`);
  console.log(`   Batches: ${batches.length}`);
  console.log(`   Sessions: ${totalSessions}`);
  console.log(`   Total: $${totalAmount.toFixed(2)}`);

  if (archiveInfo) {
    console.log(`\n📦 ARCHIVE:`);
    console.log(`   Archived: ${archiveInfo.originalName}`);
    console.log(`   To: Archive/${archiveInfo.folderName}`);
  }

  if (flaggedSessions.length > 0) {
    console.log(`\n⚠️ FLAGGED SESSIONS (older than 15 months):`);
    flaggedSessions.forEach(fs => {
      console.log(`   ${fs.date} - CPT ${fs.cptCode} (${fs.monthsOld} months old)`);
    });
  }

  console.log(`\n📁 Files created in: ${CONFIG.PROJECT_FOLDER}`);
  console.log("\n💡 Next: Use automation files with Tampermonkey script");
}

// Remaining helper functions...
function loadAndValidateSessionData() {
  const file = findFileInProject(CONFIG.CSV_FILENAME);

  if (!file) {
    throw new Error(`CSV file '${CONFIG.CSV_FILENAME}' not found`);
  }

  const csvContent = file.getBlob().getDataAsString();
  const lines = csvContent.trim().split('\n');
  const headers = lines[0].split(',').map(h => h.trim());

  const sessions = [];
  let skipped = 0;

  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;

    const values = lines[i].split(',');
    const session = {};

    headers.forEach((header, index) => {
      session[header] = values[index] ? values[index].trim().replace(/"/g, '') : '';
    });

    const dateValue = validateDate(session['DATE OF SERVICE'] || session['DATE OF SERVICE ']);

    if (!dateValue) {
      skipped++;
      continue;
    }

    let cptCode = session['CPT CODE']?.toString().replace('.0', '').trim() || '90834';

    sessions.push({
      rowNum: i + 1,
      date: dateValue,
      cptCode: cptCode,
      description: CONFIG.CPT_CODES[cptCode]?.description || 'Individual Psychotherapy',
      fee: 150.00,
      diagnosisCode: CONFIG.DIAGNOSIS.code
    });
  }

  console.log(`   Processed: ${sessions.length} sessions, Skipped: ${skipped}`);
  return sessions;
}

function validateDate(dateStr) {
  if (!dateStr) return null;

  dateStr = dateStr.replace(/['"]/g, '').trim();

  if (!dateStr || dateStr === '' || dateStr.toLowerCase().includes('holiday')) {
    return null;
  }

  // Handle MM/DD/YY format
  if (/^\d{1,2}\/\d{1,2}\/\d{2}$/.test(dateStr)) {
    const parts = dateStr.split('/');
    return `${parts[0].padStart(2, '0')}/${parts[1].padStart(2, '0')}/20${parts[2]}`;
  }

  // Handle MM/DD/YYYY format
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(dateStr)) {
    const parts = dateStr.split('/');
    return `${parts[0].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[2]}`;
  }

  return null;
}

function createSmartBatches(sessions) {
  const cptGroups = {};

  sessions.forEach(session => {
    if (!cptGroups[session.cptCode]) {
      cptGroups[session.cptCode] = [];
    }
    cptGroups[session.cptCode].push(session);
  });

  const batches = [];

  Object.keys(cptGroups).forEach(cptCode => {
    const group = cptGroups[cptCode];

    group.sort((a, b) => new Date(a.date) - new Date(b.date));

    for (let i = 0; i < group.length; i += CONFIG.MAX_SESSIONS_PER_BATCH) {
      const batchSessions = group.slice(i, Math.min(i + CONFIG.MAX_SESSIONS_PER_BATCH, group.length));

      batches.push({
        cptCode: cptCode,
        cptDescription: CONFIG.CPT_CODES[cptCode].description,
        sessions: batchSessions,
        dateRange: `${batchSessions[0].date} - ${batchSessions[batchSessions.length - 1].date}`,
        totalAmount: batchSessions.length * CONFIG.CPT_CODES[cptCode].fee,
        sessionCount: batchSessions.length
      });
    }
  });

  return batches;
}

function createAutomationDataFile(batch, batchNum, folder) {
  let csvContent = 'Date,CPT,Diagnosis,Charge,Units\n';

  batch.sessions.forEach(session => {
    csvContent += `${session.date},${session.cptCode},${CONFIG.DIAGNOSIS.code},${session.fee.toFixed(2)},1\n`;
  });

  const fileName = `Automation_Batch${batchNum}_CPT${batch.cptCode}.csv`;
  const blob = Utilities.newBlob(csvContent, 'text/csv', fileName);
  const file = folder.createFile(blob);

  console.log(`✅ Created automation file: ${fileName}`);

  return {
    name: fileName,
    id: file.getId(),
    url: file.getUrl(),
    sessionCount: batch.sessionCount
  };
}

function createSummaryReport(batches, folder) {
  try {
    const docName = `${CONFIG.CLIENT_NAME}_Claims_Summary_${getCurrentDateString()}`;
    const doc = DocumentApp.create(docName);
    const body = doc.getBody();

    // Title
    const title = body.appendParagraph('Insurance Claims Submission Summary');
    title.setHeading(DocumentApp.ParagraphHeading.HEADING1);
    title.setAlignment(DocumentApp.HorizontalAlignment.CENTER);

    body.appendParagraph(`Generated: ${new Date().toLocaleString()}`);
    body.appendParagraph(`Client: ${CONFIG.CLIENT_NAME}`);
    body.appendParagraph(`Provider: ${CONFIG.PROVIDER.name}`);

    // Add flagged sessions warning if any
    if (flaggedSessions.length > 0) {
      const warning = body.appendParagraph(`⚠️ WARNING: ${flaggedSessions.length} sessions are older than 15 months and may not be reimbursable`);
      warning.setBold(true);
      warning.setForegroundColor('#FF0000');
    }

    body.appendHorizontalRule();

    // Batch summary
    body.appendParagraph('BATCH SUMMARY').setHeading(DocumentApp.ParagraphHeading.HEADING2);

    let totalSessions = 0;
    let totalAmount = 0;

    batches.forEach((batch, index) => {
      const batchText = `Batch ${index + 1}: CPT ${batch.cptCode} - ${batch.sessionCount} sessions - ${batch.dateRange} - $${batch.totalAmount.toFixed(2)}`;
      const para = body.appendParagraph(batchText);

      // Mark batches containing flagged sessions
      const hasFlagged = batch.sessions.some(s =>
        flaggedSessions.some(f => f.date === s.date)
      );
      if (hasFlagged) {
        para.setForegroundColor('#FF6600');
      }

      totalSessions += batch.sessionCount;
      totalAmount += batch.totalAmount;
    });

    body.appendParagraph('');
    body.appendParagraph(`TOTAL SESSIONS: ${totalSessions}`);
    body.appendParagraph(`TOTAL AMOUNT: $${totalAmount.toFixed(2)}`);

    // List flagged sessions
    if (flaggedSessions.length > 0) {
      body.appendPageBreak();
      body.appendParagraph('FLAGGED SESSIONS (Older than 15 months)').setHeading(DocumentApp.ParagraphHeading.HEADING2);

      flaggedSessions.forEach(fs => {
        body.appendListItem(`${fs.date} - CPT ${fs.cptCode} - ${fs.monthsOld} months old`);
      });
    }

    // Save and move to folder
    doc.saveAndClose();
    const file = DriveApp.getFileById(doc.getId());
    folder.addFile(file);
    DriveApp.getRootFolder().removeFile(file);

    console.log('✅ Created summary report with flagged session warnings');

    return {
      name: doc.getName(),
      id: doc.getId(),
      url: doc.getUrl()
    };

  } catch (error) {
    console.error('❌ Error creating summary:', error.toString());
    return { name: 'Summary failed', id: '', url: '' };
  }
}

function addSessionsAsText(body, batch) {
  body.appendParagraph('SESSION DETAILS:');
  batch.sessions.forEach((session, index) => {
    // Amount Paid = Fee for text fallback too
    body.appendParagraph(`${index + 1}. ${session.date} - ${batch.cptDescription} (${session.cptCode}) - Fee: $${session.fee.toFixed(2)} - Paid: $${session.fee.toFixed(2)}`);
  });
  body.appendParagraph(`TOTAL: $${batch.totalAmount.toFixed(2)} (Fully Paid)`);
}
