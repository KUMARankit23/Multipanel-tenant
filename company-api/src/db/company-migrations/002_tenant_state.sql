-- 002_tenant_state
-- One-row table the control plane flips to suspend / resume a company. The company API reads
-- it on every request, so suspension blocks new activity without deleting any data.

CREATE TABLE IF NOT EXISTS tenant_state (
  id           BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
  suspended    BOOLEAN NOT NULL DEFAULT false,
  suspended_at TIMESTAMPTZ,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO tenant_state (id) VALUES (true) ON CONFLICT DO NOTHING;
