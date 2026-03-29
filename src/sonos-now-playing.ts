export type PlaybackUiState = "playing" | "paused" | "idle" | "error";

export interface SonosNowPlayingViewModel {
  state: PlaybackUiState;
  track: string;
  artist: string;
  album: string;
  cover_url: string;
  service: string;
  is_grouped: boolean;
  show_paused: boolean;
  error_message: string;
}

export interface SonosPluginSettings {
  speaker_name: string;
  idle_mode: "blank" | "message";
  show_paused_badge: boolean;
  household_id_or_name?: string;
  show_group_badge?: boolean;
  art_mode?: "grayscale" | "color";
  layout_mode?: "auto" | "standard" | "compact";
}

interface SonosHousehold {
  id?: string;
  name?: string;
  [key: string]: unknown;
}

interface SonosGroup {
  id?: string;
  name?: string;
  players?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

const SONOS_CONTROL_BASE = "https://api.ws.sonos.com/control/api/v1";

const DEFAULT_VIEW_MODEL: SonosNowPlayingViewModel = {
  state: "idle",
  track: "",
  artist: "",
  album: "",
  cover_url: "",
  service: "",
  is_grouped: false,
  show_paused: false,
  error_message: "",
};

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asArray<T = unknown>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function lower(value: unknown): string {
  return asString(value).toLowerCase();
}

function pickFirstString(...values: unknown[]): string {
  for (const value of values) {
    const normalized = asString(value);
    if (normalized) return normalized;
  }
  return "";
}

function getNested(source: unknown, path: string[]): unknown {
  let current: unknown = source;
  for (const key of path) {
    if (!current || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

async function sonosGet<T>(accessToken: string, path: string): Promise<T> {
  const response = await fetch(`${SONOS_CONTROL_BASE}${path}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`Sonos API ${response.status}: ${text || "Request failed"}`);
  }

  return (await response.json()) as T;
}

export async function fetchHouseholds(accessToken: string): Promise<SonosHousehold[]> {
  const json = await sonosGet<{ households?: SonosHousehold[] }>(accessToken, "/households");
  return asArray<SonosHousehold>(json?.households);
}

export function selectHousehold(
  households: SonosHousehold[],
  configuredHouseholdIdOrName?: string,
): { householdId?: string; error?: string } {
  if (!households.length) {
    return { error: "No Sonos households found." };
  }

  if (households.length === 1) {
    const only = asString(households[0]?.id);
    return only ? { householdId: only } : { error: "Single household returned without an id." };
  }

  const configured = asString(configuredHouseholdIdOrName);
  if (!configured) {
    return {
      error:
        "Multiple Sonos households found. Set household_id_or_name in plugin settings.",
    };
  }

  const target = lower(configured);
  const match = households.find((h) => {
    const id = lower(h?.id);
    const name = lower(h?.name);
    return id === target || name === target;
  });

  const householdId = asString(match?.id);
  if (!householdId) {
    return {
      error: `Configured household '${configured}' was not found.`,
    };
  }

  return { householdId };
}

export async function fetchGroups(accessToken: string, householdId: string): Promise<SonosGroup[]> {
  const json = await sonosGet<{ groups?: SonosGroup[] }>(
    accessToken,
    `/households/${encodeURIComponent(householdId)}/groups`,
  );
  return asArray<SonosGroup>(json?.groups);
}

function playerName(player: Record<string, unknown>): string {
  return pickFirstString(player?.name, player?.playerName, player?.roomName, player?.id);
}

export function findGroupBySpeakerName(
  groups: SonosGroup[],
  configuredSpeakerName: string,
): { groupId?: string; isGrouped: boolean; error?: string } {
  const target = lower(configuredSpeakerName);
  if (!target) {
    return { isGrouped: false, error: "speaker_name must be set." };
  }

  for (const group of groups) {
    const players = asArray<Record<string, unknown>>(group?.players);
    const found = players.some((player) => lower(playerName(player)) === target);
    if (!found) continue;

    const groupId = asString(group?.id);
    if (!groupId) {
      return { isGrouped: players.length > 1, error: "Group found but group id is missing." };
    }

    return { groupId, isGrouped: players.length > 1 };
  }

  return {
    isGrouped: false,
    error: `Configured speaker '${configuredSpeakerName}' was not found in any group.`,
  };
}

export async function fetchGroupPlayback(accessToken: string, groupId: string): Promise<Record<string, unknown>> {
  return sonosGet<Record<string, unknown>>(
    accessToken,
    `/groups/${encodeURIComponent(groupId)}/playback`,
  );
}

export async function fetchGroupPlaybackMetadata(
  accessToken: string,
  groupId: string,
): Promise<Record<string, unknown>> {
  return sonosGet<Record<string, unknown>>(
    accessToken,
    `/groups/${encodeURIComponent(groupId)}/playbackMetadata`,
  );
}

function inferState(playback: Record<string, unknown>): PlaybackUiState {
  const raw = lower(
    pickFirstString(
      playback?.playbackState,
      playback?.state,
      getNested(playback, ["playback", "state"]),
    ),
  );

  if (raw.includes("pause")) return "paused";
  if (raw.includes("playing")) return "playing";
  return "idle";
}

function inferTextMetadata(metadata: Record<string, unknown>): {
  track: string;
  artist: string;
  album: string;
  service: string;
  coverUrl: string;
} {
  // Sonos shapes vary by source type. We probe a defensive set of likely paths.
  const explicitCurrentItem = (getNested(metadata, ["currentItem"]) ||
    null) as Record<string, unknown> | null;
  const container = (getNested(metadata, ["container"]) || null) as Record<string, unknown> | null;
  const currentItem = (explicitCurrentItem || container || metadata) as Record<string, unknown>;

  const track = pickFirstString(
    currentItem?.track?.name,
    explicitCurrentItem?.name,
    explicitCurrentItem?.title,
    getNested(metadata, ["currentItem", "name"]),
    getNested(metadata, ["streamInfo", "title"]),
    container?.name,
    getNested(metadata, ["container", "name"]),
  );

  const artist = pickFirstString(
    currentItem?.track?.artist?.name,
    currentItem?.artist?.name,
    currentItem?.artist,
    getNested(metadata, ["streamInfo", "artist"]),
  );

  const album = pickFirstString(
    currentItem?.track?.album?.name,
    currentItem?.album?.name,
    currentItem?.album,
  );

  const service = pickFirstString(
    getNested(metadata, ["service", "name"]),
    getNested(metadata, ["container", "service", "name"]),
    getNested(metadata, ["container", "name"]),
    getNested(metadata, ["source", "name"]),
  );

  const coverUrl = pickFirstString(
    currentItem?.track?.imageUrl,
    currentItem?.imageUrl,
    getNested(metadata, ["container", "imageUrl"]),
    getNested(metadata, ["imageUrl"]),
  );

  return { track, artist, album, service, coverUrl };
}

export function normalizeNowPlaying(
  playback: Record<string, unknown> | null,
  metadata: Record<string, unknown> | null,
  options: {
    idleMode: "blank" | "message";
    isGrouped: boolean;
    showPausedBadge: boolean;
  },
): SonosNowPlayingViewModel {
  if (!playback || !metadata) {
    return {
      ...DEFAULT_VIEW_MODEL,
      state: "error",
      error_message: "Sonos playback data unavailable.",
    };
  }

  const state = inferState(playback);
  const parsed = inferTextMetadata(metadata);

  const hasMeaningfulTrack = Boolean(parsed.track || parsed.artist || parsed.album || parsed.service);

  if (state === "idle" || !hasMeaningfulTrack) {
    if (options.idleMode === "message") {
      return {
        ...DEFAULT_VIEW_MODEL,
        state: "idle",
        track: "Nothing playing",
      };
    }
    return {
      ...DEFAULT_VIEW_MODEL,
      state: "idle",
    };
  }

  return {
    state,
    track: parsed.track || parsed.service || "Unknown title",
    artist: parsed.artist,
    album: parsed.album,
    cover_url: parsed.coverUrl,
    service: parsed.service,
    is_grouped: options.isGrouped,
    show_paused: state === "paused" && options.showPausedBadge,
    error_message: "",
  };
}

export interface PollResult {
  model: SonosNowPlayingViewModel;
  templateModel?: Record<string, unknown>;
  debug?: {
    householdId?: string;
    groupId?: string;
  };
}

export function toTemplateModel(
  model: SonosNowPlayingViewModel,
  settings: Pick<SonosPluginSettings, "idle_mode" | "art_mode" | "layout_mode">,
): Record<string, unknown> {
  const isError = model.state === "error";
  const isIdle = model.state === "idle";
  const isIdleBlank = isIdle && settings.idle_mode === "blank";
  const isIdleMessage = isIdle && settings.idle_mode === "message";

  return {
    ...model,
    art_mode: settings.art_mode || "grayscale",
    layout_mode: settings.layout_mode || "auto",
    is_error: isError,
    is_idle_blank: isIdleBlank,
    is_idle_message: isIdleMessage,
    show_card: !isError && !isIdle,
    show_cover: Boolean(model.cover_url),
    show_artist: Boolean(model.artist),
    show_album: Boolean(model.album),
    show_service: Boolean(model.service),
  };
}

export async function buildNowPlayingModel(
  accessToken: string,
  settings: SonosPluginSettings,
): Promise<PollResult> {
  if (!asString(accessToken)) {
    const model = {
      ...DEFAULT_VIEW_MODEL,
      state: "error" as const,
      error_message: "OAuth not connected. Connect Sonos in plugin settings.",
    };
    return {
      model,
      templateModel: toTemplateModel(model, settings),
    };
  }

  try {
    const households = await fetchHouseholds(accessToken);
    const selected = selectHousehold(households, settings.household_id_or_name);
    if (!selected.householdId) {
      const model = {
        ...DEFAULT_VIEW_MODEL,
        state: "error" as const,
        error_message: selected.error || "Unable to select a household.",
      };
      return {
        model,
        templateModel: toTemplateModel(model, settings),
      };
    }

    const groups = await fetchGroups(accessToken, selected.householdId);
    const groupSelection = findGroupBySpeakerName(groups, settings.speaker_name);
    if (!groupSelection.groupId) {
      const model = {
        ...DEFAULT_VIEW_MODEL,
        state: "error" as const,
        error_message: groupSelection.error || "Unable to find speaker group.",
      };
      return {
        model,
        templateModel: toTemplateModel(model, settings),
        debug: { householdId: selected.householdId },
      };
    }

    const [playback, metadata] = await Promise.all([
      fetchGroupPlayback(accessToken, groupSelection.groupId),
      fetchGroupPlaybackMetadata(accessToken, groupSelection.groupId),
    ]);

    const model = normalizeNowPlaying(playback, metadata, {
      idleMode: settings.idle_mode,
      isGrouped: groupSelection.isGrouped,
      showPausedBadge: settings.show_paused_badge,
    });

    // Respect optional grouped badge preference at the final rendering layer.
    if (!settings.show_group_badge) {
      model.is_grouped = false;
    }

    return {
      model,
      templateModel: toTemplateModel(model, settings),
      debug: {
        householdId: selected.householdId,
        groupId: groupSelection.groupId,
      },
    };
  } catch (error) {
    const model = {
      ...DEFAULT_VIEW_MODEL,
      state: "error" as const,
      error_message:
        error instanceof Error
          ? error.message.includes("401")
            ? "Sonos authorization expired. Reconnect OAuth."
            : error.message
          : "Unexpected Sonos API error.",
    };
    return {
      model,
      templateModel: toTemplateModel(model, settings),
    };
  }
}
