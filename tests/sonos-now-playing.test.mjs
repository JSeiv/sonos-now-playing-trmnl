import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  findGroupBySpeakerName,
  normalizeNowPlaying,
  selectHousehold,
  toTemplateModel,
} from "../src/sonos-now-playing.runtime.mjs";

async function loadFixture(name) {
  const raw = await readFile(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
  return JSON.parse(raw);
}

test("selectHousehold auto-selects when only one household", async () => {
  const households = (await loadFixture("households.single.json")).households;
  const selected = selectHousehold(households, "");
  assert.equal(selected.householdId, "Sonos_ABC123");
  assert.equal(selected.error, undefined);
});

test("findGroupBySpeakerName returns grouped=true for multi-player group", async () => {
  const groups = (await loadFixture("groups.sample.json")).groups;
  const group = findGroupBySpeakerName(groups, "Sonos Roam");
  assert.equal(group.groupId, "RINCON_GROUP_1");
  assert.equal(group.isGrouped, true);
});

test("normalizeNowPlaying handles full music metadata", async () => {
  const playback = await loadFixture("playback.playing.json");
  const metadata = await loadFixture("metadata.playing.full.json");

  const model = normalizeNowPlaying(playback, metadata, {
    idleMode: "blank",
    isGrouped: true,
    showPausedBadge: true,
  });

  assert.equal(model.state, "playing");
  assert.equal(model.track, "Everything In Its Right Place");
  assert.equal(model.artist, "Radiohead");
  assert.equal(model.album, "Kid A");
  assert.equal(model.service, "Spotify");
  assert.equal(model.cover_url, "https://image.example/cover.jpg");
  assert.equal(model.is_grouped, true);
  assert.equal(model.show_paused, false);
});

test("normalizeNowPlaying handles sparse radio metadata", async () => {
  const playback = await loadFixture("playback.paused.json");
  const metadata = await loadFixture("metadata.sparse.radio.json");

  const model = normalizeNowPlaying(playback, metadata, {
    idleMode: "blank",
    isGrouped: false,
    showPausedBadge: true,
  });

  assert.equal(model.state, "paused");
  assert.equal(model.track, "Morning Edition");
  assert.equal(model.artist, "NPR");
  assert.equal(model.album, "");
  assert.equal(model.service, "TuneIn");
  assert.equal(model.show_paused, true);
});

test("idle message mode renders Nothing playing", async () => {
  const playback = await loadFixture("playback.idle.json");
  const metadata = await loadFixture("metadata.sparse.radio.json");

  const model = normalizeNowPlaying(playback, metadata, {
    idleMode: "message",
    isGrouped: false,
    showPausedBadge: true,
  });

  assert.equal(model.state, "idle");
  assert.equal(model.track, "Nothing playing");
});

test("template model flags are set correctly", async () => {
  const playback = await loadFixture("playback.playing.json");
  const metadata = await loadFixture("metadata.playing.full.json");

  const model = normalizeNowPlaying(playback, metadata, {
    idleMode: "blank",
    isGrouped: true,
    showPausedBadge: true,
  });

  const templateModel = toTemplateModel(model, {
    idle_mode: "blank",
    art_mode: "grayscale",
  });

  assert.equal(templateModel.show_card, true);
  assert.equal(templateModel.show_cover, true);
  assert.equal(templateModel.show_artist, true);
  assert.equal(templateModel.show_album, true);
  assert.equal(templateModel.show_service, true);
  assert.equal(templateModel.is_error, false);
  assert.equal(templateModel.layout_mode, "auto");
});
