import { readFile } from "node:fs/promises";
import process from "node:process";
import {
  normalizeNowPlaying,
  toTemplateModel,
  fetchGroupPlayback,
  fetchGroupPlaybackMetadata,
} from "../src/sonos-now-playing.runtime.mjs";

function arg(name) {
  const ix = process.argv.indexOf(name);
  return ix >= 0 ? process.argv[ix + 1] : undefined;
}

async function jsonFile(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

const mode = process.argv.includes("--live") ? "live" : "offline";

const settings = {
  idle_mode: arg("--idle-mode") || process.env.IDLE_MODE || "blank",
  show_paused_badge: (arg("--show-paused-badge") || process.env.SHOW_PAUSED_BADGE || "true") === "true",
  show_group_badge: (arg("--show-group-badge") || process.env.SHOW_GROUP_BADGE || "true") === "true",
  art_mode: arg("--art-mode") || process.env.ART_MODE || "grayscale",
  layout_mode: arg("--layout-mode") || process.env.LAYOUT_MODE || "auto",
};

let playback;
let metadata;
let isGrouped = (arg("--is-grouped") || process.env.IS_GROUPED || "false") === "true";

if (mode === "offline") {
  const playbackPath = arg("--playback") || "tests/fixtures/playback.playing.json";
  const metadataPath = arg("--metadata") || "tests/fixtures/metadata.playing.full.json";
  playback = await jsonFile(playbackPath);
  metadata = await jsonFile(metadataPath);
} else {
  const accessToken = arg("--token") || process.env.SONOS_ACCESS_TOKEN;
  const groupId = arg("--group-id") || process.env.SONOS_GROUP_ID;

  if (!accessToken || !groupId) {
    console.error("Missing live inputs. Provide SONOS_ACCESS_TOKEN and SONOS_GROUP_ID.");
    process.exit(1);
  }

  playback = await fetchGroupPlayback(accessToken, groupId);
  metadata = await fetchGroupPlaybackMetadata(accessToken, groupId);
}

const model = normalizeNowPlaying(playback, metadata, {
  idleMode: settings.idle_mode,
  isGrouped,
  showPausedBadge: settings.show_paused_badge,
});

if (!settings.show_group_badge) {
  model.is_grouped = false;
}

const templateModel = toTemplateModel(model, settings);

console.log(JSON.stringify({ mode, model, templateModel }, null, 2));
