# MediFlow — Developer Handover Brief
> **Project:** MediFlow Healthcare Platform  
> **Type:** Startup-grade full-stack web application  
> **Target Market:** India (with international expansion planned)  
> **Date:** July 2026  
> **Status:** Fully scaffolded — 49 files, ready to run

---

## 1. Product Overview

MediFlow is a smart hospital and clinic management platform built for the Indian healthcare market. It digitises the full patient journey — from OPD token to prescription to billing — and layers Claude AI on top for symptom checking, diagnosis assistance, drug interaction alerts, and lab report summarisation. Live video consultation via Daily.co handles urgent/emergency cases.

### Core User Roles
| Role | What they do |
|------|-------------|
| **Patient** | Book appointments, track queue token, view records & prescriptions, pay bills, AI symptom check, emergency video call |
| **Doctor** | Manage OPD queue, view full patient chart, write digital prescriptions, AI diagnosis assist, video consults |
| **Receptionist** | Register patients, manage tokens, process billing, view pricing |
| **Admin** | Revenue dashboard, analytics, staff management, full pricing CRUD |

---

## 2. Tech Stack

| Layer | Technology | Reason chosen |
|-------|-----------|---------------|
| Frontend | React 18 + Vite | Fast dev, vibe-coding friendly |
| Styling | Tailwind CSS v4 + shadcn/ui | Utility-first, rapid UI |
| State | Zustand (persisted) | Lightweight, no boilerplate |
| Routing | React Router v6 | Industry standard |
| Backend | Node.js + Express (ESM) | Simple, well-known |
| Database | PostgreSQL via Supabase | Auth + Storage + Realtime built in |
| AI | Anthropic Claude API (claude-sonnet-4-6) | Best medical reasoning |
| Video calls | Daily.co | HIPAA-compliant, 10k free minutes, simplest SDK |
| SMS / OTP | MSG91 | Indian provider, cheapest OTP rates, WhatsApp support |
| PDF generation | pdf-lib | Prescriptions + GST invoices, no server cost |
| File storage | Supabase Storage | Integrated with DB, signed URLs |
| Hosting (recommended) | Vercel (frontend) + Railway (backend) | Free tiers sufficient for MVP |

---

## 3. Complete File Directory

```
mediflow/
│
├── backend/
│   ├── package.json                        # Dependencies + npm scripts
│   └── src/
│       ├── index.js                        # Express server entry point, all routes mounted
│       ├── lib/
│       │   └── supabase.js                 # Supabase admin client (service key)
│       ├── middleware/
│       │   ├── auth.js                     # JWT verify + requireRole() guard factory
│       │   └── errorHandler.js             # Global error handler middleware
│       ├── routes/
│       │   ├── auth.js                     # POST send-otp, POST verify-otp, GET me
│       │   ├── patients.js                 # Register, profile, history, search
│       │   ├── appointments.js             # Book, queue, token status, cancel, doctors list
│       │   ├── records.js                  # Order test, upload report, AI summarise
│       │   ├── prescriptions.js            # Write Rx, PDF download, history
│       │   ├── billing.js                  # Create bill, pay, GST invoice PDF, summary
│       │   ├── pricing.js                  # CRUD for service pricing (admin)
│       │   ├── calls.js                    # Daily.co room create, join, end, available doctors
│       │   ├── ai.js                       # Symptom check, diagnosis assist, drug check, report summary
│       │   └── misc.js                     # ⚠️ LEGACY — pricing/calls/ai were here, now split above. Keep for reference, not mounted.
│       └── services/
│           └── claudeService.js            # All 4 Claude API calls cleanly encapsulated
│
├── frontend/
│   ├── index.html                          # Vite entry — loads Daily.co SDK via CDN
│   ├── package.json                        # Dependencies + scripts
│   ├── vite.config.js                      # Vite + Tailwind plugin + API proxy to :3001
│   └── src/
│       ├── main.jsx                        # React DOM mount point
│       ├── App.jsx                         # All routes + ProtectedRoute wrapper
│       ├── styles/
│       │   └── globals.css                 # Tailwind import + scrollbar + body styles
│       ├── lib/
│       │   └── api.js                      # Axios instance, base URL /api, 401 redirect
│       ├── store/
│       │   └── authStore.js                # Zustand: sendOtp, verifyOtp, logout, persisted
│       ├── components/
│       │   └── layout/
│       │       └── RoleLayout.jsx          # Sidebar + mobile nav for all 4 roles
│       └── pages/
│           ├── LoginPage.jsx               # Phone → OTP → JWT login flow
│           │
│           ├── patient/
│           │   ├── Dashboard.jsx           # Token status, stats, quick actions, recent appts
│           │   ├── Appointments.jsx        # Book appointment, view/cancel upcoming
│           │   ├── Records.jsx             # Test records list, view reports, AI summary
│           │   ├── Prescriptions.jsx       # Past Rx list, PDF download
│           │   ├── Bills.jsx               # Billing history, payment status, invoice download
│           │   ├── AICheck.jsx             # Claude symptom checker with triage result UI
│           │   └── Emergency.jsx           # Daily.co emergency video call + helplines
│           │
│           ├── doctor/
│           │   ├── Dashboard.jsx           # Queue summary, active patient alert, quick actions
│           │   ├── Queue.jsx               # Live OPD queue, call next, complete, auto-refresh 15s
│           │   ├── PatientView.jsx         # Full chart: Overview / Test Records / Prescriptions / Appointments tabs
│           │   ├── Prescribe.jsx           # Write Rx with drug interaction AI check, medicines form
│           │   └── Calls.jsx               # Video consult manager, create room, join, live notes
│           │
│           ├── receptionist/
│           │   ├── Dashboard.jsx           # Revenue stats, 3 quick-action cards, workflow guide
│           │   ├── Register.jsx            # New patient registration form (ABHA, insurance, emergency contact)
│           │   ├── Tokens.jsx              # Token management, assign doctor, update status
│           │   └── Billing.jsx             # Create bill, select services, GST calculation, payment
│           │
│           └── admin/
│               ├── Dashboard.jsx           # KPI cards, bar charts (weekly appts, monthly revenue), quick links
│               ├── Analytics.jsx           # Detailed analytics: revenue trends, speciality breakdown
│               ├── Pricing.jsx             # Full service pricing CRUD, GST preview, category filter
│               └── Staff.jsx               # Add/view doctors & staff, role filter, specialisation
│
└── docs/
    ├── BLUEPRINT.md                        # Full architecture reference (DB schema, API routes, build order)
    ├── schema.sql                          # Complete Supabase PostgreSQL migration — run this first
    └── ENV_TEMPLATE.md                     # Every environment variable needed, with descriptions
```

**Total: 49 files**  
Backend: 16 · Frontend: 30 · Docs: 3

---

## 4. Database Tables

All tables live in Supabase (PostgreSQL). Run `docs/schema.sql` in the Supabase SQL Editor to create everything.

| Table | Purpose | Key columns |
|-------|---------|-------------|
| `users` | All users — single source of truth | id, name, phone, role, abha_id |
| `patients` | Patient-specific profile (extends users) | dob, gender, blood_group, allergies[], chronic_conditions[], insurance |
| `doctors` | Doctor profile (extends users) | specialization, qualification, reg_number, consultation_fee, available_days[], is_available_for_emergency |
| `appointments` | Every OPD/teleconsult visit | patient_id, doctor_id, scheduled_at, status, token_number, chief_complaint |
| `prescriptions` | Digital prescriptions | medicines (JSONB array), diagnosis, advice, followup_date |
| `test_records` | Lab/radiology orders and reports | test_name, test_category, status, report_url, report_summary (AI), result_values (JSONB) |
| `services_pricing` | Master price list | name, category, base_price, gst_percent, insurance_covered |
| `bills` | Patient invoices | items (JSONB), subtotal, gst_total, discount, total, payment_status, invoice_number |
| `live_calls` | Daily.co video sessions | room_url, patient_id, doctor_id, call_type, status, notes |
| `ai_interactions` | Audit log of every AI call | patient_id, doctor_id, type, input, output |

### Enums defined in schema
`user_role`, `appointment_status`, `appointment_type`, `test_category`, `test_status`, `service_category`, `payment_status`, `payment_method`, `call_type`, `call_status`, `ai_type`, `gender_type`

### Seed data included
16 pre-seeded services in `services_pricing`: OPD consultation, CBC, Lipid Profile, LFT, KFT, Thyroid, X-Ray, Ultrasound, ECG, Basic Health Package, Advanced Health Package, and more.

---

## 5. API Endpoints

Base URL: `http://localhost:3001/api`  
All routes except `/auth/*` require `Authorization: Bearer <jwt>` header.

### Auth
```
POST   /auth/send-otp              Send OTP to Indian phone number (MSG91)
POST   /auth/verify-otp            Verify OTP → returns JWT + user object
GET    /auth/me                    Get current authenticated user
```

### Patients
```
POST   /patients/register          Register new patient [receptionist, admin]
GET    /patients/:id               Get patient profile
PATCH  /patients/:id               Update patient info
GET    /patients/:id/history       Full history: appointments, records, Rx, bills
GET    /patients/search?q=         Search by name/phone/ABHA ID [staff]
```

### Appointments & Queue
```
POST   /appointments               Book appointment
GET    /appointments/queue/:docId  Live OPD queue for a doctor
PATCH  /appointments/:id/status    Update status (booked→waiting→in_progress→completed)
GET    /appointments/token/:id     Patient token status + tokens ahead + ETA
DELETE /appointments/:id           Cancel appointment
GET    /appointments/doctors       List available doctors (filter by specialization)
```

### Test Records
```
POST   /records                    Order a test [doctor, admin]
PATCH  /records/:id/upload         Upload report PDF/image [receptionist, admin]
GET    /records/patient/:id        All records for a patient
POST   /records/:id/summarize      AI-summarise report (Claude)
```

### Prescriptions
```
POST   /prescriptions              Write prescription [doctor]
GET    /prescriptions/:id          View Rx (add ?format=pdf for PDF download)
GET    /prescriptions/patient/:id  Patient Rx history
```

### Billing
```
POST   /billing                    Create bill [receptionist, admin]
PATCH  /billing/:id/pay            Record payment
GET    /billing/:id/invoice        Download GST-compliant PDF invoice
GET    /billing/patient/:id        Patient billing history
GET    /billing/summary            Revenue summary with date range [admin]
```

### Pricing
```
GET    /pricing                    All active services (filter ?category=)
POST   /pricing                    Add service [admin]
PATCH  /pricing/:id                Update service [admin]
DELETE /pricing/:id                Deactivate service [admin]
```

### Live Calls
```
POST   /calls/create               Create Daily.co room
GET    /calls/:id                  Get call details + room URL
PATCH  /calls/:id/end              End call + save notes [doctor]
GET    /calls/available-doctors    Doctors available for emergency
```

### AI Services
```
POST   /ai/symptom-check           Patient symptoms → triage + conditions + specialist
POST   /ai/diagnosis-assist        Doctor inputs → differential diagnoses [doctor]
POST   /ai/drug-check              Prescription → interaction + contraindication check [doctor]
POST   /ai/report-summary          Lab data → plain-language patient summary
```

---

## 6. Environment Variables

Copy from `docs/ENV_TEMPLATE.md`. Create two `.env` files:

### `backend/.env`
```env
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_KEY=eyJ...          # Never expose to frontend

JWT_SECRET=<openssl rand -hex 64>
JWT_EXPIRES_IN=7d

DAILY_API_KEY=                       # dashboard.daily.co → Developers → API Keys
DAILY_DOMAIN=your-domain.daily.co

ANTHROPIC_API_KEY=sk-ant-...         # console.anthropic.com

MSG91_API_KEY=                       # msg91.com
MSG91_SENDER_ID=MEDIFW
MSG91_TEMPLATE_OTP=
MSG91_TEMPLATE_TOKEN=

STORAGE_BUCKET=mediflow-reports
PORT=3001
FRONTEND_URL=http://localhost:5173
NODE_ENV=development
```

### `frontend/.env`
```env
VITE_API_URL=http://localhost:3001/api
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
VITE_DAILY_DOMAIN=your-domain.daily.co
```

---

## 7. How to Run

```bash
# Step 1 — Database
# Go to supabase.com → your project → SQL Editor
# Paste and run: docs/schema.sql

# Step 2 — Backend
cd mediflow/backend
npm install
cp ../docs/ENV_TEMPLATE.md .env   # then fill in values
npm run dev                        # runs on :3001

# Step 3 — Frontend (new terminal)
cd mediflow/frontend
npm install
npm run dev                        # runs on :5173, proxies /api → :3001

# Open: http://localhost:5173
# Dev OTP is logged to backend console — no MSG91 key needed to test locally
```

---

## 8. Key Design Decisions

### Why Daily.co for video calls?
- HIPAA-compliant (critical for healthcare data)
- 10,000 free minutes/month — enough for an MVP launch
- Embed in browser in ~20 lines; patients need no app install
- Rejected: WebRTC (too complex to self-host), Twilio (paid from day 1)

### Why Supabase?
- PostgreSQL + Auth + Storage + Realtime WebSockets in one platform
- Free tier handles early production load
- Realtime used for queue updates — no extra WebSocket infra needed

### Why MSG91 over Twilio for SMS?
- Indian phone numbers work out of the box
- 3–5x cheaper OTP rates for Indian numbers
- WhatsApp Business API integration available on same platform

### Authentication flow
OTP-only login (no passwords). User enters Indian mobile number → MSG91 sends OTP → server verifies → JWT issued (7-day expiry). In dev mode with no MSG91 key, OTP is printed to the backend console.

### Role-based access
Every Express route uses `authenticate` middleware (JWT verify) + `requireRole(['doctor', 'admin'])` guard factory. Frontend uses `ProtectedRoute` in `App.jsx` — redirects to `/login` if unauthenticated, or to role home if accessing wrong portal.

### PDF generation
`pdf-lib` runs server-side in Node.js — no Puppeteer, no Chrome, no memory issues. Generates prescription PDFs with doctor/patient info, medicines table, and MediFlow branding. GST invoices include line items, subtotal, GST breakdown, total, and payment status badge.

### Claude AI integration
All four AI features go through `claudeService.js`. Each method has a tight system prompt with strict JSON output format. `safeParseJSON()` strips markdown fences and handles malformed output gracefully. All interactions are logged to `ai_interactions` table for audit.

---

## 9. Features by Phase

### Phase 1 — Operations (Complete in scaffold)
- [x] OTP login (phone-based, Indian numbers)
- [x] Patient registration with ABHA ID
- [x] Appointment booking + OPD queue management
- [x] Live token system with SMS notifications
- [x] Service pricing board (admin managed, GST-aware)
- [x] Billing with GST invoice PDF download

### Phase 2 — Records (Complete in scaffold)
- [x] Test record ordering by doctor
- [x] Lab report upload (PDF/image → Supabase Storage)
- [x] Digital prescriptions with PDF generation
- [x] Full patient history (appointments, records, Rx, bills)

### Phase 3 — AI + Live Care (Complete in scaffold)
- [x] AI symptom checker (triage level + specialist recommendation)
- [x] AI diagnosis assistant for doctors (differential diagnoses)
- [x] Drug interaction checker on prescription
- [x] Lab report plain-language summariser
- [x] Emergency video call (Daily.co)
- [x] Scheduled teleconsultation

### Phase 4 — What to build next
- [ ] Push notifications (FCM) for token alerts and call requests
- [ ] Supabase Realtime subscription for live queue (replace 15s polling)
- [ ] WhatsApp integration via MSG91 (prescription delivery, appointment reminders)
- [ ] Payment gateway (Razorpay — Indian UPI, cards, net banking)
- [ ] Doctor availability calendar with slot booking
- [ ] Insurance claim workflow
- [ ] Multi-branch / multi-clinic support
- [ ] Mobile app (React Native — reuse most component logic)
- [ ] ABDM integration (India's national health data network)

---

## 10. Important Notes & Gotchas

**`misc.js` is dead code.** It contains the original combined pricing/calls/AI routers from an earlier session. Those have been properly split into `pricing.js`, `calls.js`, and `ai.js`. `misc.js` is NOT mounted in `index.js` and can be deleted safely.

**Supabase RLS is enabled but policies are not written.** The schema enables Row Level Security on all tables, but the backend uses the service key which bypasses RLS entirely. This is fine for MVP. Before going to production, write proper RLS policies per role.

**Daily.co in dev mode.** If `DAILY_API_KEY` is not set, `calls.js` generates a mock room URL and logs to console. The video iframe won't connect but the rest of the flow works.

**MSG91 in dev mode.** If `MSG91_API_KEY` is not set, the OTP is returned in the API response body (`dev_otp` field) and printed to the backend console. Never leave this behaviour on in production.

**`claudeService.js` uses `claude-sonnet-4-6`.** If you want to reduce cost during development, swap to `claude-haiku-4-5-20251001` temporarily. Switch back to Sonnet for production — medical reasoning quality matters.

**File uploads go to Supabase Storage.** The bucket name defaults to `mediflow-reports`. Create this bucket in your Supabase dashboard before testing file uploads, and set it to private (access via signed URLs).

---

## 11. Folder Structure (copy-paste ready)

```
mediflow/
├── backend/
│   ├── package.json
│   └── src/
│       ├── index.js
│       ├── lib/supabase.js
│       ├── middleware/
│       │   ├── auth.js
│       │   └── errorHandler.js
│       ├── routes/
│       │   ├── ai.js
│       │   ├── appointments.js
│       │   ├── auth.js
│       │   ├── billing.js
│       │   ├── calls.js
│       │   ├── misc.js           ← dead code, can delete
│       │   ├── patients.js
│       │   ├── prescriptions.js
│       │   ├── pricing.js
│       │   └── records.js
│       └── services/
│           └── claudeService.js
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── styles/globals.css
│       ├── lib/api.js
│       ├── store/authStore.js
│       ├── components/
│       │   └── layout/RoleLayout.jsx
│       └── pages/
│           ├── LoginPage.jsx
│           ├── patient/
│           │   ├── Dashboard.jsx
│           │   ├── Appointments.jsx
│           │   ├── Records.jsx
│           │   ├── Prescriptions.jsx
│           │   ├── Bills.jsx
│           │   ├── AICheck.jsx
│           │   └── Emergency.jsx
│           ├── doctor/
│           │   ├── Dashboard.jsx
│           │   ├── Queue.jsx
│           │   ├── PatientView.jsx
│           │   ├── Prescribe.jsx
│           │   └── Calls.jsx
│           ├── receptionist/
│           │   ├── Dashboard.jsx
│           │   ├── Register.jsx
│           │   ├── Tokens.jsx
│           │   └── Billing.jsx
│           └── admin/
│               ├── Dashboard.jsx
│               ├── Analytics.jsx
│               ├── Pricing.jsx
│               └── Staff.jsx
└── docs/
    ├── BLUEPRINT.md
    ├── schema.sql
    └── ENV_TEMPLATE.md
```

---

## 12. Third-Party Accounts Needed

| Service | What for | Free tier |
|---------|---------|-----------|
| [supabase.com](https://supabase.com) | Database, Auth, Storage | 500MB DB, 1GB storage |
| [daily.co](https://dashboard.daily.co) | Video calls | 10,000 min/month |
| [console.anthropic.com](https://console.anthropic.com) | Claude AI API | Pay-per-use, ~$3/1M tokens |
| [msg91.com](https://msg91.com) | OTP SMS (India) | Pay-per-SMS, ~₹0.20/OTP |
| [vercel.com](https://vercel.com) | Frontend hosting | Free |
| [railway.app](https://railway.app) | Backend hosting | $5/month after trial |

---

*Handover brief generated: July 2026 | MediFlow v1.0 scaffold*
