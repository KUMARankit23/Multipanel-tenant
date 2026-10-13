require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const authRoutes = require('./routes/auth');
const companiesRoutes = require('./routes/companies');
const dashboardRoutes = require('./routes/dashboard');
const auditRoutes = require('./routes/audit');
const employeesRoutes = require('./routes/employees');
const loanApprovalsRoutes = require('./routes/loanApprovals');

const app = express();

// Security middleware
app.use(helmet());
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : '*',
  credentials: true
}));

// Rate limiting — disabled in development, active in production
const isDev = process.env.NODE_ENV !== 'production';
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 100000 : 200,
  standardHeaders: false,
  legacyHeaders: false,
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 100000 : 10,
  standardHeaders: false,
  legacyHeaders: false,
  message: { error: 'Too many login attempts, please try again later' }
});

app.use(limiter);
app.use(express.json({ limit: '1mb' }));

// Routes
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/companies', companiesRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/employees', employeesRoutes);
app.use('/api/loan-approvals', loanApprovalsRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'control-api', timestamp: new Date().toISOString() });
});

// 404
app.use((req, res) => {
  res.status(404).json({
    status: 'error',
    message: 'Endpoint not found',
    code: 'NOT_FOUND',
    timestamp: new Date().toISOString()
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    status: 'error',
    message: 'Internal server error',
    code: 'SERVER_ERROR',
    timestamp: new Date().toISOString()
  });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`Control API running on port ${PORT}`);
});
