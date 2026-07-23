import Anthropic from '@anthropic-ai/sdk';
import { supabase } from '../lib/supabase.js';
import dotenv from 'dotenv';

dotenv.config();

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// Swap to 'claude-haiku-4-5-20251001' during dev to cut cost.
// Switch back to sonnet for production — medical reasoning quality matters.
const MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-4-6';

/**
 * Strips markdown code fences and parses JSON. Falls back to a
 * structured error object instead of throwing, so a malformed
 * model response never crashes a route.
 */
function safeParseJSON(text) {
  try {
    const cleaned = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
    return JSON.parse(cleaned);
  } catch (err) {
    console.error('[claudeService] Failed to parse model JSON:', text?.slice(0, 300));
    return { error: 'AI response could not be parsed', raw: text };
  }
}

async function callClaude(systemPrompt, userPrompt, maxTokens = 1024) {
  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
  });

  const textBlock = response.content.find((b) => b.type === 'text');
  return textBlock ? textBlock.text : '';
}

/**
 * Logs every AI interaction to ai_interactions for audit purposes.
 * Never blocks or throws on logging failure — logging is best-effort.
 */
async function logInteraction({ patientId, doctorId, type, input, output }) {
  try {
    await supabase.from('ai_interactions').insert({
      patient_id: patientId || null,
      doctor_id: doctorId || null,
      type,
      input,
      output,
    });
  } catch (err) {
    console.error('[claudeService] Failed to log ai_interaction:', err.message);
  }
}

const SYMPTOM_CHECK_SYSTEM = `You are a medical triage assistant for MediFlow, an Indian healthcare platform.
Given a patient's described symptoms, age, and gender, respond with STRICT JSON ONLY — no markdown, no preamble, no explanation outside the JSON object.

Output schema:
{
  "triage_level": "emergency" | "urgent" | "routine" | "self_care",
  "possible_conditions": [string, ...],   // max 5, plain language, non-diagnostic phrasing ("may be consistent with...")
  "recommended_specialist": string,        // e.g. "General Physician", "Cardiologist"
  "red_flags": [string, ...],              // symptoms that would warrant immediate ER visit, empty array if none
  "advice": string                         // 1-2 sentences, plain language, always recommend seeing a doctor for confirmation
}

Never provide a definitive diagnosis. Always err toward a higher triage level when symptoms are ambiguous or could indicate a serious condition.`;

async function symptomCheck({ symptoms, age, gender, patientId }) {
  const userPrompt = `Patient age: ${age}. Gender: ${gender}. Reported symptoms: ${symptoms}`;
  const raw = await callClaude(SYMPTOM_CHECK_SYSTEM, userPrompt);
  const result = safeParseJSON(raw);
  await logInteraction({ patientId, type: 'symptom_check', input: userPrompt, output: result });
  return result;
}

const DIAGNOSIS_ASSIST_SYSTEM = `You are a clinical decision-support assistant for doctors on MediFlow, an Indian healthcare platform.
Given a doctor's clinical notes (chief complaint, history, vitals, exam findings), respond with STRICT JSON ONLY.

Output schema:
{
  "differential_diagnoses": [
    { "condition": string, "likelihood": "high" | "medium" | "low", "reasoning": string }
  ],
  "recommended_tests": [string, ...],
  "recommended_next_steps": string
}

This is a decision-support aid for a licensed physician, not a replacement for clinical judgement. Be concise and clinically grounded.`;

async function diagnosisAssist({ clinicalNotes, doctorId, patientId }) {
  const raw = await callClaude(DIAGNOSIS_ASSIST_SYSTEM, clinicalNotes);
  const result = safeParseJSON(raw);
  await logInteraction({ patientId, doctorId, type: 'diagnosis_assist', input: clinicalNotes, output: result });
  return result;
}

const DRUG_CHECK_SYSTEM = `You are a pharmacology safety checker for MediFlow, an Indian healthcare platform.
Given a list of medicines (name, dosage, frequency) being prescribed together, and optionally the patient's known allergies and chronic conditions, respond with STRICT JSON ONLY.

Output schema:
{
  "interactions_found": boolean,
  "interactions": [
    { "drugs": [string, string], "severity": "severe" | "moderate" | "mild", "description": string }
  ],
  "contraindications": [
    { "drug": string, "reason": string }
  ],
  "overall_recommendation": string
}

If no medicines are provided or the list has one item, return interactions_found: false with empty arrays.`;

async function drugCheck({ medicines, allergies, chronicConditions, doctorId, patientId }) {
  const userPrompt = `Medicines: ${JSON.stringify(medicines)}\nKnown allergies: ${JSON.stringify(allergies || [])}\nChronic conditions: ${JSON.stringify(chronicConditions || [])}`;
  const raw = await callClaude(DRUG_CHECK_SYSTEM, userPrompt);
  const result = safeParseJSON(raw);
  await logInteraction({ patientId, doctorId, type: 'drug_check', input: userPrompt, output: result });
  return result;
}

const REPORT_SUMMARY_SYSTEM = `You are a patient-facing lab report translator for MediFlow, an Indian healthcare platform.
Given raw lab result values (test name and values, possibly with reference ranges), respond with STRICT JSON ONLY.

Output schema:
{
  "plain_summary": string,      // 2-4 sentences, no jargon, written for a non-medical patient
  "flagged_values": [
    { "test": string, "value": string, "status": "normal" | "low" | "high", "meaning": string }
  ],
  "suggested_followup": string  // e.g. "Discuss these results with your doctor at your next visit"
}

Always recommend discussing results with the treating doctor. Never suggest stopping or starting medication.`;

async function reportSummary({ testName, resultValues, patientId }) {
  const userPrompt = `Test: ${testName}\nResult values: ${JSON.stringify(resultValues)}`;
  const raw = await callClaude(REPORT_SUMMARY_SYSTEM, userPrompt);
  const result = safeParseJSON(raw);
  await logInteraction({ patientId, type: 'report_summary', input: userPrompt, output: result });
  return result;
}

export const claudeService = {
  symptomCheck,
  diagnosisAssist,
  drugCheck,
  reportSummary,
};

export default claudeService;
