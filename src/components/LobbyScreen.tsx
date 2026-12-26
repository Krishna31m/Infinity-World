import { useEffect, useState } from 'react';
import { Check, Copy, LogOut, Play, RefreshCw, Send, Users } from 'lucide-react';
import { WORLDS, getSuitHex, getWorldById } from '../data/worlds';
import type { PlayerProfile, RoomState, RoomSummary, WorldId } from '../types';
import { fetchOpenRooms, mpClient } from '../utils/multiplayerClient';
import { soundEngine } from '../utils/audio';

interface LobbyScreenProps {
  profile: PlayerProfile;
  connectionStatus: 'connecting' | 'connected' | 'disconnected';
  clientId: string | null;
  activeRoom: RoomState | null;
  lobbyError: string | null;
  initialWorldId?: WorldId;
  initialLevelId?: string;
  initialJoinCode?: string;
  onClearError: () => void;
}

export function LobbyScreen({
  profile,
  connectionStatus,
  clientId,
  activeRoom,
  lobbyError,
  initialWorldId,
  initialLevelId,
  initialJoinCode,
  onClearError,
}: LobbyScreenProps) {
  const [roomName, setRoomName] = useState(`${profile.callsign}'s Squad`);
  const [createWorldId, setCreateWorldId] = useState<WorldId>(initialWorldId ?? 'horizon');
  const [joinCode, setJoinCode] = useState(initialJoinCode ?? '');
  const [openRooms, setOpenRooms] = useState<RoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [chatText, setChatText] = useState('');
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  const suitHex = getSuitHex(profile.suitColorId);

  const refreshRooms = async () => {
    setLoadingRooms(true);
    const list = await fetchOpenRooms();
    setOpenRooms(list);
    setLoadingRooms(false);
  };

  useEffect(() => {
    mpClient.connect();
    refreshRooms();
  }, []);

  const handleCreate = () => {
    onClearError();
    soundEngine.playUiClick();
    const world = getWorldById(createWorldId);
    const levelId =
      initialWorldId === createWorldId && initialLevelId
        ? initialLevelId
        : world.levels[0].id;
    mpClient.createRoom({
      name: roomName.trim() || `${profile.callsign}'s Squad`,
      worldId: createWorldId,
      levelId,
      callsign: profile.callsign,
      suitHex,
    });
  };

  const handleJoin = (codeOverride?: string) => {
    const code = (codeOverride ?? joinCode).trim().toUpperCase();
    if (!code) return;
    onClearError();
    soundEngine.playUiClick();
    mpClient.joinRoom({
      code,
      callsign: profile.callsign,
      suitHex,
    });
  };

  const copyText = async (value: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedType(type);
      soundEngine.playUiClick();
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    mpClient.sendChat(chatText.trim());
    setChatText('');
  };

  if (activeRoom) {
    const isHost = activeRoom.hostId === clientId;
    const me = activeRoom.players.find((p) => p.id === clientId);
    const world = getWorldById(activeRoom.worldId);
    const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${activeRoom.code}`;

    return (
      <main className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-8 pb-24 md:pb-16 iw-enter">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-medium text-[#F59E0B] mb-1">
              Live Squad Room · {world.name} · {activeRoom.players.length}/8 Players
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F4F6F9]">
              {activeRoom.name}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => copyText(activeRoom.code, 'code')}
              className="px-4 py-2 text-sm font-medium text-white bg-[#121821] hover:bg-[#18202C] border border-white/12 rounded-lg inline-flex items-center gap-2 cursor-pointer"
            >
              {copiedType === 'code' ? (
                <Check className="w-4 h-4 text-[#34D399]" />
              ) : (
                <Copy className="w-4 h-4 text-slate-400" />
              )}
              <span className="font-mono-nums tracking-wider">{activeRoom.code}</span>
            </button>
            <button
              type="button"
              onClick={() => copyText(inviteUrl, 'link')}
              className="px-4 py-2 text-sm font-medium text-slate-200 hover:text-white bg-[#121821] hover:bg-[#18202C] border border-white/12 rounded-lg inline-flex items-center gap-2 cursor-pointer"
            >
              {copiedType === 'link' ? (
                <Check className="w-4 h-4 text-[#34D399]" />
              ) : (
                <Copy className="w-4 h-4 text-slate-400" />
              )}
              <span>{copiedType === 'link' ? 'Invite Copied' : 'Copy Invite Link'}</span>
            </button>
            <button
              type="button"
              onClick={() => mpClient.leaveRoom()}
              className="px-3.5 py-2 text-sm font-medium text-slate-300 hover:text-white border border-white/12 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Leave</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Squad roster & destination */}
          <div className="lg:col-span-7 space-y-6">
            <section className="rounded-xl bg-[#121821] border border-white/[0.08] p-5">
              <h2 className="font-display text-lg font-semibold text-[#F4F6F9] mb-4">
                Players in Room ({activeRoom.players.length})
              </h2>
              <div className="divide-y divide-white/[0.06]">
                {activeRoom.players.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0"
                        style={{ backgroundColor: p.suitHex }}
                      />
                      <span className="font-medium text-sm text-[#F4F6F9] truncate">
                        {p.callsign}
                      </span>
                      <span className="text-xs text-slate-400 whitespace-nowrap">
                        {p.isHost ? 'Host' : p.id === clientId ? 'You' : 'Member'}
                      </span>
                    </div>
                    <span
                      className={`text-xs font-medium whitespace-nowrap ${
                        p.ready || p.isHost ? 'text-[#34D399]' : 'text-slate-400'
                      }`}
                    >
                      {p.isHost ? 'Ready (Host)' : p.ready ? 'Ready' : 'Not Ready'}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Destination picker (host editable) */}
            <section className="rounded-xl bg-[#121821] border border-white/[0.08] p-5">
              <div className="flex items-center justify-between gap-4 mb-4">
                <h2 className="font-display text-lg font-semibold text-[#F4F6F9]">
                  Destination World
                </h2>
                <span className="text-xs text-slate-400">
                  {isHost ? 'Select world for squad' : 'Controlled by host'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
                {WORLDS.filter((w) => w.id === 'horizon' || w.id === 'aurelia' || w.id === 'kinetic').map((w) => {
                  const selected = activeRoom.worldId === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => mpClient.configureRoom(w.id, w.levels[0].id)}
                      className={`text-left p-3.5 rounded-lg border transition-colors ${
                        selected
                          ? 'border-[#F59E0B] bg-[#18202C]'
                          : 'border-white/[0.08] bg-[#0E131B] hover:border-white/20'
                      } ${isHost ? 'cursor-pointer' : 'cursor-default opacity-80'}`}
                    >
                      <p className="font-medium text-sm text-[#F4F6F9]">{w.name}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{w.mode}</p>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
                {isHost ? (
                  <p className="text-xs text-slate-400">
                    Share code <span className="font-mono-nums text-slate-200">{activeRoom.code}</span> to invite more explorers before or during play.
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => mpClient.setReady(!me?.ready)}
                    className={`px-4 py-2 text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                      me?.ready
                        ? 'bg-[#34D399]/15 text-[#34D399] border-[#34D399]/30'
                        : 'bg-[#18202C] text-white border-white/15 hover:border-white/30'
                    }`}
                  >
                    {me?.ready ? 'Marked Ready' : 'Mark Ready'}
                  </button>
                )}

                {isHost ? (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      mpClient.startRoom();
                    }}
                    className="px-6 py-2.5 text-sm font-semibold text-[#0B0F14] bg-[#F59E0B] hover:bg-[#FBBF24] rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Launch Expedition</span>
                  </button>
                ) : (
                  <span className="text-sm text-slate-400">Waiting for host to launch…</span>
                )}
              </div>
            </section>
          </div>

          {/* Live Room Chat */}
          <div className="lg:col-span-5 rounded-xl bg-[#121821] border border-white/[0.08] flex flex-col min-h-[380px]">
            <div className="px-5 py-4 border-b border-white/[0.06]">
              <h2 className="font-display text-lg font-semibold text-[#F4F6F9]">Squad Chat</h2>
            </div>
            <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[320px]">
              {activeRoom.messages.map((m) => (
                <div key={m.id} className="text-sm leading-relaxed">
                  <span className="font-semibold mr-2" style={{ color: m.color }}>
                    {m.sender}
                  </span>
                  <span className="text-slate-300">{m.text}</span>
                </div>
              ))}
            </div>
            <form
              onSubmit={sendChat}
              className="p-4 border-t border-white/[0.06] flex items-center gap-2"
            >
              <input
                type="text"
                maxLength={180}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Write a message to your squad…"
                className="flex-1 px-3.5 py-2 text-sm rounded-lg bg-[#0B0F14] border border-white/12 text-[#F4F6F9] placeholder-slate-500 focus:outline-none focus:border-[#F59E0B]"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="p-2.5 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0F14] transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-8 pb-24 md:pb-16 iw-enter">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-medium text-[#38BDF8] mb-1">
            WebSocket Multiplayer · Connection: {connectionStatus}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F4F6F9]">
            Multiplayer Lobby
          </h1>
          <p className="text-sm text-slate-400 mt-1.5">
            Create a live expedition room, share a 6-character invite code, or join an active squad.
          </p>
        </div>
      </div>

      {lobbyError && (
        <div
          role="alert"
          className="mb-6 px-4 py-3 rounded-lg bg-red-500/10 border border-red-400/30 text-sm text-red-200 flex items-center justify-between gap-4"
        >
          <span>{lobbyError}</span>
          <button
            type="button"
            onClick={onClearError}
            className="text-xs font-medium underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
        {/* Create Room */}
        <section className="rounded-xl bg-[#121821] border border-white/[0.08] p-6">
          <h2 className="font-display text-xl font-semibold text-[#F4F6F9] mb-4">
            Create Expedition Room
          </h2>
          <div className="space-y-4">
            <div>
              <label htmlFor="mp-room-name" className="block text-xs font-medium text-slate-400 mb-1.5">
                Room Name
              </label>
              <input
                id="mp-room-name"
                type="text"
                maxLength={36}
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#0B0F14] border border-white/12 text-[#F4F6F9] focus:outline-none focus:border-[#F59E0B]"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-400 mb-1.5">Starting World</span>
              <div className="grid grid-cols-3 gap-2">
                {(['horizon', 'aurelia', 'kinetic'] as WorldId[]).map((id) => {
                  const w = getWorldById(id);
                  const active = createWorldId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCreateWorldId(id)}
                      className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'border-[#F59E0B] bg-[#18202C] text-white'
                          : 'border-white/10 bg-[#0B0F14] text-slate-400 hover:text-white'
                      }`}
                    >
                      {w.name.split(' ')[0]}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleCreate}
              className="w-full mt-2 px-5 py-3 text-sm font-semibold text-[#0B0F14] bg-[#F59E0B] hover:bg-[#FBBF24] rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Users className="w-4 h-4" />
              <span>Create Room & Get Invite Code</span>
            </button>
          </div>
        </section>

        {/* Join by Invite Code */}
        <section className="rounded-xl bg-[#121821] border border-white/[0.08] p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#F4F6F9] mb-4">
              Join with Invite Code
            </h2>
            <p className="text-sm text-slate-400 mb-5 leading-relaxed">
              Enter a 6-character code shared by a friend, or open an invite link directly to sync into their squad room.
            </p>
            <label htmlFor="mp-join-code" className="block text-xs font-medium text-slate-400 mb-1.5">
              Room Code
            </label>
            <input
              id="mp-join-code"
              type="text"
              maxLength={8}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="e.g. X7K9PA"
              className="w-full px-3.5 py-2.5 text-base font-mono-nums tracking-widest uppercase rounded-lg bg-[#0B0F14] border border-white/12 text-[#F4F6F9] placeholder-slate-600 focus:outline-none focus:border-[#F59E0B]"
            />
          </div>
          <button
            type="button"
            onClick={() => handleJoin()}
            disabled={!joinCode.trim()}
            className="w-full mt-6 px-5 py-3 text-sm font-semibold text-white bg-[#18202C] hover:bg-[#222C3C] disabled:opacity-40 border border-white/15 rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            Join Room
          </button>
        </section>
      </div>

      {/* Active Public Rooms */}
      <section>
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="font-display text-xl font-semibold text-[#F4F6F9]">Open Rooms</h2>
          <button
            type="button"
            onClick={refreshRooms}
            className="text-xs font-medium text-slate-300 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {openRooms.length === 0 ? (
          <div className="rounded-xl bg-[#121821] border border-white/[0.08] p-8 text-center">
            <p className="text-sm text-slate-300">No active rooms right now.</p>
            <p className="text-xs text-slate-500 mt-1">
              Create a room above and share its invite link in another tab or device to play together live.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06] rounded-xl bg-[#121821] border border-white/[0.08] px-5">
            {openRooms.map((r) => (
              <div key={r.code} className="py-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-sm text-[#F4F6F9]">{r.name}</p>
                  <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                    Host {r.hostName} · {getWorldById(r.worldId).name} · {r.playerCount}/{r.maxPlayers} players ·{' '}
                    {r.status === 'playing' ? 'In Game' : 'In Lobby'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleJoin(r.code)}
                  className="px-4 py-1.5 text-sm font-semibold text-[#0B0F14] bg-[#F59E0B] hover:bg-[#FBBF24] rounded-lg cursor-pointer"
                >
                  Join {r.code}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
