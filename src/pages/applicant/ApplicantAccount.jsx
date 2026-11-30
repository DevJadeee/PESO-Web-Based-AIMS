import Login from '../auth/Login'

export default function ApplicantAccount({ onLogin }) {
  return <Login initialMode="applicant" onLogin={onLogin} />
}
