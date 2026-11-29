require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { randomUUID } = require('crypto');

// Fail fast on a mis-configured company instance rather than serving with a weak/shared secret.
if (!process.env.COMPANY_ID) { console.error('COMPANY_ID is not set'); process.exit(1); }
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET must be set to a unique value of at least 32 characters'); process.exit(1);
}

const { fail } = require('./helpers/http');
const { tenantGate } = require('./middleware/tenantGate');
const authRoutes = require('./routes/auth');
const usersRoutes = require('./routes/users');
const applicationsRoutes = require('./routes/applications');
const documentsRoutes = require('./routes/documents');
const reportsRoutes = require('./routes/reports');
const auditRoutes = require('./routes/audit');
const employeesRoutes = require('./routes/employees');
const profileRoutes = require('./routes/profile');
const notificationsRoutes = require('./routes/notifications');
const policyRoutes = require('./routes/policy');
const repaymentsRoutes = require('./routes/repayments');

const app = express();
const isDev = process.env.NODE_ENV !== 'production';

// Correlation id for audit entries and support requests.
app.use((req, res, next) => {
  req.id = randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
});

app.use(helmet());

// CORS: allow only the origins listed in ALLOWED_ORIGINS (comma-separated). If unset, development
// reflects any origin and production allows none.
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
if (!allowedOrigins.length && isDev) console.warn('ALLOWED_ORIGINS not set: allowing any origin (development only)');
app.use(cors({
  origin: allowedOrigins.length ? allowedOrigins : isDev,
  credentials: true
}));

app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: isDev ? 100000 : 300, standardHeaders: false, legacyHeaders: false }));
app.use(express.json({ limit: '1mb' }));

app.use('/api', tenantGate);
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, max: isDev ? 100000 : 20, standardHeaders: false, legacyHeaders: false }), authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/applications', applicationsRoutes);
app.use('/api/documents', documentsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/employees', employeesRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/policy', policyRoutes);
app.use('/api/repayments', repaymentsRoutes);
// Aggregate counts for the control plane (shared-key protected; disabled unless INTERNAL_METRICS_KEY is set).
// Deliberately outside the suspension gate so the Super Admin still sees a suspended company's figures.
app.use('/internal', require('./routes/internal'));

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    company_id: process.env.COMPANY_ID,
    company_name: process.env.COMPANY_NAME,
    timestamp: new Date().toISOString()
  });
});

app.use((req, res) => fail(res, 404, 'NOT_FOUND', 'Not found'));
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return fail(res, 400, 'INVALID_JSON', 'Malformed JSON body');
  if (err.type === 'entity.too.large') return fail(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body too large');
  console.error(`[${req.id}]`, err);
  fail(res, 500, 'SERVER_ERROR', 'Internal server error');
});

const PORT = process.env.PORT || 5001;
app.listen(PORT, () => {
  console.log(`Company API [${process.env.COMPANY_ID}] running on port ${PORT}`);
});
