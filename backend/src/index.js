import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { errorHandler } from './middleware/errorHandler.js';
import authRouter from './routes/auth.js';
import patientsRouter from './routes/patients.js';
import appointmentsRouter from './routes/appointments.js';
import recordsRouter from './routes/records.js';
import prescriptionsRouter from './routes/prescriptions.js';
import billingRouter from './routes/billing.js';
import pricingRouter from './routes/pricing.js';
import staffRouter from './routes/staff.js';
import callsRouter from './routes/calls.js';
import aiRouter from './routes/ai.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// Middleware
app.use(cors({ origin: FRONTEND_URL, credentials: true }));
app.use(express.json());

// Routes
app.use('/api/auth', authRouter);
app.use('/api/patients', patientsRouter);
app.use('/api/appointments', appointmentsRouter);
app.use('/api/records', recordsRouter);
app.use('/api/prescriptions', prescriptionsRouter);
app.use('/api/billing', billingRouter);
app.use('/api/pricing', pricingRouter);
app.use('/api/staff', staffRouter);
app.use('/api/calls', callsRouter);
app.use('/api/ai', aiRouter);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Error handler (must be last)
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[server] listening on http://localhost:${PORT}`);
  console.log(`[server] CORS origin: ${FRONTEND_URL}`);
});
