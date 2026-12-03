# Disc Workbench

This private prototype authors NTSC widescreen DVD-Video. The browser edits
`disc.json`, and the TypeScript API and headless build use the same model and
validator. The preview opens the authored `VIDEO_TS` in LibVLC's DVD navigation
module. It streams the player's decoded picture and audio to the browser and
sends remote commands back to the player.

## Run locally

Use Node 24 or newer on Linux. The authoring tools are FFmpeg with FFprobe,
DVDAuthor with Spumux, Genisoimage, and `rsvg-convert`. The preview also needs a
C11 compiler, pkg-config, LibVLC 3 development files and its DVDNav plugin, and
libjpeg-turbo development files. Install DejaVu Sans for matching menu text in
the browser and compiler.

On NixOS, enter a temporary tool shell before running the commands below.

```sh
nix-shell -p nodejs_24 ffmpeg-headless dvdauthor cdrkit librsvg dejavu_fonts vlc libjpeg pkg-config
```

From the repository root, generate the sample once, then start the workspace.

```sh
node prototypes/disc-workbench/cli.ts fixture artifacts/disc-workbench/project
node prototypes/disc-workbench/cli.ts serve artifacts/disc-workbench/project artifacts/disc-workbench/live 3111
```

Open [the workspace](http://127.0.0.1:3111/). On a remote checkout, forward port
3111 to your machine. The server listens on loopback.

1. Choose **Scene selection** in the editor. Drag an episode card to move it or
   drag its lower-right handle to resize it.
2. Open **Source & playback range**, scrub the source, and choose **Use frame on
   layer**. Set the card's **Playback target** to a menu, the start of the title,
   or a chapter. An artwork layer can use a source frame or a project-relative
   PNG or JPEG path.
3. When the build becomes **Ready**, focus the live DVD. Use arrows and Enter
   to navigate, Escape for the root menu, Page Up and Page Down for chapters,
   and S to toggle subtitles during title playback. The onscreen remote has
   equivalent controls. Click **Sound off** to hear the decoded disc audio.
4. **Download ISO** exports the currently playable revision. Its folder lives
   beside the ISO in `live/revisions/<build>/disc/VIDEO_TS`.

Edits save on commit. The server watches referenced media and source JSON for
external changes. Changing a menu reuses encoded title footage. A new revision
replaces playback when LibVLC renders its first frame. A failed build leaves
the previous player and ISO available for the running session.

## Build headlessly

Supply an output directory that does not exist yet. This command writes
`disc/VIDEO_TS` and `disc.iso`. The CLI shares its footage cache between builds
under the same output parent.

```sh
node prototypes/disc-workbench/cli.ts build artifacts/disc-workbench/project artifacts/disc-workbench/export
```

TypeScript callers can use `validateProject` from `project.ts` and
`compileDisc({ root, project, destination, cache })` from `compile.ts`. The
browser scrubs a browser-compatible MP4. Chapter and still times are in source
seconds. Chapter entry lands on a DVD GOP boundary. A chapter trimmed before In
links to the beginning of the trimmed title. Move Out past any chapter used by
a button, or rewire that button. Keep at least one subtitle cue in the range.

## Scope

This slice has a single title, still menus, and one selectable SRT subtitle
track. The local workspace shares one player across browser tabs. The player
starts at the root menu when a revision is published, while responsive layout
changes keep the current editor selection and player state. Authored revisions
and the title cache accumulate in the artifact directory. Preview video uses
JPEG frames and local PCM audio. Physical players and optical burning have not
been tested.

For Blu-ray, the intended progression is HDMV animated menus followed by a
reusable BD-J Xlet for the live scrubber.

## Verify the LibVLC baseline

Use a fresh, disposable fixture because the browser and revision checks edit its
menu and playback range. Set `CHROMIUM` to an installed Chromium or Chromium
headless shell executable.

```sh
test_root=$(mktemp -d)
printf '%s\n' "$test_root"
node prototypes/disc-workbench/cli.ts fixture "$test_root/project"
node prototypes/disc-workbench/cli.ts serve "$test_root/project" "$test_root/live" 3111
```

In another terminal, set `test_root` to the directory printed in the first
terminal and run these commands from the repository root while the workspace
is running.

```sh
node prototypes/disc-workbench/tests/browser.ts http://127.0.0.1:3111 "$CHROMIUM" "$test_root/screenshots"
node prototypes/disc-workbench/tests/revisions.ts http://127.0.0.1:3111
node prototypes/disc-workbench/cli.ts build "$test_root/project" "$test_root/export"
node prototypes/disc-workbench/tests/iso.ts "$test_root/live/dvd-player" "$test_root/export/disc.iso"
```

The Chromium check covers the three layouts, focus retention, a real menu edit
with footage reuse, the retargeted chapter, the rendered subtitle, audio,
return commands, and build-error retention. The revision check supersedes an
in-flight encode. The ISO check opens the headless export directly in LibVLC.

## Try the webdvd browser player

LibVLC remains the default and supports selectable DVD subtitles. The opt-in
webdvd player runs libdvdnav and libdvdread in browser WebAssembly. It reads
the IFOs, VOB navigation packs, and menu subpictures from the Workbench's
compiled revision. During title playback, press **S** or select **Subtitles** to
toggle the compiled disc's bitmap subtitle track. The preview reads its
subpicture packets and title palette from the published VOBs and IFO. Cue
display times follow the DVD presentation clock at the current playback
segment, including when opening a chapter. The experiment supports the
Workbench's single title and one subtitle track. Select **LibVLC** in the same
preview pane for fallback playback.

Keep the webdvd checkout separate. In addition to the regular Workbench tools,
install Emscripten for the WASM build and npm for the upstream browser build.
Run from the create-font repository root.

```sh
workbench="$PWD/prototypes/disc-workbench"
upstream="$PWD/artifacts/disc-workbench/webdvd-upstream"
mkdir -p "$(dirname "$upstream")"
git clone https://github.com/benjaminpjones/webdvd.git "$upstream"
git -C "$upstream" checkout acf0b48190d8e2fd671eb571e599fa65e991f8f3
git -C "$upstream" submodule update --init --recursive
git -C "$upstream" apply --unidiff-zero "$workbench/webdvd/title-navigation.patch"
git -C "$upstream" apply --unidiff-zero "$workbench/webdvd/title-subtitles.patch"
(cd "$upstream" && ./wasm/build.sh)
(cd "$upstream/player" && npm ci --ignore-scripts && npm run build -- --base=/webdvd/)
```

On the existing fixture, run the same Workbench entry point with the external
dist configured. Open [the workspace](http://127.0.0.1:3113/) and select
**webdvd (experimental)** in the preview pane.

```sh
DISC_WEBDVD_DIST="$upstream/player/dist" node "$workbench/cli.ts" serve artifacts/disc-workbench/project artifacts/disc-workbench/webdvd-live 3113
```

The embedded app and its WASM come from the separate checkout. Both the
repository prototype and upstream webdvd use AGPL-3.0-or-later. The preview
links to the pinned upstream source and the two local patches. They let the
browser VM read title NAV packets to execute the disc's actual post-command
and draw the selected title's subpictures over the video. If distributing or
hosting a modified build, review the AGPL's corresponding-source obligations.
The fixture, authoring source and external browser bundle are separate.

The Workbench's FFmpeg service creates cached H.264/AAC playback fragments
for requested VOB sector ranges. That playback conversion is separate from
authoring the MPEG-2 DVD title. After a menu-only edit, **Ready · title reused**
refers to the authoring cache, even if webdvd transcodes a preview segment for
the new revision. The browser keeps the current player loaded while a candidate
revision opens and displays its first authored menu.

Use a fresh, disposable generated fixture for the webdvd browser check. Start it
with the same opt-in environment and point the test at that workspace. The
test jumps to the retargeted chapter, checks the subtitle overlay pixels with
the track on and off, and checks that playback continues while switching.

```sh
node "$workbench/tests/webdvd.ts" http://127.0.0.1:3113 "$CHROMIUM" "$test_root/webdvd-screenshots"
```
