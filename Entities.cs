namespace ArenaHub.Data;

// Константи, за да не пишем "магически" низове из кода
public static class Roles
{
    public const string Organizer = "org";
    public const string Player = "player";
    public const string Admin = "admin";
    public const string Viewer = "viewer";
    public const string Commentator = "commentator";
}

public static class JoinStatus
{
    public const string Pending = "pending";
    public const string Approved = "approved";
    public const string Rejected = "rejected";
}

public static class ReportStatus
{
    public const string New = "new";
    public const string ActionTaken = "action";
    public const string Dismissed = "dismissed";
}

public static class EvidenceStatus
{
    public const string Requested = "requested";
    public const string Submitted = "submitted";
}

public static class Ids
{
    public static string New() => Guid.NewGuid().ToString("N")[..8];
}

public class User
{
    public string Id { get; set; } = Ids.New();
    public string Name { get; set; } = "";
    public string Role { get; set; } = Roles.Viewer;
    public bool Banned { get; set; }
}

// US01 + US02: турнир с правила и описание
public class Tournament
{
    public string Id { get; set; } = Ids.New();
    public string Name { get; set; } = "";
    public string Game { get; set; } = "";
    public string Format { get; set; } = "";
    public int MaxPlayers { get; set; }
    public string Prize { get; set; } = "";
    public string Description { get; set; } = "";
    public string Rules { get; set; } = "";
    public string OwnerId { get; set; } = "";
    public bool RequiresApproval { get; set; }
    public List<Participation> Players { get; set; } = new();

    public int ApprovedCount => Players.Count(p => p.Status == JoinStatus.Approved);
}

// US03: запис или заявка за участие
public class Participation
{
    public int Id { get; set; }
    public string TournamentId { get; set; } = "";
    public string UserId { get; set; } = "";
    public string Status { get; set; } = JoinStatus.Pending;
}

// US06: доклад от администратор към организатор
public class Report
{
    public string Id { get; set; } = Ids.New();
    public string TournamentId { get; set; } = "";
    public string UserId { get; set; } = "";
    public string ById { get; set; } = "";
    public string Reason { get; set; } = "";
    public string Status { get; set; } = ReportStatus.New;
}

// US04: доказателство при проверка
public class Evidence
{
    public string Id { get; set; } = Ids.New();
    public string TournamentId { get; set; } = "";
    public string UserId { get; set; } = "";
    public string Status { get; set; } = EvidenceStatus.Requested;
    public string? File { get; set; }
    public string? Image { get; set; }
}

// US08: съобщения в чата на стрийм
public class ChatMessage
{
    public int Id { get; set; }
    public string StreamId { get; set; } = "";
    public string UserId { get; set; } = "";
    public string Text { get; set; } = "";
}

public static class MatchStatus
{
    public const string Upcoming = "upcoming";
    public const string Live = "live";
    public const string Finished = "finished";
}

// Мач между двама участници в рамките на турнир
public class GameMatch
{
    public string Id { get; set; } = Ids.New();
    public string TournamentId { get; set; } = "";
    public string PlayerAId { get; set; } = "";
    public string PlayerBId { get; set; } = "";
    public string Round { get; set; } = "";
    public string Status { get; set; } = MatchStatus.Upcoming;
    public int ScoreA { get; set; }
    public int ScoreB { get; set; }
}

// US07: коментар на коментатор към мач на живо
public class MatchComment
{
    public int Id { get; set; }
    public string MatchId { get; set; } = "";
    public string UserId { get; set; } = "";
    public string Kind { get; set; } = "Коментар";
    public string Text { get; set; } = "";
}

// US09: прогноза на зрител преди мача ("a" или "b")
public class PollVote
{
    public int Id { get; set; }
    public string MatchId { get; set; } = "";
    public string UserId { get; set; } = "";
    public string Pick { get; set; } = "";
}
