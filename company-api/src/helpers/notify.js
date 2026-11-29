const { COMPANY_ID } = require('../middleware/tenant');

// In-app notification for an employee. Pass the caller's transaction client so the notification
// commits (or rolls back) together with the change that caused it.
async function notify(db, { customerId, applicationId = null, type, title, body = null }) {
  await db.query(
    `INSERT INTO notifications (company_id, customer_id, application_id, type, title, body)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [COMPANY_ID, customerId, applicationId, type, title.slice(0, 200), body ? String(body).slice(0, 2000) : null]);
}

module.exports = { notify };
