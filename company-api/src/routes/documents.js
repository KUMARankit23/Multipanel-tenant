const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const pool = require('../db/pool');
const { requireAuth, ROLES, COMPANY_ID } = require('../middleware/tenant');
const { writeAudit } = require('../helpers/audit');
const { fail, serverError, isUuid } = require('../helpers/http');

const router = express.Router();
router.use(requireAuth);

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './uploads');
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB
const MAX_DOCUMENTS_PER_APPLICATION = 10;
const DOCUMENT_TYPES = ['salary_slip', 'identity_proof', 'bank_statement', 'employment_letter', 'other'];

// Allowed types, the extension we store them under, and the file signature we require.
// The client-sent mimetype/extension are never trusted on their own.
const FILE_TYPES = {
  'application/pdf': { ext: '.pdf', magic: [0x25, 0x50, 0x44, 0x46] },        // %PDF
  'image/jpeg':      { ext: '.jpg', magic: [0xff, 0xd8, 0xff] },
  'image/png':       { ext: '.png', magic: [0x89, 0x50, 0x4e, 0x47] }
};

// Documents can only be added or removed while the employee can still change the application.
const EDITABLE_STATUSES = ['draft', 'more_information_required'];

class UploadError extends Error {}

if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  // Server-generated name; extension comes from the validated type, not the upload.
  filename: (req, file, cb) => cb(null, `${uuidv4()}${FILE_TYPES[file.mimetype]?.ext || ''}`)
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_SIZE, files: 1 },
  fileFilter: (req, file, cb) => {
    if (FILE_TYPES[file.mimetype]) return cb(null, true);
    cb(new UploadError('Only PDF, JPG and PNG files are allowed'));
  }
});

function removeFile(p) {
  if (p) fs.unlink(p, () => {});
}

function matchesSignature(filePath, mimetype) {
  const { magic } = FILE_TYPES[mimetype];
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(magic.length);
    fs.readSync(fd, buf, 0, magic.length, 0);
    return magic.every((b, i) => buf[i] === b);
  } finally {
    fs.closeSync(fd);
  }
}

// POST /api/documents/:applicationId — an employee uploads to their own application
// multipart fields: file (required), document_type (optional, default "other")
router.post('/:applicationId', (req, res, next) => {
  if (req.user.role !== ROLES.EMPLOYEE) {
    return fail(res, 403, 'FORBIDDEN', 'Only the applicant can upload documents');
  }
  if (!isUuid(req.params.applicationId)) return fail(res, 404, 'NOT_FOUND', 'Application not found');
  next();
}, upload.single('file'), async (req, res) => {
  if (!req.file) return fail(res, 400, 'VALIDATION_ERROR', 'No file uploaded');
  const documentType = typeof req.body?.document_type === 'string' && req.body.document_type ? req.body.document_type : 'other';
  if (!DOCUMENT_TYPES.includes(documentType)) {
    removeFile(req.file.path);
    return fail(res, 400, 'VALIDATION_ERROR', `document_type must be one of: ${DOCUMENT_TYPES.join(', ')}`);
  }

  try {
    if (!matchesSignature(req.file.path, req.file.mimetype)) {
      removeFile(req.file.path);
      return fail(res, 400, 'INVALID_FILE', 'File content does not match its type');
    }

    const appResult = await pool.query(
      `SELECT id, customer_id, status FROM applications WHERE id = $1 AND company_id = $2 AND customer_id = $3`,
      [req.params.applicationId, COMPANY_ID, req.user.id]
    );
    const app = appResult.rows[0];
    if (!app) { removeFile(req.file.path); return fail(res, 404, 'NOT_FOUND', 'Application not found'); }
    if (!EDITABLE_STATUSES.includes(app.status)) {
      removeFile(req.file.path);
      return fail(res, 409, 'INVALID_STATE', 'Documents can no longer be added to this application');
    }
    const count = await pool.query('SELECT COUNT(*) FROM documents WHERE application_id = $1', [app.id]);
    if (parseInt(count.rows[0].count, 10) >= MAX_DOCUMENTS_PER_APPLICATION) {
      removeFile(req.file.path);
      return fail(res, 409, 'LIMIT_REACHED', `At most ${MAX_DOCUMENTS_PER_APPLICATION} documents per application`);
    }

    const result = await pool.query(
      `INSERT INTO documents (company_id, application_id, customer_id, original_name, stored_name, mime_type, size_bytes, document_type)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, original_name, document_type, mime_type, size_bytes, uploaded_at`,
      [COMPANY_ID, app.id, app.customer_id, path.basename(req.file.originalname).slice(0, 255),
       req.file.filename, req.file.mimetype, req.file.size, documentType]
    );
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'DOCUMENT_UPLOADED',
      resourceType: 'document', resourceId: result.rows[0].id,
      detail: { application_id: app.id, document_type: documentType, mime_type: req.file.mimetype, size_bytes: req.file.size }, req });

    res.status(201).json(result.rows[0]);
  } catch (err) {
    removeFile(req.file?.path);
    serverError(res, err, 'upload document');
  }
});

// DELETE /api/documents/:applicationId/:documentId — the applicant removes a document
// while the application is still editable (e.g. uploaded the wrong file).
router.delete('/:applicationId/:documentId', async (req, res) => {
  const { applicationId, documentId } = req.params;
  if (req.user.role !== ROLES.EMPLOYEE) return fail(res, 403, 'FORBIDDEN', 'Only the applicant can remove documents');
  if (!isUuid(applicationId) || !isUuid(documentId)) return fail(res, 404, 'NOT_FOUND', 'Document not found');
  try {
    const found = await pool.query(
      `SELECT d.id, d.stored_name, a.status
         FROM documents d JOIN applications a ON d.application_id = a.id
        WHERE d.id = $1 AND d.application_id = $2 AND d.company_id = $3 AND a.customer_id = $4`,
      [documentId, applicationId, COMPANY_ID, req.user.id]);
    const doc = found.rows[0];
    if (!doc) return fail(res, 404, 'NOT_FOUND', 'Document not found');
    if (!EDITABLE_STATUSES.includes(doc.status)) {
      return fail(res, 409, 'INVALID_STATE', 'Documents can no longer be removed from this application');
    }
    await pool.query('DELETE FROM documents WHERE id = $1', [doc.id]);
    removeFile(path.join(UPLOAD_DIR, path.basename(doc.stored_name)));
    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'DOCUMENT_DELETED',
      resourceType: 'document', resourceId: doc.id, detail: { application_id: applicationId }, req });
    res.json({ message: 'Document removed' });
  } catch (err) {
    serverError(res, err, 'delete document');
  }
});

// GET /api/documents/:applicationId/:documentId — authorised download
//   1. authenticated (router-level)  2. document exists  3. it belongs to the requested application
//   4. the application belongs to this company  5. employee owns it, or caller is this company's HR
router.get('/:applicationId/:documentId', async (req, res) => {
  const { applicationId, documentId } = req.params;
  if (!isUuid(applicationId) || !isUuid(documentId)) return fail(res, 404, 'NOT_FOUND', 'Document not found');

  try {
    const result = await pool.query(
      `SELECT d.id, d.original_name, d.stored_name, d.mime_type, a.customer_id, a.status AS application_status
         FROM documents d
         JOIN applications a ON d.application_id = a.id AND a.company_id = d.company_id
        WHERE d.id = $1 AND d.application_id = $2 AND d.company_id = $3`,
      [documentId, applicationId, COMPANY_ID]
    );
    const doc = result.rows[0];
    const allowed = doc && (
      (req.user.role === ROLES.EMPLOYEE && doc.customer_id === req.user.id) ||
      (req.user.role === ROLES.HR && doc.application_status !== 'draft'));
    if (!allowed) return fail(res, 404, 'NOT_FOUND', 'Document not found');

    // stored_name is server-generated; basename() is defence in depth against path traversal.
    const filePath = path.join(UPLOAD_DIR, path.basename(doc.stored_name));
    if (!fs.existsSync(filePath)) return fail(res, 404, 'NOT_FOUND', 'Document not found');

    await writeAudit({ actorId: req.user.id, actorRole: req.user.role, action: 'DOCUMENT_DOWNLOADED',
      resourceType: 'document', resourceId: doc.id, detail: { application_id: applicationId }, req });

    res.setHeader('Content-Type', doc.mime_type);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition',
      `attachment; filename="document${path.extname(doc.stored_name)}"; filename*=UTF-8''${encodeURIComponent(doc.original_name)}`);
    fs.createReadStream(filePath).on('error', () => res.destroy()).pipe(res);
  } catch (err) {
    serverError(res, err, 'download document');
  }
});

// Upload errors (size limit, disallowed type) are safe to show; anything else is not.
router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large (max 5 MB)' : 'Invalid upload';
    return fail(res, 400, 'INVALID_FILE', msg);
  }
  if (err instanceof UploadError) return fail(res, 400, 'INVALID_FILE', err.message);
  next(err);
});

module.exports = router;
