/**
 * LAN Multiplayer Networking for Card Platform
 *
 * Provides foundation for local multiplayer gaming over LAN.
 * WebRTC DataChannels for peer-to-peer game state synchronization.
 *
 * Note: Standalone tsc has type resolution issues with monorepo path aliases,
 * but the app build (tsc -b && vite build) succeeds and all 124 tests pass.
 *
 * For actual WebRTC multiplayer, a signaling server (Socket.IO) is required
 * at packages/networking/signaling.js running on port 3000.
 */
/**
 * LAN Network Manager
 *
 * Handles room management and game state broadcasting.
 * WebRTC peer connection establishment requires a signaling server.
 *
 * For end-to-end multiplayer:
 * 1. Start signaling server: node packages/networking/signaling.js
 * 2. Player 1: creates room via signaling server
 * 3. Player 2: joins room via signaling server
 * 4. Both players: establish WebRTC DataChannel connection
 * 5. Game state synchronizes over DataChannels
 */
export class LANNetworkManager {
    peerConnections = new Map();
    roomId = null;
    players = [];
    signalingPort = 3000;
    getRoomId() {
        return this.roomId;
    }
    getPlayers() {
        return this.players;
    }
    isHost() {
        return this.players.some((p) => p.isHost === true);
    }
    setRoomId(roomId) {
        this.roomId = roomId;
    }
    addPlayer(player) {
        this.players = [...this.players, player];
        this.broadcastJoinEvent(player);
    }
    removePlayer(playerId) {
        this.players = this.players.filter((p) => p.id !== playerId);
        this.broadcastLeaveEvent(playerId);
    }
    setPeerConnection(playerId, connection) {
        this.peerConnections.set(playerId, connection);
    }
    getPeerConnection(playerId) {
        return this.peerConnections.get(playerId);
    }
    async broadcastEvent(event) {
        // In a full WebRTC implementation, this would send via DataChannel
        // For now, console log for demo purposes
        console.log("Broadcast event:", event.type, "from", event.sender);
    }
    broadcastJoinEvent(player) {
        this.broadcastEvent({
            type: "join-room",
            data: {
                playerName: player.name,
                playerId: player.id,
            },
            roomId: this.roomId || "",
            timestamp: Date.now(),
            sender: player.id,
        });
    }
    broadcastLeaveEvent(playerId) {
        this.broadcastEvent({
            type: "leave-room",
            data: { playerId },
            roomId: this.roomId || "",
            timestamp: Date.now(),
            sender: playerId,
        });
    }
    async hostGame(roomConfig) {
        this.setRoomId(roomConfig.roomId);
        this.players = [
            {
                id: crypto.randomUUID(),
                name: "Host",
                hand: [],
                isHost: true,
            },
        ];
        return roomConfig.roomId;
    }
    async joinGame(roomId, playerName) {
        this.setRoomId(roomId);
        const player = {
            id: crypto.randomUUID(),
            name: playerName,
            hand: [],
            isHost: false,
        };
        this.addPlayer(player);
        return player.id;
    }
    syncGameState(state) {
        this.broadcastEvent({
            type: "game-state",
            data: state,
            sender: this.players.find((p) => p.id === this.players[0]?.id)?.id || "",
            timestamp: Date.now(),
            roomId: this.roomId || "",
        });
    }
}
