# Camera systems skill for Claude Code

Teaches Claude to build and fix game cameras: first and third person, orbit, rail and cinematic, with smoothing, obstruction avoidance, blending, shake, field of view, framing and motion comfort. It ships a tested engine-neutral TypeScript core, a tested Three.js integration, and documentation-checked engine starting points.

## What it covers

- Update order and physics interpolation: why followed bodies judder at high refresh rates and the fix.
- Frame-rate independent damping, exact spring solutions, and the moving-target lag.
- Obstruction avoidance: sphere sweep, near-plane probe radius, hold and asymmetric recovery, thin props, pivot inside geometry.
- Blending: interruptible stacks, shortest-arc rotation, tangent FOV interpolation.
- Shake: trauma model, smooth noise, rotation limits, exact zero for accessibility.
- Field of view: vertical and horizontal conversion, Hor+ with limits, ultrawide.
- Target tracking, group framing, lock-on edge cases.
- Motion sickness considerations and the options to expose.
- Cinemachine 3 on Unity 6 (with the 2 to 3 map), Unreal spring arm and camera manager and the Gameplay Cameras status, Godot 4.8, Three.js r187, Bevy 0.20.

## Supported engines and platforms

| Target | Status |
|---|---|
| Engine-neutral TypeScript core | Tested |
| Three.js r187 integration | Tested |
| Godot 4.8 GDScript | Documented, not tested (syntax-checked) |
| Unity 6 and Cinemachine 3 | Documented, not tested |
| Unreal Engine 5 spring arm and camera manager | Documented, not tested |
| Unreal Gameplay Cameras | Conceptual |
| Bevy 0.20 | Documented, not tested |
| Windows, macOS, Linux, web, mobile | Camera maths is platform independent; see the compatibility reference |
| Consoles | Conceptual; platform-holder documentation required |

## Install

You need [Claude Code](https://code.claude.com/docs/en/setup) and Git. Clone the repository, read the script if you like, then run it. It copies files from your clone and downloads nothing.

Windows PowerShell:

```powershell
git clone https://github.com/cbevss/gamedev-camera-skill.git
cd gamedev-camera-skill
.\install.ps1
```

macOS, Linux or Git Bash:

```bash
git clone https://github.com/cbevss/gamedev-camera-skill.git
cd gamedev-camera-skill
bash install.sh
```

That installs for every project, into `~/.claude/skills/gamedev-camera` (on Windows `%USERPROFILE%\.claude\skills\gamedev-camera`), or under `CLAUDE_CONFIG_DIR` if you set it. To install into one project instead, use `.\install.ps1 -Project C:\path\to\game` or `bash install.sh --project /path/to/game`.

Only `SKILL.md`, `LICENSE`, `references/`, `examples/` and `scripts/` are installed. If your PowerShell execution policy blocks local scripts, leave the policy alone: run `install.sh` from Git Bash, or copy those items into the skill folder yourself.

## Update

```bash
git pull
bash install.sh
```

On Windows run `.\install.ps1` after pulling. The installer records the version and a hash of every file it writes. It stops and lists the differences if you have edited the installed copy, if a newer version is installed, or if the folder came from somewhere else. `--force` (`-Force`) backs the old copy up to `~/.claude/skill-backups/` before replacing it. `--status` (`-Status`) shows the installed version and your local changes. `--dry-run` (`-DryRun`) changes nothing.

## Uninstall

```bash
bash install.sh --uninstall
```

On Windows run `.\install.ps1 -Uninstall`. A copy you have edited is kept unless you add `--force`, and then it is backed up.

## Use

Invoke it manually with `/gamedev-camera`, for example `/gamedev-camera my follow camera judders at 144 Hz`. It also activates automatically when a request is about camera jitter, clipping through walls, nauseating or sluggish cameras, blending, shake or field of view.

Example prompts:

- "My third-person camera judders when the player runs on 144 Hz monitors but is fine at 60."
- "When I back into a corner the view pops inside the wall and then snaps out."
- "Playtesters feel sick after ten minutes of our first-person game. What should we change?"
- "Keep all four co-op players in frame on one screen in Godot 4."
- "Interrupting an aim zoom halfway makes the view jump to the old position."
- "Explosions should kick the screen harder when several go off, without making aim worse."

## Examples

`examples/core` holds the TypeScript maths (damping, springs, obstruction, blending, shake, lens, framing, rig). `examples/threejs`, `examples/godot`, `examples/unity`, `examples/unreal` and `examples/bevy` hold engine integrations; `examples/README.md` lists the status of each.

## Testing and validation

[![Validate](https://github.com/cbevss/gamedev-camera-skill/actions/workflows/validate.yml/badge.svg)](https://github.com/cbevss/gamedev-camera-skill/actions/workflows/validate.yml)

The workflow runs the static checks, the code checks below, and the installer tests on Linux, macOS and Windows.

| Check | Runs in CI |
| --- | --- |
| install test dependencies | Yes |
| type-check core and three.js examples | Yes |
| core and three.js behaviour tests | Yes |
| godot follow camera syntax | Yes |

Run them yourself with `python tests/validate.py` (needs PyYAML) and `python tests/run.py`.

### Evaluation results

Each task was answered once by a fresh Claude Sonnet agent with the skill and once without it; a separate Claude Sonnet agent graded both answers against the rubric without knowing which was which. Activation was tested by asking an agent to pick from the descriptions of all 30 skills in this family. These are single runs, made inside a Claude Code session rather than with `claude plugin eval`, and the skill received small corrections afterwards.

- **Activation:** the expected choice on 12 of 12 prompts, when choosing among all 30 skills in this series.
- **Graded tasks:** rubric items met, by an answer written without the skill and one written with it.

| Task | Without | With |
| --- | --- | --- |
| unity-jitter-upgrade | 8 of 8 | 8 of 8 |
| three-obstruction-core | 7 of 8 | 8 of 8 |
| shake-fov-comfort | 8 of 8 | 8 of 8 |
| unreal-system-choice | 6 of 8 | 8 of 8 |

That is one run per task and arm, so small differences are noise. Prompts, rubrics and per-item grades are in [evals/](evals/).

## Known limitations

- Unity, Unreal and Bevy examples were not compiled or run; no engine was available when the skill was written.
- The Unreal example was checked against the 5.9 API reference but not compiled. How `SetViewTarget` behaves when called during a blend was not verified.
- The Three.js sweep is a ray fan, not a true sphere cast, and can miss geometry thinner than the gap between rays.
- Group framing centres on view-space extents; perspective makes centring approximate, though the fit is exact.
- VR and XR cameras are out of scope.
- Comfort guidance rests on mixed research; it recommends exposing options rather than fixed safe values.

## Related skills

- `gamedev-cinematic-lighting` (not published yet) for lighting a shot rather than framing it.

## Contributing

Corrections backed by primary documentation are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md), and [SECURITY.md](SECURITY.md) for private reports.

## License

[MIT](LICENSE). The explanations and code are original. The sources in [references/sources.md](references/sources.md) remain under their owners' terms.
