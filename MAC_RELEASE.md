# First public Mac download

Ship a manual, stable download for Apple silicon Macs running macOS 13 or later. Build 18 targets the existing bundle identifier `local.libraryrelay.mac` and the existing `~/Library/Application Support/Library Relay` directory. Keep the local installer available for development. The first public candidate on this branch is **Relay-0.4.13-18-arm64.dmg**. No download URL has been published for it.

## Release inputs

Use a stable three-part marketing version, a matching `vMAJOR.MINOR.PATCH` tag, and a positive integer `macBuild` in package.json. Increase the build number for every publicly distributed binary, including rebuilds of the same source. For a replacement after publication, bump the patch version and build and use a new tag. Reserve one stable channel initially. Reconcile outstanding PR version numbers before cutting the candidate.

Keep the corresponding section first in RELEASE_NOTES.md. Include features, fixes, minimum OS, upgrade instructions and known limits in that section. The release command extracts it for the download page. The local installer and bundle use the same build number. On the release Mac, fetch tags, check the last distributed build against the proposed number, run `npm ci && npm run check && npm test` and commit the release inputs. Record the exact commit. A candidate can be built before its tag exists.

## Prepare the candidate on the signing Mac

1. Use an Apple silicon Mac with Xcode command-line tools (including notarytool), Node, npm and the Developer ID Application certificate and private key in Keychain. Store notarization credentials with `xcrun notarytool store-credentials` and use the profile name. Apple Developer Program membership is normally USD 99 annually, or local equivalent where available. Budget for access to a Mac if one is not already available. [Apple membership](https://developer.apple.com/programs/whats-included/) · [Developer ID](https://developer.apple.com/developer-id/)
2. Set `DEVELOPER_ID_APPLICATION` to the signing identity and `NOTARY_PROFILE` to the Keychain profile name. From the release commit, run `npm run release:dmg -- v0.4.13`, substituting the matching tag for future versions. The command builds from a fresh archive of that commit with locked dependencies. It signs the app with hardened runtime and a secure timestamp, submits it to Apple, staples the accepted ticket, then creates a read-only DMG containing the app and an Applications shortcut. It signs, notarizes and staples the DMG, then checks Gatekeeper and computes the final SHA-256. Each invocation has its own output folder under build. [Apple notarization guidance](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution)
3. Keep the DMG, checksum, release notes, source commit and both notarization responses with the candidate. A rejected submission has an ID in its JSON response. Inspect it with `xcrun notarytool log ID --keychain-profile PROFILE`, fix the cause, and rerun. Test the exact final bytes that will be offered for download.

## Acceptance on macOS

| Scenario | Procedure and passing result |
| --- | --- |
| Fresh install | On a clean Apple silicon Mac on macOS 13 and again on a currently supported macOS version, obtain the candidate through a browser so quarantine applies. Verify the checksum, open the DMG, drag the app to Applications, eject the image and launch from Applications. Gatekeeper accepts it and About shows the expected version and build. |
| Upgrade | Populate the previous version with synthetic loans, ratings, review decisions, a cover and watched source. Quit and copy the app and its Application Support folder to a private backup. For a legacy installation, move Library Relay.app out of Applications before dragging Relay.app into Applications. For an existing Relay installation, replace Relay.app. Verify one installed copy, the same records, cover, source and launch-at-login setting. |
| Offline and interrupted download | Download the intact candidate before disconnecting. Check the stapled tickets and launch offline. Interrupt a separate download midway. The incomplete file must fail its checksum, and the installed app must still launch with its original data. |
| Invalid artifact | On disposable copies, verify that a changed DMG fails comparison with the approved checksum, and that changing a signed app resource fails `codesign --verify --deep --strict`. Discard both copies. |
| Recovery | Quit, preserve the post-upgrade data for diagnosis, then restore the previous app and its matching backed-up library. Open it and verify the synthetic decisions and source. Test before approving any build that changes the data format. |

## Hosting and approval

Use a separate public downloads-only GitHub repository under the maintainer's account so releasing the app does not expose private source, fixtures or project history. The proposed name is `bengoshow/library-relay-downloads`. GitHub Releases for a public repository has no separate release-hosting fee under the standard offering. Each asset must be under 2 GiB. An external host would need an HTTPS domain and a storage and bandwidth budget. [GitHub release limits](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)

For approval, present the **stapled DMG filename and exact SHA-256**, source commit, target tag, candidate notes, clean-install and upgrade results, and proposed public release URL. For this candidate the proposed URL ends in `/releases/download/v0.4.13/Relay-0.4.13-18-arm64.dmg`. After acceptance and explicit release approval, tag the tested source commit, publish the same DMG and checksum with the reviewed notes, and verify the anonymous download and digest. Keep the notarization responses with the internal build record. If a release must be withdrawn, remove the download from promotion, explain recovery on the release page, and issue a newly versioned replacement.

## In-app updates after the first release

Defer Sparkle to a subsequent release so the first download can validate identity, installation, and data recovery independently. Manual updates use the same DMG replacement flow. For Sparkle 2, budget for framework integration and a stable HTTPS appcast. Protect its EdDSA signing key separately from the Developer ID identity. Publish signed update archives and feed entries with a numeric build, short display version, minimum OS, and reviewed release notes. Add **Check for Updates…** to the app menu and let the user review the notes and confirm installation. Relaunch the installed copy from Applications. [Sparkle documentation](https://sparkle-project.org/documentation/) · [Publishing updates](https://sparkle-project.org/documentation/publishing/)

Before enabling the feed, test equal, older and newer build comparisons, unsupported macOS, offline checks, cancellation, interrupted downloads, an invalid update signature, and relaunch with the same library. A failed or declined update must leave the installed app usable. Introduce a beta feed only when there is an independently tested beta channel and a documented way back to stable.
