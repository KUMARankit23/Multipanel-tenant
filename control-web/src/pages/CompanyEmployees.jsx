import { useState, useEffect } from 'react';
import api from '../api';

function EmployeeDetailsModal({ employee, onClose }) {
  const [loans, setLoans] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fetch employee's loans and documents
    Promise.all([
      api.get(`/api/employees/${employee.id}/loans`).catch(() => ({ data: [] })),
      api.get(`/api/employees/${employee.id}/documents`).catch(() => ({ data: [] }))
    ])
      .then(([loansRes, docsRes]) => {
        setLoans(Array.isArray(loansRes.data) ? loansRes.data : loansRes.data.data || []);
        setDocuments(Array.isArray(docsRes.data) ? docsRes.data : docsRes.data.data || []);
      })
      .finally(() => setLoading(false));
  }, [employee.id]);

  return (
    <div
      className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-auto"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-surface-white rounded-2xl w-full max-w-4xl shadow-2xl border border-grey-300 overflow-hidden animate-fade-in my-8">
        {/* Modal Header */}
        <div className="bg-navy-950 text-surface-white px-6 py-4 flex items-center justify-between border-b border-navy-900">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-lg bg-blue-700 flex items-center justify-center text-surface-white font-bold text-lg">
              {employee.full_name.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h2 className="font-title-sm text-surface-white">{employee.full_name}</h2>
              <p className="font-label-meta text-outline-variant uppercase text-[10px]">
                {employee.designation} • {employee.department}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-outline-variant hover:text-surface-white transition-colors p-1 rounded hover:bg-navy-900 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[22px]">close</span>
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Employee Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-grey-100 rounded-lg p-4">
              <span className="font-label-meta text-grey-600 uppercase text-[10px]">Employee ID</span>
              <div className="font-table-cell-bold text-ink-900 mt-1">{employee.employee_id}</div>
            </div>
            <div className="bg-grey-100 rounded-lg p-4">
              <span className="font-label-meta text-grey-600 uppercase text-[10px]">Email</span>
              <div className="font-mono text-xs text-ink-900 mt-1 break-all">{employee.email}</div>
            </div>
            <div className="bg-grey-100 rounded-lg p-4">
              <span className="font-label-meta text-grey-600 uppercase text-[10px]">Monthly Salary</span>
              <div className="font-display-kpi text-lg font-bold text-blue-700 mt-1">
                ₹{(employee.monthly_salary || 0).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="bg-grey-100 rounded-lg p-4">
              <span className="font-label-meta text-grey-600 uppercase text-[10px]">Phone</span>
              <div className="font-body-dense text-ink-900 mt-1">{employee.phone}</div>
            </div>
            <div className="bg-grey-100 rounded-lg p-4">
              <span className="font-label-meta text-grey-600 uppercase text-[10px]">Date of Birth</span>
              <div className="font-body-dense text-ink-900 mt-1">
                {new Date(employee.date_of_birth).toLocaleDateString('en-IN')}
              </div>
            </div>
            <div className="bg-grey-100 rounded-lg p-4">
              <span className="font-label-meta text-grey-600 uppercase text-[10px]">Pan Number</span>
              <div className="font-mono text-xs text-ink-900 mt-1">{employee.pan_number}</div>
            </div>
          </div>

          {/* Loans Section */}
          <div className="border-t border-grey-300 pt-4">
            <div className="flex items-center gap-2 mb-4">
              <span className="material-symbols-outlined text-blue-700 text-[22px]">account_balance</span>
              <h3 className="font-title-sm text-ink-900">Active Loans from Indi Rupee</h3>
              <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded font-bold text-xs">
                {loans.length}
              </span>
            </div>

            {loading ? (
              <div className="text-center py-8">
                <div className="w-6 h-6 border-3 border-blue-700 border-t-transparent rounded-full animate-spin mx-auto" />
              </div>
            ) : loans.length > 0 ? (
              <div className="space-y-3">
                {loans.map((loan) => (
                  <div key={loan.id} className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-2">
                      <div>
                        <span className="font-label-meta text-grey-600 uppercase text-[10px]">Loan ID</span>
                        <div className="font-table-cell-bold text-ink-900 text-sm">{loan.id.slice(0, 8)}</div>
                      </div>
                      <div>
                        <span className="font-label-meta text-grey-600 uppercase text-[10px]">Amount</span>
                        <div className="font-display-kpi text-lg font-bold text-blue-700">
                          ₹{(loan.amount || 0).toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div>
                        <span className="font-label-meta text-grey-600 uppercase text-[10px]">Status</span>
                        <div className="mt-1">
                          <span
                            className={`px-2 py-1 rounded text-xs font-bold uppercase ${
                              loan.status === 'approved'
                                ? 'bg-success-fill text-success-text'
                                : loan.status === 'pending'
                                ? 'bg-warning-fill text-warning-text'
                                : 'bg-danger-fill text-danger-text'
                            }`}
                          >
                            {loan.status}
                          </span>
                        </div>
                      </div>
                      <div>
                        <span className="font-label-meta text-grey-600 uppercase text-[10px]">Created</span>
                        <div className="font-body-dense text-xs text-ink-900">
                          {new Date(loan.created_at).toLocaleDateString('en-IN')}
                        </div>
                      </div>
                    </div>
                    <div className="text-xs text-grey-600">
                      <strong>Purpose:</strong> {loan.purpose || 'N/A'} | 
                      <strong className="ml-2">Tenure:</strong> {loan.tenure} months @ {loan.interest_rate}%
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-grey-100 rounded-lg p-6 text-center">
                <span className="material-symbols-outlined text-grey-400 text-[40px] block mb-2">
                  account_balance
                </span>
                <p className="text-grey-600 font-body-dense text-sm">No active loans</p>
              </div>
            )}
          </div>

          {/* Documents Section */}
          <div className="border-t border-grey-300 pt-4">
            <div className="flex items-center gap-2 mb-4">
              <span className="material-symbols-outlined text-orange-600 text-[22px]">description</span>
              <h3 className="font-title-sm text-ink-900">Documents & Verification</h3>
              <span className="bg-orange-100 text-orange-600 px-2 py-0.5 rounded font-bold text-xs">
                {documents.length}
              </span>
            </div>

            {documents.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {documents.map((doc) => (
                  <div key={doc.id} className="bg-orange-50 border border-orange-200 rounded-lg p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center flex-shrink-0">
                      <span className="material-symbols-outlined text-[20px]">
                        {doc.doc_type?.includes('pdf') ? 'picture_as_pdf' : 'image'}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-table-cell-bold text-ink-900 text-sm truncate">{doc.doc_type}</div>
                      <div className="text-xs text-grey-600">
                        {new Date(doc.uploaded_at).toLocaleDateString('en-IN')}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-1 rounded text-xs font-bold uppercase whitespace-nowrap ${
                        doc.verification_status === 'verified'
                          ? 'bg-success-fill text-success-text'
                          : 'bg-warning-fill text-warning-text'
                      }`}
                    >
                      {doc.verification_status || 'pending'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-grey-100 rounded-lg p-6 text-center">
                <span className="material-symbols-outlined text-grey-400 text-[40px] block mb-2">
                  description
                </span>
                <p className="text-grey-600 font-body-dense text-sm">No documents uploaded</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CompanyEmployees() {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCompany, setSelectedCompany] = useState('co1');
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [searchText, setSearchText] = useState('');

  const COMPANIES = [
    { id: 'co1', name: 'Company One' },
    { id: 'co2', name: 'Company Two' },
    { id: 'co3', name: 'Company Three' },
    { id: 'co4', name: 'Company Four' },
  ];

  function loadEmployees() {
    setLoading(true);
    api.get(`/api/employees/companies/${selectedCompany}`)
      .then((r) => setEmployees(Array.isArray(r.data) ? r.data : r.data.data || []))
      .catch((err) => {
        console.error('Error fetching employees:', err);
        setEmployees([]);
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadEmployees();
  }, [selectedCompany]);

  const filteredEmployees = employees.filter((emp) =>
    emp.full_name?.toLowerCase().includes(searchText.toLowerCase()) ||
    emp.email?.toLowerCase().includes(searchText.toLowerCase()) ||
    emp.employee_id?.toLowerCase().includes(searchText.toLowerCase())
  );

  return (
    <div className="flex flex-col w-full">
      {/* Top Header */}
      <div className="bg-surface-white border-b border-grey-300 px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sticky top-16 z-30 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-label-meta text-grey-600 uppercase text-[10px]">Employee Management</span>
            <span className="font-label-meta text-blue-700 bg-blue-100 px-2 py-0.2 rounded font-bold text-[10px]">
              {employees.length} Total Employees
            </span>
          </div>
          <h1 className="font-headline-md text-ink-900 tracking-tight">Indi Rupee Borrowers & Loan Portfolio</h1>
          <p className="font-body-dense text-xs text-grey-600">
            Track all employees who have borrowed from Indi Rupee, their loans, repayments, and verification status.
          </p>
        </div>
      </div>

      <div className="px-6 lg:px-8 py-6 space-y-6">
        {/* Company Selection & Search */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block font-label-field text-ink-900 text-xs mb-1 font-semibold">
              Select Company
            </label>
            <select
              value={selectedCompany}
              onChange={(e) => setSelectedCompany(e.target.value)}
              className="w-full px-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
            >
              {COMPANIES.map((co) => (
                <option key={co.id} value={co.id}>
                  {co.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-label-field text-ink-900 text-xs mb-1 font-semibold">
              Search Employees
            </label>
            <input
              type="text"
              placeholder="Name, Email, or Employee ID"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="w-full px-3 py-2 bg-surface-white border border-grey-300 rounded-lg text-sm text-ink-900 focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>

        {/* Employees Grid */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <div className="w-8 h-8 border-3 border-blue-700 border-t-transparent rounded-full animate-spin" />
            <span className="font-label-meta text-grey-600 uppercase text-xs">Loading Employees...</span>
          </div>
        ) : filteredEmployees.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredEmployees.map((emp) => (
              <div
                key={emp.id}
                className="bg-surface-white rounded-xl border border-grey-300/80 p-5 shadow-sm hover:shadow-md transition-all cursor-pointer"
                onClick={() => setSelectedEmployee(emp)}
              >
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-lg bg-navy-950 text-surface-white flex items-center justify-center font-bold text-sm flex-shrink-0">
                    {emp.full_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-title-sm text-ink-900 truncate">{emp.full_name}</h3>
                    <p className="font-label-meta text-grey-600 text-xs uppercase mt-0.5">
                      {emp.designation}
                    </p>
                    <p className="font-body-dense text-xs text-grey-600 mt-1 truncate">{emp.email}</p>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-grey-300/60 grid grid-cols-2 gap-3">
                  <div>
                    <span className="font-label-meta text-grey-600 text-[10px] uppercase">EMP ID</span>
                    <div className="font-table-cell-bold text-ink-900 text-xs mt-0.5">{emp.employee_id}</div>
                  </div>
                  <div>
                    <span className="font-label-meta text-grey-600 text-[10px] uppercase">Salary</span>
                    <div className="font-table-cell-bold text-blue-700 text-xs mt-0.5">
                      ₹{(emp.monthly_salary || 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>

                <button
                  className="w-full mt-3 bg-blue-100 hover:bg-blue-700 hover:text-surface-white text-blue-700 py-2 rounded-lg font-label-field text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedEmployee(emp);
                  }}
                >
                  View Details & Loans
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-surface-white rounded-xl border border-dashed border-grey-300 py-16 text-center">
            <span className="material-symbols-outlined text-[48px] text-grey-600 mb-2">person_search</span>
            <div className="font-title-sm text-ink-900 font-bold">No Employees Found</div>
            <div className="font-body-dense text-grey-600 text-xs mt-1">
              {searchText ? 'Try adjusting your search' : 'No employees registered for this company'}
            </div>
          </div>
        )}
      </div>

      {/* Employee Details Modal */}
      {selectedEmployee && (
        <EmployeeDetailsModal employee={selectedEmployee} onClose={() => setSelectedEmployee(null)} />
      )}
    </div>
  );
}
