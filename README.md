# PESO Agoo

This project is a full-stack employment application for the Public Employment Service Office of Agoo. It includes a React frontend, an Express backend, and local JSON-based data storage for applicants, employers, jobs, and application records.

## How to run the program

### 1) Install dependencies

```bash
npm install
```

This installs the required modules from `package.json`, including:

- `react` and `react-dom` for the frontend
- `vite` for development and build tools
- `express` for the backend server
- `multer` for file uploads
- `pdfkit` for PDF generation
- `psgc` for geographic data support
- `qrcode` for QR features
- `concurrently` to run frontend and backend together

### 2) Run the project

Start the backend and frontend together:

```bash
npm run dev:full
```

Then open this URL in the browser:

```txt
http://localhost:5174
```

The backend server runs on:

```txt
http://127.0.0.1:8000
```

The project stores its local data in:

```txt
data/peso.json
```

### 3) Production build

```bash
npm run build
npm run server
```

Then open:

```txt
http://127.0.0.1:8000
```

---

## Default login accounts

### Admin account

- Email: `pesoagoosystem@gmail.com`
- Password: `password123`

Use this account to access the admin console and manage records.

### Applicant account

- Name: Maria Santos
- Email: `maria@example.com`
- Password: `applicant123`

Use this account to access the applicant dashboard and job matching page.

### Employer account

- Name: Agoo Distribution Center
- Email: `employer@obrakonek.local`
- Password: `employer123`

Use this account to access the employer console and create or review job postings.

---

## How the system works

The application has three main layers:

1. Frontend in `src/` using React
2. Backend API in `server/index.js`
3. Local database in `data/peso.json`

The login page authenticates users, creates a session cookie, and routes the user to the correct role-based area.

- Admin users can access reports, applications, and management pages.
- Applicants can upload resumes, add a capstone profile, and view job recommendations.
- Employers can register, log in, and post jobs.

## Resume OCR and profile confirmation

Applicants can select **Use camera** or click **Scan File** with no selected file to capture a resume using the device camera. The captured JPEG enters the same OCR pipeline as an uploaded image. Applicants can also submit a PDF, DOCX, DOC, JPG, or PNG resume (maximum 5 MB; PDFs are limited to 20 pages). The server checks the extension, signature, and size before processing.

The flow is:

1. Digital PDF pages and DOCX files use direct text extraction; PDF pages without a usable text layer are rendered at 300 DPI. JPG/PNG and scanned PDF pages use OCR.
2. OCR input is auto-oriented, resized, converted to grayscale, median-filtered with a 3 × 3 neighborhood, adaptively binarized, and deskewed before Tesseract recognition.
3. Extracted text is cleaned, split by standard resume headings, and mapped to structured profile fields. Missing information remains empty.
4. The applicant edits and confirms the draft. Scanning alone does not save a final profile; confirmation submits the edited profile.
5. On confirmation, the profile and resume text are saved to the local JSON store and, when configured, Supabase. Confirmed profile fields are supplied to the existing semantic job matcher.

The implementation is organized in `server/resumeProcessing.js` (validation, direct extraction, preprocessing, OCR), `server/resumeProfile.js` (cleaning, segmentation, profile extraction), `server/ocrMetrics.js` (WER/CER), and the applicant scan/confirm routes in `server/index.js`.

### Processing equations

- Grayscale conversion uses `Gray = 0.299R + 0.587G + 0.114B`.
- Noise removal uses the median of each 3 × 3 pixel neighborhood.
- Adaptive binarization compares each pixel against its local neighborhood mean minus an offset.
- Deskew estimates text-line angles by linear regression and rotates in the opposite direction. Rotation is handled by Sharp.
- Tesseract.js performs text-region, line, word, and character recognition. Digital PDF/DOCX extraction bypasses OCR.
- `calculateOcrErrorRates(groundTruth, recognizedText)` computes word and character edit rates. For reliable evaluation, compare OCR output against manually verified ground-truth transcriptions; the automated tests use generated samples and do not establish accuracy on real resumes.

### Supabase setup

To persist confirmed profiles in Supabase, apply `supabase/schema.sql` to the project database and configure the server with `SUPABASE_URL` and an appropriate server-side key (`SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_ANON_KEY`, subject to your database policies). Never expose a service-role key in frontend variables. If Supabase is not configured, the application continues to use its local JSON store.

### OCR checks and limitations

Run the focused processing tests with:

```bash
node --test server/resumeProcessing.test.js
```

They cover digital PDF/DOCX extraction, PNG/JPG and scanned PDF OCR, preprocessing/deskew, file validation, section parsing, and synthetic WER/CER. The engine is English-only, OCR quality varies with image quality and resume layout, and legacy DOC extraction is best-effort. The repository does not include the thesis manuscript or a manually transcribed real-resume benchmark set.
---
