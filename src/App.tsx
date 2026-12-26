import { useCallback, useEffect, useState } from 'react';
import { TopBar } from './components/TopBar';
import { OnboardingScreen } from './components/OnboardingScreen';
import { HomeScreen } from './components/HomeScreen';
import { WorldsScreen } from './components/WorldsScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { ProfileScreen } from './components/ProfileScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { GameplayView } from './components/GameplayView';
import type { AppScreen, GameSettings, PlayerProfile, RoomState, WorldId } from './types';
import {
  DEFAULT_PROFILE,
  evaluateBadges,
  loadProfile,
  loadSettings,
  saveProfile,
  saveSettings,
} from './utils/storage';
import { soundEngine } from './utils/audio';
import { mpClient } from './utils/multiplayerClient';

export default function App() {
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());

  const [screen, setScreen] = useState<AppScreen>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('room')) return 'lobby';
    return loadProfile().onboarded ? 'home' : 'onboarding';
  });

  const [activeWorldId, setActiveWorldId] = useState<WorldId>('aurelia');
  const [activeLevelId, setActiveLevelId] = useState<string>('aurelia-1');
  const [worldsFocusId, setWorldsFocusId] = useState<WorldId | undefined>(undefined);
  const [lobbyPreset, setLobbyPreset] = useState<{
    worldId?: WorldId;
    levelId?: string;
    joinCode?: string;
  }>(() => {
    const code = new URLSearchParams(window.location.search).get('room');
    return code ? { joinCode: code.toUpperCase() } : {};
  });

  // Multiplayer room state managed at app root
  const [mpStatus, setMpStatus] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected');
  const [mpClientId, setMpClientId] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<RoomState | null>(null);
  const [lobbyError, setLobbyError] = useState<string | null>(null);

  useEffect(() => {
    soundEngine.configure(settings.masterVolume, settings.muted);
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveProfile(profile);
  }, [profile]);

  const updateProfile = useCallback((next: PlayerProfile) => {
    const withBadges = { ...next, unlockedBadges: evaluateBadges(next) };
    setProfile(withBadges);
  }, []);

  useEffect(() => {
    mpClient.setHandlers({
      onConnectionChange: (status) => setMpStatus(status),
      onConnected: (clientId) => setMpClientId(clientId),
      onRoomJoined: (room, clientId) => {
        setMpClientId(clientId);
        setActiveRoom(room);
        setLobbyError(null);
        setProfile((prev) => {
          const next = { ...prev, multiplayerSessions: prev.multiplayerSessions + 1 };
          return { ...next, unlockedBadges: evaluateBadges(next) };
        });
      },
      onRoomState: (room) => {
        setActiveRoom(room);
      },
      onRoomStarted: (room) => {
        setActiveRoom(room);
        setActiveWorldId(room.worldId);
        setActiveLevelId(room.levelId);
        setScreen('playing');
      },
      onRoomLeft: () => {
        setActiveRoom(null);
      },
      onChat: (message) => {
        setActiveRoom((prev) =>
          prev
            ? {
                ...prev,
                messages: prev.messages.some((m) => m.id === message.id)
                  ? prev.messages
                  : [...prev.messages.slice(-39), message],
              }
            : prev,
        );
      },
      onError: (msg) => setLobbyError(msg),
    });

    return () => {
      mpClient.disconnect();
    };
  }, []);

  const handleCompleteOnboarding = (callsign: string, suitId: string) => {
    const next: PlayerProfile = {
      ...profile,
      callsign,
      suitColorId: suitId,
      onboarded: true,
    };
    updateProfile(next);
    setScreen(lobbyPreset.joinCode ? 'lobby' : 'home');
  };

  const handleLaunchWorld = (worldId: WorldId, levelId: string) => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    setActiveWorldId(worldId);
    setActiveLevelId(levelId);
    setScreen('playing');
  };

  const handleOpenWorlds = (focusId?: WorldId) => {
    soundEngine.playUiClick();
    setWorldsFocusId(focusId);
    setScreen('worlds');
  };

  const handleOpenLobby = (worldId?: WorldId, levelId?: string) => {
    soundEngine.playUiClick();
    setLobbyPreset({ worldId, levelId, joinCode: lobbyPreset.joinCode });
    setScreen('lobby');
  };

  const handleVictoryRecord = useCallback(
    (summary: {
      worldId: WorldId;
      levelId: string;
      score: number;
      elapsedSec: number;
      stars: number;
      relicsCollected: number;
      distanceM: number;
    }) => {
      setProfile((prev) => {
        const existing = prev.levelProgress[summary.levelId];
        const nextLevelProg = {
          completed: true,
          bestTimeSec:
            existing?.bestTimeSec != null
              ? Math.min(existing.bestTimeSec, summary.elapsedSec)
              : summary.elapsedSec,
          bestScore: Math.max(existing?.bestScore ?? 0, summary.score),
          stars: Math.max(existing?.stars ?? 0, summary.stars),
        };
        const next: PlayerProfile = {
          ...prev,
          totalRelics: prev.totalRelics + summary.relicsCollected,
          totalDistanceM: prev.totalDistanceM + summary.distanceM,
          puzzlesSolved:
            prev.puzzlesSolved + (summary.worldId === 'astral' ? 1 : 0),
          sandboxSpawned:
            prev.sandboxSpawned + (summary.worldId === 'kinetic' ? 5 : 0),
          levelProgress: {
            ...prev.levelProgress,
            [summary.levelId]: nextLevelProg,
          },
        };
        return { ...next, unlockedBadges: evaluateBadges(next) };
      });
    },
    [],
  );

  const handleResetProgress = () => {
    const fresh: PlayerProfile = {
      ...DEFAULT_PROFILE,
      callsign: profile.callsign,
      suitColorId: profile.suitColorId,
      onboarded: true,
      levelProgress: {},
      unlockedBadges: ['first_horizon'],
    };
    setProfile(fresh);
  };

  if (screen === 'onboarding') {
    return (
      <OnboardingScreen
        initialCallsign={profile.callsign}
        initialSuitId={profile.suitColorId}
        onComplete={handleCompleteOnboarding}
      />
    );
  }

  if (screen === 'playing') {
    return (
      <GameplayView
        worldId={activeWorldId}
        levelId={activeLevelId}
        profile={profile}
        settings={settings}
        activeRoom={activeRoom}
        mpClientId={mpClientId}
        onUpdateSettings={setSettings}
        onVictoryRecord={handleVictoryRecord}
        onSwitchLevel={(wId, lId) => {
          setActiveWorldId(wId);
          setActiveLevelId(lId);
        }}
        onExit={() => {
          soundEngine.playUiClick();
          setScreen(activeRoom ? 'lobby' : 'home');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0F14] text-[#F4F6F9]">
      <TopBar
        activeScreen={screen}
        onNavigate={(next) => {
          soundEngine.playUiClick();
          setScreen(next);
        }}
        onQuickPlay={() => handleLaunchWorld(activeWorldId, activeLevelId)}
      />

      {screen === 'home' && (
        <HomeScreen
          profile={profile}
          onLaunchWorld={handleLaunchWorld}
          onOpenWorlds={handleOpenWorlds}
          onOpenLobby={() => handleOpenLobby()}
        />
      )}

      {screen === 'worlds' && (
        <WorldsScreen
          profile={profile}
          initialWorldId={worldsFocusId}
          onLaunchLevel={handleLaunchWorld}
          onOpenLobby={(wId, lId) => handleOpenLobby(wId, lId)}
        />
      )}

      {screen === 'lobby' && (
        <LobbyScreen
          profile={profile}
          connectionStatus={mpStatus}
          clientId={mpClientId}
          activeRoom={activeRoom}
          lobbyError={lobbyError}
          initialWorldId={lobbyPreset.worldId}
          initialLevelId={lobbyPreset.levelId}
          initialJoinCode={lobbyPreset.joinCode}
          onClearError={() => setLobbyError(null)}
        />
      )}

      {screen === 'profile' && (
        <ProfileScreen profile={profile} onUpdateProfile={updateProfile} />
      )}

      {screen === 'settings' && (
        <SettingsScreen
          settings={settings}
          onChange={setSettings}
          onResetProgress={handleResetProgress}
          onReplayOnboarding={() => setScreen('onboarding')}
        />
      )}
    </div>
  );
}
