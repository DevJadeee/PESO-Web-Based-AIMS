import './App.css'
import { useEffect, useState } from 'react'
import LoginPage from './pages/auth/Login'
import AdminLayoutView from './layouts/AdminLayout'
import AdminHelpDesk from './components/admin/AdminHelpDesk'
import { getInitialRoute, getRoutePath } from './routes/AppRoutes'
import { useAuth } from './hooks/useAuth'
import DashboardPage from './pages/admin/Dashboard'
import ApplicantsPage from './pages/admin/Applicants'
import JobVacanciesPage from './pages/admin/JobVacancies'
import ReportsPage from './pages/admin/Reports'
import SettingsPage from './pages/admin/Settings'
import EmployerApprovalsPage from './pages/admin/EmployerApprovals'
import QRPosterPage from './pages/admin/QRPoster'
import ProgramApplicationsPage from './pages/admin/ProgramApplications'
import ApplicantProfilePage from './pages/admin/ApplicantProfile'
import ApplicationProfilePage from './pages/admin/ApplicationProfile'
import ApplicantAssessmentPage from './pages/admin/ApplicantAssessment'
import EmployerLayout from './layouts/EmployerLayout'
import EmployerDashboardPage from './pages/employer/EmployerDashboard'
import EmployerJobsPage from './pages/employer/EmployerJobs'
import EmployerCandidatesPage from './pages/employer/EmployerCandidates'
import EmployerVerificationPage from './pages/employer/EmployerVerification'
import EmployerAccountDetailsPage from './pages/employer/EmployerAccountDetails'
import EmployerMessagesPage from './pages/employer/EmployerMessages'
import EmployerAgencyProfilePage from './pages/employer/EmployerAgencyProfile'
import EmployerSettingsPage from './pages/employer/EmployerSettings'
import ApplicantDashboardPage from './pages/applicant/ApplicantDashboard'
import ApplicantFaqChatbot from './components/ApplicantFaqChatbot'
import { api } from './services/api'

function App() {
  const { authenticated, login, logout } = useAuth()
  const [page, setPage] = useState(() => getInitialRoute(window.location.pathname))
  const [, setApplicantAuthVersion] = useState(0)
  const navigate = (nextPage) => {
    window.history.pushState({}, '', getRoutePath(nextPage))
    setPage(nextPage)
  }
  const handleApplicantLogout = async () => {
    try {
      await api.logout()
    } catch {}
    sessionStorage.removeItem('peso-applicant')
    window.history.replaceState({}, '', getRoutePath('login'))
    setPage('login')
  }
  useEffect(() => {
    const handlePopState = () => {
      const nextPage = getInitialRoute(window.location.pathname)
      const applicantLoggedIn = sessionStorage.getItem('peso-applicant') === 'true'
      const employerLoggedIn = sessionStorage.getItem('obrakonek-employer') === 'true'
      const adminLoggedIn = sessionStorage.getItem('peso-admin') === 'true'

      if ((nextPage === 'login' || nextPage === 'employer-account' || nextPage === 'applicant-account' || nextPage === 'register') && (applicantLoggedIn || employerLoggedIn || adminLoggedIn)) {
        if (applicantLoggedIn) {
          window.history.replaceState({}, '', getRoutePath('applicant-dashboard'))
          setPage('applicant-dashboard')
          return
        }
        if (employerLoggedIn) {
          window.history.replaceState({}, '', getRoutePath('employer-dashboard'))
          setPage('employer-dashboard')
          return
        }
        window.history.replaceState({}, '', getRoutePath('dashboard'))
        setPage('dashboard')
        return
      }

      setPage(nextPage)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])
  const employerPage = page.startsWith('employer-')
  const handleLogin = (user) => {
    if (user?.role === 'employer') {
      sessionStorage.setItem('obrakonek-employer', 'true')
      sessionStorage.setItem('obrakonek-employer-status', user.status || 'approved')
      window.history.replaceState({}, '', getRoutePath('employer-dashboard'))
      setPage('employer-dashboard')
      return
    }
    if (user?.role === 'applicant') {
      sessionStorage.setItem('peso-applicant', 'true')
      setApplicantAuthVersion((version) => version + 1)
      window.history.replaceState({}, '', getRoutePath('applicant-dashboard'))
      setPage('applicant-dashboard')
      return
    }
    login()
    window.history.replaceState({}, '', getRoutePath('dashboard'))
    setPage('dashboard')
  }
  if (employerPage && sessionStorage.getItem('obrakonek-employer') !== 'true')
    return <LoginPage onLogin={handleLogin} />
  if (employerPage)
    return (
      <EmployerLayout
        page={page}
        setPage={navigate}
        onLogout={() => {
          sessionStorage.removeItem('obrakonek-employer')
          sessionStorage.removeItem('obrakonek-employer-status')
          navigate('login')
        }}
        approved={sessionStorage.getItem('obrakonek-employer-status') !== 'pending'}
      >
        {page === 'employer-dashboard' ? <EmployerDashboardPage setPage={navigate} /> : null}
        {page === 'employer-jobs' || page === 'employer-jobs-new' ? (
          <EmployerJobsPage newJob={page === 'employer-jobs-new'} setPage={navigate} />
        ) : null}
        {page === 'employer-candidates' ? <EmployerCandidatesPage /> : null}
        {page === 'employer-verification' ? <EmployerVerificationPage /> : null}
        {page === 'employer-details' ? <EmployerAccountDetailsPage /> : null}
        {page === 'employer-messages' ? <EmployerMessagesPage /> : null}
        {page === 'employer-profile' ? <EmployerAgencyProfilePage /> : null}
        {page === 'employer-settings' ? <EmployerSettingsPage /> : null}
      </EmployerLayout>
    )
  if (page === 'login') return <LoginPage initialMode="signin" onLogin={handleLogin} />
  if (page === 'employer-account') return <LoginPage initialMode="employer" onLogin={handleLogin} />
  if (page === 'register' || page === 'applicant-account') return <LoginPage initialMode="applicant" onLogin={handleLogin} />
  const applicantPage = page === 'applicant-dashboard' || page === 'applicant-applications' || page === 'applicant-profile' || page === 'applicant-messages' || page === 'applicant-settings' || page.startsWith('applicant-job-') || page.startsWith('applicant-apply-')
  if (applicantPage && sessionStorage.getItem('peso-applicant') !== 'true') return <LoginPage onLogin={handleLogin} />
  if (page === 'applicant-dashboard')
    return [<ApplicantDashboardPage onNavigate={navigate} onLogout={handleApplicantLogout} />, <ApplicantFaqChatbot key="faq-bot" />]
  if (page === 'applicant-applications')
    return [<ApplicantDashboardPage mode="applications" onNavigate={navigate} onLogout={handleApplicantLogout} />, <ApplicantFaqChatbot key="faq-bot" />]
  if (page === 'applicant-profile')
    return [<ApplicantDashboardPage mode="profile" onNavigate={navigate} onLogout={handleApplicantLogout} />, <ApplicantFaqChatbot key="faq-bot" />]
  if (page === 'applicant-messages') return [<ApplicantDashboardPage mode="messages" onNavigate={navigate} onLogout={handleApplicantLogout} />, <ApplicantFaqChatbot key="faq-bot" />]
  if (page === 'applicant-settings') return [<ApplicantDashboardPage mode="settings" onNavigate={navigate} onLogout={handleApplicantLogout} />, <ApplicantFaqChatbot key="faq-bot" />]
  const applicantJob = page.match(/^applicant-job-(\d+)$/)
  if (applicantJob)
    return [<ApplicantDashboardPage mode="job" jobId={applicantJob[1]} onNavigate={navigate} onLogout={handleApplicantLogout} />, <ApplicantFaqChatbot key="faq-bot" />]
  const applicantApply = page.match(/^applicant-apply-(\d+)$/)
  if (applicantApply)
    return [<ApplicantDashboardPage mode="apply" jobId={applicantApply[1]} onNavigate={navigate} onLogout={handleApplicantLogout} />, <ApplicantFaqChatbot key="faq-bot" />]
  if (!authenticated)
    return <LoginPage onLogin={handleLogin} />
  const applicantRoute = page.match(/^applicant-(\d+)(-edit)?$/)
  const applicationRoute = page.match(/^application-(\d+)(-edit)?$/)
  const content = applicantRoute ? (
    <ApplicantProfilePage id={applicantRoute[1]} edit={Boolean(applicantRoute[2])} />
  ) : applicationRoute ? (
    <ApplicationProfilePage id={applicationRoute[1]} edit={Boolean(applicationRoute[2])} />
  ) : page === 'dashboard' ? (
    <DashboardPage setPage={setPage} />
  ) : page === 'vacancies' ? (
    <JobVacanciesPage />
  ) : page === 'pending-jobs' ? (
    <JobVacanciesPage initialFilter="pending" />
  ) : page === 'reports' ? (
    <ReportsPage />
  ) : page === 'admin-employer-approvals' ? (
    <EmployerApprovalsPage />
  ) : page === 'settings' ? (
    <SettingsPage />
  ) : page === 'qr' ? (
    <QRPosterPage />
  ) : page === 'assessment' ? (
    <ApplicantAssessmentPage />
  ) : page === 'helpdesk' ? (
    <AdminHelpDesk />
  ) : ['gip', 'job', 'spes'].includes(page) ? (
    <ProgramApplicationsPage code={page.toUpperCase()} />
  ) : (
    <ApplicantsPage />
  )
  return (
    <AdminLayoutView
      page={page}
      setPage={navigate}
      onLogout={() => {
        logout()
        navigate('login')
      }}
    >
      {content}
    </AdminLayoutView>
  )
}

export default App
