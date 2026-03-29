# TRMNL-Only Setup (No Helper Service)

This setup keeps everything inside TRMNL + Sonos OAuth. No third-party relay.

## Reality Check

TRMNL Private Plugin polling is static URL/header/body. It does not currently support dynamic chained calls in one render cycle (discover household, then discover group, then fetch playback automatically from discovered IDs).

So for v1, use setup-time discovery and save IDs, then poll a pinned `group_id`.

## OAuth Configuration in TRMNL

- `Authorization URL`: `https://api.sonos.com/login/v3/oauth`
- `Token URL`: `https://api.sonos.com/login/v3/oauth/access`
- `Scopes`: `playback-control-all`
- `Enable PKCE`: `No` (unless your Sonos OAuth app requires it)
- `Token Field Name`: `access_token`
- `Expiry Field Name`: `expires_in`
- `Expiry Strategy`: `expireIn`
- `Token Body Format`: `form`
- `Custom Auth Params`: `{}`
- `Custom Token Headers`: `{}`
- `Refresh Token URL`: leave blank unless TRMNL requires separate refresh endpoint

Use TRMNL's displayed redirect URL exactly in Sonos app config.

## Form Fields (Recommended)

```yaml
- keyname: household_id
  field_type: text
  name: Household ID (optional if one household)
  placeholder: Sonos_ABC123...

- keyname: group_id
  field_type: text
  name: Group ID (required for polling)
  placeholder: RINCON_...:group

- keyname: speaker_name
  field_type: text
  name: Speaker Name
  default: Sonos Roam

- keyname: idle_mode
  field_type: select
  name: Idle Mode
  options:
    - blank
    - message
  default: blank

- keyname: show_paused_badge
  field_type: select
  name: Show Paused Badge
  options:
    - true
    - false
  default: true

- keyname: show_group_badge
  field_type: select
  name: Show Group Badge
  options:
    - true
    - false
  default: true

- keyname: layout_mode
  field_type: select
  name: Layout Mode
  options:
    - auto
    - standard
    - compact
  default: auto
```

## Polling Configuration

Because TRMNL polling is usually one request per cycle, pick one endpoint to drive rendering:

- Primary polling URL: `https://api.ws.sonos.com/control/api/v1/groups/{{ group_id }}/playbackMetadata`
- Polling verb: `GET`
- Polling headers:
  - `Authorization=Bearer {{ oauth_access_token }}&Accept=application/json`

If TRMNL allows multiple polling URLs and parsing both outputs into template variables, add:

- `https://api.ws.sonos.com/control/api/v1/groups/{{ group_id }}/playback`
- `https://api.ws.sonos.com/control/api/v1/groups/{{ group_id }}/playbackMetadata`

## Setup-Time Discovery Flow

1. Connect Sonos OAuth in plugin settings.
2. Temporarily poll `GET /households` and inspect response in Parse.
3. If one household: use its `id`.
4. If many households: pick one and copy its `id` into `household_id`.
5. Poll `GET /households/{household_id}/groups`.
6. Find the group containing your target speaker (`speaker_name`) and copy that `id` into `group_id`.
7. Switch polling URL to group playback metadata endpoint for normal operation.

## Group Behavior Caveat

Sonos playback is group-based. If your speaker moves to another group later, pinned `group_id` will not follow automatically. You must update `group_id` in settings.

## Markup

Use either template:

- [template.liquid](/Users/jseiv/Developer/sonos-now-playing-trmnl/trmnl/template.liquid): simple stable baseline
- [template.alt.liquid](/Users/jseiv/Developer/sonos-now-playing-trmnl/trmnl/template.alt.liquid): framework-style card templates with `layout_mode` support
- [template.half-horizontal.liquid](/Users/jseiv/Developer/sonos-now-playing-trmnl/trmnl/template.half-horizontal.liquid): prepared shell for half-horizontal canvas
- [template.half-vertical.liquid](/Users/jseiv/Developer/sonos-now-playing-trmnl/trmnl/template.half-vertical.liquid): prepared shell for half-vertical canvas
- [template.quadrant.liquid](/Users/jseiv/Developer/sonos-now-playing-trmnl/trmnl/template.quadrant.liquid): prepared shell for quadrant canvas

Both keep v1 constraints:

- no progress bar
- no elapsed/duration
- no controls
- subtle grouped/paused badges
- TRMNL framework utility classes for consistency with existing Sonos/TRMNL designs

## Layout Preparation Notes

- `layout_mode=auto` in `template.alt.liquid` uses orientation classes (`portrait:hidden`, `portrait:block`) to switch between standard and compact card shells.
- `layout_mode=standard` forces the larger card.
- `layout_mode=compact` forces the tighter card.
- Future half-screen/quadrant support can reuse these same card templates inside zone loops without changing metadata mapping logic.
- The half/quadrant templates are intentionally single-zone and metadata-compatible with current v1 payloads.
