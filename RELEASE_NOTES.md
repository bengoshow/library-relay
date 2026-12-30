# Relay release notes

## 0.4.14 · Build 19

- **Find covers.** Batch searches recognize catalog authors listed surname first. Open Library prefers sole-author matches. Select the edition checkbox to accept the first available cover when several records match. Google Books can apply a unique exact edition among other results and retry a missing ISBN by title and author when you use a session key.
- **Google Books covers.** Select **Use the first available cover** to apply a temporary cover to each book with matching editions, including books with several possible editions. The batch summary counts temporary covers as applied.
- **Goodreads edition review.** Possible study guides and books without a valid ISBN start unchecked in the export manifest. A guide with a conflicting title cannot verify a novel through its ISBN or Goodreads ID.
- **Cover matching.** Automatic Google Books choices require matching book metadata for title searches. Open Library tries the next matching cover when preferred artwork is missing and the first-available option is selected.
- **Local installation.** Requires Apple silicon and macOS 13 or later. Follow the [source installation instructions](README.md#install-on-apple-silicon).

## 0.4.13 · Build 18

- **Local backups.** In Settings → Data & recovery, save your library and restore it from a private backup file. Relay previews the incoming library and saves a recovery copy before replacing your records. Backups support up to 256 MiB.
- **Recommendations.** Open a suggested book in the IndyPL catalog to check availability. For help choosing between your picks, open Recommendation chat and preview what Relay will send. Chat uses a personal OpenAI API key billed to your API project. The local ranking works offline without a key.
- **Goodreads verification.** A fresh snapshot rechecks exported books when their shelf, tag, or read date changes. If a Goodreads Book ID disappears, review the removal or match a replacement edition before accepting the snapshot.
- **Practice with Felix.** Try the borrowing-history and Goodreads walkthroughs in the sample library. Practice importing PDFs, checking a CSV export, and verifying it against a snapshot while keeping your library unchanged. Goodreads uploads and Relay updates are manual.
- **Install or upgrade.** Requires Apple silicon and macOS 13 or later. Quit Relay, back up your library, then open the DMG and drag Relay.app into Applications. If upgrading from Library Relay.app, move the old app out of Applications first.
- Fixed the native storage test build on Macs using a case-insensitive volume.
- Updated the locked build dependencies and disabled the optional Playwright file watcher’s install script.

## 0.4.12 · Build 17

- **Mac download candidate.** The public release build prepares a Developer ID-signed disk image for Apple silicon on macOS 13 or later. To install an approved download, quit the installed app, open the DMG, drag Relay.app to Applications, eject the image and launch the installed copy.
- **Upgrades.** Back up your local library before upgrading. If upgrading from Library Relay.app, move the old app out of Applications first. This version uses manual updates. To recover, quit the app, preserve the current library folder, reinstall the previous app and restore its matching copy of `~/Library/Application Support/Library Relay`.

## 0.4.11 · Build 16 · Development build

- The backup and restore work from build 12 was brought together with the illustrated guides and Goodreads practice. In the sample library, you could follow Felix through a two-book export and verify it against a fresh snapshot.

[Build 16 notes](https://github.com/bengoshow/library-relay/blob/d072ed2f4560beed0a4a1ec5af822951cb9e7563/RELEASE_NOTES.md)

## 0.4.10 · Build 15

- **Recommendation chat.** Ask follow-up questions about your unread picks using a personal OpenAI API key. Preview each message before sending it. The local ranking remains available offline.
- **Compatibility.** Apple silicon on macOS 13 or later. Follow the [local installation instructions](README.md#install-on-apple-silicon).
- **Borrowing history practice.** Follow Felix from spotting a missing printout to selecting three sample PDFs and reviewing a loan with an unknown read date. Practice uses Relay’s real import and review controls and keeps your library unchanged.
- **Goodreads practice.** Follow Felix through reviewing two sample books, checking the export preview, and verifying a submission against sample snapshots. Practice keeps your library unchanged.
- Added a release-notes checklist for every pull request and a packaging check for the version and macOS build number.

## 0.4.9 · Build 14 · Development build

- Added the Mac release command for signing and notarizing an Apple silicon disk image and generating its SHA-256 checksum. The candidate used manual installation and updates.

[Build 14 notes](https://github.com/bengoshow/library-relay/blob/efdb52092f05744ec8caf62198af4a3f3b6af0fb/RELEASE_NOTES.md)

## 0.4.8 · Build 13

- **Illustrated workflow guides.** Find step-by-step help in Import for saving and checking IndyPL borrowing-history PDFs, and in Exports for previewing a Goodreads CSV, handling existing books and rereads, and verifying with a fresh snapshot. Both guides are available in the sample library.
- **Local upgrade.** Requires Apple silicon and macOS 13 or later. Follow the [installation and recovery instructions](README.md). The build uses ad hoc signing.

## 0.4.7 · Build 12 · Development build

- Added private library backups in Settings → Data & recovery. Backups included records, saved covers, and source settings. Restore showed a preview and saved a recovery copy of the current library before replacing it.

[Build 12 notes](https://github.com/bengoshow/library-relay/blob/9d487c0e56c776980983a4e81c9caf16f66e190a/RELEASE_NOTES.md)

## 0.4.6 · Build 11

- **Relay.** Library Relay has a shorter name. Open **About Relay…** from the menu bar book to meet Felix, the bookshop cat.
- **Local upgrade.** The installer backs up and replaces Library Relay.app with Relay.app. Relay opens your existing local library and keeps your settings. See the [installation and recovery instructions](README.md).

## 0.4.5 · Build 10

- **Goodreads snapshot reconciliation.** Review missing Book IDs before replacing a local snapshot. Confirm removals or remap to an edition with a matching ISBN, title, and author. Cancel to keep the previous snapshot.
- **Local upgrade.** Requires Apple silicon and macOS 13 or later. Follow the [installation and recovery instructions](README.md). The build uses ad hoc signing.

## 0.4.4 · Build 9 · Draft build

- **Illustrated workflow guides.** In Import, follow the steps for saving and checking IndyPL borrowing-history PDFs. In Exports, follow the steps for previewing a Goodreads CSV, handling existing books and rereads, and verifying with a fresh snapshot. Try both guides in the sample library.
- **Compatibility.** Requires Apple silicon and macOS 13 or later. The build uses ad hoc signing.

[Illustrated workflow guides draft PR](https://github.com/bengoshow/library-relay/pull/21)

## 0.4.3 · Build 8

- **Library catalog links.** Open the Indianapolis Public Library catalog from a Recommendation card to check availability. Each card shows whether it opens a catalog record, searches by ISBN, or searches by title and author across formats. Recommendations still work offline.
- **Local upgrade.** Requires Apple silicon and macOS 13 or later. Follow the [installation and recovery instructions](README.md). The build uses ad hoc signing.

## 0.4.2 · Build 7

- **About Library Relay.** Open the About window from the Library Relay menu bar icon to see the mascot, installed version and build, and credits.
- **Local upgrade.** Requires Apple silicon and macOS 13 or later. Follow the [installation and recovery instructions](README.md). The build uses ad hoc signing.

## 0.4.1 · Build 6

- **Goodreads verification.** Importing a newer Goodreads snapshot now rechecks unrated exports when a book’s read shelf, requested tag, or read date changes. Import a matching snapshot to verify the export again.
- **Local upgrade.** Requires Apple silicon and macOS 13 or later. Follow the [installation and recovery instructions](README.md). The build uses ad hoc signing.

## 0.4.0 · Tagged release · Build 5

- **Junior filters.** Preview titles in each junior group and choose which groups go to Excluded. Choices apply to future imports. Existing review decisions and custom rules take priority.
- **Offline Recommendations.** See up to five unread picks from your Goodreads to-read shelf and a locally imported CSV. Each pick explains the reading evidence behind it. Dismiss or restore picks and add local cover art.
- **Reading history and reports.** Preview historical loan imports, compare reading years, and see monthly finishes and star ratings.
- **Install or upgrade.** Requires Apple silicon and macOS 13 or later. Quit Library Relay, back up the current app and library, then expand the release ZIP and move the app to Applications. The [0.4.0 source installer](https://github.com/bengoshow/library-relay/blob/v0.4.0/README.md#install-040-on-apple-silicon) backs up both before installing.
- **Limits.** The app uses ad hoc signing, so macOS may block it. Goodreads posting is manual. Public distribution and in-app updates are tracked in [#6](https://github.com/bengoshow/library-relay/issues/6).

[0.4.0 release and download](https://github.com/bengoshow/library-relay/releases/tag/v0.4.0)

## 0.3.0 · Local build 4

- **Junior filters.** Added persistent, opt-in filters for junior collection groups, including title previews. Existing decisions and custom rules take priority. Possible junior matches require an explicit opt-in.
- **Local installer.** Added a script for Apple silicon Macs that backs up the app and local library before installing in Applications.

[0.3.0 build commit](https://github.com/bengoshow/library-relay/commit/5f1a714)

## 0.2.1 · Local build 3 and subsequent development

- **Read dates.** Finished books initially used their checkout dates as editable estimates. You could use the return date where available or leave the date blank.
- **Mac icons.** Added a Dock icon and a menu bar icon.
- **Cover lookup and Goodreads exports.** Later builds preferred Google Books for cover searches when a session key was available, added re-export for selected books, and accepted Goodreads tag shelf links.
- **Reading reports and history.** Later builds added illustrated monthly finish and star-rating summaries, historical loan import with a preview, and comparisons across reading years.

[Changes after the 0.2.0 tag through the historical-import build](https://github.com/bengoshow/library-relay/compare/v0.2.0...860d6a5)

## 0.2.0 · Tagged release · Build 2

- **Bookshop redesign.** Refreshed the review interface and added illustrated cover placeholders.
- **Ratings.** Added keyboard-accessible star ratings and carried approved ratings into Goodreads CSV exports. A fresh Goodreads snapshot could verify the exported rating.
- **Optional cover lookup.** Added Google Books as a cover source and support for pasting a WorldCat link to look up a cover.
- **Install or upgrade.** Requires Apple silicon and macOS 13 or later. Quit the running copy with Command-Q, expand the release ZIP, then open Library Relay. Existing library records are stored separately from the app.
- **Limits.** The app uses ad hoc signing, so macOS may block it. Goodreads posting is manual. Quitting clears the Google Books session key and temporary Google artwork.

[0.2.0 release and download](https://github.com/bengoshow/library-relay/releases/tag/v0.2.0)

## 0.1.0 · Initial local build 1

- **Library imports.** Imported IndyPL borrowing-history PDFs, CSV or JSON, with manual entry and an optional watched PDF folder.
- **Review and Goodreads handoff.** Added a review queue, family exclusions, batch decisions, and Goodreads snapshot matching. Approved new reads could be exported to CSV for manual upload.
- **Local library and covers.** Kept library records on the Mac, with optional Open Library cover lookups and local artwork.

[Initial build commit](https://github.com/bengoshow/library-relay/commit/0421b8e)
