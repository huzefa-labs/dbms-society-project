import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../app/auth';
import { api } from '../../api/client';
import { StatusBadge } from '../../components/common/StatusBadge';
import { exportToCsv } from '../../lib/exportCsv';
import { useCountUp } from '../../lib/useCountUp';
import { Modal } from '../../components/common/Modal';
import {
  AlertTriangle,
  ArrowUpRight,
  ArrowLeft,
  Ban,
  CheckCircle,
  Clock,
  Download,
  FileSignature,
  Megaphone,
  PlusCircle,
  RefreshCw,
  Star,
  UploadCloud,
  UserPlus,
  Vote,
  Wallet,
  XCircle,
  X,
  FileText,
  Paperclip,
  Image as ImageIcon,
} from 'lucide-react';

export const ResidentDashboard: React.FC = () => {
  const { profile, resident } = useAuth();
  const [complaints, setComplaints] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [properties, setProperties] = useState<any[]>([]);
  const [authorizedProperties, setAuthorizedProperties] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);


  // New Complaint Form State
  const [showModal, setShowModal] = useState(false);
  const [propertyId, setPropertyId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [isUrgent, setIsUrgent] = useState(false);
  const [urgencyReason, setUrgencyReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Attachments, keyed by complaint id
  const [attachmentsByComplaint, setAttachmentsByComplaint] = useState<Record<string, any[]>>({});
  const [uploadingFor, setUploadingFor] = useState<string | null>(null);

  // Confirmation Modal State
  const [confirmModalComplaint, setConfirmModalComplaint] = useState<any | null>(null);
  const [feedback, setFeedback] = useState('');
  const [rating, setRating] = useState(0);
  const [confirming, setConfirming] = useState(false);

  // Community: Announcements & Polls
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [polls, setPolls] = useState<any[]>([]);
  const [votingPollId, setVotingPollId] = useState<string | null>(null);

  // Which feature panel is open as a modal — the landing page itself only ever
  // shows the welcome banner + stat tiles + this menu; everything else is on demand.
  const [openPanel, setOpenPanel] = useState<null | 'complaints' | 'notices' | 'polls' | 'dues' | 'visitors' | 'documents'>(null);
  const [notifInbox, setNotifInbox] = useState<any[]>([]);

  const loadNotifInbox = async () => {
    try {
      const res = await api.getNotifications();
      setNotifInbox(res.data || []);
    } catch (err) {
      console.error('Failed to load notifications', err);
    }
  };

  const hasUnread = (type: string) => notifInbox.some((n) => n.type === type && !n.read_at);

  // Clears the red "new" indicator for a notification type the moment its page is
  // opened — the dot is a pointer to unseen content, not a persistent badge.
  const markTypeRead = async (type: string) => {
    const unreadIds = notifInbox.filter((n) => n.type === type && !n.read_at).map((n) => n.id);
    if (unreadIds.length === 0) return;
    const now = new Date().toISOString();
    setNotifInbox((prev) => prev.map((n) => (n.type === type ? { ...n, read_at: n.read_at || now } : n)));
    try {
      await Promise.all(unreadIds.map((id) => api.markNotificationRead(id)));
    } catch {
      // Best-effort — a failed ack isn't worth surfacing an error for.
    }
  };

  // Society Dues
  const [myDues, setMyDues] = useState<any[]>([]);
  const [dueProofByDue, setDueProofByDue] = useState<Record<string, any[]>>({});
  const [uploadingDueProofFor, setUploadingDueProofFor] = useState<string | null>(null);
  const [submittingDuePaymentFor, setSubmittingDuePaymentFor] = useState<string | null>(null);

  // Visitor Pre-Approval / Gate Pass
  const [visitors, setVisitors] = useState<any[]>([]);
  const [showVisitorModal, setShowVisitorModal] = useState(false);
  const [visitorName, setVisitorName] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [visitorPurpose, setVisitorPurpose] = useState('');
  const [visitorDate, setVisitorDate] = useState('');
  const [submittingVisitor, setSubmittingVisitor] = useState(false);
  const [visitorFormError, setVisitorFormError] = useState('');

  // Document / Certificate Requests
  const [documentRequests, setDocumentRequests] = useState<any[]>([]);
  const [showDocModal, setShowDocModal] = useState(false);
  const [docPropertyId, setDocPropertyId] = useState('');
  const [docType, setDocType] = useState('residency_certificate');
  const [docNote, setDocNote] = useState('');
  const [submittingDoc, setSubmittingDoc] = useState(false);
  const [docFormError, setDocFormError] = useState('');

  const loadCommunityData = async () => {
    try {
      const [aRes, pRes] = await Promise.all([api.getAnnouncements(), api.getPolls()]);
      setAnnouncements(aRes.data || []);
      setPolls(pRes.data || []);
    } catch (err) {
      console.error('Failed to load community data', err);
    }
  };

  const loadDuesData = async () => {
    try {
      const dRes = await api.getMyDues();
      const dues = dRes.data || [];
      setMyDues(dues);

      const unpaid = dues.filter((d: any) => d.status !== 'paid');
      if (unpaid.length > 0) {
        const entries = await Promise.all(
          unpaid.map((d: any) => api.getAttachments('monthly_due', d.id).then((r) => [d.id, r.data || []] as const).catch(() => [d.id, []] as const))
        );
        setDueProofByDue(Object.fromEntries(entries));
      }
    } catch (err) {
      console.error('Failed to load dues data', err);
    }
  };

  const handleAttachDueProof = async (dueId: string, file: File) => {
    setUploadingDueProofFor(dueId);
    try {
      await api.uploadAttachment('monthly_due', dueId, file);
      toast.success('Proof attached. You can now submit for verification.');
      await loadDuesData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to upload proof.');
    } finally {
      setUploadingDueProofFor(null);
    }
  };

  const handleSubmitDuePayment = async (dueId: string) => {
    setSubmittingDuePaymentFor(dueId);
    try {
      await api.submitDuePayment(dueId);
      toast.success('Payment submitted for verification.');
      await loadDuesData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to submit payment.');
    } finally {
      setSubmittingDuePaymentFor(null);
    }
  };

  const loadVisitorsData = async () => {
    try {
      const vRes = await api.getVisitors();
      setVisitors(vRes.data || []);
    } catch (err) {
      console.error('Failed to load visitors data', err);
    }
  };

  const handleCreateVisitor = async (e: React.FormEvent) => {
    e.preventDefault();
    setVisitorFormError('');
    if (!visitorName.trim() || !visitorDate) {
      setVisitorFormError('Guest name and expected date are required.');
      return;
    }
    setSubmittingVisitor(true);
    try {
      await api.createVisitor({
        visitor_name: visitorName,
        visitor_phone: visitorPhone || undefined,
        purpose: visitorPurpose || undefined,
        expected_date: visitorDate,
      });
      toast.success('Guest pre-approved.');
      setShowVisitorModal(false);
      setVisitorName('');
      setVisitorPhone('');
      setVisitorPurpose('');
      setVisitorDate('');
      await loadVisitorsData();
    } catch (err: any) {
      setVisitorFormError(err.response?.data?.message || 'Failed to pre-approve guest.');
    } finally {
      setSubmittingVisitor(false);
    }
  };

  const handleCancelVisitor = async (visitorId: string) => {
    try {
      await api.updateVisitorStatus(visitorId, 'cancelled');
      toast.success('Guest pass cancelled.');
      await loadVisitorsData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to cancel guest pass.');
    }
  };

  const loadDocumentRequestsData = async () => {
    try {
      const dRes = await api.getMyDocumentRequests();
      setDocumentRequests(dRes.data || []);
    } catch (err) {
      console.error('Failed to load document requests', err);
    }
  };

  const handleCreateDocumentRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setDocFormError('');
    if (!docPropertyId) {
      setDocFormError('Please select a property.');
      return;
    }
    setSubmittingDoc(true);
    try {
      await api.createDocumentRequest({ property_id: docPropertyId, request_type: docType, note: docNote || undefined });
      toast.success('Request submitted to the society office.');
      setShowDocModal(false);
      setDocNote('');
      await loadDocumentRequestsData();
    } catch (err: any) {
      setDocFormError(err.response?.data?.message || 'Failed to submit request.');
    } finally {
      setSubmittingDoc(false);
    }
  };

  const handleVote = async (pollId: string, optionId: string) => {
    setVotingPollId(pollId);
    try {
      await api.voteOnPoll(pollId, optionId);
      toast.success('Vote recorded.');
      await loadCommunityData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to cast vote.');
    } finally {
      setVotingPollId(null);
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [cRes, catRes, pRes, meRes] = await Promise.all([
        api.getComplaints(),
        api.getCategories(),
        api.getProperties(),
        api.me().catch(() => null),
      ]);
      const loadedComplaints = cRes.data.items || [];
      setComplaints(loadedComplaints);
      setCategories(catRes.data || []);
      setProperties(pRes.data || []);

      // Attachments load in one batched call, fired after the complaints themselves are
      // already on screen — evidence photos are secondary detail, not something worth
      // delaying the whole list for. One request total instead of one per complaint.
      if (loadedComplaints.length > 0) {
        api.getAttachmentsBulk('complaint', loadedComplaints.map((c: any) => c.id))
          .then((r) => setAttachmentsByComplaint(r.data || {}))
          .catch((err) => console.error('Failed to load attachments', err));
      }

      const liveProps = meRes?.data?.resident?.properties || resident?.properties || [];
      setAuthorizedProperties(liveProps);

      if (liveProps.length > 0) {
        setPropertyId(liveProps[0].property_id);
      } else if (pRes.data?.length) {
        setPropertyId(pRes.data[0].id);
      }
      if (catRes.data?.length) {
        setCategoryId(catRes.data[0].id);
      }
    } catch (err) {
      console.error('Error fetching resident dashboard data', err);
    } finally {
      setLoading(false);
    }
  };


  useEffect(() => {
    loadData();
    loadCommunityData();
    loadDuesData();
    loadVisitorsData();
    loadDocumentRequestsData();
    loadNotifInbox();
  }, [resident]);

  useEffect(() => {
    if (!docPropertyId) {
      if (authorizedProperties.length > 0) setDocPropertyId(authorizedProperties[0].property_id);
      else if (properties.length > 0) setDocPropertyId(properties[0].id);
    }
  }, [authorizedProperties, properties]);

  const handleCreateComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!description.trim()) {
      setFormError('Please describe the problem.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.createComplaint({
        property_id: propertyId,
        category_id: categoryId,
        description,
        is_urgent: isUrgent,
        urgency_reason: isUrgent ? urgencyReason : undefined,
      });

      if (selectedFile) {
        try {
          await api.uploadAttachment('complaint', res.data.id, selectedFile);
        } catch (uploadErr) {
          console.error('Complaint was created but the photo failed to upload', uploadErr);
        }
      }

      setShowModal(false);
      setDescription('');
      setIsUrgent(false);
      setUrgencyReason('');
      setSelectedFile(null);
      await loadData();
    } catch (err: any) {
      setFormError(err.response?.data?.message || 'Failed to submit complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAttachFileToExisting = async (complaintId: string, file: File) => {
    setUploadingFor(complaintId);
    try {
      await api.uploadAttachment('complaint', complaintId, file);
      toast.success('File attached.');
      await loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to upload file.');
    } finally {
      setUploadingFor(null);
    }
  };

  const handleResolutionResponse = async (outcome: 'confirmed' | 'rejected') => {
    if (!confirmModalComplaint) return;
    setConfirming(true);
    try {
      await api.confirmComplaintResolution(confirmModalComplaint.id, outcome, feedback, outcome === 'confirmed' && rating > 0 ? rating : undefined);
      setConfirmModalComplaint(null);
      setFeedback('');
      setRating(0);
      toast.success(outcome === 'confirmed' ? 'Resolution confirmed — complaint closed.' : 'Resolution rejected — complaint reopened.');
      await loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to submit confirmation.');
    } finally {
      setConfirming(false);
    }
  };

  const pendingConfirmations = complaints.filter((c) => c.status === 'pending_confirmation');
  const unpaidDues = myDues.filter((d) => d.status === 'unpaid');
  const totalUnpaidDues = unpaidDues.reduce((sum, d) => sum + Number(d.amount), 0);

  const now = new Date();
  const openCount = complaints.filter((c) => !['closed', 'cancelled'].includes(c.status)).length;
  const closedCount = complaints.filter((c) => c.status === 'closed').length;
  const thisMonthCount = complaints.filter((c) => {
    const d = new Date(c.submitted_at);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;

  const openCountDisplay = useCountUp(openCount);
  const pendingCountDisplay = useCountUp(pendingConfirmations.length);
  const closedCountDisplay = useCountUp(closedCount);
  const thisMonthCountDisplay = useCountUp(thisMonthCount);

  const handleExportCsv = () => {
    exportToCsv(
      'my-complaints',
      complaints.map((c) => ({
        complaint_number: c.complaint_number,
        category: c.category_name,
        property: c.property_number,
        status: c.status,
        is_urgent: c.is_urgent,
        description: c.description,
        submitted_at: c.submitted_at,
      }))
    );
  };

  return (
    <div className="space-y-6">
      {!openPanel && (
      <>
      {/* Top Banner & Quick Action */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-semibold text-slate-900 tracking-tight">Resident Portal</h1>
          <p className="text-xs text-slate-500 mt-1">
            Welcome, {profile?.full_name}. Manage and track your residential complaints.
          </p>
        </div>

        <button
          onClick={() => {
            const currentProps = authorizedProperties.length > 0 ? authorizedProperties : (resident?.properties || []);
            if (currentProps.length > 0) {
              setPropertyId(currentProps[0].property_id);
            }
            setShowModal(true);
          }}
          className="group inline-flex items-center gap-2 px-4 py-2.5 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded-lg font-semibold text-sm shadow-sm transition-all duration-300 ease-smooth hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0"
        >
          <PlusCircle className="h-4 w-4" />
          <span>New Complaint</span>
          <ArrowUpRight className="btn-arrow h-3.5 w-3.5" />
        </button>

      </div>

      {/* Personal mini-dashboard */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card-interactive animate-fade-in-up bg-white p-4 rounded-xl border border-slate-200 shadow-sm" style={{ animationDelay: '0ms' }}>
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Open</span>
          <span className="text-2xl font-display font-semibold text-indigo-600 mt-1 block">{openCountDisplay}</span>
          <span className="text-[10px] text-slate-400 mt-0.5 block">Not yet closed</span>
        </div>
        <div className="card-interactive animate-fade-in-up bg-white p-4 rounded-xl border border-slate-200 shadow-sm" style={{ animationDelay: '60ms' }}>
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Pending Your Confirmation</span>
          <span className="text-2xl font-display font-semibold text-orange-600 mt-1 block">{pendingCountDisplay}</span>
          <span className="text-[10px] text-slate-400 mt-0.5 block">Awaiting your sign-off</span>
        </div>
        <div className="card-interactive animate-fade-in-up bg-white p-4 rounded-xl border border-slate-200 shadow-sm" style={{ animationDelay: '120ms' }}>
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Closed</span>
          <span className="text-2xl font-display font-semibold text-emerald-600 mt-1 block">{closedCountDisplay}</span>
          <span className="text-[10px] text-slate-400 mt-0.5 block">Resolved &amp; confirmed</span>
        </div>
        <div className="card-interactive animate-fade-in-up bg-white p-4 rounded-xl border border-slate-200 shadow-sm" style={{ animationDelay: '180ms' }}>
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">This Month</span>
          <span className="text-2xl font-display font-semibold text-slate-900 mt-1 block">{thisMonthCountDisplay}</span>
          <span className="text-[10px] text-slate-400 mt-0.5 block">Complaints lodged</span>
        </div>
      </div>

      {/* Pending Confirmations Alert — kept visible on the landing page since it's
          time-sensitive, not routine browsing content. */}
      {pendingConfirmations.length > 0 && (
        <div className="animate-fade-in-up bg-orange-50 border-2 border-orange-300 p-5 rounded-xl">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-6 w-6 text-orange-600 shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-orange-900">
                Action Required: {pendingConfirmations.length} Complaint(s) Pending Your Confirmation
              </h3>
              <p className="text-xs text-orange-700 mt-0.5">
                Work has been reported resolved by society maintenance. Please inspect and confirm or reject resolution.
              </p>
            </div>
          </div>
          <div className="mt-4 space-y-2">
            {pendingConfirmations.map((c) => (
              <div key={c.id} className="bg-white p-3.5 rounded-lg border border-orange-200 flex items-center justify-between">
                <div>
                  <span className="font-mono text-xs font-bold text-slate-800">{c.complaint_number}</span>
                  <span className="text-xs text-slate-500 ml-2">• {c.category_name}</span>
                  <p className="text-xs text-slate-700 mt-1">{c.description}</p>
                </div>
                <button
                  onClick={() => { setConfirmModalComplaint(c); setRating(0); setFeedback(''); }}
                  className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-md shadow-sm transition-colors"
                >
                  Review & Confirm
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unpaid Dues Reminder — same reasoning, stays visible. */}
      {unpaidDues.length > 0 && (
        <div className="animate-fade-in-up bg-amber-50 border-2 border-amber-300 p-5 rounded-xl flex items-center gap-3">
          <Wallet className="h-6 w-6 text-amber-600 shrink-0" />
          <div>
            <h3 className="text-sm font-display font-semibold text-amber-900">
              Reminder: {unpaidDues.length} Unpaid Due{unpaidDues.length > 1 ? 's' : ''} &mdash; Rs {totalUnpaidDues.toLocaleString('en-PK')} Outstanding
            </h3>
            <p className="text-xs text-amber-700 mt-0.5">
              {unpaidDues.length > 1
                ? 'You have maintenance bills from multiple months still unpaid. Please settle these with the society office.'
                : 'Please settle this month\'s maintenance bill with the society office.'}
            </p>
          </div>
        </div>
      )}

      {/* Feature Menu — the rest of the portal lives behind these tiles so the
          landing page stays a simple welcome + dashboard, not an endless scroll. */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {[
          { key: 'complaints' as const, label: 'My Complaints', icon: FileText, tile: 'bg-forest-50', iconColor: 'text-forest-600', badge: openCount || null, dot: pendingConfirmations.length > 0, notifType: null },
          { key: 'notices' as const, label: 'Society Notices', icon: Megaphone, tile: 'bg-indigo-50', iconColor: 'text-indigo-600', badge: null, dot: hasUnread('announcement'), notifType: 'announcement' },
          { key: 'polls' as const, label: 'Society Polls', icon: Vote, tile: 'bg-purple-50', iconColor: 'text-purple-600', badge: null, dot: hasUnread('poll'), notifType: 'poll' },
          { key: 'dues' as const, label: 'My Society Dues', icon: Wallet, tile: 'bg-amber-50', iconColor: 'text-amber-600', badge: unpaidDues.length || null, dot: hasUnread('due_payment'), notifType: 'due_payment' },
          { key: 'visitors' as const, label: 'Visitor / Guest Pass', icon: UserPlus, tile: 'bg-indigo-50', iconColor: 'text-indigo-600', badge: visitors.filter((v) => v.status === 'expected').length || null, dot: hasUnread('visitor'), notifType: 'visitor' },
          { key: 'documents' as const, label: 'Document Requests', icon: FileSignature, tile: 'bg-amber-50', iconColor: 'text-amber-600', badge: documentRequests.filter((r) => r.status === 'pending').length || null, dot: hasUnread('document_request'), notifType: 'document_request' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              onClick={() => { setOpenPanel(item.key); if (item.notifType) markTypeRead(item.notifType); }}
              className="card-interactive animate-fade-in-up relative bg-white p-4 rounded-xl border border-slate-200 shadow-sm text-left flex items-center gap-3"
            >
              <span className={`icon-tile ${item.tile} h-10 w-10`}>
                <Icon className={`h-5 w-5 ${item.iconColor}`} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-display font-semibold text-slate-800">{item.label}</span>
                {item.badge ? <span className="block text-[11px] text-slate-500 mt-0.5">{item.badge} to review</span> : null}
              </span>
              {item.dot && <span className="absolute top-3 right-3 h-2 w-2 rounded-full bg-rose-500 animate-pulse" />}
            </button>
          );
        })}
      </div>
      </>
      )}

      {/* Page: My Complaints */}
      {openPanel === 'complaints' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden animate-fade-in-up">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <button onClick={() => setOpenPanel(null)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
              <ArrowLeft className="h-4 w-4" /> Back to Overview
            </button>
            <h2 className="font-display font-semibold text-slate-800 text-sm">My Registered Complaints</h2>
            <div className="flex items-center gap-1">
              <button
                onClick={handleExportCsv}
                disabled={complaints.length === 0}
                className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-700 px-2 py-1 rounded-md text-xs font-semibold disabled:opacity-40"
                title="Export as CSV"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
              <button onClick={loadData} className="text-slate-400 hover:text-slate-600 p-1 rounded-md" title="Refresh">
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-slate-400 text-sm">Loading complaints...</div>
          ) : complaints.length === 0 ? (
            <div className="p-12 text-center text-slate-400">
              <FileText className="h-10 w-10 mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-600">No complaints registered yet.</p>
              <p className="text-xs text-slate-400 mt-1">Submit your first complaint using the button above.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {complaints.map((c, idx) => (
                <div
                  key={c.id}
                  className="p-6 border-l-4 border-l-transparent hover:border-l-forest-400 hover:bg-forest-50/30 transition-all duration-300 ease-smooth animate-fade-in-up"
                  style={{ animationDelay: `${Math.min(idx, 8) * 40}ms` }}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-sm text-slate-900">{c.complaint_number}</span>
                      <StatusBadge status={c.status} isUrgent={c.is_urgent} />
                    </div>
                    <span className="text-xs text-slate-400 flex items-center gap-1 font-mono">
                      <Clock className="h-3.5 w-3.5" />
                      {new Date(c.submitted_at).toLocaleString()}
                    </span>
                  </div>

                  <div className="mt-3 text-xs text-slate-500 flex items-center gap-4">
                    <span>Category: <strong className="text-slate-700">{c.category_name}</strong></span>
                    <span>Property: <strong className="text-slate-700">{c.property_number || 'A-101'}</strong></span>
                    {c.active_incident_number && (
                      <span className="text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded font-mono font-semibold">
                        Linked to: {c.active_incident_number}
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-sm text-slate-800 leading-relaxed">{c.description}</p>
                  {c.urgency_reason && (
                    <div className="mt-2 text-xs text-rose-700 bg-rose-50 p-2 rounded border border-rose-100">
                      <strong>Urgency Reason:</strong> {c.urgency_reason}
                    </div>
                  )}

                  {['pending_confirmation', 'reopened', 'closed'].includes(c.status) && c.status_history?.length > 0 && (
                    <div className="mt-2 text-xs text-emerald-800 bg-emerald-50 p-2 rounded border border-emerald-100">
                      <strong>Resolution Note:</strong> {c.status_history[c.status_history.length - 1].reason}
                    </div>
                  )}

                  {/* Attachments - stay visible throughout the complaint's lifecycle */}
                  <div className="mt-3 pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                        <Paperclip className="h-3 w-3" /> Attachments ({attachmentsByComplaint[c.id]?.length || 0})
                      </span>
                      {!['closed', 'cancelled'].includes(c.status) && (
                        <label className="text-[11px] font-semibold text-forest-600 hover:text-forest-700 cursor-pointer flex items-center gap-1">
                          {uploadingFor === c.id ? 'Uploading...' : '+ Add Photo'}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,application/pdf"
                            className="hidden"
                            disabled={uploadingFor === c.id}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleAttachFileToExisting(c.id, file);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )}
                    </div>
                    {attachmentsByComplaint[c.id]?.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {attachmentsByComplaint[c.id].map((att: any) => (
                          <a
                            key={att.id}
                            href={att.download_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1.5 px-2 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md text-[11px] text-slate-600 transition-colors"
                          >
                            {att.mime_type?.startsWith('image/') ? (
                              <ImageIcon className="h-3.5 w-3.5 text-indigo-500" />
                            ) : (
                              <FileText className="h-3.5 w-3.5 text-slate-500" />
                            )}
                            <span className="max-w-[120px] truncate">{att.file_name}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 4-Step Lifecycle Visual Stepper */}
                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 mb-1.5">
                      <span>Workflow Progress</span>
                      <span className="capitalize font-mono font-bold text-slate-700">Current: {c.status.replace('_', ' ')}</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      <div className={`p-1.5 rounded text-center text-[10px] font-bold ${
                        ['submitted', 'under_review', 'in_progress', 'pending_confirmation', 'closed'].includes(c.status)
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-slate-100 text-slate-400'
                      }`}>
                        1. Submitted (Office Triage)
                      </div>
                      <div className={`p-1.5 rounded text-center text-[10px] font-bold ${
                        ['under_review', 'in_progress', 'pending_confirmation', 'closed'].includes(c.status)
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-slate-100 text-slate-400'
                      }`}>
                        2. Staff Working on Fix
                      </div>
                      <div className={`p-1.5 rounded text-center text-[10px] font-bold ${
                        c.status === 'pending_confirmation'
                          ? 'bg-orange-100 text-orange-900 border-2 border-orange-400 font-extrabold shadow-sm'
                          : ['closed'].includes(c.status)
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-slate-100 text-slate-400'
                      }`}>
                        3. Action: Resident Approval
                      </div>
                      <div className={`p-1.5 rounded text-center text-[10px] font-bold ${
                        c.status === 'closed'
                          ? 'bg-emerald-600 text-white'
                          : c.status === 'reopened'
                          ? 'bg-amber-600 text-white'
                          : 'bg-slate-100 text-slate-400'
                      }`}>
                        4. {c.status === 'reopened' ? 'Reopened' : 'Resolved & Closed'}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Page: Society Notices */}
      {openPanel === 'notices' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden animate-fade-in-up">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <button onClick={() => setOpenPanel(null)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
              <ArrowLeft className="h-4 w-4" /> Back to Overview
            </button>
            <div className="flex items-center gap-1.5">
              <span className="icon-tile bg-indigo-50"><Megaphone className="h-4 w-4 text-indigo-600" /></span>
              <h2 className="font-display font-semibold text-slate-800 text-sm">Society Notices</h2>
            </div>
          </div>
          <div className="p-4 space-y-2.5">
            {announcements.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No notices posted yet.</p>
            ) : (
              announcements.map((a) => {
                const borderColor = a.severity === 'event' ? 'border-l-emerald-500' : a.severity === 'warning' ? 'border-l-amber-500' : 'border-l-indigo-500';
                return (
                  <div key={a.id} className={`p-3 bg-slate-50 rounded-lg border-l-4 ${borderColor}`}>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-xs text-slate-900">{a.title}</span>
                      <span className="text-[10px] text-slate-400">{new Date(a.created_at).toLocaleDateString()}</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{a.body}</p>
                    <p className="text-[10px] text-slate-400 mt-1">Posted by {a.posted_by_name || 'Society Administrator'}</p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Page: Society Polls */}
      {openPanel === 'polls' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden animate-fade-in-up">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <button onClick={() => setOpenPanel(null)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
              <ArrowLeft className="h-4 w-4" /> Back to Overview
            </button>
            <div className="flex items-center gap-1.5">
              <span className="icon-tile bg-purple-50"><Vote className="h-4 w-4 text-purple-600" /></span>
              <h2 className="font-display font-semibold text-slate-800 text-sm">Society Polls</h2>
            </div>
          </div>
          <div className="p-4 space-y-4">
            {polls.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No polls created yet.</p>
            ) : (
              polls.map((p) => (
                <div key={p.id} className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                  <p className="text-xs font-semibold text-slate-900">{p.question}</p>
                  <div className="mt-2 space-y-1.5">
                    {p.options.map((o: any) => {
                      const pct = p.total_votes > 0 ? Math.round((o.vote_count / p.total_votes) * 100) : 0;
                      const isMyVote = p.my_vote_option_id === o.id;
                      if (p.my_vote_option_id) {
                        return (
                          <div key={o.id} className="relative">
                            <div className="flex items-center justify-between text-[11px] mb-0.5">
                              <span className={isMyVote ? 'font-bold text-purple-700' : 'text-slate-600'}>
                                {o.label}{isMyVote ? ' (your vote)' : ''}
                              </span>
                              <span className="text-slate-400">{pct}%</span>
                            </div>
                            <div className="bg-slate-200 rounded-full h-2 overflow-hidden">
                              <div className="bg-purple-500 h-2 rounded-full" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      }
                      return (
                        <button
                          key={o.id}
                          disabled={votingPollId === p.id}
                          onClick={() => handleVote(p.id, o.id)}
                          className="w-full text-left px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-[11px] text-slate-700 hover:border-purple-300 hover:bg-purple-50 transition-colors disabled:opacity-50"
                        >
                          {o.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1.5">{p.total_votes} vote(s) total</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Page: My Society Dues */}
      {openPanel === 'dues' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden animate-fade-in-up">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <button onClick={() => setOpenPanel(null)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
              <ArrowLeft className="h-4 w-4" /> Back to Overview
            </button>
            <div className="flex items-center gap-1.5">
              <span className="icon-tile bg-forest-50"><Wallet className="h-4 w-4 text-forest-600" /></span>
              <h2 className="font-display font-semibold text-slate-800 text-sm">My Society Dues</h2>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {myDues.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No dues on record.</p>
            ) : (
              myDues.map((d) => {
                const proofCount = (dueProofByDue[d.id] || []).length;
                return (
                  <div key={d.id} className="px-6 py-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-sm font-semibold text-slate-900">
                          {new Date(d.billing_month).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
                        </span>
                        <span className="text-xs text-slate-500 ml-2">Property {d.property_number}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold text-slate-900">Rs {Number(d.amount).toLocaleString('en-PK')}</span>
                        <StatusBadge status={d.status} />
                      </div>
                    </div>
                    {d.status === 'unpaid' && (
                      <div className="mt-2 flex items-center gap-3 flex-wrap">
                        <label className="text-[11px] font-semibold text-forest-600 hover:text-forest-700 cursor-pointer flex items-center gap-1">
                          <UploadCloud className="h-3.5 w-3.5" />
                          {uploadingDueProofFor === d.id ? 'Uploading...' : proofCount > 0 ? 'Replace Proof' : 'Attach Payment Proof'}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,application/pdf"
                            className="hidden"
                            disabled={uploadingDueProofFor === d.id}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleAttachDueProof(d.id, file);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        {proofCount > 0 && (
                          <>
                            <span className="text-[11px] text-slate-400">{proofCount} file(s) attached</span>
                            <button
                              onClick={() => handleSubmitDuePayment(d.id)}
                              disabled={submittingDuePaymentFor === d.id}
                              className="px-2.5 py-1 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded-md text-[11px] font-semibold disabled:opacity-50"
                            >
                              {submittingDuePaymentFor === d.id ? 'Submitting...' : 'Submit for Verification'}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                    {d.status === 'pending_verification' && (
                      <p className="mt-1.5 text-[11px] text-amber-700">
                        Payment proof submitted — awaiting society office verification.
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Page: Visitor / Guest Pass */}
      {openPanel === 'visitors' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden animate-fade-in-up">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <button onClick={() => setOpenPanel(null)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
              <ArrowLeft className="h-4 w-4" /> Back to Overview
            </button>
            <div className="flex items-center gap-1.5">
              <span className="icon-tile bg-indigo-50"><UserPlus className="h-4 w-4 text-indigo-600" /></span>
              <h2 className="font-display font-semibold text-slate-800 text-sm">Visitor / Guest Pass</h2>
            </div>
            <button
              onClick={() => setShowVisitorModal(true)}
              className="px-2.5 py-1.5 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1"
            >
              <PlusCircle className="h-3.5 w-3.5" /> Pre-Approve
            </button>
          </div>
          <div className="p-4 space-y-2.5">
            {visitors.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No guests pre-approved yet.</p>
            ) : (
              visitors.map((v) => (
                <div key={v.id} className="p-3 bg-slate-50 rounded-lg border border-slate-100 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-semibold text-xs text-slate-900 block truncate">{v.visitor_name}</span>
                    <span className="text-[11px] text-slate-500">
                      Expected {new Date(v.expected_date).toLocaleDateString()}
                      {v.purpose ? ` • ${v.purpose}` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <StatusBadge status={v.status} />
                    {v.status === 'expected' && (
                      <button
                        onClick={() => handleCancelVisitor(v.id)}
                        title="Cancel guest pass"
                        className="p-1 text-slate-400 hover:text-rose-600 rounded"
                      >
                        <Ban className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Page: Document Requests */}
      {openPanel === 'documents' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden animate-fade-in-up">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <button onClick={() => setOpenPanel(null)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
              <ArrowLeft className="h-4 w-4" /> Back to Overview
            </button>
            <div className="flex items-center gap-1.5">
              <span className="icon-tile bg-amber-50"><FileSignature className="h-4 w-4 text-amber-600" /></span>
              <h2 className="font-display font-semibold text-slate-800 text-sm">Document Requests</h2>
            </div>
            <button
              onClick={() => setShowDocModal(true)}
              className="px-2.5 py-1.5 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1"
            >
              <PlusCircle className="h-3.5 w-3.5" /> Request
            </button>
          </div>
          <div className="p-4 space-y-2.5">
            {documentRequests.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No document requests submitted yet.</p>
            ) : (
              documentRequests.map((r) => (
                <div key={r.id} className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-xs text-slate-900">
                      {r.request_type.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase())}
                    </span>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">{r.property_label}</p>
                  {r.admin_note && (
                    <p className="text-[11px] text-slate-600 mt-1 italic">Office note: {r.admin_note}</p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* New Complaint Modal */}
      <Modal show={showModal}>
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-slate-200">
            <h2 className="text-lg font-bold text-slate-900">Lodge New Society Complaint</h2>
            <p className="text-xs text-slate-500 mt-1">
              Complaints are triaged by society complaint officers and dispatched to internal staff or external utilities.
            </p>

            {formError && (
              <div className="mt-3 p-3 bg-red-50 text-red-600 text-xs rounded-lg border border-red-200">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreateComplaint} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Property / House / Flat</label>
                <select
                  value={propertyId}
                  onChange={(e) => setPropertyId(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                  required
                >
                  {(authorizedProperties.length > 0 ? authorizedProperties : (resident?.properties || [])).length > 0 ? (
                    (authorizedProperties.length > 0 ? authorizedProperties : resident!.properties).map((rp) => (
                      <option key={rp.property_id} value={rp.property_id}>
                        Unit {rp.property_number} ({rp.relationship_type}) — Authorized
                      </option>
                    ))
                  ) : (
                    properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.block_name || 'Block'} - {p.property_number} ({p.property_type})
                      </option>
                    ))
                  )}

                </select>

              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Category</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                  required
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Problem Description</label>
                <textarea
                  rows={4}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the fault clearly..."
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-forest-500 focus:border-forest-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">
                  Attach Photo / Document (Optional)
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-forest-50 file:text-forest-700 hover:file:bg-forest-100"
                />
                {selectedFile && (
                  <p className="mt-1 text-[11px] text-slate-500">Selected: {selectedFile.name}</p>
                )}
              </div>

              {/* Safety Urgency Flag (PR-09) */}
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isUrgent}
                    onChange={(e) => setIsUrgent(e.target.checked)}
                    className="h-4 w-4 text-rose-600 rounded border-slate-300"
                  />
                  <span className="text-xs font-bold text-rose-900">
                    Mark as Urgent Safety Hazard (Gas Leakage / Sparking Wire)
                  </span>
                </label>
                {isUrgent && (
                  <input
                    type="text"
                    required
                    value={urgencyReason}
                    onChange={(e) => setUrgencyReason(e.target.value)}
                    placeholder="Provide urgency reason (e.g., active sparking outside meter)"
                    className="mt-2 block w-full px-3 py-1.5 border border-rose-300 rounded text-xs bg-white text-rose-900"
                  />
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowModal(false); setSelectedFile(null); }}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-md text-xs font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded-md text-xs font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Lodge Complaint'}
                </button>
              </div>
            </form>
          </div>
      </Modal>

      {/* Resident Confirmation / Rejection Modal (PR-10) */}
      <Modal show={!!confirmModalComplaint}>
        {confirmModalComplaint && (
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Confirm Resolution</h3>
            <p className="text-xs text-slate-500 mt-1">
              Complaint <strong className="font-mono text-slate-800">{confirmModalComplaint.complaint_number}</strong>
            </p>

            <div className="my-4 p-3 bg-slate-50 rounded-lg border border-slate-100 text-xs text-slate-700">
              <p className="font-semibold text-slate-900 mb-1">Reported Fault:</p>
              <p>{confirmModalComplaint.description}</p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 uppercase">
                Rate the Work (if confirming)
              </label>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(rating === n ? 0 : n)}
                    className="p-0.5"
                    title={`${n} star${n > 1 ? 's' : ''}`}
                  >
                    <Star className={`h-6 w-6 ${n <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                  </button>
                ))}
                {rating > 0 && (
                  <span className="text-xs text-slate-500 ml-1">{rating}/5</span>
                )}
              </div>
            </div>

            <div className="space-y-3 mt-4">
              <label className="block text-xs font-semibold text-slate-700 uppercase">
                Feedback / Notes (Optional)
              </label>
              <textarea
                rows={3}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Was the work done properly? Any remaining issues?"
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs"
              />
            </div>

            <div className="mt-6 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                disabled={confirming}
                onClick={() => handleResolutionResponse('confirmed')}
                className="flex-1 inline-flex justify-center items-center gap-1.5 py-2.5 px-3 btn-sheen bg-forest-600 hover:bg-forest-700 text-white text-xs font-semibold rounded-md shadow-sm transition-colors"
              >
                <CheckCircle className="h-4 w-4" />
                <span>Confirm & Close</span>
              </button>

              <button
                type="button"
                disabled={confirming}
                onClick={() => handleResolutionResponse('rejected')}
                className="flex-1 inline-flex justify-center items-center gap-1.5 py-2.5 px-3 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-md shadow-sm transition-colors"
              >
                <XCircle className="h-4 w-4" />
                <span>Reject & Reopen</span>
              </button>
            </div>

            <button
              onClick={() => { setConfirmModalComplaint(null); setRating(0); }}
              className="mt-3 w-full py-1 text-center text-xs text-slate-400 hover:text-slate-600"
            >
              Cancel
            </button>
          </div>
        )}
      </Modal>

      {/* Modal: Pre-Approve Visitor */}
      <Modal show={showVisitorModal}>
        <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
          <h3 className="text-base font-bold text-slate-900">Pre-Approve a Guest</h3>
          <p className="text-xs text-slate-500 mt-1">The gate desk will see this entry on the expected date.</p>

          <form onSubmit={handleCreateVisitor} className="mt-4 space-y-3">
            {visitorFormError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-700">{visitorFormError}</div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase">Guest Name</label>
              <input
                type="text"
                required
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-forest-500 focus:border-forest-500"
                placeholder="e.g. Ali Raza"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase">Phone (Optional)</label>
              <input
                type="tel"
                value={visitorPhone}
                onChange={(e) => setVisitorPhone(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-forest-500 focus:border-forest-500"
                placeholder="03xx-xxxxxxx"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase">Expected Date</label>
              <input
                type="date"
                required
                min={new Date().toISOString().split('T')[0]}
                value={visitorDate}
                onChange={(e) => setVisitorDate(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-forest-500 focus:border-forest-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase">Purpose (Optional)</label>
              <input
                type="text"
                value={visitorPurpose}
                onChange={(e) => setVisitorPurpose(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-forest-500 focus:border-forest-500"
                placeholder="e.g. Family visit, delivery"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={submittingVisitor}
                className="flex-1 py-2 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded-md text-xs font-semibold disabled:opacity-50"
              >
                {submittingVisitor ? 'Saving...' : 'Pre-Approve Guest'}
              </button>
              <button
                type="button"
                onClick={() => setShowVisitorModal(false)}
                className="px-4 py-2 border border-slate-300 text-slate-600 rounded-md text-xs font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Modal: Request Document */}
      <Modal show={showDocModal}>
        <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
          <h3 className="text-base font-bold text-slate-900">Request a Document</h3>
          <p className="text-xs text-slate-500 mt-1">The society office will issue this once processed.</p>

          <form onSubmit={handleCreateDocumentRequest} className="mt-4 space-y-3">
            {docFormError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-700">{docFormError}</div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase">Property</label>
              <select
                value={docPropertyId}
                onChange={(e) => setDocPropertyId(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-forest-500 focus:border-forest-500"
              >
                {(authorizedProperties.length > 0
                  ? authorizedProperties.map((p: any) => ({ id: p.property_id, label: p.property_number || p.property_id }))
                  : properties.map((p: any) => ({ id: p.id, label: p.property_number }))
                ).map((p: any) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase">Document Type</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-forest-500 focus:border-forest-500"
              >
                <option value="residency_certificate">Residency Certificate</option>
                <option value="noc">No-Objection Certificate (NOC)</option>
                <option value="ownership_proof">Ownership Proof</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase">Note (Optional)</label>
              <textarea
                rows={3}
                value={docNote}
                onChange={(e) => setDocNote(e.target.value)}
                placeholder="Any detail the office should know (e.g. purpose of the certificate)"
                className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-xs"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={submittingDoc}
                className="flex-1 py-2 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded-md text-xs font-semibold disabled:opacity-50"
              >
                {submittingDoc ? 'Submitting...' : 'Submit Request'}
              </button>
              <button
                type="button"
                onClick={() => setShowDocModal(false)}
                className="px-4 py-2 border border-slate-300 text-slate-600 rounded-md text-xs font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
};
