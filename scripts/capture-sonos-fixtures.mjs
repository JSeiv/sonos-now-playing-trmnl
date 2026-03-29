import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import {
  fetchGroupPlayback,
  fetchGroupPlaybackMetadata,
  fetchGroups,
  fetchHouseholds,
} from "../src/sonos-now-playing.runtime.mjs";

function arg(name) {
  const ix = process.argv.indexOf(name);
  return ix >= 0 ? process.argv[ix + 1] : undefined;
}

async function main() {
  const accessToken = arg("--token") || process.env.SONOS_ACCESS_TOKEN;
  const householdId = arg("--household-id") || process.env.SONOS_HOUSEHOLD_ID;
  const groupId = arg("--group-id") || process.env.SONOS_GROUP_ID;
  const outDir = arg("--out-dir") || "tests/fixtures/live-capture";

  if (!accessToken) {
    throw new Error("Missing SONOS_ACCESS_TOKEN (or --token).");
  }

  await mkdir(outDir, { recursive: true });

  const households = await fetchHouseholds(accessToken);
  await writeFile(
    path.join(outDir, "households.json"),
    JSON.stringify({ households }, null, 2),
    "utf8",
  );

  const effectiveHouseholdId = householdId || households?.[0]?.id;
  if (!effectiveHouseholdId) {
    throw new Error("No household id available. Set SONOS_HOUSEHOLD_ID.");
  }

  const groups = await fetchGroups(accessToken, effectiveHouseholdId);
  await writeFile(path.join(outDir, "groups.json"), JSON.stringify({ groups }, null, 2), "utf8");

  const effectiveGroupId = groupId || groups?.[0]?.id;
  if (!effectiveGroupId) {
    throw new Error("No group id available. Set SONOS_GROUP_ID.");
  }

  const playback = await fetchGroupPlayback(accessToken, effectiveGroupId);
  const metadata = await fetchGroupPlaybackMetadata(accessToken, effectiveGroupId);

  await writeFile(path.join(outDir, "playback.json"), JSON.stringify(playback, null, 2), "utf8");
  await writeFile(path.join(outDir, "playbackMetadata.json"), JSON.stringify(metadata, null, 2), "utf8");

  console.log(
    JSON.stringify(
      {
        outDir,
        householdId: effectiveHouseholdId,
        groupId: effectiveGroupId,
        files: ["households.json", "groups.json", "playback.json", "playbackMetadata.json"],
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Unknown error");
  process.exit(1);
});
