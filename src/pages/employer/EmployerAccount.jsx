import Login from '../auth/Login'

export default function EmployerAccount({ onLogin }) {
  return <Login initialMode="employer" onLogin={onLogin} />
}
