# MediFlow — Smart Healthcare Platform

A startup-grade full-stack healthcare platform built for the Indian market.

MediFlow is designed to modernise outpatient care by bringing OPD queue management, appointment booking, billing, digital prescriptions, AI-assisted clinical workflows, and emergency video consults into a single platform. It supports patients, doctors, receptionists, and admins with secure role-based access, real-time token status, and healthcare-grade productivity tools.

## Live Demo

Coming soon

## Features

- OTP login for Indian mobile numbers
- Patient registration with ABHA ID support
- OPD queue management with live token system
- Digital prescriptions with PDF export
- GST-compliant billing and invoice generation
- AI symptom checker powered by Claude
- AI diagnosis assistant for clinicians
- Drug interaction checker for safer prescribing
- Lab report summariser with AI insights
- Emergency video calls via Daily.co

## Tech Stack

| Frontend | Backend | Database | AI | Video | SMS | PDF |
|---|---|---|---|---|---|---|
| React 18 + Vite | Node.js + Express | PostgreSQL + Supabase | Anthropic Claude | Daily.co | MSG91 | pdf-lib |

## User Roles

- **Patient** — book appointments, monitor queue tokens, view records and prescriptions, pay bills, use AI symptom check, and join emergency calls.
- **Doctor** — manage OPD queues, review patient history, write digital prescriptions, access AI diagnosis support, and conduct video consults.
- **Receptionist** — register patients, assign tokens, manage billing, and maintain service pricing.
- **Admin** — oversee analytics, revenue, staff, and full pricing management.

## Screenshots

Screenshots coming soon

## Getting Started

1. Run the database schema in Supabase:

```bash
# Paste and run:
docs/schema.sql
```

2. Start the backend:

```bash
cd backend
npm install
npm run dev
```

3. Start the frontend:

```bash
cd frontend
npm install
npm run dev
```

## Architecture

MediFlow is organised into three complementary phases:

- **Operations** — OPD queue, appointments, token management, and billing.
- **Records** — patient profiles, prescriptions, test records, and medical history.
- **AI + Live Care** — Claude-powered symptom checks, diagnosis assistance, drug checks, lab report summarisation, and Daily.co emergency video consults.
