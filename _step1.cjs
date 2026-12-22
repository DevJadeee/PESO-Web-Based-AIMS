const fs = require('fs');

// 1. Sidebar.jsx
let sb = fs.readFileSync('src/components/navigation/Sidebar.jsx', 'utf8');
const navBtn = '<button key="assessment" type="button" className={page==="assessment"?"active":""} onClick={()=>setPage("assessment")}><span className="peso-nav-icon"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg></span>Applicant Assessment & Endorsement</button>';
if (!sb.includes('key="assessment"')) {
  sb = sb.replace('<button key="job"', navBtn + '\n<button key="job"');
  fs.writeFileSync('src/components/navigation/Sidebar.jsx', sb, 'utf8');
}

// 2. AdminLayout.jsx
let al = fs.readFileSync('src/layouts/AdminLayout.jsx', 'utf8');
if (!al.includes('assessment:')) {
  al = al.replace(
    '  job: [',
    "assessment: ['Applicant Assessment & Endorsement', 'Review NSRP Form 1 submissions, complete For PESO  Use Only, and endorse qualified applicants'],\n  job: ["
  );
  fs.writeFileSync('src/layouts/AdminLayout.jsx', al, 'utf8');
}

// 3. AppRoutes.js
let ar = fs.readFileSync('src/routes/AppRoutes.js', 'utf8');
if (!ar.includes('/admin/assessment')) {
  ar = ar.replace("  if (pathname === '/admin/job') return 'job'", "  if (pathname === '/admin/assessment') return 'assessment'\n  if (pathname === '/admin/job') return 'job'");
  ar = ar.replace("    job: '/admin/job',", "    assessment: '/admin/assessment',\n    job: '/admin/job',");
  ar = ar.replace("       job: 'Job Applications',", "       assessment: 'Applicant Assessment & Endorsement',\n       job: 'Job Applications',");
  fs.writeFileSync('src/routes/AppRoutes.js', ar, 'utf8');
}

// 4. App.jsx
let ap = fs.readFileSync('src/App.jsx', 'utf8');
if (!ap.includes('ApplicantAssessmentPage')) {
  ap = ap.replace(
    "import ApplicationProfilePage from './pages/admin/ApplicationProfile'",
    "import ApplicationProfilePage from './pages/admin/ApplicationProfile'\nimport ApplicantAssessmentPage from './pages/admin/ApplicantAssessment'"
  );
  ap = ap.replace(
    "  ) : page === 'helpdesk' ? (",
    "  ) : page === 'assessment' ? (\n    <ApplicantAssessmentPage />\n  ) : page === 'helpdesk' ? ("
  );
  fs.writeFileSync('src/App.jsx', ap, 'utf8');
}

// 5. ApplicantDashboard.jsx e-signature persistence
let ad = fs.readFileSync('src/pages/applicant/ApplicantDashboard.jsx', 'utf8');
if (ad.includes('const fields = Object.fromEntries(formData.entries())') && !ad.includes('e_signature_data_url')) {
  ad = ad.replace(
    'const fields = Object.fromEntries(formData.entries())',
    "const fields = Object.fromEntries(formData.entries()); const sigPreview = event.currentTarget.querySelector('img.nsrp-sig-img'); if (sigPreview?.src) fields.e_signature_data_url = sigPreview.src;"
  );
  fs.writeFileSync('src/pages/applicant/ApplicantDashboard.jsx', ad, 'utf8');
}
console.log('Routes and sidebar updated!');
