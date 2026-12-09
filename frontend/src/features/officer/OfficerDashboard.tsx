import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { api } from '../../api/client';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Modal } from '../../components/common/Modal';
import {
  AlertTriangle,
  CheckCircle2,
  Layers,
  PhoneCall,
  Truck,
  Wrench,
  Paperclip,
} from 'lucide-react';

export const OfficerDashboard: React.FC = () => {
  const [complaints, setComplaints] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [attachmentsByComplaint, setAttachmentsByComplaint] = useState<Record<string, any[]>>({});
  const [categories, setCategories] = useState<any[]>([]);
  const [utilities, setUtilities] = useState<any[]>([]);
  const [staffUsers, setStaffUsers] = useState<any[]>([]);

  // Filter state
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedComplaintIds, setSelectedComplaintIds] = useState<string[]>([]);

  // Which queue is on screen — split into tabs so the incidents list (where
  // linking/assignment actually happens) doesn't require scrolling past the
  // whole complaint table to reach, especially as complaint volume grows.
  const [activeView, setActiveView] = useState<'triage' | 'incidents'>('triage');

  // Create Incident Modal
  const [showIncidentModal, setShowIncidentModal] = useState(false);
  const [incidentTitle, setIncidentTitle] = useState('');
  const [incidentDesc, setIncidentDesc] = useState('');
  const [incidentCatId, setIncidentCatId] = useState('');
  const [incidentPriority, setIncidentPriority] = useState('normal');
  const [areaDesc, setAreaDesc] = useState('');

  // Assign Staff Modal
  const [assignIncidentId, setAssignIncidentId] = useState<string | null>(null);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [assignNotes, setAssignNotes] = useState('');

  // Lodge Utility Case Modal
  const [utilityIncidentId, setUtilityIncidentId] = useState<string | null>(null);
  const [selectedUtilityId, setSelectedUtilityId] = useState('');
  const [externalRef, setExternalRef] = useState('');
  const [expectedDueDate, setExpectedDueDate] = useState('');

  // Offline Intake Modal
  const [showOfflineModal, setShowOfflineModal] = useState(false);
  const [offlineResidentId, setOfflineResidentId] = useState('');
  const [offlinePropertyId, setOfflinePropertyId] = useState('');
  const [offlineCatId, setOfflineCatId] = useState('');
  const [offlineDesc, setOfflineDesc] = useState('');
  const [offlineChannel, setOfflineChannel] = useState('phone');
  const [offlineUrgent, setOfflineUrgent] = useState(false);
  const [offlineUrgentReason, setOfflineUrgentReason] = useState('');

  // Society properties & residents for offline intake
  const [properties, setProperties] = useState<any[]>([]);
  const [residents, setResidents] = useState<any[]>([]);

  const loadData = async () => {
    try {
      const [cRes, incRes, catRes, uRes, staffRes, pRes, rRes, asgRes] = await Promise.all([
        api.getComplaints(),
        api.getIncidents(),
        api.getCategories(),
        api.getUtilityCompanies(),
        api.getUsers({ role: 'field_staff' }),
        api.getProperties(),
        api.getUsers({ role: 'resident' }),
        api.getAssignments(),
      ]);
      const loadedComplaints = cRes.data.items || [];
      setComplaints(loadedComplaints);
      setIncidents(incRes.data.items || []);
      setAssignments(asgRes.data.items || []);
      setCategories(catRes.data || []);
      setUtilities(uRes.data || []);
      setStaffUsers(staffRes.data.items || []);
      setProperties(pRes.data || []);
      setResidents(rRes.data.items || []);

      // One batched request instead of one per complaint — fired after the complaint
      // table is already rendered, since evidence photos are secondary detail.
      if (loadedComplaints.length > 0) {
        api.getAttachmentsBulk('complaint', loadedComplaints.map((c: any) => c.id))
          .then((r) => setAttachmentsByComplaint(r.data || {}))
          .catch((err) => console.error('Failed to load attachments', err));
      }

      if (catRes.data?.length) {
        setIncidentCatId(catRes.data[0].id);
        setOfflineCatId(catRes.data[0].id);
      }
      if (staffRes.data.items?.length) {
        setSelectedStaffId(staffRes.data.items[0].id);
      }
      if (uRes.data?.length) {
        setSelectedUtilityId(uRes.data[0].id);
      }
      if (pRes.data?.length) {
        setOfflinePropertyId(pRes.data[0].id);
      }
      if (rRes.data.items?.length) {
        setOfflineResidentId(rRes.data.items[0].id);
      }
    } catch (err) {
      console.error('Failed to load officer dashboard data', err);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleGroupIntoIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createIncident({
        title: incidentTitle,
        description: incidentDesc,
        category_id: incidentCatId,
        priority: incidentPriority,
        area_description: areaDesc,
        complaint_ids: selectedComplaintIds,
      });
      setShowIncidentModal(false);
      setSelectedComplaintIds([]);
      setIncidentTitle('');
      setIncidentDesc('');
      toast.success('Incident created and complaints linked.');
      await loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to create incident');
    }
  };

  const handleAssignStaff = async () => {
    if (!assignIncidentId || !selectedStaffId) return;
    try {
      await api.assignStaff(assignIncidentId, selectedStaffId, assignNotes);
      setAssignIncidentId(null);
      setAssignNotes('');
      toast.success('Staff member dispatched.');
      await loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to assign staff');
    }
  };

  const handleLodgeUtility = async () => {
    if (!utilityIncidentId || !selectedUtilityId) return;
    try {
      await api.createUtilityCase(utilityIncidentId, {
        utility_company_id: selectedUtilityId,
        external_reference_number: externalRef || undefined,
        expected_resolution_at: expectedDueDate ? new Date(expectedDueDate).toISOString() : undefined,
      });
      setUtilityIncidentId(null);
      setExternalRef('');
      setExpectedDueDate('');
      toast.success('Utility case lodged.');
      await loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to lodge utility case');
    }
  };

  const handleRecordOffline = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createOfflineComplaint({
        resident_id: offlineResidentId,
        property_id: offlinePropertyId,
        category_id: offlineCatId,
        description: offlineDesc,
        is_urgent: offlineUrgent,
        urgency_reason: offlineUrgent ? offlineUrgentReason : undefined,
        intake_channel: offlineChannel,
      });
      setShowOfflineModal(false);
      setOfflineDesc('');
      setOfflineUrgent(false);
      setOfflineUrgentReason('');
      toast.success('Offline complaint recorded.');
      await loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to record offline complaint');
    }
  };

  const handleResolveIncident = async (incidentId: string) => {
    const reason = prompt('Enter resolution summary / physical repair report:');
    if (!reason) return;
    try {
      await api.updateIncidentStatus(incidentId, 'resolved', reason);
      toast.success('Incident marked resolved. Linked complaints moved to Pending Confirmation.');
      await loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update incident status');
    }
  };

  const toggleSelectComplaint = (id: string) => {
    setSelectedComplaintIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const urgentComplaints = complaints.filter((c) => c.is_urgent && c.status !== 'closed' && c.status !== 'cancelled');
  const visibleComplaints = statusFilter ? complaints.filter((c) => c.status === statusFilter) : complaints;

  const getLatestAssignmentForIncident = (incidentId: string) => {
    const matches = assignments.filter((a) => a.incident_id === incidentId);
    if (matches.length === 0) return null;
    return matches.reduce((latest, a) => (new Date(a.assigned_at) > new Date(latest.assigned_at) ? a : latest));
  };

  // Maps a complaint/incident category to the trade keyword used in staff names, so the
  // right specialist (Plumber for Water, Gas Technician for Gas, etc.) is suggested first.
  const categoryTradeKeyword: Record<string, string> = {
    Electricity: 'Electrician',
    Water: 'Plumber',
    Gas: 'Gas Technician',
    Sewerage: 'Sewerage Worker',
    Streetlights: 'Streetlight Technician',
    Others: 'General Maintenance',
  };

  const getSortedStaffForCategory = (categoryName?: string) => {
    const keyword = categoryName ? categoryTradeKeyword[categoryName] : undefined;
    if (!keyword) return staffUsers;
    const matching = staffUsers.filter((s) => s.full_name.includes(keyword));
    const others = staffUsers.filter((s) => !s.full_name.includes(keyword));
    return [...matching, ...others];
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-semibold text-slate-900 tracking-tight">Complaint Officer Operations</h1>
          <p className="text-xs text-slate-500 mt-1">
            Triage complaints, group shared faults into incidents, dispatch internal staff, and coordinate external utilities.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowOfflineModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold shadow-sm transition-all duration-300 ease-smooth hover:-translate-y-0.5 hover:shadow-md"
          >
            <PhoneCall className="h-4 w-4" />
            <span>Record Offline Intake</span>
          </button>
        </div>
      </div>

      {/* Urgent Safety Issues Alert Box (AT-18, PR-09) */}
      {urgentComplaints.length > 0 && (
        <div className="bg-rose-50 border-2 border-rose-300 p-5 rounded-xl shadow-sm">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-6 w-6 text-rose-600 shrink-0 animate-pulse" />
            <div>
              <h3 className="text-sm font-bold text-rose-900">
                CRITICAL SAFETY ESCALATIONS ({urgentComplaints.length})
              </h3>
              <p className="text-xs text-rose-700 mt-0.5">
                Gas leakage or electrical sparking reports requiring immediate operational attention.
              </p>
            </div>
          </div>
          <div className="mt-3 space-y-2">
            {urgentComplaints.map((uc) => (
              <div key={uc.id} className="bg-white p-3 rounded-lg border border-rose-200 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-bold text-rose-950">{uc.complaint_number}</span>
                  <span className="ml-2 font-semibold text-slate-700">{uc.category_name}</span>
                  <span className="ml-2 text-slate-500">Property: {uc.property_number}</span>
                  <p className="text-slate-800 mt-0.5 font-medium">{uc.description}</p>
                  {uc.urgency_reason && <p className="text-rose-600 italic">Hazard: {uc.urgency_reason}</p>}
                </div>
                <StatusBadge status={uc.status} isUrgent={true} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Queue Tabs */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm px-4 pt-3 flex space-x-4">
        <button
          onClick={() => setActiveView('triage')}
          className={`shrink-0 whitespace-nowrap pb-3 text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 border-b-2 ${
            activeView === 'triage'
              ? 'border-forest-600 text-forest-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Complaint Triage Queue ({complaints.length})</span>
        </button>
        <button
          onClick={() => setActiveView('incidents')}
          className={`shrink-0 whitespace-nowrap pb-3 text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 border-b-2 ${
            activeView === 'incidents'
              ? 'border-forest-600 text-forest-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Layers className="h-4 w-4" />
          <span>Active Society Incidents ({incidents.length})</span>
        </button>
      </div>

      {/* Triage & Complaints Table */}
      {activeView === 'triage' && (
      <div className="card-interactive animate-fade-in-up bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="font-display font-semibold text-slate-800 text-sm">Complaint Triage Queue</h2>
            <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
              {visibleComplaints.length} of {complaints.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {selectedComplaintIds.length > 0 && (
              <button
                onClick={() => setShowIncidentModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors animate-pulse"
              >
                <Layers className="h-4 w-4" />
                <span>Group ({selectedComplaintIds.length}) into Incident</span>
              </button>
            )}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs border border-slate-300 rounded-md px-2 py-1.5 text-slate-700"
            >
              <option value="">All Statuses</option>
              <option value="submitted">Submitted</option>
              <option value="under_review">Under Review</option>
              <option value="in_progress">In Progress</option>
              <option value="pending_confirmation">Pending Confirmation</option>
              <option value="closed">Closed</option>
              <option value="reopened">Reopened</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
            <thead className="bg-slate-50 font-semibold text-slate-600">
              <tr>
                <th className="p-3 w-10 text-center">Select</th>
                <th className="p-3">Complaint #</th>
                <th className="p-3">Category</th>
                <th className="p-3">Property</th>
                <th className="p-3">Intake</th>
                <th className="p-3">Status</th>
                <th className="p-3">Linked Incident</th>
                <th className="p-3">Evidence</th>
                <th className="p-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleComplaints.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                  <td className="p-3 text-center">
                    <input
                      type="checkbox"
                      checked={selectedComplaintIds.includes(c.id)}
                      onChange={() => toggleSelectComplaint(c.id)}
                      className="rounded border-slate-300 text-forest-600"
                    />
                  </td>
                  <td className="p-3 max-w-[220px]">
                    <span className="font-mono font-bold text-slate-900 block">{c.complaint_number}</span>
                    <span className="text-slate-500 font-normal text-[11px] block truncate" title={c.description}>
                      {c.description}
                    </span>
                  </td>
                  <td className="p-3 font-medium text-slate-700">{c.category_name}</td>
                  <td className="p-3 text-slate-600">{c.property_number || 'A-101'}</td>
                  <td className="p-3 uppercase font-mono text-[10px] text-slate-500">{c.intake_channel}</td>
                  <td className="p-3">
                    <StatusBadge status={c.status} isUrgent={c.is_urgent} />
                  </td>
                  <td className="p-3">
                    {c.active_incident_number ? (
                      <span className="font-mono font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                        {c.active_incident_number}
                      </span>
                    ) : (
                      <span className="text-slate-400 italic">Unassigned</span>
                    )}
                  </td>
                  <td className="p-3">
                    {attachmentsByComplaint[c.id]?.length > 0 ? (
                      <div className="flex items-center gap-1">
                        {attachmentsByComplaint[c.id].map((att: any) => (
                          <a
                            key={att.id}
                            href={att.download_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={att.file_name}
                            className="text-indigo-600 hover:text-indigo-800"
                          >
                            <Paperclip className="h-3.5 w-3.5" />
                          </a>
                        ))}
                        <span className="text-slate-400">({attachmentsByComplaint[c.id].length})</span>
                      </div>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="p-3 text-slate-400 font-mono text-[11px]">
                    {new Date(c.submitted_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Incidents Management Table */}
      {activeView === 'incidents' && (
      <div className="card-interactive animate-fade-in-up bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="icon-tile bg-indigo-50"><Layers className="h-4 w-4 text-indigo-600" /></span>
            <h2 className="font-display font-semibold text-slate-800 text-sm">Active Society Incidents</h2>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {incidents.map((inc) => (
            <div key={inc.id} className="p-6 hover:bg-slate-50 transition-colors">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-sm text-slate-900">{inc.incident_number}</span>
                  <StatusBadge status={inc.status} />
                  <span className="text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-medium">
                    Routing: {inc.routing_type}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {inc.status !== 'resolved' && inc.status !== 'closed' && (
                    <>
                      <button
                        onClick={() => {
                          const sorted = getSortedStaffForCategory(inc.category_name);
                          if (sorted.length) setSelectedStaffId(sorted[0].id);
                          setAssignIncidentId(inc.id);
                        }}
                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold flex items-center gap-1"
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        <span>Assign Staff</span>
                      </button>

                      <button
                        onClick={() => setUtilityIncidentId(inc.id)}
                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold flex items-center gap-1"
                      >
                        <Truck className="h-3.5 w-3.5" />
                        <span>Lodge Utility</span>
                      </button>

                      <button
                        onClick={() => handleResolveIncident(inc.id)}
                        className="px-2.5 py-1.5 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded text-xs font-semibold flex items-center gap-1 shadow-sm"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Mark Resolved</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              <h3 className="text-sm font-bold text-slate-900 mt-2">{inc.title}</h3>
              <p className="text-xs text-slate-600 mt-1">{inc.description}</p>

              <div className="mt-3 flex items-center gap-4 text-xs text-slate-500">
                <span>Category: <strong className="text-slate-700">{inc.category_name}</strong></span>
                <span>Linked Complaints: <strong className="text-slate-700">{inc.linked_complaint_count}</strong></span>
                {inc.area_description && <span>Area: <strong className="text-slate-700">{inc.area_description}</strong></span>}
              </div>

              {(() => {
                const asg = getLatestAssignmentForIncident(inc.id);
                if (!asg) return null;
                return (
                  <div className="mt-3 p-3 bg-indigo-50 border border-indigo-100 rounded-lg text-xs">
                    <div className="font-semibold text-indigo-900">
                      Field Staff ({asg.staff_name}) — Status: <span className="uppercase">{asg.status.replace('_', ' ')}</span>
                    </div>
                    {asg.completion_notes && (
                      <p className="mt-1 text-indigo-800">
                        <strong>Completion Notes:</strong> {asg.completion_notes}
                      </p>
                    )}
                    {!asg.completion_notes && asg.updates?.length > 0 && (
                      <p className="mt-1 text-indigo-800">
                        <strong>Latest Note:</strong> {asg.updates[asg.updates.length - 1].message}
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>
          ))}
        </div>
      </div>
      )}

      {/* Group Complaints into Incident Modal */}
      <Modal show={showIncidentModal}>
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900">Group Complaints into Shared Incident</h3>
            <p className="text-xs text-slate-500 mt-1">
              Grouping {selectedComplaintIds.length} complaints into a single operational incident.
            </p>

            {/* What the resident(s) actually wrote — shown before the incident fields so the
                officer can judge whether this genuinely warrants an incident without having
                to remember or re-open each complaint row. */}
            <div className="mt-4 p-3 bg-slate-50 border border-slate-200 rounded-lg max-h-48 overflow-y-auto space-y-2.5">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Original Complaint Description(s)</p>
              {complaints
                .filter((c) => selectedComplaintIds.includes(c.id))
                .map((c) => (
                  <div key={c.id} className="text-xs bg-white p-2.5 rounded-md border border-slate-100">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-800">{c.complaint_number}</span>
                      <span className="text-slate-500">{c.category_name} &bull; {c.property_number}</span>
                      {c.is_urgent && <span className="text-rose-600 font-bold text-[10px]">URGENT</span>}
                    </div>
                    <p className="text-slate-700 mt-1">{c.description}</p>
                    {c.urgency_reason && (
                      <p className="text-rose-600 italic mt-0.5">Hazard: {c.urgency_reason}</p>
                    )}
                  </div>
                ))}
            </div>

            <form onSubmit={handleGroupIntoIncident} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Incident Title</label>
                <input
                  type="text"
                  required
                  value={incidentTitle}
                  onChange={(e) => setIncidentTitle(e.target.value)}
                  placeholder="e.g. Block A Water Pump Failure"
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Category</label>
                <select
                  value={incidentCatId}
                  onChange={(e) => setIncidentCatId(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                  required
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Priority</label>
                <select
                  value={incidentPriority}
                  onChange={(e) => setIncidentPriority(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                >
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                  <option value="emergency">Emergency</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Description</label>
                <textarea
                  rows={3}
                  required
                  value={incidentDesc}
                  onChange={(e) => setIncidentDesc(e.target.value)}
                  placeholder="Explain the root problem affecting multiple flats..."
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Area / Location Description</label>
                <input
                  type="text"
                  value={areaDesc}
                  onChange={(e) => setAreaDesc(e.target.value)}
                  placeholder="e.g., Underground pump room near Block A entrance"
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowIncidentModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-md text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-xs font-semibold"
                >
                  Create & Link Incident
                </button>
              </div>
            </form>
          </div>
      </Modal>

      {/* Assign Staff Dialog */}
      <Modal show={!!assignIncidentId}>
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Assign Field Staff</h3>
            <p className="text-xs text-slate-500 mt-1">
              Allocate work assignment to active society staff.
              {(() => {
                const inc = incidents.find((i) => i.id === assignIncidentId);
                return inc?.category_name ? ` Recommended specialist for "${inc.category_name}" shown first.` : '';
              })()}
            </p>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Select Staff Member</label>
                <select
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                >
                  {getSortedStaffForCategory(incidents.find((i) => i.id === assignIncidentId)?.category_name).map((s) => (
                    <option key={s.id} value={s.id}>{s.full_name} ({s.phone || 'Staff'})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Assignment Instructions</label>
                <textarea
                  rows={3}
                  value={assignNotes}
                  onChange={(e) => setAssignNotes(e.target.value)}
                  placeholder="Specific task instructions..."
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignIncidentId(null)}
                  className="px-3 py-1.5 border border-slate-300 rounded-md text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAssignStaff}
                  className="px-4 py-1.5 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded-md text-xs font-semibold"
                >
                  Dispatch Staff
                </button>
              </div>
            </div>
          </div>
      </Modal>

      {/* Lodge Utility Case Dialog */}
      <Modal show={!!utilityIncidentId}>
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Route to External Utility Provider</h3>
            <p className="text-xs text-slate-500 mt-1">Lodge tracking case with K-Electric, SSGC, or Water Board.</p>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Utility Company</label>
                <select
                  value={selectedUtilityId}
                  onChange={(e) => setSelectedUtilityId(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                >
                  {utilities.map((u) => (
                    <option key={u.id} value={u.id}>{u.name} ({u.contact_phone})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Provider External Reference #</label>
                <input
                  type="text"
                  value={externalRef}
                  onChange={(e) => setExternalRef(e.target.value)}
                  placeholder="e.g. KE-998811"
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Expected Due Date</label>
                <input
                  type="datetime-local"
                  value={expectedDueDate}
                  onChange={(e) => setExpectedDueDate(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUtilityIncidentId(null)}
                  className="px-3 py-1.5 border border-slate-300 rounded-md text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleLodgeUtility}
                  className="px-4 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-md text-xs font-semibold"
                >
                  Save Utility Case
                </button>
              </div>
            </div>
          </div>
      </Modal>
      {/* Offline Intake Registration Modal (PR-12) */}
      <Modal show={showOfflineModal}>
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Record Offline Complaint (Walk-in / Phone / WhatsApp)</h3>
            <p className="text-xs text-slate-500 mt-1">Official intake for resident complaints received outside the portal.</p>

            <form onSubmit={handleRecordOffline} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase">Intake Channel</label>
                  <select
                    value={offlineChannel}
                    onChange={(e) => setOfflineChannel(e.target.value)}
                    className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-xs"
                  >
                    <option value="phone">Phone Call</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="office_visit">Office Walk-In</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase">Category</label>
                  <select
                    value={offlineCatId}
                    onChange={(e) => setOfflineCatId(e.target.value)}
                    className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-xs"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Resident Account</label>
                <select
                  value={offlineResidentId}
                  onChange={(e) => setOfflineResidentId(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-xs"
                  required
                >
                  {residents.map((r) => (
                    <option key={r.id} value={r.id}>{r.full_name} ({r.email})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Affected Property</label>
                <select
                  value={offlinePropertyId}
                  onChange={(e) => setOfflinePropertyId(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-xs"
                  required
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.block_name || 'Block'} - {p.property_number} ({p.property_type})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Description</label>
                <textarea
                  rows={3}
                  required
                  value={offlineDesc}
                  onChange={(e) => setOfflineDesc(e.target.value)}
                  placeholder="Details given by the resident..."
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-xs"
                />
              </div>

              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={offlineUrgent}
                    onChange={(e) => setOfflineUrgent(e.target.checked)}
                    className="h-4 w-4 text-rose-600 rounded border-slate-300"
                  />
                  <span className="text-xs font-bold text-rose-900">
                    Flag Urgent Safety Issue (Gas Leak / Electrical Sparking)
                  </span>
                </label>
                {offlineUrgent && (
                  <input
                    type="text"
                    required
                    value={offlineUrgentReason}
                    onChange={(e) => setOfflineUrgentReason(e.target.value)}
                    placeholder="Urgency reason (e.g. Smell of gas near main line)"
                    className="mt-2 block w-full px-2.5 py-1 text-xs border border-rose-300 rounded"
                  />
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowOfflineModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded text-xs font-semibold"
                >
                  Save Offline Complaint
                </button>
              </div>
            </form>
          </div>
      </Modal>
    </div>
  );
};
