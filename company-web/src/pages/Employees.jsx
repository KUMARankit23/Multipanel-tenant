import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';

export default function Employees() {
  const [data, setData] = useState({ data:[], total:0, departments:[] });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('');
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  function load() {
    setLoading(true);
    const params = new URLSearchParams({ limit: 50 });
    if (search) params.append('search', search);
    if (dept)   params.append('dept', dept);
    api.get(`/api/employees?${params}`)
      .then(r => setData(r.data))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  function openEmployee(id) {
    setDetailLoading(true);
    api.get(`/api/employees/${id}`)
      .then(r => setSelected(r.data))
      .finally(() => setDetailLoading(false));
  }

  const statusColor = { draft:'#64748b', submitted:'#3b82f6', under_review:'#f59e0b', approved:'#10b981', rejected:'#ef4444', more_information_required:'#8b5cf6' };

  return (
    <div className="page-content">
      <div className="topbar">
        <div>
          <h1>Employees</h1>
          <p className="text-muted">Corporate employees registered for loan services</p>
        </div>
        <span className="text-muted">{data.total} employees</span>
      </div>

      <div style={{display:'grid', gridTemplateColumns: selected ? '1fr 380px' : '1fr', gap:20, marginTop:24}}>
        {/* Left — employee list */}
        <div>
          {/* Search & filter */}
          <div className="card" style={{marginBottom:16}}>
            <div style={{display:'flex', gap:10}}>
              <input className="form-control" placeholder="🔍 Search by name, ID or email..."
                value={search} onChange={e => setSearch(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && load()}
                style={{flex:1}} />
              <select className="form-control" style={{width:180}} value={dept}
                onChange={e => { setDept(e.target.value); }}>
                <option value="">All Departments</option>
                {data.departments.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
              <button className="btn btn-primary" onClick={load}>Search</button>
            </div>
          </div>

          {loading ? <div className="spinner"/> : (
            <div className="card">
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th>Department</th>
                      <th>Designation</th>
                      <th>Salary</th>
                      <th>Loans</th>
                      <th>Approved</th>
                      <th>Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.data.map(e => (
                      <tr key={e.id} style={{cursor:'pointer'}}
                        onClick={() => openEmployee(e.id)}>
                        <td>
                          <div style={{display:'flex', alignItems:'center', gap:10}}>
                            <div style={{
                              width:34, height:34, borderRadius:'50%', background:'#e0f2fe',
                              color:'#0284c7', display:'flex', alignItems:'center',
                              justifyContent:'center', fontWeight:700, fontSize:13, flexShrink:0
                            }}>
                              {e.full_name.split(' ').map(n=>n[0]).join('').slice(0,2)}
                            </div>
                            <div>
                              <div style={{fontWeight:600, fontSize:13}}>{e.full_name}</div>
                              <div className="text-muted">{e.employee_id} · {e.email}</div>
                            </div>
                          </div>
                        </td>
                        <td style={{fontSize:13}}>{e.department || '—'}</td>
                        <td style={{fontSize:12, color:'#64748b'}}>{e.designation || '—'}</td>
                        <td style={{fontWeight:600, fontSize:13}}>
                          {e.monthly_salary ? `₹${Number(e.monthly_salary).toLocaleString()}` : '—'}
                        </td>
                        <td style={{textAlign:'center', fontWeight:600}}>{e.total_applications}</td>
                        <td style={{textAlign:'center', color:'#10b981', fontWeight:600}}>{e.approved_loans}</td>
                        <td>
                          <span className={`badge badge-${e.status}`}>{e.status}</span>
                        </td>
                        <td>
                          <button className="btn btn-ghost btn-sm"
                            onClick={ev => { ev.stopPropagation(); openEmployee(e.id); }}>
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                    {data.data.length === 0 && (
                      <tr><td colSpan={8} className="empty">No employees found</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right — employee detail panel */}
        {selected && (
          <div>
            <div className="card" style={{position:'sticky', top:80}}>
              <div style={{display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:16}}>
                <div style={{display:'flex', alignItems:'center', gap:12}}>
                  <div style={{
                    width:48, height:48, borderRadius:'50%', background:'#0ea5e9',
                    color:'#fff', display:'flex', alignItems:'center', justifyContent:'center',
                    fontWeight:700, fontSize:18
                  }}>
                    {selected.full_name.split(' ').map(n=>n[0]).join('').slice(0,2)}
                  </div>
                  <div>
                    <div style={{fontWeight:700, fontSize:15}}>{selected.full_name}</div>
                    <div className="text-muted">{selected.designation}</div>
                  </div>
                </div>
                <button className="modal-close" onClick={() => setSelected(null)}>×</button>
              </div>

              {detailLoading ? <div className="spinner"/> : (
                <>
                  <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:6, marginBottom:16}}>
                    {[
                      ['Employee ID', selected.employee_id],
                      ['Department', selected.department],
                      ['Monthly Salary', selected.monthly_salary ? `₹${Number(selected.monthly_salary).toLocaleString()}` : '—'],
                      ['Phone', selected.phone],
                      ['PAN', selected.pan_number || '—'],
                      ['Member Since', new Date(selected.created_at).toLocaleDateString('en-IN')],
                    ].map(([k,v]) => (
                      <div key={k} style={{background:'#f8fafc', borderRadius:8, padding:'8px 10px'}}>
                        <div style={{fontSize:10, color:'#94a3b8', textTransform:'uppercase', fontWeight:600}}>{k}</div>
                        <div style={{fontSize:13, fontWeight:600, marginTop:2}}>{v || '—'}</div>
                      </div>
                    ))}
                  </div>

                  <div style={{fontSize:13, fontWeight:700, marginBottom:10}}>
                    Loan Applications ({selected.applications?.length || 0})
                  </div>
                  {selected.applications?.length === 0 ? (
                    <div className="text-muted" style={{textAlign:'center', padding:'20px 0'}}>No applications yet</div>
                  ) : (
                    <div style={{display:'flex', flexDirection:'column', gap:8}}>
                      {selected.applications?.map(a => (
                        <Link key={a.id} to={`/applications/${a.id}`}
                          style={{textDecoration:'none', color:'inherit'}}
                          onClick={() => setSelected(null)}>
                          <div style={{
                            border:'1px solid #e2e8f0', borderRadius:10, padding:'10px 12px',
                            cursor:'pointer', transition:'all .15s'
                          }}
                          onMouseEnter={e => e.currentTarget.style.borderColor='#0ea5e9'}
                          onMouseLeave={e => e.currentTarget.style.borderColor='#e2e8f0'}>
                            <div style={{display:'flex', justifyContent:'space-between', marginBottom:4}}>
                              <span style={{fontSize:13, fontWeight:600}}>{a.loan_purpose}</span>
                              <span className={`badge badge-${a.status}`}>{a.status.replace(/_/g,' ')}</span>
                            </div>
                            <div style={{display:'flex', gap:12, fontSize:12, color:'#64748b'}}>
                              <span>₹{Number(a.loan_amount).toLocaleString()}</span>
                              <span>{a.loan_tenure_months}m</span>
                              <span>@{a.interest_rate}% p.a.</span>
                              {a.emi_amount && <span>EMI ₹{Number(a.emi_amount).toLocaleString()}</span>}
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
