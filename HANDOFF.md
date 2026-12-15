# League analyst handoff

Use public/league-data.zip. Start with GUIDE.md, manifest.json and coverage.csv. Use careers for service and official records, aliases for original team names, and results for known scores. Retain current manager IDs when updating display names. Ask Wade about unconfirmed entries before combining them.

All 1,906 eligible regular matchups reconcile to Yahoo standings. Use season_records for combined W–L–T. The archive has 90 championship-bracket and 83 consolation matchups. The 2006 weekly panel showed playoff teams and byes only. Do not count repeated placement games twice. In private/history/games.txt each season can have games for regular scores and con_scores for additional verified consolation scores. Both store [week, team number A, team number B, score A, score B]. Preserve br and con for original bracket text. Rebuild with the historical importer described in README.md. Keep 2005 out of statistical records. The 2024 final was Gangsters 200.38 to Free W’s 108.62.

Never send the private folder to analysts. No sign-in is needed for the exported package. The standalone Yahoo API importer previously returned 403 and is independent of the saved source import.
