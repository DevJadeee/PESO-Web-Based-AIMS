import ExcelJS from 'exceljs'
import { saveAs } from 'file-saver'

const THIN_BORDER = {
  top: { style: 'thin' },
  left: { style: 'thin' },
  bottom: { style: 'thin' },
  right: { style: 'thin' },
}

const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } }
const TOTAL_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } }

function getMonthLabel(dateFrom) {
  const d = dateFrom ? new Date(dateFrom) : new Date()
  if (isNaN(d.getTime())) return 'October 2026'
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

function getGender(app) {
  const g = String(app?.applicant?.gender || app?.applicant?.sex || '').toLowerCase()
  return { isMale: g.startsWith('m'), isFemale: g.startsWith('f') }
}

function getAge(app) {
  if (app?.applicant?.age != null) return Number(app.applicant.age)
  const dob = app?.applicant?.birth_date || app?.applicant?.date_of_birth
  if (!dob) return 26
  const diff = Date.now() - new Date(dob).getTime()
  return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000))
}

function getAddress(app) {
  return app?.applicant?.address || app?.applicant?.barangay || app?.applicant?.present_barangay_name || 'Agoo, LU'
}

function addGovHeader(ws, colCount, formCode, title, subtitle, period) {
  const lastCol = ws.getColumn(colCount).letter

  // Form Code (top left)
  ws.addRow([formCode])
  ws.getRow(1).font = { bold: true, size: 10 }

  // Centered Government Header
  const lines = [
    'Republic of the Philippines',
    'Department of Labor and Employment',
    'Regional Office No. 1',
    'Field / District Office: LA UNION FIELD OFFICE',
    title,
  ]
  if (subtitle) lines.push(subtitle)
  lines.push(`For the Month of ${period}`)

  lines.forEach((text) => {
    const r = ws.addRow([text])
    ws.mergeCells(`A${r.number}:${lastCol}${r.number}`)
    const cell = r.getCell(1)
    cell.alignment = { horizontal: 'center', vertical: 'middle' }
    cell.font = text === title ? { bold: true, size: 12 } : { size: 10 }
  })

  // Meta row: PESO left, Page 1 of 1 right
  const metaRow = ws.addRow([])
  metaRow.getCell(1).value = 'PESO: AGOO, LA UNION'
  metaRow.getCell(1).font = { bold: true, underline: true, size: 10 }
  metaRow.getCell(colCount).value = 'Page 1 of 1'
  metaRow.getCell(colCount).alignment = { horizontal: 'right' }
  metaRow.getCell(colCount).font = { size: 10 }

  ws.addRow([]) // blank spacer
}

function styleRange(ws, startRow, endRow, colCount, { header = false, center = false, bold = false, fill = null } = {}) {
  for (let r = startRow; r <= endRow; r++) {
    const row = ws.getRow(r)
    for (let c = 1; c <= colCount; c++) {
      const cell = row.getCell(c)
      cell.border = THIN_BORDER
      cell.font = { bold: header || bold, size: 9 }
      if (fill) cell.fill = fill
      else if (header) cell.fill = HEADER_FILL
      cell.alignment = {
        horizontal: header || center ? 'center' : 'left',
        vertical: 'middle',
        wrapText: true,
      }
    }
  }
}

function addSignatureFooter(ws, colCount) {
  const lastCol = ws.getColumn(colCount).letter
  ws.addRow([])
  const noteRow = ws.addRow(["Note: The PESO shall accomplish the form on a monthly basis as attachment to PESO/JPO SPRS and submit the accomplishments to the Field Office."])
  ws.mergeCells("A"+noteRow.number+":"+lastCol+noteRow.number)
  noteRow.getCell(1).font = { italic: true, size: 8 }

  ws.addRow([])
  const certRow = ws.addRow(["Certified Correct:"])
  certRow.getCell(1).font = { bold: true, size: 10 }
  certRow.getCell(1).alignment = { horizontal: "left", indent: 0 }

  ws.addRow([])
  const sigName = ws.addRow(["EMPRESS J. NACOR"])
  ws.mergeCells("A"+sigName.number+":B"+sigName.number)
  sigName.getCell(1).font = { bold: true, size: 10, underline: true }
  sigName.getCell(1).alignment = { horizontal: "center", vertical: "bottom" }

  const sigRole = ws.addRow(["Acting SLEO/PESO Designate"])
  ws.mergeCells("A"+sigRole.number+":B"+sigRole.number)
  sigRole.getCell(1).font = { size: 9 }
  sigRole.getCell(1).alignment = { horizontal: "center", vertical: "top" }
}

async function saveWorkbook(wb, filename) {
  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  saveAs(blob, filename)
}

export async function exportActiveReportToSheet(activeForm, applications = [], dateFrom = '') {
  const period = getMonthLabel(dateFrom)
  const safePeriod = period.replace(/\s+/g, '_')
  const wb = new ExcelJS.Workbook()

  const ws = wb.addWorksheet(
    activeForm === 'summary' ? 'Summary Report' : `PES Form ${activeForm}`,
    {
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    }
  )

  // === SUMMARY REPORT ===
  if (activeForm === 'summary') {
    const colCount = 8
    ws.columns = [
      { width: 6 }, { width: 16 }, { width: 14 }, { width: 28 },
      { width: 18 }, { width: 12 }, { width: 26 }, { width: 14 },
    ]
    addGovHeader(ws, colCount, 'PESO Summary', 'SUMMARY REPORT', 'Applications Overview', period)

    const hRow = ws.addRow(['#', 'App Number', 'Submission Date', 'Applicant Name', 'Barangay', 'Program', 'Purpose / Position', 'Status'])
    styleRange(ws, hRow.number, hRow.number, colCount, { header: true })

    const startData = hRow.number + 1
    applications.forEach((a, i) => {
      ws.addRow([
        i + 1,
        a.application_number || '',
        a.submission_date ? new Date(a.submission_date).toLocaleDateString('en-US') : '',
        a.applicant?.full_name || 'N/A',
        getAddress(a),
        a.program?.code || '',
        a.purpose_or_position || '',
        a.status || '',
      ])
    })
    if (applications.length) {
      styleRange(ws, startData, startData + applications.length - 1, colCount)
    }

    const totalRow = ws.addRow(['TOTAL APPLICATIONS', '', '', '', '', '', '', applications.length])
    ws.mergeCells(`A${totalRow.number}:G${totalRow.number}`)
    styleRange(ws, totalRow.number, totalRow.number, colCount, { bold: true, fill: TOTAL_FILL })
    totalRow.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' }
    totalRow.getCell(8).alignment = { horizontal: 'center', vertical: 'middle' }

    await saveWorkbook(wb, `PESO_Summary_Report_${safePeriod}.xlsx`)
    return
  }

  // === PES FORM A ===
  if (activeForm === 'A') {
    const colCount = 16
    ws.columns = [
      { width: 5 }, { width: 26 }, { width: 6 }, { width: 7 },
      { width: 18 }, { width: 15 }, { width: 20 }, { width: 16 },
      { width: 18 }, { width: 14 }, { width: 18 }, { width: 14 },
      { width: 10 }, { width: 14 }, { width: 10 }, { width: 9 },
    ]
    addGovHeader(ws, colCount, 'PES Form A', 'PES MONTHLY REFERRAL REPORTS', 'Applicants Referred for Placement and Training', period)

    const h1 = ws.addRow([
      'No.', 'Name\n(Last Name, First Name, Middle Name)',
      'Gender', '', 'Contact Details', '',
      'Referred to Placement', '', '', '', '', '',
      'Referred for Trainings', '', '', '',
    ])
    const h2 = ws.addRow([
      '', '', 'Male', 'Female', 'Address', 'Tel./Cell phone Number',
      'Employer (Local-Private)', '', 'Employer (Local-Government)', '', 'Employer (Overseas)', '',
      'Training', 'Livelihood', 'Business Opportunity', 'Others',
    ])
    const h3 = ws.addRow([
      '', '', '', '', '', '',
      'Name of Company', 'Position', 'Name of Agency', 'Position', 'Name of Agency/Employer', 'Position',
      'TESDA', 'DOLE Regional Office', 'DTI', '',
    ])

    const r1 = h1.number, r2 = h2.number, r3 = h3.number
    ws.mergeCells(`A${r1}:A${r3}`)
    ws.mergeCells(`B${r1}:B${r3}`)
    ws.mergeCells(`C${r1}:D${r1}`)
    ws.mergeCells(`E${r1}:F${r1}`)
    ws.mergeCells(`G${r1}:L${r1}`)
    ws.mergeCells(`M${r1}:P${r1}`)
    ws.mergeCells(`C${r2}:C${r3}`)
    ws.mergeCells(`D${r2}:D${r3}`)
    ws.mergeCells(`E${r2}:E${r3}`)
    ws.mergeCells(`F${r2}:F${r3}`)
    ws.mergeCells(`G${r2}:H${r2}`)
    ws.mergeCells(`I${r2}:J${r2}`)
    ws.mergeCells(`K${r2}:L${r2}`)
    ws.mergeCells(`P${r2}:P${r3}`)
    styleRange(ws, r1, r3, colCount, { header: true })

    const male = applications.filter((a) => getGender(a).isMale).length
    const female = applications.filter((a) => getGender(a).isFemale).length
    const startData = r3 + 1

    if (applications.length) {
      applications.forEach((a, i) => {
        const { isMale, isFemale } = getGender(a)
        const dr = ws.addRow([
          i + 1, a.applicant?.full_name || 'N/A',
          isMale ? '✓' : '', isFemale ? '✓' : '',
          getAddress(a), a.applicant?.phone || a.applicant?.contact_number || '',
          a.employer_name || a.company_name || a.program?.name || '',
          a.purpose_or_position || '', '', '', '', '', '', '', '', '',
        ])
        dr.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' }
        dr.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' }
        dr.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' }
      })
      styleRange(ws, startData, startData + applications.length - 1, colCount)
    } else {
      const empty = ws.addRow(['No referral records for the selected period.'])
      ws.mergeCells(`A${empty.number}:P${empty.number}`)
      styleRange(ws, empty.number, empty.number, colCount, { center: true })
    }

    const t1 = ws.addRow(['TOTAL', '', male, female, 'Total', '', applications.length, '', 0, '', 0, '', 0, 0, 0, 0])
    ws.mergeCells(`A${t1.number}:B${t1.number}`)
    ws.mergeCells(`E${t1.number}:F${t1.number}`)
    ws.mergeCells(`G${t1.number}:H${t1.number}`)
    ws.mergeCells(`I${t1.number}:J${t1.number}`)
    ws.mergeCells(`K${t1.number}:L${t1.number}`)
    styleRange(ws, t1.number, t1.number, colCount, { bold: true, center: true, fill: TOTAL_FILL })
    t1.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' }

    const t2 = ws.addRow(['', '', '', '', 'Female', '', female, '', 0, '', 0, '', 0, 0, 0, 0])
    ws.mergeCells(`A${t2.number}:D${t2.number}`)
    ws.mergeCells(`E${t2.number}:F${t2.number}`)
    ws.mergeCells(`G${t2.number}:H${t2.number}`)
    ws.mergeCells(`I${t2.number}:J${t2.number}`)
    ws.mergeCells(`K${t2.number}:L${t2.number}`)
    styleRange(ws, t2.number, t2.number, colCount, { bold: true, center: true, fill: TOTAL_FILL })

    addSignatureFooter(ws, colCount)
    await saveWorkbook(wb, `PES_Form_A_Referrals_${safePeriod}.xlsx`)
    return
  }

  // === PES FORM B ===
  if (activeForm === 'B') {
    const colCount = 9
    ws.columns = [
      { width: 28 }, { width: 24 }, { width: 13 }, { width: 16 },
      { width: 10 }, { width: 20 }, { width: 8 }, { width: 9 }, { width: 16 },
    ]
    addGovHeader(ws, colCount, 'PES Form B', 'PES MONTHLY PLACEMENT REPORT', null, period)

    const h1 = ws.addRow([
      'NAME OF APPLICANT\n(Last Name, First Name, Middle Name)',
      'NAME OF COMPANY', 'Local-Private', 'Local-Government', 'Overseas',
      'POSITION', 'GENDER', '', 'DATE HIRED',
    ])
    const h2 = ws.addRow(['', '', '', '', '', '', 'Male', 'Female', ''])
    const r1 = h1.number, r2 = h2.number
    ;['A', 'B', 'C', 'D', 'E', 'F', 'I'].forEach((col) => ws.mergeCells(`${col}${r1}:${col}${r2}`))
    ws.mergeCells(`G${r1}:H${r1}`)
    styleRange(ws, r1, r2, colCount, { header: true })

    const placed = applications.filter((a) => /approved|completed|hired|placed/i.test(a.status || ''))
    const list = placed.length ? placed : applications
    const male = list.filter((a) => getGender(a).isMale).length
    const female = list.filter((a) => getGender(a).isFemale).length
    const startData = r2 + 1

    if (list.length) {
      list.forEach((a, i) => {
        const { isMale, isFemale } = getGender(a)
        const dr = ws.addRow([
          `${i + 1}. ${a.applicant?.full_name || 'N/A'}`,
          a.employer_name || a.company_name || a.program?.name || '',
          '✓', '', '', a.purpose_or_position || '',
          isMale ? '✓' : '', isFemale ? '✓' : '', period,
        ])
        ;[3, 7, 8, 9].forEach((c) => (dr.getCell(c).alignment = { horizontal: 'center', vertical: 'middle' }))
      })
      styleRange(ws, startData, startData + list.length - 1, colCount)
    } else {
      const empty = ws.addRow(['No placement records for the selected period.'])
      ws.mergeCells(`A${empty.number}:I${empty.number}`)
      styleRange(ws, empty.number, empty.number, colCount, { center: true })
    }

    const t1 = ws.addRow(['Total', '', list.length, 0, 0, 'TOTAL', male, female, ''])
    ws.mergeCells(`A${t1.number}:B${t1.number}`)
    styleRange(ws, t1.number, t1.number, colCount, { bold: true, center: true, fill: TOTAL_FILL })

    const t2 = ws.addRow(['Female', '', female, 0, 0, '', '', '', ''])
    ws.mergeCells(`A${t2.number}:B${t2.number}`)
    ws.mergeCells(`F${t2.number}:I${t2.number}`)
    styleRange(ws, t2.number, t2.number, colCount, { bold: true, center: true, fill: TOTAL_FILL })

    addSignatureFooter(ws, colCount)
    await saveWorkbook(wb, `PES_Form_B_Placement_${safePeriod}.xlsx`)
    return
  }

  // === PES FORM C ===
  if (activeForm === 'C') {
    const colCount = 12
    ws.columns = [
      { width: 5 }, { width: 26 }, { width: 7 }, { width: 8 },
      { width: 12 }, { width: 13 }, { width: 18 }, { width: 16 },
      { width: 20 }, { width: 12 }, { width: 8 }, { width: 9 },
    ]
    addGovHeader(ws, colCount, 'PES Form C', 'PES MONTHLY APPLICANTS REGISTRATION', null, period)

    const h1 = ws.addRow([
      'No.', 'Name\n(Last Name, First Name, Middle Name)',
      'Gender', '', 'Client Type', '', 'Contact Details', '', 'Assistance Provided', '', '', '',
    ])
    const h2 = ws.addRow([
      '', '', 'Male', 'Female', 'Youth\n(Age 15-24)', 'Non-Youth\n(Age 25+)',
      'Address', 'Tel./Cell phone Number',
      'Referral to Employment/Training', 'CDSP\n(C/V/E)', 'LMI', 'Others',
    ])
    const r1 = h1.number, r2 = h2.number
    ws.mergeCells(`A${r1}:A${r2}`)
    ws.mergeCells(`B${r1}:B${r2}`)
    ws.mergeCells(`C${r1}:D${r1}`)
    ws.mergeCells(`E${r1}:F${r1}`)
    ws.mergeCells(`G${r1}:H${r1}`)
    ws.mergeCells(`I${r1}:L${r1}`)
    styleRange(ws, r1, r2, colCount, { header: true })

    const male = applications.filter((a) => getGender(a).isMale).length
    const female = applications.filter((a) => getGender(a).isFemale).length
    const youth = applications.filter((a) => getAge(a) >= 15 && getAge(a) <= 24).length
    const nonYouth = applications.length - youth
    const startData = r2 + 1

    if (applications.length) {
      applications.forEach((a, i) => {
        const { isMale, isFemale } = getGender(a)
        const isYouth = getAge(a) >= 15 && getAge(a) <= 24
        const dr = ws.addRow([
          i + 1, a.applicant?.full_name || 'N/A',
          isMale ? '✓' : '', isFemale ? '✓' : '',
          isYouth ? '✓' : '', !isYouth ? '✓' : '',
          getAddress(a), a.applicant?.phone || a.applicant?.contact_number || '',
          'Employment', 'E', '✓', 'N/A',
        ])
        ;[1, 3, 4, 5, 6, 10, 11, 12].forEach((c) => (dr.getCell(c).alignment = { horizontal: 'center', vertical: 'middle' }))
      })
      styleRange(ws, startData, startData + applications.length - 1, colCount)
    } else {
      const empty = ws.addRow(['No applicant registration records for the selected period.'])
      ws.mergeCells(`A${empty.number}:L${empty.number}`)
      styleRange(ws, empty.number, empty.number, colCount, { center: true })
    }

    const t1 = ws.addRow(['TOTAL', '', male, female, youth, nonYouth, '', '', 'TOTAL', `E:${applications.length} / C:0 / V:0`, 'FTJ: 0 | AIRTIP: 0', ''])
    ws.mergeCells(`A${t1.number}:B${t1.number}`)
    ws.mergeCells(`G${t1.number}:H${t1.number}`)
    ws.mergeCells(`K${t1.number}:L${t1.number}`)
    styleRange(ws, t1.number, t1.number, colCount, { bold: true, center: true, fill: TOTAL_FILL })

    addSignatureFooter(ws, colCount)
    await saveWorkbook(wb, `PES_Form_C_Registration_${safePeriod}.xlsx`)
    return
  }

  // === PES FORM D ===
  if (activeForm === 'D') {
    const colCount = 9
    ws.columns = [
      { width: 5 }, { width: 26 }, { width: 20 }, { width: 26 },
      { width: 20 }, { width: 20 }, { width: 12 }, { width: 18 }, { width: 24 },
    ]
    addGovHeader(ws, colCount, 'PES Form D', 'PES MONTHLY EMPLOYER AND INSTITUTION ENGAGEMENT', null, period)

    const h1 = ws.addRow([
      'No.', 'Company/Institution Name', 'Address',
      'Institution Type\n(Local-Private / Local-Government / Local-NGO / Overseas)',
      'VACANCY SOLICITATION', '', '', 'PROVISION OF LMI',
      'OTHER SERVICES / ASSISTANCE PROVIDED',
    ])
    const h2 = ws.addRow(['', '', '', '', 'Position', 'Job Description', 'Vacancy Count', 'Type of LMI Provided', ''])
    const r1 = h1.number, r2 = h2.number
    ;['A', 'B', 'C', 'D', 'I'].forEach((col) => ws.mergeCells(`${col}${r1}:${col}${r2}`))
    ws.mergeCells(`E${r1}:G${r1}`)
    styleRange(ws, r1, r2, colCount, { header: true })

    const grouped = {}
    applications.forEach((a) => {
      const company = a.employer_name || a.company_name || a.program?.name || 'PESO Agoo Partner'
      const position = a.purpose_or_position || 'General Staff'
      const key = `${company}|${position}`
      if (!grouped[key]) grouped[key] = { company, address: getAddress(a), type: 'Local-Private', position, count: 0 }
      grouped[key].count += 1
    })
    const list = Object.values(grouped)
    const totalVacancies = list.reduce((sum, r) => sum + r.count, 0)
    const startData = r2 + 1

    if (list.length) {
      list.forEach((r, i) => {
        const dr = ws.addRow([i + 1, r.company, r.address, r.type, r.position, '', r.count, 'Employment', ''])
        dr.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' }
        dr.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' }
      })
      styleRange(ws, startData, startData + list.length - 1, colCount)
    } else {
      const empty = ws.addRow(['No employer engagement records for the selected period.'])
      ws.mergeCells(`A${empty.number}:I${empty.number}`)
      styleRange(ws, empty.number, empty.number, colCount, { center: true })
    }

    const t1 = ws.addRow(['TOTAL', '', '', '', '', '', totalVacancies, '', ''])
    ws.mergeCells(`A${t1.number}:F${t1.number}`)
    ws.mergeCells(`H${t1.number}:I${t1.number}`)
    styleRange(ws, t1.number, t1.number, colCount, { bold: true, center: true, fill: TOTAL_FILL })
    t1.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' }

    addSignatureFooter(ws, colCount)
    await saveWorkbook(wb, `PES_Form_D_Employers_${safePeriod}.xlsx`)
  }
}