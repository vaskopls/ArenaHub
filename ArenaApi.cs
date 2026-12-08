using ArenaHub.Data;
using Microsoft.EntityFrameworkCore;

namespace ArenaHub.Api.Endpoints;

public static class ArenaApi
{
    public static void MapArenaApi(this WebApplication app)
    {
        var api = app.MapGroup("/api");

        // Всички данни, нужни на екраните (формата съвпада с тази, която очаква app.js)
        api.MapGet("/state", async (ArenaDbContext db) =>
        {
            var tournaments = await db.Tournaments.Include(t => t.Players).AsNoTracking().ToListAsync();
            var messages = await db.ChatMessages.OrderBy(m => m.Id).ToListAsync();

            return Results.Ok(new
            {
                users = await db.Users.Select(u => new { id = u.Id, name = u.Name, role = u.Role, banned = u.Banned }).ToListAsync(),
                t = tournaments.Select(t => new
                {
                    id = t.Id, name = t.Name, game = t.Game, format = t.Format, max = t.MaxPlayers,
                    prize = t.Prize, desc = t.Description, rules = t.Rules, owner = t.OwnerId,
                    approval = t.RequiresApproval,
                    players = t.Players.Select(p => new { uid = p.UserId, st = p.Status })
                }),
                reports = await db.Reports.Select(r => new
                    { id = r.Id, tid = r.TournamentId, uid = r.UserId, by = r.ById, reason = r.Reason, st = r.Status }).ToListAsync(),
                ev = await db.Evidence.Select(e => new
                    { id = e.Id, tid = e.TournamentId, uid = e.UserId, st = e.Status, file = e.File, img = e.Image }).ToListAsync(),
                chat = messages.GroupBy(m => m.StreamId)
                    .ToDictionary(g => g.Key, g => g.Select(m => new { u = m.UserId, m = m.Text })),
                matches = await db.Matches.Select(x => new
                    { id = x.Id, tid = x.TournamentId, a = x.PlayerAId, b = x.PlayerBId, round = x.Round, st = x.Status, sa = x.ScoreA, sb = x.ScoreB }).ToListAsync(),
                comments = await db.MatchComments.OrderBy(c => c.Id).Select(c => new
                    { mid = c.MatchId, uid = c.UserId, kind = c.Kind, text = c.Text }).ToListAsync(),
                votes = await db.PollVotes.Select(v => new { mid = v.MatchId, uid = v.UserId, pick = v.Pick }).ToListAsync()
            });
        });

        // US01 + US02: създаване на турнир (само организатор)
        api.MapPost("/tournaments", async (HttpContext http, ArenaDbContext db, NewTournamentBody body) =>
        {
            var user = await GetCaller(http, db);
            if (user?.Role != Roles.Organizer)
                return Fail("Само организатор може да създава турнири.");
            if (string.IsNullOrWhiteSpace(body.Name) || body.Max < 2)
                return Fail("Въведи име и поне 2 участници.");

            var tournament = new Tournament
            {
                Name = body.Name.Trim(), Game = body.Game, Format = body.Format, MaxPlayers = body.Max,
                Prize = body.Prize ?? "", Description = body.Desc ?? "", Rules = body.Rules ?? "",
                OwnerId = user.Id, RequiresApproval = body.Approval
            };
            db.Tournaments.Add(tournament);
            await db.SaveChangesAsync();
            return Results.Ok(new { id = tournament.Id });
        });

        // US02: промяна на описание и правила (само собственикът)
        api.MapPut("/tournaments/{id}", async (string id, HttpContext http, ArenaDbContext db, EditTournamentBody body) =>
        {
            var (user, tournament) = await Load(http, db, id);
            if (tournament is null || user?.Id != tournament.OwnerId)
                return Fail("Само организаторът на турнира може да го редактира.");

            tournament.Description = body.Desc ?? "";
            tournament.Rules = body.Rules ?? "";
            await db.SaveChangesAsync();
            return Results.Ok();
        });

        // US03: записване или заявка
        api.MapPost("/tournaments/{id}/join", async (string id, HttpContext http, ArenaDbContext db) =>
        {
            var (user, tournament) = await Load(http, db, id);
            if (user is null || tournament is null) return Fail("Не е намерен потребител или турнир.");
            if (user.Banned) return Fail("Профилът ти е блокиран от администратор.");
            if (user.Role != Roles.Player) return Fail("Само участници могат да се записват.");
            if (tournament.Players.Any(p => p.UserId == user.Id)) return Fail("Вече си записан.");
            if (!tournament.RequiresApproval && tournament.ApprovedCount >= tournament.MaxPlayers)
                return Fail("Турнирът е пълен.");

            tournament.Players.Add(new Participation
            {
                UserId = user.Id,
                Status = tournament.RequiresApproval ? JoinStatus.Pending : JoinStatus.Approved
            });
            await db.SaveChangesAsync();
            return Results.Ok();
        });

        api.MapDelete("/tournaments/{id}/join", async (string id, HttpContext http, ArenaDbContext db) =>
        {
            var (user, tournament) = await Load(http, db, id);
            if (user is null || tournament is null) return Fail("Не е намерен потребител или турнир.");

            tournament.Players.RemoveAll(p => p.UserId == user.Id);
            await db.SaveChangesAsync();
            return Results.Ok();
        });

        // US03: организаторът одобрява или отказва заявка
        api.MapPost("/tournaments/{id}/players/{userId}/status",
            async (string id, string userId, HttpContext http, ArenaDbContext db, StatusBody body) =>
        {
            var (user, tournament) = await Load(http, db, id);
            if (tournament is null || user?.Id != tournament.OwnerId)
                return Fail("Само организаторът може да одобрява заявки.");

            var player = tournament.Players.FirstOrDefault(p => p.UserId == userId);
            if (player is null) return Fail("Участникът не е намерен.");
            if (body.Status == JoinStatus.Approved && tournament.ApprovedCount >= tournament.MaxPlayers)
                return Fail("Няма свободни места.");

            player.Status = body.Status;
            await db.SaveChangesAsync();
            return Results.Ok();
        });

        // US04: организаторът иска доказателство от играч
        api.MapPost("/tournaments/{id}/evidence-requests/{userId}",
            async (string id, string userId, HttpContext http, ArenaDbContext db) =>
        {
            var (user, tournament) = await Load(http, db, id);
            if (tournament is null || user?.Id != tournament.OwnerId)
                return Fail("Само организаторът може да иска проверка.");

            db.Evidence.Add(new Evidence { TournamentId = id, UserId = userId });
            await db.SaveChangesAsync();
            return Results.Ok();
        });

        // US04: играчът изпраща доказателство
        api.MapPost("/evidence/{id}/submit", async (string id, HttpContext http, ArenaDbContext db, EvidenceBody body) =>
        {
            var user = await GetCaller(http, db);
            var evidence = await db.Evidence.FindAsync(id);
            if (evidence is null || user?.Id != evidence.UserId || evidence.Status != EvidenceStatus.Requested)
                return Fail("Няма активна заявка за доказателство.");

            evidence.Status = EvidenceStatus.Submitted;
            evidence.File = body.File;
            evidence.Image = body.Img;
            await db.SaveChangesAsync();
            return Results.Ok();
        });

        // US05: администраторът премахва доказателство
        api.MapDelete("/evidence/{id}", async (string id, HttpContext http, ArenaDbContext db) =>
        {
            if ((await GetCaller(http, db))?.Role != Roles.Admin) return Fail("Нужни са права на администратор.");

            var evidence = await db.Evidence.FindAsync(id);
            if (evidence is not null) db.Evidence.Remove(evidence);
            await db.SaveChangesAsync();
            return Results.Ok();
        });

        // US05: блокиране и отблокиране на профил
        api.MapPost("/users/{id}/ban", async (string id, HttpContext http, ArenaDbContext db) =>
        {
            if ((await GetCaller(http, db))?.Role != Roles.Admin) return Fail("Нужни са права на администратор.");

            var target = await db.Users.FindAsync(id);
            if (target is null || target.Role == Roles.Admin) return Fail("Този профил не може да се блокира.");

            target.Banned = !target.Banned;
            await db.SaveChangesAsync();
            return Results.Ok();
        });

        // US05: изчистване на описание и правила
        api.MapPost("/tournaments/{id}/clear", async (string id, HttpContext http, ArenaDbContext db) =>
        {
            if ((await GetCaller(http, db))?.Role != Roles.Admin) return Fail("Нужни са права на администратор.");

            var tournament = await db.Tournaments.FindAsync(id);
            if (tournament is null) return Fail("Турнирът не е намерен.");

            tournament.Description = "";
            tournament.Rules = "";
            await db.SaveChangesAsync();
            return Results.Ok();
        });

        // US06: доклад от администратор
        api.MapPost("/reports", async (HttpContext http, ArenaDbContext db, ReportBody body) =>
        {
            var user = await GetCaller(http, db);
            if (user?.Role != Roles.Admin) return Fail("Само администратор може да докладва играчи.");
            if (string.IsNullOrWhiteSpace(body.Reason)) return Fail("Опиши причината.");

            db.Reports.Add(new Report
            {
                TournamentId = body.TournamentId, UserId = body.UserId,
                ById = user.Id, Reason = body.Reason.Trim()
            });
            await db.SaveChangesAsync();
            return Results.Ok();
        });

        // US06: организаторът отбелязва какво е направил по доклада
        api.MapPost("/reports/{id}/status", async (string id, HttpContext http, ArenaDbContext db, StatusBody body) =>
        {
            var user = await GetCaller(http, db);
            var report = await db.Reports.FindAsync(id);
            var tournament = report is null ? null : await db.Tournaments.FindAsync(report.TournamentId);
            if (tournament is null || user?.Id != tournament.OwnerId)
                return Fail("Само организаторът на турнира може да обработва доклада.");

            report!.Status = body.Status;
            await db.SaveChangesAsync();
            return Results.Ok();
        });

        // US08: чат към стрийм
        api.MapPost("/streams/{streamId}/chat", async (string streamId, HttpContext http, ArenaDbContext db, ChatBody body) =>
        {
            var user = await GetCaller(http, db);
            if (user is null) return Fail("Непознат потребител.");
            if (user.Banned) return Fail("Блокиран профил не може да пише в чата.");
            if (string.IsNullOrWhiteSpace(body.Text)) return Fail("Съобщението е празно.");

            db.ChatMessages.Add(new ChatMessage { StreamId = streamId, UserId = user.Id, Text = body.Text.Trim() });
            await db.SaveChangesAsync();
            return Results.Ok();
        });

        // US07: организаторът добавя мач между двама одобрени участници
        api.MapPost("/tournaments/{id}/matches", async (string id, HttpContext http, ArenaDbContext db, NewMatchBody body) =>
        {
            var (user, tournament) = await Load(http, db, id);
            if (tournament is null || user?.Id != tournament.OwnerId)
                return Fail("Само организаторът може да добавя мачове.");

            bool IsApproved(string userId) =>
                tournament.Players.Any(p => p.UserId == userId && p.Status == JoinStatus.Approved);
            if (body.A == body.B || !IsApproved(body.A) || !IsApproved(body.B))
                return Fail("Избери двама различни одобрени участници.");

            db.Matches.Add(new GameMatch
            {
                TournamentId = id, PlayerAId = body.A, PlayerBId = body.B,
                Round = string.IsNullOrWhiteSpace(body.Round) ? "Мач" : body.Round.Trim()
            });
            await db.SaveChangesAsync();
            return Results.Ok();
        });

        // Статусът на мача върви само напред: предстои → на живо → приключил
        api.MapPost("/matches/{id}/status", async (string id, HttpContext http, ArenaDbContext db, MatchStatusBody body) =>
        {
            var user = await GetCaller(http, db);
            var match = await db.Matches.FindAsync(id);
            var tournament = match is null ? null : await db.Tournaments.FindAsync(match.TournamentId);
            if (match is null || tournament is null || user?.Id != tournament.OwnerId)
                return Fail("Само организаторът на турнира може да сменя статуса.");

            bool allowed = (match.Status == MatchStatus.Upcoming && body.Status == MatchStatus.Live)
                        || (match.Status == MatchStatus.Live && body.Status == MatchStatus.Finished);
            if (!allowed) return Fail("Невалидна промяна на статуса.");

            match.Status = body.Status;
            if (body.Status == MatchStatus.Finished)
            {
                match.ScoreA = body.ScoreA;
                match.ScoreB = body.ScoreB;
            }
            await db.SaveChangesAsync();
            return Results.Ok();
        });

        // US07: коментаторът публикува коментар към мач на живо
        api.MapPost("/matches/{id}/comments", async (string id, HttpContext http, ArenaDbContext db, CommentBody body) =>
        {
            var user = await GetCaller(http, db);
            if (user?.Role != Roles.Commentator) return Fail("Само коментатори могат да коментират мачове.");
            if (user.Banned) return Fail("Профилът ти е блокиран от администратор.");

            var match = await db.Matches.FindAsync(id);
            if (match is null || match.Status != MatchStatus.Live) return Fail("Мачът не е на живо.");
            if (string.IsNullOrWhiteSpace(body.Text) || body.Text.Length > 280) return Fail("Коментарът трябва да е до 280 знака.");

            db.MatchComments.Add(new MatchComment
            {
                MatchId = id, UserId = user.Id, Text = body.Text.Trim(),
                Kind = string.IsNullOrWhiteSpace(body.Kind) ? "Коментар" : body.Kind.Trim()[..Math.Min(body.Kind.Trim().Length, 30)]
            });
            await db.SaveChangesAsync();
            return Results.Ok();
        });

        // US09: зрителят прогнозира победителя преди мача (един глас на мач)
        api.MapPost("/matches/{id}/vote", async (string id, HttpContext http, ArenaDbContext db, VoteBody body) =>
        {
            var user = await GetCaller(http, db);
            if (user?.Role != Roles.Viewer) return Fail("Само зрители могат да участват в анкетите.");
            if (user.Banned) return Fail("Профилът ти е блокиран от администратор.");
            if (body.Pick != "a" && body.Pick != "b") return Fail("Невалиден избор.");

            var match = await db.Matches.FindAsync(id);
            if (match is null || match.Status != MatchStatus.Upcoming) return Fail("Анкетата е затворена, мачът вече е започнал.");
            if (await db.PollVotes.AnyAsync(v => v.MatchId == id && v.UserId == user.Id)) return Fail("Вече си гласувал за този мач.");

            db.PollVotes.Add(new PollVote { MatchId = id, UserId = user.Id, Pick = body.Pick });
            await db.SaveChangesAsync();
            return Results.Ok();
        });
    }

    // Демо идентификация: сайтът праща id на избрания потребител в заглавие.
    // За истински сайт тук трябва да има вход с парола (ASP.NET Identity).
    private static async Task<User?> GetCaller(HttpContext http, ArenaDbContext db)
    {
        string userId = http.Request.Headers["X-User-Id"].ToString();
        return string.IsNullOrEmpty(userId) ? null : await db.Users.FindAsync(userId);
    }

    private static async Task<(User? User, Tournament? Tournament)> Load(HttpContext http, ArenaDbContext db, string tournamentId)
    {
        var user = await GetCaller(http, db);
        var tournament = await db.Tournaments.Include(t => t.Players).FirstOrDefaultAsync(t => t.Id == tournamentId);
        return (user, tournament);
    }

    private static IResult Fail(string message) => Results.BadRequest(new { error = message });
}
