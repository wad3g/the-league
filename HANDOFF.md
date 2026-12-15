# League analyst handoff

Use public/league-data.zip. Start with GUIDE.md, manifest.json and coverage.csv. Use careers for service and official records, aliases for original team names, and results for known scores. Retain current manager IDs when updating display names. Ask Wade about unconfirmed entries before combining them.

Use coverage.csv to identify the missing regular matchups. Gangsters and Yean Hurrd already have complete regular schedules. Include their games only once when adding other teams. Use the original Yahoo schedules. In private/history/games.txt each season has an optional games array of [week, team number A, team number B, score A, score B] plus br and con for bracket text. Preserve existing brackets. The historical importer reconciles complete regular schedules to standings and rejects conflicting scores or duplicate team-weeks. Rebuild and test as described in README.md. Keep 2005 out of scoring records. The 2024 final was Gangsters 200.38 to Free W’s 108.62.

Never send the private folder to analysts. No sign-in is needed for the exported package. The standalone Yahoo API importer previously returned 403 and is independent of the saved source import.
