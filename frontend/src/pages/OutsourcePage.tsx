import { useEffect, useMemo, useState } from 'react';
import { useFormDraft } from '../components/FormDraft'
import { Pencil, Trash2, Search } from 'lucide-react';
import { ComboInput } from '../components/ComboInput'
import { ExportMenu, RowBox, SelectAllBox } from '../components/ExportMenu'
import { useRowSelection } from '../lib/useRowSelection'
import { request } from '../lib/api';
import { softTone } from '../lib/utils'
import { Req } from '../components/ui'
import { Modal } from '../components/Modal'
import { Select } from '../components/Select'
import { HistoryButton } from '../components/History'
import { showSaved } from '../lib/toast'

type WorkOrderOption = {
  id: number;
  work_order_no: string;
  client_name: string;
};

type Vendor = {
  id: number;
  vendor_name: string;
  mobile: string | null;
  contact_person?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  gst_no?: string | null;
  pan_no?: string | null;
  reference?: string | null;
  work_category?: string | null;
  notes?: string | null;
  approval_status: 'pending' | 'approved' | 'rejected';
  is_active: boolean;
};

/** Vendor Registration form */
const VENDOR_FIELDS = ['vendor_name', 'work_category', 'contact_person', 'mobile', 'email', 'gst_no', 'pan_no', 'address', 'city', 'state', 'pincode', 'reference', 'notes'] as const
type VendorForm = { id: number | null } & Record<(typeof VENDOR_FIELDS)[number], string>
const emptyVendor = (): VendorForm => ({ id: null, ...Object.fromEntries(VENDOR_FIELDS.map((f) => [f, ''])) } as VendorForm)
const vendorToForm = (v: Vendor): VendorForm => ({ id: v.id, ...Object.fromEntries(VENDOR_FIELDS.map((f) => [f, (v[f] as string | null | undefined) ?? ''])) } as VendorForm)

const WORK_CATEGORIES = [
  'Lab Testing', 'Field Testing / NDT', 'Survey', 'Geotechnical Investigation', 'Calibration',
  'Equipment Supply', 'Equipment Repair & Service', 'Chemicals & Consumables', 'Civil Work',
  'Transport', 'Printing & Stationery', 'Manpower', 'IT / Computer', 'Other',
]
const GST_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/
const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/
const cityLine = (v: Vendor) => [v.city, v.state].filter(Boolean).join(', ')

const APPROVAL_LABELS: Record<Vendor['approval_status'], { label: string; color: string }> = {
  approved: { label: 'Approved', color: '#16a34a' },
  pending: { label: 'Pending approval', color: '#d97706' },
  rejected: { label: 'Rejected', color: '#dc2626' },
};

type OutsourceAssignment = {
  id: number;
  work_order_id: number;
  registration_id: number | null;
  vendor_id: number | null;
  party_name: string;
  party_contact: string | null;
  party_email: string | null;
  scope_of_work: string | null;
  agreed_amount: number;
  advance_payment: number;
  remaining_payment: number;
  payment_status: string;
  payment_amount: number;
  payment_date: string | null;
  payment_reference: string | null;
  status: string;
  started_at: string | null;
  completed_at: string | null;
  completion_details: string | null;
  delivery_date: string | null;
  notes: string | null;
  work_order?: { work_order_no: string; client_name: string } | null;
  created_at: string;
};

const STATUS_COLORS: Record<string, string> = {
  assigned: '#2196f3', in_progress: '#ff9800', completed: '#4caf50', cancelled: '#f44336',
};

const PAYMENT_COLORS: Record<string, string> = {
  pending: '#f44336', partial: '#ff9800', paid: '#4caf50',
};

export default function OutsourcePage() {
  const [assignments, setAssignments] = useState<OutsourceAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<OutsourceAssignment | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [workOrders, setWorkOrders] = useState<WorkOrderOption[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [canApprove, setCanApprove] = useState(false);
  const [vendorForm, setVendorForm] = useState<VendorForm | null>(null);
  const [vendorSearch, setVendorSearch] = useState('');
  const [savingVendor, setSavingVendor] = useState(false);
  const [form, setForm] = useState({
    vendor_id: 0,
    work_order_id: 0, party_name: '', party_contact: '', party_email: '',
    scope_of_work: '', agreed_amount: 0, advance_payment: 0, notes: '',
    registration_id: null as number | null,
  });

  const remainingPayment = (form.agreed_amount || 0) - (form.advance_payment || 0);

  const fetchAssignments = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (search) params.set('search', search);
      const data = await request<any>(`/outsource?${params}`);
      setAssignments(data.data || []);
    } catch { setAssignments([]); }
    setLoading(false);
  };

  const fetchWorkOrders = async () => {
    try {
      const data = await request<any>('/work-orders?per_page=500');
      setWorkOrders((data.data || []).map((wo: any) => ({
        id: wo.id,
        work_order_no: wo.work_order_no,
        client_name: wo.client_name,
      })));
    } catch { /* ignore */ }
  };

  const fetchVendors = async () => {
    try {
      const data = await request<any>('/vendors?per_page=500');
      setVendors(data.data || []);
      setCanApprove(Boolean(data.can_approve));
    } catch { setVendors([]); }
  };

  useEffect(() => { fetchAssignments(); }, [statusFilter, search]);
  useEffect(() => { fetchWorkOrders(); fetchVendors(); }, []);

  const saveVendor = async () => {
    if (!vendorForm) return;
    if (!vendorForm.vendor_name.trim()) { alert('Enter the vendor name.'); return; }
    setSavingVendor(true);
    try {
      const gst = vendorForm.gst_no.trim().toUpperCase();
      const pan = vendorForm.pan_no.trim().toUpperCase();
      if (gst && !GST_PATTERN.test(gst)) { alert('The GST number does not look right. It has 15 characters, e.g. 23ABCDE1234F1Z5.'); setSavingVendor(false); return; }
      if (pan && !PAN_PATTERN.test(pan)) { alert('The PAN does not look right. It has 10 characters, e.g. ABCDE1234F.'); setSavingVendor(false); return; }
      if (vendorForm.pincode.trim() && !/^\d{6}$/.test(vendorForm.pincode.trim())) { alert('The pincode has 6 digits.'); setSavingVendor(false); return; }
      const data: Record<string, string | null> = {};
      VENDOR_FIELDS.forEach((f) => { data[f] = vendorForm[f].trim() || null; });
      data.gst_no = gst || null;
      data.pan_no = pan || null;
      const body = JSON.stringify(data);
      if (vendorForm.id) await request(`/vendors/${vendorForm.id}`, { method: 'PUT', body });
      else await request('/vendors', { method: 'POST', body });
      setVendorForm(null);
      fetchVendors();
    } catch (e: any) { alert(e.message || 'Could not save vendor'); }
    setSavingVendor(false);
  };

  const deleteVendor = async (vendor: Vendor) => {
    if (!confirm(`Delete vendor ${vendor.vendor_name}?`)) return;
    try {
      await request(`/vendors/${vendor.id}`, { method: 'DELETE' });
      fetchVendors();
    } catch (e: any) { alert(e.message || 'Could not delete vendor'); }
  };

  const setApproval = async (vendor: Vendor, status: 'approved' | 'rejected') => {
    try {
      await request(`/vendors/${vendor.id}/approve`, { method: 'POST', body: JSON.stringify({ status }) });
      fetchVendors();
    } catch (e: any) { alert(e.message || 'Could not update vendor'); }
  };

  // Vendor list: search, tick, export
  const shownVendors = useMemo(() => {
    const q = vendorSearch.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter((v) => [v.vendor_name, v.mobile, v.contact_person, v.gst_no, v.work_category, v.city, v.reference, v.email].some((x) => (x ?? '').toLowerCase().includes(q)));
  }, [vendors, vendorSearch]);
  const vendorTicks = useRowSelection(useMemo(() => shownVendors.map((v) => String(v.id)), [shownVendors]));
  const assignmentTicks = useRowSelection(useMemo(() => assignments.map((a) => String(a.id)), [assignments]));

  const approvedVendors = vendors.filter((v) => v.approval_status === 'approved' && v.is_active !== false);
  const pendingVendors = vendors.filter((v) => v.approval_status === 'pending');
  const selectedVendor = vendors.find((v) => v.id === form.vendor_id);

  const openCreate = () => {
    setEditing(null);
    setForm({
      vendor_id: 0,
      work_order_id: 0, party_name: '', party_contact: '', party_email: '',
      scope_of_work: '', agreed_amount: 0, advance_payment: 0, notes: '',
      registration_id: null,
    });
    setShowModal(true);
  };

  const openEdit = (a: OutsourceAssignment) => {
    setEditing(a);
    setForm({
      vendor_id: a.vendor_id || 0,
      work_order_id: a.work_order_id, party_name: a.party_name,
      party_contact: a.party_contact || '', party_email: a.party_email || '',
      scope_of_work: a.scope_of_work || '', agreed_amount: a.agreed_amount,
      advance_payment: a.advance_payment || 0,
      notes: a.notes || '', registration_id: a.registration_id,
    });
    setShowModal(true);
  };

  // What is typed is kept on this device until it is saved (closing the app or Back keeps it)
  const draft = useFormDraft(showModal && `outsource:${editing?.id ?? 'new'}`, form, setForm);

  const handleSave = async () => {
    if (!form.vendor_id) { alert('Select an approved vendor.'); return; }
    try {
      const method = editing ? 'PUT' : 'POST';
      const url = editing ? `/outsource/${editing.id}` : '/outsource';
      await request(url, { method, body: JSON.stringify(form) });
      draft.clear();
      setShowModal(false);
      fetchAssignments();
      showSaved();
    } catch (e: any) { alert(e.message || 'Save failed'); }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this assignment?')) return;
    try {
      await request(`/outsource/${id}`, { method: 'DELETE' });
      fetchAssignments();
    } catch { /* ignore */ }
  };

  const handleStatusChange = async (id: number, status: string, extra: Record<string, any> = {}) => {
    try {
      await request(`/outsource/${id}`, {
        method: 'PUT', body: JSON.stringify({ status, ...extra }),
      });
      fetchAssignments();
    } catch { /* ignore */ }
  };

  return (
    <div className="page-container">
      <section className="surface">
        <div className="surface-heading">
          <div>
            <p className="section-label">Outsource</p>
            <h2>Vendor Registration ({vendors.length})</h2>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="search-field dt-search" style={{ minWidth: 220 }}>
              <Search size={15} />
              <input type="search" placeholder="Search vendors..." value={vendorSearch} aria-label="Search vendors" onChange={(e) => setVendorSearch(e.target.value)} />
            </div>
            <ExportMenu title="Vendor Registration" filename="vendors" rows={shownVendors} rowKey={(v) => String(v.id)} selection={vendorTicks}
              columns={[
                { label: 'Vendor Name', value: (v) => v.vendor_name },
                { label: 'Category of Work', value: (v) => v.work_category },
                { label: 'Contact Person', value: (v) => v.contact_person },
                { label: 'Mobile', value: (v) => v.mobile },
                { label: 'Email', value: (v) => v.email },
                { label: 'GSTIN', value: (v) => v.gst_no },
                { label: 'PAN', value: (v) => v.pan_no },
                { label: 'Address', value: (v) => v.address },
                { label: 'City / State', value: (v) => cityLine(v) },
                { label: 'Pincode', value: (v) => v.pincode },
                { label: 'Reference', value: (v) => v.reference },
                { label: 'Status', value: (v) => (APPROVAL_LABELS[v.approval_status] ?? APPROVAL_LABELS.pending).label },
              ]} />
            <button className="btn btn-primary" type="button" onClick={() => setVendorForm(emptyVendor())}>+ Add Vendor</button>
          </div>
        </div>
        <p style={{ margin: '0 0 12px', fontSize: '0.8rem', color: '#64748b' }}>
          {canApprove
            ? `Only approved vendors can be chosen for an assignment.${pendingVendors.length ? ` ${pendingVendors.length} waiting for your approval.` : ''}`
            : 'New vendors need admin approval before they can be chosen for an assignment.'}
        </p>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th className="tick-col"><SelectAllBox selection={vendorTicks} /></th>
                <th>Vendor Name</th>
                <th>Category of Work</th>
                <th>Contact</th>
                <th>GSTIN</th>
                <th>City</th>
                <th>Reference</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {shownVendors.length === 0 ? (
                <tr><td colSpan={9}>{vendors.length ? 'No vendor matches the search.' : 'No vendors registered yet.'}</td></tr>
              ) : shownVendors.map((v) => {
                const approval = APPROVAL_LABELS[v.approval_status] ?? APPROVAL_LABELS.pending;
                return (
                  <tr key={v.id} className={vendorTicks.isTicked(String(v.id)) ? 'row-ticked' : undefined}>
                    <td className="tick-col"><RowBox selection={vendorTicks} rowKey={String(v.id)} /></td>
                    <td><strong>{v.vendor_name}</strong>{v.address ? <div className="text-muted" style={{ fontSize: '0.76rem', maxWidth: 260, whiteSpace: 'normal' }}>{v.address}</div> : null}</td>
                    <td>{v.work_category || '-'}</td>
                    <td>{v.contact_person ? <div>{v.contact_person}</div> : null}{v.mobile || (v.contact_person ? null : '-')}{v.email ? <div className="text-muted" style={{ fontSize: '0.76rem' }}>{v.email}</div> : null}</td>
                    <td className="mono">{v.gst_no || '-'}</td>
                    <td>{cityLine(v) || '-'}</td>
                    <td>{v.reference || '-'}</td>
                    <td><span className="badge" style={softTone(approval.color)}>{approval.label}</span></td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {canApprove && v.approval_status !== 'approved' && (
                        <button className="btn btn-sm" type="button" style={softTone('#16a34a')} onClick={() => setApproval(v, 'approved')}>Approve</button>
                      )}
                      {canApprove && v.approval_status === 'pending' && (
                        <button className="btn btn-sm" type="button" style={softTone('#dc2626')} onClick={() => setApproval(v, 'rejected')}>Reject</button>
                      )}
                      <HistoryButton type="Vendor" id={v.id} title={`Vendor ${v.vendor_name ?? ''}`} />
                      <button className="icon-button" type="button" title="Edit" aria-label="Edit vendor" onClick={() => setVendorForm(vendorToForm(v))}><Pencil size={16} /></button>
                      <button className="icon-button" type="button" title="Delete" aria-label="Delete vendor" onClick={() => deleteVendor(v)}><Trash2 size={16} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Search, status and New in one box */}
      <div className="dt-toolbar dt-toolbar--box" style={{ marginBottom: 16 }}>
        <div className="dt-toolbar__start">
          <div className="search-field dt-search">
            <Search size={15} />
            <input type="search" placeholder="Search assignments..." value={search} aria-label="Search assignments"
              onChange={(e) => setSearch(e.target.value)} />
          </div>
            <Select className="form-input" aria-label="Filter by status" style={{ width: 'auto', minWidth: 170, minHeight: 36, fontSize: '0.82rem' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Status</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </Select>
        </div>
        <div className="dt-toolbar__meta">
          <ExportMenu title="Outsource Assignments" filename="outsource-assignments" rows={assignments} rowKey={(a) => String(a.id)} selection={assignmentTicks}
            columns={[
              { label: 'Party', value: (a) => a.party_name },
              { label: 'Contact', value: (a) => a.party_contact || a.party_email },
              { label: 'Work Order', value: (a) => a.work_order?.work_order_no },
              { label: 'Client', value: (a) => a.work_order?.client_name },
              { label: 'Scope of Work', value: (a) => a.scope_of_work },
              { label: 'Agreed Amount', value: (a) => Number(a.agreed_amount || 0) },
              { label: 'Advance', value: (a) => Number(a.advance_payment || 0) },
              { label: 'Remaining', value: (a) => Number(a.remaining_payment || 0) },
              { label: 'Payment', value: (a) => a.payment_status },
              { label: 'Status', value: (a) => a.status },
              { label: 'Delivery', value: (a) => a.delivery_date },
            ]} />
          <button className="btn btn-primary btn-sm" type="button" onClick={openCreate}>+ New Assignment</button>
        </div>
      </div>

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th className="tick-col"><SelectAllBox selection={assignmentTicks} /></th>
              <th>Party</th>
              <th>Contact</th>
              <th>Work Order</th>
              <th>Amount</th>
              <th>Advance</th>
              <th>Remaining</th>
              <th>Payment</th>
              <th>Status</th>
              <th>Delivery</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={11}>Loading...</td></tr>
            ) : assignments.length === 0 ? (
              <tr><td colSpan={11}>No assignments found</td></tr>
            ) : assignments.map((a) => (
              <tr key={a.id} className={assignmentTicks.isTicked(String(a.id)) ? 'row-ticked' : undefined}>
                <td className="tick-col"><RowBox selection={assignmentTicks} rowKey={String(a.id)} /></td>
                <td><strong>{a.party_name}</strong></td>
                <td>{a.party_contact || a.party_email || '-'}</td>
                <td>
                  <span className="badge" style={softTone('#8b5cf6')}>
                    {a.work_order?.work_order_no || '-'}
                  </span>
                </td>
                <td>₹{Number(a.agreed_amount).toLocaleString()}</td>
                <td>₹{Number(a.advance_payment || 0).toLocaleString()}</td>
                <td style={{ color: Number(a.remaining_payment || 0) > 0 ? '#f44336' : '#4caf50', fontWeight: 600 }}>
                  ₹{Number(a.remaining_payment || 0).toLocaleString()}
                </td>
                <td>
                  <span className="badge" style={softTone(PAYMENT_COLORS[a.payment_status] || '#64748b')}>
                    {a.payment_status} {a.payment_amount > 0 ? `(₹${Number(a.payment_amount).toLocaleString()})` : ''}
                  </span>
                </td>
                <td>
                  <span className="badge" style={softTone(STATUS_COLORS[a.status] || '#64748b')}>
                    {a.status}
                  </span>
                </td>
                <td>{a.delivery_date || '-'}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <HistoryButton type="OutsourceAssignment" id={a.id} title={`Outsource · ${a.party_name ?? ''}`} />
                  <button className="icon-button" type="button" title="Edit" aria-label="Edit assignment" onClick={() => openEdit(a)}><Pencil size={16} /></button>
                  <button className="icon-button" type="button" title="Delete" aria-label="Delete assignment" onClick={() => handleDelete(a.id)}><Trash2 size={16} /></button>
                  {a.status === 'assigned' && (
                    <button className="btn btn-sm" style={softTone('#ff9800')}
                      onClick={() => handleStatusChange(a.id, 'in_progress')}>Start</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <Modal title={editing ? 'Edit Assignment' : 'New Outsource Assignment'} onClose={() => setShowModal(false)} onSave={handleSave} saveLabel={editing ? 'Update' : 'Create'}>
            {draft.banner}
            <div className="form-grid">
              <div className="form-group">
                <label><span>Work Order<Req /></span></label>
                <Select className="form-input" value={form.work_order_id}
                  onChange={(e) => setForm({ ...form, work_order_id: parseInt(e.target.value) || 0 })}>
                  <option value={0}>-- Select Work Order --</option>
                  {workOrders.map((wo) => (
                    <option key={wo.id} value={wo.id}>
                      {wo.work_order_no} — {wo.client_name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="form-group">
                <label><span>Vendor<Req /></span></label>
                <Select className="form-input" value={form.vendor_id}
                  onChange={(e) => setForm({ ...form, vendor_id: parseInt(e.target.value) || 0 })}>
                  <option value={0}>-- Select Vendor --</option>
                  {approvedVendors.map((v) => (
                    <option key={v.id} value={v.id}>{v.vendor_name}{v.mobile ? ` — ${v.mobile}` : ''}</option>
                  ))}
                  {pendingVendors.map((v) => (
                    <option key={v.id} value={v.id} disabled>{v.vendor_name} (pending approval)</option>
                  ))}
                </Select>
                {editing && !editing.vendor_id && !form.vendor_id ? (
                  <small style={{ color: '#b45309' }}>Currently “{editing.party_name}”, which is not a registered vendor. Select a vendor to save.</small>
                ) : approvedVendors.length === 0 ? (
                  <small style={{ color: '#b45309' }}>No approved vendors yet. Add one under Vendor Registration{canApprove ? ' and approve it' : ' and ask an admin to approve it'}.</small>
                ) : null}
              </div>
              <div className="form-group">
                <label>Vendor Number</label>
                <input className="form-input" value={selectedVendor?.mobile || ''} readOnly
                  style={{ background: '#f5f5f5' }} placeholder="From the selected vendor" />
              </div>
              <div className="form-group">
                <label>Party Email</label>
                <input className="form-input" type="email" value={form.party_email}
                  onChange={(e) => setForm({ ...form, party_email: e.target.value })} />
              </div>
              <div className="form-group">
                <label><span>Agreed Amount<Req /></span></label>
                <input className="form-input" type="number" value={form.agreed_amount}
                  onChange={(e) => setForm({ ...form, agreed_amount: parseFloat(e.target.value) || 0 })} />
              </div>
              <div className="form-group">
                <label>Advance Payment</label>
                <input className="form-input" type="number" value={form.advance_payment}
                  onChange={(e) => setForm({ ...form, advance_payment: parseFloat(e.target.value) || 0 })} />
              </div>
              <div className="form-group">
                <label>Remaining Payment</label>
                <input className="form-input" type="number" value={remainingPayment} readOnly
                  style={{ background: '#f5f5f5', fontWeight: 600, color: remainingPayment > 0 ? '#f44336' : '#4caf50' }} />
              </div>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label>Scope of Work</label>
                <textarea className="form-input" rows={3} value={form.scope_of_work}
                  onChange={(e) => setForm({ ...form, scope_of_work: e.target.value })} />
              </div>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label>Notes</label>
                <textarea className="form-input" rows={2} value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
            </div>
        </Modal>
      )}
      {vendorForm && (() => {
        const f = vendorForm;
        const set = (field: (typeof VENDOR_FIELDS)[number]) => (value: string) => setVendorForm({ ...f, [field]: value });
        const input = (field: (typeof VENDOR_FIELDS)[number], label: React.ReactNode, props: React.InputHTMLAttributes<HTMLInputElement> = {}, full = false) => (
          <div className="form-group" style={full ? { gridColumn: '1 / -1' } : undefined}>
            <label>{label}</label>
            <input className="form-input" value={f[field]} onChange={(e) => set(field)(e.target.value)} {...props} />
          </div>
        );
        return (
          <Modal title={f.id ? 'Edit Vendor' : 'Add Vendor'} subtitle="Vendor Registration" onClose={() => setVendorForm(null)} onSave={saveVendor} saving={savingVendor} saveLabel={f.id ? 'Update' : 'Add Vendor'} size="lg">
            <div className="form-grid">
              {input('vendor_name', <span>Vendor / Firm Name<Req /></span>, { autoFocus: true, maxLength: 222 })}
              <div className="form-group">
                <label>Category of Work</label>
                <ComboInput options={WORK_CATEGORIES} value={f.work_category} onChange={set('work_category')} other={false} placeholder="Select or type" />
              </div>
              {input('contact_person', 'Contact Person', { maxLength: 222 })}
              {input('mobile', 'Mobile Number', { type: 'tel', inputMode: 'tel', maxLength: 50 })}
              {input('email', 'Email', { type: 'email', maxLength: 222 })}
              {input('reference', 'Reference (referred by)', { maxLength: 255, placeholder: 'Who referred this vendor' })}
              {input('gst_no', 'GST Number', { maxLength: 15, placeholder: '23ABCDE1234F1Z5', style: { textTransform: 'uppercase' } })}
              {input('pan_no', 'PAN', { maxLength: 10, placeholder: 'ABCDE1234F', style: { textTransform: 'uppercase' } })}
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label>Address</label>
                <textarea className="form-input" rows={2} value={f.address} onChange={(e) => set('address')(e.target.value)} />
              </div>
              {input('city', 'City', { maxLength: 100 })}
              {input('state', 'State', { maxLength: 100 })}
              {input('pincode', 'Pincode', { inputMode: 'numeric', maxLength: 6 })}
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label>Notes</label>
                <textarea className="form-input" rows={2} value={f.notes} onChange={(e) => set('notes')(e.target.value)} />
              </div>
              {!canApprove ? (
                <p style={{ gridColumn: '1 / -1', margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
                  {f.id ? 'Changing the name or number sends the vendor back for admin approval.' : 'The vendor can be used for assignments and purchase orders once an admin approves it.'}
                </p>
              ) : null}
            </div>
          </Modal>
        );
      })()}
    </div>
  );
}
