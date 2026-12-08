namespace ArenaHub.Data;

public static class SeedData
{
    // Демо данни при първо стартиране
    public static void Fill(ArenaDbContext db)
    {
        if (db.Users.Any()) return;

        db.Users.AddRange(
            new User { Id = "u1", Name = "Иван", Role = Roles.Organizer },
            new User { Id = "u2", Name = "Петър", Role = Roles.Player },
            new User { Id = "u3", Name = "Мария", Role = Roles.Player },
            new User { Id = "u4", Name = "Ана", Role = Roles.Admin },
            new User { Id = "u5", Name = "Георги", Role = Roles.Viewer },
            new User { Id = "u6", Name = "Диана", Role = Roles.Commentator });

        db.Tournaments.Add(new Tournament
        {
            Id = "t1",
            Name = "Зимна купа CS2",
            Game = "CS2",
            Format = "Единични елиминации",
            MaxPlayers = 8,
            Prize = "500 лв.",
            Description = "Отворен турнир за любители. Игрите са в събота и неделя.",
            Rules = "1. Без чийтове и външен софтуер.\n2. Карти по вето.\n3. Закъснение над 10 мин. = служебна загуба.",
            OwnerId = "u1",
            RequiresApproval = true,
            Players =
            {
                new Participation { UserId = "u2", Status = JoinStatus.Approved },
                new Participation { UserId = "u3", Status = JoinStatus.Approved }
            }
        });

        db.Matches.AddRange(
            new GameMatch { Id = "m1", TournamentId = "t1", PlayerAId = "u2", PlayerBId = "u3", Round = "Група A – мач 1", Status = MatchStatus.Live, ScoreA = 7, ScoreB = 5 },
            new GameMatch { Id = "m2", TournamentId = "t1", PlayerAId = "u3", PlayerBId = "u2", Round = "Група A – мач 2" });
        db.MatchComments.Add(new MatchComment { MatchId = "m1", UserId = "u6", Kind = "Ключов момент", Text = "Петър печели пистолетния рунд и взема инициативата." });

        db.SaveChanges();
    }
}
