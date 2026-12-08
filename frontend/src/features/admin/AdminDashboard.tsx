import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { api } from '../../api/client';
import { exportToCsv } from '../../lib/exportCsv';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Modal } from '../../components/common/Modal';
import {
  ArrowUpRight,
  DoorOpen,
  Download,
  Home,
  Megaphone,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Users,
  Building,
  BarChart3,
  UserCheck,
  Vote,
  Wallet,
  FileSignature,
} from 'lucide-react';


export const AdminDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'users' | 'properties' | 'audit' | 'analytics' | 'fund' | 'community' | 'documents' | 'visitors'>('analytics');
  const [users, setUsers] = useState<any[]>([]);
  const [properties, setProperties] = useState<any[]>([]);
  const [occupancy, setOccupancy] = useState<any[]>([]);
  const [blocks, setBlocks] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any | null>(null);
  const [fund, setFund] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  // Shared report-duration filter for Analytics + Society Fund tabs
  const [rangeMode, setRangeMode] = useState<'7' | '30' | 'all' | 'custom'>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const getRangeParams = (): { start_date?: string; end_date?: string } => {
    const today = new Date();
    const toISODate = (d: Date) => d.toISOString().split('T')[0];

    if (rangeMode === '7' || rangeMode === '30') {
      const days = rangeMode === '7' ? 7 : 30;
      const start = new Date(today);
      start.setDate(start.getDate() - days);
      return { start_date: toISODate(start), end_date: toISODate(today) };
    }
    if (rangeMode === 'custom' && customStart && customEnd) {
      return { start_date: customStart, end_date: customEnd };
    }
    return {};
  };

  const loadAnalytics = async () => {
    try {
      const anRes = await api.getAdminAnalytics(getRangeParams());
      setAnalytics(anRes.data);
    } catch (err) {
      console.error('Failed to load analytics', err);
    }
  };

  const loadFund = async () => {
    try {
      const fundRes = await api.getFundOverview(getRangeParams());
      setFund(fundRes.data);
    } catch (err) {
      console.error('Failed to load fund overview', err);
    }
  };

  useEffect(() => {
    loadAnalytics();
    loadFund();
  }, [rangeMode, customStart, customEnd]);

  // Property Resident Association Modal
  const [showAssocModal, setShowAssocModal] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [assocPropertyId, setAssocPropertyId] = useState('');
  const [relationType, setRelationType] = useState('owner');
  const [validFromDate, setValidFromDate] = useState(new Date().toISOString().split('T')[0]);

  // Create Property Modal
  const [showCreatePropModal, setShowCreatePropModal] = useState(false);
  const [newPropBlockId, setNewPropBlockId] = useState('');
  const [newPropNumber, setNewPropNumber] = useState('');
  const [newPropType, setNewPropType] = useState('flat');
  const [newPropNote, setNewPropNote] = useState('');
  const [creatingProp, setCreatingProp] = useState(false);

  // Community: Announcements & Polls
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [polls, setPolls] = useState<any[]>([]);
  const [showAnnouncementModal, setShowAnnouncementModal] = useState(false);
  const [newAnnTitle, setNewAnnTitle] = useState('');
  const [newAnnBody, setNewAnnBody] = useState('');
  const [newAnnSeverity, setNewAnnSeverity] = useState<'info' | 'warning' | 'event'>('info');
  const [creatingAnn, setCreatingAnn] = useState(false);
  const [showPollModal, setShowPollModal] = useState(false);
  const [newPollQuestion, setNewPollQuestion] = useState('');
  const [newPollOptions, setNewPollOptions] = useState(['', '']);
  const [creatingPoll, setCreatingPoll] = useState(false);

  // Society Dues
  const [dues, setDues] = useState<any[]>([]);
  const [duesAmount, setDuesAmount] = useState('3000');
  const [generatingDues, setGeneratingDues] = useState(false);

  const loadDuesData = async () => {
    try {
      const dRes = await api.getAllDues();
      setDues(dRes.data || []);
    } catch (err) {
      console.error('Failed to load dues', err);
    }
  };

  const handleGenerateDues = async () => {
    setGeneratingDues(true);
    try {
      const today = new Date();
      const billingMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
      const res = await api.generateDues({ amount_per_unit: Number(duesAmount), billing_month: billingMonth });
      toast.success(`Generated ${res.data.created} bill(s); ${res.data.skipped_already_billed} already billed this month.`);
      await loadDuesData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to generate dues.');
    } finally {
      setGeneratingDues(false);
    }
  };

  const handleMarkDuePaid = async (dueId: string, newStatus: 'unpaid' | 'pending_verification' | 'paid') => {
    try {
      await api.updateDueStatus(dueId, newStatus);
      toast.success(`Marked as ${newStatus.replace(/_/g, ' ')}.`);
      await loadDuesData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update due status.');
    }
  };

  const handleViewDueProof = async (dueId: string) => {
    try {
      const res = await api.getAttachments('monthly_due', dueId);
      const files = res.data || [];
      if (files.length === 0) {
        toast.error('No proof attached.');
        return;
      }
      window.open(files[files.length - 1].download_url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error('Failed to load proof.');
    }
  };

  const loadCommunityData = async () => {
    try {
      const [aRes, pRes] = await Promise.all([api.getAnnouncements(), api.getPolls()]);
      setAnnouncements(aRes.data || []);
      setPolls(pRes.data || []);
    } catch (err) {
      console.error('Failed to load community data', err);
    }
  };

  // Visitor Gate Log — approvals are admin-only; complaint officers only handle complaints.
  const [visitors, setVisitors] = useState<any[]>([]);
  const [visitorActionFor, setVisitorActionFor] = useState<string | null>(null);

  const loadVisitors = async () => {
    try {
      const vRes = await api.getVisitors();
      setVisitors(vRes.data || []);
    } catch (err) {
      console.error('Failed to load visitor gate log', err);
    }
  };

  const handleVisitorAction = async (visitorId: string, status: 'checked_in' | 'checked_out') => {
    setVisitorActionFor(visitorId);
    try {
      await api.updateVisitorStatus(visitorId, status);
      await loadVisitors();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update visitor status.');
    } finally {
      setVisitorActionFor(null);
    }
  };

  // Document / Certificate Requests
  const [documentRequests, setDocumentRequests] = useState<any[]>([]);
  const [processingDocId, setProcessingDocId] = useState<string | null>(null);
  const [rejectNoteFor, setRejectNoteFor] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const loadDocumentRequests = async () => {
    try {
      const res = await api.getAllDocumentRequests();
      setDocumentRequests(res.data || []);
    } catch (err) {
      console.error('Failed to load document requests', err);
    }
  };

  const handleIssueDocument = async (requestId: string) => {
    setProcessingDocId(requestId);
    try {
      await api.updateDocumentRequestStatus(requestId, 'issued');
      toast.success('Document marked as issued.');
      await loadDocumentRequests();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update request.');
    } finally {
      setProcessingDocId(null);
    }
  };

  const handleRejectDocument = async (requestId: string) => {
    setProcessingDocId(requestId);
    try {
      await api.updateDocumentRequestStatus(requestId, 'rejected', rejectNote || undefined);
      toast.success('Request rejected.');
      setRejectNoteFor(null);
      setRejectNote('');
      await loadDocumentRequests();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update request.');
    } finally {
      setProcessingDocId(null);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingAnn(true);
    try {
      await api.createAnnouncement({ title: newAnnTitle, body: newAnnBody, severity: newAnnSeverity });
      toast.success('Announcement posted.');
      setShowAnnouncementModal(false);
      setNewAnnTitle('');
      setNewAnnBody('');
      setNewAnnSeverity('info');
      await loadCommunityData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to post announcement.');
    } finally {
      setCreatingAnn(false);
    }
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedOptions = newPollOptions.map((o) => o.trim()).filter(Boolean);
    if (trimmedOptions.length < 2) {
      toast.error('A poll needs at least 2 options.');
      return;
    }
    setCreatingPoll(true);
    try {
      await api.createPoll({ question: newPollQuestion, options: trimmedOptions.map((label) => ({ label })) });
      toast.success('Poll created.');
      setShowPollModal(false);
      setNewPollQuestion('');
      setNewPollOptions(['', '']);
      await loadCommunityData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to create poll.');
    } finally {
      setCreatingPoll(false);
    }
  };

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const [uRes, pRes, aRes, occRes, bRes] = await Promise.all([
        api.getUsers(),
        api.getProperties(),
        api.getAuditLogs(),
        api.getPropertyOccupancy(),
        api.getBlocks(),
      ]);
      setUsers(uRes.data.items || []);
      setProperties(pRes.data || []);
      setAuditLogs(aRes.data.items || []);
      setOccupancy(occRes.data || []);
      setBlocks(bRes.data || []);

      if (uRes.data.items?.length) {
        setSelectedUserId(uRes.data.items[0].id);
      }
      if (pRes.data?.length) {
        setAssocPropertyId(pRes.data[0].id);
      }
      if (bRes.data?.length) {
        setNewPropBlockId(bRes.data[0].id);
      }
    } catch (err) {
      console.error('Failed to load admin data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
    loadCommunityData();
    loadDuesData();
    loadDocumentRequests();
    loadVisitors();
  }, []);

  const handleVerifyResident = async (profileId: string, outcome: 'verified' | 'rejected') => {
    try {
      await api.verifyResident(profileId, outcome);
      toast.success(`Resident verification updated to: ${outcome}`);
      await loadAdminData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Verification update failed');
    }
  };

  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [bulkVerifying, setBulkVerifying] = useState(false);
  const toggleSelectUser = (id: string) => {
    setSelectedUserIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };
  const handleBulkVerify = async () => {
    setBulkVerifying(true);
    try {
      await Promise.all(selectedUserIds.map((id) => api.verifyResident(id, 'verified')));
      toast.success(`${selectedUserIds.length} resident(s) verified.`);
      setSelectedUserIds([]);
      await loadAdminData();
    } catch (err: any) {
      toast.error('Some verifications may have failed — refresh to check.');
    } finally {
      setBulkVerifying(false);
    }
  };

  const handleRoleChange = async (profileId: string, newRole: string) => {
    if (!confirm(`Are you sure you want to change user role to ${newRole}?`)) return;
    try {
      await api.updateUserRole(profileId, newRole);
      toast.success('Role updated.');
      await loadAdminData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Role change failed');
    }
  };

  const handleCreateAssociation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.associatePropertyResident({
        resident_id: selectedUserId,
        property_id: assocPropertyId,
        relationship_type: relationType,
        valid_from: validFromDate,
      });
      setShowAssocModal(false);
      toast.success('Property association recorded.');
      await loadAdminData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Association failed');
    }
  };

  const handleCreateProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingProp(true);
    try {
      await api.createProperty({
        block_id: newPropBlockId,
        property_number: newPropNumber,
        property_type: newPropType,
        address_note: newPropNote,
      });
      setShowCreatePropModal(false);
      setNewPropNumber('');
      setNewPropNote('');
      toast.success('Property created.');
      await loadAdminData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to create property');
    } finally {
      setCreatingProp(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-semibold text-slate-900 tracking-tight">Society Administration</h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage society properties, monitor resident ownership/tenancy directory, and audit all mutations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowCreatePropModal(true)}
            className="group px-3 py-2 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Create Property</span>
            <ArrowUpRight className="btn-arrow h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setShowAssocModal(true)}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
          >
            <Home className="h-4 w-4" />
            <span>Link Resident</span>
          </button>
          <button
            onClick={() => { setActiveTab('community'); setShowAnnouncementModal(true); }}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
          >
            <Megaphone className="h-4 w-4" />
            <span>Post Announcement</span>
          </button>
          <button
            onClick={() => { setActiveTab('community'); setShowPollModal(true); }}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1.5 transition-colors"
          >
            <Vote className="h-4 w-4" />
            <span>Create Poll</span>
          </button>
          <button
            onClick={loadAdminData}
            className="p-2 text-slate-400 hover:text-slate-600 rounded-lg transition-colors"
            title="Refresh"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm px-4 pt-3 flex space-x-4 overflow-x-auto">
        <button
          onClick={() => setActiveTab('analytics')}
          className={`shrink-0 whitespace-nowrap pb-3 text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 border-b-2 ${
            activeTab === 'analytics'
              ? 'border-forest-600 text-forest-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          <span>Society Analytics</span>
        </button>

        <button
          onClick={() => setActiveTab('fund')}
          className={`shrink-0 whitespace-nowrap pb-3 text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 border-b-2 ${
            activeTab === 'fund'
              ? 'border-forest-600 text-forest-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Wallet className="h-4 w-4" />
          <span>Society Fund</span>
        </button>

        <button
          onClick={() => setActiveTab('properties')}
          className={`shrink-0 whitespace-nowrap pb-3 text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 border-b-2 ${
            activeTab === 'properties'
              ? 'border-forest-600 text-forest-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Building className="h-4 w-4" />
          <span>Properties & Occupancy Directory ({occupancy.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('users')}
          className={`shrink-0 whitespace-nowrap pb-3 text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 border-b-2 ${
            activeTab === 'users'
              ? 'border-forest-600 text-forest-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>User Profiles & Verification ({users.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('audit')}
          className={`shrink-0 whitespace-nowrap pb-3 text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 border-b-2 ${
            activeTab === 'audit'
              ? 'border-forest-600 text-forest-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Shield className="h-4 w-4" />
          <span>Append-Only Audit Trail</span>
        </button>

        <button
          onClick={() => setActiveTab('community')}
          className={`shrink-0 whitespace-nowrap pb-3 text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 border-b-2 ${
            activeTab === 'community'
              ? 'border-forest-600 text-forest-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Megaphone className="h-4 w-4" />
          <span>Community</span>
        </button>

        <button
          onClick={() => setActiveTab('documents')}
          className={`shrink-0 whitespace-nowrap pb-3 text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 border-b-2 ${
            activeTab === 'documents'
              ? 'border-forest-600 text-forest-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileSignature className="h-4 w-4" />
          <span>Document Requests {documentRequests.filter((d) => d.status === 'pending').length > 0 ? `(${documentRequests.filter((d) => d.status === 'pending').length})` : ''}</span>
        </button>

        <button
          onClick={() => setActiveTab('visitors')}
          className={`shrink-0 whitespace-nowrap pb-3 text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-1.5 border-b-2 ${
            activeTab === 'visitors'
              ? 'border-forest-600 text-forest-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <UserCheck className="h-4 w-4" />
          <span>Visitor Gate Log</span>
        </button>
      </div>

      {/* Shared report-duration filter for Analytics + Fund tabs */}
      {(activeTab === 'analytics' || activeTab === 'fund') && (
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Report Duration:</span>
          <div className="flex items-center gap-1.5">
            {([
              { key: '7', label: 'Last 7 Days' },
              { key: '30', label: 'Last 30 Days' },
              { key: 'all', label: 'All Time' },
              { key: 'custom', label: 'Custom Range' },
            ] as const).map((opt) => (
              <button
                key={opt.key}
                onClick={() => setRangeMode(opt.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  rangeMode === opt.key
                    ? 'bg-forest-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {rangeMode === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="text-xs border border-slate-300 rounded-md px-2 py-1.5"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="text-xs border border-slate-300 rounded-md px-2 py-1.5"
              />
            </div>
          )}
        </div>
      )}

      {activeTab === 'analytics' && analytics && (
        <div className="space-y-6">
          <div className="flex justify-end">
            <button
              onClick={() => exportToCsv('society-analytics', [
                { metric: 'Registered Users', value: analytics.total_residents + analytics.total_officers + analytics.total_staff + analytics.total_admins },
                { metric: 'Total Complaints', value: analytics.total_complaints },
                { metric: 'Resolved', value: analytics.resolved_complaints },
                { metric: 'Pending', value: analytics.pending_complaints },
                { metric: 'Solving Accuracy %', value: analytics.solving_accuracy_percent },
                ...analytics.complaints_by_property.map((p: any) => ({ metric: `Complaints - ${p.block_name} ${p.property_number}`, value: p.total_complaints })),
                ...analytics.complaints_by_category.map((c: any) => ({ metric: `Complaints - ${c.category_name}`, value: c.total_complaints })),
              ])}
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-slate-700 px-2 py-1 rounded-md text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" />
              Export as CSV
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Registered Users</span>
              <span className="text-2xl font-black text-slate-900 mt-1 block">
                {analytics.total_residents + analytics.total_officers + analytics.total_staff + analytics.total_admins}
              </span>
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                {analytics.total_residents} residents • {analytics.total_officers} officers • {analytics.total_staff} staff • {analytics.total_admins} admin
              </span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Total Complaints</span>
              <span className="text-2xl font-black text-forest-700 mt-1 block">{analytics.total_complaints}</span>
              <span className="text-[10px] text-slate-400 mt-0.5 block">All-time, all residents</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Resolved vs Pending</span>
              <span className="text-2xl font-black text-emerald-600 mt-1 block">
                {analytics.resolved_complaints} <span className="text-slate-300">/</span> <span className="text-amber-600">{analytics.pending_complaints}</span>
              </span>
              <span className="text-[10px] text-slate-400 mt-0.5 block">Closed / Still open</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Solving Accuracy</span>
              <span className="text-2xl font-black text-forest-600 mt-1 block">
                {analytics.solving_accuracy_percent !== null ? `${analytics.solving_accuracy_percent}%` : '—'}
              </span>
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                {analytics.confirmed_count} confirmed • {analytics.rejected_count} rejected by residents
              </span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
              <h2 className="font-display font-semibold text-slate-800 text-sm">Complaints by Flat / Property</h2>
              <p className="text-[11px] text-slate-500">Jis flat se sabse zyada complaints aa rahi hain, wo sabse upar.</p>
            </div>
            <div className="p-6 space-y-3">
              {analytics.complaints_by_property.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">Abhi tak koi complaint register nahi hui.</p>
              ) : (
                analytics.complaints_by_property.map((p: any) => {
                  const maxCount = analytics.complaints_by_property[0].total_complaints;
                  const widthPct = Math.max(8, (p.total_complaints / maxCount) * 100);
                  return (
                    <div key={`${p.block_name}-${p.property_number}`} className="flex items-center gap-3">
                      <span className="w-28 shrink-0 text-xs font-semibold text-slate-700">
                        {p.block_name} - {p.property_number}
                      </span>
                      <div className="flex-1 bg-slate-100 rounded-full h-5 overflow-hidden">
                        <div
                          className="bg-forest-500 h-5 rounded-full flex items-center justify-end pr-2"
                          style={{ width: `${widthPct}%` }}
                        >
                          <span className="text-[10px] font-bold text-white">{p.total_complaints}</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
              <h2 className="font-display font-semibold text-slate-800 text-sm">Complaints by Problem Category</h2>
              <p className="text-[11px] text-slate-500">Kis qisam ka masla (Water/Electricity/Gas waghera) sabse zyada aa raha hai.</p>
            </div>
            <div className="p-6 space-y-3">
              {analytics.complaints_by_category.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">Is duration mein koi complaint nahi mili.</p>
              ) : (
                analytics.complaints_by_category.map((c: any) => {
                  const maxCount = analytics.complaints_by_category[0].total_complaints;
                  const widthPct = Math.max(8, (c.total_complaints / maxCount) * 100);
                  return (
                    <div key={c.category_name} className="flex items-center gap-3">
                      <span className="w-28 shrink-0 text-xs font-semibold text-slate-700">
                        {c.category_name}
                      </span>
                      <div className="flex-1 bg-slate-100 rounded-full h-5 overflow-hidden">
                        <div
                          className="bg-rose-500 h-5 rounded-full flex items-center justify-end pr-2"
                          style={{ width: `${widthPct}%` }}
                        >
                          <span className="text-[10px] font-bold text-white">{c.total_complaints}</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: Society Fund */}
      {activeTab === 'fund' && fund && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Monthly Budget</span>
              <span className="text-2xl font-black text-slate-900 mt-1 block">
                Rs {Number(fund.monthly_budget).toLocaleString('en-PK')}
              </span>
              <span className="text-[10px] text-slate-400 mt-0.5 block">Society maintenance fund</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                Spent {rangeMode === 'all' ? '(All Time)' : rangeMode === 'custom' ? '(Selected Range)' : `(Last ${rangeMode} Days)`}
              </span>
              <span className="text-2xl font-black text-rose-600 mt-1 block">
                Rs {Number(fund.total_spent_in_range).toLocaleString('en-PK')}
              </span>
              <span className="text-[10px] text-slate-400 mt-0.5 block">{fund.transaction_count_in_range} bill(s) in this duration</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Total Spent (All Time)</span>
              <span className="text-2xl font-black text-amber-600 mt-1 block">
                Rs {Number(fund.total_spent_all_time).toLocaleString('en-PK')}
              </span>
              <span className="text-[10px] text-slate-400 mt-0.5 block">Since fund was created</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Remaining Balance</span>
              <span className={`text-2xl font-black mt-1 block ${Number(fund.remaining_balance) < 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                Rs {Number(fund.remaining_balance).toLocaleString('en-PK')}
              </span>
              <span className="text-[10px] text-slate-400 mt-0.5 block">Budget minus all-time spend</span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
              <h2 className="font-display font-semibold text-slate-800 text-sm">Expense / Bill History</h2>
              <p className="text-[11px] text-slate-500">
                Har complaint resolve hone par automatically bill ban kar fund se katta hai (resident confirm karne par).
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="p-3">Date</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Description</th>
                    <th className="p-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fund.transactions.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-slate-400">
                        Is duration mein koi bill nahi bana.
                      </td>
                    </tr>
                  ) : (
                    fund.transactions.map((t: any) => (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="p-3 text-slate-500 font-mono">{new Date(t.created_at).toLocaleDateString()}</td>
                        <td className="p-3 font-semibold text-slate-800">{t.category_name || '—'}</td>
                        <td className="p-3 text-slate-600">{t.description}</td>
                        <td className="p-3 text-right font-bold text-rose-600">Rs {Number(t.amount).toLocaleString('en-PK')}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="font-display font-semibold text-slate-800 text-sm">Monthly Dues</h2>
                <p className="text-[11px] text-slate-500">
                  Generate this month's maintenance bill for every active property, and track who has paid.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1">
                  <span className="text-xs text-slate-500">Rs</span>
                  <input
                    type="number"
                    value={duesAmount}
                    onChange={(e) => setDuesAmount(e.target.value)}
                    className="w-20 px-2 py-1.5 border border-slate-300 rounded-md text-xs"
                  />
                  <span className="text-xs text-slate-500">/ unit</span>
                </div>
                <button
                  onClick={handleGenerateDues}
                  disabled={generatingDues}
                  className="px-3 py-1.5 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded-lg text-xs font-semibold shadow-sm disabled:opacity-50"
                >
                  {generatingDues ? 'Generating...' : "Generate This Month's Bills"}
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="p-3">Property</th>
                    <th className="p-3">Billing Month</th>
                    <th className="p-3 text-right">Amount</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dues.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-slate-400">
                        No dues generated yet. Click "Generate This Month's Bills" above.
                      </td>
                    </tr>
                  ) : (
                    dues.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50">
                        <td className="p-3 font-semibold text-slate-900">{d.property_number}</td>
                        <td className="p-3 text-slate-500 font-mono">
                          {new Date(d.billing_month).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                        </td>
                        <td className="p-3 text-right font-bold text-slate-800">Rs {Number(d.amount).toLocaleString('en-PK')}</td>
                        <td className="p-3"><StatusBadge status={d.status} /></td>
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {d.status === 'pending_verification' && (
                              <button
                                onClick={() => handleViewDueProof(d.id)}
                                className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded text-[11px] font-semibold"
                              >
                                View Proof
                              </button>
                            )}
                            {d.status === 'unpaid' && (
                              <button
                                onClick={() => handleMarkDuePaid(d.id, 'paid')}
                                className="px-2 py-1 bg-forest-50 hover:bg-forest-100 text-forest-700 rounded text-[11px] font-semibold"
                              >
                                Mark Paid
                              </button>
                            )}
                            {d.status === 'pending_verification' && (
                              <>
                                <button
                                  onClick={() => handleMarkDuePaid(d.id, 'paid')}
                                  className="px-2 py-1 bg-forest-50 hover:bg-forest-100 text-forest-700 rounded text-[11px] font-semibold"
                                >
                                  Confirm Paid
                                </button>
                                <button
                                  onClick={() => handleMarkDuePaid(d.id, 'unpaid')}
                                  className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded text-[11px] font-semibold"
                                >
                                  Reject Proof
                                </button>
                              </>
                            )}
                            {d.status === 'paid' && (
                              <button
                                onClick={() => handleMarkDuePaid(d.id, 'unpaid')}
                                className="px-2 py-1 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded text-[11px] font-semibold"
                              >
                                Mark Unpaid
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: Properties & Occupancy Directory */}
      {activeTab === 'properties' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="font-display font-semibold text-slate-800 text-sm">Society Property Occupancy Directory</h2>
              <p className="text-[11px] text-slate-500">
                Complete overview of who owns each unit, who is currently residing on rent/lease, and active fault counts.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="p-3">Unit Number</th>
                  <th className="p-3">Block</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Registered Owner</th>
                  <th className="p-3">Current Residents / Tenants</th>
                  <th className="p-3">Active Issues</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {occupancy.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="p-3 font-bold font-mono text-slate-900">{p.property_number}</td>
                    <td className="p-3 text-slate-700">{p.block_name || p.block_code}</td>
                    <td className="p-3 capitalize text-slate-600">{p.property_type}</td>
                    <td className="p-3">
                      {p.owner ? (
                        <div>
                          <div className="font-semibold text-slate-900">{p.owner.full_name}</div>
                          {p.owner.phone && <div className="text-[10px] text-slate-500">{p.owner.phone}</div>}
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">No registered owner</span>
                      )}
                    </td>
                    <td className="p-3">
                      {p.occupants?.length ? (
                        <div className="space-y-1">
                          {p.occupants.map((occ: any, idx: number) => (
                            <div key={idx} className="flex items-center gap-1.5">
                              <span className="font-medium text-slate-800">{occ.full_name}</span>
                              <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 capitalize">
                                {occ.relationship_type.replace('_', ' ')}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">Vacant / Unoccupied</span>
                      )}
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        p.active_complaints_count > 0 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-500'
                      }`}>
                        {p.active_complaints_count} open
                      </span>
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        p.occupancy_status === 'Occupied' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {p.occupancy_status}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => {
                          setAssocPropertyId(p.id);
                          setShowAssocModal(true);
                        }}
                        className="px-2.5 py-1 bg-forest-50 hover:bg-forest-100 text-forest-700 rounded text-[11px] font-semibold transition-colors"
                      >
                        + Link Resident
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Users & Verification */}
      {activeTab === 'users' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="font-display font-semibold text-slate-800 text-sm">Registered Profiles & Roles</h2>
              <p className="text-[11px] text-slate-500">
                Verify resident accounts to authorize complaint submissions, or update organizational roles.
              </p>
            </div>
            {selectedUserIds.length > 0 && (
              <button
                onClick={handleBulkVerify}
                disabled={bulkVerifying}
                className="px-3 py-1.5 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded-lg text-xs font-semibold shadow-sm disabled:opacity-50"
              >
                {bulkVerifying ? 'Verifying...' : `Verify Selected (${selectedUserIds.length})`}
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="p-3 w-10 text-center">Select</th>
                  <th className="p-3">Full Name</th>
                  <th className="p-3">Email</th>
                  <th className="p-3">Phone</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="p-3 text-center">
                      {u.role === 'resident' && (
                        <input
                          type="checkbox"
                          checked={selectedUserIds.includes(u.id)}
                          onChange={() => toggleSelectUser(u.id)}
                          className="rounded border-slate-300 text-forest-600"
                        />
                      )}
                    </td>
                    <td className="p-3 font-semibold text-slate-900">{u.full_name}</td>
                    <td className="p-3 text-slate-600">{u.email}</td>
                    <td className="p-3 text-slate-500">{u.phone || '—'}</td>
                    <td className="p-3 font-semibold uppercase text-[11px] text-indigo-700">
                      {u.role.replace('_', ' ')}
                    </td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        u.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                      }`}>
                        {u.is_active ? 'ACTIVE' : 'DEACTIVATED'}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {u.role === 'resident' && (
                          <>
                            <button
                              onClick={() => handleVerifyResident(u.id, 'verified')}
                              className="px-2 py-1 bg-forest-50 hover:bg-forest-100 text-forest-700 rounded text-[11px] font-semibold"
                              title="Verify Resident Property Occupancy"
                            >
                              Verify
                            </button>
                            <button
                              onClick={() => handleVerifyResident(u.id, 'rejected')}
                              className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-700 rounded text-[11px] font-semibold"
                              title="Reject Resident Verification"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        <select
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.id, e.target.value)}
                          className="border border-slate-300 rounded px-2 py-1 text-xs"
                        >
                          <option value="resident">Resident</option>
                          <option value="field_staff">Field Staff</option>
                          <option value="complaint_officer">Complaint Officer</option>
                          <option value="administrator">Administrator</option>
                        </select>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Audit Log Trail (AT-21) */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="icon-tile bg-slate-100"><Shield className="h-4 w-4 text-slate-700" /></span>
              <h2 className="font-display font-semibold text-slate-800 text-sm">Append-Only System Audit Trail</h2>
            </div>
            <span className="text-xs text-slate-400 font-mono">Immutable Log</span>
          </div>

          <div className="overflow-x-auto max-h-96">
            <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-600 sticky top-0">
                <tr>
                  <th className="p-3">Timestamp</th>
                  <th className="p-3">Actor</th>
                  <th className="p-3">Action</th>
                  <th className="p-3">Entity Type</th>
                  <th className="p-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="p-3 text-slate-400">{new Date(log.created_at).toLocaleString()}</td>
                    <td className="p-3 font-sans font-medium text-slate-800">{log.actor_name || 'System'}</td>
                    <td className="p-3 font-bold text-indigo-700">{log.action}</td>
                    <td className="p-3 text-slate-600 uppercase text-[10px]">{log.entity_type}</td>
                    <td className="p-3 text-slate-500 max-w-xs truncate">
                      {log.new_values ? JSON.stringify(log.new_values) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: Community - Announcements & Polls */}
      {activeTab === 'community' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="icon-tile bg-indigo-50"><Megaphone className="h-4 w-4 text-indigo-600" /></span>
                <h2 className="font-display font-semibold text-slate-800 text-sm">Society Announcements</h2>
              </div>
              <button
                onClick={() => setShowAnnouncementModal(true)}
                className="px-2.5 py-1.5 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1"
              >
                <Plus className="h-3.5 w-3.5" /> New
              </button>
            </div>
            <div className="p-4 space-y-2.5 max-h-96 overflow-y-auto">
              {announcements.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">No announcements posted yet.</p>
              ) : (
                announcements.map((a) => (
                  <div key={a.id} className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-xs text-slate-900">{a.title}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        a.severity === 'event' ? 'bg-emerald-100 text-emerald-800'
                          : a.severity === 'warning' ? 'bg-amber-100 text-amber-800'
                          : 'bg-indigo-100 text-indigo-800'
                      }`}>
                        {a.severity}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{a.body}</p>
                    <p className="text-[10px] text-slate-400 mt-1.5">
                      Posted by {a.posted_by_name} &bull; {new Date(a.created_at).toLocaleDateString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="icon-tile bg-purple-50"><Vote className="h-4 w-4 text-purple-600" /></span>
                <h2 className="font-display font-semibold text-slate-800 text-sm">Society Polls</h2>
              </div>
              <button
                onClick={() => setShowPollModal(true)}
                className="px-2.5 py-1.5 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded-lg text-xs font-semibold shadow-sm flex items-center gap-1"
              >
                <Plus className="h-3.5 w-3.5" /> New
              </button>
            </div>
            <div className="p-4 space-y-4 max-h-96 overflow-y-auto">
              {polls.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">No polls created yet.</p>
              ) : (
                polls.map((p) => (
                  <div key={p.id} className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                    <p className="text-xs font-semibold text-slate-900">{p.question}</p>
                    <div className="mt-2 space-y-1.5">
                      {p.options.map((o: any) => {
                        const pct = p.total_votes > 0 ? Math.round((o.vote_count / p.total_votes) * 100) : 0;
                        return (
                          <div key={o.id}>
                            <div className="flex items-center justify-between text-[11px] mb-0.5">
                              <span className="text-slate-600">{o.label}</span>
                              <span className="text-slate-400">{o.vote_count} ({pct}%)</span>
                            </div>
                            <div className="bg-slate-200 rounded-full h-2 overflow-hidden">
                              <div className="bg-purple-500 h-2 rounded-full" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1.5">{p.total_votes} vote(s) total</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'documents' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100">
            <h2 className="font-display font-semibold text-slate-800 text-sm">Resident Document & Certificate Requests</h2>
            <p className="text-[11px] text-slate-500">Residency certificates, NOCs, and ownership proofs requested by residents.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="p-3">Resident</th>
                  <th className="p-3">Property</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Note</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Requested</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {documentRequests.length === 0 ? (
                  <tr><td colSpan={7} className="p-6 text-center text-slate-400">No document requests yet.</td></tr>
                ) : (
                  documentRequests.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50 align-top">
                      <td className="p-3 font-semibold text-slate-900">{r.resident_name}</td>
                      <td className="p-3 text-slate-600">{r.property_label}</td>
                      <td className="p-3 text-slate-600">{r.request_type.replace(/_/g, ' ')}</td>
                      <td className="p-3 text-slate-500 max-w-[200px]">
                        {r.note || '—'}
                        {r.status === 'rejected' && r.admin_note && (
                          <div className="mt-1 text-[11px] text-rose-600 italic">Office: {r.admin_note}</div>
                        )}
                      </td>
                      <td className="p-3"><StatusBadge status={r.status} /></td>
                      <td className="p-3 text-slate-500">{new Date(r.created_at).toLocaleDateString()}</td>
                      <td className="p-3">
                        {r.status === 'pending' ? (
                          rejectNoteFor === r.id ? (
                            <div className="space-y-1.5 min-w-[160px]">
                              <input
                                type="text"
                                value={rejectNote}
                                onChange={(e) => setRejectNote(e.target.value)}
                                placeholder="Reason (optional)"
                                className="w-full px-2 py-1 border border-slate-300 rounded text-[11px]"
                              />
                              <div className="flex gap-1">
                                <button
                                  onClick={() => handleRejectDocument(r.id)}
                                  disabled={processingDocId === r.id}
                                  className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded text-[11px] font-semibold disabled:opacity-50"
                                >
                                  Confirm Reject
                                </button>
                                <button
                                  onClick={() => { setRejectNoteFor(null); setRejectNote(''); }}
                                  className="px-2 py-1 border border-slate-300 rounded text-[11px]"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex gap-1.5">
                              <button
                                onClick={() => handleIssueDocument(r.id)}
                                disabled={processingDocId === r.id}
                                className="px-2.5 py-1 bg-forest-600 hover:bg-forest-700 text-white rounded text-[11px] font-semibold disabled:opacity-50"
                              >
                                Issue
                              </button>
                              <button
                                onClick={() => setRejectNoteFor(r.id)}
                                disabled={processingDocId === r.id}
                                className="px-2.5 py-1 border border-slate-300 text-slate-600 hover:bg-slate-50 rounded text-[11px] font-semibold disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </div>
                          )
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'visitors' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-1.5">
            <span className="icon-tile bg-indigo-50"><UserCheck className="h-4 w-4 text-indigo-600" /></span>
            <h2 className="font-display font-semibold text-slate-800 text-sm">Visitor Gate Log</h2>
          </div>
          <div className="divide-y divide-slate-100 max-h-[32rem] overflow-y-auto">
            {visitors.filter((v) => ['expected', 'checked_in'].includes(v.status)).length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No expected guests on record.</p>
            ) : (
              visitors
                .filter((v) => ['expected', 'checked_in'].includes(v.status))
                .sort((a, b) => a.expected_date.localeCompare(b.expected_date))
                .map((v) => (
                  <div key={v.id} className="px-6 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="font-semibold text-xs text-slate-900">{v.visitor_name}</span>
                      <span className="text-[11px] text-slate-500 ml-2">
                        {v.resident_name} &bull; {v.property_label || 'Unit N/A'}
                      </span>
                      <p className="text-[11px] text-slate-400">
                        Expected {new Date(v.expected_date).toLocaleDateString()}
                        {v.purpose ? ` • ${v.purpose}` : ''}
                        {v.visitor_phone ? ` • ${v.visitor_phone}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusBadge status={v.status} />
                      {v.status === 'expected' && (
                        <button
                          onClick={() => handleVisitorAction(v.id, 'checked_in')}
                          disabled={visitorActionFor === v.id}
                          className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-[11px] font-semibold flex items-center gap-1 disabled:opacity-50"
                        >
                          <UserCheck className="h-3 w-3" /> Check In
                        </button>
                      )}
                      {v.status === 'checked_in' && (
                        <button
                          onClick={() => handleVisitorAction(v.id, 'checked_out')}
                          disabled={visitorActionFor === v.id}
                          className="px-2.5 py-1 bg-forest-600 hover:bg-forest-700 text-white rounded-md text-[11px] font-semibold flex items-center gap-1 disabled:opacity-50"
                        >
                          <DoorOpen className="h-3 w-3" /> Check Out
                        </button>
                      )}
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>
      )}

      {/* Modal: Create Property */}
      <Modal show={showCreatePropModal}>
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Create New Society Property</h3>
            <p className="text-xs text-slate-500 mt-1">
              Add a new house or apartment unit across any society block.
            </p>

            <form onSubmit={handleCreateProperty} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Block</label>
                <select
                  value={newPropBlockId}
                  onChange={(e) => setNewPropBlockId(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                  required
                >
                  {blocks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Property Unit Number</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. A-301 or House 55"
                  value={newPropNumber}
                  onChange={(e) => setNewPropNumber(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Property Type</label>
                <select
                  value={newPropType}
                  onChange={(e) => setNewPropType(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                >
                  <option value="flat">Flat / Apartment</option>
                  <option value="house">House / Bungalow</option>
                  <option value="other">Commercial / Other</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Address Notes / Floor</label>
                <input
                  type="text"
                  placeholder="e.g. 3rd Floor Park View"
                  value={newPropNote}
                  onChange={(e) => setNewPropNote(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreatePropModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingProp}
                  className="px-4 py-1.5 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded text-xs font-semibold"
                >
                  {creatingProp ? 'Creating...' : 'Create Property'}
                </button>
              </div>
            </form>
          </div>
      </Modal>

      {/* Modal: Link Resident to Property */}
      <Modal show={showAssocModal}>
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Authorize Resident Property Occupancy</h3>
            <p className="text-xs text-slate-500 mt-1">
              Associate a verified resident with their house/flat to permit complaint lodgement.
            </p>

            <form onSubmit={handleCreateAssociation} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Resident User</label>
                <select
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                >
                  {users.filter((u) => u.role === 'resident').map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name} ({u.email || u.role})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Society Property</label>
                <select
                  value={assocPropertyId}
                  onChange={(e) => setAssocPropertyId(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.block_name || 'Block'} - {p.property_number} ({p.property_type})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Relationship Type</label>
                <select
                  value={relationType}
                  onChange={(e) => setRelationType(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                >
                  <option value="owner">Owner</option>
                  <option value="tenant">Tenant (On Rent)</option>
                  <option value="family_member">Family Member</option>
                  <option value="authorized_occupant">Authorized Occupant</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Valid From</label>
                <input
                  type="date"
                  value={validFromDate}
                  onChange={(e) => setValidFromDate(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAssocModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded text-xs font-semibold"
                >
                  Grant Property Access
                </button>
              </div>
            </form>
          </div>
      </Modal>

      {/* Modal: Create Announcement */}
      <Modal show={showAnnouncementModal}>
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Post Society Announcement</h3>
            <p className="text-xs text-slate-500 mt-1">Visible to every resident on their dashboard.</p>

            <form onSubmit={handleCreateAnnouncement} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Title</label>
                <input
                  type="text"
                  required
                  value={newAnnTitle}
                  onChange={(e) => setNewAnnTitle(e.target.value)}
                  placeholder="e.g. Water Supply Maintenance"
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Severity</label>
                <select
                  value={newAnnSeverity}
                  onChange={(e) => setNewAnnSeverity(e.target.value as 'info' | 'warning' | 'event')}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                >
                  <option value="info">Info</option>
                  <option value="warning">Warning</option>
                  <option value="event">Event</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Message</label>
                <textarea
                  rows={3}
                  required
                  value={newAnnBody}
                  onChange={(e) => setNewAnnBody(e.target.value)}
                  placeholder="Details residents need to know..."
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAnnouncementModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingAnn}
                  className="px-4 py-1.5 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded text-xs font-semibold disabled:opacity-50"
                >
                  {creatingAnn ? 'Posting...' : 'Post Announcement'}
                </button>
              </div>
            </form>
          </div>
      </Modal>

      {/* Modal: Create Poll */}
      <Modal show={showPollModal}>
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Create Society Poll</h3>
            <p className="text-xs text-slate-500 mt-1">Each resident may vote once per poll.</p>

            <form onSubmit={handleCreatePoll} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Question</label>
                <input
                  type="text"
                  required
                  value={newPollQuestion}
                  onChange={(e) => setNewPollQuestion(e.target.value)}
                  placeholder="e.g. Should we install solar street lights?"
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Options (min. 2)</label>
                <div className="mt-1 space-y-2">
                  {newPollOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const copy = [...newPollOptions];
                          copy[idx] = e.target.value;
                          setNewPollOptions(copy);
                        }}
                        placeholder={`Option ${idx + 1}`}
                        className="flex-1 px-3 py-1.5 border border-slate-300 rounded-md text-sm"
                      />
                      {newPollOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setNewPollOptions(newPollOptions.filter((_, i) => i !== idx))}
                          className="p-1.5 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {newPollOptions.length < 10 && (
                  <button
                    type="button"
                    onClick={() => setNewPollOptions([...newPollOptions, ''])}
                    className="mt-2 text-[11px] font-semibold text-forest-600 hover:text-forest-700"
                  >
                    + Add another option
                  </button>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowPollModal(false); setNewPollOptions(['', '']); }}
                  className="px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingPoll}
                  className="px-4 py-1.5 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded text-xs font-semibold disabled:opacity-50"
                >
                  {creatingPoll ? 'Creating...' : 'Create Poll'}
                </button>
              </div>
            </form>
          </div>
      </Modal>
    </div>
  );
};
