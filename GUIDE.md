# The League • Historical H2H export

The historical package uses schema version 5. Check manifest.json for the snapshot date, sample flag, source, row counts, coverage, warnings and SHA-256 hashes. A sample package uses fictional data and lacks historical standings.

## How to count

- Yahoo standings cover 2004–2026. The 2026 regular season is complete. Playoff berths count and final places remain open.
- The 2003 Outkast Allstarz title was supplied by the league owner. It adds one championship, without an extra season, playoff trip or game.
- The 18-team 2005 season counts toward service, playoff trips and final placements. It is excluded from W–L–T, points, game logs and single-season statistical records. Retain the source standings for historical display.
- Use careers or record_standings for official regular-season totals. Win rate is (wins + 0.5 × ties) / games. Playoff rate is trips / seasons played. Both are fractions. Raw scores have no adjustment for changes in scoring rules.
- Game-by-game coverage is partial. Check coverage.csv before interpreting single-game records, streaks and opponent records. Only 2004 and 2026 have complete regular schedules in this snapshot. The championship bracket includes placement games. The separate consolation bracket has partial coverage. A missing matchup is unknown. Do not fill gaps with losses, zero scores or inferred opponents.

## Tables and keys

Open league.sqlite read-only or use the matching UTF-8 CSVs. The JSON contains metadata, base tables, aliases, champions and careers. SQLite and CSV also include the derived record_standings, results and rivals. The SQL definitions are in schema.sql.

| Relation | Grain and use |
| --- | --- |
| seasons | One row per imported year with league name and finished flag. |
| managers | One display label per manager_id. Use IDs for joins. |
| teams | One team_id per season and manager_id. Original team spelling, final finish and playoffs flag. |
| standings | One source row per team_id with regular wins, losses, ties, points for and against, moves when available and alias_status. |
| aliases | Every team name by year and manager. An owner confirmation or Yahoo profile match identifies a link. Same team label indicates a name-based grouping. Unconfirmed entries are separate pending review. |
| record_standings | Teams joined to eligible historical standings. Includes regular totals for years whose weekly scores are missing. |
| champions | Final first places plus titles_only. Count each row once. |
| titles_only | Owner-supplied championship without season statistics. |
| careers | One row per manager. Seasons and record_seasons have different eligibility. Ineligible statistical totals are null. |
| games | One row per imported matchup. team_a, team_b and winner are team IDs. Null winner means tie. Phases are Regular, Playoffs and Consolation. |
| results | Two rows per matchup, one per team with opponent_id, result and points. |
| rivals | Directed manager/opponent pairs by phase. Reverse pairs describe the same games. |

## Example queries

~~~sql
SELECT manager, seasons, titles, second_places, third_places,
       playoff_trips, round(100*playoff_rate,1) AS playoff_pct,
       wins, losses, ties, round(100*win_rate,1) AS win_pct
FROM careers ORDER BY titles DESC, wins DESC;

SELECT a.manager, b.manager AS opponent, r.phase, r.games, r.wins, r.losses, r.ties
FROM rivals r JOIN managers a USING(manager_id)
JOIN managers b ON b.manager_id=r.opponent
WHERE a.manager='Gangsters' ORDER BY games DESC;

SELECT season, team FROM aliases WHERE alias_status='unconfirmed' ORDER BY season, team;
~~~

The export contains league display names and historical team names. Keep it within the intended audience. No account credentials, email list or Yahoo profile links are required for analysis.
