const { createServer } = require('http');
const { Server } = require('socket.io');

const httpServer = createServer();
const io = new Server(httpServer, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Store rooms and player connections
const rooms = {};

// Snapshot of rooms currently open on the network
function getRoomList() {
  return Object.entries(rooms)
    .map(([roomId, room]) => {
      const playerIds = Object.keys(room.players);
      return {
        roomId,
        players: playerIds.length,
        maxPlayers: room.maxPlayers,
        host: room.players[playerIds[0]] || "Host"
      };
    })
    .filter(room => room.players > 0);
}

function broadcastRoomList() {
  io.emit('rooms-updated', getRoomList());
}

function emitRoomState(roomId) {
  const room = rooms[roomId];
  if (!room) return;
  io.to(roomId).emit('room-state', {
    roomId,
    maxPlayers: room.maxPlayers,
    players: Object.entries(room.players).map(([socketId, name]) => ({ socketId, name }))
  });
}

io.on('connection', (socket) => {
  console.log('Signal server: Client connected:', socket.id);

  // Send the current room list right away
  socket.emit('rooms-updated', getRoomList());

  // Explicit request (with optional ack callback)
  socket.on('list-rooms', (ack) => {
    const list = getRoomList();
    if (typeof ack === 'function') ack(list);
    else socket.emit('rooms-updated', list);
  });

  socket.on('join-room', (roomId, playerName, maxPlayers) => {
    if (!roomId) return;

    if (!rooms[roomId]) {
      const capacity = Number(maxPlayers);
      rooms[roomId] = {
        players: {},
        maxPlayers: Number.isFinite(capacity) ? Math.min(6, Math.max(2, capacity)) : 2
      };
    }

    const room = rooms[roomId];

    // Reject if the room is full (and this socket isn't already in it)
    if (!room.players[socket.id] && Object.keys(room.players).length >= room.maxPlayers) {
      socket.emit('room-full', { roomId });
      return;
    }

    socket.join(roomId);
    room.players[socket.id] = playerName || 'Player';

    emitRoomState(roomId);
    broadcastRoomList();
  });

  socket.on('signal', (toSocketId, signalData) => {
    // Forward signaling data to the target peer
    io.to(toSocketId).emit('signal', socket.id, signalData);
  });

  socket.on('leave-room', (roomId) => {
    socket.leave(roomId);
    if (rooms[roomId]) {
      delete rooms[roomId].players[socket.id];
      io.to(roomId).emit('player-left', { socketId: socket.id });
      if (Object.keys(rooms[roomId].players).length === 0) {
        delete rooms[roomId];
      } else {
        emitRoomState(roomId);
      }
    }
    broadcastRoomList();
  });

  socket.on('disconnect', () => {
    // Clean up rooms
    Object.keys(rooms).forEach(roomId => {
      if (rooms[roomId].players[socket.id]) {
        delete rooms[roomId].players[socket.id];
        io.to(roomId).emit('player-left', { socketId: socket.id });
        if (Object.keys(rooms[roomId].players).length === 0) {
          delete rooms[roomId];
        } else {
          emitRoomState(roomId);
        }
      }
    });
    broadcastRoomList();
    console.log('Signal server: Client disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log('Signal server running on port ' + PORT);
});
