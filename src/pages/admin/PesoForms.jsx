import React from 'react'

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

function GovHeader({ formCode, title, subtitle, period }) {
  return (
    <>
      <div className="peso-form-code">{formCode}</div>
      <div className="peso-gov-header">
        <div>Republic of the Philippines</div>
        <div>Department of Labor and Employment</div>
        <div>Regional Office No. 1</div>
        <div>Field / District Office: <strong>LA UNION FIELD OFFICE</strong></div>
        <div className="title">{title}</div>
        {subtitle && <div>{subtitle}</div>}
        <div>For the Month of {period}</div>
      </div>
      <div className="peso-form-meta">
        <span>PESO: <u>AGOO, LA UNION</u></span>
        <span>Page 1 of 1</span>
      </div>
    </>
  )
}

function SignatureFooter() {
  return (
    <>
      <div className="peso-form-note">
        Note: The PESO shall accomplish the form on a monthly basis as attachment to PESO/JPO SPRS and submit the accomplishments to the Field Office.
      </div>
      <div className="peso-signature" style={{ display: "block", textAlign: "left", width: "100%", marginTop: "28px" }}>
        <div style={{ textAlign: "left", fontWeight: 700, marginBottom: "24px", paddingLeft: "24px" }}>Certified Correct:</div>
        <div className="peso-sig-block" style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", minWidth: "220px", marginTop: 0 }}>
          <strong><u>EMPRESS J. NACOR</u></strong>
          <span>Acting SLEO/PESO Designate</span>
        </div>
      </div>
    </>
  )
}

export function PesFormA({ applications = [], dateFrom }) {
  const period = getMonthLabel(dateFrom)
  const maleCount = applications.filter((a) => getGender(a).isMale).length
  const femaleCount = applications.filter((a) => getGender(a).isFemale).length
  return (
    <div className="peso-form-sheet">
      <GovHeader formCode="PES Form A" title="PES MONTHLY REFERRAL REPORTS" subtitle="Applicants Referred for Placement and Training" period={period} />
      <table className="peso-table">
        <thead>
          <tr>
            <th rowSpan={3}>No.</th>
            <th rowSpan={3}>Name<br />(Last Name, First Name, Middle Name)</th>
            <th colSpan={2}>Gender</th>
            <th colSpan={2}>Contact Details</th>
            <th colSpan={6}>Referred to Placement</th>
            <th colSpan={4}>Referred for Trainings</th>
          </tr>
          <tr>
            <th rowSpan={2}>Male</th>
            <th rowSpan={2}>Female</th>
            <th rowSpan={2}>Address</th>
            <th rowSpan={2}>Tel./Cell phone Number</th>
            <th colSpan={2}>Employer (Local-Private)</th>
            <th colSpan={2}>Employer (Local-Government)</th>
            <th colSpan={2}>Employer (Overseas)</th>
            <th>Training</th>
            <th>Livelihood</th>
            <th>Business Opportunity</th>
            <th rowSpan={2}>Others</th>
          </tr>
          <tr>
            <th>Name of Company</th>
            <th>Position</th>
            <th>Name of Agency</th>
            <th>Position</th>
            <th>Name of Agency/Employer</th>
            <th>Position</th>
            <th>TESDA</th>
            <th>DOLE Regional Office</th>
            <th>DTI</th>
          </tr>
        </thead>
        <tbody>
          {applications.length ? applications.map((a, i) => {
            const { isMale, isFemale } = getGender(a)
            return (
              <tr key={a.id || i}>
                <td className="center">{i + 1}</td>
                <td>{a.applicant?.full_name || 'N/A'}</td>
                <td className="center">{isMale ? '✓' : ''}</td>
                <td className="center">{isFemale ? '✓' : ''}</td>
                <td>{getAddress(a)}</td>
                <td>{a.applicant?.phone || a.applicant?.contact_number || ''}</td>
                <td>{a.employer_name || a.company_name || a.program?.name || ''}</td>
                <td>{a.purpose_or_position || ''}</td>
                <td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td>
              </tr>
            )
          }) : <tr><td colSpan={16} className="center">No referral records for the selected period.</td></tr>}
          <tr className="total-row">
            <td colSpan={2} style={{ textAlign: 'right' }}>TOTAL</td>
            <td className="center">{maleCount}</td>
            <td className="center">{femaleCount}</td>
            <td colSpan={2} className="blue">Total</td>
            <td colSpan={2} className="center">{applications.length}</td>
            <td colSpan={2} className="center">0</td>
            <td colSpan={2} className="center">0</td>
            <td className="center">0</td><td className="center">0</td><td className="center">0</td><td className="center">0</td>
          </tr>
          <tr className="total-row">
            <td colSpan={4}></td>
            <td colSpan={2} className="blue">Female</td>
            <td colSpan={2} className="center">{femaleCount}</td>
            <td colSpan={2} className="center">0</td>
            <td colSpan={2} className="center">0</td>
            <td className="center">0</td><td className="center">0</td><td className="center">0</td><td className="center">0</td>
          </tr>
        </tbody>
      </table>
      <SignatureFooter />
    </div>
  )
}

export function PesFormB({ applications = [], dateFrom }) {
  const period = getMonthLabel(dateFrom)
  const placed = applications.filter((a) => /approved|completed|hired|placed/i.test(a.status || ''))
  const list = placed.length ? placed : applications
  const maleCount = list.filter((a) => getGender(a).isMale).length
  const femaleCount = list.filter((a) => getGender(a).isFemale).length
  return (
    <div className="peso-form-sheet">
      <GovHeader formCode="PES Form B" title="PES MONTHLY PLACEMENT REPORT" period={period} />
      <table className="peso-table">
        <thead>
          <tr>
            <th rowSpan={2}>NAME OF APPLICANT<br />(Last Name, First Name, Middle Name)</th>
            <th rowSpan={2}>NAME OF COMPANY</th>
            <th rowSpan={2}>Local-Private</th>
            <th rowSpan={2}>Local-Government</th>
            <th rowSpan={2}>Overseas</th>
            <th rowSpan={2}>POSITION</th>
            <th colSpan={2}>GENDER</th>
            <th rowSpan={2}>DATE HIRED</th>
          </tr>
          <tr><th>Male</th><th>Female</th></tr>
        </thead>
        <tbody>
          {list.length ? list.map((a, i) => {
            const { isMale, isFemale } = getGender(a)
            return (
              <tr key={a.id || i}>
                <td>{i + 1}. {a.applicant?.full_name || 'N/A'}</td>
                <td>{a.employer_name || a.company_name || a.program?.name || ''}</td>
                <td className="center">✓</td>
                <td></td><td></td>
                <td>{a.purpose_or_position || ''}</td>
                <td className="center">{isMale ? '✓' : ''}</td>
                <td className="center">{isFemale ? '✓' : ''}</td>
                <td className="center">{period}</td>
              </tr>
            )
          }) : <tr><td colSpan={9} className="center">No placement records for the selected period.</td></tr>}
          <tr className="total-row">
            <td colSpan={2} className="blue">Total</td>
            <td className="center">{list.length}</td>
            <td className="center">0</td>
            <td className="center">0</td>
            <td style={{ textAlign: 'right' }}>TOTAL</td>
            <td className="center">{maleCount}</td>
            <td className="center">{femaleCount}</td>
            <td></td>
          </tr>
          <tr className="total-row">
            <td colSpan={2} className="blue">Female</td>
            <td className="center">{femaleCount}</td>
            <td className="center">0</td>
            <td className="center">0</td>
            <td colSpan={4}></td>
          </tr>
        </tbody>
      </table>
      <SignatureFooter />
    </div>
  )
}

export function PesFormC({ applications = [], dateFrom }) {
  const period = getMonthLabel(dateFrom)
  const maleCount = applications.filter((a) => getGender(a).isMale).length
  const femaleCount = applications.filter((a) => getGender(a).isFemale).length
  const youthCount = applications.filter((a) => getAge(a) >= 15 && getAge(a) <= 24).length
  const nonYouthCount = applications.length - youthCount
  return (
    <div className="peso-form-sheet">
      <GovHeader formCode="PES Form C" title="PES MONTHLY APPLICANTS REGISTRATION" period={period} />
      <table className="peso-table">
        <thead>
          <tr>
            <th rowSpan={2}>No.</th>
            <th rowSpan={2}>Name<br />(Last Name, First Name, Middle Name)</th>
            <th colSpan={2}>Gender</th>
            <th colSpan={2}>Client Type</th>
            <th colSpan={2}>Contact Details</th>
            <th colSpan={4}>Assistance Provided</th>
          </tr>
          <tr>
            <th>Male</th><th>Female</th>
            <th>Youth<br />(Age 15-24)</th><th>Non-Youth<br />(Age 25+)</th>
            <th>Address</th><th>Tel./Cell phone Number</th>
            <th>Referral to Employment/Training</th>
            <th>CDSP<br />(C/V/E)</th>
            <th>LMI</th><th>Others</th>
          </tr>
        </thead>
        <tbody>
          {applications.length ? applications.map((a, i) => {
            const { isMale, isFemale } = getGender(a)
            const youth = getAge(a) >= 15 && getAge(a) <= 24
            return (
              <tr key={a.id || i}>
                <td className="center">{i + 1}</td>
                <td>{a.applicant?.full_name || 'N/A'}</td>
                <td className="center">{isMale ? '✓' : ''}</td>
                <td className="center">{isFemale ? '✓' : ''}</td>
                <td className="center">{youth ? '✓' : ''}</td>
                <td className="center">{!youth ? '✓' : ''}</td>
                <td>{getAddress(a)}</td>
                <td>{a.applicant?.phone || a.applicant?.contact_number || ''}</td>
                <td>Employment</td>
                <td className="center">E</td>
                <td className="center">✓</td>
                <td className="center">N/A</td>
              </tr>
            )
          }) : <tr><td colSpan={12} className="center">No applicant registration records for the selected period.</td></tr>}
          <tr className="total-row">
            <td colSpan={2} style={{ textAlign: 'right' }}>TOTAL</td>
            <td className="center">{maleCount}</td>
            <td className="center">{femaleCount}</td>
            <td className="center">{youthCount}</td>
            <td className="center">{nonYouthCount}</td>
            <td colSpan={2}></td>
            <td className="center">TOTAL</td>
            <td className="center">E: {applications.length} / C: 0 / V: 0</td>
            <td colSpan={2} className="center">FTJ: 0 | AIRTIP: 0</td>
          </tr>
        </tbody>
      </table>
      <SignatureFooter />
    </div>
  )
}

export function PesFormD({ applications = [], dateFrom }) {
  const period = getMonthLabel(dateFrom)
  const grouped = {}
  applications.forEach((a) => {
    const company = a.employer_name || a.company_name || a.program?.name || 'PESO Agoo Partner'
    const position = a.purpose_or_position || 'General Staff'
    const key = company + '|' + position
    if (!grouped[key]) grouped[key] = { company, address: getAddress(a), type: 'Local-Private', position, count: 0 }
    grouped[key].count += 1
  })
  const rows = Object.values(grouped)
  const totalVacancies = rows.reduce((sum, r) => sum + r.count, 0)
  return (
    <div className="peso-form-sheet">
      <GovHeader formCode="PES Form D" title="PES MONTHLY EMPLOYER AND INSTITUTION ENGAGEMENT" period={period} />
      <table className="peso-table">
        <thead>
          <tr>
            <th rowSpan={2}>No.</th>
            <th rowSpan={2}>Company/Institution Name</th>
            <th rowSpan={2}>Address</th>
            <th rowSpan={2}>Institution Type<br />(Local-Private / Local-Government / Local-NGO / Overseas)</th>
            <th colSpan={3}>VACANCY SOLICITATION</th>
            <th>PROVISION OF LMI</th>
            <th rowSpan={2}>OTHER SERVICES / ASSISTANCE PROVIDED</th>
          </tr>
          <tr>
            <th>Position</th>
            <th>Job Description</th>
            <th>Vacancy Count</th>
            <th>Type of LMI Provided</th>
          </tr>
        </thead>
        <tbody>
          {rows.length ? rows.map((r, i) => (
            <tr key={i}>
              <td className="center">{i + 1}</td>
              <td>{r.company}</td>
              <td>{r.address}</td>
              <td>{r.type}</td>
              <td>{r.position}</td>
              <td></td>
              <td className="center">{r.count}</td>
              <td>Employment</td>
              <td></td>
            </tr>
          )) : <tr><td colSpan={9} className="center">No employer engagement records for the selected period.</td></tr>}
          <tr className="total-row">
            <td colSpan={6} style={{ textAlign: 'right' }}>TOTAL</td>
            <td className="center">{totalVacancies}</td>
            <td colSpan={2}></td>
          </tr>
        </tbody>
      </table>
      <SignatureFooter />
    </div>
  )
}