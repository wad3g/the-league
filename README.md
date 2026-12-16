# The League record book

Local Python 3.9+ app. No pip installation. Extract the league-book directory into ~/Dev as a standalone project. All commands run from this folder. Open demo/index.html for fictional data. Nothing from demo is served by serve.py.

## Start the reviewed dashboard

Run `./Start-League.command` from this directory or double-click the launcher in Finder. It rebuilds the dashboard and ZIP from the existing local archive without reauthenticating, checks both files on a loopback-only server, and runs Tailscale Serve on port 8787 in the foreground. Use the address printed by Tailscale. Anyone allowed to reach that port can read the page and download the ZIP. Keep the Mac awake and Terminal open. Ctrl-C stops this session. The launcher does not use Funnel or change sharing rules.

The historical archive uses Yahoo standings from 2004–2026 and a 2003 title supplied by Wade. See GUIDE.md for counting rules, coverage and the SQLite schema. 

## GitHub Pages

The public dashboard and .nojekyll marker are in docs/ on main. The site at https://wad3g.github.io/the-league/ deploys from the root of gh-pages. All names, team labels and scores in the HTML are public when Pages is enabled. Keep the research ZIP, original Yahoo source files and the contact review sheets in private/ on the Mac.

To publish the reviewed local public/ build, run `./Publish-League.command` on the Mac with GitHub push access. It removes download controls, validates the dashboard, stages the listed source files plus the Pages assets in a fresh clone, and pushes normal commits to main and gh-pages when changes exist. Only index.html and .nojekyll go to the Pages branch. Review changes on GitHub first if another contributor has edited these files. The local launcher uses public/ and private/ on the original Mac. In a fresh clone you can preview the static app by opening docs/index.html or running `python3 -m http.server 8000 --bind 127.0.0.1 --directory docs`.

## Historical rebuild

Run `python3 -B history.py` to rebuild from private/history/standings.txt, private/history/games.txt and the two private/2026 source files. The script validates the inputs before replacing generated archive.json, owners.csv and the two public files. Reload the page afterward. Use private/history/aliases.csv with headers season,team,manager for exact season overrides. Match the original team spelling and use only league display labels. Keep existing stable_ids for profile links. Never put emails into the public manager mapping.

For another analyst use public/league-data.zip. Keep private/ local. Contact review sheets are outside the public files. Do not use the legacy --refresh option or snapshot.py for historical builds. An API refresh may replace the historical archive.

## Optional Yahoo API import
Stop sharing and back up private/archive.json and private/owners.csv before replacing the snapshot. The API requires separate Yahoo Fantasy approval. Use https://sports.yahoo.com/developer/access/ for the existing app if needed.


1. In the Yahoo developer app associated with the credentials, verify the saved redirect is exactly `https://localhost:8080/callback` with no trailing slash. Yahoo's own invalid redirect uri page means it rejected the request before the browser visited this listener. Check the app and its supported callback ports if that continues. Verify Fantasy Sports read permission and approval separately.

   Run `python3 -B yahoo.py --check-callback` to test port 8080 and TLS without Yahoo. Then run `python3 -B yahoo.py` for the import. The importer reads ~/Downloads/.env-fantasy.rtf, accepts CLIENT-SECRET or CLIENT_SECRET and automatically starts a temporary HTTPS listener on 127.0.0.1:8080. It checks /health before opening the browser, verifies the login state, waits up to five minutes and shuts down before token exchange. No need to paste URLs. If Yahoo rejects a request, stop the waiting script with Ctrl-C. Never share the full URL or credentials.

   TLS setup on macOS uses an existing trusted private/localhost.pem and private/localhost-key.pem pair if supplied. Otherwise it creates a 90-day localhost certificate, discards the dedicated signing key and asks before adding trust for its issuer in your user Keychain, scoped to SSL for localhost. Enter stops setup. Type TRUST only if you approve this change. Never bypass certificate warnings. To undo generated trust run `security remove-trusted-cert private/callback-root.pem` before removing any certificate files. To renew, remove trust, move all three PEM files aside and repeat setup. Do not distribute private/. The --check option only validates credential fields. The separate --oob option requires an app supporting Yahoo's out-of-band flow.
2. Review private/owners.csv, especially blank fields. Ask Wade for ambiguous owners by year and team. Use one consistent manager_id and display_name across aliases and unique names for different people. Keep team_key intact. Example mapping for two aliases of the same person would use m42 and Sam for both rows. IDs and names are case-sensitive. Only public nicknames belong in display_name. Use a text editor or a CSV editor that treats fields as text. Never execute spreadsheet formulas from team names.
3. Run `python3 -B build.py`. Unknown owners or duplicate managers in a season block publication. Open public/index.html. Check year coverage, missing games, playoff flags and final rankings against Yahoo. If Yahoo omits an old league, supply the missing season and league ID to the project owner for review. Inspect discrepancies under Data & exports. Correct any erroneous source records in private/archive.json before rebuilding and preserve corrections separately as the next import replaces that file.
4. Review Tailscale access to TCP 8787 on this Mac. Every permitted peer can download the full reviewed dataset. Run `python3 -B serve.py` to proxy the loopback server privately with Tailscale Serve. Share the printed URL with authorized members. Keep Terminal open and the Mac awake. Stop with Ctrl-C. No automated refresh, startup service, ACL edits or public tunnel. Stop before rebuilding.
5. Give other agents public/league-data.zip. GUIDE.md inside the ZIP describes the schema, scope, caveats and sample queries. No Yahoo login is needed to analyze the snapshot. Public names and teams are visible to recipients. Share only with intended recipients.

## Tests

Run `python3 -B build.py --demo` and `python3 -B -m unittest`. After rebuilding history run `node test_ui.js`, `node test_snapshot.js` and `node test_history.js` with Node 16.12 or newer. The JS tests execute the embedded application with stub controls.

## Trade captures

Save the Yahoo Transactions page with the Trades filter selected as a complete webpage under `private/history/`. Run `python3 -B import_trades.py YEAR private/history/FILENAME.html`, then `python3 -B history.py`. The importer validates the paired teams and stores player movements; a capture is marked incomplete until reviewed. Captures can contain account details and third-party files: keep the entire private directory private. Yahoo player NFL-team labels are what Yahoo displays now and may not match the historical season.
