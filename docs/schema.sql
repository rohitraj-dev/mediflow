-- MediFlow Supabase schema
-- This script creates all core tables for the backend and enables Row Level Security on every table.
-- The backend uses a Supabase service-role client, so RLS is bypassed by the server.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
CREATE TYPE user_role AS ENUM ('patient', 'doctor', 'receptionist', 'admin');
CREATE TYPE appointment_status AS ENUM ('booked', 'waiting', 'in_progress', 'completed', 'cancelled', 'no_show');
CREATE TYPE appointment_type AS ENUM ('walk_in', 'teleconsult', 'follow_up');
CREATE TYPE test_category AS ENUM ('cbc', 'lipid_profile', 'lft', 'kft', 'thyroid', 'xray', 'ultrasound', 'ecg', 'radiology', 'pathology', 'other');
CREATE TYPE test_status AS ENUM ('ordered', 'completed', 'cancelled');
CREATE TYPE service_category AS ENUM ('consultation', 'lab', 'imaging', 'package', 'other');
CREATE TYPE payment_status AS ENUM ('pending', 'completed', 'failed');
CREATE TYPE payment_method AS ENUM ('cash', 'card', 'upi', 'insurance', 'net_banking', 'wallet', 'other');
CREATE TYPE call_type AS ENUM ('emergency', 'consultation', 'follow_up');
CREATE TYPE call_status AS ENUM ('active', 'completed', 'cancelled');
CREATE TYPE ai_type AS ENUM ('symptom_check', 'diagnosis_assist', 'drug_check', 'report_summary');
CREATE TYPE gender_type AS ENUM ('male', 'female', 'other', 'prefer_not_to_say');

-- Users table
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  role user_role NOT NULL DEFAULT 'patient',
  abha_id TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Patients table
CREATE TABLE patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  dob DATE,
  gender gender_type,
  blood_group TEXT,
  allergies TEXT[],
  chronic_conditions TEXT[],
  insurance TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;

-- Doctors table
CREATE TABLE doctors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  specialization TEXT,
  qualification TEXT,
  reg_number TEXT UNIQUE,
  consultation_fee NUMERIC(10,2) NOT NULL DEFAULT 0,
  available_days TEXT[],
  is_available_for_emergency BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE doctors ENABLE ROW LEVEL SECURITY;

-- Appointments table
CREATE TABLE appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status appointment_status NOT NULL DEFAULT 'booked',
  token_number INTEGER,
  appointment_type appointment_type NOT NULL DEFAULT 'walk_in',
  chief_complaint TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;

-- Prescriptions table
CREATE TABLE prescriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
  medicines JSONB NOT NULL,
  diagnosis TEXT,
  advice TEXT,
  followup_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE prescriptions ENABLE ROW LEVEL SECURITY;

-- Test records table
CREATE TABLE test_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  test_name TEXT NOT NULL,
  test_category test_category,
  notes TEXT,
  status test_status NOT NULL DEFAULT 'ordered',
  report_url TEXT,
  report_summary TEXT,
  result_values JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE test_records ENABLE ROW LEVEL SECURITY;

-- Services pricing table
CREATE TABLE services_pricing (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category service_category NOT NULL,
  base_price NUMERIC(10,2) NOT NULL,
  gst_percent NUMERIC(5,2) NOT NULL DEFAULT 18,
  insurance_covered BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE services_pricing ENABLE ROW LEVEL SECURITY;

-- Billing table
CREATE TABLE bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  items JSONB NOT NULL,
  subtotal NUMERIC(10,2) NOT NULL,
  gst_percent NUMERIC(5,2) NOT NULL DEFAULT 18,
  gst_total NUMERIC(10,2) NOT NULL,
  discount NUMERIC(10,2) NOT NULL DEFAULT 0,
  total NUMERIC(10,2) NOT NULL,
  payment_status payment_status NOT NULL DEFAULT 'pending',
  payment_method payment_method,
  payment_date TIMESTAMPTZ,
  invoice_number TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE bills ENABLE ROW LEVEL SECURITY;

-- Live calls table
CREATE TABLE live_calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_url TEXT NOT NULL,
  room_name TEXT NOT NULL,
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  call_type call_type NOT NULL,
  status call_status NOT NULL DEFAULT 'active',
  notes TEXT,
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE live_calls ENABLE ROW LEVEL SECURITY;

-- AI interactions table
CREATE TABLE ai_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID REFERENCES patients(id) ON DELETE SET NULL,
  doctor_id UUID REFERENCES doctors(id) ON DELETE SET NULL,
  type ai_type NOT NULL,
  input TEXT NOT NULL,
  output JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE ai_interactions ENABLE ROW LEVEL SECURITY;

-- Seed data for services_pricing
INSERT INTO services_pricing (id, name, category, base_price, gst_percent, insurance_covered, description, is_active)
VALUES
  (gen_random_uuid(), 'OPD Consultation', 'consultation', 500.00, 18, FALSE, 'General outpatient consultation with a physician.', TRUE),
  (gen_random_uuid(), 'CBC', 'lab', 300.00, 18, TRUE, 'Complete blood count.', TRUE),
  (gen_random_uuid(), 'Lipid Profile', 'lab', 800.00, 18, TRUE, 'Cholesterol and triglyceride panel.', TRUE),
  (gen_random_uuid(), 'LFT', 'lab', 700.00, 18, TRUE, 'Liver function test panel.', TRUE),
  (gen_random_uuid(), 'KFT', 'lab', 700.00, 18, TRUE, 'Kidney function test panel.', TRUE),
  (gen_random_uuid(), 'Thyroid', 'lab', 600.00, 18, TRUE, 'Thyroid hormone profile.', TRUE),
  (gen_random_uuid(), 'X-Ray', 'imaging', 500.00, 18, TRUE, 'Digital X-Ray imaging service.', TRUE),
  (gen_random_uuid(), 'Ultrasound', 'imaging', 1200.00, 18, FALSE, 'Diagnostic ultrasound scan.', TRUE),
  (gen_random_uuid(), 'ECG', 'imaging', 500.00, 18, TRUE, 'Electrocardiogram recording.', TRUE),
  (gen_random_uuid(), 'Basic Health Package', 'package', 2500.00, 18, FALSE, 'Basic health screening package.', TRUE),
  (gen_random_uuid(), 'Advanced Health Package', 'package', 5500.00, 18, FALSE, 'Comprehensive health check package.', TRUE),
  (gen_random_uuid(), 'Blood Sugar Test', 'lab', 250.00, 18, TRUE, 'Fasting blood glucose test.', TRUE),
  (gen_random_uuid(), 'HbA1c', 'lab', 400.00, 18, TRUE, 'Glycated hemoglobin test.', TRUE),
  (gen_random_uuid(), 'Vitamin D', 'lab', 900.00, 18, FALSE, 'Vitamin D deficiency screening.', TRUE),
  (gen_random_uuid(), 'Chest CT Scan', 'imaging', 3500.00, 18, FALSE, 'High-resolution chest computed tomography scan.', TRUE),
  (gen_random_uuid(), 'Urine Routine', 'lab', 200.00, 18, TRUE, 'Routine urine analysis.', TRUE);
