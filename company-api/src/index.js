require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');

const authRoutes = require('./routes/auth');
const usersRoutes = require('./routes/users');
const applicationsRoutes = require('./routes/applications');
const documentsRoutes = require('./routes/documents');
const reportsRoutes = require('./routes/reports');
const auditRoutes = require('./routes/audit');
const employeesRoutes = require('./routes/employees');
const loanApplicationsRoutes = require('./routes/loanApplications');

const app = express();

const isDev = process.env.NODE_ENV !== 'production';
app.use(helmet());
app.use(cors({ origin: '*', credentials: true }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: isDev ? 100000 : 300, standardHeaders: false, legacyHeaders: false }));
app.use(express.json({ limit: '2mb' }));

// Routes
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, max: isDev ? 100000 : 20, standardHeaders: false, legacyHeaders: false }), authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/applications', applicationsRoutes);
app.use('/api/documents', documentsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/employees', employeesRoutes);
app.use('/api/loans', loanApplicationsRoutes);

// Health endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    company_id: process.env.COMPANY_ID,
    company_name: process.env.COMPANY_NAME,
    timestamp: new Date().toISOString()
  });
});

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 5001;
app.listen(PORT, () => {
  console.log(`Company API [${process.env.COMPANY_ID}] running on port ${PORT}`);
});
