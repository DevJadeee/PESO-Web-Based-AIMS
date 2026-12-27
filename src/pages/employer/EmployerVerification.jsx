export default function EmployerVerification({ isApproved = false, employerProfile }) {
  return (
    <section className="employer-page-section">
      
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
        
      </div>
    </section>
  )
}
