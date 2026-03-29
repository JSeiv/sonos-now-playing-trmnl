# Sonos Now Playing TRMNL (Private Plugin)

## OAuth Setup (TRMNL)

- Authorization URL: `https://api.sonos.com/login/v3/oauth`
- Token URL: `https://api.sonos.com/login/v3/oauth/access`
- Scope: `playback-control-all`
- Token auth: standard Sonos OAuth client credentials as required by TRMNL
- PKCE: off unless TRMNL requires it for your plugin type
- Redirect URI: must exactly match the Sonos app registration

## Polling Headers

Use GET requests with:

- `Authorization: Bearer {{ oauth_access_token }}`
- `Accept: application/json`

## Data Flow

1. `GET /households`
2. Select household:
   - one household: auto-select
   - multiple: use `household_id_or_name` setting (id or exact name, case-insensitive)
3. `GET /households/{householdId}/groups`
4. Find group containing `speaker_name` (default `Sonos Roam`) by matching any player name
5. `GET /groups/{groupId}/playback`
6. `GET /groups/{groupId}/playbackMetadata`
7. Normalize to the UI model and render

## Important Assumptions / Potential Limitation

Ideal dynamic flow assumes TRMNL private plugins can run custom JavaScript/TypeScript polling logic that performs multiple Sonos API calls in one poll cycle.

If your specific TRMNL plugin mode only allows a single static HTTP request with no chaining/transform runtime, then direct Sonos integration cannot complete household->group->metadata discovery inside TRMNL alone. In that specific case, a minimal helper service is required only to perform orchestration.

For a helper-free v1 in static polling mode, use setup-time discovery and then pin `group_id` in form settings. See `docs/TRMNL_SETUP.md`.

## Files

- `src/sonos-now-playing.ts`: Sonos fetching + selection + normalization + template model mapping
- `trmnl/template.liquid`: grayscale-first display template
- `trmnl/template.alt.liquid`: alternative framework-style template with layout mode support
- `trmnl/settings.schema.json`: suggested settings/form schema
