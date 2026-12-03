const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

let io;

const connectedUsers = new Map(); // userId -> socketId
const meetingRooms = new Map(); // meetingId -> Map<socketId, participantInfo>

function initSocket(server) {
  io = new Server(server, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || process.env.NODE_ENV !== 'production') {
          return callback(null, true);
        }
        const allowed = [process.env.CORS_ORIGIN, 'http://localhost:3000', 'http://localhost:3001'].filter(Boolean);
        if (allowed.includes(origin) || /^http:\/\/(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/.test(origin)) {
          return callback(null, true);
        }
        callback(null, true);
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // Auth middleware
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required'));
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.id;
      socket.userRole = decoded.role;
      next();
    } catch (err) {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.userId;
    connectedUsers.set(userId, socket.id);
    console.log(`✅ User ${userId} connected (${socket.id})`);

    // Broadcast online status
    io.emit('user:online', { userId });

    // Join personal room
    socket.join(`user:${userId}`);

    // ─── Project rooms ───────────────────────────────────────
    socket.on('join:project', (projectId) => {
      socket.join(`project:${projectId}`);
      console.log(`User ${userId} joined project room ${projectId}`);
    });

    socket.on('leave:project', (projectId) => {
      socket.leave(`project:${projectId}`);
    });

    // ─── Chat rooms ───────────────────────────────────────────
    socket.on('join:room', (roomId) => {
      socket.join(`room:${roomId}`);
    });

    socket.on('leave:room', (roomId) => {
      socket.leave(`room:${roomId}`);
    });

    socket.on('chat:message', (data) => {
      io.to(`room:${data.roomId}`).emit('chat:message', data);
    });

    socket.on('chat:typing', (data) => {
      socket.to(`room:${data.roomId}`).emit('chat:typing', {
        userId,
        roomId: data.roomId,
        isTyping: data.isTyping,
      });
    });

    // ─── Task updates ─────────────────────────────────────────
    socket.on('task:update', (data) => {
      io.to(`project:${data.projectId}`).emit('task:updated', data);
    });

    socket.on('task:move', (data) => {
      io.to(`project:${data.projectId}`).emit('task:moved', data);
    });

    // ─── WebRTC Meeting Room Signaling ────────────────────────
    const leaveMeetingRoom = (meetingId) => {
      const room = meetingRooms.get(meetingId);
      if (!room) return;
      if (room.has(socket.id)) {
        room.delete(socket.id);
        socket.leave(`meet:${meetingId}`);
        socket.to(`meet:${meetingId}`).emit('meet:peer-left', {
          socketId: socket.id,
          userId,
        });
      }
      if (room.size === 0) meetingRooms.delete(meetingId);
    };

    socket.on('meet:join', ({ meetingId, name, role, audio = true, video = true, screen = false }) => {
      if (!meetingId) return;
      if (!meetingRooms.has(meetingId)) meetingRooms.set(meetingId, new Map());
      const room = meetingRooms.get(meetingId);

      // Send existing peers to the newly joined participant
      const existingPeers = Array.from(room.entries()).map(([sid, info]) => ({
        socketId: sid,
        ...info,
      }));
      socket.emit('meet:existing-peers', { peers: existingPeers });

      // Register participant in room
      const participant = {
        userId,
        name: name || 'Participant',
        role: role || socket.userRole,
        audio,
        video,
        screen,
      };
      room.set(socket.id, participant);
      socket.join(`meet:${meetingId}`);

      socket.to(`meet:${meetingId}`).emit('meet:peer-joined', {
        socketId: socket.id,
        ...participant,
      });
    });

    socket.on('meet:offer', ({ targetSocketId, offer, name, role }) => {
      io.to(targetSocketId).emit('meet:offer', {
        fromSocketId: socket.id,
        fromUserId: userId,
        name,
        role,
        offer,
      });
    });

    socket.on('meet:answer', ({ targetSocketId, answer }) => {
      io.to(targetSocketId).emit('meet:answer', {
        fromSocketId: socket.id,
        answer,
      });
    });

    socket.on('meet:ice-candidate', ({ targetSocketId, candidate }) => {
      io.to(targetSocketId).emit('meet:ice-candidate', {
        fromSocketId: socket.id,
        candidate,
      });
    });

    socket.on('meet:media-state', ({ meetingId, audio, video, screen }) => {
      const room = meetingRooms.get(meetingId);
      if (room && room.has(socket.id)) {
        const current = room.get(socket.id);
        room.set(socket.id, { ...current, audio, video, screen });
      }
      socket.to(`meet:${meetingId}`).emit('meet:media-state', {
        socketId: socket.id,
        audio,
        video,
        screen,
      });
    });

    socket.on('meet:chat', ({ meetingId, message, senderName }) => {
      io.to(`meet:${meetingId}`).emit('meet:chat', {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        userId,
        senderName: senderName || 'Participant',
        message,
        timestamp: new Date().toISOString(),
      });
    });

    socket.on('meet:leave', ({ meetingId }) => {
      leaveMeetingRoom(meetingId);
    });

    // ─── Disconnect ───────────────────────────────────────────
    socket.on('disconnect', () => {
      connectedUsers.delete(userId);
      for (const meetingId of meetingRooms.keys()) {
        leaveMeetingRoom(meetingId);
      }
      io.emit('user:offline', { userId });
      console.log(`❌ User ${userId} disconnected`);
    });
  });

  return io;
}

function getIO() {
  if (!io) throw new Error('Socket.IO not initialized');
  return io;
}

function emitToUser(userId, event, data) {
  if (io) io.to(`user:${userId}`).emit(event, data);
}

function emitToRoom(roomId, event, data) {
  if (io) io.to(`room:${roomId}`).emit(event, data);
}

function emitToProject(projectId, event, data) {
  if (io) io.to(`project:${projectId}`).emit(event, data);
}

function broadcastNotification(userIds, notification) {
  if (!io) return;
  userIds.forEach(userId => {
    io.to(`user:${userId}`).emit('notification:new', notification);
  });
}

module.exports = { initSocket, getIO, emitToUser, emitToProject, emitToRoom, broadcastNotification };
