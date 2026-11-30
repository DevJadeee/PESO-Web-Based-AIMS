import './ResumeProfileReview.css'

const recordSections = [
  {
    key: 'education',
    title: 'Education',
    fields: [
      ['school', 'School / University'],
      ['degreeOrCourse', 'Degree / Course / Strand'],
      ['yearOrDate', 'Year Graduated / Period'],
    ],
    emptyRecord: { school: '', degreeOrCourse: '', educationalLevel: '', yearOrDate: '', details: '' },
  },
  {
    key: 'workExperience',
    title: 'Work experience',
    fields: [
      ['position', 'Position / Job Title'],
      ['company', 'Company / Employer'],
      ['duration', 'Employment Duration'],
      ['jobDescription', 'Key Responsibilities & Achievements'],
    ],
    emptyRecord: { company: '', position: '', duration: '', jobDescription: '' },
  },
  {
    key: 'trainingsAndCertifications',
    title: 'Trainings and certifications',
    fields: [
      ['trainingName', 'Training / Certification Title'],
      ['issuingOrganization', 'Issuing Organization'],
      ['date', 'Date / Year'],
    ],
    emptyRecord: { trainingName: '', certification: '', issuingOrganization: '', date: '', details: '' },
  },
  {
    key: 'projectsOrOtherQualifications',
    title: 'Projects or other qualifications',
    fields: [
      ['projectName', 'Title / Qualification Type'],
      ['projectDescription', 'Description / Details'],
    ],
    emptyRecord: { projectName: '', projectDescription: '', relevantQualifications: '' },
  },
]

function TextField({ label, value, onChange, multiline = false, placeholder = '' }) {
  const Control = multiline ? 'textarea' : 'input'
  return (
    <label className="resume-review-field">
      <span>{label}</span>
      <Control
        value={value || ''}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}

function SkillField({ label, values, onChange, placeholder = '' }) {
  return (
    <TextField
      label={label}
      multiline
      placeholder={placeholder}
      value={(values || []).join(', ')}
      onChange={(value) => onChange(value.split(/[\n,;]+/).map((skill) => skill.trim()).filter(Boolean))}
    />
  )
}

function RecordSection({ section, records, updateRecord, addRecord, removeRecord }) {
  const visibleRecords = records.length ? records : [{ ...section.emptyRecord }]

  return (
    <fieldset className="resume-review-section">
      <legend>{section.title}</legend>
      {visibleRecords.map((record, index) => (
        <div className="resume-review-record" key={`${section.key}-${index}`}>
          <div className="resume-review-record-heading">
            <strong>{section.title} {index + 1}</strong>
            {records.length > 1 ? (
              <button type="button" className="resume-review-remove" onClick={() => removeRecord(section, index)}>
                Remove
              </button>
            ) : null}
          </div>
          <div className="resume-review-grid">
            {section.fields.map(([field, label]) => (
              <TextField
                key={field}
                label={label}
                multiline={field === 'jobDescription' || field === 'projectDescription'}
                value={record[field]}
                onChange={(value) => updateRecord(section, index, field, value)}
              />
            ))}
          </div>
        </div>
      ))}
      <button type="button" className="resume-review-add" onClick={() => addRecord(section)}>
        + Add {section.title.toLowerCase()}
      </button>
    </fieldset>
  )
}

export default function ResumeProfileReview({
  profile,
  extractionMethod,
  formatCheck,
  error,
  isSaving,
  onChange,
  onConfirm,
  onCancel,
}) {
  const personal = profile.personalInformation || {}
  const mergedTechnicalSkills = [
    ...new Set([
      ...(profile.skills?.technicalSkills || []),
      ...(profile.skills?.listedSkills || []),
    ]),
  ]

  const updatePersonal = (field, value) => {
    onChange({
      ...profile,
      personalInformation: { ...personal, [field]: value },
    })
  }

  const updateRecord = (section, index, field, value) => {
    const base = (profile[section.key] || []).length
      ? [...profile[section.key]]
      : [{ ...section.emptyRecord }]
    base[index] = { ...base[index], [field]: value }
    onChange({ ...profile, [section.key]: base })
  }

  const addRecord = (section) => {
    const base = (profile[section.key] || []).length
      ? [...profile[section.key]]
      : [{ ...section.emptyRecord }]
    onChange({
      ...profile,
      [section.key]: [...base, { ...section.emptyRecord }],
    })
  }

  const removeRecord = (section, index) => {
    onChange({
      ...profile,
      [section.key]: (profile[section.key] || []).filter((_, itemIndex) => itemIndex !== index),
    })
  }

  const updateSkillGroup = (group, value) => {
    onChange({
      ...profile,
      skills: {
        ...(profile.skills || {}),
        [group]: value,
        ...(group === 'technicalSkills' ? { listedSkills: [] } : {}),
      },
    })
  }

  return (
    <div className="resume-review-backdrop">
      <section
        className="resume-review-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="resume-review-title"
      >
        <header className="resume-review-header">
          <div>
            <span className="eyebrow">REVIEW REQUIRED</span>
            <h2 id="resume-review-title">Confirm extracted resume details</h2>
            <p>
              Review and complete any missing details below before saving to your PESO applicant profile.
            </p>
          </div>
          <span className="resume-review-method">
            {extractionMethod === 'digital-text'
              ? 'Digital text extraction'
              : extractionMethod === 'digital-text-and-ocr'
                ? 'Digital text + OCR'
                : 'OCR text extraction'}
          </span>
        </header>
        {error ? <p className="resume-review-error" role="alert">{error}</p> : null}
        {formatCheck && !formatCheck.isPrescribedFormat ? (
          <div className="resume-format-warning" role="alert">
            <strong>Non-standard resume format detected</strong>
            <p>{formatCheck.warningMessage}</p>
          </div>
        ) : null}

        <form
          onSubmit={(event) => {
            event.preventDefault()
            onConfirm()
          }}
        >
          <fieldset className="resume-review-section">
            <legend>Personal information</legend>
            <div className="resume-review-grid">
              <TextField label="Full name" value={personal.fullName} onChange={(value) => updatePersonal('fullName', value)} />
              <TextField label="Email address" value={personal.emailAddress} onChange={(value) => updatePersonal('emailAddress', value)} />
              <TextField label="Contact number" value={personal.contactNumber} onChange={(value) => updatePersonal('contactNumber', value)} />
              <TextField label="Complete address" value={personal.address} onChange={(value) => updatePersonal('address', value)} />
            </div>
          </fieldset>

          <fieldset className="resume-review-section">
            <legend>Career objective</legend>
            <TextField
              label="Career objective"
              multiline
              value={profile.careerObjective}
              onChange={(value) => onChange({ ...profile, careerObjective: value })}
            />
          </fieldset>

          {recordSections.slice(0, 2).map((section) => (
            <RecordSection
              key={section.key}
              section={section}
              records={profile[section.key] || []}
              updateRecord={updateRecord}
              addRecord={addRecord}
              removeRecord={removeRecord}
            />
          ))}

          <fieldset className="resume-review-section">
            <legend>Skills</legend>
            <div className="resume-review-grid">
              <SkillField
                label="Technical skills (comma-separated)"
                placeholder="e.g., Microsoft Office, React, Customer Service"
                values={mergedTechnicalSkills}
                onChange={(value) => updateSkillGroup('technicalSkills', value)}
              />
              <SkillField
                label="Core competencies / soft skills (comma-separated)"
                placeholder="e.g., Communication, Time Management, Teamwork"
                values={profile.skills?.otherRelevantSkills}
                onChange={(value) => updateSkillGroup('otherRelevantSkills', value)}
              />
            </div>
          </fieldset>

          {recordSections.slice(2).map((section) => (
            <RecordSection
              key={section.key}
              section={section}
              records={profile[section.key] || []}
              updateRecord={updateRecord}
              addRecord={addRecord}
              removeRecord={removeRecord}
            />
          ))}

          {isSaving && (<div className="resume-saving-overlay" role="status" aria-live="polite"><span className="btn-spinner lg" aria-hidden="true" /><div><strong>Saving confirmed profile…</strong><span>Running TF-IDF semantic matching against verified jobs</span></div></div>)}
          <footer className="resume-review-actions">
            <button type="button" className="secondary-button" onClick={onCancel} disabled={isSaving}>
              Cancel
            </button>
            <button type="submit" className="upload-button" disabled={isSaving}>
              {isSaving ? (<span className="btn-spinner-wrap"><span className="btn-spinner" aria-hidden="true" />Saving and matching jobs…</span>) : 'Confirm and save profile'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}