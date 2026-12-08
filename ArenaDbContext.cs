using Microsoft.EntityFrameworkCore;

namespace ArenaHub.Data;

public class ArenaDbContext : DbContext
{
    public ArenaDbContext(DbContextOptions<ArenaDbContext> options) : base(options) { }

    public DbSet<User> Users => Set<User>();
    public DbSet<Tournament> Tournaments => Set<Tournament>();
    public DbSet<Participation> Participations => Set<Participation>();
    public DbSet<Report> Reports => Set<Report>();
    public DbSet<Evidence> Evidence => Set<Evidence>();
    public DbSet<ChatMessage> ChatMessages => Set<ChatMessage>();
    public DbSet<GameMatch> Matches => Set<GameMatch>();
    public DbSet<MatchComment> MatchComments => Set<MatchComment>();
    public DbSet<PollVote> PollVotes => Set<PollVote>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // Един зрител може да гласува само веднъж за даден мач
        modelBuilder.Entity<PollVote>().HasIndex(v => new { v.MatchId, v.UserId }).IsUnique();
    }
}
