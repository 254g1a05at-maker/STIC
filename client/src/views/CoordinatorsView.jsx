import React, { useState, useEffect } from 'react';
import {
  UserCheck,
  CalendarDays,
  Clock,
  MapPin,
  Users,
  Plus,
  Search,
  Mail,
  Phone,
  Building2,
  Award,
  BookOpen,
  X,
  Trash2,
  ExternalLink,
  User,
  Hash,
  FileText
} from 'lucide-react';
import { api } from '../api';

const MAX_COORDINATORS_PER_EVENT = 10;

export default function CoordinatorsView({
  showToast,
  onSelectProgram,
  allMembers: propMembers,
  onRefreshPrograms
}) {
  const [programs, setPrograms] = useState([]);
  const [members, setMembers] = useState(propMembers || []);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Selected coordinator for full details modal
  const [selectedCoordinator, setSelectedCoordinator] = useState(null);

  // Add Event modal state
  const [isAddEventOpen, setIsAddEventOpen] = useState(false);
  const [eventSaving, setEventSaving] = useState(false);
  const [coordSearchInEvent, setCoordSearchInEvent] = useState('');
  const [showEventCoordDropdown, setShowEventCoordDropdown] = useState(false);
  const [eventForm, setEventForm] = useState({
    name: '',
    program_code: '',
    program_date: new Date().toISOString().split('T')[0],
    start_time: '10:00 AM',
    end_time: '04:00 PM',
    venue: 'Campus Auditorium',
    program_type: 'Workshop',
    description: '',
    participants_count: 50,
    status: 'Planned',
    coordinator_ids: []
  });

  // Appoint Coordinator to existing event modal state
  const [appointTargetEvent, setAppointTargetEvent] = useState(null);
  const [appointSearch, setAppointSearch] = useState('');
  const [appointMemberId, setAppointMemberId] = useState('');
  const [appointRoleTitle, setAppointRoleTitle] = useState('Event Coordinator');
  const [appointSaving, setAppointSaving] = useState(false);

  useEffect(() => {
    if (propMembers && propMembers.length > 0) {
      setMembers(propMembers);
    }
  }, [propMembers]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [progRes, memRes] = await Promise.all([
        api.getPrograms(),
        propMembers && propMembers.length > 0 ? Promise.resolve({ data: propMembers }) : api.getMembers()
      ]);
      setPrograms(progRes.data || []);
      if (memRes?.data) {
        setMembers(memRes.data);
      }
    } catch (err) {
      showToast?.('error', 'Error loading events & coordinators', err.message);
    } finally {
      setLoading(false);
    }
  };

  const getFullMemberDetails = (coord, eventContext = null) => {
    const memberId = coord.member_id || coord.id;
    const matched = members.find((m) => Number(m.id) === Number(memberId)) || {};
    const coordinatedEvents = programs.filter((p) =>
      (p.coordinators || []).some((c) => Number(c.member_id || c.id) === Number(memberId))
    );

    return {
      ...matched,
      ...coord,
      id: memberId,
      full_name: coord.full_name || matched.full_name || 'Unknown Member',
      college_id: coord.college_id || matched.college_id || 'N/A',
      email: coord.email || matched.email || 'N/A',
      phone: coord.phone || matched.phone || 'Not provided',
      year: coord.year || matched.year || 'N/A',
      branch: coord.branch || matched.branch || 'N/A',
      section: coord.section || matched.section || '',
      position: coord.position || matched.position || 'Club Member',
      department_name: coord.department_name || matched.department_name || 'Unassigned',
      joining_date: coord.joining_date || matched.joining_date || 'N/A',
      status: coord.status || matched.status || 'Active',
      notes: coord.notes || matched.notes || '',
      role_title: coord.role_title || 'Event Coordinator',
      eventContext,
      coordinatedEvents
    };
  };

  const handleOpenCoordinatorDetails = (coord, prog) => {
    setSelectedCoordinator(getFullMemberDetails(coord, prog));
  };

  // Add Event Handlers
  const handleOpenAddEvent = () => {
    setEventForm({
      name: '',
      program_code: '',
      program_date: new Date().toISOString().split('T')[0],
      start_time: '10:00 AM',
      end_time: '04:00 PM',
      venue: 'Campus Auditorium',
      program_type: 'Workshop',
      description: '',
      participants_count: 50,
      status: 'Planned',
      coordinator_ids: []
    });
    setCoordSearchInEvent('');
    setShowEventCoordDropdown(false);
    setIsAddEventOpen(true);
  };

  const handleSelectEventCoord = (memberId) => {
    if (eventForm.coordinator_ids.length >= MAX_COORDINATORS_PER_EVENT) {
      showToast?.('error', 'Limit Reached', `Maximum ${MAX_COORDINATORS_PER_EVENT} coordinators allowed per event.`);
      setShowEventCoordDropdown(false);
      return;
    }
    if (!eventForm.coordinator_ids.some((id) => Number(id) === Number(memberId))) {
      setEventForm((prev) => ({
        ...prev,
        coordinator_ids: [...prev.coordinator_ids, Number(memberId)]
      }));
    }
    setCoordSearchInEvent('');
    setShowEventCoordDropdown(false);
  };

  const handleRemoveEventCoordTag = (memberId) => {
    setEventForm((prev) => ({
      ...prev,
      coordinator_ids: prev.coordinator_ids.filter((id) => Number(id) !== Number(memberId))
    }));
  };

  const handleCreateEventSubmit = async (e) => {
    e.preventDefault();
    if (!eventForm.name.trim() || !eventForm.program_date) {
      showToast?.('error', 'Validation Error', 'Event name and date are required.');
      return;
    }
    try {
      setEventSaving(true);
      const data = new FormData();
      data.append('name', eventForm.name.trim());
      data.append('program_code', eventForm.program_code.trim());
      data.append('program_date', eventForm.program_date);
      data.append('start_time', eventForm.start_time || '');
      data.append('end_time', eventForm.end_time || '');
      data.append('venue', eventForm.venue || '');
      data.append('program_type', eventForm.program_type || 'Workshop');
      data.append('description', eventForm.description || '');
      data.append('participants_count', String(eventForm.participants_count || 0));
      data.append('status', eventForm.status || 'Planned');
      data.append('coordinator_ids', JSON.stringify(eventForm.coordinator_ids.slice(0, MAX_COORDINATORS_PER_EVENT)));

      await api.createProgram(data);
      showToast?.('success', 'Event Created', `"${eventForm.name.trim()}" added to Programs & Events.`);
      setIsAddEventOpen(false);
      await fetchData();
      if (onRefreshPrograms) onRefreshPrograms();
    } catch (err) {
      showToast?.('error', 'Failed to Create Event', err.message);
    } finally {
      setEventSaving(false);
    }
  };

  // Appoint / Remove Coordinator on Existing Event
  const handleOpenAppointModal = (prog) => {
    if ((prog.coordinators || []).length >= MAX_COORDINATORS_PER_EVENT) {
      showToast?.('error', 'Limit Reached', `Maximum ${MAX_COORDINATORS_PER_EVENT} coordinators allowed for this event.`);
      return;
    }
    setAppointTargetEvent(prog);
    setAppointSearch('');
    setAppointMemberId('');
    setAppointRoleTitle('Event Coordinator');
  };

  const handleAppointSubmit = async (e) => {
    e.preventDefault();
    if (!appointTargetEvent || !appointMemberId) {
      showToast?.('error', 'Select Member', 'Please select a member to appoint as coordinator.');
      return;
    }
    try {
      setAppointSaving(true);
      await api.addCoordinator(appointTargetEvent.id, {
        member_id: Number(appointMemberId),
        role_title: appointRoleTitle.trim() || 'Event Coordinator'
      });
      showToast?.('success', 'Coordinator Appointed', `Added coordinator to "${appointTargetEvent.name}".`);
      setAppointTargetEvent(null);
      await fetchData();
      if (onRefreshPrograms) onRefreshPrograms();
    } catch (err) {
      showToast?.('error', 'Appointment Failed', err.message);
    } finally {
      setAppointSaving(false);
    }
  };

  const handleRemoveCoordinator = async (e, prog, coord) => {
    e.stopPropagation();
    const memberId = coord.member_id || coord.id;
    try {
      await api.removeCoordinator(prog.id, memberId);
      showToast?.('info', 'Coordinator Removed', `Removed ${coord.full_name} from "${prog.name}".`);
      await fetchData();
      if (onRefreshPrograms) onRefreshPrograms();
    } catch (err) {
      showToast?.('error', 'Removal Failed', err.message);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Completed': return 'badge-success';
      case 'Upcoming': return 'badge-info';
      case 'Ongoing': return 'badge-warning';
      default: return 'badge-neutral';
    }
  };

  const filteredPrograms = programs.filter((p) => {
    if (statusFilter && p.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const term = search.toLowerCase().trim();
    const matchesEvent =
      p.name?.toLowerCase().includes(term) ||
      p.program_code?.toLowerCase().includes(term) ||
      p.venue?.toLowerCase().includes(term) ||
      p.program_type?.toLowerCase().includes(term);
    const matchesCoord = (p.coordinators || []).some(
      (c) =>
        c.full_name?.toLowerCase().includes(term) ||
        c.college_id?.toLowerCase().includes(term) ||
        c.role_title?.toLowerCase().includes(term) ||
        c.department_name?.toLowerCase().includes(term)
    );
    return matchesEvent || matchesCoord;
  });

  const matchingEventMembers = members.filter((m) => {
    if (eventForm.coordinator_ids.some((id) => Number(id) === Number(m.id))) return false;
    if (!coordSearchInEvent.trim()) return true;
    const q = coordSearchInEvent.toLowerCase().trim();
    return (
      m.full_name?.toLowerCase().includes(q) ||
      m.college_id?.toLowerCase().includes(q) ||
      m.department_name?.toLowerCase().includes(q) ||
      m.email?.toLowerCase().includes(q)
    );
  });

  const availableMembersForAppoint = appointTargetEvent
    ? members.filter((m) => {
        const alreadyAssigned = (appointTargetEvent.coordinators || []).some(
          (c) => Number(c.member_id || c.id) === Number(m.id)
        );
        if (alreadyAssigned) return false;
        if (!appointSearch.trim()) return true;
        const q = appointSearch.toLowerCase().trim();
        return (
          m.full_name?.toLowerCase().includes(q) ||
          m.college_id?.toLowerCase().includes(q) ||
          m.department_name?.toLowerCase().includes(q) ||
          m.year?.toLowerCase().includes(q)
        );
      })
    : [];

  return (
    <div className="page-container">
      {/* Header */}
      <div className="page-header-row">
        <div className="page-title-wrap">
          <h1>
            <UserCheck size={26} color="var(--primary-light)" />
            Event Coordinators
          </h1>
          <p>
            All events from Programs &amp; Events with up to {MAX_COORDINATORS_PER_EVENT} coordinators per event. Click any coordinator to view full details.
          </p>
        </div>

        <button className="btn btn-primary" onClick={handleOpenAddEvent}>
          <Plus size={16} /> Add Event
        </button>
      </div>

      {/* Filter Bar */}
      <div className="filter-bar">
        <div className="filter-search-box">
          <Search size={16} className="search-icon-pos" />
          <input
            type="text"
            placeholder="Search events by title, code, venue, or coordinator name/ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="form-select"
          style={{ width: 'auto', minWidth: '150px' }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          <option value="Planned">Planned</option>
          <option value="Upcoming">Upcoming</option>
          <option value="Ongoing">Ongoing</option>
          <option value="Completed">Completed</option>
        </select>
      </div>

      {loading ? (
        <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
          <div style={{ display: 'inline-block', width: '32px', height: '32px', border: '3px solid var(--border-subtle)', borderTopColor: 'var(--primary-light)', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
          <p style={{ marginTop: '12px' }}>Loading events &amp; coordinators...</p>
        </div>
      ) : filteredPrograms.length === 0 ? (
        <div className="stic-card" style={{ padding: '50px', textAlign: 'center', color: 'var(--text-subtle)' }}>
          <CalendarDays size={40} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
          <h3 style={{ marginBottom: '8px' }}>No Events Found</h3>
          <p style={{ fontSize: '0.86rem', marginBottom: '18px' }}>
            {search || statusFilter
              ? 'Try clearing your search or status filter.'
              : 'Create a new event to start assigning up to 10 event coordinators.'}
          </p>
          <button className="btn btn-primary btn-sm" onClick={handleOpenAddEvent}>
            <Plus size={15} /> Add Event
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 360px), 1fr))', gap: '22px' }}>
          {filteredPrograms.map((prog) => {
            const coords = prog.coordinators || [];
            const isFull = coords.length >= MAX_COORDINATORS_PER_EVENT;
            return (
              <div key={prog.id} className="stic-card" style={{ marginBottom: 0, display: 'flex', flexDirection: 'column' }}>
                <div className="card-header-bar" style={{ background: 'var(--bg-surface-elevated)', alignItems: 'flex-start', gap: '12px' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                      <span style={{ fontSize: '0.72rem', fontFamily: 'monospace', color: 'var(--primary-light)', fontWeight: 700, background: 'var(--primary-soft)', padding: '2px 8px', borderRadius: '999px' }}>
                        {prog.program_code}
                      </span>
                      <span className={`badge ${getStatusBadge(prog.status)}`} style={{ fontSize: '0.7rem' }}>
                        {prog.status || 'Planned'}
                      </span>
                      <span className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>
                        {prog.program_type || 'Workshop'}
                      </span>
                    </div>
                    <h3
                      style={{ fontSize: '1.08rem', color: 'var(--text-main)', cursor: 'pointer', lineHeight: 1.35 }}
                      onClick={() => onSelectProgram?.(prog.id)}
                      title="Open event details"
                    >
                      {prog.name}
                    </h3>
                  </div>
                </div>

                <div className="card-body" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {/* Event Metadata */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 18px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <CalendarDays size={14} color="var(--primary-light)" /> {prog.program_date}
                    </span>
                    {(prog.start_time || prog.end_time) && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <Clock size={14} color="var(--primary-light)" /> {prog.start_time}{prog.end_time ? ` - ${prog.end_time}` : ''}
                      </span>
                    )}
                    {prog.venue && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <MapPin size={14} color="var(--primary-light)" /> {prog.venue}
                      </span>
                    )}
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <Users size={14} color="var(--primary-light)" /> {prog.participants_count || 0} Participants
                    </span>
                  </div>

                  {/* Coordinators List (NO DP / NO Avatar Circles) */}
                  <div style={{ background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
                      <span style={{ fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>
                        Event Coordinators ({coords.length} / {MAX_COORDINATORS_PER_EVENT})
                      </span>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ padding: '4px 10px', fontSize: '0.74rem' }}
                        disabled={isFull}
                        onClick={() => handleOpenAppointModal(prog)}
                      >
                        <Plus size={13} /> {isFull ? 'Max 10 Reached' : 'Add Coordinator'}
                      </button>
                    </div>

                    {coords.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {coords.map((coord, idx) => (
                          <div
                            key={coord.member_id || coord.id || idx}
                            onClick={() => handleOpenCoordinatorDetails(coord, prog)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleOpenCoordinatorDetails(coord, prog);
                              }
                            }}
                            style={{
                              padding: '8px 10px',
                              background: 'var(--bg-input)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '8px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '10px',
                              cursor: 'pointer',
                              transition: 'border-color 0.15s ease, background 0.15s ease'
                            }}
                            title="Click to view full coordinator details"
                          >
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-subtle)' }}>
                                  #{idx + 1}
                                </span>
                                <span style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--text-main)' }}>
                                  {coord.full_name}
                                </span>
                                <span className="badge badge-info" style={{ fontSize: '0.68rem', padding: '2px 7px' }}>
                                  {coord.role_title || 'Event Coordinator'}
                                </span>
                              </div>
                              <div style={{ fontSize: '0.73rem', color: 'var(--text-subtle)', marginTop: '2px' }}>
                                {coord.college_id}
                                {coord.department_name ? ` · ${coord.department_name}` : ''}
                                {coord.phone ? ` · ${coord.phone}` : ''}
                                {' · '}
                                <span style={{ color: 'var(--primary-light)', fontWeight: 600 }}>Click for full details</span>
                              </div>
                            </div>

                            <button
                              type="button"
                              className="btn-icon"
                              onClick={(e) => handleRemoveCoordinator(e, prog, coord)}
                              title="Remove coordinator from this event"
                              style={{ color: '#fb7185', flexShrink: 0 }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-subtle)', padding: '8px 4px' }}>
                        No coordinators assigned yet. Click <strong>Add Coordinator</strong> to assign up to {MAX_COORDINATORS_PER_EVENT}.
                      </div>
                    )}
                  </div>

                  {/* Footer action */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'auto' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onSelectProgram?.(prog.id)}
                    >
                      <ExternalLink size={13} /> Open Full Event Page
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL 1: Coordinator Full Details (No DP) */}
      {selectedCoordinator && (
        <div className="modal-overlay" onClick={() => setSelectedCoordinator(null)}>
          <div className="modal-card" style={{ maxWidth: '580px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 style={{ marginBottom: '2px' }}>{selectedCoordinator.full_name}</h3>
                <div style={{ fontSize: '0.78rem', color: 'var(--primary-light)', fontWeight: 600 }}>
                  {selectedCoordinator.role_title}
                  {selectedCoordinator.eventContext ? ` · ${selectedCoordinator.eventContext.name}` : ''}
                </div>
              </div>
              <button className="btn-icon" onClick={() => setSelectedCoordinator(null)}>
                <X size={16} />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <span className="badge badge-info">{selectedCoordinator.role_title || 'Event Coordinator'}</span>
                <span className="badge badge-primary">{selectedCoordinator.position || 'Club Member'}</span>
                <span className={`badge ${selectedCoordinator.status === 'Active' ? 'badge-success' : 'badge-neutral'}`}>
                  {selectedCoordinator.status || 'Active'}
                </span>
              </div>

              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '12px',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '10px',
                padding: '14px'
              }}>
                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-subtle)', textTransform: 'uppercase', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Hash size={12} /> College ID / Roll No.
                  </div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-main)', fontFamily: 'monospace', marginTop: '3px' }}>
                    {selectedCoordinator.college_id}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-subtle)', textTransform: 'uppercase', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Building2 size={12} /> Department
                  </div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '3px' }}>
                    {selectedCoordinator.department_name || 'Unassigned'}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-subtle)', textTransform: 'uppercase', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <BookOpen size={12} /> Academic Details
                  </div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--text-main)', marginTop: '3px' }}>
                    {selectedCoordinator.year} · {selectedCoordinator.branch}
                    {selectedCoordinator.section ? ` (${selectedCoordinator.section})` : ''}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-subtle)', textTransform: 'uppercase', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <User size={12} /> Club Position
                  </div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--text-main)', marginTop: '3px' }}>
                    {selectedCoordinator.position || 'Club Member'}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-subtle)', textTransform: 'uppercase', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Mail size={12} /> Email Address
                  </div>
                  <div style={{ fontSize: '0.86rem', marginTop: '3px', wordBreak: 'break-all' }}>
                    {selectedCoordinator.email && selectedCoordinator.email !== 'N/A' ? (
                      <a href={`mailto:${selectedCoordinator.email}`} style={{ color: 'var(--primary-light)', textDecoration: 'none' }}>
                        {selectedCoordinator.email}
                      </a>
                    ) : 'N/A'}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-subtle)', textTransform: 'uppercase', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Phone size={12} /> Phone Number
                  </div>
                  <div style={{ fontSize: '0.86rem', marginTop: '3px' }}>
                    {selectedCoordinator.phone && selectedCoordinator.phone !== 'Not provided' ? (
                      <a href={`tel:${selectedCoordinator.phone}`} style={{ color: 'var(--primary-light)', textDecoration: 'none' }}>
                        {selectedCoordinator.phone}
                      </a>
                    ) : 'Not provided'}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-subtle)', textTransform: 'uppercase', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <CalendarDays size={12} /> Joining Date
                  </div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--text-main)', marginTop: '3px' }}>
                    {selectedCoordinator.joining_date || 'N/A'}
                  </div>
                </div>
              </div>

              {selectedCoordinator.notes && (
                <div style={{ background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)', borderRadius: '8px', padding: '10px 12px' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-subtle)', textTransform: 'uppercase', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '4px' }}>
                    <FileText size={12} /> Notes
                  </div>
                  <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                    {selectedCoordinator.notes}
                  </div>
                </div>
              )}

              <div>
                <div style={{ fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Award size={14} color="var(--primary-light)" /> Coordinated Events ({selectedCoordinator.coordinatedEvents?.length || 0})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '160px', overflowY: 'auto' }}>
                  {(selectedCoordinator.coordinatedEvents || []).map((ev) => (
                    <div
                      key={ev.id}
                      onClick={() => {
                        setSelectedCoordinator(null);
                        onSelectProgram?.(ev.id);
                      }}
                      style={{
                        padding: '8px 12px',
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '8px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        cursor: 'pointer'
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-main)' }}>{ev.name}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>{ev.program_date} · {ev.venue || 'Campus'}</div>
                      </div>
                      <span className="badge badge-neutral" style={{ fontSize: '0.68rem' }}>{ev.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setSelectedCoordinator(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Add Event directly from Event Coordinators tab */}
      {isAddEventOpen && (
        <div className="modal-overlay" onClick={() => setIsAddEventOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '680px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Add New Event &amp; Coordinators</h3>
              <button className="btn-icon" onClick={() => setIsAddEventOpen(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateEventSubmit}>
              <div className="modal-body" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
                <div className="form-grid">
                  <div className="form-group form-full">
                    <label className="form-label">Event / Program Name *</label>
                    <input
                      type="text"
                      className="form-input"
                      required
                      placeholder="e.g., GreenTech Innovation Workshop 2026"
                      value={eventForm.name}
                      onChange={(e) => setEventForm({ ...eventForm, name: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Event Code (Optional)</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Auto-generated if blank"
                      value={eventForm.program_code}
                      onChange={(e) => setEventForm({ ...eventForm, program_code: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Event Date *</label>
                    <input
                      type="date"
                      className="form-input"
                      required
                      value={eventForm.program_date}
                      onChange={(e) => setEventForm({ ...eventForm, program_date: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Start Time</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="10:00 AM"
                      value={eventForm.start_time}
                      onChange={(e) => setEventForm({ ...eventForm, start_time: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">End Time</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="04:00 PM"
                      value={eventForm.end_time}
                      onChange={(e) => setEventForm({ ...eventForm, end_time: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Venue</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Seminar Hall / Auditorium"
                      value={eventForm.venue}
                      onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Event Type</label>
                    <select
                      className="form-select"
                      value={eventForm.program_type}
                      onChange={(e) => setEventForm({ ...eventForm, program_type: e.target.value })}
                    >
                      <option value="Workshop">Workshop</option>
                      <option value="Hackathon">Hackathon</option>
                      <option value="Seminar">Seminar</option>
                      <option value="Symposium">Symposium</option>
                      <option value="Competition">Competition</option>
                      <option value="Bootcamp">Bootcamp</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Status</label>
                    <select
                      className="form-select"
                      value={eventForm.status}
                      onChange={(e) => setEventForm({ ...eventForm, status: e.target.value })}
                    >
                      <option value="Planned">Planned</option>
                      <option value="Upcoming">Upcoming</option>
                      <option value="Ongoing">Ongoing</option>
                      <option value="Completed">Completed</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Expected Participants</label>
                    <input
                      type="number"
                      className="form-input"
                      value={eventForm.participants_count}
                      onChange={(e) => setEventForm({ ...eventForm, participants_count: e.target.value })}
                    />
                  </div>

                  <div className="form-group form-full">
                    <label className="form-label">Description</label>
                    <textarea
                      className="form-input"
                      rows={2}
                      placeholder="Brief overview of the event..."
                      value={eventForm.description}
                      onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
                    />
                  </div>

                  {/* Assign up to 10 Coordinators (No DP) */}
                  <div className="form-group form-full" style={{ position: 'relative' }}>
                    <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>Assign Event Coordinators (Up to {MAX_COORDINATORS_PER_EVENT})</span>
                      <span style={{ fontSize: '0.74rem', color: eventForm.coordinator_ids.length >= MAX_COORDINATORS_PER_EVENT ? '#fb7185' : 'var(--primary-light)', fontWeight: 700 }}>
                        {eventForm.coordinator_ids.length} / {MAX_COORDINATORS_PER_EVENT} Selected
                      </span>
                    </label>

                    {eventForm.coordinator_ids.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                        {eventForm.coordinator_ids.map((id) => {
                          const m = members.find((mem) => Number(mem.id) === Number(id));
                          if (!m) return null;
                          return (
                            <div
                              key={id}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '6px 10px',
                                borderRadius: '8px',
                                background: 'var(--bg-surface-elevated)',
                                border: '1px solid var(--primary-light)'
                              }}
                            >
                              <div style={{ display: 'flex', flexDirection: 'column' }}>
                                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-main)' }}>{m.full_name}</span>
                                <span style={{ fontSize: '0.7rem', color: 'var(--text-subtle)' }}>
                                  {m.college_id}{m.department_name ? ` · ${m.department_name}` : ''}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveEventCoordTag(id)}
                                style={{
                                  background: 'rgba(244, 63, 94, 0.15)',
                                  border: 'none',
                                  borderRadius: '50%',
                                  width: '20px',
                                  height: '20px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  color: '#fb7185',
                                  cursor: 'pointer',
                                  padding: 0
                                }}
                              >
                                <X size={12} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div style={{ position: 'relative' }}>
                      <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-subtle)', pointerEvents: 'none' }} />
                      <input
                        type="text"
                        className="form-input"
                        disabled={eventForm.coordinator_ids.length >= MAX_COORDINATORS_PER_EVENT}
                        placeholder={
                          eventForm.coordinator_ids.length >= MAX_COORDINATORS_PER_EVENT
                            ? `Maximum ${MAX_COORDINATORS_PER_EVENT} coordinators selected`
                            : `Search member name, college ID, or department (up to ${MAX_COORDINATORS_PER_EVENT})...`
                        }
                        value={coordSearchInEvent}
                        onChange={(e) => {
                          setCoordSearchInEvent(e.target.value);
                          setShowEventCoordDropdown(true);
                        }}
                        onFocus={() => {
                          if (eventForm.coordinator_ids.length < MAX_COORDINATORS_PER_EVENT) {
                            setShowEventCoordDropdown(true);
                          }
                        }}
                        style={{ paddingLeft: '36px' }}
                      />

                      {showEventCoordDropdown && coordSearchInEvent.trim() !== '' && eventForm.coordinator_ids.length < MAX_COORDINATORS_PER_EVENT && (
                        <div
                          style={{
                            position: 'absolute',
                            top: '100%',
                            left: 0,
                            right: 0,
                            zIndex: 200,
                            marginTop: '4px',
                            maxHeight: '210px',
                            overflowY: 'auto',
                            background: 'var(--bg-surface-elevated, #1a2a44)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-md)',
                            boxShadow: 'var(--shadow-lg)'
                          }}
                        >
                          {matchingEventMembers.length === 0 ? (
                            <div style={{ padding: '10px', fontSize: '0.8rem', color: 'var(--text-subtle)', textAlign: 'center' }}>
                              No matching members found.
                            </div>
                          ) : (
                            matchingEventMembers.slice(0, 10).map((m) => (
                              <div
                                key={m.id}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => handleSelectEventCoord(m.id)}
                                style={{
                                  padding: '9px 12px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  cursor: 'pointer',
                                  borderBottom: '1px solid rgba(255,255,255,0.05)'
                                }}
                              >
                                <div>
                                  <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-main)' }}>{m.full_name}</div>
                                  <div style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>
                                    {m.college_id} · {m.department_name || 'No Dept'} {m.year ? `· ${m.year}` : ''}
                                  </div>
                                </div>
                                <span className="badge badge-primary" style={{ fontSize: '0.68rem' }}>
                                  + Add ({eventForm.coordinator_ids.length + 1}/{MAX_COORDINATORS_PER_EVENT})
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsAddEventOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={eventSaving}>
                  {eventSaving ? 'Saving...' : 'Create Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Appoint Coordinator to Existing Event (No DP) */}
      {appointTargetEvent && (
        <div className="modal-overlay" onClick={() => setAppointTargetEvent(null)}>
          <div className="modal-card" style={{ maxWidth: '500px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Appoint Event Coordinator</h3>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-subtle)' }}>
                  {appointTargetEvent.name} ({(appointTargetEvent.coordinators || []).length} / {MAX_COORDINATORS_PER_EVENT})
                </div>
              </div>
              <button className="btn-icon" onClick={() => setAppointTargetEvent(null)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleAppointSubmit}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="form-group">
                  <label className="form-label">Filter Club Members</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Search by name, college ID, or department..."
                    value={appointSearch}
                    onChange={(e) => setAppointSearch(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Select Club Member *</label>
                  <select
                    className="form-select"
                    required
                    value={appointMemberId}
                    onChange={(e) => setAppointMemberId(e.target.value)}
                  >
                    <option value="">-- Choose Member --</option>
                    {availableMembersForAppoint.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name} ({m.college_id} · {m.department_name || 'No Dept'})
                      </option>
                    ))}
                  </select>
                </div>

                {appointMemberId && (() => {
                  const m = members.find((mem) => Number(mem.id) === Number(appointMemberId));
                  if (!m) return null;
                  return (
                    <div style={{
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--primary-light)',
                      borderRadius: '8px',
                      padding: '10px 12px',
                      fontSize: '0.78rem',
                      color: 'var(--text-muted)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '3px'
                    }}>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-main)' }}>{m.full_name}</div>
                      <div><strong>ID:</strong> {m.college_id} · <strong>Dept:</strong> {m.department_name || 'Unassigned'}</div>
                      <div><strong>Academic:</strong> {m.year} ({m.branch}{m.section ? ` · ${m.section}` : ''})</div>
                      <div><strong>Contact:</strong> {m.email}{m.phone ? ` · ${m.phone}` : ''}</div>
                    </div>
                  );
                })()}

                <div className="form-group">
                  <label className="form-label">Coordinator Role Title</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g., Event Coordinator, Technical Coordinator, Logistics Lead"
                    value={appointRoleTitle}
                    onChange={(e) => setAppointRoleTitle(e.target.value)}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setAppointTargetEvent(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={appointSaving}>
                  {appointSaving ? 'Appointing...' : 'Appoint Coordinator'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
