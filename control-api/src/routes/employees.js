const express = require('express');
const { requireSuperAdmin } = require('../middleware/auth');

const router = express.Router();
router.use(requireSuperAdmin);

// Mock function to get company API pool (in real implementation, query company's isolated DB)
async function getCompanyEmployees(companyId) {
  // This would connect to the specific company's database
  // For now, returning mock data that matches the seeded structure
  const employees = [
    {
      id: 'emp-1',
      full_name: 'Rajesh Kumar',
      email: 'rajesh.kumar@co1.com',
      employee_id: 'EMP001',
      designation: 'Senior Developer',
      department: 'IT',
      phone: '9876543210',
      monthly_salary: 85000,
      date_of_birth: '1990-05-15',
      pan_number: 'ABCDE1234F',
    },
    {
      id: 'emp-2',
      full_name: 'Priya Sharma',
      email: 'priya.sharma@co1.com',
      employee_id: 'EMP002',
      designation: 'HR Manager',
      department: 'HR',
      phone: '9876543211',
      monthly_salary: 65000,
      date_of_birth: '1992-03-20',
      pan_number: 'BCDEF1234G',
    },
    {
      id: 'emp-3',
      full_name: 'Anil Singh',
      email: 'anil.singh@co1.com',
      employee_id: 'EMP003',
      designation: 'Accountant',
      department: 'Finance',
      phone: '9876543212',
      monthly_salary: 55000,
      date_of_birth: '1988-07-10',
      pan_number: 'CDEFG1234H',
    },
    {
      id: 'emp-4',
      full_name: 'Deepa Verma',
      email: 'deepa.verma@co1.com',
      employee_id: 'EMP004',
      designation: 'Sales Executive',
      department: 'Sales',
      phone: '9876543213',
      monthly_salary: 50000,
      date_of_birth: '1994-01-25',
      pan_number: 'DEFGH1234I',
    },
    {
      id: 'emp-5',
      full_name: 'Vikram Patel',
      email: 'vikram.patel@co1.com',
      employee_id: 'EMP005',
      designation: 'QA Engineer',
      department: 'IT',
      phone: '9876543214',
      monthly_salary: 60000,
      date_of_birth: '1991-11-30',
      pan_number: 'EFGHI1234J',
    },
    {
      id: 'emp-6',
      full_name: 'Sneha Gupta',
      email: 'sneha.gupta@co1.com',
      employee_id: 'EMP006',
      designation: 'Support Lead',
      department: 'Support',
      phone: '9876543215',
      monthly_salary: 52000,
      date_of_birth: '1993-09-12',
      pan_number: 'FGHIJ1234K',
    },
  ];

  return employees;
}

async function getEmployeeLoans(employeeId, companyId) {
  // Mock loan data
  return [
    {
      id: 'loan-1',
      amount: 500000,
      purpose: 'Home Renovation',
      status: 'approved',
      tenure: 60,
      interest_rate: 9.5,
      created_at: '2026-09-15T10:00:00Z',
      monthly_emi: 9700,
      paid_installments: 8,
      total_installments: 60,
    },
    {
      id: 'loan-2',
      amount: 200000,
      purpose: 'Vehicle Purchase',
      status: 'pending',
      tenure: 36,
      interest_rate: 10.2,
      created_at: '2026-10-01T14:30:00Z',
      monthly_emi: 6200,
      paid_installments: 0,
      total_installments: 36,
    },
  ];
}

async function getEmployeeDocuments(employeeId, companyId) {
  // Mock document data
  return [
    {
      id: 'doc-1',
      doc_type: 'Aadhar Card',
      uploaded_at: '2026-09-10T09:15:00Z',
      verification_status: 'verified',
      file_name: 'aadhar.pdf',
    },
    {
      id: 'doc-2',
      doc_type: 'PAN Card',
      uploaded_at: '2026-09-10T09:20:00Z',
      verification_status: 'verified',
      file_name: 'pan.pdf',
    },
    {
      id: 'doc-3',
      doc_type: 'Salary Slip',
      uploaded_at: '2026-09-10T09:25:00Z',
      verification_status: 'verified',
      file_name: 'salary_slip_sep2026.pdf',
    },
    {
      id: 'doc-4',
      doc_type: 'Bank Statement',
      uploaded_at: '2026-09-10T09:30:00Z',
      verification_status: 'verified',
      file_name: 'bank_statement_3months.pdf',
    },
    {
      id: 'doc-5',
      doc_type: 'ITR',
      uploaded_at: '2026-09-10T09:35:00Z',
      verification_status: 'pending',
      file_name: 'itr_2026.pdf',
    },
  ];
}

// GET /api/employees/companies/:companyId — list all employees for a company
router.get('/companies/:companyId', async (req, res) => {
  try {
    const { companyId } = req.params;
    const employees = await getCompanyEmployees(companyId);

    res.json({
      status: 'success',
      data: employees,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Get employees error:', err);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error',
      code: 'SERVER_ERROR',
      timestamp: new Date().toISOString(),
    });
  }
});

// GET /api/employees/:employeeId/loans — get employee's loans
router.get('/:employeeId/loans', async (req, res) => {
  try {
    const { employeeId } = req.params;
    const companyId = req.query.company || 'co1';
    const loans = await getEmployeeLoans(employeeId, companyId);

    res.json({
      status: 'success',
      data: loans,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Get loans error:', err);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error',
      code: 'SERVER_ERROR',
      timestamp: new Date().toISOString(),
    });
  }
});

// GET /api/employees/:employeeId/documents — get employee's documents
router.get('/:employeeId/documents', async (req, res) => {
  try {
    const { employeeId } = req.params;
    const companyId = req.query.company || 'co1';
    const documents = await getEmployeeDocuments(employeeId, companyId);

    res.json({
      status: 'success',
      data: documents,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Get documents error:', err);
    res.status(500).json({
      status: 'error',
      message: 'Internal server error',
      code: 'SERVER_ERROR',
      timestamp: new Date().toISOString(),
    });
  }
});

module.exports = router;
