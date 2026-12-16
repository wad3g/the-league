# The League • Historical H2H export

The historical package uses schema version 8. Check manifest.json for the snapshot date, sample flag, source, row counts, coverage, warnings and SHA-256 hashes. A sample package uses fictional data and lacks historical standings.

## How to count

- Yahoo standings cover 2004–2026. The 2026 regular season is complete. Playoff berths count and final places remain open.
- The 2003 Outkast Allstarz title was supplied by the league owner. It adds one championship, without an extra season, playoff trip or game.
- The 18-team 2005 season counts toward service, playoff trips and final placements. It is excluded from W–L–T, points, game logs and single-season statistical records. Retain the source standings for historical display.
- careers.toilet_bowl_finishes counts the bottom four in each completed season by final place, including 2005. Unfinished seasons and title-only years contribute zero. This count does not require consolation scores.
- Use careers or record_standings for official regular-season totals. Win rate is (wins + 0.5 × ties) / games. Playoff rate is trips / seasons played. Both are fractions. Raw scores have no adjustment for changes in scoring rules.
- All 1,906 eligible regular matchups reconcile to standings across 22 seasons. The 90 playoff games include placement rounds. The 83 separate consolation games cover 2004 and 2007–2025. The 2006 panel showed only playoff teams and byes. No separate results were verified. Check coverage.csv by season.
- Use season_records for regular, playoff and overall W–L–T. Overall includes every championship-bracket game, excluding byes and consolation. Scoring, seeding and estimates use regular seasons. Gangsters went 12–3 and 2–0 in 2024 for 14–3 overall.
- Rivalries rank by games played, then smallest win–loss gap, smallest absolute point differential and manager name. The game-type filter determines which rounds count.

## Single-game audit

The current Yahoo Head-to-Head and Team Points pages report records since 2011. The archive also includes earlier games and omits 2005. Yahoo lists a 104.68-point win by Yean Hurrd in 2020 and a 0.04-point win by Free W’s in 2015. Both were checked on both team schedules. The 2008 Outkast Allstarz win over Yean Hurrd was 143.58 to 31.94. The 2006 consolation bracket remains unverified.

## Tables and keys

Open league.sqlite read-only or use the matching UTF-8 CSVs. The JSON contains metadata, base tables, aliases, champions and careers. SQLite and CSV also include the derived record_standings, results and rivals. The SQL definitions are in schema.sql.

| Relation | Grain and use |
| --- | --- |
| seasons | One row per imported year with league name and finished flag. |
| managers | One display label per manager_id. Use IDs for joins. |
| teams | One team_id per season and manager_id. Original team spelling, final finish and playoffs flag. |
| standings | One source row per team_id with regular wins, losses, ties, points for and against, moves when available and alias_status. |
| aliases | Every team name by year and manager. An owner confirmation or Yahoo profile match identifies a link. Same team label indicates a name-based grouping. Unconfirmed entries are separate pending review. |
| record_standings | Teams joined to eligible historical standings. Excludes 2005. |
| season_records | Eligible team seasons with regular and playoff splits. Unprefixed wins, losses and ties combine both. |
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

## Dashboard calculations

Team profiles group exact historical team names by manager ID and list the seasons for each spelling. Alias evidence stays in the private export. The dashboard sorts seeds by regular win rate and points for. Championship games pair first and second, placement games pair third and fourth or fifth and sixth. Only elimination games and finals count on the title path. Playoff runs require consecutive years. Droughts count seasons played, excluding open seasons for title droughts.

The scoring index averages each eligible season's points per game divided by that year's league average. A value of 1.000 means league average. Expected wins use games / (1 + (PA / PF)^2.37). Regular wins plus half of ties less this estimate give the displayed luck statistic. League parity uses the population standard deviation of win rates. The rating weights excess titles at 40%, excess playoff trips at 30% and win rate above 0.500 at 30%. Expected titles sum 1 / teams and expected trips sum spots / teams over years played. Missing move counts stay blank.

The Ratings page uses regular-season weekly scores. All-play win % compares each score with every other score that week (ties count half). Schedule luck is wins (ties half) minus summed weekly all-play shares; it sums to zero across the league. Skill rescales 60% all-play win %, 20% title-path playoff win % (plus two wins and two losses) and 20% titles above expected, each as a z-score across managers with 5+ record seasons, to 50 + 10 × z. Results rescales the rating above the same way. Overall averages Skill and Results.

Boom weeks score at least 25% above that week's league average and bust weeks at least 25% below it (regular season, 2005 excluded). The luck vs. skill scatter plots all-play win % against actual win %; distance above the diagonal is schedule luck. The career arc plots each season's points per game divided by the league average (1.0× is average). Trade impact compares a team's all-play win % in regular-season weeks before and after the trade week in the same season; week 1 starts the Tuesday after Labor Day, the trade week is left out, each side needs two or more weeks, vetoed trades are skipped, and one team's trades in the same week count once. It shows how a team scored afterward, not that the trade caused it.

## Imported trades

`trades` contains one row per player moved, with giving and receiving team IDs and completed or vetoed status. `trade_coverage` marks captured years and whether their completeness is verified; missing years do not imply zero trades. Player team and position labels are Yahoo's displayed labels and may reflect later NFL teams. Counts include completed trades only and are limited to captured years.
