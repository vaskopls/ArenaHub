namespace ArenaHub.Api.Endpoints;

public record NewTournamentBody(string Name, string Game, string Format, int Max,
    string? Prize, string? Desc, string? Rules, bool Approval);
public record EditTournamentBody(string? Desc, string? Rules);
public record StatusBody(string Status);
public record ReportBody(string TournamentId, string UserId, string Reason);
public record EvidenceBody(string File, string? Img);
public record ChatBody(string Text);
public record NewMatchBody(string A, string B, string? Round);
public record MatchStatusBody(string Status, int ScoreA, int ScoreB);
public record CommentBody(string? Kind, string Text);
public record VoteBody(string Pick);
