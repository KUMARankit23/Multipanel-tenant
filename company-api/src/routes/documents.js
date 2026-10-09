const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const pool = require('../db/pool');
const { requireAuth, COMPANY_ID } = require('../middleware/tenant');

const router = express.Router();
router.use(requireAuth);

const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

// Ensure upload dir exists
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, `${uuidv4()}${path.extname(file.originalname)}`)
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_SIZE },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_TYPES.includes(file.mimetype)) return cb(null, true);
    cb(new Error('Only PDF, JPG and PNG files are allowed'));
  }
});

// POST /api/documents/:applicationId — upload document
router.post('/:applicationId', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  try {
    // Verify the application belongs to this company and this customer (if customer)
    const appResult = await pool.query(
      `SELECT id, customer_id FROM applications WHERE id = $1 AND company_id = $2`,
      [req.params.applicationId, COMPANY_ID]
    );
    const app = appResult.rows[0];
    if (!app) {
      fs.unlinkSync(req.file.path);
      return res.status(404).json({ error: 'Application not found' });
    }
    if (req.user.role === 'customer' && app.customer_id !== req.user.id) {
      fs.unlinkSync(req.file.path);
      return res.status(403).json({ error: 'Forbidden' });
    }

    const result = await pool.query(
      `INSERT INTO documents (company_id, application_id, customer_id, original_name, stored_name, mime_type, size_bytes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, original_name, mime_type, size_bytes, uploaded_at`,
      [COMPANY_ID, app.id, app.customer_id, req.file.originalname,
       req.file.filename, req.file.mimetype, req.file.size]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (req.file?.path) fs.unlinkSync(req.file.path);
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/documents/:applicationId/:documentId — download document
router.get('/:applicationId/:documentId', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT d.*, a.customer_id FROM documents d
       JOIN applications a ON d.application_id = a.id
       WHERE d.id = $1 AND d.application_id = $2 AND d.company_id = $3`,
      [req.params.documentId, req.params.applicationId, COMPANY_ID]
    );
    const doc = result.rows[0];
    if (!doc) return res.status(404).json({ error: 'Document not found' });

    // Customer can only download their own documents
    if (req.user.role === 'customer' && doc.customer_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const filePath = path.join(UPLOAD_DIR, doc.stored_name);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File not found on disk' });

    res.setHeader('Content-Type', doc.mime_type);
    res.setHeader('Content-Disposition', `attachment; filename="${doc.original_name}"`);
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Multer error handler
router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError || err.message) {
    return res.status(400).json({ error: err.message });
  }
  next(err);
});

module.exports = router;
