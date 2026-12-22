import { localGeography } from '../../services/geography'
import { useState } from 'react'
import './nsrp_add.css'

function ApplicantAddressFields({ prefix, title, initial, showCountry = true }) {
  const regionOptions = localGeography.regions()
  const resolveLocationId = (value, options) => {
    const normalizedValue = String(value ?? '').trim().toLowerCase()
    const match = options.find((option) =>
      String(option.id) === normalizedValue
      || option.name.trim().toLowerCase() === normalizedValue
      || option.code?.trim().toLowerCase() === normalizedValue,
    )
    return match ? String(match.id) : ''
  }
  const [regionId, setRegionId] = useState(() =>
    resolveLocationId(initial[`${prefix}_region`], regionOptions),
  )
  const provinceOptions = localGeography.provinces(regionId)
  const [provinceId, setProvinceId] = useState(() =>
    resolveLocationId(initial[`${prefix}_province`], provinceOptions),
  )
  const cityOptions = localGeography.cities(provinceId)
  const [cityId, setCityId] = useState(() =>
    resolveLocationId(initial[`${prefix}_city_municipality`], cityOptions),
  )
  const barangayOptions = localGeography.barangays(cityId)
  const initialBarangay = String(initial[`${prefix}_barangay`] ?? '')
  const matchingBarangay = barangayOptions.find((barangay) =>
    String(barangay.id).toLowerCase() === initialBarangay.trim().toLowerCase()
    || barangay.name.trim().toLowerCase() === initialBarangay.trim().toLowerCase(),
  )
  const [barangayName, setBarangayName] = useState(() =>
    matchingBarangay?.name || (cityId ? initialBarangay : ''),
  )

  return (
    <fieldset className="peso-form-section">
      <legend>{title}</legend>
      <div className="peso-application-grid">
        {showCountry ? (
          <label>Country<input name={`${prefix}_country`} defaultValue={initial[`${prefix}_country`] || 'Philippines'} /></label>
        ) : (
          <input type="hidden" name={`${prefix}_country`} value={initial[`${prefix}_country`] || 'Philippines'} />
        )}
        <label>Region
          <select name={`${prefix}_region`} value={regionId} onChange={(event) => { setRegionId(event.target.value); setProvinceId(''); setCityId(''); setBarangayName('') }}>
            <option value="">Select region</option>
            {regionOptions.map((region) => <option value={region.id} key={region.id}>{region.name}</option>)}
          </select>
        </label>
        <label>Province
          <select name={`${prefix}_province`} value={provinceId} onChange={(event) => { setProvinceId(event.target.value); setCityId(''); setBarangayName('') }} disabled={!regionId}>
            <option value="">Select province</option>
            {provinceOptions.map((province) => <option value={province.id} key={province.id}>{province.name}</option>)}
          </select>
        </label>
        <label>City / municipality
          <select name={`${prefix}_city_municipality`} value={cityId} onChange={(event) => { setCityId(event.target.value); setBarangayName('') }} disabled={!provinceId}>
            <option value="">Select city / municipality</option>
            {cityOptions.map((city) => <option value={city.id} key={city.id}>{city.name}</option>)}
          </select>
        </label>
        <label>Barangay
          <select name={`${prefix}_barangay`} value={barangayName} onChange={(event) => setBarangayName(event.target.value)} disabled={!cityId}>
            <option value="">Select barangay</option>
            {barangayName && !barangayOptions.some((barangay) => barangay.name === barangayName) && <option>{barangayName}</option>}
            {barangayOptions.map((barangay) => <option value={barangay.name} key={barangay.id}>{barangay.name}</option>)}
          </select>
        </label>
        <label className="peso-form-wide">Street / address<input name={`${prefix}_street`} defaultValue={initial[`${prefix}_street`] || ''} /></label>
      </div>
    </fieldset>
  )
}

function JobSeekerApplicationForm({ job, profile, onSubmit, onBack }) {
  const rawData = profile?.raw_data || {}
  const nameParts = String(profile?.name || '').trim().split(/\s+/).filter(Boolean)
  const [preferenceRows, setPreferenceRows] = useState(() => Math.max(rawData.preferred_occupation?.length || 0, 3))
  const [trainingRows, setTrainingRows] = useState(() => Math.max(rawData.training_course?.length || 0, 3))
  const [workRows, setWorkRows] = useState(() => Math.max(rawData.company_name?.length || 0, 3))
  const getValue = (name, fallback = '') => {
    const value = rawData[name] ?? profile?.[name] ?? fallback
    return Array.isArray(value) ? value[0] || '' : value
  }
  const getArrayValue = (name, index, fallback = '') => rawData[name]?.[index] ?? (index === 0 ? fallback : '')
  const getEducationValue = (name, level, index) => {
    const savedLevels = Array.isArray(rawData.education_level) ? rawData.education_level : []
    const savedIndex = savedLevels.findIndex((savedLevel) => String(savedLevel).trim().toLowerCase() === level.toLowerCase())
    return getArrayValue(name, savedIndex >= 0 ? savedIndex : index)
  }
  const getPreferenceLocation = (locationType, index) => {
    const locationField = locationType === 'Local' ? 'preferred_work_location_local' : 'preferred_work_location_overseas'
    const savedLocation = getArrayValue(locationField, index)
    if (savedLocation) return savedLocation
    const legacyType = String(getArrayValue('preferred_work_location_type', index)).toLowerCase()
    const legacyLocation = getArrayValue('preferred_work_location', index)
    if (legacyType === locationType.toLowerCase()) return legacyLocation
    return locationType === 'Local' && index === 0 ? (job?.location || '') : ''
  }
  const disabilityTypes = [['Visual', 'Visual'], ['Speech', 'Speech'], ['Mental', 'Mental'], ['Hearing', 'Hearing'], ['Physical', 'Physical']]
  const skillsCol1 = ['Auto mechanic', 'Beautician', 'Carpentry work', 'Computer literate', 'Domestic chores', 'Driver']
  const skillsCol2 = ['Electrician', 'Embroidery', 'Gardening', 'Masonry', 'Painter / artist', 'Painting jobs']
  const skillsCol3 = ['Photography', 'Plumbing', 'Sewing dresses', 'Stenography', 'Tailoring']
  const languageRows = [['English', 'language_english'], ['Filipino', 'language_filipino'], ['Mandarin', 'language_mandarin']]
  const languageSkills = ['Read', 'Write', 'Speak', 'Understand']

  return (
    <form className="application-panel peso-application-form jobseeker-application-form nsrp-form1" onSubmit={onSubmit}>
      <input type="hidden" name="program_id" value="2" />
      <input type="hidden" name="program_code" value="JOB" />
      {job?.id && <input type="hidden" name="job_id" value={job.id} />}
      <input type="hidden" name="purpose_or_position" value="National Skills Registration Program" />
      <input type="hidden" name="place_or_agency" value="PESO Agoo" />

      <div className="jobseeker-paper-page jobseeker-paper-page-one nsrp-sheet">
        <div className="nsrp-top-meta">NSRP Form 1<br />January 2017</div>
        <header className="nsrp-doc-header">
          <div className="nsrp-header-text">
            <span className="nsrp-republic">Republic of the Philippines</span>
            <p className="nsrp-dept">Department of Labor and Employment</p>
            <h2 id="application-dialog-title">NATIONAL SKILLS REGISTRATION PROGRAM</h2>
            <p className="nsrp-form-subtitle">JOBSEEKER REGISTRATION FORM</p>
          </div>
        </header>

        <div className="nsrp-instructions-box">
          <strong>INSTRUCTIONS:</strong> Please fill out the form legibly in block letters using a ballpoint pen. Check appropriate boxes. Please do not leave any items unanswered. Indicate &rdquo;NA&rdquo; if not applicable. You may use extra sheet if needed. Submit accomplished form to the Public Employment Service Office (PESO) Manager or Officer in your city/municipality.
        </div>

        <div className="nsrp-section-bar">I. PERSONAL INFORMATION</div>
        <div className="nsrp-grid-4 nsrp-name-grid">
          <label className="nsrp-cell-field"><input name="last_name" aria-label="Surname" defaultValue={getValue('last_name', nameParts.at(-1) || '')} required /><span>SURNAME</span></label>
          <label className="nsrp-cell-field"><input name="first_name" aria-label="First name" defaultValue={getValue('first_name', nameParts[0] || '')} required /><span>FIRST NAME</span></label>
          <label className="nsrp-cell-field"><input name="middle_name" aria-label="Middle name" defaultValue={getValue('middle_name', nameParts.slice(1, -1).join(' '))} /><span>MIDDLE NAME</span></label>
          <label className="nsrp-cell-field"><input name="suffix" aria-label="Suffix" placeholder="Ex: Sr., Jr., III" defaultValue={getValue('suffix')} /><span>SUFFIX <small>(Ex: Sr., Jr., III, etc.)</small></span></label>
        </div>

        <div className="nsrp-grid-4">
          <label className="nsrp-cell-field"><input name="birth_date" type="date" aria-label="Date of birth" defaultValue={getValue('birth_date')} required /><span>DATE OF BIRTH <small>(mm/dd/yyyy)</small></span></label>
          <div className="nsrp-cell-box" role="group" aria-label="Sex"><span className="nsrp-box-title">SEX</span><div className="nsrp-inline-checks">{['Male', 'Female'].map((sex) => (<label key={sex} className="nsrp-check-label"><input type="radio" name="gender" value={sex} defaultChecked={getValue('gender') === sex} required /><span>{sex}</span></label>))}</div></div>
          <label className="nsrp-cell-field"><input name="religion" aria-label="Religion" defaultValue={getValue('religion')} /><span>RELIGION</span></label>
          <div className="nsrp-cell-box" role="group" aria-label="Civil status"><span className="nsrp-box-title">CIVIL STATUS</span><div className="nsrp-inline-checks">{['Single', 'Married', 'Widowed'].map((item) => (<label key={item} className="nsrp-check-label"><input type="radio" name="civil_status" value={item} defaultChecked={getValue('civil_status') === item} required /><span>{item}</span></label>))}</div></div>
        </div>

        <div className="nsrp-address-split">
          <div className="nsrp-address-block"><ApplicantAddressFields prefix="present" title="PRESENT ADDRESS" initial={rawData} showCountry={false} /></div>
          <div className="nsrp-address-block"><ApplicantAddressFields prefix="permanent" title="PERMANENT ADDRESS" initial={rawData} showCountry={false} /></div>
        </div>

        <div className="nsrp-grid-4">
          <label className="nsrp-cell-field"><input name="tin" aria-label="TIN" defaultValue={getValue('tin')} /><span>TIN</span></label>
          <label className="nsrp-cell-field"><input name="height_feet" aria-label="Height in feet" defaultValue={getValue('height_feet')} /><span>HEIGHT <small>(ft.)</small></span></label>
          <label className="nsrp-cell-field"><input name="contact_number" type="tel" aria-label="Contact numbers" defaultValue={getValue('contact_number')} required /><span>CONTACT NUMBER/S</span></label>
          <label className="nsrp-cell-field"><input name="email" type="email" aria-label="Email address" defaultValue={getValue('email', profile?.email || '')} /><span>EMAIL ADDRESS</span></label>
        </div>

        <div className="nsrp-disability-row" role="group" aria-label="Disability">
          <span className="nsrp-box-title">DISABILITY</span>
          <div className="nsrp-disability-checks">
            {disabilityTypes.map(([val, lbl]) => (<label key={val} className="nsrp-check-label"><input type="checkbox" name="disability_types[]" value={val} defaultChecked={(rawData.disability_types || []).includes(val)} /><span>{lbl}</span></label>))}
            <label className="nsrp-check-label nsrp-inline-specify-wrap"><input type="checkbox" name="disability_types[]" value="Others" defaultChecked={(rawData.disability_types || []).includes('Others')} /><span>Others, please specify:</span><input className="nsrp-underline-input" name="disability_other" aria-label="Other disability" defaultValue={getValue('disability_other')} /></label>
          </div>
        </div>
      </div>
    </form>
  )
}

export default JobSeekerApplicationForm
