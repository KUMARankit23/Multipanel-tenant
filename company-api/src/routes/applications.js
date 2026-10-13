const express = require('express');
const pool = require('../db/pool');
const { requireAuth, requireRole, COMPANY_ID } = require('../middleware/tenant');
const { writeAudit } = require('../helpers/audit');

const router = express.Router();
router.use(requireAuth);

// Valid status transitions — enforces the state machine
const TRANSITIONS = {
  draft:       ['submitted'],
  submitted:   ['under_review', 'approved', 'rejected', 'more_information_required'],
  under_review:['approved', 'rejected', 'more_information_required'],
  more_information_required: ['submitted', 'under_review'],
  approved:    [],
  rejected:    []
};

const STAFF_ROLES = ['company_admin', 'manager', 'officer', 'viewer'];

// GET /api/applications — staff sees all, customer sees own
router.get('/', async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;
  const offset = (page - 1) * limit;

  try {
    let conditions = ['a.company_id = $1'];
    let params = [COMPANY_ID];
    let i = 2;

    // Customers only see their own applications
    if (req.user.role === 'customer') {
      conditions.push(`a.customer_id = $${i++}`);
      params.push(req.user.id);
    }
    if (status) {
      conditions.push(`a.status = $${i++}`);
      params.push(status);
    }

    // Add limit and offset
    const limitParam = i++;
    const offsetParam = i++;

    const result = await pool.query(
      `SELECT a.id, a.status, a.loan_amount, a.loan_purpose, a.emi_amount, a.loan_tenure_months,
              a.created_at, a.updated_at, a.decided_at, a.decision_note,
              c.full_name AS customer_name, c.email AS customer_email, c.monthly_salary
       FROM applications a
       LEFT JOIN customers c ON a.customer_id = c.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY a.created_at DESC
       LIMIT $${limitParam} OFFSET $${offsetParam}`,
      [...params, limit, offset]
    );

    // Total count - count conditions without limit/offset
    const countParams = params.slice();
    const countResult = await pool.query(
      `SELECT COUNT(*) FROM applications a WHERE ${conditions.join(' AND ')}`,
      countParams
    );

    res.json({
      data: result.rows,
      total: parseInt(countResult.rows[0]?.count || 0),
      page: parseInt(page),
      limit: parseInt(limit)
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/applications/:id
router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT a.*, c.full_name AS customer_name, c.email AS customer_email,
              c.phone AS customer_phone, c.employee_id, c.department, c.designation, c.monthly_salary
       FROM applications a
       JOIN customers c ON a.customer_id = c.id
       WHERE a.id = $1 AND a.company_id = $2`,
      [req.params.id, COMPANY_ID]
    );
    const app = result.rows[0];
    if (!app) return res.status(404).json({ error: 'Application not found' });

    // Customer can only see their own
    if (req.user.role === 'customer' && app.customer_id !== req.user.id) {
      return res.status(404).json({ error: 'Application not found' });
    }

    // Get status history
    const history = await pool.query(
      `SELECT h.from_status, h.to_status, h.note, h.created_at,
              u.full_name AS changed_by_name
       FROM application_status_history h
       LEFT JOIN users u ON h.changed_by = u.id
       WHERE h.application_id = $1
       ORDER BY h.created_at ASC`,
      [req.params.id]
    );

    // Get documents
    const docs = await pool.query(
      `SELECT id, original_name, mime_type, size_bytes, uploaded_at
       FROM documents WHERE application_id = $1`,
      [req.params.id]
    );

    res.json({ ...app, history: history.rows, documents: docs.rows });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/applications — customer creates draft
router.post('/', requireRole('customer'), async (req, res) => {
  const { loan_amount, loan_purpose, loan_tenure_months, notes } = req.body;
  if (!loan_amount || !loan_purpose) {
    return res.status(400).json({ error: 'loan_amount and loan_purpose are required' });
  }
  try {
    const result = await pool.query(
      `INSERT INTO applications (company_id, customer_id, status, loan_amount, loan_purpose, loan_tenure_months, notes)
       VALUES ($1, $2, 'draft', $3, $4, $5, $6)
       RETURNING id, status, loan_amount, loan_purpose, created_at`,
      [COMPANY_ID, req.user.id, loan_amount, loan_purpose, loan_tenure_months || null, notes || null]
    );
    const app = result.rows[0];

    await pool.query(
      `INSERT INTO application_status_history (company_id, application_id, from_status, to_status, changed_by, changed_by_role)
       VALUES ($1, $2, NULL, 'draft', $3, 'customer')`,
      [COMPANY_ID, app.id, req.user.id]
    );

    res.status(201).json(app);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/applications/:id — customer edits draft
router.put('/:id', requireRole('customer'), async (req, res) => {
  const { loan_amount, loan_purpose, loan_tenure_months, notes } = req.body;
  try {
    const result = await pool.query(
      `UPDATE applications SET
        loan_amount = COALESCE($1, loan_amount),
        loan_purpose = COALESCE($2, loan_purpose),
        loan_tenure_months = COALESCE($3, loan_tenure_months),
        notes = COALESCE($4, notes),
        updated_at = NOW()
       WHERE id = $5 AND company_id = $6 AND customer_id = $7 AND status = 'draft'
       RETURNING id, status, loan_amount, loan_purpose, updated_at`,
      [loan_amount, loan_purpose, loan_tenure_months, notes, req.params.id, COMPANY_ID, req.user.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Application not found or not editable' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/applications/:id/submit — customer submits
router.post('/:id/submit', requireRole('customer'), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await client.query(
      `SELECT * FROM applications WHERE id = $1 AND company_id = $2 AND customer_id = $3`,
      [req.params.id, COMPANY_ID, req.user.id]
    );
    const app = r.rows[0];
    if (!app) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Not found' }); }
    if (app.status !== 'draft') { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Only drafts can be submitted' }); }

    await client.query(
      `UPDATE applications SET status = 'submitted', updated_at = NOW() WHERE id = $1`,
      [app.id]
    );
    await client.query(
      `INSERT INTO application_status_history (company_id, application_id, from_status, to_status, changed_by, changed_by_role)
       VALUES ($1, $2, 'draft', 'submitted', $3, 'customer')`,
      [COMPANY_ID, app.id, req.user.id]
    );
    await client.query('COMMIT');
    res.json({ message: 'Application submitted', id: app.id });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
});

// POST /api/applications/:id/decision — staff makes a decision
router.post('/:id/decision', requireRole('company_admin', 'manager', 'officer'), async (req, res) => {
  const { action, note } = req.body; // action: approve | reject | review | more_info
  if (!action) return res.status(400).json({ error: 'action is required' });

  const ACTION_MAP = {
    approve:   'approved',
    reject:    'rejected',
    review:    'under_review',
    more_info: 'more_information_required'
  };

  const newStatus = ACTION_MAP[action];
  if (!newStatus) return res.status(400).json({ error: 'Invalid action. Use: approve, reject, review, more_info' });

  // Officers cannot approve/reject — only review and more_info
  if (req.user.role === 'officer' && ['approve', 'reject'].includes(action)) {
    return res.status(403).json({ error: 'Officers cannot approve or reject applications' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await client.query(
      `SELECT * FROM applications WHERE id = $1 AND company_id = $2`,
      [req.params.id, COMPANY_ID]
    );
    const app = r.rows[0];
    if (!app) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Not found' }); }

    const allowed = TRANSITIONS[app.status] || [];
    if (!allowed.includes(newStatus)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: `Cannot move from ${app.status} to ${newStatus}` });
    }

    const isDecision = ['approved', 'rejected'].includes(newStatus);
    await client.query(
      `UPDATE applications SET
        status = $1,
        decided_by = $2,
        decided_at = $3,
        decision_note = $4,
        updated_at = NOW()
       WHERE id = $5`,
      [newStatus, isDecision ? req.user.id : null, isDecision ? new Date() : null, note || null, app.id]
    );

    await client.query(
      `INSERT INTO application_status_history
        (company_id, application_id, from_status, to_status, changed_by, changed_by_role, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [COMPANY_ID, app.id, app.status, newStatus, req.user.id, req.user.role, note || null]
    );

    await writeAudit({ actorId: req.user.id, actorRole: req.user.role,
      action: `APPLICATION_${newStatus.toUpperCase()}`, resourceType: 'application',
      resourceId: app.id, client });

    await client.query('COMMIT');
    res.json({ message: `Application ${newStatus}`, status: newStatus });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
});

module.exports = router;
