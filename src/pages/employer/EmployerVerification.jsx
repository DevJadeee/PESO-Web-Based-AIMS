export default function EmployerVerification({ isApproved = false, employerProfile }) {
  return (
    <section className="employer-page-section">
      <div className="employer-page-heading">
        <div>
          <span className="employer-eyebrow">Trust and access</span>
          <h2>Employer verification</h2>
          <p>Verified employers receive posting privileges and a stronger candidate signal.</p>
        </div>
      </div>
      <div className="verification-layout">
        <section className="employer-panel verification-status">
          <div className={`verification-icon ${isApproved ? 'approved' : 'pending'}`}>{isApproved ? '✓' : '!'}</div>
          <span className={`job-status ${isApproved ? 'active' : 'review'}`}>
            {isApproved ? 'Verified' : 'In review'}
          </span>
          <h3>{employerProfile?.name || 'Employer account'}</h3>
          <p>
            {isApproved
              ? 'Your employer account is approved. You can submit vacancies for PESO review and manage your applicants.'
              : 'Your employer account is awaiting PESO approval. Vacancy posting is unavailable until approval.'}
          </p>
          <div className="verification-account-status">
            <span>Posting access</span>
            <strong>{isApproved ? 'Enabled' : 'Awaiting account approval'}</strong>
          </div>
        </section>
        <section className="employer-panel verification-documents">
          <div className="employer-panel-heading">
            <div>
              <span className="employer-eyebrow">Account information</span>
              <h3>Registered employer</h3>
            </div>
          </div>
          <div className="verification-detail">
            <span>Organization</span>
            <strong>{employerProfile?.name || 'Not available'}</strong>
          </div>
          <div className="verification-detail">
            <span>Account email</span>
            <strong>{employerProfile?.email || 'Not available'}</strong>
          </div>
          <div className="verification-detail">
            <span>Primary contact</span>
            <strong>{employerProfile?.contact_person_name || 'Not provided'}</strong>
          </div>
          <div className="verification-detail">
            <span>Contact number</span>
            <strong>{employerProfile?.contact_number || 'Not provided'}</strong>
          </div>
          <p className="verification-note">Document uploads and review details are not currently available in this account view.</p>
        </section>
      </div>
    </section>
  )
}
