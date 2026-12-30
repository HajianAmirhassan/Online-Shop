using Microsoft.EntityFrameworkCore;

namespace Shop.Infrastructure.Persistence;

internal static class DbLocks
{
    /// <summary>Exclusive named lock until the current transaction ends; a transaction must be open.</summary>
    public static Task LockAsync(this ShopDbContext db, string resource, CancellationToken ct) =>
        db.Database.ExecuteSqlInterpolatedAsync(
            $"""
             DECLARE @result int;
             EXEC @result = sp_getapplock @Resource = {resource}, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
             IF @result < 0 THROW 50001, 'Could not acquire the lock.', 1;
             """,
            ct);
}
