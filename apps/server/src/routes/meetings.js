const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const supabase = require('../lib/supabase');
const { authenticate } = require('../middleware/auth');
const { emitToProject, broadcastNotification, getIO } = require('../socket');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const MEETINGS_FILE = path.join(DATA_DIR, 'meetings.json');

function ensureMeetingsFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(MEETINGS_FILE)) fs.writeFileSync(MEETINGS_FILE, '[]', 'utf8');
}

function readLocalMeetings() {
  ensureMeetingsFile();
  try {
    return JSON.parse(fs.readFileSync(MEETINGS_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function writeLocalMeetings(list) {
  ensureMeetingsFile();
  fs.writeFileSync(MEETINGS_FILE, JSON.stringify(list, null, 2), 'utf8');
}

function formatMeetLabel(num) {
  const words = [
    '', 'First', 'Second', 'Third', 'Fourth', 'Fifth',
    'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth',
  ];
  if (num >= 1 && num <= 10) return `${words[num]} Meet`;
  const mod100 = num % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${num}th Meet`;
  switch (num % 10) {
    case 1: return `${num}st Meet`;
    case 2: return `${num}nd Meet`;
    case 3: return `${num}rd Meet`;
    default: return `${num}th Meet`;
  }
}

async function isTableAvailable() {
  const { error } = await supabase.from('project_meetings').select('id').limit(1);
  return !error || error.code !== 'PGRST205';
}

// GET /api/meetings
router.get('/', authenticate, async (req, res) => {
  try {
    const { project_id, status } = req.query;
    const useDb = await isTableAvailable();

    let allowedProjectIds = null;
    if (req.user.role === 'client') {
      const { data: client } = await supabase
        .from('clients')
        .select('id')
        .eq('user_id', req.user.id)
        .single();
      if (!client) return res.json({ data: [] });
      const { data: clientProjects } = await supabase
        .from('projects')
        .select('id')
        .eq('client_id', client.id);
      allowedProjectIds = (clientProjects || []).map(p => p.id);
      if (allowedProjectIds.length === 0) return res.json({ data: [] });
    }

    if (useDb) {
      let query = supabase
        .from('project_meetings')
        .select(`
          *,
          project:projects(id, name),
          creator:profiles!project_meetings_created_by_fkey(id, full_name, avatar_url)
        `)
        .order('scheduled_at', { ascending: true });

      if (project_id) query = query.eq('project_id', project_id);
      if (status) {
        query = query.eq('status', status);
      } else {
        query = query.not('status', 'in', '("ended","cancelled")');
      }
      if (allowedProjectIds) query = query.in('project_id', allowedProjectIds);

      const { data, error } = await query;
      if (error) throw error;
      return res.json({ data: data || [] });
    }

    // Local fallback when project_meetings table is not yet migrated
    let meetings = readLocalMeetings();
    if (project_id) meetings = meetings.filter(m => m.project_id === project_id);
    if (status) {
      meetings = meetings.filter(m => m.status === status);
    } else {
      meetings = meetings.filter(m => m.status !== 'ended' && m.status !== 'cancelled');
    }
    if (allowedProjectIds) meetings = meetings.filter(m => allowedProjectIds.includes(m.project_id));
    meetings.sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());

    res.json({ data: meetings });
  } catch (err) {
    console.error('Get meetings error:', err);
    res.status(500).json({ error: 'Failed to fetch meetings' });
  }
});

// GET /api/meetings/:id
router.get('/:id', authenticate, async (req, res) => {
  try {
    const useDb = await isTableAvailable();
    if (useDb) {
      const { data, error } = await supabase
        .from('project_meetings')
        .select(`
          *,
          project:projects(id, name, client_id),
          creator:profiles!project_meetings_created_by_fkey(id, full_name, avatar_url)
        `)
        .eq('id', req.params.id)
        .single();
      if (error || !data) return res.status(404).json({ error: 'Meeting not found' });
      return res.json(data);
    }

    const meetings = readLocalMeetings();
    const found = meetings.find(m => m.id === req.params.id);
    if (!found) return res.status(404).json({ error: 'Meeting not found' });
    res.json(found);
  } catch (err) {
    console.error('Get meeting error:', err);
    res.status(500).json({ error: 'Failed to fetch meeting' });
  }
});

// POST /api/meetings
router.post('/', authenticate, async (req, res) => {
  try {
    if (req.user.role === 'client') {
      return res.status(403).json({ error: 'Only team members can schedule meetings' });
    }

    const {
      project_id,
      title,
      description,
      scheduled_at,
      duration_minutes = 30,
      recurrence = 'none',
    } = req.body;

    if (!project_id || !title || !scheduled_at) {
      return res.status(400).json({ error: 'project_id, title, and scheduled_at are required' });
    }

    // Fetch project & client details
    const { data: project, error: projErr } = await supabase
      .from('projects')
      .select('id, name, client_id, client:clients(id, user_id, name)')
      .eq('id', project_id)
      .single();

    if (projErr || !project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const useDb = await isTableAvailable();
    let nextNumber = 1;

    if (useDb) {
      const { count } = await supabase
        .from('project_meetings')
        .select('id', { count: 'exact', head: true })
        .eq('project_id', project_id);
      nextNumber = (count || 0) + 1;
    } else {
      const local = readLocalMeetings().filter(m => m.project_id === project_id);
      nextNumber = local.length + 1;
    }

    const meetLabel = formatMeetLabel(nextNumber);
    let meeting;

    if (useDb) {
      const { data, error } = await supabase
        .from('project_meetings')
        .insert({
          project_id,
          title,
          description: description || null,
          scheduled_at,
          duration_minutes: Number(duration_minutes) || 30,
          recurrence: recurrence || 'none',
          meet_number: nextNumber,
          meet_label: meetLabel,
          status: 'scheduled',
          created_by: req.user.id,
        })
        .select(`
          *,
          project:projects(id, name),
          creator:profiles!project_meetings_created_by_fkey(id, full_name, avatar_url)
        `)
        .single();
      if (error) throw error;
      meeting = data;
    } else {
      meeting = {
        id: uuidv4(),
        project_id,
        project: { id: project.id, name: project.name },
        title,
        description: description || null,
        scheduled_at,
        duration_minutes: Number(duration_minutes) || 30,
        recurrence: recurrence || 'none',
        meet_number: nextNumber,
        meet_label: meetLabel,
        status: 'scheduled',
        created_by: req.user.id,
        creator: { id: req.user.id, full_name: req.user.full_name, avatar_url: req.user.avatar_url },
        created_at: new Date().toISOString(),
      };
      const all = readLocalMeetings();
      all.push(meeting);
      writeLocalMeetings(all);
    }

    // Auto-notify client when team schedules a meeting
    const clientUserId = project.client?.user_id;
    if (clientUserId) {
      const formattedDate = new Date(scheduled_at).toLocaleString('en-IN', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      const notifPayload = {
        user_id: clientUserId,
        title: `${meetLabel} Scheduled: ${title}`,
        message: `Your team scheduled "${title}" (${meetLabel}) for project "${project.name}" on ${formattedDate}.`,
        type: 'project',
        entity_type: 'meeting',
        entity_id: meeting.id,
        action_url: `/dashboard/meet/${meeting.id}`,
      };
      const { data: notif } = await supabase
        .from('notifications')
        .insert(notifPayload)
        .select()
        .single();

      if (notif) {
        broadcastNotification([clientUserId], notif);
      }
    }

    emitToProject(project_id, 'meeting:created', meeting);
    res.status(201).json(meeting);
  } catch (err) {
    console.error('Create meeting error:', err);
    res.status(500).json({ error: 'Failed to schedule meeting' });
  }
});

// PATCH /api/meetings/:id
router.patch('/:id', authenticate, async (req, res) => {
  try {
    const { status, title, scheduled_at, recurrence, description } = req.body;
    const updates = {};
    if (status) updates.status = status;
    if (title) updates.title = title;
    if (scheduled_at) updates.scheduled_at = scheduled_at;
    if (recurrence) updates.recurrence = recurrence;
    if (description !== undefined) updates.description = description;

    const useDb = await isTableAvailable();
    if (useDb) {
      const { data, error } = await supabase
        .from('project_meetings')
        .update(updates)
        .eq('id', req.params.id)
        .select()
        .single();
      if (error) throw error;
      emitToProject(data.project_id, 'meeting:updated', data);
      if (status === 'ended') {
        try { getIO().to(`meet:${req.params.id}`).emit('meet:ended', { meetingId: req.params.id }); } catch {}
      }
      return res.json(data);
    }

    const all = readLocalMeetings();
    const idx = all.findIndex(m => m.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Meeting not found' });
    all[idx] = { ...all[idx], ...updates };
    writeLocalMeetings(all);
    emitToProject(all[idx].project_id, 'meeting:updated', all[idx]);
    if (status === 'ended') {
      try { getIO().to(`meet:${req.params.id}`).emit('meet:ended', { meetingId: req.params.id }); } catch {}
    }
    res.json(all[idx]);
  } catch (err) {
    console.error('Update meeting error:', err);
    res.status(500).json({ error: 'Failed to update meeting' });
  }
});

// DELETE /api/meetings/:id
router.delete('/:id', authenticate, async (req, res) => {
  try {
    if (req.user.role === 'client') {
      return res.status(403).json({ error: 'Permission denied' });
    }

    const useDb = await isTableAvailable();
    if (useDb) {
      const { data } = await supabase
        .from('project_meetings')
        .delete()
        .eq('id', req.params.id)
        .select()
        .single();
      if (data?.project_id) emitToProject(data.project_id, 'meeting:deleted', { id: req.params.id });
      return res.json({ message: 'Meeting removed' });
    }

    const all = readLocalMeetings();
    const target = all.find(m => m.id === req.params.id);
    const filtered = all.filter(m => m.id !== req.params.id);
    writeLocalMeetings(filtered);
    if (target?.project_id) emitToProject(target.project_id, 'meeting:deleted', { id: req.params.id });
    res.json({ message: 'Meeting removed' });
  } catch (err) {
    console.error('Delete meeting error:', err);
    res.status(500).json({ error: 'Failed to delete meeting' });
  }
});

module.exports = router;
