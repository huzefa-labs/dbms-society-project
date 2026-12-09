import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../app/auth';
import { api } from '../../api/client';
import { StatusBadge } from '../../components/common/StatusBadge';
import {
  ArrowUpRight,
  CalendarCheck,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  Users as UsersIcon,
  XCircle,
} from 'lucide-react';

export const BookingsPage: React.FC = () => {
  const { profile } = useAuth();
  const isApprover = profile?.role === 'administrator';

  const [facilities, setFacilities] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Request form state
  const [facilityId, setFacilityId] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [purpose, setPurpose] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Rejecting a booking requires a reason — tracked per booking id so the
  // inline input can appear next to whichever request is being rejected.
  const [rejectReasonFor, setRejectReasonFor] = useState<string | null>(null);
  const [rejectReasonText, setRejectReasonText] = useState('');
  const [rejecting, setRejecting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [fRes, bRes] = await Promise.all([api.getFacilities(), api.getBookings()]);
      setFacilities(fRes.data || []);
      setBookings(bRes.data || []);
      if (!facilityId && fRes.data?.length) {
        setFacilityId(fRes.data[0].id);
      }
    } catch (err) {
      console.error('Failed to load bookings data', err);
      toast.error('Failed to load facility bookings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedFacility = facilities.find((f) => f.id === facilityId);

  // Transparency detail: show the already-approved slots for the selected facility,
  // so a resident can see what's taken before even submitting a request.
  const approvedSlotsForFacility = useMemo(() => {
    return bookings
      .filter((b) => b.facility_id === facilityId && b.status === 'approved')
      .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());
  }, [bookings, facilityId]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!facilityId || !startTime || !endTime) {
      setFormError('Please select a facility and both start and end times.');
      return;
    }
    if (new Date(endTime) <= new Date(startTime)) {
      setFormError('End time must be after start time.');
      return;
    }
    if (new Date(startTime).getTime() <= Date.now()) {
      setFormError('Start time must be in the future.');
      return;
    }
    setSubmitting(true);
    try {
      await api.requestBooking({
        facility_id: facilityId,
        start_time: new Date(startTime).toISOString(),
        end_time: new Date(endTime).toISOString(),
        purpose: purpose || undefined,
      });
      toast.success('Booking request submitted. You will see its status below once reviewed.');
      setStartTime('');
      setEndTime('');
      setPurpose('');
      await loadData();
    } catch (err: any) {
      setFormError(err.response?.data?.message || 'Failed to submit booking request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusUpdate = async (bookingId: string, status: 'approved' | 'cancelled') => {
    try {
      await api.updateBookingStatus(bookingId, status);
      toast.success(status === 'approved' ? 'Booking approved.' : 'Booking cancelled.');
      await loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || `Failed to ${status} booking.`);
    }
  };

  const handleConfirmReject = async (bookingId: string) => {
    if (!rejectReasonText.trim()) {
      toast.error('Please enter a reason for rejecting this booking.');
      return;
    }
    setRejecting(true);
    try {
      await api.updateBookingStatus(bookingId, 'rejected', rejectReasonText.trim());
      toast.success('Booking rejected.');
      setRejectReasonFor(null);
      setRejectReasonText('');
      await loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to reject booking.');
    } finally {
      setRejecting(false);
    }
  };

  const handleCancel = async (bookingId: string) => {
    try {
      await api.updateBookingStatus(bookingId, 'cancelled');
      toast.success('Booking cancelled.');
      await loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to cancel booking.');
    }
  };

  const pendingRequests = bookings.filter((b) => b.status === 'requested');
  const formatDateTime = (iso: string) => new Date(iso).toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });

  // Local "now" formatted for a datetime-local input's min attribute, so the
  // picker itself blocks past times instead of only failing after submit.
  const nowLocalInputValue = useMemo(() => {
    const d = new Date();
    d.setSeconds(0, 0);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  }, []);

  const isMyCancellableBooking = (b: any) =>
    profile?.role === 'resident' &&
    (b.status === 'requested' || b.status === 'approved') &&
    new Date(b.start_time).getTime() > Date.now();

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-semibold text-slate-900 tracking-tight">Society Facility Booking</h1>
          <p className="text-xs text-slate-500 mt-1">
            Reserve shared society amenities for events and gatherings. Requests are reviewed by the society administrator.
          </p>
        </div>
        <button
          onClick={loadData}
          className="text-slate-400 hover:text-slate-600 p-2 rounded-lg"
          title="Refresh"
        >
          <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Request Form (residents only) */}
        {profile?.role === 'resident' && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 lg:col-span-1">
            <h2 className="font-display font-semibold text-slate-800 text-sm flex items-center gap-1.5">
              <span className="icon-tile bg-forest-50"><CalendarCheck className="h-4 w-4 text-forest-600" /></span>
              Request a Booking
            </h2>

            {formError && (
              <div className="mt-3 p-2.5 bg-red-50 text-red-600 text-xs rounded-lg border border-red-200">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmitRequest} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Facility</label>
                <select
                  value={facilityId}
                  onChange={(e) => setFacilityId(e.target.value)}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                  required
                >
                  {facilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}{f.capacity ? ` (up to ${f.capacity})` : ''}
                    </option>
                  ))}
                </select>
                {selectedFacility?.description && (
                  <p className="mt-1 text-[11px] text-slate-400">{selectedFacility.description}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">Start Time</label>
                <input
                  type="datetime-local"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  min={nowLocalInputValue}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">End Time</label>
                <input
                  type="datetime-local"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  min={startTime || nowLocalInputValue}
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase">
                  Purpose (optional)
                </label>
                <textarea
                  rows={2}
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="e.g. Birthday party, Society meeting..."
                  className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="group w-full py-2.5 flex items-center justify-center gap-1.5 btn-sheen bg-forest-600 hover:bg-forest-700 text-white rounded-lg text-sm font-semibold shadow-sm disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Request'}
                {!submitting && <ArrowUpRight className="btn-arrow h-3.5 w-3.5" />}
              </button>
            </form>

            {/* Transparency detail: already-approved slots on the selected facility */}
            {approvedSlotsForFacility.length > 0 && (
              <div className="mt-5 pt-4 border-t border-slate-100">
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide mb-2">
                  Already booked on {selectedFacility?.name}
                </p>
                <div className="space-y-1.5">
                  {approvedSlotsForFacility.map((b) => (
                    <div key={b.id} className="text-[11px] text-slate-600 bg-slate-50 rounded px-2 py-1.5 flex items-center gap-1.5">
                      <Clock className="h-3 w-3 text-slate-400 shrink-0" />
                      {formatDateTime(b.start_time)} &ndash; {formatDateTime(b.end_time)}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Pending Requests Queue (officer/admin only) */}
        {isApprover && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 lg:col-span-1">
            <h2 className="font-display font-semibold text-slate-800 text-sm flex items-center gap-1.5">
              <span className="icon-tile bg-amber-50"><Clock className="h-4 w-4 text-amber-600" /></span>
              Pending Requests ({pendingRequests.length})
            </h2>
            {pendingRequests.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No pending booking requests.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {pendingRequests.map((b) => (
                  <div key={b.id} className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-xs text-slate-900">{b.facility_name}</span>
                      <StatusBadge status={b.status} />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {formatDateTime(b.start_time)} &ndash; {formatDateTime(b.end_time)}
                    </p>
                    <p className="text-[11px] text-slate-500">Requested by: <strong>{b.resident_name}</strong></p>
                    {b.purpose && <p className="text-xs text-slate-700 mt-1 italic">&ldquo;{b.purpose}&rdquo;</p>}
                    {rejectReasonFor === b.id ? (
                      <div className="mt-2 space-y-1.5">
                        <input
                          type="text"
                          autoFocus
                          value={rejectReasonText}
                          onChange={(e) => setRejectReasonText(e.target.value)}
                          placeholder="Reason for rejection (required)"
                          className="w-full px-2 py-1.5 border border-red-300 rounded-md text-xs"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleConfirmReject(b.id)}
                            disabled={rejecting}
                            className="flex-1 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-md disabled:opacity-50"
                          >
                            {rejecting ? 'Rejecting...' : 'Confirm Reject'}
                          </button>
                          <button
                            onClick={() => { setRejectReasonFor(null); setRejectReasonText(''); }}
                            className="px-3 py-1.5 border border-slate-300 text-slate-600 text-xs font-semibold rounded-md"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          onClick={() => handleStatusUpdate(b.id, 'approved')}
                          className="flex-1 py-1.5 btn-sheen bg-forest-600 hover:bg-forest-700 text-white text-xs font-semibold rounded-md flex items-center justify-center gap-1"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                        </button>
                        <button
                          onClick={() => { setRejectReasonFor(b.id); setRejectReasonText(''); }}
                          className="flex-1 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold rounded-md flex items-center justify-center gap-1"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Facility directory */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 lg:col-span-1">
          <h2 className="font-display font-semibold text-slate-800 text-sm flex items-center gap-1.5">
            <span className="icon-tile bg-indigo-50"><MapPin className="h-4 w-4 text-indigo-600" /></span>
            Society Facilities
          </h2>
          <div className="mt-4 space-y-3">
            {facilities.map((f) => (
              <div key={f.id} className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                <span className="font-semibold text-xs text-slate-900 block">{f.name}</span>
                {f.description && <p className="text-[11px] text-slate-500 mt-0.5">{f.description}</p>}
                {f.capacity && (
                  <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-400">
                    <UsersIcon className="h-3 w-3" /> Capacity: {f.capacity}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bookings List */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100">
          <h2 className="font-display font-semibold text-slate-800 text-sm">
            {profile?.role === 'resident' ? 'My Bookings' : 'All Facility Bookings'}
          </h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-slate-400 text-sm">Loading bookings...</div>
        ) : bookings.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <CalendarCheck className="h-10 w-10 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-medium text-slate-600">No bookings yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="p-3">Facility</th>
                  {!profile || profile.role !== 'resident' ? <th className="p-3">Resident</th> : null}
                  <th className="p-3">Start</th>
                  <th className="p-3">End</th>
                  <th className="p-3">Purpose</th>
                  <th className="p-3">Status</th>
                  {(isApprover || profile?.role === 'resident') && <th className="p-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="p-3 font-semibold text-slate-900">{b.facility_name}</td>
                    {!profile || profile.role !== 'resident' ? (
                      <td className="p-3 text-slate-600">{b.resident_name}</td>
                    ) : null}
                    <td className="p-3 text-slate-500 font-mono">{formatDateTime(b.start_time)}</td>
                    <td className="p-3 text-slate-500 font-mono">{formatDateTime(b.end_time)}</td>
                    <td className="p-3 text-slate-600">
                      {b.purpose || '—'}
                      {b.status === 'rejected' && b.rejection_reason && (
                        <div className="mt-1 text-[11px] text-rose-600 italic">Reason: {b.rejection_reason}</div>
                      )}
                    </td>
                    <td className="p-3"><StatusBadge status={b.status} /></td>
                    {isApprover && (
                      <td className="p-3 text-right">
                        {b.status === 'requested' && (
                          rejectReasonFor === b.id ? (
                            <div className="space-y-1.5 min-w-[180px]">
                              <input
                                type="text"
                                autoFocus
                                value={rejectReasonText}
                                onChange={(e) => setRejectReasonText(e.target.value)}
                                placeholder="Reason (required)"
                                className="w-full px-2 py-1 border border-red-300 rounded text-[11px]"
                              />
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => handleConfirmReject(b.id)}
                                  disabled={rejecting}
                                  className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-[11px] font-semibold disabled:opacity-50"
                                >
                                  Confirm
                                </button>
                                <button
                                  onClick={() => { setRejectReasonFor(null); setRejectReasonText(''); }}
                                  className="px-2 py-1 border border-slate-300 rounded text-[11px]"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleStatusUpdate(b.id, 'approved')}
                                className="px-2 py-1 bg-forest-50 hover:bg-forest-100 text-forest-700 rounded text-[11px] font-semibold"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => { setRejectReasonFor(b.id); setRejectReasonText(''); }}
                                className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-700 rounded text-[11px] font-semibold"
                              >
                                Reject
                              </button>
                            </div>
                          )
                        )}
                      </td>
                    )}
                    {!isApprover && profile?.role === 'resident' && (
                      <td className="p-3 text-right">
                        {isMyCancellableBooking(b) && (
                          <button
                            onClick={() => handleCancel(b.id)}
                            className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-700 rounded text-[11px] font-semibold"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
