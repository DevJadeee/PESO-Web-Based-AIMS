import { useState , useEffect } from 'react'
import { authService } from '../../services/authService'
import { api } from '../../services/api'
import { isGmailAddress } from '../../lib/email'
import { getPasswordStrength, isStrongPassword } from '../../lib/password'

export default function Login({ onLogin, initialMode = 'signin' }) {
  const [mode, setMode] = useState(initialMode)
  const [showPassword, setShowPassword] = useState(false)
  const [showSignupPassword, setShowSignupPassword] = useState(false)
  const [showSignupConfirmPassword, setShowSignupConfirmPassword] = useState(false)
  const [signupPassword, setSignupPassword] = useState('')
  const [signupStep, setSignupStep] = useState(1); const [signupOtpCode, setSignupOtpCode] = useState(""); const [acceptedTerms, setAcceptedTerms] = useState(false); const [pendingSignupEmail, setPendingSignupEmail] = useState("")
  const [forgotStep, setForgotStep] = useState(1)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotCode, setForgotCode] = useState('')
  const [forgotNewPassword, setForgotNewPassword] = useState('')
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('')
  const [showForgotPassword, setShowForgotPassword] = useState(false)
  const [error, setError] = useState(function() { if (sessionStorage.getItem('peso-applicant-session-expired') !== 'true') return ''; sessionStorage.removeItem('peso-applicant-session-expired'); return 'Your applicant session expired. Please sign in again.' })
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

  const switchMode = function(m) {
    setMode(m)
    setError('')
    setSuccess('')
    setSignupPassword('')
    setShowSignupPassword(false)
    setShowSignupConfirmPassword(false)
    setSignupStep(1); setSignupOtpCode(""); setAcceptedTerms(false); setPendingSignupEmail("")
    setForgotStep(1)
    setForgotCode('')
    setForgotNewPassword('')
    setForgotConfirmPassword('')
    setShowForgotPassword(false)
  }

  const validateSignupStep = function(form, step) {
    for (const inp of form.querySelectorAll('[data-signup-step="' + step + '"] input')) {
      if (!inp.checkValidity()) { inp.reportValidity(); return false }
    }
    return true
  }

  const sendOtpAndAdvance = async function(f, role) { const em = String(f.elements.namedItem("email")?.value ? f.elements.namedItem("email").value : "").trim(), pw = String(f.elements.namedItem("password")?.value ? f.elements.namedItem("password").value : ""), cpw = String(f.elements.namedItem("confirm_password")?.value ? f.elements.namedItem("confirm_password").value : ""); if (!isStrongPassword(pw)) return setError("Choose a stronger password using all requirements below."); if (pw !== cpw) return setError("Passwords do not match."); const nm = role === "employer" ? String(f.elements.namedItem("name")?.value ? f.elements.namedItem("name").value : "").trim() : [f.elements.namedItem("first_name")?.value, f.elements.namedItem("last_name")?.value].filter(Boolean).join(" ").trim(); setLoading(true); setError(""); setSuccess(""); try { const res = await api.sendRegistrationCode({ email: em, role: role, name: nm }); setPendingSignupEmail(em); setSignupOtpCode(""); setAcceptedTerms(false); setSuccess(res.message ? res.message : "6-digit code sent to " + em); setSignupStep(4); } catch (err) { setError(err.message ? err.message : "Unable to send verification code."); } finally { setLoading(false); } }
  const nextSignupStep = async function(e) { const f = e.currentTarget.form; if (!validateSignupStep(f, signupStep)) return; if (signupStep === 2) { if (!isGmailAddress(String(f.elements.namedItem("email")?.value ? f.elements.namedItem("email").value : ""))) return setError("Please use an email ending in @gmail.com or @student.dmmmsu.edu.ph."); } if (signupStep === 3) { await sendOtpAndAdvance(f, mode === "employer" ? "employer" : "applicant"); return; } setError(""); setSignupStep(function(s) { return Math.min(s + 1, 4); }); }

  const ic = {
    mail: (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>),
    lock: (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="3"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>),
    key: (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/></svg>),
    user: (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.8-3.6 5-5 8-5s6.2 1.4 8 5"/></svg>),
    bldg: (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M8 10h.01M16 10h.01M8 14h.01M16 14h.01"/></svg>),
    phone: (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>),
    eyeOn: (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>),
    eyeOff: (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>)
  }

  const submitLogin = async function(ev) {
    ev.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)
    const f = new FormData(ev.currentTarget)
    try {
      const r = await authService.login({ email: String(f.get('email') || '').trim(), password: f.get('password'), verification_code: signupOtpCode.trim(), accepted_terms: true })
      onLogin(r.user)
    } catch (err) {
      setError(err?.message || 'The provided credentials do not match our records.')
    } finally {
      setLoading(false)
    }
  }

  const submitForgotRequest = async function(ev) {
    ev.preventDefault()
    setError('')
    setSuccess('')
    const email = forgotEmail.trim()
    if (!email) return setError('Please enter your registered Gmail address.')
    setLoading(true)
    try {
      const res = await api.requestPasswordReset(email)
      setSuccess(res.message || 'Verification code sent to your email.')
      setForgotStep(2)
    } catch (err) {
      setError(err.message || 'Unable to send verification code.')
    } finally {
      setLoading(false)
    }
  }

  const submitForgotReset = async function(ev) {
    ev.preventDefault()
    setError('')
    setSuccess('')
    if (forgotCode.trim().length !== 6) return setError('Please enter the 6-digit code sent to your Gmail.')
    if (!isStrongPassword(forgotNewPassword)) return setError('Choose a stronger password using all requirements below.')
    if (forgotNewPassword !== forgotConfirmPassword) return setError('Passwords do not match.')
    setLoading(true)
    try {
      const res = await api.confirmPasswordReset({
        email: forgotEmail.trim(),
        code: forgotCode.trim(),
        newPassword: forgotNewPassword,
      })
      switchMode('signin')
      setSuccess(res.message || 'Password updated! Sign in with your new password.')
    } catch (err) {
      setError(err.message || 'Unable to reset password.')
    } finally {
      setLoading(false)
    }
  }

  const submitApplicant = async function(ev) {
    ev.preventDefault()
    setError('')
    setSuccess('')
    if (!validateSignupStep(ev.currentTarget, 1) || !validateSignupStep(ev.currentTarget, 2) || !validateSignupStep(ev.currentTarget, 3)) return
    const f = new FormData(ev.currentTarget)
    const email = String(f.get('email') || '').trim(), first_name = String(f.get('first_name') || '').trim(), middle_name = String(f.get('middle_name') || '').trim(), last_name = String(f.get('last_name') || '').trim(), suffix = String(f.get('suffix') || '').trim()
    if (signupOtpCode.trim().length !== 6) return setError('Enter the 6-digit verification code sent to your Gmail.'); if (!acceptedTerms) return setError('Please read and agree to the Terms and Conditions.'); if (f.get('password') !== f.get('confirm_password')) return setError('Passwords do not match.')
    if (!first_name || !last_name) return setError('Please enter your first and last name.')
    if (!isGmailAddress(email)) return setError('Please use an email ending in @gmail.com or @student.dmmmsu.edu.ph.')
    if (!isStrongPassword(String(f.get('password') || ''))) return setError('Choose a stronger password using all requirements below.')
    setLoading(true)
    try {
      await api.applicant.register({ first_name, middle_name, last_name, suffix, email, password: f.get('password') })
      setSuccess('Applicant account created! You can now sign in below.')
      setMode('signin')
    } catch (err) {
      setError(err.message || 'Unable to create applicant account.')
    } finally {
      setLoading(false)
    }
  }

  const submitEmployer = async function(ev) {
    ev.preventDefault()
    setError('')
    setSuccess('')
    if (!validateSignupStep(ev.currentTarget, 1) || !validateSignupStep(ev.currentTarget, 2) || !validateSignupStep(ev.currentTarget, 3)) return
    const f = new FormData(ev.currentTarget)
    const email = String(f.get('email') || '').trim(), contact_first_name = String(f.get('contact_first_name') || '').trim(), contact_middle_name = String(f.get('contact_middle_name') || '').trim(), contact_last_name = String(f.get('contact_last_name') || '').trim(), contact_suffix = String(f.get('contact_suffix') || '').trim()
    if (signupOtpCode.trim().length !== 6) return setError('Enter the 6-digit verification code sent to your Gmail.'); if (!acceptedTerms) return setError('Please read and agree to the Terms and Conditions.'); if (f.get('password') !== f.get('confirm_password')) return setError('Passwords do not match.')
    if (!contact_first_name || !contact_last_name) return setError('Please enter the contact person first and last name.')
    if (!isGmailAddress(email)) return setError('Please use an email ending in @gmail.com or @student.dmmmsu.edu.ph.')
    if (!isStrongPassword(String(f.get('password') || ''))) return setError('Choose a stronger password using all requirements below.')
    setLoading(true)
    try {
      await api.employer.register({ name: f.get('name'), contact_first_name, contact_middle_name, contact_last_name, contact_suffix, email, password: f.get('password'), contact_number: f.get('contact_number'), position: String(f.get('position') ? f.get('position') : '').trim(), agency_type: String(f.get('agency_type') ? f.get('agency_type') : '').trim(), address: String(f.get('address') ? f.get('address') : '').trim(), verification_code: signupOtpCode.trim(), accepted_terms: true })
      setSuccess('Employer registration submitted for PESO review. You can sign in once approved.')
      setMode('signin')
    } catch (err) {
      setError(err.message || 'Unable to submit employer registration.')
    } finally {
      setLoading(false)
    }
  }

  return (<div className="login-page">
    <div className="login-blank"><div className="login-brand">
      <span className="login-pill-badge">OFFICIAL EMPLOYMENT PORTAL</span>
      <div className="login-logo"><img src="/peso-logo.svg" alt="PESO Agoo logo" /></div>
      <p className="login-eyebrow">MUNICIPALITY OF AGOO, LA UNION</p><h2>Public Employment Service Office</h2>
      <p className="login-copy">Connect directly with verified local employers, explore open careers,<br />and apply to PESO livelihood and training programs in one place.</p>
      <div className="login-brand-footer"><div className="login-brand-divider"><span /></div><div className="login-brand-pillars"><span>Job Matching</span><i>•</i><span>Livelihood</span><i>•</i><span>Skills Training</span></div><p className="login-brand-note">Local Government Unit of Agoo • Public Employment Service</p></div>
    </div></div>
    <div className="login-side"><div className="login-box">
      <div className="login-mobile-brand"><img src="/peso-logo.svg" alt="PESO Agoo" /><span>PESO Agoo Career Portal</span></div>
      <div className="auth-mode-tabs">
        <button type="button" className={mode==='signin' || mode==='forgot' ? 'auth-mode-tab active' : 'auth-mode-tab'} onClick={function(){switchMode('signin')}}>Sign In</button>
        <button type="button" className={mode==='applicant' ? 'auth-mode-tab active' : 'auth-mode-tab'} onClick={function(){switchMode('applicant')}}>Jobseeker</button>
        <button type="button" className={mode==='employer' ? 'auth-mode-tab active' : 'auth-mode-tab'} onClick={function(){switchMode('employer')}}>Employer</button>
      </div>
      {error && <div className="form-error">{error}</div>}
      {success && <div className="form-success">{success}</div>}

      {mode==='signin' && (<form onSubmit={submitLogin}>
        <div className="login-title"><h1>Sign in to your account</h1><p>Enter your credentials to access your dashboard</p></div>
        <label>Email Address</label>
        <div className="field-icon"><span className="icon">{ic.mail}</span><input name="email" type="email" placeholder="name@example.com" defaultValue="pesoagoosystem@gmail.com" required /></div>
        <label>Password</label>
        <div className="field-icon"><span className="icon">{ic.lock}</span><input name="password" type={showPassword?'text':'password'} placeholder="Enter your password" defaultValue="password123" required /><button type="button" className="icon-button" onClick={function(){setShowPassword(!showPassword)}}>{showPassword?ic.eyeOff:ic.eyeOn}</button></div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '-6px', marginBottom: '14px' }}>
          <button type="button" className="link-button" style={{ fontSize: '0.84rem', color: '#2563eb', fontWeight: 500 }} onClick={function(){ switchMode('forgot') }}>Forgot password?</button>
        </div>
        <button className="login-button" disabled={loading}>{loading?'Signing In...':'Sign In'}</button>
        
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:10,margin:"14px 0",color:"#6b7280",fontSize:12,textAlign:"center"}}><span style={{flex:1,height:1,backgroundColor:"#d1d5db"}}/><span>New to PESO Agoo Portal?</span><span style={{flex:1,height:1,backgroundColor:"#d1d5db"}}/></div>
        <div className="login-alt-actions"><button type="button" className="login-outline-btn" onClick={function(){switchMode('applicant')}}>Register as Jobseeker</button><button type="button" className="login-outline-btn" onClick={function(){switchMode('employer')}}>Register as Employer</button></div>
      </form>)}

      {mode==='forgot' && (forgotStep === 1 ? (
        <form onSubmit={submitForgotRequest}>
          <div className="login-title"><h1>Reset your password</h1><p>Enter your registered Gmail address to receive a 6-digit verification code</p></div>
          <label>Registered Gmail Address</label>
          <div className="field-icon"><span className="icon">{ic.mail}</span><input type="email" value={forgotEmail} onChange={function(e){setForgotEmail(e.target.value)}} placeholder="e.g. peso@gmail.com" required /></div>
          <button className="login-button" disabled={loading}>{loading ? 'Sending Code...' : 'Send 6-Digit Code'}</button>
          <p className="signup-link">Remembered your password? <button type="button" className="link-button" onClick={function(){switchMode('signin')}}>Back to Sign In</button></p>
        </form>
      ) : (
        <form onSubmit={submitForgotReset}>
          <div className="login-title"><h1>Enter verification code</h1><p>We sent a 6-digit code to <strong>{forgotEmail}</strong> (valid for 10 minutes)</p></div>
          <label>6-Digit Verification Code</label>
          <div className="field-icon"><span className="icon">{ic.key}</span><input type="text" inputMode="numeric" maxLength="6" value={forgotCode} onChange={function(e){setForgotCode(e.target.value.replace(/\D/g, '').slice(0, 6))}} placeholder="000000" style={{ letterSpacing: '0.28em', fontWeight: 700 }} required /></div>
          <label>New Password</label>
          <div className="field-icon"><span className="icon">{ic.lock}</span><input type={showForgotPassword?'text':'password'} minLength="8" value={forgotNewPassword} onChange={function(e){setForgotNewPassword(e.target.value)}} placeholder="Create a strong password" required /><button type="button" className="icon-button" onClick={function(){setShowForgotPassword(!showForgotPassword)}}>{showForgotPassword?ic.eyeOff:ic.eyeOn}</button></div>
          <PasswordStrengthGuide password={forgotNewPassword} />
          <label>Confirm New Password</label>
          <div className="field-icon"><span className="icon">{ic.lock}</span><input type={showForgotPassword?'text':'password'} minLength="8" value={forgotConfirmPassword} onChange={function(e){setForgotConfirmPassword(e.target.value)}} placeholder="Re-enter new password" required /></div>
          <button className="login-button" disabled={loading}>{loading ? 'Updating Password...' : 'Reset Password'}</button>
          <p className="signup-link" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <button type="button" className="link-button" onClick={function(){setForgotStep(1); setError(''); setSuccess('')}}>Change email / Resend</button>
            <button type="button" className="link-button" onClick={function(){switchMode('signin')}}>Back to Sign In</button>
          </p>
        </form>
      ))}

      {mode==='applicant' && (<form onSubmit={submitApplicant}><div className="login-title"><h1>Create Jobseeker Account</h1><p>Build your profile to apply for local jobs and PESO programs</p></div><SignupProgress step={signupStep} /><div className="signup-step" data-signup-step="1" hidden={signupStep!==1}><label>First Name</label><div className="field-icon"><span className="icon">{ic.user}</span><input name="first_name" required={signupStep===1} placeholder="e.g. Maria" /></div><label>Middle Name (optional)</label><div className="field-icon"><span className="icon">{ic.user}</span><input name="middle_name" placeholder="Middle name" /></div><label>Last Name</label><div className="field-icon"><span className="icon">{ic.user}</span><input name="last_name" required={signupStep===1} placeholder="e.g. Santos" /></div><label>Suffix (optional)</label><div className="field-icon"><span className="icon">{ic.user}</span><input name="suffix" placeholder="e.g. Jr., Sr., III" /></div></div><div className="signup-step" data-signup-step="2" hidden={signupStep!==2}><label>Email Address</label><div className="field-icon"><span className="icon">{ic.mail}</span><input name="email" type="email" required={signupStep===2} placeholder="e.g. peso@gmail.com" /></div><p className="signup-field-hint">Use an email ending in @gmail.com or @student.dmmmsu.edu.ph.</p></div><div className="signup-step" data-signup-step="3" hidden={signupStep!==3}><label>Password</label><div className="field-icon"><span className="icon">{ic.lock}</span><input name="password" type={showSignupPassword?'text':'password'} minLength="8" required={signupStep===3} placeholder="Create a strong password" onChange={function(e){setSignupPassword(e.target.value)}} /><button type="button" className="icon-button" onClick={function(){setShowSignupPassword(!showSignupPassword)}}>{showSignupPassword?ic.eyeOff:ic.eyeOn}</button></div><PasswordStrengthGuide password={signupPassword} /><label>Confirm Password</label><div className="field-icon"><span className="icon">{ic.lock}</span><input name="confirm_password" type={showSignupConfirmPassword?'text':'password'} minLength="8" required={signupStep===3} placeholder="Re-enter password" /><button type="button" className="icon-button" onClick={function(){setShowSignupConfirmPassword(!showSignupConfirmPassword)}}>{showSignupConfirmPassword?ic.eyeOff:ic.eyeOn}</button></div></div><div className="signup-step" data-signup-step="4" hidden={signupStep!==4}><VerifyAndTermsStep email={pendingSignupEmail} code={signupOtpCode} setCode={setSignupOtpCode} acceptedTerms={acceptedTerms} setAcceptedTerms={setAcceptedTerms} onResend={function(e){sendOtpAndAdvance(e.currentTarget.form,"applicant")}} loading={loading} icon={ic.key} roleLabel="Jobseeker" /></div><div className="signup-step-actions">{signupStep>1 && <button className="signup-back-button" type="button" onClick={function(){setSignupStep(function(s){return s-1})}}>Back</button>}{signupStep<4?<button className="login-button" type="button" disabled={loading} onClick={nextSignupStep}>{loading?"Sending Code...":(signupStep===3?"Verify Email":"Continue")}</button>:<button className="login-button" disabled={loading}>{loading?'Creating Account...':'Create Jobseeker Account'}</button>}</div><p className="signup-link">Already have an account? <button type="button" className="link-button" onClick={function(){switchMode('signin')}}>Sign in</button></p></form>)}
      {mode==='employer' && (<form onSubmit={submitEmployer}><div className="login-title"><h1>Register Employer Account</h1><p>Post job openings and hire verified local talent</p></div><SignupProgress step={signupStep} /><div className="signup-step" data-signup-step="1" hidden={signupStep!==1}><label>Company / Organization Name</label><div className="field-icon"><span className="icon">{ic.bldg}</span><input name="name" required={signupStep===1} placeholder="e.g. Agoo Distribution Center" /></div><label>Contact First Name</label><div className="field-icon"><span className="icon">{ic.user}</span><input name="contact_first_name" required={signupStep===1} placeholder="First name" /></div><label>Contact Middle Name (optional)</label><div className="field-icon"><span className="icon">{ic.user}</span><input name="contact_middle_name" placeholder="Middle name" /></div><label>Contact Last Name</label><div className="field-icon"><span className="icon">{ic.user}</span><input name="contact_last_name" required={signupStep===1} placeholder="Last name" /></div><label>Contact Suffix (optional)</label><div className="field-icon"><span className="icon">{ic.user}</span><input name="contact_suffix" placeholder="e.g. Jr., Sr., III" /></div><label>Position / Designation</label><div className="field-icon"><span className="icon">{ic.user}</span><input name="position" required={signupStep===1} placeholder="e.g. HR Manager, Owner" /></div><label>Type of Agency</label><div className="field-icon"><select name="agency_type" required={signupStep===1} defaultValue="" style={{ width: "100%", border: "none", background: "transparent", outline: "none", fontSize: "inherit", color: "inherit", padding: "10px 0" }}><option value="" disabled>Select type of agency</option><option value="Local">Local</option><option value="Overseas">Overseas</option><option value="Government Agencies">Government Agencies</option></select></div></div><div className="signup-step" data-signup-step="2" hidden={signupStep!==2}><label>Business Email Address</label><div className="field-icon"><span className="icon">{ic.mail}</span><input name="email" type="email" required={signupStep===2} placeholder="e.g. hr@gmail.com" /></div><p className="signup-field-hint">Use an email ending in @gmail.com or @student.dmmmsu.edu.ph.</p><label>Contact Number</label><div className="field-icon"><span className="icon">{ic.phone}</span><input name="contact_number" required={signupStep===2} placeholder="e.g. 09171234567" /></div><label>Company / Agency Address</label><div className="field-icon"><span className="icon">{ic.bldg}</span><input name="address" required={signupStep===2} placeholder="e.g. MacArthur Hwy, Agoo, La Union" /></div></div><div className="signup-step" data-signup-step="3" hidden={signupStep!==3}><label>Password</label><div className="field-icon"><span className="icon">{ic.lock}</span><input name="password" type={showSignupPassword?'text':'password'} minLength="8" required={signupStep===3} placeholder="Create a strong password" onChange={function(e){setSignupPassword(e.target.value)}} /><button type="button" className="icon-button" onClick={function(){setShowSignupPassword(!showSignupPassword)}}>{showSignupPassword?ic.eyeOff:ic.eyeOn}</button></div><PasswordStrengthGuide password={signupPassword} /><label>Confirm Password</label><div className="field-icon"><span className="icon">{ic.lock}</span><input name="confirm_password" type={showSignupConfirmPassword?'text':'password'} minLength="8" required={signupStep===3} placeholder="Re-enter password" /><button type="button" className="icon-button" onClick={function(){setShowSignupConfirmPassword(!showSignupConfirmPassword)}}>{showSignupConfirmPassword?ic.eyeOff:ic.eyeOn}</button></div></div><div className="signup-step" data-signup-step="4" hidden={signupStep!==4}><VerifyAndTermsStep email={pendingSignupEmail} code={signupOtpCode} setCode={setSignupOtpCode} acceptedTerms={acceptedTerms} setAcceptedTerms={setAcceptedTerms} onResend={function(e){sendOtpAndAdvance(e.currentTarget.form,"employer")}} loading={loading} icon={ic.key} roleLabel="Employer" /></div><div className="signup-step-actions">{signupStep>1 && <button className="signup-back-button" type="button" onClick={function(){setSignupStep(function(s){return s-1})}}>Back</button>}{signupStep<4?<button className="login-button" type="button" disabled={loading} onClick={nextSignupStep}>{loading?"Sending Code...":(signupStep===3?"Verify Email":"Continue")}</button>:<button className="login-button" disabled={loading}>{loading?'Submitting...':'Submit for PESO Review'}</button>}</div><div className="admin-only-notice" hidden={signupStep!==3}>Employer accounts undergo quick PESO Admin verification before activation.</div><p className="signup-link">Already registered? <button type="button" className="link-button" onClick={function(){switchMode('signin')}}>Sign in</button></p></form>)}
    </div></div></div>)
}

function PasswordStrengthGuide({ password }) { const st = getPasswordStrength(password); const pct = (st / 5) * 100; const color = st === 5 ? '#16a34a' : st >= 4 ? '#2563eb' : st >= 2 ? '#f59e0b' : '#ef4444'; const lbl = st === 5 ? 'Strong password' : st >= 3 ? 'Getting stronger' : 'Needs improvement'; return (<div className="password-strength"><div className="password-strength-heading" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}><span>Password strength</span><strong style={{ color: st > 0 ? color : undefined }}>{lbl}</strong></div><div style={{ width: '100%', height: 6, backgroundColor: '#e5e7eb', borderRadius: 999, overflow: 'hidden' }}><div style={{ width: pct + '%', height: '100%', backgroundColor: color, borderRadius: 999, transition: 'width 0.25s ease, background-color 0.25s ease' }} /></div></div>) }
function SignupProgress({ step }) { const steps = ['Details', 'Contact', 'Security', 'Verify & Terms']; return (<ol className="signup-progress">{steps.map(function(label, idx){ const n = idx + 1; const cls = n === step ? 'current' : n < step ? 'complete' : ''; return <li key={label} className={cls}><span>{n < step ? '✓' : n}</span>{label}</li> })}</ol>) }

function VerifyAndTermsStep({email,code,setCode,acceptedTerms,setAcceptedTerms,onResend,loading,icon,roleLabel}){return(<div><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"4px"}}><label style={{margin:0}}>6-Digit Gmail Verification Code</label><button type="button" className="link-button" style={{fontSize:"0.78rem",color:"#2563eb"}} disabled={loading} onClick={onResend}>Resend code</button></div><div className="field-icon"><span className="icon">{icon}</span><input type="text" inputMode="numeric" maxLength="6" value={code} onChange={function(e){setCode(e.target.value.replace(/\D/g,"").slice(0,6))}} placeholder="000000" style={{letterSpacing:"0.28em",fontWeight:700}} /></div><p className="signup-field-hint" style={{marginBottom:"10px"}}>Code sent to <strong>{email}</strong> to confirm you own this Gmail.</p><label style={{marginBottom:"4px"}}>Terms and Conditions ({roleLabel})</label><div style={{maxHeight:"110px",overflowY:"auto",padding:"10px 12px",border:"1px solid #cbd5e1",borderRadius:"8px",background:"#f8fafc",fontSize:"0.76rem",lineHeight:1.45,color:"#334155",marginBottom:"8px"}}><p style={{margin:"0 0 6px",fontWeight:700,color:"#0f172a"}}>PESO Agoo Career Portal — Terms of Use & Data Privacy</p><p style={{margin:"0 0 6px"}}><strong>1. Authentic Account:</strong> You certify that the Gmail address and information provided belong exclusively to you and are accurate. Dummy or fraudulent accounts will be suspended.</p><p style={{margin:"0 0 6px"}}><strong>2. Data Privacy (RA 10173):</strong> Your information is processed by PESO Agoo strictly for employment matching, employer verification, and livelihood/training programs.</p><p style={{margin:0}}><strong>3. Proper Conduct:</strong> Users agree not to post misleading vacancies, falsified resumes, or misuse portal contact details.</p></div><label style={{display:"flex",alignItems:"flex-start",gap:"8px",fontSize:"0.8rem",color:"#1e293b",cursor:"pointer",fontWeight:500,marginBottom:"4px"}}><input type="checkbox" checked={acceptedTerms} onChange={function(e){setAcceptedTerms(e.target.checked)}} style={{width:"15px",height:"15px",marginTop:"2px",accentColor:"#1d4ed8"}} /><span>I have read and agree to the PESO Agoo Portal Terms and Conditions.</span></label></div>)}
