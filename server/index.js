try{process.loadEnvFile(new URL('../.env',import.meta.url));console.log('ENV_OK: GMAIL_USER=',process.env.GMAIL_USER,'HAS_PASS==',!!process.env.GMAIL_APP_PASSWORD);}catch(e){console.warn('ENV_LOAD_ERR:',e.message);}
import express from 'express'
import PDFDocument from 'pdfkit'
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx'
import multer from 'multer'
import crypto from 'node:crypto'
import nodemailer from 'nodemailer'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isGmailAddress } from '../src/lib/email.js'
import { isStrongPassword } from '../src/lib/password.js'
import { getSupabaseStatus, saveConfirmedResumeToSupabase, supabase, supabaseEnabled, syncJobsWithSupabase, upsertJobsToSupabase, syncUsersWithSupabase, upsertUsersToSupabase } from './supabase.js'
import {
  cleanResumeText,
  extractStructuredProfile,
  getProfileSkills,
  normalizeConfirmedProfile,
  validatePrescribedResumeFormat,
} from './resumeProfile.js'
const MAX_RESUME_SIZE = 5 * 1024 * 1024
import { rankJobsForApplicant } from './semanticJobMatching.js'
import { registerHelpdeskRoutes } from './helpdeskRoutes.js'


const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const dataDir = path.join(root, 'data')
const dataFile = path.join(dataDir, 'peso.json')
const uploadsDir = path.join(root, 'uploads', 'resumes')
const applicantPhotosDir = path.join(root, 'uploads', 'applicant-photos')
const port = Number(process.env.PORT || 8000)
const app = express()
fs.mkdirSync(applicantPhotosDir, { recursive: true })
const pendingResumeScans = new Map()
const upload = multer({
  dest: uploadsDir,
  limits: { fileSize: MAX_RESUME_SIZE },
  fileFilter: (request, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase()
    const acceptedTypes = {
      '.pdf': ['application/pdf'],
      '.doc': ['application/msword'],
      '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip'],
      '.jpg': ['image/jpeg'],
      '.jpeg': ['image/jpeg'],
      '.png': ['image/png'],
    }
    const acceptedMimeTypes = acceptedTypes[extension]
    const isAllowed = Array.isArray(acceptedMimeTypes) && (
      !file.mimetype ||
      file.mimetype === 'application/octet-stream' ||
      acceptedMimeTypes.includes(file.mimetype)
    )

    if (!isAllowed) {
      callback(new Error('Only PDF, DOC, DOCX, JPG, and PNG resume files are allowed.'))
      return
    }

    callback(null, true)
  },
})
const applicantPhotoUpload = multer({
  dest: applicantPhotosDir,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (request, file, callback) => {
    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
    if (!allowedTypes.has(file.mimetype)) {
      callback(new Error('Upload the GIP photo as a JPG, PNG, or WebP image.'))
      return
    }
    callback(null, true)
  },
})
function handleApplicantResumeUpload(request, response, next) {
  upload.single('resume')(request, response, (error) => {
    if (!error) return next()

    const isFileTooLarge = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE'
    response.status(isFileTooLarge ? 413 : 422).json({
      message: isFileTooLarge
        ? 'Resume files must be 5 MB or smaller.'
        : error.message || 'Unable to process the selected resume.',
    })
  })
}
const SESSIONS_FILE = path.join(process.cwd(), 'server', 'data', 'sessions.json')
const sessions = new Map()
try {
  if (fs.existsSync(SESSIONS_FILE)) {
    const saved = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'))
    if (saved && typeof saved === 'object') {
      for (const [k, v] of Object.entries(saved)) sessions.set(k, v)
    }
  }
} catch {}
function saveSessions() {
  try {
    fs.mkdirSync(path.dirname(SESSIONS_FILE), { recursive: true })
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(Object.fromEntries(sessions), null, 2))
  } catch {}
}
const tokens = new Set()

function createSampleJobs() {
  const jobGroups = [
    {
      employer: 'Agoo Digital Works',
      employer_email: 'employer@obrakonek.local',
      location: 'Agoo, La Union',
      type: 'Full-time',
      salary: 'PHP 25,000 - 32,000 / month',
      schoolReady: false,
      wage: 'Above La Union minimum wage reference',
      jobs: [
        { title: 'Junior Web Developer', skills: ['React', 'JavaScript', 'HTML', 'CSS', 'Git'], description: 'Build accessible frontend interfaces and maintain reusable component systems.' },
        { title: 'Frontend Developer', skills: ['React', 'TypeScript', 'UI Design', 'Responsive Design', 'Git'], description: 'Develop responsive web interfaces and improve user experience across pages and workflows.' },
        { title: 'Full Stack Developer', skills: ['Node.js', 'Express', 'JavaScript', 'MySQL', 'REST API'], description: 'Support both frontend and backend implementation for internal tools and public portals.' },
        { title: 'Laravel Developer', skills: ['PHP', 'Laravel', 'MySQL', 'Blade', 'REST API'], description: 'Maintain web applications, business logic, and data processing features for local organizations.' },
        { title: 'WordPress Developer', skills: ['WordPress', 'PHP', 'CSS', 'SEO', 'Plugin Management'], description: 'Design and maintain website content, plugins, and local business web pages.' },
      ],
    },
    {
      employer: 'Agoo Distribution Center',
      employer_email: 'employer@obrakonek.local',
      location: 'Agoo, La Union',
      type: 'Full-time',
      salary: 'PHP 18,000 - 24,000 / month',
      schoolReady: true,
      wage: 'Above local wage reference',
      jobs: [
        { title: 'IT Support Technician', skills: ['Troubleshooting', 'Networking', 'Windows', 'Documentation', 'Hardware'], description: 'Maintain office and warehouse devices, troubleshoot connectivity issues, and document solutions.' },
        { title: 'IT Support Trainee', skills: ['Troubleshooting', 'Networking', 'Documentation', 'Customer Service'], description: 'Learn practical IT support and assist with onboarding, connectivity, and hardware issues.' },
        { title: 'System Administrator', skills: ['Windows Server', 'Networking', 'Active Directory', 'Monitoring', 'Security'], description: 'Manage internal systems, user access, and preventive maintenance for company infrastructure.' },
        { title: 'Help Desk Associate', skills: ['Troubleshooting', 'Customer Service', 'IT Support', 'Documentation'], description: 'Handle user requests and technical issues through tickets and front-line support.' },
        { title: 'Network Technician', skills: ['Networking', 'Cisco', 'Routing', 'Switching', 'Troubleshooting'], description: 'Support reliable network performance and maintain office and warehouse routing equipment.' },
      ],
    },
    {
      employer: 'Municipality of Agoo',
      employer_email: 'employer@obrakonek.local',
      location: 'Agoo, La Union',
      type: 'Full-time',
      salary: 'PHP 17,000 - 23,000 / month',
      schoolReady: false,
      wage: 'Competitive local government wage',
      jobs: [
        { title: 'Administrative Assistant', skills: ['Microsoft Office', 'Records Management', 'Communication', 'Data Entry'], description: 'Support clerical operations, records, and document coordination for public office tasks.' },
        { title: 'Records Clerk', skills: ['Records Management', 'Microsoft Office', 'Filing', 'Confidentiality'], description: 'Organize records, maintain files, and process office document requests accurately.' },
        { title: 'Front Desk Officer', skills: ['Communication', 'Customer Service', 'Microsoft Office', 'Appointment Scheduling'], description: 'Assist visitors, process requests, and coordinate public service transactions.' },
        { title: 'Office Staff', skills: ['Communication', 'Data Entry', 'Microsoft Office', 'Documentation'], description: 'Support general administrative work, submissions, and office coordination tasks.' },
        { title: 'Project Assistant', skills: ['Documentation', 'Microsoft Office', 'Scheduling', 'Reporting'], description: 'Assist project implementation by preparing reports and tracking action items.' },
      ],
    },
    {
      employer: 'PESO Agoo Partners',
      employer_email: 'employer@obrakonek.local',
      location: 'La Union',
      type: 'Contract',
      salary: 'PHP 19,000 - 28,000 / month',
      schoolReady: false,
      wage: 'Project-based compensation',
      jobs: [
        { title: 'Job Placement Officer', skills: ['Communication', 'Recruitment', 'Data Entry', 'Microsoft Office'], description: 'Coordinate job referrals, maintain applicant records, and support placement services.' },
        { title: 'Career Guidance Assistant', skills: ['Communication', 'Interviewing', 'Documentation', 'Career Planning'], description: 'Assist applicants with career planning and job readiness orientation activities.' },
        { title: 'Employer Relations Officer', skills: ['Negotiation', 'Communication', 'Recruitment', 'Reporting'], description: 'Maintain employer engagement, job listings, and service coordination with partner organizations.' },
        { title: 'Community Outreach Staff', skills: ['Communication', 'Facilitation', 'Documentation', 'Public Speaking'], description: 'Conduct local outreach and support employment engagement across communities.' },
        { title: 'Training Coordinator', skills: ['Training', 'Documentation', 'Communication', 'Scheduling'], description: 'Coordinate sessions, schedule resources, and track training completion and attendance.' },
      ],
    },
    {
      employer: 'Agoo Logistics Group',
      employer_email: 'employer@obrakonek.local',
      location: 'Agoo, La Union',
      type: 'Full-time',
      salary: 'PHP 18,000 - 22,000 / month',
      schoolReady: false,
      wage: 'Industry wage reference',
      jobs: [
        { title: 'Warehouse Assistant', skills: ['Inventory Management', 'Forklift', 'Logistics', 'Safety', 'Documentation'], description: 'Support stock handling, product movement, inventory counts, and warehouse coordination.' },
        { title: 'Inventory Clerk', skills: ['Inventory Management', 'Excel', 'Documentation', 'Stock Control'], description: 'Track stock movement, check records, and prepare inventory reports for operations.' },
        { title: 'Dispatch Officer', skills: ['Logistics', 'Communication', 'Scheduling', 'GPS', 'Documentation'], description: 'Coordinate driver assignments and delivery movement across service areas.' },
        { title: 'Shipping Associate', skills: ['Logistics', 'Documentation', 'Inventory Management', 'Safety'], description: 'Prepare shipping documentation and coordinate outbound goods transfer activities.' },
        { title: 'Warehouse Supervisor', skills: ['Inventory Management', 'Leadership', 'Scheduling', 'Safety', 'Operations'], description: 'Coordinate warehouse operations, staff assignments, and productivity tracking.' },
      ],
    },
    {
      employer: 'Agoo Business Hub',
      employer_email: 'employer@obrakonek.local',
      location: 'Pugo, La Union',
      type: 'Full-time',
      salary: 'PHP 20,000 - 30,000 / month',
      schoolReady: false,
      wage: 'Above local labor benchmark',
      jobs: [
        { title: 'Sales Associate', skills: ['Sales', 'Customer Service', 'Marketing', 'Communication'], description: 'Support sales transactions, customer assistance, and product promotion activities.' },
        { title: 'Customer Service Representative', skills: ['Customer Service', 'Communication', 'Problem Solving', 'CRM'], description: 'Handle inquiries, support client concerns, and maintain service quality.' },
        { title: 'Account Executive', skills: ['Sales', 'Client Management', 'Negotiation', 'Communication'], description: 'Build client relationships, manage accounts, and support business retention.' },
        { title: 'Marketing Assistant', skills: ['Marketing', 'Social Media', 'Content Creation', 'Research'], description: 'Assist promotional campaigns and maintain brand visibility across channels.' },
        { title: 'Digital Marketing Specialist', skills: ['SEO', 'Social Media', 'Analytics', 'Content Creation'], description: 'Support campaign execution and social engagement for digital brands and local services.' },
      ],
    },
    {
      employer: 'La Union Health Center',
      employer_email: 'employer@obrakonek.local',
      location: 'San Fernando, La Union',
      type: 'Full-time',
      salary: 'PHP 18,000 - 26,000 / month',
      schoolReady: false,
      wage: 'Government health compensation',
      jobs: [
        { title: 'Medical Records Assistant', skills: ['Medical Records', 'Documentation', 'Microsoft Office', 'Confidentiality'], description: 'Maintain patient files and support accurate record processing for clinical teams.' },
        { title: 'Clinic Assistant', skills: ['Patient Support', 'Communication', 'Documentation', 'Basic Healthcare'], description: 'Support clinic operations, patient check-in, and basic health information flow.' },
        { title: 'Pharmacy Assistant', skills: ['Pharmacy Support', 'Inventory', 'Customer Service', 'Documentation'], description: 'Assist pharmacy workflow, inventory tracking, and customer support in a healthcare environment.' },
        { title: 'Health Program Officer', skills: ['Coordination', 'Documentation', 'Communication', 'Reporting'], description: 'Coordinate local public health initiatives and maintain program compliance records.' },
        { title: 'Nurse Aide', skills: ['Patient Care', 'Communication', 'Basic Nursing', 'Documentation'], description: 'Support patient care and basic clinical assistance under supervision in a health facility.' },
      ],
    },
    {
      employer: 'Agoo Academy',
      employer_email: 'employer@obrakonek.local',
      location: 'Agoo, La Union',
      type: 'Part-time',
      salary: 'PHP 15,000 - 22,000 / month',
      schoolReady: true,
      wage: 'Education institution rate',
      jobs: [
        { title: 'Teacher Assistant', skills: ['Teaching Support', 'Communication', 'Documentation', 'Classroom Management'], description: 'Support classroom activities and learning facilitation for school sessions and programs.' },
        { title: 'Training Facilitator', skills: ['Facilitation', 'Communication', 'Presentation', 'Documentation'], description: 'Deliver training modules and support learner engagement in workshops and short courses.' },
        { title: 'Academic Coordinator', skills: ['Scheduling', 'Documentation', 'Communication', 'Coordination'], description: 'Support program planning, scheduling, and academic service coordination.' },
        { title: 'Instructional Support Staff', skills: ['Teaching Support', 'Documentation', 'Communication', 'Record Keeping'], description: 'Assist lesson preparation and student support for educational programs.' },
        { title: 'Learning Center Assistant', skills: ['Tutoring', 'Communication', 'Student Support', 'Documentation'], description: 'Provide learning support and administrative help in supplemental education programs.' },
      ],
    },
    {
      employer: 'Blue Tide Manufacturing',
      employer_email: 'employer@obrakonek.local',
      location: 'Bauang, La Union',
      type: 'Full-time',
      salary: 'PHP 20,000 - 27,000 / month',
      schoolReady: false,
      wage: 'Industrial wage reference',
      jobs: [
        { title: 'Production Operator', skills: ['Quality Control', 'Machine Operation', 'Safety', 'Documentation'], description: 'Operate production equipment and maintain output quality and workplace safety.' },
        { title: 'Quality Assurance Assistant', skills: ['Quality Control', 'Inspection', 'Documentation', 'Standards'], description: 'Check product quality and maintain inspection records to meet company standards.' },
        { title: 'Maintenance Technician', skills: ['Maintenance', 'Troubleshooting', 'Safety', 'Mechanical Skills'], description: 'Perform preventive maintenance and support machine reliability in production operations.' },
        { title: 'Machine Operator', skills: ['Machine Operation', 'Safety', 'Maintenance', 'Quality Control'], description: 'Operate assigned equipment and maintain efficiency, safety, and output quality.' },
        { title: 'Production Planner', skills: ['Scheduling', 'Operations', 'Documentation', 'Coordination'], description: 'Coordinate production schedules and support resource planning across work areas.' },
      ],
    },
    {
      employer: 'Regional Hospitality Services',
      employer_email: 'employer@obrakonek.local',
      location: 'San Fernando, La Union',
      type: 'Full-time',
      salary: 'PHP 18,000 - 25,000 / month',
      schoolReady: true,
      wage: 'Hospitality sector pay band',
      jobs: [
        { title: 'Front Office Staff', skills: ['Customer Service', 'Communication', 'Booking', 'Hospitality'], description: 'Assist guests with reservations, front desk support, and service coordination.' },
        { title: 'Housekeeping Staff', skills: ['Housekeeping', 'Customer Service', 'Safety', 'Cleaning'], description: 'Maintain room readiness and support cleanliness and guest comfort standards.' },
        { title: 'Food and Beverage Attendant', skills: ['Customer Service', 'Food Service', 'Communication', 'Operations'], description: 'Support food preparation, service, and guest engagement in hospitality venues.' },
        { title: 'Events Assistant', skills: ['Event Support', 'Communication', 'Coordination', 'Customer Service'], description: 'Assist event execution, setup, and guest interaction during hospitality activities.' },
        { title: 'Reservation Officer', skills: ['Booking', 'Customer Service', 'Communication', 'Documentation'], description: 'Manage reservations, guest inquiries, and service flow for hospitality operations.' },
      ],
    },
  ]

  const additionalGroups = [
    {
      employer: 'Agoo Food & Farms',
      employer_email: 'employer@obrakonek.local',
      location: 'Rosario, La Union',
      type: 'Full-time',
      salary: 'PHP 17,000 - 23,000 / month',
      schoolReady: true,
      wage: 'Farm and food service wages',
      jobs: [
        { title: 'Farm Worker', skills: ['Agriculture', 'Fieldwork', 'Safety', 'Manual Labor'], description: 'Support planting, harvesting, and field maintenance in agricultural operations.' },
        { title: 'Agricultural Technician', skills: ['Agriculture', 'Crop Management', 'Documentation', 'Fieldwork'], description: 'Assist crop monitoring, record keeping, and production support for farm teams.' },
        { title: 'Food Processing Assistant', skills: ['Food Safety', 'Packaging', 'Quality Control', 'Documentation'], description: 'Support food handling and processing tasks while maintaining hygiene and quality standards.' },
        { title: 'Quality Control Inspector', skills: ['Quality Control', 'Inspection', 'Documentation', 'Food Safety'], description: 'Inspect products and maintain quality and safety compliance across processing stages.' },
        { title: 'Logistics Coordinator', skills: ['Logistics', 'Scheduling', 'Documentation', 'Communication'], description: 'Coordinate movement of farm products and support supply chain operations.' },
        { title: 'Cold Storage Clerk', skills: ['Inventory Management', 'Documentation', 'Safety', 'Warehouse'], description: 'Monitor storage conditions and keep processed goods and inventory records organized.' },
        { title: 'Farm Supervisor', skills: ['Agriculture', 'Leadership', 'Scheduling', 'Safety'], description: 'Coordinate farm production and support work scheduling across field operations.' },
        { title: 'Irrigation Technician', skills: ['Agriculture', 'Maintenance', 'Water Systems', 'Troubleshooting'], description: 'Support irrigation systems and maintain water flow for crop operations.' },
        { title: 'Packaging Operator', skills: ['Packaging', 'Quality Control', 'Safety', 'Documentation'], description: 'Prepare processed goods for distribution and maintain packaging quality standards.' },
        { title: 'Harvest Crew Member', skills: ['Fieldwork', 'Agriculture', 'Safety', 'Teamwork'], description: 'Support harvesting schedules and maintain efficient crop collection activities.' },
      ],
    },
    {
      employer: 'Agoo Finance Group',
      employer_email: 'employer@obrakonek.local',
      location: 'San Fernando, La Union',
      type: 'Full-time',
      salary: 'PHP 22,000 - 30,000 / month',
      schoolReady: false,
      wage: 'Finance sector compensation',
      jobs: [
        { title: 'Bookkeeper', skills: ['Bookkeeping', 'Excel', 'Accounting', 'Documentation'], description: 'Maintain financial records, reconciliations, and supporting transaction logs.' },
        { title: 'Accounts Assistant', skills: ['Accounting', 'Excel', 'Communication', 'Documentation'], description: 'Support daily accounting, invoices, and financial record preparation tasks.' },
        { title: 'Payroll Staff', skills: ['Payroll', 'Excel', 'Documentation', 'Compliance'], description: 'Help prepare payroll reports and maintain employee pay records accurately.' },
        { title: 'Billing Officer', skills: ['Billing', 'Documentation', 'Excel', 'Customer Service'], description: 'Prepare billing records, monitor payments, and support invoicing flow.' },
        { title: 'Financial Analyst', skills: ['Excel', 'Data Analysis', 'Reporting', 'Finance'], description: 'Analyze trends and support business reporting with financial data insights.' },
        { title: 'Treasury Assistant', skills: ['Accounting', 'Documentation', 'Excel', 'Cash Handling'], description: 'Support cash reporting, treasury records, and daily finance activity monitoring.' },
        { title: 'Credit Analyst', skills: ['Credit Analysis', 'Documentation', 'Excel', 'Customer Service'], description: 'Review credit information and support evaluation of client or applicant financial status.' },
        { title: 'Tax Clerk', skills: ['Tax Preparation', 'Documentation', 'Excel', 'Compliance'], description: 'Assist tax preparation and maintain submission requirements for business compliance.' },
        { title: 'Accounting Clerk', skills: ['Accounting', 'Excel', 'Documentation', 'Reconciling'], description: 'Support ledger entries and maintain accurate accounting records and reports.' },
        { title: 'Audit Assistant', skills: ['Audit', 'Documentation', 'Excel', 'Compliance'], description: 'Assist with audit preparation and internal control review records.' },
      ],
    },
    {
      employer: 'Agoo Human Capital',
      employer_email: 'employer@obrakonek.local',
      location: 'Agoo, La Union',
      type: 'Full-time',
      salary: 'PHP 21,000 - 29,000 / month',
      schoolReady: false,
      wage: 'HR management compensation',
      jobs: [
        { title: 'HR Assistant', skills: ['Human Resources', 'Documentation', 'Communication', 'Microsoft Office'], description: 'Support employee files, recruitment, and HR administration tasks across the organization.' },
        { title: 'Recruitment Officer', skills: ['Recruitment', 'Communication', 'Interviewing', 'Documentation'], description: 'Coordinate hiring tasks, candidate screening, and employer communication activities.' },
        { title: 'HR Generalist', skills: ['Human Resources', 'Communication', 'Documentation', 'Compliance'], description: 'Support general HR operations, employee relations, and policy coordination tasks.' },
        { title: 'Employee Relations Assistant', skills: ['Communication', 'Documentation', 'HR', 'Problem Solving'], description: 'Support employee inquiries and maintain approachable communication channels throughout the workplace.' },
        { title: 'Learning and Development Assistant', skills: ['Training', 'Communication', 'Documentation', 'Scheduling'], description: 'Support training programs, scheduling, and employee development activity coordination.' },
        { title: 'Compensation Assistant', skills: ['Payroll', 'Documentation', 'HR', 'Excel'], description: 'Assist with staff compensation reporting and related HR administration tasks.' },
        { title: 'Talent Acquisition Specialist', skills: ['Recruitment', 'Communication', 'Interviewing', 'Employer Branding'], description: 'Source candidates and support talent acquisition operations for growing teams.' },
        { title: 'HR Coordinator', skills: ['Documentation', 'Communication', 'Scheduling', 'HR'], description: 'Coordinate HR support services and maintain organized employee service records.' },
        { title: 'Onboarding Specialist', skills: ['Onboarding', 'Documentation', 'Communication', 'HR'], description: 'Facilitate employee onboarding and maintain administrative support across new-hire tasks.' },
        { title: 'Performance Management Assistant', skills: ['Documentation', 'HR', 'Reporting', 'Communication'], description: 'Support staff performance monitoring and documentation for management review.' },
      ],
    },
    {
      employer: 'Agoo Construction Works',
      employer_email: 'employer@obrakonek.local',
      location: 'Agoo, La Union',
      type: 'Full-time',
      salary: 'PHP 19,000 - 28,000 / month',
      schoolReady: false,
      wage: 'Construction wage reference',
      jobs: [
        { title: 'Construction Worker', skills: ['Construction', 'Safety', 'Manual Labor', 'Teamwork'], description: 'Support site tasks, material handling, and general maintenance for construction projects.' },
        { title: 'Site Engineer', skills: ['Engineering', 'Construction', 'Project Planning', 'Safety'], description: 'Monitor site activities, documentation, and work progress for construction operations.' },
        { title: 'Project Engineer', skills: ['Engineering', 'Planning', 'Documentation', 'Coordination'], description: 'Support field coordination and technical documentation across project activities.' },
        { title: 'Quantity Surveyor Assistant', skills: ['Measurement', 'Documentation', 'Construction', 'Excel'], description: 'Assist quantity tracking and measurement documentation for project resources.' },
        { title: 'Safety Officer', skills: ['Safety', 'Compliance', 'Documentation', 'Inspection'], description: 'Monitor workplace safety and maintain compliance records on the project site.' },
        { title: 'Carpenter', skills: ['Carpentry', 'Construction', 'Safety', 'Measurement'], description: 'Construct and repair structures or materials according to project requirements.' },
        { title: 'Mason', skills: ['Construction', 'Masonry', 'Tools', 'Safety'], description: 'Support structural work and on-site construction tasks with quality and durability in mind.' },
        { title: 'Electrical Helper', skills: ['Electrical', 'Safety', 'Tools', 'Troubleshooting'], description: 'Assist with installation and maintenance work for electrical systems on site.' },
        { title: 'Plumbing Helper', skills: ['Plumbing', 'Tools', 'Safety', 'Troubleshooting'], description: 'Perform support plumbing tasks and assist with installation and maintenance needs.' },
        { title: 'Equipment Operator', skills: ['Heavy Equipment', 'Safety', 'Operations', 'Site Work'], description: 'Operate construction equipment and support site efficiency and safety procedures.' },
      ],
    },
    {
      employer: 'Agoo Security & Safety Services',
      employer_email: 'employer@obrakonek.local',
      location: 'La Union',
      type: 'Full-time',
      salary: 'PHP 18,000 - 22,000 / month',
      schoolReady: true,
      wage: 'Security services compensation',
      jobs: [
        { title: 'Security Guard', skills: ['Security', 'Monitoring', 'Communication', 'Safety'], description: 'Protect premises, monitor access, and maintain orderly and safe site conditions.' },
        { title: 'Night Shift Guard', skills: ['Security', 'Monitoring', 'Reporting', 'Safety'], description: 'Monitor site activity overnight and document incidents or unusual activity.' },
        { title: 'BPO Security Officer', skills: ['Security', 'Customer Service', 'Monitoring', 'Documentation'], description: 'Assist facilities with access control and visitor monitoring in office environments.' },
        { title: 'Loss Prevention Officer', skills: ['Security', 'Monitoring', 'Documentation', 'Customer Service'], description: 'Support loss prevention tasks and maintain a secure retail or office environment.' },
        { title: 'Security Supervisor', skills: ['Security', 'Leadership', 'Reporting', 'Monitoring'], description: 'Coordinate security staff and maintain organized site protection protocols.' },
        { title: 'Gate Officer', skills: ['Security', 'Communication', 'Documentation', 'Monitoring'], description: 'Monitor access points and maintain orderly entry and exit procedures.' },
        { title: 'Safety Patrol', skills: ['Safety', 'Monitoring', 'Communication', 'Reports'], description: 'Patrol assigned areas and support a safe environment through observation and reporting.' },
        { title: 'Security Dispatcher', skills: ['Communication', 'Security', 'Reporting', 'Monitoring'], description: 'Coordinate radio or call-based security responses and incident documentation.' },
        { title: 'Event Security Staff', skills: ['Security', 'Communication', 'Crowd Control', 'Reporting'], description: 'Support event security and crowd control during public and private gatherings.' },
        { title: 'Patrol Officer', skills: ['Security', 'Monitoring', 'Reporting', 'Safety'], description: 'Perform scheduled patrols and report issues affecting operational safety or order.' },
      ],
    },
  ]

  let jobId = 1
  const allJobs = [...jobGroups, ...additionalGroups].flatMap((group) =>
    group.jobs.map((job) => ({
      id: jobId++,
      title: job.title,
      employer: group.employer,
      employer_email: group.employer_email,
      location: group.location,
      type: group.type,
      salary: group.salary,
      skills: job.skills,
      description: job.description,
      schoolReady: Boolean(group.schoolReady),
      verified: true,
      status: 'approved',
      active: true,
      applicants: 0,
      wage: group.wage,
      created_at: new Date().toISOString(),
    })),
  )

  return allJobs
}

// Professional coding: keep seed data, persistence, and request handling in clear boundaries.
const seed = {
  users: [
    {
      id: 1,
      name: 'Administrator',
      username: 'admin',
      email: 'pesoagoosystem@gmail.com',
      password: 'password123',
      role: 'super_admin',
      contact_number: '',
    },
    {
      id: 2,
      name: 'Maria Santos',
      username: 'maria-santos',
      email: 'maria@example.com',
      password: 'applicant123',
      role: 'applicant',terms_accepted_at: new Date().toISOString(),
      contact_number: '',
    },
  ],
  programs: [
    {
      id: 1,
      code: 'GIP',
      name: 'Government Internship Program',
      description: 'Work experience and skills training for qualified applicants.',
      badge_color: 'gip',
      is_active: 1,
    },
    {
      id: 2,
      code: 'JOB',
      name: 'Job Referral and Placement',
      description: 'Employment matching and referral services.',
      badge_color: 'job',
      is_active: 1,
    },
    {
      id: 3,
      code: 'SPES',
      name: 'Special Program for Employment of Students',
      description: 'Temporary employment assistance for eligible students.',
      badge_color: 'spes',
      is_active: 1,
    },
  ],
  applicants: [
    {
      id: 1,
      applicant_code: 'AG-2026-0001',
      full_name: 'Maria Theresa Santos',
      first_name: 'Maria Theresa',
      last_name: 'Santos',
      gender: 'Female',
      civil_status: 'Single',
      contact_number: '09171234567',
      email: 'maria@example.com',
      present_barangay_name: 'San Agustin',
      address: 'San Agustin, Agoo, La Union',
      education: 'College Graduate',
    },
    {
      id: 2,
      applicant_code: 'AG-2026-0002',
      full_name: 'John Michael Dela Cruz',
      first_name: 'John Michael',
      last_name: 'Dela Cruz',
      gender: 'Male',
      civil_status: 'Single',
      contact_number: '09181234567',
      email: 'john@example.com',
      present_barangay_name: 'Poblacion',
      address: 'Poblacion, Agoo, La Union',
      education: 'College Level',
    },
    {
      id: 3,
      applicant_code: 'AG-2026-0003',
      full_name: 'Angela Mae Flores',
      first_name: 'Angela Mae',
      last_name: 'Flores',
      gender: 'Female',
      civil_status: 'Single',
      contact_number: '09191234567',
      email: 'angela@example.com',
      present_barangay_name: 'Sta. Rita',
      address: 'Sta. Rita, Agoo, La Union',
      education: 'Senior High School',
    },
    {
      id: 4,
      applicant_code: 'AG-2026-0004',
      full_name: 'Ronaldo Garcia',
      first_name: 'Ronaldo',
      last_name: 'Garcia',
      gender: 'Male',
      civil_status: 'Married',
      contact_number: '09201234567',
      email: 'ronaldo@example.com',
      present_barangay_name: 'Nazarenas',
      address: 'Nazarenas, Agoo, La Union',
      education: 'College Graduate',
    },
  ],
  applications: [
    {
      id: 1,
      applicant_id: 1,
      program_id: 1,
      application_number: 'APP-2026-0001',
      purpose_or_position: 'Administrative Assistant',
      place_or_agency: 'Municipality of Agoo',
      status: 'Approved',
      submission_date: '2026-08-18',
      time_in: '08:30 AM',
      remarks: '',
    },
    {
      id: 2,
      applicant_id: 2,
      program_id: 2,
      application_number: 'APP-2026-0002',
      purpose_or_position: 'Warehouse Staff',
      place_or_agency: 'Agoo Distribution Center',
      status: 'Under Review',
      submission_date: '2026-08-17',
      time_in: '09:00 AM',
      remarks: '',
    },
    {
      id: 3,
      applicant_id: 3,
      program_id: 3,
      application_number: 'APP-2026-0003',
      purpose_or_position: 'Student Assistant',
      place_or_agency: 'Municipal Hall',
      status: 'Pending',
      submission_date: '2026-08-16',
      time_in: '10:15 AM',
      remarks: '',
    },
    {
      id: 4,
      applicant_id: 4,
      program_id: 1,
      application_number: 'APP-2026-0004',
      purpose_or_position: 'Records Clerk',
      place_or_agency: 'PESO Agoo',
      status: 'Completed',
      submission_date: '2026-08-15',
      time_in: '08:45 AM',
      remarks: '',
    },
  ],
  logs: [],
  notifications: [],
  jobs: [],
  jobseekers: [{ id: 1, name: 'Maria Santos', email: 'maria@example.com', skills: ['Microsoft Office', 'Communication', 'Records Management'], education: 'College Graduate' }],
  resumes: [],
  capstone_profiles: [],
}

// Principle 3 - Defensive Programming: creates required storage and initializes a predictable default dataset before use so missing data cannot break the app.
function loadDb() {
  fs.mkdirSync(dataDir, { recursive: true })
  if (!fs.existsSync(dataFile)) fs.writeFileSync(dataFile, JSON.stringify(seed, null, 2))
  const stored = JSON.parse(fs.readFileSync(dataFile, 'utf8'))
  if (!stored.users.some((user) => user.email === 'employer@obrakonek.local')) {
    stored.users.push({
      id: nextId(stored.users),
      name: 'Agoo Distribution Center',
      username: 'agoo-distribution',
      email: 'employer@obrakonek.local',
      password: 'employer123',
      role: 'employer',terms_accepted_at: new Date().toISOString(),
      contact_number: '',
    })
    fs.writeFileSync(dataFile, JSON.stringify(stored, null, 2))
  }
  if (!stored.users.some((user) => user.email === 'maria@example.com')) {
    stored.users.push({
      id: nextId(stored.users),
      name: 'Maria Santos',
      username: 'maria-santos',
      email: 'maria@example.com',
      password: 'applicant123',
      role: 'applicant',
      contact_number: '',
    })
  }
  const applicantEmails = new Set()
  stored.applicants.forEach((applicant) => {
    const email = String(applicant.email || '').trim().toLowerCase()
    if (!email || applicantEmails.has(email) || stored.users.some((user) => user.email === email)) return
    applicantEmails.add(email)
    stored.users.push({
      id: nextId(stored.users),
      name: applicant.full_name || `${applicant.first_name || ''} ${applicant.last_name || ''}`.trim(),
      username: email.split('@')[0],
      email,
      password: 'applicant123',
      role: 'applicant',
      contact_number: applicant.contact_number || '',
    })
  })
  stored.users = stored.users.map((user) => ({
    status: user.role === 'employer' ? 'approved' : 'active',
    ...user,
  }))
  stored.jobs = Array.isArray(stored.jobs) ? stored.jobs : []
  stored.jobseekers ||= seed.jobseekers
  stored.resumes ||= []
  stored.capstone_profiles ||= []
  stored.applications ||= []
  stored.notifications ||= []
  fs.writeFileSync(dataFile, JSON.stringify(stored, null, 2))
  return stored
}

let db = loadDb()
syncUsersWithSupabase(db.users).then((syncedUsers) => { if (Array.isArray(syncedUsers) && syncedUsers.length) { db.users = syncedUsers; saveDb(); console.log('Synced ' + db.users.length + ' users with Supabase.'); } }); syncJobsWithSupabase(db.jobs).then((synced) => { if (Array.isArray(synced) && synced.length) { db.jobs = synced; fs.writeFileSync(dataFile, JSON.stringify(db, null, 2)); console.log('Synced ' + db.jobs.length + ' jobs with Supabase.'); } })
function saveDb() {
  fs.writeFileSync(dataFile, JSON.stringify(db, null, 2))
}
function nextId(items) {
  return items.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1
}
function applicationMatchesJob(application, job) {
  if (Number(application.job_id) !== Number(job.id)) return false

  const jobsWithId = db.jobs.filter((item) => Number(item.id) === Number(job.id))
  const applicationTitle = String(application.job_title || application.purpose_or_position || application.title || '').trim().toLowerCase()
  const applicationEmployer = String(application.employer || application.place_or_agency || '').trim().toLowerCase()
  const titleMatches = applicationTitle && applicationTitle === String(job.title || '').trim().toLowerCase()
  const employerMatches = applicationEmployer && applicationEmployer === String(job.employer || '').trim().toLowerCase()

  if (applicationTitle && !titleMatches) return false
  if (applicationEmployer && !employerMatches) return false
  if (jobsWithId.length > 1 && !titleMatches && !employerMatches) return false
  return true
}

function getOrCreateJobseeker(user) {
  const email = String(user.email || '').trim().toLowerCase()
  let jobseeker = db.jobseekers.find((item) => String(item.email || '').trim().toLowerCase() === email)
  if (jobseeker) return jobseeker

  const applicant = db.applicants.find((item) => String(item.email || '').trim().toLowerCase() === email)
  jobseeker = {
    id: nextId(db.jobseekers),
    name: applicant?.full_name || user.name || email,
    email,
    skills: applicant?.skills || [],
    education: applicant?.education || applicant?.educational_attainment || '',
  }
  db.jobseekers.push(jobseeker)
  return jobseeker
}

function getOrCreateApplicantForUser(user, fields = {}) {
  const email = String(user.email || '').trim().toLowerCase()
  let applicant = db.applicants.find((item) => String(item.email || '').trim().toLowerCase() === email)
  const userNameParts = String(user.name || '').trim().split(/\s+/).filter(Boolean)

  if (!applicant) {
    const applicantId = nextId(db.applicants)
    applicant = {
      id: applicantId,
      applicant_code: `AG-2026-${String(applicantId).padStart(4, '0')}`,
      full_name: user.name || email,
      email,
      raw_data: {},
    }
    db.applicants.push(applicant)
  }

  const firstName = String(fields.first_name || applicant.first_name || userNameParts[0] || '').trim()
  const lastName = String(fields.last_name || applicant.last_name || userNameParts.slice(1).join(' ') || '').trim()
  const applicantFields = { ...fields }
  delete applicantFields.program_code
  delete applicantFields.job_id
  const educationValue = fields.education_level ?? fields['education_level[]'] ??
    fields.education_degree ?? fields['education_degree[]'] ??
    applicant.education ?? applicant.educational_attainment ?? ''
  const educationSummary = Array.isArray(educationValue)
    ? educationValue.filter(Boolean).join(', ')
    : String(educationValue)
  const skillsValue = fields.skills_list ?? fields['skills_list[]'] ?? fields.skills
  const skills = skillsValue === undefined
    ? applicant.skills || []
    : [...new Set((Array.isArray(skillsValue) ? skillsValue : String(skillsValue).split(/[,;]/)).map((skill) => String(skill).trim()).filter(Boolean))]

  Object.assign(applicant, {
    first_name: firstName,
    middle_name: String(fields.middle_name ?? applicant.middle_name ?? ''),
    last_name: lastName,
    suffix: String(fields.suffix ?? applicant.suffix ?? ''),
    full_name: [firstName, fields.middle_name || applicant.middle_name, lastName, fields.suffix || applicant.suffix]
      .filter(Boolean)
      .join(' '),
    email,
    birth_date: String(fields.birth_date ?? applicant.birth_date ?? ''),
    gender: String(fields.gender ?? applicant.gender ?? ''),
    civil_status: String(fields.civil_status ?? applicant.civil_status ?? ''),
    contact_number: String(fields.contact_number ?? applicant.contact_number ?? user.contact_number ?? ''),
    present_barangay_name: String(fields.present_barangay ?? applicant.present_barangay_name ?? ''),
    address: String(fields.present_street ?? applicant.address ?? ''),
    education: educationSummary,
    educational_attainment: educationSummary,
    skills,
    course_or_major: String(fields.course_or_major ?? applicant.course_or_major ?? ''),
    raw_data: { ...(applicant.raw_data || {}), ...applicantFields },
  })

  const jobseeker = db.jobseekers.find((item) => String(item.email || '').trim().toLowerCase() === email)
  if (jobseeker) {
    jobseeker.education = educationSummary || jobseeker.education || ''
    jobseeker.skills = skills.length ? skills : jobseeker.skills || []
  }

  return applicant
}

function findApplicant(id) {
  return db.applicants.find((item) => item.id === Number(id))
}
function findProgram(id) {
  return db.programs.find((item) => item.id === Number(id))
}
function enrichApplication(application) {
  return {
    ...application,
    applicant: findApplicant(application.applicant_id),
    program: findProgram(application.program_id),
  }
}
function enrichApplicant(applicant) {
  return {
    ...applicant,
    applications: db.applications
      .filter((item) => item.applicant_id === applicant.id)
      .map(enrichApplication),
  }
}
function values(body, name) {
  const value = body[name]
  return Array.isArray(value) ? value : value ? [value] : []
}

function normalizeResumeText(value = '') {
  return cleanResumeText(value)
}

function normalizeSkillLabel(skill = '') {
  return String(skill)
    .trim()
    .replace(/\bjs\b/gi, 'JavaScript')
    .replace(/\bjavascript\b/gi, 'JavaScript')
    .replace(/\bhtml\b/gi, 'HTML')
    .replace(/\bcss\b/gi, 'CSS')
    .replace(/\bmysql\b/gi, 'MySQL')
    .replace(/\bgithub\b/gi, 'GitHub')
    .replace(/\bnode\.js\b/gi, 'Node.js')
    .replace(/\breact\b/gi, 'React')
    .replace(/\bpython\b/gi, 'Python')
    .replace(/\bjava\b/gi, 'Java')
    .replace(/\bexcel\b/gi, 'Excel')
    .replace(/\bword\b/gi, 'Word')
    .replace(/\bpowerpoint\b/gi, 'PowerPoint')
    .replace(/\bwindows\b/gi, 'Windows')
    .replace(/\bsql\b/gi, 'SQL')
    .replace(/\bprogramming\b/gi, 'Programming')
    .replace(/\bweb development\b/gi, 'Web Development')
    .replace(/^basic programming$/i, 'Programming')
    .replace(/^computer programming$/i, 'Programming')
    .replace(/^front-end$/i, 'Frontend')
    .replace(/^frontend$/i, 'Frontend')
    .replace(/^digital literacy$/i, 'Digital Literacy')
    .replace(/^computer literacy$/i, 'Computer Literacy')
}

export function deriveSkillsFromResumeText(text = '') {
  const normalized = normalizeResumeText(text).toLowerCase()
  const skillLexicon = [
    'javascript', 'react', 'node.js', 'express', 'html', 'css', 'typescript', 'php', 'laravel', 'wordpress',
    'python', 'c++', 'java', 'sql', 'mysql', 'rest api', 'api', 'git', 'github', 'microsoft office',
    'microsoft excel', 'microsoft word', 'microsoft powerpoint', 'excel', 'word', 'powerpoint', 'data entry',
    'records management', 'filing', 'documentation', 'customer service', 'communication', 'leadership',
    'teamwork', 'critical thinking', 'problem solving', 'observational skills', 'training', 'inventory management',
    'electrical installation and maintenance', 'electrical maintenance', 'troubleshooting', 'networking', 'hardware',
    'windows', 'technical support', 'digital platforms', 'office administration', 'administrative support',
    'public speaking', 'reporting', 'scheduling', 'project management', 'presentation', 'research',
    'basic programming', 'computer programming', 'programming', 'front-end', 'frontend', 'web development',
    'website development', 'coding', 'digital literacy', 'computer literacy', 'basic coding'
  ]

  const aliasMap = {
    'basic programming': ['JavaScript', 'HTML', 'CSS', 'Programming', 'Web Development'],
    'computer programming': ['JavaScript', 'HTML', 'CSS', 'Programming', 'Web Development'],
    'web development': ['JavaScript', 'HTML', 'CSS', 'Web Development', 'Git'],
    'frontend': ['HTML', 'CSS', 'JavaScript', 'React', 'Web Development'],
    'front-end': ['HTML', 'CSS', 'JavaScript', 'React', 'Web Development'],
    'coding': ['Programming', 'JavaScript', 'HTML', 'CSS'],
    'programming': ['Programming', 'JavaScript', 'HTML', 'CSS', 'Git'],
    'digital literacy': ['Microsoft Office', 'Digital Platforms', 'Documentation'],
    'computer literacy': ['Microsoft Office', 'Digital Platforms', 'Documentation'],
    'basic computer skills': ['Microsoft Office', 'Excel', 'Word', 'PowerPoint', 'Digital Platforms'],
    'computer skills': ['Microsoft Office', 'Excel', 'Word', 'PowerPoint', 'Digital Platforms'],
    'it support': ['Technical Support', 'Troubleshooting', 'Networking', 'Hardware', 'Windows'],
    'technical support': ['Technical Support', 'Troubleshooting', 'Networking', 'Hardware'],
    'customer service': ['Customer Service', 'Communication', 'Documentation'],
    'office admin': ['Office Administration', 'Documentation', 'Records Management'],
    'administrative support': ['Office Administration', 'Documentation', 'Records Management'],
    'records keeping': ['Records Management', 'Documentation', 'Filing'],
    'electrical maintenance': ['Electrical Maintenance', 'Troubleshooting', 'Hardware'],
  }

  const phraseMatches = (value) => {
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`\\b${escaped}\\b`, 'i').test(normalized)
  }

  const found = new Set()
  for (const skill of skillLexicon) {
    if (phraseMatches(skill)) {
      found.add(normalizeSkillLabel(skill))
    }
  }

  for (const [phrase, replacements] of Object.entries(aliasMap)) {
    if (phraseMatches(phrase)) {
      for (const replacement of replacements) {
        found.add(normalizeSkillLabel(replacement))
      }
    }
  }

  if (found.size === 0) return []
  return [...found].map((skill) => skill
    .replace(/\bapi\b/i, 'API')
    .replace(/\bphp\b/i, 'PHP')
    .replace(/\bcss\b/i, 'CSS')
    .replace(/\bhtml\b/i, 'HTML')
    .replace(/\bjs\b/i, 'JavaScript')
    .replace(/\bmysql\b/i, 'MySQL')
    .replace(/\bgitHub\b/i, 'GitHub')
    .replace(/\bnode.js\b/i, 'Node.js')
    .replace(/\breact\b/i, 'React')
    .replace(/\bpython\b/i, 'Python')
    .replace(/\bjava\b/i, 'Java')
    .replace(/\bc\+\+\b/i, 'C++')
    .replace(/\bexcel\b/i, 'Excel')
    .replace(/\bword\b/i, 'Word')
    .replace(/\bpowerpoint\b/i, 'PowerPoint')
    .replace(/\bwindows\b/i, 'Windows')
    .replace(/\bsql\b/i, 'SQL')
    .replace(/\bhtml\b/i, 'HTML')
    .replace(/\bcss\b/i, 'CSS')
    .replace(/\bprogramming\b/i, 'Programming')
    .replace(/\bweb development\b/i, 'Web Development'))
}

async function extractTextFromResumeFile(filePath, originalName) {
  const { processResumeFile } = await import('./resumeProcessing.js')
  return processResumeFile(originalName, fs.readFileSync(filePath))
}

function normalizeFilter(value) {
  return String(value ?? '').trim().toLowerCase()
}
function matchesProgramFilter(application, programFilter) {
  if (!programFilter) return true
  const normalized = normalizeFilter(programFilter)
  const program = findProgram(application.program_id)
  if (!Number.isNaN(Number(normalized)) && application.program_id === Number(normalized)) return true
  return normalizeFilter(program?.code || '').includes(normalized) || normalized.includes(normalizeFilter(program?.code || ''))
}
function filterApplications(query) {
  return db.applications.filter((application) => {
    const applicant = findApplicant(application.applicant_id)
    const program = findProgram(application.program_id)
    const text =
      `${applicant?.full_name || ''} ${application.purpose_or_position || ''} ${application.place_or_agency || ''}`.toLowerCase()
    const programFilter = query.program || query.program_id || ''
    return (
      (!query.search || text.includes(String(query.search).toLowerCase())) &&
      (!query.status || application.status === query.status) &&
      matchesProgramFilter(application, programFilter) &&
      (!query.date_from || application.submission_date >= query.date_from) &&
      (!query.date_to || application.submission_date <= query.date_to) &&
      (!query.code || program?.code === query.code)
    )
  })
}
// Principle 3 - Defensive Programming and Security: denies access unless a valid server-issued session is present so protected routes cannot be used without authentication.
function adminOnly(request, response, next) {
  if (!sessions.has(request.headers.cookie?.match(/peso_session=([^;]+)/)?.[1]))
    return response.status(401).json({ message: 'Unauthenticated' })
  next()
}

function getDemoApplicantProfile() {
  const fallbackEmail = 'maria@example.com'
  const profile = db.jobseekers.find((item) => item.email === fallbackEmail) || {
    id: 1,
    name: 'Maria Santos',
    email: fallbackEmail,
    skills: [],
    education: '',
  }

  return {
    ...profile,
    skills: Array.isArray(profile.skills) ? profile.skills : [],
    education: profile.education || 'Not provided',
    experience: profile.experience || '',
    certifications: profile.certifications || [],
    projects: profile.projects || [],
    qualifications: profile.qualifications || [],
  }
}

app.use(express.json({ limit: '15mb' }))
app.use(express.urlencoded({ extended: true }))
app.get('/api/system/status', (request, response) => {
  const mode = getSupabaseStatus().mode
  response.json({
    databaseMode: mode,
    supabaseEnabled,
    supabaseConfigured: Boolean(supabase),
    backend: mode === 'supabase' ? 'supabase' : 'local-json-fallback',
  })
})
app.get('/api/csrf-token', (request, response) => {
  const token = crypto.randomBytes(24).toString('hex')
  tokens.add(token)
  response.json({ token })
})
// Principle 4 - Error Exception Handling: returns a controlled 422 response instead of exposing server internals when a user submits invalid login credentials.

function hashPassword(pw){const s=String(pw||'');if(s===''||s.startsWith('scrypt$'))return s;const salt=crypto.randomBytes(16).toString('hex');return 'scrypt$'+salt+'$'+crypto.scryptSync(s,salt,64).toString('hex');}
function verifyPassword(p,st){p=String(p||'');st=String(st||'');if(p===''||st==='')return false;if(st.startsWith('scrypt$')===false)return p===st;const a=st.split('$');if(a.length!==3)return false;const d=crypto.scryptSync(p,a[1],64),e=Buffer.from(a[2],'hex');return d.length===e.length&&crypto.timingSafeEqual(d,e);}
app.post('/login', (request, response) => {
  const inputEmail = String(request.body.email || '').trim().toLowerCase()
  const inputPassword = String(request.body.password || '')

  const user = db.users.find((item) => {
    const userEmail = String(item.email || '').trim().toLowerCase()
    const username = String(item.username || '').trim().toLowerCase()
    return userEmail === inputEmail || username === inputEmail
  })
  if (!user) return response.status(422).json({ message: 'Incorrect email address.' })
  if (!verifyPassword(inputPassword, user.password)) return response.status(422).json({ message: 'Incorrect password.' })
  if (user.role === 'employer' && user.status !== 'approved') return response.status(403).json({ message: user.status === 'rejected' ? 'Your employer registration was rejected by PESO Admin. You may register again.' : 'Your employer account is pending PESO Admin approval. Please wait for approval before logging in.' })
  // Security and correctness: retain the authenticated user so each role receives its own data.
  const session = crypto.randomBytes(24).toString('hex')
  sessions.set(session, user); saveSessions()
  response.setHeader('Set-Cookie', `peso_session=${session}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`)
  response.json({ user: { ...user, password: undefined } })
})
app.post('/logout', (request, response) => {
  const session = request.headers.cookie?.match(/peso_session=([^;]+)/)?.[1]
  sessions.delete(session); saveSessions()
  response.setHeader('Set-Cookie', 'peso_session=; Max-Age=0; Path=/')
  response.json({ ok: true })
})
app.get('/api/programs', (request, response) =>
  response.json(db.programs.filter((program) => program.is_active)),
)
app.get('/api/applicant/dashboard', (request, response) => {
  const user = getSessionUser(request)
  if (!user || user.role !== 'applicant') return response.status(401).json({ message: 'Applicant login required' })

  const userEmail = String(user.email || '').trim().toLowerCase()
  const applicant = db.applicants.find((item) => String(item.email || '').trim().toLowerCase() === userEmail)
  const profile = db.jobseekers.find((item) => String(item.email || '').trim().toLowerCase() === userEmail) || applicant || {
    id: user.id,
    name: user.name,
    email: user.email,
    skills: [],
    education: '',
  }
  const jobseekerId = Number(profile.id || applicant?.id || user.id)
  const resume = [...db.resumes].reverse().find((item) => Number(item.jobseeker_id) === jobseekerId)
  const capstone = db.capstone_profiles.find((item) => Number(item.jobseeker_id) === jobseekerId)
  const applications = applicant
    ? db.applications
      .filter((item) => Number(item.applicant_id) === Number(applicant.id))
      .sort((left, right) => new Date(right.submitted_at || right.submission_date || 0) - new Date(left.submitted_at || left.submission_date || 0))
      .map(enrichApplication)
    : []

    response.json({
      profile: {
        ...applicant,
        ...profile,
        id: profile.id || applicant?.id || user.id,
        name: profile.name || applicant?.full_name || user.name,
        email: profile.email || user.email,
        first_name: profile.first_name || applicant?.first_name || '',
        middle_name: profile.middle_name || applicant?.middle_name || '',
        last_name: profile.last_name || applicant?.last_name || '',
        suffix: profile.suffix || applicant?.suffix || '',
        birth_date: profile.birth_date || applicant?.birth_date || '',
        gender: profile.gender || applicant?.gender || '',
        civil_status: profile.civil_status || applicant?.civil_status || '',
        contact_number: profile.contact_number || applicant?.contact_number || user.contact_number || '',
        present_barangay_name: profile.present_barangay_name || applicant?.present_barangay_name || '',
        present_address: profile.present_address || applicant?.present_address || applicant?.address || '',
        education: profile.education || applicant?.education || applicant?.educational_attainment || '',
        educational_attainment: profile.educational_attainment || applicant?.educational_attainment || '',
        course_or_major: profile.course_or_major || applicant?.course_or_major || '',
        skills: profile.skills || applicant?.skills || resume?.extracted_skills || [],
        resumeStatus: resume ? 'Profile confirmed' : 'Add a resume to improve your matches.',
        resumeFilename: resume?.filename || '',
        resumeProfile: profile.resume_profile || resume?.structured_profile || null,
        capstone: capstone || null,
      },
    jobs: db.jobs.filter((job) => job.status === 'approved' && job.active !== false),
    applications,
  })
})
app.get('/api/applicant/job-matches', (request, response) => {
  const session = request.headers.cookie?.match(/peso_session=([^;]+)/)?.[1]
  const user = sessions.get(session)

  const profile = user && user.role === 'applicant'
    ? (() => { const em = String(user.email || '').trim().toLowerCase(); const app = db.applicants.find((a) => String(a.email || '').trim().toLowerCase() === em); return db.jobseekers.find((j) => String(j.email || '').trim().toLowerCase() === em) || app || { id: user.id, name: user.name, email: em, skills: [], education: '' }; })() : getDemoApplicantProfile()
  const resume = [...db.resumes].reverse().find((item) => [profile.id, user?.id].filter((v) => v != null).map(Number).includes(Number(item.jobseeker_id)))

  const structured = resume?.structured_profile || {}
  const structuredSkills = [
    ...(structured.skills?.technicalSkills || []),
    ...(structured.skills?.otherRelevantSkills || []),
    ...(structured.skills?.listedSkills || []),
  ]
  const structuredEducation = (structured.education || [])
    .map((item) => [item.degreeOrCourse, item.school, item.educationalLevel, item.details].filter(Boolean).join(' '))
    .join('\n')
  const structuredExperience = (structured.workExperience || [])
    .map((item) => [item.position, item.company, item.jobDescription].filter(Boolean).join(' '))
    .join('\n')
  const structuredCerts = (structured.trainingsAndCertifications || [])
    .map((item) => [item.trainingName, item.certification, item.details].filter(Boolean).join(' '))
    .filter(Boolean)
  const structuredProjects = (structured.projectsOrOtherQualifications || [])
    .map((item) => [item.projectName, item.projectDescription, item.relevantQualifications].filter(Boolean).join(' '))
    .filter(Boolean)

  const applicantProfile = { id: profile.id, name: profile.name, email: profile.email, description: [structured.careerObjective, resume?.cleaned_text || resume?.raw_text].filter(Boolean).join(' '), skills: [...new Set([...(Array.isArray(resume?.extracted_skills) ? resume.extracted_skills : []), ...structuredSkills])], education: structuredEducation || 'Not provided', experience: structuredExperience || '', certifications: structuredCerts, projects: structuredProjects, qualifications: '' };
  const jobs = db.jobs.filter((job) => job.status === 'approved' && job.active !== false)
  const hasData = Boolean(resume);
  const results=hasData?rankJobsForApplicant(applicantProfile,jobs,{threshold:0}):jobs.map(j=>({jobId:j.id,score:0,matchedTerms:[],rankingSpeedMs:0}))

  response.json({
    success: true,
    results,
    threshold: 0.3,
    total: results.length,
    rankingSpeedMs: results[0]?.rankingSpeedMs ?? 0,
  })
})

function getSessionUser(request) {
  const token = request.headers.cookie?.match(/peso_session=([^;]+)/)?.[1]
  const sessionUser = sessions.get(token)
  if (!sessionUser) return null
  const liveUser = db.users.find(
    (u) => String(u.id) === String(sessionUser.id) || (u.email && String(u.email).toLowerCase() === String(sessionUser.email).toLowerCase())
  )
  if (liveUser) {
    sessions.set(token, liveUser); saveSessions()
    return liveUser
  }
  return sessionUser
}

function applicantOnly(request, response, next) {
  const user = getSessionUser(request)
  if (!user || user.role !== 'applicant') return response.status(401).json({ message: 'Applicant login required' })
  request.applicantUser = user
  next()
}

function createNotificationRecord({ recipient, sender, type, title, message, relatedType = null, relatedId = null, actionUrl = '' }) {
  const recipientEntry = recipient || {}
  const record = {
    id: nextId(db.notifications || []),
    recipient_id: recipientEntry.id ?? null,
    recipient_role: recipientEntry.role ?? null,
    recipient_email: recipientEntry.email ?? null,
    sender_id: sender?.id ?? null,
    sender_role: sender?.role ?? null,
    type,
    title,
    message,
    related_type: relatedType,
    related_id: relatedId,
    action_url: actionUrl,
    read: false,
    created_at: new Date().toISOString(),
  }
  db.notifications ||= []
  db.notifications.push(record)
  return record
}

function notifyUsers({ recipients, sender, type, title, message, relatedType = null, relatedId = null, actionUrl = '' }) {
  const list = Array.isArray(recipients) ? recipients : [recipients].filter(Boolean)
  const seen = new Set()
  return list
    .filter(Boolean)
    .filter((recipient) => {
      const key = recipient.id ? `id:${recipient.id}` : recipient.email ? `email:${String(recipient.email).toLowerCase()}` : `role:${recipient.role}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .map((recipient) => createNotificationRecord({ recipient, sender, type, title, message, relatedType, relatedId, actionUrl }))
}

function notifyAdmins({ sender, type, title, message, relatedType = null, relatedId = null, actionUrl = '' }) {
  const adminUsers = db.users.filter((user) => ['super_admin', 'admin', 'staff'].includes(String(user.role || '')))
  return notifyUsers({ recipients: adminUsers, sender, type, title, message, relatedType, relatedId, actionUrl })
}

function notifyEmployerByEmail({ sender, employerEmail, type, title, message, relatedType = null, relatedId = null, actionUrl = '' }) {
  if (!employerEmail) return []
  const employerUsers = db.users.filter(
    (user) => user.role === 'employer' && String(user.email).trim().toLowerCase() === String(employerEmail).trim().toLowerCase(),
  )
  return notifyUsers({ recipients: employerUsers, sender, type, title, message, relatedType, relatedId, actionUrl })
}

function notifyApplicants({ sender, applicantId, type, title, message, relatedType = null, relatedId = null, actionUrl = '' }) {
  const applicantUsers = db.users.filter(
    (user) => user.role === 'applicant' && Number(user.id) === Number(applicantId),
  )
  return notifyUsers({ recipients: applicantUsers, sender, type, title, message, relatedType, relatedId, actionUrl })
}

app.get('/api/notifications', (request, response) => {
  const session = getSessionUser(request)
  if (!session) return response.status(401).json({ message: 'Unauthenticated' })

  const notifications = (db.notifications || [])
    .filter((notification) => {
      if (!notification.recipient_id && !notification.recipient_role && !notification.recipient_email) return true
      const matchesRecipientId = notification.recipient_id && Number(notification.recipient_id) === Number(session.id)
      const matchesRole = notification.recipient_role && notification.recipient_role === session.role
      const matchesEmail = notification.recipient_email && String(notification.recipient_email).trim().toLowerCase() === String(session.email || '').trim().toLowerCase()
      return matchesRecipientId || matchesRole || matchesEmail
    })
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))

  response.json({
    notifications,
    unreadCount: notifications.filter((item) => !item.read).length,
  })
})

app.patch('/api/notifications/:id/read', (request, response) => {
  const session = getSessionUser(request)
  if (!session) return response.status(401).json({ message: 'Unauthenticated' })
  const notification = (db.notifications || []).find((item) => Number(item.id) === Number(request.params.id))
  if (!notification) return response.status(404).json({ message: 'Notification not found' })
  notification.read = true
  saveDb()
  response.json({ notification })
})

app.patch('/api/notifications/read-all', (request, response) => {
  const session = getSessionUser(request)
  if (!session) return response.status(401).json({ message: 'Unauthenticated' })
  const affected = (db.notifications || []).filter((notification) => {
    const matchesRecipientId = notification.recipient_id && Number(notification.recipient_id) === Number(session.id)
    const matchesRole = notification.recipient_role && notification.recipient_role === session.role
    const matchesEmail = notification.recipient_email && String(notification.recipient_email).trim().toLowerCase() === String(session.email || '').trim().toLowerCase()
    return matchesRecipientId || matchesRole || matchesEmail || (!notification.recipient_id && !notification.recipient_role && !notification.recipient_email)
  })
  affected.forEach((notification) => {
    notification.read = true
  })
  saveDb()
  response.json({ ok: true, count: affected.length })
})

app.delete('/api/notifications/:id', (request, response) => {
  const session = getSessionUser(request)
  if (!session) return response.status(401).json({ message: 'Unauthenticated' })
  const id = Number(request.params.id)
  db.notifications = (db.notifications || []).filter((n) => Number(n.id) !== id)
  saveDb()
  response.json({ ok: true })
})

app.post('/api/notifications/delete-bulk', (request, response) => {
  const session = getSessionUser(request)
  if (!session) return response.status(401).json({ message: 'Unauthenticated' })
  const ids = Array.isArray(request.body?.ids) ? request.body.ids.map(Number) : []
  const idSet = new Set(ids)
  db.notifications = (db.notifications || []).filter((n) => !idSet.has(Number(n.id)))
  saveDb()
  response.json({ ok: true })
})
app.put('/api/employer/profile', (request, response) => {
  const session = getSessionUser(request)
  if (!session || session.role !== 'employer') return response.status(401).json({ message: 'Employer login required' })
  const user = (db.users || []).find(u => u.id === session.id || String(u.email || '').toLowerCase() === String(session.email || '').toLowerCase())
  const b = request.body || {}
  const fields = ['name','company_name','tagline','industry','company_type','company_size','founded_year','registration_no','office_hours','alt_contact','description','mission','vision','benefits','contact','phone','address','website','logo','cover_image']
  if (user) {
    fields.forEach(k => { if (b[k] !== undefined) user[k] = typeof b[k] === 'string' ? b[k].trim() : b[k] })
    if (b.name !== undefined && !b.company_name) user.company_name = user.name
    if (b.contact !== undefined && !b.phone) user.phone = user.contact
    if (b.email !== undefined && String(b.email).trim()) user.contact_email = String(b.email).trim()
    user.updated_at = new Date().toISOString()
    saveDb()
    const safe = { ...user }; delete safe.password
    return response.json({ ok: true, profile: safe })
  }
  const safe = { ...session }
  fields.forEach(k => { if (b[k] !== undefined) safe[k] = typeof b[k] === 'string' ? b[k].trim() : b[k] })
  delete safe.password
  return response.json({ ok: true, profile: safe })
})

app.get('/api/employers/public', (request, response) => {
  const email = String(request.query.email || '').trim().toLowerCase()
  const name = String(request.query.name || '').trim().toLowerCase()
  const user = (db.users || []).find(u => u.role === 'employer' && ((email && String(u.email || '').toLowerCase() === email) || (name && (String(u.name || '').toLowerCase() === name || String(u.company_name || '').toLowerCase() === name))))
  const jobs = (db.jobs || []).filter(j => {
    if (j.status && String(j.status).toLowerCase() === 'deleted') return false
    if (email && String(j.employer_email || '').toLowerCase() === email) return true
    if (name && String(j.employer || '').toLowerCase() === name) return true
    return false
  })
  const profile = user ? { id: user.id, name: user.company_name || user.name || 'Agency', email: user.contact_email || user.email || '', contact: user.contact || user.phone || '', address: user.address || '', website: user.website || '', tagline: user.tagline || '', industry: user.industry || '', company_type: user.company_type || '', company_size: user.company_size || '', founded_year: user.founded_year || '', registration_no: user.registration_no || '', office_hours: user.office_hours || '', alt_contact: user.alt_contact || '', mission: user.mission || '', vision: user.vision || '', benefits: user.benefits || '', cover_image: user.cover_image || '', description: user.description || '', logo: user.logo || '', status: user.status || 'approved' } : { name: request.query.name || 'Agency', email: request.query.email || '', contact: '', address: '', website: '', description: '', logo: '', status: 'approved' }
  response.json({ profile, jobs })
})
app.get('/api/employer/profile', (request, response) => {
  const session = getSessionUser(request)
  if (!session || session.role !== 'employer') return response.status(401).json({ message: 'Employer login required' })
  const safeUser = { ...session }
  delete safeUser.password
  response.json({ profile: safeUser })
})

app.get('/api/employer/jobs', (request, response) => {
  const session = getSessionUser(request)
  if (!session || session.role !== 'employer') return response.status(401).json({ message: 'Employer login required' })
  const employerJobs = db.jobs.filter((job) =>
    String(job.employer_email || '').trim().toLowerCase() === String(session.email || '').trim().toLowerCase()
  )
  response.json(employerJobs.map((job) => ({
    ...job,
    applicants: db.applications.filter((application) => applicationMatchesJob(application, job)).length,
  })))
})

app.get('/api/employer/jobs/:id/top-applicants', (request, response) => {
  const session = getSessionUser(request)
  if (!session || session.role !== 'employer') {
    return response.status(401).json({ message: 'Employer login required' })
  }

  const jobId = Number(request.params.id)
  const job = db.jobs.find((j) => Number(j.id) === jobId)
  
  if (!job) return response.status(404).json({ message: 'Job not found' })

  // 1. Loop through all jobseekers and score them against THIS specific job
  const scoredApplicants = db.jobseekers.map((jobseeker) => {
    // Find their latest resume (OCR data)
    const resume = [...db.resumes].reverse().find((r) => Number(r.jobseeker_id) === Number(jobseeker.id)) || (() => { const __resumeByEmail = (db.jobseekers||[]).filter((j)=>String(j.email||String()).trim().toLowerCase()===String(jobseeker.email||String()).trim().toLowerCase()).map((j)=>Number(j.id)); return [...db.resumes].reverse().find((r)=>__resumeByEmail.includes(Number(r.jobseeker_id))); })() || [...db.resumes].reverse().find((r) => { const owner = (db.jobseekers || []).find((js) => Number(js.id) === Number(r.jobseeker_id)); if (owner === undefined) return false; const e1 = String(owner.email || '').trim().toLowerCase(), e2 = String(jobseeker.email || '').trim().toLowerCase(); const n1 = String(owner.name || '').trim().toLowerCase(), n2 = String(jobseeker.name || '').trim().toLowerCase(); return (e1 && e2 && e1 === e2) || (n1 && n2 && n1 === n2); })
    
    // Build their profile using the OCR data
    const profile = {
      ...jobseeker,
      description: [jobseeker.description, resume?.cleaned_text || resume?.raw_text].filter(Boolean).join(' '),
      skills: [...new Set([
        ...(Array.isArray(jobseeker.skills) ? jobseeker.skills : []),
        ...(Array.isArray(resume?.extracted_skills) ? resume.extracted_skills : [])
      ])],
      education: jobseeker.education || '',
      experience: jobseeker.experience || '',
    }

    // 2. Use YOUR EXISTING ranking function (from ranking.js)
    const match = rankJobsForApplicant(profile, [job], { threshold: 0 })[0]

    const normName = (v) => String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
    const matchedUser = (db.users || []).find(function(u){return String(u.email||"").trim().toLowerCase()===String(jobseeker.email||"").trim().toLowerCase()}) || {};
    const matchedApplicant = (db.applicants || []).find(function(ap){
      const apEmail = String(ap.email || "").trim().toLowerCase();
      const jsEmail = String(jobseeker.email || "").trim().toLowerCase();
      const rpEmail = String(ap.resume_profile?.personalInformation?.emailAddress || "").trim().toLowerCase();
      if (jsEmail && (apEmail === jsEmail || rpEmail === jsEmail)) return true;
      return normName(ap.full_name || ap.name) && normName(ap.full_name || ap.name) === normName(jobseeker.name);
    }) || {};
    const liveWorkExp = Array.isArray(matchedApplicant.work_experience) && matchedApplicant.work_experience.length ? matchedApplicant.work_experience : (Array.isArray(jobseeker.work_experience) && jobseeker.work_experience.length ? jobseeker.work_experience : []);
    const liveSkills = Array.isArray(matchedApplicant.skills) && matchedApplicant.skills.length ? matchedApplicant.skills : (Array.isArray(jobseeker.skills) ? jobseeker.skills : []);
    const liveCerts = Array.isArray(matchedApplicant.certifications) && matchedApplicant.certifications.length ? matchedApplicant.certifications : (Array.isArray(jobseeker.certifications) ? jobseeker.certifications : (Array.isArray(jobseeker.trainings) ? jobseeker.trainings : []));
    return {
      ...jobseeker,
      ...matchedApplicant,
      id: jobseeker.id,
      applicant_id: matchedApplicant.id || null,
      applicant_code: matchedApplicant.applicant_code || jobseeker.applicant_code || jobseeker.peso_id || jobseeker.id_code || null,
      peso_id: matchedApplicant.applicant_code || jobseeker.applicant_code || jobseeker.peso_id || jobseeker.id_code || null,
      name: matchedApplicant.full_name || jobseeker.name,
      email: matchedApplicant.email || jobseeker.email,
      current_title: jobseeker.title || jobseeker.headline || matchedApplicant.raw_data?.position_title || 'Applicant',
      photo_url: matchedApplicant.photo_url || jobseeker.photo_url || jobseeker.photo || matchedUser.photo_url || null,
      photo: matchedApplicant.photo_url || jobseeker.photo_url || jobseeker.photo || jobseeker.avatar || matchedUser.photo_url || null,
      verified: Boolean(jobseeker.verified || jobseeker.resume_verified || resume),
      contact_number: matchedApplicant.contact_number || jobseeker.contact_number || jobseeker.phone || null,
      phone: matchedApplicant.contact_number || jobseeker.contact_number || jobseeker.phone || null,
      address: matchedApplicant.address || jobseeker.address || jobseeker.location || null,
      location: matchedApplicant.address || jobseeker.address || jobseeker.location || null,
      career_summary: matchedApplicant.career_summary ?? jobseeker.career_summary ?? jobseeker.bio ?? '',
      description: matchedApplicant.career_summary ?? jobseeker.career_summary ?? jobseeker.description ?? '',
      availability: matchedApplicant.availability || jobseeker.availability || null,
      work_setup: matchedApplicant.work_setup || jobseeker.work_setup || null,
      course_or_major: matchedApplicant.course_or_major || jobseeker.course_or_major || null,
      school_name: matchedApplicant.school_name || jobseeker.school_name || null,
      graduation_year: matchedApplicant.graduation_year || jobseeker.graduation_year || null,
      education: matchedApplicant.education || jobseeker.education || null,
      skills: liveSkills,
      languages: matchedApplicant.languages || jobseeker.languages || [],
      certifications: liveCerts,
      work_experience: liveWorkExp,
      experience: liveWorkExp.length ? null : (jobseeker.experience || null),
      resume_id: resume?.id || null,
      resume_url: resume?.file_url || resume?.url || resume?.file_path || jobseeker.resume_url || null,
      resume_filename: resume?.filename || null,
      resume_text: resume?.cleaned_text || resume?.raw_text || null,
      cleaned_text: resume?.cleaned_text || null,
      raw_text: resume?.raw_text || null,
      matchScore: match?.score || 0,
      matchedTerms: match?.matchedTerms || []
    }
  })

  // 3. Sort by highest percentage and take the Top 5
  const deduped = [];
  const seenKeys = new Set();
  for (const row of [...scoredApplicants].sort((a, b) => (b.matchScore - a.matchScore) || ((b.resume_text ? 1 : 0) - (a.resume_text ? 1 : 0)))) {
    const key = String(row.email || "").trim().toLowerCase() || String(row.name || "").trim().toLowerCase().replace(/\s+/g, " ");
    if (key && seenKeys.has(key)) continue;
    if (key) seenKeys.add(key);
    deduped.push(row);
  }
  const topApplicants = deduped.filter((app) => app.matchScore > 0).slice(0, 5)

  response.json({
    jobTitle: job.title,
    topApplicants
  })
})

app.get('/api/employer/candidates', (request, response) => {
  const session = getSessionUser(request)
  if (!session || session.role !== 'employer') return response.status(401).json({ message: 'Employer login required' })

  const employerEmail = String(session.email || '').trim().toLowerCase()
  const employerJobs = db.jobs.filter((job) => String(job.employer_email || '').trim().toLowerCase() === employerEmail)
  const candidates = db.applications
    .map((application) => ({
      application,
      job: employerJobs.find((job) => applicationMatchesJob(application, job)),
    }))
    .filter(({ job }) => job)
    .map(({ application, job }) => {
      const applicant = db.applicants.find((item) => Number(item.id) === Number(application.applicant_id)) || {}
      const rawData = applicant.raw_data || {}
      const jobseeker = db.jobseekers.find((item) =>
        (applicant.email && String(item.email || '').toLowerCase() === String(applicant.email).toLowerCase()) ||
        Number(item.id) === Number(applicant.id)
      ) || {}
      const resume = [...db.resumes].reverse().find((item) => Number(item.jobseeker_id) === Number(jobseeker.id || applicant.id))
      const profile = {
        skills: applicant.skills || jobseeker.skills || rawData.skills_list || rawData.skills || resume?.extracted_skills || [],
        description: [applicant.description, rawData.description, resume?.raw_text].filter(Boolean).join(' '),
        education: applicant.education || applicant.educational_attainment || jobseeker.education || rawData.course_or_major || rawData.education_level || '',
        experience: applicant.experience || jobseeker.experience || [
          ...Object.entries(rawData)
            .filter(([key]) => /^(training_|company_|position|work_|experience)/i.test(key))
            .flatMap(([, value]) => Array.isArray(value) ? value : [value]),
        ].join(' '),
        certifications: rawData.certifications || rawData.certification || [],
        projects: rawData.projects || [],
        qualifications: rawData.qualifications || rawData.other_qualifications || '',
      }
      const hasProfileEvidence = [
        profile.skills,
        profile.education,
        profile.experience,
        profile.certifications,
        profile.projects,
        profile.qualifications,
        profile.description,
      ].some((value) => Array.isArray(value) ? value.length > 0 : Boolean(String(value || '').trim()))
      const match = hasProfileEvidence
        ? rankJobsForApplicant(profile, [job], { threshold: 0 })[0]
        : null

      return {
        applicationId: application.id,
        applicantId: applicant.id || application.applicant_id,
        name: applicant.full_name || applicant.name || jobseeker.name || 'Applicant',
        jobId: job.id,
        jobTitle: job.title,
        applicationStatus: application.status || 'Submitted',
        submittedAt: application.submitted_at || application.submission_date || null,
        matchScore: match?.score ?? null,
        matchedTerms: match?.matchedTerms || [],
      }
    })
    .sort((left, right) => (right.matchScore ?? -1) - (left.matchScore ?? -1))

  response.json({
    candidates,
    scoreMethod: 'weighted text similarity across available applicant profile fields and vacancy requirements',
  })
})

app.post('/api/employer/jobs', async (request, response) => {
  const session = getSessionUser(request)
  if (!session || session.role !== 'employer') return response.status(401).json({ message: 'Employer login required' })
  if (session.status !== 'approved') return response.status(403).json({ message: 'Employer account is waiting for PESO approval.' })
  const job = {
    id: nextId(db.jobs),
    title: request.body.title,
    employer: session.name,
    employer_email: session.email,
    location: request.body.location,
    type: request.body.type || 'Full-time',
    category: request.body.category || 'General',
    workMode: request.body.workMode || 'On-site',
    vacancies: Number(request.body.vacancies) || 1,
    salary: request.body.salary || 'Salary to be discussed',
    salaryRate: request.body.salaryRate || 'day',
    skills: Array.isArray(request.body.skills) ? request.body.skills : [],
    description: request.body.description || '',
    responsibilities: request.body.responsibilities || '',
    requirements: request.body.requirements || '',
    education: request.body.education || 'High School / Vocational / College',
    experience: request.body.experience || 'Entry level',
    benefits: Array.isArray(request.body.benefits) ? request.body.benefits : [],
    schoolReady: Boolean(request.body.schoolReady),
    verified: false,
    status: 'pending',
    active: false,
    applicants: 0,
    created_at: new Date().toISOString(),
  }
  if (!job.title || !job.location || !job.description) return response.status(422).json({ message: 'Title, location, and description are required.' })
  db.jobs.push(job)
  notifyAdmins({
    sender: session,
    type: 'vacancy_submitted',
    title: 'New Job Vacancy for Review',
    message: `${session.name} has submitted a new job vacancy that requires PESO approval.`,
    relatedType: 'job',
    relatedId: job.id,
    actionUrl: '/admin/vacancies',
  })
  saveDb()
  try { await upsertJobsToSupabase([job]) } catch (err) { console.error("Supabase job save error:", err) }
  response.status(201).json({ job })
})
app.get('/api/admin/jobs', (request, response) => response.json(db.jobs))
app.patch('/api/admin/jobs/:id/approve', async (request, response) => {
  const job = db.jobs.find((item) => item.id === Number(request.params.id))
  if (!job) return response.status(404).json({ message: 'Job not found' })
  job.status = 'approved'
  job.active = true
  job.verified = true
  notifyEmployerByEmail({
    sender: getSessionUser(request),
    employerEmail: job.employer_email,
    type: 'vacancy_approved',
    title: 'Job Vacancy Approved',
    message: `Your job vacancy, ${job.title}, has been approved and is now visible to applicants.`,
    relatedType: 'job',
    relatedId: job.id,
    actionUrl: '/employer/jobs',
  })
  saveDb()
  try { await upsertJobsToSupabase([job]) } catch (err) { console.error('Supabase job sync error:', err) }
  response.json({ job })})
app.patch('/api/admin/jobs/:id/reject', async (request, response) => {
  const job = db.jobs.find((item) => item.id === Number(request.params.id))
  if (!job) return response.status(404).json({ message: 'Job not found' })
  job.status = 'rejected'
  job.active = false
  job.verified = false
  notifyEmployerByEmail({
    sender: getSessionUser(request),
    employerEmail: job.employer_email,
    type: 'vacancy_rejected',
    title: 'Job Vacancy Requires Changes',
    message: `Your job vacancy, ${job.title}, was not approved. Please review the vacancy details and update it.`,
    relatedType: 'job',
    relatedId: job.id,
    actionUrl: '/employer/jobs',
  })
  saveDb()
  try { await upsertJobsToSupabase([job]) } catch (err) { console.error('Supabase job sync error:', err) }
  response.json({ job })})

app.patch('/api/admin/jobs/:id',(req,res)=>{const j=db.jobs.find(x=>x.id===Number(req.params.id));if(!j)return res.status(404).json({message:'Job not found'});const b=req.body||{};['title','employer','location','type','salary','description'].forEach(k=>{if(b[k]!==undefined)j[k]=String(b[k]).trim()});if(b.vacancies!==undefined){const n=Number(b.vacancies);j.vacancies=Number.isFinite(n)&&n>0?n:1}j.updated_at=new Date().toISOString();saveDb();upsertJobsToSupabase(j);res.json({job:j})});
app.delete('/api/admin/jobs/:id',(req,res)=>{const j=db.jobs.find(x=>x.id===Number(req.params.id));if(!j)return res.status(404).json({message:'Job not found'});j.deletedAt=new Date().toISOString();j.active=false;saveDb();res.json({ok:true,job:j})});
app.post('/api/admin/jobs/:id/restore',(req,res)=>{const j=db.jobs.find(x=>x.id===Number(req.params.id));if(!j)return res.status(404).json({message:'Job not found'});delete j.deletedAt;if(j.status==='approved')j.active=true;saveDb();res.json({ok:true,job:j})});
app.delete('/api/admin/jobs/:id/permanent',(req,res)=>{const i=db.jobs.findIndex(x=>x.id===Number(req.params.id));if(i===-1)return res.status(404).json({message:'Job not found'});db.jobs.splice(i,1);saveDb();res.json({ok:true})});
const pendingRegistrationOtps=new Map();
function getRegMailer() {
  const resendKey = String(process.env.RESEND_API_KEY || '').trim();
  if (resendKey) {
    return {
      async sendMail({ to, subject, text, html }) {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + resendKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: process.env.RESEND_FROM || 'PESO Agoo <onboarding@resend.dev>', to: Array.isArray(to) ? to : [to], subject, text, html })
        });
        if (!res.ok) throw new Error('Resend API error (' + res.status + '): ' + await res.text());
        return res.json();
      }
    };
  }
  const u = String(process.env.GMAIL_USER || '').trim();
  const p = String(process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  return u && p ? nodemailer.createTransport({ service: 'gmail', auth: { user: u, pass: p } }) : null;
}
const pendingForgotOtps = new Map();
app.post("/api/auth/forgot-password/request", async function(req, res) {
  const em = String(req.body.email || "").trim().toLowerCase();
  if (!isGmailAddress(em)) return res.status(422).json({ message: "Please enter a valid @gmail.com address." });
  const user = db.users.find(function(u) { return String(u.email || "").trim().toLowerCase() === em; });
  if (!user) return res.status(404).json({ message: "No account found with that Gmail address." });
  const code = String(crypto.randomInt(100000, 999999));
  pendingForgotOtps.set(em, { code: code, exp: Date.now() + 600000 });
  const tr = getRegMailer();
  if (!tr) return res.status(503).json({ message: "Gmail verification service is not configured in .env." });
  try {
    await tr.sendMail({
      from: process.env.GMAIL_USER,
      to: em,
      subject: "PESO Agoo Password Reset Code",
      text: "Hello " + (user.name || "PESO Agoo User") + ",\n\nYour password reset verification code is: " + code + "\n\nThis code expires in 10 minutes."
    });
    res.json({ ok: true, message: "6-digit reset code sent to " + em + "." });
  } catch (err) {
    res.status(500).json({ message: "Failed to send reset code email." });
  }
});
app.post("/api/auth/forgot-password/reset", function(req, res) {
  const em = String(req.body.email || "").trim().toLowerCase();
  const code = String(req.body.code || req.body.otp || "").trim();
  const newPwd = String(req.body.newPassword || req.body.password || "");
  const entry = pendingForgotOtps.get(em);
  if (!entry || Date.now() > entry.exp || entry.code !== code) return res.status(422).json({ message: "Invalid or expired 6-digit verification code." });
  if (newPwd.length < 8) return res.status(422).json({ message: "Password must be at least 8 characters." });
  const user = db.users.find(function(u) { return String(u.email || "").trim().toLowerCase() === em; });
  if (!user) return res.status(404).json({ message: "Account not found." });
  user.password = newPwd;
  pendingForgotOtps.delete(em);
  saveDb();
  res.json({ ok: true, message: "Password updated! You can now sign in with your new password." });
});
app.post("/api/auth/register/send-code",async function(req,res){const em=String(req.body.email?req.body.email:"").trim().toLowerCase(),role=req.body.role==="employer"?"employer":"applicant",nm=String(req.body.name?req.body.name:"PESO Agoo User").trim();if(!isGmailAddress(em))return res.status(422).json({message:"Please use an email address ending in @gmail.com or @student.dmmmsu.edu.ph."});const code=String(crypto.randomInt(100000,999999));pendingRegistrationOtps.set(em,{code:code,exp:Date.now()+600000});const tr=getRegMailer();if(!tr)return res.status(503).json({message:"Gmail verification service is not configured in .env."});try{await tr.sendMail({from:process.env.GMAIL_USER,to:em,subject:"PESO Agoo Account Verification Code",text:"Hello "+nm+",\n\nYour PESO Agoo "+role+" verification code is: "+code+"\n\nThis code expires in 10 minutes."});res.json({ok:true,message:"6-digit verification code sent to "+em+"."})}catch(e){console.error("[SMTP ERROR]",e);res.status(500).json({message:"Failed to send verification email. Please check your Gmail address."})}});
function checkRegOtp(em,code,terms){if(!terms)return"You must read and agree to the Terms and Conditions before creating an account.";const k=String(em?em:"").trim().toLowerCase(),r=pendingRegistrationOtps.get(k);if(!r)return"Please request a 6-digit Gmail verification code first.";if(Math.sign(Date.now()-r.exp)===1){pendingRegistrationOtps.delete(k);return"Your 6-digit verification code has expired. Please request a new code."}if(String(code?code:"").trim()!==r.code)return"Invalid 6-digit Gmail verification code. Please check your inbox and try again.";pendingRegistrationOtps.delete(k);return null;}
app.post('/api/employer/register-account', (request, response) => {
  const { name, email, password, contact_number } = request.body
  if (!name || !email || !password || !contact_number)
    return response.status(422).json({ message: 'Organization, email, password, and contact number are required.' })
  const contactFirstName = String(request.body.contact_first_name || '').trim()
  const contactMiddleName = String(request.body.contact_middle_name || '').trim()
  const contactLastName = String(request.body.contact_last_name || '').trim()
  const contactSuffix = String(request.body.contact_suffix || '').trim()
  if (!contactFirstName || !contactLastName)
    return response.status(422).json({ message: 'Primary contact first name and last name are required.' })
  const normalizedEmail = String(email).trim()
  if (!isGmailAddress(normalizedEmail)) return response.status(422).json({ message: 'Please use an email address ending in @gmail.com or @student.dmmmsu.edu.ph.' })
  if (!isStrongPassword(String(password))) {
    return response.status(422).json({ message: 'Password must be at least 8 characters and include uppercase, lowercase, a number, and a symbol.' })
  }
  // if (db.users.some((user) => user.email === normalizedEmail)) return response.status(409).json({ message: 'An account with this email already exists.' })
  const contactPersonName = [contactFirstName, contactMiddleName, contactLastName, contactSuffix].filter(Boolean).join(' ')
  const user = {
    id: nextId(db.users),
    name: String(name).trim(),
    contact_first_name: contactFirstName,
    contact_middle_name: contactMiddleName,
    contact_last_name: contactLastName,
    contact_suffix: contactSuffix,
    contact_person_name: contactPersonName,
    username: normalizedEmail.split('@')[0],
    email: normalizedEmail,
    password,
    role: 'employer',
    status: 'pending',
    contact_number: String(contact_number).trim(),
  }
  db.users.push(user)
  db.logs.push({ id: nextId(db.logs), type: 'employer_registration', action: 'Employer account submitted for PESO approval', description: name, created_at: new Date().toISOString() })
  notifyAdmins({
    sender: user,
    type: 'employer_registration',
    title: 'New Employer for Verification',
    message: `${name} has submitted an employer account that requires your review.`,
    relatedType: 'employer',
    relatedId: user.id,
    actionUrl: '/admin/settings',
  })
  saveDb()
  response.status(201).json({ user: { ...user, password: undefined } })
})
app.post('/api/applicant/register-account', (request, response) => {
  const { email, password } = request.body
  const firstName = String(request.body.first_name || '').trim()
  const middleName = String(request.body.middle_name || '').trim()
  const lastName = String(request.body.last_name || '').trim()
  const suffix = String(request.body.suffix || '').trim()
  if (!firstName || !lastName || !email || !password)
    return response.status(422).json({ message: 'First name, last name, email, and password are required.' })
  const normalizedEmail = String(email).trim()
  if (!isGmailAddress(normalizedEmail)) return response.status(422).json({ message: 'Please use an email address ending in @gmail.com or @student.dmmmsu.edu.ph.' })
  if (!isStrongPassword(String(password))) {
    return response.status(422).json({ message: 'Password must be at least 8 characters and include uppercase, lowercase, a number, and a symbol.' })
  }
  // if (db.users.some((user) => user.email === normalizedEmail)) return response.status(409).json({ message: 'An account with this email already exists.' })
  const name = [firstName, middleName, lastName, suffix].filter(Boolean).join(' ')
  const user = {
    id: nextId(db.users),
    name,
    first_name: firstName,
    middle_name: middleName,
    last_name: lastName,
    suffix,
    username: normalizedEmail.split('@')[0],
    email: normalizedEmail,
    password,
    role: 'applicant',
    contact_number: '',
  }
  db.users.push(user)
  db.jobseekers.push({
    id: nextId(db.jobseekers),
    name,
    first_name: firstName,
    middle_name: middleName,
    last_name: lastName,
    suffix,
    email: normalizedEmail,
    skills: [],
    education: '',
  })
  saveDb()
  response.status(201).json({ user: { ...user, password: undefined } })
})
const RESUME_SCAN_TTL_MS = 30 * 60 * 1000

function discardExpiredResumeScans() {
  const now = Date.now()
  for (const [scanId, scan] of pendingResumeScans) {
    if (scan.expiresAt <= now && !scan.confirming) pendingResumeScans.delete(scanId)
  }
}

function recordsAsText(records, fields) {
  return records
    .map((record) => fields.map((field) => record[field]).filter(Boolean).join(' - '))
    .filter(Boolean)
    .join('\n')
}

app.get('/api/applicant/resume-template', async (request, response) => {
  try {
    const noBorder = {
      top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
      insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    }

    const makeSectionHeader = (title) =>
      new Paragraph({
        spacing: { before: 240, after: 100 },
        border: {
          bottom: { color: '0B2545', space: 3, style: BorderStyle.SINGLE, size: 10 },
        },
        children: [
          new TextRun({
            text: title,
            bold: true,
            size: 21,
            color: '0B2545',
            font: 'Calibri',
            characterSpacing: 20,
          }),
        ],
      })

    const makeTwoColRow = (leftText, rightText, options = {}) =>
      new TableRow({
        children: [
          new TableCell({
            width: { size: options.leftWidth || 28, type: WidthType.PERCENTAGE },
            borders: noBorder,
            verticalAlign: VerticalAlign.TOP,
            margins: { top: 40, bottom: 40, left: 0, right: 120 },
            children: [
              new Paragraph({
                spacing: { after: 0 },
                children: [
                  new TextRun({
                    text: leftText,
                    bold: options.leftBold !== false,
                    size: 20,
                    color: options.leftColor || '334155',
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 100 - (options.leftWidth || 28), type: WidthType.PERCENTAGE },
            borders: noBorder,
            verticalAlign: VerticalAlign.TOP,
            margins: { top: 40, bottom: 40, left: 0, right: 0 },
            children: Array.isArray(rightText)
              ? rightText.map(
                  (line, idx) =>
                    new Paragraph({
                      spacing: { after: idx === rightText.length - 1 ? 0 : 40 },
                      children: [
                        new TextRun({
                          text: line.text,
                          bold: Boolean(line.bold),
                          italics: Boolean(line.italics),
                          size: 20,
                          color: line.color || '1E293B',
                          font: 'Calibri',
                        }),
                      ],
                    }),
                )
              : [
                  new Paragraph({
                    spacing: { after: 0 },
                    children: [
                      new TextRun({
                        text: rightText,
                        bold: Boolean(options.rightBold),
                        italics: Boolean(options.rightItalics),
                        size: 20,
                        color: '1E293B',
                        font: 'Calibri',
                      }),
                    ],
                  }),
                ],
          }),
        ],
      })

    const makeInvisibleTable = (rows) =>
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: noBorder,
        rows,
      })

    const doc = new Document({
      sections: [
        {
          properties: {
            page: {
              margin: { top: 650, right: 720, bottom: 650, left: 720 },
            },
          },
          children: [
            // Top subtle banner table
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: noBorder,
              rows: [
                new TableRow({
                  children: [
                    new TableCell({
                      borders: noBorder,
                      shading: { fill: 'F1F5F9', type: ShadingType.CLEAR, color: 'auto' },
                      margins: { top: 100, bottom: 100, left: 160, right: 160 },
                      children: [
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          spacing: { after: 20 },
                          children: [
                            new TextRun({
                              text: 'PUBLIC EMPLOYMENT SERVICE OFFICE (PESO) — AGOO, LA UNION',
                              bold: true,
                              size: 17,
                              color: '0B2545',
                              font: 'Calibri',
                              characterSpacing: 15,
                            }),
                          ],
                        }),
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          spacing: { after: 0 },
                          children: [
                            new TextRun({
                              text: 'PRESCRIBED APPLICANT RESUME FORMAT (EDITABLE TEMPLATE)',
                              size: 16,
                              color: '475569',
                              font: 'Calibri',
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),

            // Applicant Name Header
            new Paragraph({
              spacing: { before: 200, after: 40 },
              children: [
                new TextRun({
                  text: 'FIRST NAME M.I. LAST NAME',
                  bold: true,
                  size: 34,
                  color: '0B2545',
                  font: 'Calibri',
                }),
              ],
            }),
            new Paragraph({
              spacing: { after: 120 },
              children: [
                new TextRun({
                  text: 'Desired Position / Target Role  •  Agoo, La Union',
                  size: 20,
                  color: '475569',
                  font: 'Calibri',
                }),
              ],
            }),

            // 1. PERSONAL INFORMATION
            makeSectionHeader('PERSONAL INFORMATION'),
            makeInvisibleTable([
              makeTwoColRow('Complete Address', '[House No./Street, Barangay, Municipality/City, Province]', { leftWidth: 26 }),
              makeTwoColRow('Contact Number', '[09XX-XXX-XXXX]', { leftWidth: 26 }),
              makeTwoColRow('E-mail Address', '[your.email@gmail.com]', { leftWidth: 26 }),
            ]),

            // 2. CAREER OBJECTIVE
            makeSectionHeader('CAREER OBJECTIVE'),
            new Paragraph({
              spacing: { after: 80 },
              children: [
                new TextRun({
                  text: '[Write 2–3 concise sentences highlighting your target role, strongest skills, and value you bring to the organization.]',
                  size: 20,
                  color: '1E293B',
                  font: 'Calibri',
                }),
              ],
            }),

            // 3. EDUCATION
            makeSectionHeader('EDUCATION'),
            makeInvisibleTable([
              makeTwoColRow(
                '[Year Graduated]',
                [
                  { text: '[Degree / Course / Senior High Strand]', bold: true, color: '0B2545' },
                  { text: '[Name of University / College / School, Address]', color: '334155' },
                ],
                { leftWidth: 26 },
              ),
              makeTwoColRow(
                '[Year Graduated]',
                [
                  { text: '[Secondary / Vocational Qualification]', bold: true, color: '0B2545' },
                  { text: '[Name of High School / TESDA Center, Address]', color: '334155' },
                ],
                { leftWidth: 26 },
              ),
            ]),

            // 4. WORK EXPERIENCE
            makeSectionHeader('WORK EXPERIENCE'),
            makeInvisibleTable([
              makeTwoColRow(
                '[Month Year – Present]',
                [
                  { text: '[Job Title / Position]', bold: true, color: '0B2545' },
                  { text: '[Company / Employer Name — Municipality/City]', italics: true, color: '475569' },
                  { text: '• [Key responsibility, system/tool operated, or measurable achievement]' },
                  { text: '• [Additional accomplishment or customer/team impact]' },
                ],
                { leftWidth: 26 },
              ),
              makeTwoColRow(
                '[Month Year – Month Year]',
                [
                  { text: '[Previous Job Title / OJT / Internship]', bold: true, color: '0B2545' },
                  { text: '[Company / Agency Name — Municipality/City]', italics: true, color: '475569' },
                  { text: '• [Primary duty or project completed during tenure]' },
                ],
                { leftWidth: 26 },
              ),
            ]),

            // 5. SKILLS
            makeSectionHeader('SKILLS'),
            makeInvisibleTable([
              makeTwoColRow('Technical Skills', '[Skill 1], [Skill 2], [Skill 3], [Microsoft Office / Tools]', { leftWidth: 26 }),
              makeTwoColRow('Core Competencies', '[Communication], [Time Management], [Customer Service], [Teamwork]', { leftWidth: 26 }),
            ]),

            // 6. TRAININGS AND CERTIFICATIONS
            makeSectionHeader('TRAININGS AND CERTIFICATIONS'),
            makeInvisibleTable([
              makeTwoColRow(
                '[Month Year]',
                [
                  { text: '[Training / Seminar / TESDA National Certificate Title]', bold: true, color: '0B2545' },
                  { text: '[Issuing Organization / Training Provider]', color: '334155' },
                ],
                { leftWidth: 26 },
              ),
            ]),

            // 7. PROJECTS OR OTHER QUALIFICATIONS
            makeSectionHeader('PROJECTS OR OTHER QUALIFICATIONS'),
            makeInvisibleTable([
              makeTwoColRow(
                'Capstone / Project',
                '[Optional: Project title, role, and brief summary of outcome]',
                { leftWidth: 26 },
              ),
              makeTwoColRow(
                'Additional Info',
                '[Optional: Civil Service Eligibility, PRC License, Driver’s License, or Languages Spoken]',
                { leftWidth: 26 },
              ),
            ]),
          ],
        },
      ],
    })

    const buffer = await Packer.toBuffer(doc)
    response.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    )
    response.setHeader(
      'Content-Disposition',
      'attachment; filename="PESO-Agoo-Prescribed-Resume-Format.docx"',
    )
    response.send(buffer)
  } catch (error) {
    response.status(500).json({ error: error.message || 'Unable to generate resume template.' })
  }
})

app.post('/api/applicant/resume/scan', applicantOnly, handleApplicantResumeUpload, async (request, response) => {
  if (!request.file) return response.status(422).json({ message: 'Select a PDF, DOCX, DOC, JPG, or PNG resume.' })

  const { path: uploadedPath, originalname } = request.file
  try {
    const extracted = await extractTextFromResumeFile(uploadedPath, originalname)
    const rawText = extracted.rawText
    const cleanedText = cleanResumeText(rawText)
    if (!cleanedText) {
      return response.status(422).json({
        message: 'No readable text was found. Use a text-based PDF/DOCX or a clear, upright JPG/PNG image.',
      })
    }

    discardExpiredResumeScans()
    const scanId = crypto.randomBytes(24).toString('hex')
    pendingResumeScans.set(scanId, {
      ownerEmail: String(request.applicantUser.email || '').trim().toLowerCase(),
      filename: originalname,
      method: extracted.method,
      rawText,
      cleanedText,
      expiresAt: Date.now() + RESUME_SCAN_TTL_MS,
      confirming: false,
    })

    const formatCheck = validatePrescribedResumeFormat(cleanedText); const extractedProfile = extractStructuredProfile(cleanedText); const extractedSkills = getProfileSkills(extractedProfile); const extractedEducation = recordsAsText(extractedProfile.education, ['degreeOrCourse','school','educationalLevel','yearOrDate','details']); const extractedExperience = recordsAsText(extractedProfile.workExperience, ['position','company','duration','jobDescription']); const extractedCertifications = extractedProfile.trainingsAndCertifications.map((i) => i.certification || i.trainingName || i.details).filter(Boolean); const extractedProjects = extractedProfile.projectsOrOtherQualifications.map((i) => [i.projectName, i.projectDescription].filter(Boolean).join(' - ')).filter(Boolean); const extractedQualifications = extractedProfile.projectsOrOtherQualifications.map((i) => i.relevantQualifications).filter(Boolean).join('\n'); const semanticDoc = { title: extractedProfile.workExperience[0]?.position || extractedProfile.education[0]?.degreeOrCourse || '', description: [extractedProfile.careerObjective, cleanedText].filter(Boolean).join('\n'), skills: extractedSkills, education: extractedEducation, experience: extractedExperience, certifications: extractedCertifications, projects: extractedProjects, qualifications: extractedQualifications }; const activeJobs = db.jobs.filter((j) => j.status === 'approved' && j.active !== false); const matchResults = rankJobsForApplicant(semanticDoc, activeJobs, { threshold: 0 }); const js = getOrCreateJobseeker(request.applicantUser); if (extractedSkills.length) js.skills = extractedSkills; if (extractedEducation) js.education = extractedEducation; if (extractedExperience) js.experience = extractedExperience; if (extractedCertifications.length) js.certifications = extractedCertifications; if (extractedProjects.length) js.projects = extractedProjects; if (extractedQualifications) js.qualifications = extractedQualifications; if (semanticDoc.description) js.description = semanticDoc.description; if (extractedProfile.education[0]?.degreeOrCourse) js.course_or_major = extractedProfile.education[0].degreeOrCourse; saveDb(); response.json({ scanId, method: extracted.method, rawText, cleanedText, formatCheck, profile: extractedProfile, matchResults, rankingSpeedMs: matchResults[0]?.rankingSpeedMs ?? 0 });
  } catch (error) {
    if ((error?.name === 'ResumeProcessingError' || typeof error?.statusCode === 'number')) {
      return response.status(error.statusCode).json({ message: error.message })
    }
    console.error('Resume scanning failed:', error)
    response.status(500).json({
      message: 'Unable to scan this resume. Try a readable PDF, DOCX, DOC, or a clear JPG/PNG image.',
    })
  } finally {
    try {
      await fs.promises.unlink(uploadedPath)
    } catch (error) {
      if (error.code !== 'ENOENT') console.error('Unable to remove the temporary resume upload:', error)
    }
  }
})

app.post('/api/applicant/resume/confirm', applicantOnly, async (request, response) => {
  const scanId = String(request.body?.scanId || '')
  const pending = pendingResumeScans.get(scanId)
  if (!pending) {
    return response.status(410).json({ message: 'This resume review expired or was already confirmed. Scan the file again.' })
  }
  if (pending.ownerEmail !== String(request.applicantUser.email || '').trim().toLowerCase()) {
    return response.status(404).json({ message: 'Resume review not found.' })
  }
  if (pending.expiresAt <= Date.now()) {
    pendingResumeScans.delete(scanId)
    return response.status(410).json({ message: 'This resume review expired. Scan the file again.' })
  }
  if (pending.confirming) {
    return response.status(409).json({ message: 'This profile is already being saved.' })
  }

  pending.confirming = true
  try {
    const profile = normalizeConfirmedProfile(request.body?.profile)
    await saveConfirmedResumeToSupabase({
      user: request.applicantUser,
      scanId,
      filename: pending.filename,
      rawText: pending.rawText,
      cleanedText: pending.cleanedText,
      method: pending.method,
      profile,
    })

    const user = request.applicantUser
    const personal = profile.personalInformation
    const skills = getProfileSkills(profile)
    const educationText = recordsAsText(profile.education, [
      'degreeOrCourse',
      'school',
      'educationalLevel',
      'yearOrDate',
      'details',
    ])
    const experienceText = recordsAsText(profile.workExperience, [
      'position',
      'company',
      'duration',
      'jobDescription',
    ])
    const certifications = profile.trainingsAndCertifications
      .map((item) => item.certification || item.trainingName || item.details)
      .filter(Boolean)
    const projects = profile.projectsOrOtherQualifications
      .map((item) => [item.projectName, item.projectDescription].filter(Boolean).join(' - '))
      .filter(Boolean)
    const qualifications = profile.projectsOrOtherQualifications
      .map((item) => item.relevantQualifications)
      .filter(Boolean)
      .join('\n')

    const jobseeker = getOrCreateJobseeker(user)
    Object.assign(jobseeker, {
      name: personal.fullName || jobseeker.name || user.name,
      skills,
      education: educationText,
      experience: experienceText,
      certifications,
      projects,
      qualifications,
      course_or_major: profile.education[0]?.degreeOrCourse || '',
      description: [profile.careerObjective, pending.cleanedText].filter(Boolean).join('\n'),
      contact_number: personal.contactNumber,
      address: personal.address,
      resume_profile: profile,
    })

    const applicant = db.applicants.find((item) =>
      String(item.email || '').trim().toLowerCase() === String(user.email || '').trim().toLowerCase()
    )
    if (applicant) {
      applicant.full_name = personal.fullName || applicant.full_name || user.name
      applicant.contact_number = personal.contactNumber || applicant.contact_number || ''
      applicant.address = personal.address || applicant.address || ''
      applicant.education = educationText
      applicant.educational_attainment = educationText
      applicant.course_or_major = profile.education[0]?.degreeOrCourse || ''
      applicant.skills = skills
      applicant.experience = experienceText
      applicant.certifications = certifications
      applicant.projects = projects
      applicant.qualifications = qualifications
      applicant.description = profile.careerObjective
      applicant.resume_profile = profile
      applicant.raw_data = {
        ...(applicant.raw_data || {}),
        certifications,
        projects,
        qualifications,
        resume_profile: profile,
      }
    }

    const resume = {
      id: nextId(db.resumes),
      scan_id: scanId,
      jobseeker_id: jobseeker.id,
      filename: pending.filename,
      parsed_at: new Date().toISOString(),
      confirmed_at: new Date().toISOString(),
      extraction_method: pending.method,
      extracted_skills: skills,
      extracted_education: educationText,
      extracted_experience: experienceText,
      structured_profile: profile,
      raw_text: pending.rawText,
      cleaned_text: pending.cleanedText,
      confirmed: true,
    }
    db.resumes.push(resume)
    saveDb()
    pendingResumeScans.delete(scanId)

    response.json({
      resume,
      profile: {
        name: jobseeker.name,
        email: user.email,
        contact_number: jobseeker.contact_number,
        education: educationText,
        course_or_major: profile.education[0]?.degreeOrCourse || '',
        skills,
        resumeStatus: 'Profile confirmed',
        resumeFilename: pending.filename,
        resumeProfile: profile,
      },
    })
  } catch (error) {
    pending.confirming = false
    console.error('Unable to save the confirmed resume profile:', error)
    response.status(supabaseEnabled ? 503 : 500).json({
      message: error?.message || (supabaseEnabled
        ? 'Unable to save the confirmed profile to Supabase. Check the server database schema and write permissions, then try again.'
        : 'Unable to save the confirmed profile. Please try again.'),
    })
  }
})

app.delete('/api/applicant/resume', applicantOnly, (req, res) => { const u=req.applicantUser,em=String(u.email||'').trim().toLowerCase(),js=getOrCreateJobseeker(u),ids=new Set([js.id,u.id].filter(v=>v!=null).map(Number)); db.resumes=db.resumes.filter(i=>!ids.has(Number(i.jobseeker_id))); for(const [k,v] of pendingResumeScans.entries()) if(v.ownerEmail===em) pendingResumeScans.delete(k); Object.assign(js,{skills:[],education:'',experience:'',certifications:[],projects:[],qualifications:'',course_or_major:'',description:'',resume_profile:null}); const app=db.applicants.find(i=>(em&&String(i.email||'').trim().toLowerCase()===em)||Number(i.id)===Number(u.id)); if(app){Object.assign(app,{skills:[],education:'',educational_attainment:'',course_or_major:'',experience:'',certifications:[],projects:[],qualifications:'',description:'',resume_profile:null});if(app.raw_data&&typeof app.raw_data==='object'){const{resume_profile,certifications,projects,qualifications,...rest}=app.raw_data;app.raw_data=rest;}} saveDb(); res.json({success:true,profile:{name:js.name,email:u.email,contact_number:js.contact_number||'',education:'',educational_attainment:'',course_or_major:'',skills:[],resumeStatus:'Add a resume to improve your matches.',resumeFilename:'',resumeProfile:null}}); });
app.put('/api/applicant/profile', applicantOnly, (req, res) => { const u=req.applicantUser,b=req.body||{},em=String(u.email||'').trim().toLowerCase(),js=getOrCreateJobseeker(u); const norm=v=>Array.isArray(v)?v.map(x=>String(x).trim()).filter(Boolean):typeof v==='string'?v.split(',').map(x=>x.trim()).filter(Boolean):undefined; const up={...b}; if(b.skills!==undefined) up.skills=norm(b.skills)||[]; if(b.certifications!==undefined) up.certifications=norm(b.certifications)||[]; if(b.projects!==undefined) up.projects=norm(b.projects)||[]; delete up.id; delete up.email; Object.assign(js,up); if(up.name) u.name=up.name; const ap=db.applicants.find(i=>(em&&String(i.email||'').trim().toLowerCase()===em)||Number(i.id)===Number(u.id)); if(ap) Object.assign(ap,up); saveDb(); res.json({success:true,profile:{...js,email:u.email}}); });

app.put('/api/applicant/settings', applicantOnly, (req, res) => {
  const u = req.applicantUser, b = req.body || {}, em = String(u.email || '').trim().toLowerCase(), js = getOrCreateJobseeker(u);
  const nextSettings = { ...(js.settings || {}), ...b };
  js.settings = nextSettings;
  if (b.preferredLocation && b.preferredLocation !== 'all') js.preferred_work_location = b.preferredLocation;
  if (b.defaultEmploymentType && b.defaultEmploymentType !== 'all') js.employment_preference = b.defaultEmploymentType;
  const ap = db.applicants.find(i => (em && String(i.email || '').trim().toLowerCase() === em) || Number(i.id) === Number(u.id));
  if (ap) { ap.settings = nextSettings; if (js.preferred_work_location) ap.preferred_work_location = js.preferred_work_location; if (js.employment_preference) ap.employment_preference = js.employment_preference; }
  saveDb();
  res.json({ success: true, settings: nextSettings, profile: { ...js, email: u.email } });
});
app.post('/api/applicant/password', applicantOnly, (req, res) => {
  const u = req.applicantUser, { currentPassword, newPassword, confirmPassword } = req.body || {};
  if (!currentPassword || !verifyPassword(currentPassword, u.password)) return res.status(422).json({ message: 'Current password is incorrect.' });
  if (!newPassword || String(newPassword).length < 8) return res.status(422).json({ message: 'New password must be at least 8 characters.' });
  if (String(newPassword) !== String(confirmPassword)) return res.status(422).json({ message: 'New passwords do not match.' });
  const hp = hashPassword(String(newPassword)); u.password = hp;
  const dbUser = db.users.find(x => Number(x.id) === Number(u.id));
  if (dbUser) { dbUser.password = hp; upsertUsersToSupabase(dbUser).catch(()=>{}); } saveSessions();
  saveDb();
  res.json({ success: true, message: 'Password updated successfully.' });
});app.post('/api/applicant/profile/photo', applicantOnly, (request, response) => {
  applicantPhotoUpload.single('photo')(request, response, (error) => {
    if (error) {
      const isTooLarge = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE';
      return response.status(isTooLarge ? 413 : 422).json({
        message: isTooLarge ? 'Profile photo must be 5 MB or smaller.' : 'Please upload a valid JPG, PNG, or WebP image.',
      });
    }
    if (!request.file) return response.status(422).json({ message: 'Select a JPG, PNG, or WebP image to upload.' });
    const user = request.applicantUser;
    const userEmail = String(user.email || '').trim().toLowerCase();
    const jobseeker = getOrCreateJobseeker(user);
    const applicant = db.applicants.find((item) => (userEmail && String(item.email || '').trim().toLowerCase() === userEmail) || Number(item.id) === Number(user.id));
    const photoUrl = `/uploads/applicant-photos/${encodeURIComponent(request.file.filename)}`;
    const photoMeta = { original_name: request.file.originalname, mime_type: request.file.mimetype, size: request.file.size, path: photoUrl };
    jobseeker.photo_url = photoUrl;
    jobseeker.photo = photoMeta;
    if (applicant) { applicant.photo_url = photoUrl; applicant.photo = photoMeta; }
    saveDb();
    response.json({ photo_url: photoUrl, profile: { ...(applicant || {}), ...jobseeker, photo_url: photoUrl } });
  });
});

app.delete('/api/applicant/profile/photo', applicantOnly, (request, response) => {
  const user = request.applicantUser;
  const userEmail = String(user.email || '').trim().toLowerCase();
  const jobseeker = getOrCreateJobseeker(user);
  const applicant = db.applicants.find((item) => (userEmail && String(item.email || '').trim().toLowerCase() === userEmail) || Number(item.id) === Number(user.id));
  jobseeker.photo_url = '';
  jobseeker.photo = null;
  if (applicant) { applicant.photo_url = ''; applicant.photo = null; }
  saveDb();
  response.json({ photo_url: '', profile: { ...(applicant || {}), ...jobseeker, photo_url: '' } });
});

app.post('/api/applicant/capstone', applicantOnly, (request, response) => {
  const jobseeker = getOrCreateJobseeker(request.applicantUser)
  const capstone = {
    id: nextId(db.capstone_profiles),
    jobseeker_id: jobseeker.id,
    title: request.body.title || '',
    tools: request.body.tools || '',
    output: request.body.output || '',
    created_at: new Date().toISOString(),
  }
  db.capstone_profiles.push(capstone)
  saveDb()
  response.status(201).json({ capstone })
})
app.post('/api/applicant/applications', (request, response) => {
  const job = db.jobs.find((item) => item.id === Number(request.body.job_id))
  if (!job) return response.status(404).json({ message: 'Job not found' })
  const session = request.headers.cookie?.match(/peso_session=([^;]+)/)?.[1]
  const user = sessions.get(session)
  if (!user || user.role !== 'applicant') return response.status(401).json({ message: 'Applicant login required' })
  const applicant = getOrCreateApplicantForUser(user, request.body)
  const dup = db.applications.find(x => Number(x.applicant_id) === Number(applicant?.id) ? Number(x.job_id) === Number(job.id) : false);
  if (dup) return response.status(409).json({ message: 'You have already submitted an application for this job.', application: dup });
  job.applicants = (Number(job.applicants) ? Number(job.applicants) : 0) + 1;
  const nextAppId = nextId(db.applications)
  const application = {
    id: nextAppId,
    applicant_id: applicant?.id || 1,
    program_id: 2,
    application_number: `APP-2026-${String(nextAppId).padStart(4, '0')}`,
    job_id: job.id,
    job_title: job.title,
    employer: job.employer,
    purpose_or_position: job.title,
    place_or_agency: job.employer,
    status: 'Submitted',
    submission_date: new Date().toISOString().slice(0, 10),
    time_in: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    remarks: '',
    note: 'PESO has received your application.',
    submitted_at: new Date().toISOString(),
    cover_note: request.body.cover_note || '',
  }
  db.applications.push(application)
  notifyEmployerByEmail({
    sender: user,
    employerEmail: job.employer_email,
    type: 'application_received',
    title: 'Application Received',
    message: `A new application for ${job.title} has been submitted and is awaiting your review.`,
    relatedType: 'application',
    relatedId: application.id,
    actionUrl: '/employer/candidates',
  })
  notifyAdmins({
    sender: user,
    type: 'application_submitted',
    title: 'New Applicant Application',
    message: `A new application has been submitted for ${job.title} and requires review.`,
    relatedType: 'application',
    relatedId: application.id,
    actionUrl: '/admin/applicants',
  })
  saveDb()
  response.status(201).json({ application })
})
app.post('/api/applicant/program-applications', applicantOnly, applicantPhotoUpload.single('photo'), (request, response) => {
  const programCode = String(request.body.program_code || '').trim().toUpperCase()
  const program = db.programs.find((item) => item.code === programCode)
  if (!program || !['GIP', 'SPES', 'JOB'].includes(programCode)) {
    return response.status(422).json({ message: 'Choose the GIP, SPES, or Job Seeker program.' })
  }
  const jobId = programCode === 'JOB' && request.body.job_id ? Number(request.body.job_id) : null
  const requestedJobTitle = String(request.body.vacancy_title || '').trim().toLowerCase()
  const requestedEmployer = String(request.body.vacancy_employer || '').trim().toLowerCase()
  const job = jobId
    ? db.jobs.find((item) =>
        Number(item.id) === jobId &&
        item.status === 'approved' &&
        item.active !== false &&
        (!requestedJobTitle || String(item.title || '').trim().toLowerCase() === requestedJobTitle) &&
        (!requestedEmployer || String(item.employer || '').trim().toLowerCase() === requestedEmployer)
      )
    : null
  if (jobId && !job) return response.status(404).json({ message: 'The selected vacancy is no longer available.' })
  const applicant = getOrCreateApplicantForUser(request.applicantUser, request.body)
  if (request.file) {
    applicant.photo = {
      filename: request.file.filename,
      original_name: request.file.originalname,
      mime_type: request.file.mimetype,
      size: request.file.size,
      path: `/uploads/applicant-photos/${encodeURIComponent(request.file.filename)}`,
    }
    applicant.raw_data = {
      ...(applicant.raw_data || {}),
      photo_original_name: request.file.originalname,
    }
  }
  const applicationId = nextId(db.applications)
  const application = {
    id: applicationId,
    applicant_id: applicant.id,
    program_id: program.id,
    application_number: `APP-2026-${String(applicationId).padStart(4, '0')}`,
    ...(job ? {
      job_id: job.id,
      job_title: job.title,
      employer: job.employer,
    } : {}),
    purpose_or_position: job?.title || request.body.purpose_or_position || request.body.preferred_occupation?.[0] || program.name,
    place_or_agency: job?.employer || request.body.place_or_agency || request.body.preferred_work_location?.[0] || 'PESO Agoo',
    status: job ? 'Submitted' : 'Pending',
    submission_date: new Date().toISOString().slice(0, 10),
    time_in: '',
    remarks: '',
    note: 'PESO has received your application.',
    submitted_at: new Date().toISOString(),
  }

  db.applications.push(application)
  if (job) {
    notifyEmployerByEmail({
      sender: request.applicantUser,
      employerEmail: job.employer_email,
      type: 'application_received',
      title: 'Application Received',
      message: `A new application for ${job.title} has been submitted and is awaiting your review.`,
      relatedType: 'application',
      relatedId: application.id,
      actionUrl: '/employer/candidates',
    })
  }
  notifyAdmins({
    sender: request.applicantUser,
    type: 'program_application_submitted',
    title: `New ${programCode} Application`,
    message: `A new ${program.name} application has been submitted and requires review.`,
    relatedType: 'application',
    relatedId: application.id,
    actionUrl: programCode === 'GIP' ? '/admin/gip' : programCode === 'SPES' ? '/admin/spes' : '/admin/job',
  })
  saveDb()
  response.status(201).json({ application })
})
const handleResubmitApplication = (request, response) => {
  const appId = Number(request.params.id)
  const application = db.applications.find((item) => Number(item.id) === appId)
  if (!application) return response.status(404).json({ message: 'Application not found.' })
  const applicant = getOrCreateApplicantForUser(request.applicantUser, request.body)
  if (Number(application.applicant_id) !== Number(applicant.id)) return response.status(403).json({ message: 'Unauthorized.' })
  const now = new Date().toISOString()
  application.status = 'Under Review'
  application.remarks = ''
  application.note = 'Applicant revised and resubmitted Official NSRP Form 1 for PESO Review.'
  if (application.peso_assessment) application.peso_assessment = { ...application.peso_assessment, decision: 'Under Review', resubmitted_at: now }
  application.resubmitted_at = now
  application.updated_at = now
  application.raw_data = { ...(applicant.raw_data || {}), ...(request.body || {}) }
  notifyAdmins({ sender: request.applicantUser, type: 'application_resubmitted', title: 'Revised Application Resubmitted', message: 'Application #' + application.application_number + ' has been revised and resubmitted for review.', relatedType: 'application', relatedId: application.id, actionUrl: '/admin/job' })
  saveDb()
  response.json({ application: enrichApplication(application) })
}
app.put('/api/applicant/applications/:id/resubmit', applicantOnly, handleResubmitApplication)
app.post('/api/applicant/applications/:id/resubmit', applicantOnly, handleResubmitApplication)
app.post('/api/applicant/jobs/:id/report', (request, response) => {
  const job = db.jobs.find((item) => item.id === Number(request.params.id))
  if (!job) return response.status(404).json({ message: 'Job not found' })
  db.logs.push({ id: nextId(db.logs), type: 'job_report', job_id: job.id, reason: request.body.reason || 'Applicant report', created_at: new Date().toISOString() })
  saveDb()
  response.status(201).json({ ok: true })
})
// Defensive Programming: normalizes optional and repeated form values before storing applicant records.
app.post('/applicant/register', upload.single('resume'), (request, response) => {
  const body = request.body
  const applicant = {
    id: nextId(db.applicants),
    applicant_code: `AG-2026-${String(nextId(db.applicants)).padStart(4, '0')}`,
    first_name: body.first_name || '',
    last_name: body.last_name || '',
    full_name: `${body.first_name || ''} ${body.last_name || ''}`.trim(),
    gender: body.gender || '',
    civil_status: body.civil_status || '',
    contact_number: body.contact_number || '',
    email: body.email || '',
    present_barangay_name: body.present_barangay || '',
    address: body.present_street || '',
    education: values(body, 'education_level[]').join(', '),
    resume: request.file
      ? {
          filename: request.file.filename,
          original_name: request.file.originalname,
          mime_type: request.file.mimetype,
          size: request.file.size,
        }
      : null,
    raw_data: body,
  }
  db.applicants.push(applicant)
  const application = {
    id: nextId(db.applications),
    applicant_id: applicant.id,
    program_id: Number(body.program_id),
    application_number: `APP-2026-${String(nextId(db.applications)).padStart(4, '0')}`,
    purpose_or_position: body.purpose_or_position || '',
    place_or_agency: body.place_or_agency || '',
    status: 'Pending',
    submission_date: new Date().toISOString().slice(0, 10),
    time_in: '',
    remarks: '',
  }
  db.applications.push(application)
  saveDb()
  response
    .status(201)
    .json({ ...enrichApplication(application), reference: application.application_number })
})

app.use('/api/admin', adminOnly)
registerHelpdeskRoutes(app, { dataDir, applicantOnly, getApplicantPhoto: (email) => { const e = String(email || "").trim().toLowerCase(); if (!e) return ""; const js = (db.jobseekers || []).find(x => String(x.email || "").trim().toLowerCase() === e); if (js && js.photo_url) return js.photo_url; const u = (db.users || []).find(x => String(x.email || "").trim().toLowerCase() === e); return (u && (u.photo_url || u.photo?.path)) || ""; } })

app.get('/api/admin/dashboard', (request, response) => {
  const applications = db.applications.map(enrichApplication)
  response.json({
    metrics: {
      totalApplicants: db.applicants.length,
      gip: applications.filter((item) => item.program?.code === 'GIP').length,
      job: applications.filter((item) => item.program?.code === 'JOB').length,
      spes: applications.filter((item) => item.program?.code === 'SPES').length,
    },
    monthlyApplicants: (() => { const y = new Date().getFullYear(); const c = Array(12).fill(0); applications.forEach((item) => { if (!item.submission_date) return; const d = new Date(item.submission_date); if (!Number.isNaN(d.getTime()) && d.getFullYear() === y) c[d.getMonth()] += 1; }); return c; })(),
    recentApplications: applications.slice(-5).reverse(),
    recentActivity: db.logs.slice(-10).reverse(),
  })
})
app.get('/api/admin/applicants', (request, response) => {
  const search = String(request.query.search || '').toLowerCase()
  const programFilter = String(request.query.program || '').trim().toUpperCase()
  const educationFilter = normalizeFilter(request.query.education)
  const data = db.applicants
    .filter((item) => {
      const applicant = enrichApplicant(item)
      const matchesSearch =
        !search ||
        `${item.full_name} ${item.applicant_code} ${item.email} ${item.contact_number}`
          .toLowerCase()
          .includes(search)
      const matchesProgram =
        !programFilter ||
        (applicant.applications || []).some((application) => {
          const program = application.program?.code || findProgram(application.program_id)?.code || ''
          return program.toUpperCase() === programFilter
        })
      const matchesEducation =
        !educationFilter ||
        [item.education, applicant.educational_attainment, applicant.course_or_major]
          .filter(Boolean)
          .some((value) => normalizeFilter(value).includes(educationFilter))
      return matchesSearch && matchesProgram && matchesEducation
    })
    .map(enrichApplicant)
  response.json({ data, total: data.length })
})
app.get('/api/admin/applicants/:id', (request, response) => {
  const applicant = findApplicant(request.params.id)
  if (!applicant) return response.sendStatus(404)
  response.json(enrichApplicant(applicant))
})
app.put('/api/admin/applicants/:id', (request, response) => {
  const applicant = findApplicant(request.params.id)
  if (!applicant) return response.sendStatus(404)
  const prevStatus = applicant.status || 'Pending'
  Object.assign(applicant, request.body)
  if (request.body.status && request.body.status !== prevStatus) {
    createNotificationRecord({
      recipient: { id: applicant.user_id || applicant.id, role: 'applicant', email: applicant.email || '' },
      sender: { role: 'admin', name: 'PESO Admin' },
      type: 'status_update',
      title: 'Application Status Updated',
      message: 'Your applicant status has been updated to ' + request.body.status + '.',
      relatedType: 'applicant',
      relatedId: applicant.id,
      actionUrl: '/applicant/dashboard',
    })
  }
  if (request.body.first_name || request.body.last_name)
    applicant.full_name = `${applicant.first_name || ''} ${applicant.last_name || ''}`.trim()
  saveDb()
  response.json(enrichApplicant(applicant))
})
app.delete('/api/admin/applicants/:id', (request, response) => {
  const id = Number(request.params.id)
  const applicant = db.applicants.find((item) => item.id === id)
  const email = applicant?.email ? String(applicant.email).trim().toLowerCase() : null

  // Cascade delete all associated data
  db.applicants = db.applicants.filter((item) => item.id !== id)
  db.applications = db.applications.filter((item) => item.applicant_id !== id)

  if (email) {
    db.users = db.users.filter((user) => String(user.email).trim().toLowerCase() !== email || user.role !== 'applicant')
    db.jobseekers = db.jobseekers.filter((js) => String(js.email).trim().toLowerCase() !== email)
  }

  saveDb()
  response.json({ ok: true })
})
app.get('/api/admin/programs/:code/applications', (request, response) => {
  const program = db.programs.find((item) => item.code === request.params.code)
  const applications = filterApplications({ ...request.query, code: request.params.code }).map(
    enrichApplication,
  )
  response.json({ program, total: applications.length, applications: { data: applications } })
})
app.get('/api/admin/applications/:id', (request, response) => {
  const application = db.applications.find((item) => item.id === Number(request.params.id))
  if (!application) return response.sendStatus(404)
  response.json(enrichApplication(application))
})
app.put('/api/admin/applications/:id', (request, response) => {
  const application = db.applications.find((item) => item.id === Number(request.params.id))
  if (!application) return response.sendStatus(404)
  Object.assign(application, request.body)
  saveDb()
  response.json(enrichApplication(application))
})
app.patch('/api/admin/applications/:id/status', (request, response) => {
  const application = db.applications.find((item) => item.id === Number(request.params.id))
  if (!application) return response.sendStatus(404)
  const oldStatus = application.status
  application.status = request.body.status
  const applicantUser = db.users.find((user) => user.role === 'applicant' && Number(user.id) === Number(application.applicant_id))
  if (applicantUser) {
    notifyApplicants({
      sender: getSessionUser(request),
      applicantId: application.applicant_id,
      type: 'application_status_updated',
      title: 'Application Status Updated',
      message: `Your application for ${application.purpose_or_position || 'this role'} has been updated from ${oldStatus || 'Pending'} to ${application.status}.`,
      relatedType: 'application',
      relatedId: application.id,
      actionUrl: '/applicant/applications',
    })
  }
  saveDb()
  response.json(enrichApplication(application))
})
app.delete('/api/admin/applications/:id', (request, response) => {
  const id = Number(request.params.id)
  db.applications = db.applications.filter((item) => item.id !== id)
  saveDb()
  response.json({ ok: true })
})
app.get('/api/admin/reports', (request, response) => {
  const applications = filterApplications(request.query).map(enrichApplication)
  response.json({
    dateFrom: request.query.date_from || '',
    dateTo: request.query.date_to || '',
    metrics: {
      total: applications.length,
      gip: applications.filter((item) => item.program?.code === 'GIP').length,
      job: applications.filter((item) => item.program?.code === 'JOB').length,
      spes: applications.filter((item) => item.program?.code === 'SPES').length,
    },
    applications,
    programs: db.programs,
  })
})

app.get('/api/public/peso-profile',(req,res)=>{const o=db.settings?db.settings.office||{}:{};return res.json({name:o.name?''+o.name:'PESO Agoo',address:o.address?''+o.address:'Municipal Hall Compound, Agoo, La Union',email:o.email?''+o.email:'',phone:o.phone?''+o.phone:'',hours:o.hours?''+o.hours:'Monday to Friday, 8:00 AM - 5:00 PM'});});
app.patch('/api/admin/settings/general', (request, response) => {
  if (!db.settings) db.settings = {}
  const { office } = request.body || {}
  if (office && typeof office === 'object') {
    db.settings.office = { ...(db.settings.office || {}), ...office }
  }
  if (typeof saveDb === 'function') saveDb()
  return response.json({ ok: true, settings: db.settings })
})
app.get('/api/admin/settings', (request, response) =>
  response.json({
    programs: db.programs,
    users: db.users.map((user) => {
      const safeUser = { ...user }
      delete safeUser.password
      return safeUser
    }),
    logs: db.logs,
    settings: db.settings || {},
  }),
)
app.patch('/api/admin/employers/:id/approve', async (request, response) => {
  const employer = db.users.find((user) => String(user.id) === String(request.params.id) && user.role === 'employer')
  if (!employer) return response.status(404).json({ message: 'Employer account not found' })
  employer.status = 'approved'
  if (typeof upsertUsersToSupabase === 'function') upsertUsersToSupabase(employer)
  db.logs.push({ id: nextId(db.logs), type: 'employer_approval', action: 'Employer account approved', description: employer.name, created_at: new Date().toISOString() })
  notifyUsers({
    recipients: [employer],
    sender: getSessionUser(request),
    type: 'employer_approved',
    title: 'Employer Account Approved',
    message: 'Your employer account has been approved. You may now post job vacancies.',
    relatedType: 'employer',
    relatedId: employer.id,
    actionUrl: '/employer/dashboard',
  })
  saveDb()

  let emailSent = false
  try {
    const tr = getRegMailer()
    if (tr && employer.email) {
      await tr.sendMail({
        from: process.env.GMAIL_USER,
        to: employer.email,
        subject: 'PESO Agoo - Employer Account Approved',
        text: `Hello ${employer.company || employer.name || 'Employer'},\n\nGreat news! Your employer account registration with PESO Agoo has been approved.\n\nYou can now log in to your employer dashboard and post job vacancies.\n\nThank you,\nPESO Agoo`,
      })
      emailSent = true
    }
  } catch (err) {
    console.error('Failed to send approval email:', err)
  }

  response.json({ user: { ...employer, password: undefined }, emailSent })
})
app.patch('/api/admin/employers/:id/reject', async (request, response) => {
  const employer = db.users.find((user) => String(user.id) === String(request.params.id) && user.role === 'employer')
  if (!employer) return response.status(404).json({ message: 'Employer account not found' })
  employer.status = 'rejected'
  if (typeof upsertUsersToSupabase === 'function') upsertUsersToSupabase(employer)
  notifyUsers({
    recipients: [employer],
    sender: getSessionUser(request),
    type: 'employer_rejected',
    title: 'Employer Account Update',
    message: 'Your employer account has not been approved. Please review the account status and details.',
    relatedType: 'employer',
    relatedId: employer.id,
    actionUrl: '/employer/verification',
  })
  saveDb()

  let emailSent = false
  try {
    const tr = getRegMailer()
    if (tr && employer.email) {
      await tr.sendMail({
        from: process.env.GMAIL_USER,
        to: employer.email,
        subject: 'PESO Agoo - Employer Account Update',
        text: `Hello ${employer.company || employer.name || 'Employer'},\n\nTeam PESO Agoo has reviewed your employer account registration and it has not been approved at this time.\n\nPlease review your account status and submitted details, or contact PESO Agoo for assistance.\n\nThank you,\nPESO Agoo`,
      })
      emailSent = true
    }
  } catch (err) {
    console.error('Failed to send rejection email:', err)
  }

  response.json({ user: { ...employer, password: undefined }, emailSent })
})
app.patch('/api/admin/employers/:id/suspend', async (request, response) => {
  const employer = db.users.find((user) => String(user.id) === String(request.params.id) && user.role === 'employer')
  if (!employer) return response.status(404).json({ message: 'Employer account not found' })
  employer.status = 'suspended'
  if (typeof upsertUsersToSupabase === 'function') upsertUsersToSupabase(employer)
  db.logs.push({ id: nextId(db.logs), type: 'employer_suspended', action: 'Employer account suspended', description: employer.name, created_at: new Date().toISOString() })
  saveDb()
  let emailSent = false
  try {
    const tr = getRegMailer()
    if (tr && employer.email) {
      await tr.sendMail({
        from: process.env.GMAIL_USER,
        to: employer.email,
        subject: 'PESO Agoo - Employer Account Suspended',
        text: `Hello ${employer.company || employer.name || 'Employer'},\n\nTeam PESO Agoo has temporarily suspended your employer account. You will not be able to log in or post jobs while your account is suspended.\n\nPlease contact PESO Agoo for assistance.\n\nThank you,\nPESO Agoo`,
      })
      emailSent = true
    }
  } catch (err) { console.error('Failed to send suspension email:', err); }
  response.json({ user: { ...employer, password: undefined }, emailSent })
})

app.patch('/api/admin/employers/:id/activate', async (request, response) => {
  const employer = db.users.find((user) => String(user.id) === String(request.params.id) && user.role === 'employer')
  if (!employer) return response.status(404).json({ message: 'Employer account not found' })
  employer.status = 'approved'
  if (typeof upsertUsersToSupabase === 'function') upsertUsersToSupabase(employer)
  db.logs.push({ id: nextId(db.logs), type: 'employer_activated', action: 'Employer account reactivated', description: employer.name, created_at: new Date().toISOString() })
  saveDb()
  let emailSent = false
  try {
    const tr = getRegMailer()
    if (tr && employer.email) {
      await tr.sendMail({
        from: process.env.GMAIL_USER,
        to: employer.email,
        subject: 'PESO Agoo - Employer Account Reactivated',
        text: `Hello ${employer.company || employer.name || 'Employer'},\n\nGood news! Your PESO Agoo employer account is now active. You can log in and post job vacancies again.\n\nThank you,\nPESO Agoo `,
      })
      emailSent = true
    }
  } catch (err) { console.error('Failed to send activation email:', err); }
  response.json({ user: { ...employer, password: undefined }, emailSent })
})

app.patch('/api/admin/employers/:id', (request, response) => {
  const id = String(request.params.id);
  const existing = (db.users || []).find((u) => String(u.id) === id);
  if (!existing) return response.status(404).json({ error: 'Employer not found' });
  const fields = ['company', 'contact_person_name', 'position', 'contact_number', 'email', 'address', 'agency_type'];
  const body = request.body || {};
  fields.forEach((f) => { if (body[f] !== undefined) existing[f] = body[f]; });
  saveDb();
  if (typeof upsertUsersToSupabase === 'function') { upsertUsersToSupabase([existing]).catch((e) => console.error('Supabase upsert failed:', e)); }
  return response.json({ user: existing });
});

app.delete('/api/admin/employers/:id', (request, response) => {
  const idx = db.users.findIndex((user) => String(user.id) === String(request.params.id) && user.role === 'employer')
  if (idx === -1) return response.status(404).json({ message: 'Employer account not found' })
  db.users.splice(idx, 1)
  saveDb()
  response.json({ ok: true })
})

app.patch('/api/admin/settings/security', (request, response) => {
  const { currentEmail, currentPassword, newEmail, newPassword } = request.body || {}
  const target = (db.users || []).find(
    (u) =>
      (currentEmail && String(u.email || '').toLowerCase() === String(currentEmail).toLowerCase()) ||
      ['super_admin', 'admin'].includes(u.role),
  )
  if (!target) {
    return response.status(404).json({ error: 'Admin account not found.' })
  }
  if (currentPassword && target.password) { const st = String(target.password), gv = String(currentPassword); let ok = st === gv; if (st.startsWith('scrypt$')) { const pt = st.split('$'); ok = pt.length === 3 && crypto.scryptSync(gv, pt[1], 64).toString('hex') === pt[2]; } if (!ok) {
    return response.status(400).json({ error: 'Current password is incorrect.' })
  } }
  if (newEmail && String(newEmail).trim()) target.email = String(newEmail).trim()
  if (newPassword && String(newPassword).trim()) target.password = hashPassword(String(newPassword))
  saveDb()
  if (typeof upsertUsersToSupabase === 'function') {
    upsertUsersToSupabase([target]).catch((e) => console.error('Supabase upsert failed:', e))
  }
  return response.json({
    ok: true,
    user: { id: target.id, email: target.email, role: target.role },
  })
})

app.patch('/api/employer/settings/security', (request, response) => {
  const sessionUser = getSessionUser(request);
  if (!sessionUser || sessionUser.role !== 'employer') return response.status(401).json({ error: 'Employer login required.' });
  const { currentPassword, newEmail, newPassword } = request.body || {};
  
  const target = (db.users || []).find((u) => String(u.id) === String(sessionUser.id) || String(u.email || '').toLowerCase() === String(sessionUser.email || '').toLowerCase());
  if (!target) return response.status(404).json({ error: 'Employer account not found.' });
  if (currentPassword && target.password && !verifyPassword(currentPassword, target.password)) return response.status(400).json({ error: 'Current password is incorrect.' });
  const trimmedEmail = String(newEmail || '').trim().toLowerCase();
  
  if (trimmedEmail && trimmedEmail !== String(target.email || '').toLowerCase()) {
    const dup = (db.users || []).find((u) => String(u.id) !== String(target.id) && String(u.email || '').toLowerCase() === trimmedEmail);
    if (dup) return response.status(409).json({ error: 'That email address is already in use.' });
    target.email = trimmedEmail;
    sessionUser.email = trimmedEmail;
  }
  if (newPassword && String(newPassword).trim()) {
    if (String(newPassword).length < 8) return response.status(400).json({ error: 'New password must be at least 8 characters.' });
    target.password = hashPassword(String(newPassword));
    sessionUser.password = target.password;
  }
  saveDb();
  saveSessions();
  if (typeof upsertUsersToSupabase === 'function') upsertUsersToSupabase([target]).catch((e) => console.error('Supabase upsert failed:', e));
  return response.json({ ok: true, message: 'Credentials updated successfully.', user: { id: target.id, email: target.email, role: target.role } });
});

app.post('/api/admin/settings/users', (request, response) => {
  const user = { ...request.body, id: nextId(db.users) }
  db.users.push(user)
  saveDb()
  response.status(201).json({ ...user, password: undefined })
})
app.patch('/api/admin/settings/users/:id', (request, response) => {
  const key = decodeURIComponent(request.params.id);
  const idx = db.users.findIndex((u) => String(u.id) === key || String(u.email) === key);
  if (idx === -1) return response.status(404).json({ error: 'User not found.' });
  const existing = db.users[idx];
  const { password, ...rest } = request.body || {};
  db.users[idx] = { ...existing, ...rest, id: existing.id, password: existing.password };
  saveDb();
  response.json({ ...db.users[idx], password: undefined });
});
app.delete('/api/admin/settings/users/:id', (request, response) => {
  const key = decodeURIComponent(request.params.id);
  const idx = db.users.findIndex((u) => String(u.id) === key || String(u.email) === key);
  if (idx === -1) return response.status(404).json({ error: 'User not found.' });
  const [removed] = db.users.splice(idx, 1);
  saveDb();
  response.json({ deleted: true, id: removed.id });
});
app.get('/api/admin/qr', (request, response) =>
  response.json({
    registrationUrl: `${request.protocol}://${request.get('host')}/applicant/register`,
  }),
)
function renderReport(response, request, autoPrint = false) {
  const applications = filterApplications(request.query).map(enrichApplication)
  const reportRows = applications
    .map(
      (item) => `
        <tr>
          <td>${item.application_number}</td>
          <td>${item.applicant?.full_name || ''}</td>
          <td>${item.program?.code || ''}</td>
          <td>${item.status}</td>
        </tr>
      `,
    )
    .join('')
  const metrics = {
    total: applications.length,
    gip: applications.filter((item) => item.program?.code === 'GIP').length,
    job: applications.filter((item) => item.program?.code === 'JOB').length,
    spes: applications.filter((item) => item.program?.code === 'SPES').length,
  }
  const reportHtml = `
    <html>
      <head><title>PESO Agoo Employment Programs Report</title><style>
        @page { size: A4; margin: 18mm; }
        body { margin: 0; color: #1e293b; font: 13px Arial, sans-serif; background: #eef2f6; }
        .page { max-width: 900px; margin: 24px auto; padding: 42px 48px; background: #fff; box-shadow: 0 4px 18px #94a3b833; }
        header { display: flex; align-items: center; gap: 16px; padding-bottom: 20px; border-bottom: 3px solid #ffb703; }
        header img { width: 70px; height: 70px; object-fit: contain; } h1 { margin: 0; color: #0b2545; font-size: 24px; } h2 { margin: 4px 0 0; color: #64748b; font-size: 13px; font-weight: normal; }
        .meta { display: flex; justify-content: space-between; margin: 22px 0 16px; color: #64748b; } .meta strong { color: #0b2545; }
        .metrics { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 25px; }.metric { padding: 13px; border: 1px solid #e2e8f0; border-radius: 6px; }.metric b { display: block; color: #0b2545; font-size: 22px; }.metric span { color: #64748b; font-size: 10px; }
        table { width: 100%; border-collapse: collapse; } th { color: #fff; background: #0b2545; text-align: left; } th, td { padding: 9px 8px; border: 1px solid #dbe3ec; font-size: 11px; } tr:nth-child(even) { background: #f8fafc; }
        footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid #e2e8f0; color: #64748b; font-size: 10px; } .actions { display: flex; gap: 8px; margin-bottom: 18px; } button, .download-button { display: inline-block; padding: 9px 13px; border: 0; border-radius: 4px; color: #fff; background: #0d3b66; cursor: pointer; font: 13px Arial, sans-serif; text-decoration: none; } .download-button { color: #0d3b66; background: #e8eef5; }
        @media print { body { background: #fff; } .page { margin: 0; padding: 0; box-shadow: none; } .actions { display: none; } }
      </style></head>
      <body><main class="page"><div class="actions"><button onclick="window.print()">Print report</button><a class="download-button" href="/admin/reports/pdf?${new URLSearchParams(request.query)}">Save as PDF</a></div>
        <header><img src="/peso-logo.svg" alt="PESO Agoo"><div><h1>Municipality of Agoo, La Union</h1><h2>Public Employment Service Office</h2></div></header>
        <div class="meta"><span><strong>Employment Programs Report</strong></span><span>Generated: ${new Date().toLocaleString()}</span></div>
        <div class="metrics"><div class="metric"><b>${metrics.total}</b><span>Total Applications</span></div><div class="metric"><b>${metrics.gip}</b><span>GIP Applications</span></div><div class="metric"><b>${metrics.job}</b><span>Job Placement</span></div><div class="metric"><b>${metrics.spes}</b><span>SPES Students</span></div></div>
        <table><tr><th>Application</th><th>Applicant</th><th>Program</th><th>Status</th></tr>${reportRows}</table>
        <footer>Official PESO administrative report. Period: ${request.query.date_from || 'All dates'} to ${request.query.date_to || 'Present'}</footer>
      </main>${autoPrint ? '<script>window.print()</script>' : ''}</body>
    </html>
  `
  response.send(reportHtml)
}
app.get('/admin/reports/preview', (request, response) => renderReport(response, request))
app.get('/admin/reports/print', (request, response) => renderReport(response, request, true))
app.get('/admin/reports/pdf', (request, response) => {
  // Interoperability: return a clean, professionally formatted PDF attachment.
  const applications = filterApplications(request.query).map(enrichApplication)
  const metrics = {
    total: applications.length,
    gip: applications.filter((item) => item.program?.code === 'GIP').length,
    job: applications.filter((item) => item.program?.code === 'JOB').length,
    spes: applications.filter((item) => item.program?.code === 'SPES').length,
  }

  const document = new PDFDocument({ size: 'A4', margin: 36, bufferPages: true })
  response.setHeader('Content-Type', 'application/pdf')
  response.setHeader(
    'Content-Disposition',
    'attachment; filename="PESO-Agoo-Employment-Programs-Report.pdf"',
  )
  document.pipe(response)

  const leftMargin = 36
  const pageWidth = 595.28
  const contentWidth = pageWidth - leftMargin * 2

  // Header Title
  document
    .fillColor('#0b2545')
    .fontSize(16)
    .font('Helvetica-Bold')
    .text('MUNICIPALITY OF AGOO, LA UNION', leftMargin, 36)
  document
    .fillColor('#64748b')
    .fontSize(10)
    .font('Helvetica')
    .text('Public Employment Service Office (PESO)', leftMargin, 55)

  // Accent line
  document
    .strokeColor('#ffb703')
    .lineWidth(2.5)
    .moveTo(leftMargin, 72)
    .lineTo(leftMargin + contentWidth, 72)
    .stroke()

  // Report Title and Meta
  document
    .fillColor('#0b2545')
    .fontSize(13)
    .font('Helvetica-Bold')
    .text('Official Employment Programs Report', leftMargin, 82)
  document
    .fillColor('#64748b')
    .fontSize(8.5)
    .font('Helvetica')
    .text(
      `Generated: ${new Date().toLocaleString()}  |  Period: ${request.query.date_from || 'All dates'} to ${request.query.date_to || 'Present'}`,
      leftMargin,
      98,
    )

  // Metrics Cards (Fixed Y positioning)
  const metricsY = 114
  const metricCardWidth = (contentWidth - 24) / 4
  const metricCards = [
    ['Total Applications', metrics.total],
    ['GIP Applications', metrics.gip],
    ['Job Placement', metrics.job],
    ['SPES Students', metrics.spes],
  ]

  metricCards.forEach(([label, value], index) => {
    const cardX = leftMargin + index * (metricCardWidth + 8)
    document
      .roundedRect(cardX, metricsY, metricCardWidth, 42, 4)
      .fillAndStroke('#f8fafc', '#dbe3ec')
    document
      .fillColor('#0b2545')
      .fontSize(14)
      .font('Helvetica-Bold')
      .text(String(value), cardX + 8, metricsY + 7, { width: metricCardWidth - 16 })
    document
      .fillColor('#64748b')
      .fontSize(7.5)
      .font('Helvetica')
      .text(label, cardX + 8, metricsY + 24, { width: metricCardWidth - 16 })
  })

  // Table Columns Definition
  const columns = [
    { label: '#', width: 24, align: 'center' },
    { label: 'App Number', width: 78, align: 'left' },
    { label: 'Date', width: 56, align: 'left' },
    { label: 'Applicant Name', width: 110, align: 'left' },
    { label: 'Barangay', width: 75, align: 'left' },
    { label: 'Program', width: 52, align: 'center' },
    { label: 'Position / Purpose', width: 74, align: 'left' },
    { label: 'Status', width: 54, align: 'center' },
  ]

  const drawTableHeader = (yPos) => {
    let currentX = leftMargin
    document.rect(currentX, yPos, contentWidth, 20).fill('#0b2545')
    columns.forEach((col) => {
      document
        .fillColor('#ffffff')
        .fontSize(8)
        .font('Helvetica-Bold')
        .text(col.label, currentX + 4, yPos + 6, {
          width: col.width - 8,
          align: col.align || 'left',
        })
      currentX += col.width
    })
    return yPos + 20
  }

  let tableY = drawTableHeader(168)

  if (applications.length === 0) {
    document.rect(leftMargin, tableY, contentWidth, 24).fill('#ffffff').stroke('#dbe3ec')
    document
      .fillColor('#64748b')
      .fontSize(8.5)
      .font('Helvetica')
      .text('No applications match the selected report criteria.', leftMargin, tableY + 8, {
        width: contentWidth,
        align: 'center',
      })
  } else {
    applications.forEach((item, index) => {
      if (tableY > 770) {
        document.addPage()
        tableY = drawTableHeader(36)
      }

      const rowHeight = 20
      const isEven = index % 2 === 0
      const rowBg = isEven ? '#ffffff' : '#f8fafc'

      document.rect(leftMargin, tableY, contentWidth, rowHeight).fill(rowBg).stroke('#e2e8f0')

      let currentX = leftMargin
      const values = [
        String(index + 1),
        item.application_number || 'N/A',
        item.submission_date || 'N/A',
        item.applicant?.full_name || 'N/A',
        item.applicant?.present_barangay_name || item.applicant?.barangay || 'Agoo',
        item.program?.code || 'N/A',
        item.purpose_or_position || 'N/A',
        item.status || 'Pending',
      ]

      values.forEach((val, valIndex) => {
        const col = columns[valIndex]
        document
          .fillColor('#1e293b')
          .fontSize(7.5)
          .font('Helvetica')
          .text(val, currentX + 4, tableY + 6, {
            width: col.width - 8,
            align: col.align || 'left',
            ellipsis: true,
          })
        currentX += col.width
      })

      tableY += rowHeight
    })
  }

  // Add Page Numbers in Footer
  const range = document.bufferedPageRange()
  for (let i = range.start; i < range.start + range.count; i++) {
    document.switchToPage(i)
    document
      .fillColor('#94a3b8')
      .fontSize(7.5)
      .font('Helvetica')
      .text(
        `PESO Agoo Official Records - Page ${i + 1} of ${range.count}`,
        leftMargin,
        790,
        { width: contentWidth, align: 'center', lineBreak: false },
      )
  }

  document.end()
})
/*
  const reportHtml = `
      </head>
      <body>
        <h1>PESO Agoo Applications Report</h1>
        <p>Generated ${new Date().toLocaleString()}</p>
        <table border="1" cellpadding="8">
          <tr>
            <th>Application</th>
            <th>Applicant</th>
            <th>Program</th>
            <th>Status</th>
          </tr>
          ${reportRows}
        </table>
        <script>window.print()</script>
      </body>
    </html>
  `
  response.send(reportHtml)
})*/

const geography = {
  regions: [{ id: 1, name: 'Ilocos Region (Region I)' }],
  provinces: [{ id: 1, region_id: 1, name: 'La Union' }],
  cities: [{ id: 1, province_id: 1, name: 'Agoo' }],
  barangays: ['San Agustin', 'Poblacion', 'Sta. Rita', 'Nazarenas', 'San Nicolas Central'].map(
    (name, index) => ({ id: index + 1, city_municipality_id: 1, name }),
  ),
}
app.get('/api/geography/regions', (request, response) => response.json(geography.regions))
app.get('/api/geography/provinces', (request, response) =>
  response.json(
    geography.provinces.filter(
      (item) => !request.query.region_id || item.region_id === Number(request.query.region_id),
    ),
  ),
)
app.get('/api/geography/cities-municipalities', (request, response) =>
  response.json(
    geography.cities.filter(
      (item) =>
        !request.query.province_id || item.province_id === Number(request.query.province_id),
    ),
  ),
)
app.get('/api/geography/barangays', (request, response) =>
  response.json(
    geography.barangays.filter(
      (item) =>
        !request.query.city_municipality_id ||
        item.city_municipality_id === Number(request.query.city_municipality_id),
    ),
  ),
)

const dist = path.join(root, 'dist')
app.use('/uploads', express.static(path.join(root, 'uploads')))
if (fs.existsSync(dist)) {
  app.use(express.static(dist))
  app.use((request, response) => response.sendFile(path.join(dist, 'index.html')))
}
app.listen(port, () => {
  const mode = getSupabaseStatus().mode
  console.log(`PESO fullstack server running at http://127.0.0.1:${port}`)
  console.log(`Database mode: ${mode === 'supabase' ? 'Supabase' : 'Local JSON fallback'}`)
})
