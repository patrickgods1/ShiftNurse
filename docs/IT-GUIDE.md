# ShiftNurse for hospital IT

Everything IT needs to deploy ShiftNurse to clinical workstations: installing it silently, allowlisting an unsigned build, where its data lives, the one network request it makes and what it stores.

## Silent install (Windows)

`ShiftNurse-<version>-win-x64.exe /S` installs without prompts,
**per user**, into `%LOCALAPPDATA%\Programs\shiftnurse` (the folder name comes from
`extraMetadata.name` in `electron-builder.yml`). Run it as the user, for example from a logon
script or a user-context deployment, not as SYSTEM. Silent uninstall: `"Uninstall ShiftNurse.exe" /S`
in that folder. Uninstalling keeps the data folder.

## Per-machine install

Not offered, by design. The installer is electron-builder's one-click
per-user installer, which ignores `/allusers`: it needs no admin rights, and the manager installs
updates. IT deploys it per user with `/S`, from a logon script or a user-context deployment.

## Verify a download

`gh attestation verify <file> -R patrickgods1/ShiftNurse` checks a release
file's build-provenance attestation. Releases from 0.2.0 on carry build-provenance attestations.

## Allowlisting an unsigned build

The builds are not code-signed (owner decision, 2026-10-19). Allowlist by file hash:
every release page lists each installer's SHA-256 in `SHA256SUMS`. AppLocker/WDAC hash rules and
SmartScreen apply to the installer and to `ShiftNurse.exe`. The CP-SAT solver is a second
executable at `resources\cpsat\cpsat-runner.exe` inside the install folder; allow it too, or
Generate falls back to its built-in solver and says so.

## Where the data lives, and roaming profiles

The database, its backups and the log are in
`%APPDATA%\ShiftNurse` on Windows (`~/Library/Application Support/ShiftNurse` on macOS). On Windows
that is the **Roaming** profile. If your domain redirects AppData\Roaming to a network share, or
roams profiles, exclude `AppData\Roaming\ShiftNurse`: through the Folder Redirection policy's
exclusions, or the "Exclude directories in roaming profile" Group Policy setting (User
Configuration › Administrative Templates › System › User Profiles). A database on a network share
can be damaged, and ShiftNurse shows a warning when it detects one. With the folder kept on one PC,
that PC holds the schedule. Move it with Settings › Backups (back up, then restore on the new PC).

## Network access and the update check

The app makes one network request: at launch, a packaged
build asks `https://api.github.com/repos/patrickgods1/ShiftNurse/releases?per_page=30` for the list of
releases, picks the newest `vX.Y.Z` app release (the CP-SAT runner is released from the same
repository, and its tags are not app releases) and, if that is newer than the installed version,
shows a banner linking to the release page. It never downloads or installs
anything by itself. To turn the check off: on Windows set the environment variable
`SHIFTNURSE_UPDATE_CHECK=off` for the user or machine (for example a Group Policy Preferences
Environment item); on macOS deploy the managed preference `DisableUpdateCheck` = true in domain
`com.shiftnurse.desktop` (configuration profile), or
`defaults write com.shiftnurse.desktop DisableUpdateCheck -bool true`.

## One copy per user

A second launch focuses the running window. Two Windows users on one PC each
have their own data folder and database.

## What data ShiftNurse stores

Everything lives in one SQLite database file on this computer, next to its backups and a log, in
the data folder ([where that is](#where-the-data-lives-and-roaming-profiles)). Nothing is
sent anywhere; the one network request is the update check, which sends no schedule data.

The file holds:

- names, employee numbers, roles, FTE, seniority and hire dates, phone numbers and email
  addresses, free-text notes on a nurse, and credentials with their expiry dates;
- schedules and the notes on their shifts, time-off and shift-exchange requests, call-offs and the
  calls made about them, holdovers, floats, and the reasons typed for them;
- **HR and medical text**: FMLA certifications and their notes, availability blocks (the
  accommodations a nurse works under) and their reasons, kept-apart groups and their reasons,
  rest-waiver reasons, float objections, and any reason typed for a denial, a published change or
  an override.

**The audit log keeps what you type.** Every change, with its reason and its before and after
values, is written to an audit log that the database itself refuses to edit or delete. A reason
that names a medical condition stays in the file and in every backup made afterwards. Write
reasons as you would for a grievance file.

**Nothing is encrypted yet.** The database, its backups and the log are ordinary files, readable
by anyone who can sign in as you or who has the disk. Encryption at rest is deferred with no date:
an unsigned app cannot keep a key in the system keychain without prompting on every
update. The protection is full-disk encryption, so use it (FileVault on macOS, BitLocker on Windows) and a
computer account only you use. Copy a backup off the computer only to storage your hospital
approves for HR records. The log records the app's own messages (a failed backup, a solver
crash); it rolls over at 5 MB and keeps three older files.

A nurse's exported record (Roster › Export record…) leaves out kept-apart groups, FMLA
certifications and accommodations (availability blocks).
