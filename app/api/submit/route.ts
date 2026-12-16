import { NextResponse } from 'next/server';
import { google } from 'googleapis';
import nodemailer from 'nodemailer';
import { requiresMaterialPurpose } from '../../material-purpose';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    
    // Grab the values dynamically covering potential key naming variations
    const jiraTicketNo = body.jiraTicketNumber || body.jiraTicketNo || body.jiraTicket || '';
    const rawManualMobile = body.supervisorMobile || body.supervisorContact || body.mobile || '';
    
    const { supervisor, location, expectedReturn, issuedTo, items, formClass } = body;

    if (!supervisor || !items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ success: false, error: 'Missing or invalid required information.' }, { status: 400 });
    }

    const missingPurpose = items.find(item => requiresMaterialPurpose(formClass, item?.itemName) &&
      (typeof item.materialPurpose !== 'string' || !item.materialPurpose.trim()));
    if (missingPurpose) {
      return NextResponse.json({ success: false, error: `Enter the purpose of material for ${missingPurpose.itemName}.` }, { status: 400 });
    }

    const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
    let privateKey = process.env.GOOGLE_PRIVATE_KEY;
    const spreadsheetId = process.env.GOOGLE_SHEET_ID;

    if (!privateKey || !email || !spreadsheetId) throw new Error('Missing environment configuration keys.');
    
    privateKey = privateKey.startsWith('"') && privateKey.endsWith('"') ? privateKey.slice(1, -1) : privateKey;
    privateKey = privateKey.replace(/\\n/g, '\n');

    const auth = new google.auth.GoogleAuth({
      credentials: { client_email: email, private_key: privateKey },
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    const sheets = google.sheets({ version: 'v4', auth });

    // ===================================================================================
    // 🔍 SUPERVISOR MOBILE NUMBER RESOLUTION LOGIC
    // ===================================================================================
    let supervisorMobile = String(rawManualMobile).trim();

    // If Civil Dept is selected, attempt to auto-populate contact from Master Stock sheet
    const isCivilDept = String(issuedTo).toLowerCase().includes('civil');
    
    if (isCivilDept) {
      try {
        const masterStockResponse = await sheets.spreadsheets.values.get({
          spreadsheetId,
          range: `'Tools and Machines Master Stock'!1:500`, 
        });
        const masterRows = masterStockResponse.data.values || [];
        
        if (masterRows.length > 1) {
          const masterHeaders = masterRows[1].map(h => String(h).trim().toLowerCase());
          const supNameIdx = masterHeaders.findIndex(h => h.includes('supervisor name') || h === 'supervisor');
          const supContactIdx = masterHeaders.findIndex(h => h.includes('supervisor contact') || h.includes('contact') || h.includes('mobile'));

          if (supNameIdx !== -1 && supContactIdx !== -1) {
            const matchedRow = masterRows.slice(2).find(row => {
              const cellValue = row[supNameIdx] ? String(row[supNameIdx]).trim().toLowerCase() : '';
              const searchValue = String(supervisor).trim().toLowerCase();
              return cellValue === searchValue;
            });
            
            if (matchedRow && matchedRow[supContactIdx]) {
              supervisorMobile = String(matchedRow[supContactIdx]).trim();
            }
          }
        }
      } catch (lookupError) {
        console.error("Failed to fetch contact from Tools and Machines Master Stock lookup system:", lookupError);
      }
    }

    // ===================================================================================
    // 📅 TIME STAMP GENERATION (IST)
    // ===================================================================================
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-IN', { 
      timeZone: 'Asia/Kolkata', 
      day: '2-digit', 
      month: 'short', 
      year: 'numeric', 
      hour: '2-digit', 
      minute: '2-digit', 
      second: '2-digit', 
      hour12: false 
    }).formatToParts(now);

    const d = parts.find(p => p.type === 'day')?.value || '01';
    const m = parts.find(p => p.type === 'month')?.value || 'Jan';
    const y = parts.find(p => p.type === 'year')?.value || '2026';
    const hr = parts.find(p => p.type === 'hour')?.value || '00';
    const min = parts.find(p => p.type === 'minute')?.value || '00';
    const sec = parts.find(p => p.type === 'second')?.value || '00';

    const timestamp = `${d}/${m}/${y} ${hr}:${min}:${sec}`;

    // ===================================================================================
    // 📝 SHEET DYNAMIC APPEND FUNCTION
    // ===================================================================================
    async function appendToSheetDynamic(
      sheetName: string, 
      targetItems: any[], 
      meta: { supervisor: string; supervisorMobile: string; location?: string; issuedTo?: string; expectedReturn?: string; jiraTicketNo?: string }
    ) {
      if (targetItems.length === 0) return;

      const headerResponse = await sheets.spreadsheets.values.get({ spreadsheetId, range: `${sheetName}!1:2` });
      const rows = headerResponse.data.values || [];
      
      let headers: any[] = rows[0] || [];
      if (rows.length > 1) {
        const row1Str = JSON.stringify(rows[0]).toLowerCase();
        const row2Str = JSON.stringify(rows[1]).toLowerCase();
        
        if (row2Str.includes('timestamp') || row2Str.includes('supervisor') || row2Str.includes('issued to') || row2Str.includes('jira')) {
          headers = rows[1];
        }
      }

      const cleanHeaders = headers.map(h => String(h).trim().toLowerCase().replace(/\s+/g, ' '));

      const idxSNo = cleanHeaders.findIndex(h => h.includes('s. no') || h.includes('s.no') || h === 'sl');
      const idxTimestamp = cleanHeaders.indexOf('timestamp');
      const idxSupervisor = cleanHeaders.findIndex(h => h.includes('supervisor name') || h === 'supervisor');
      
      // Targets headers like "Supervisor Mobile Number", "Mobile Number", "Contact No", etc.
      const idxMobile = cleanHeaders.findIndex(h => 
        h.includes('supervisor mobile') || 
        h.includes('mobile number') || 
        h.includes('mobile') || 
        h.includes('phone') || 
        h.includes('contact')
      );
      
      const idxLocation = cleanHeaders.indexOf('location');
      const idxIssuedTo = cleanHeaders.findIndex(h => h.includes('issued to'));
      const idxItemName = cleanHeaders.findIndex(h => h.includes('name') && (h.includes('tool') || h.includes('machine') || h.includes('item')));
      const idxQuantity = cleanHeaders.indexOf('quantity');
      const idxReturn = cleanHeaders.findIndex(h => h.includes('return'));
      const idxPurpose = sheetName === 'Consumables' ? cleanHeaders.indexOf('purpose of material') : -1;
      if (idxPurpose === -1 && targetItems.some(item => requiresMaterialPurpose(formClass, item.itemName))) {
        throw new Error('The Consumables sheet is missing the Purpose of Material column.');
      }
      
      const idxJira = cleanHeaders.findIndex(h => 
        h.includes('jira ticket number') || 
        h.includes('jira ticket no') || 
        h.includes('jira ticket') || 
        h === 'jira'
      );

      const rowsToAppend = targetItems.map((item: any) => {
        const maxIndex = Math.max(0, idxSNo, idxTimestamp, idxSupervisor, idxMobile, idxLocation, idxIssuedTo, idxItemName, idxQuantity, idxReturn, idxJira, idxPurpose);
        const rowData = new Array(maxIndex + 1).fill('');

        if (idxSNo !== -1) rowData[idxSNo] = '=ROW()-1';
        if (idxTimestamp !== -1) rowData[idxTimestamp] = timestamp;
        if (idxSupervisor !== -1) rowData[idxSupervisor] = String(meta.supervisor).trim();
        if (idxMobile !== -1) rowData[idxMobile] = String(meta.supervisorMobile).trim(); 
        if (idxLocation !== -1) rowData[idxLocation] = String(meta.location || '').trim();
        if (idxIssuedTo !== -1) rowData[idxIssuedTo] = String(meta.issuedTo || '').trim();
        if (idxItemName !== -1) rowData[idxItemName] = String(item.itemName || 'Unknown').trim();
        if (idxQuantity !== -1) rowData[idxQuantity] = Number(item.quantity) || 1;
        if (idxReturn !== -1) rowData[idxReturn] = String(meta.expectedReturn || '').trim();
        if (idxJira !== -1) rowData[idxJira] = String(meta.jiraTicketNo || '').trim();
        if (idxPurpose !== -1 && requiresMaterialPurpose(formClass, item.itemName)) {
          // Keep the purpose as text while allowing the existing serial number formula.
          rowData[idxPurpose] = `'${item.materialPurpose}`;
        }

        return rowData;
      });

      await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: `${sheetName}!A:AZ`, 
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: rowsToAppend },
      });
    }

    const metaArgs = { supervisor, supervisorMobile, location, expectedReturn, issuedTo, jiraTicketNo };

    // Match output destinations cleanly
    if (formClass === 'consumable') {
      await appendToSheetDynamic('Consumables', items, metaArgs);
    } else if (formClass === 'raw_materials') {
      await appendToSheetDynamic('Raw Materials', items, metaArgs); 
    } else {
      const toolItems = items.filter((item: any) => !String(item.type).toLowerCase().includes('machine'));
      const machineItems = items.filter((item: any) => String(item.type).toLowerCase().includes('machine'));
      await Promise.all([
        appendToSheetDynamic('Tools', toolItems, metaArgs), 
        appendToSheetDynamic('Machines', machineItems, metaArgs)
      ]);
    }

    // ==========================================
    // 📧 EMAIL DISPATCHER 
    // ==========================================
    try {
      const managerEmail = "ishaengg.warehouse@sadhguru.org"; 
      const senderEmail = process.env.ALERT_EMAIL_USER;       
      const senderPass = process.env.ALERT_EMAIL_PASS;       

      if (senderEmail && senderPass && managerEmail) {
        const transporter = nodemailer.createTransport({
          service: 'gmail',
          auth: { user: senderEmail, pass: senderPass }
        });

        let formTypeName = 'Returnables';
        if (formClass === 'consumable') formTypeName = 'Consumables';
        if (formClass === 'raw_materials') formTypeName = 'Raw Materials';

        const itemRowsHtml = items.map((i: any) => 
          `<li><strong>[${i.type || formTypeName}]</strong> ${i.itemName || 'Unknown Item'} — Qty: ${i.quantity || 1}</li>`
        ).join('');

        const mailOptions = {
          from: `"Material Portal Alert" <${senderEmail}>`,
          to: managerEmail,
          subject: `⚠️ New ${formTypeName} Request Submitted - ${supervisor}`,
          html: `
            <div style="font-family: sans-serif; padding: 20px; color: #333; max-width: 600px; border: 1px solid #eee; border-radius: 8px;">
              <h2 style="color: #1e3a8a; border-bottom: 1px solid #eee; padding-bottom: 10px; margin-top: 0;">Material Issue Notification</h2>
              <p>A new form log has been recorded with the following details:</p>
              <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
                <tbody>
                  <tr><td style="padding: 6px 0; font-weight: bold; width: 150px;">Form Type:</td><td>${formTypeName}</td></tr>
                  <tr><td style="padding: 6px 0; font-weight: bold;">Supervisor:</td><td>${supervisor}</td></tr>
                  <tr><td style="padding: 6px 0; font-weight: bold;">Mobile Line:</td><td>${supervisorMobile || 'N/A'}</td></tr>
                  <tr><td style="padding: 6px 0; font-weight: bold;">Site Location:</td><td>${location || 'N/A'}</td></tr>
                  <tr><td style="padding: 6px 0; font-weight: bold;">Issued To:</td><td>${issuedTo || 'N/A'}</td></tr>
                  <tr><td style="padding: 6px 0; font-weight: bold;">Expected Return:</td><td>${expectedReturn || 'N/A'}</td></tr>
                  <tr><td style="padding: 6px 0; font-weight: bold;">Jira Ticket:</td><td>${jiraTicketNo || 'N/A'}</td></tr>
                  <tr><td style="padding: 6px 0; font-weight: bold;">Timestamp:</td><td>${timestamp}</td></tr>
                </tbody>
              </table>
              <h4 style="color: #475569; margin-bottom: 8px; margin-top: 0;">Items Requested:</h4>
              <ul style="padding-left: 20px; line-height: 1.6; margin-top: 0;">
                ${itemRowsHtml}
              </ul>
              <hr style="border: 0; border-top: 1px solid #eee; margin-top: 25px;" />
              <p style="font-size: 11px; color: #94a3b8; margin-bottom: 0;">This is an automated tracking server message.</p>
            </div>
          `
        };

        await transporter.sendMail(mailOptions);
      }
    } catch (mailError) {
      console.error("Email notification pipeline error:", mailError);
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Critical server failure:", error);
    return NextResponse.json({ success: false, error: error.message || 'Server side failure.' }, { status: 500 });
  }
}
