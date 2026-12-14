using System.Security.Cryptography;
using System.Text;

using Microsoft.EntityFrameworkCore;

using OrgService.Contracts;
using OrgService.Data;
using OrgService.Domain;

namespace OrgService.Services;

/// <summary>
/// Manages persistent rotating refresh-token sessions, idle/absolute timeouts,
/// replay reuse detection, and server-side revocation in org_db.
/// </summary>
public sealed class AuthSessionService(OrgDbContext db)
{
    public async Task<IssuedAuthSessionDto> IssueAsync(IssueAuthSessionRequest request, CancellationToken ct)
    {
        DateTime now = DateTime.UtcNow;
        int idleMinutes = Math.Clamp(request.IdleTimeoutMinutes, 1, 240);
        int absoluteHours = Math.Clamp(request.AbsoluteTimeoutHours, 1, 72);
        string rawToken = GenerateRefreshToken();
        string hash = HashRefreshToken(rawToken);
        string email = AccessRequestService.NormalizeEmail(request.Email);

        var session = new AuthSession
        {
            Id = Guid.NewGuid(),
            FamilyId = Guid.NewGuid(),
            UserId = request.UserId,
            Email = email,
            FullName = request.FullName.Trim(),
            Role = request.Role.Trim(),
            RefreshTokenHash = hash,
            IssuedAtUtc = now,
            LastActivityUtc = now,
            IdleExpiresAtUtc = now.AddMinutes(idleMinutes),
            AbsoluteExpiresAtUtc = now.AddHours(absoluteHours)
        };
        if (session.IdleExpiresAtUtc > session.AbsoluteExpiresAtUtc)
        {
            session.IdleExpiresAtUtc = session.AbsoluteExpiresAtUtc;
        }

        db.AuthSessions.Add(session);
        await db.SaveChangesAsync(ct);

        return new IssuedAuthSessionDto(
            session.Id,
            session.UserId,
            session.Email,
            session.FullName,
            session.Role,
            rawToken,
            session.IssuedAtUtc,
            session.IdleExpiresAtUtc,
            session.AbsoluteExpiresAtUtc);
    }

    public async Task<(bool Ok, string? Error, IssuedAuthSessionDto? Session)> RotateAsync(
        RotateAuthSessionRequest request,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.RefreshToken))
        {
            return (false, "Refresh token is required.", null);
        }

        string presentedHash = HashRefreshToken(request.RefreshToken.Trim());
        AuthSession? existing = await db.AuthSessions.FirstOrDefaultAsync(
            s => s.RefreshTokenHash == presentedHash,
            ct);
        if (existing is null)
        {
            return (false, "Invalid refresh session.", null);
        }

        DateTime now = DateTime.UtcNow;
        if (existing.RevokedAtUtc.HasValue || existing.ReplacedByHash is not null)
        {
            // OAuth 2.1 replay protection: revoke all sessions sharing the same token family.
            List<AuthSession> familySessions = await db.AuthSessions
                .Where(s => s.FamilyId == existing.FamilyId && s.RevokedAtUtc == null)
                .ToListAsync(ct);
            foreach (AuthSession member in familySessions)
            {
                member.RevokedAtUtc = now;
                member.RevocationReason = "RefreshTokenReplay";
            }

            if (familySessions.Count > 0)
            {
                await db.SaveChangesAsync(ct);
            }

            return (false, "Refresh token reuse detected; session family revoked.", null);
        }

        if (now >= existing.IdleExpiresAtUtc || now >= existing.AbsoluteExpiresAtUtc)
        {
            existing.RevokedAtUtc = now;
            existing.RevocationReason = "SessionTimedOut";
            await db.SaveChangesAsync(ct);
            return (false, "Session expired due to timeout.", null);
        }

        // Sync live employee status/role (or promote newly approved Pending users cleanly).
        Guid effectiveUserId = existing.UserId;
        string effectiveName = existing.FullName;
        string effectiveRole = existing.Role;

        if (existing.UserId != Guid.Empty)
        {
            Employee? activeEmp = await db.Employees.FirstOrDefaultAsync(e => e.Id == existing.UserId, ct);
            if (activeEmp is null || !activeEmp.IsActive)
            {
                existing.RevokedAtUtc = now;
                existing.RevocationReason = "AccountDeactivated";
                await db.SaveChangesAsync(ct);
                return (false, "User account is no longer active.", null);
            }

            effectiveName = activeEmp.FullName;
            effectiveRole = activeEmp.Role;
        }
        else if (!string.IsNullOrWhiteSpace(existing.Email))
        {
            Employee? approvedEmp = await db.Employees.FirstOrDefaultAsync(
                e => e.IsActive && e.Email.ToLower() == existing.Email,
                ct);
            if (approvedEmp is not null)
            {
                effectiveUserId = approvedEmp.Id;
                effectiveName = approvedEmp.FullName;
                effectiveRole = approvedEmp.Role;
            }
        }

        int idleMinutes = Math.Clamp(request.IdleTimeoutMinutes, 1, 240);
        string nextRaw = GenerateRefreshToken();
        string nextHash = HashRefreshToken(nextRaw);
        DateTime nextIdle = now.AddMinutes(idleMinutes);
        if (nextIdle > existing.AbsoluteExpiresAtUtc)
        {
            nextIdle = existing.AbsoluteExpiresAtUtc;
        }

        existing.RevokedAtUtc = now;
        existing.RevocationReason = "Rotated";
        existing.ReplacedByHash = nextHash;

        var replacement = new AuthSession
        {
            Id = Guid.NewGuid(),
            FamilyId = existing.FamilyId,
            UserId = effectiveUserId,
            Email = existing.Email,
            FullName = effectiveName,
            Role = effectiveRole,
            RefreshTokenHash = nextHash,
            IssuedAtUtc = existing.IssuedAtUtc,
            LastActivityUtc = now,
            IdleExpiresAtUtc = nextIdle,
            AbsoluteExpiresAtUtc = existing.AbsoluteExpiresAtUtc
        };
        db.AuthSessions.Add(replacement);
        await db.SaveChangesAsync(ct);

        return (true, null, new IssuedAuthSessionDto(
            replacement.Id,
            replacement.UserId,
            replacement.Email,
            replacement.FullName,
            replacement.Role,
            nextRaw,
            replacement.IssuedAtUtc,
            replacement.IdleExpiresAtUtc,
            replacement.AbsoluteExpiresAtUtc));
    }

    public async Task<RevokedSessionsDto> RevokeAsync(RevokeAuthSessionRequest request, CancellationToken ct)
    {
        DateTime now = DateTime.UtcNow;
        string reason = string.IsNullOrWhiteSpace(request.Reason) ? "UserLogout" : request.Reason.Trim();
        var targets = new List<AuthSession>();

        if (request.RevokeAllForUser)
        {
            string? normEmail = string.IsNullOrWhiteSpace(request.Email)
                ? null
                : AccessRequestService.NormalizeEmail(request.Email);
            targets = await db.AuthSessions
                .Where(s => s.RevokedAtUtc == null &&
                            ((request.UserId.HasValue && request.UserId.Value != Guid.Empty && s.UserId == request.UserId.Value) ||
                             (normEmail != null && s.Email == normEmail)))
                .ToListAsync(ct);
        }
        else
        {
            Guid? familyId = null;
            if (request.SessionId.HasValue)
            {
                AuthSession? byId = await db.AuthSessions.FirstOrDefaultAsync(s => s.Id == request.SessionId.Value, ct);
                if (byId is not null)
                {
                    familyId = byId.FamilyId;
                }
            }

            if (familyId is null && !string.IsNullOrWhiteSpace(request.RefreshToken))
            {
                string hash = HashRefreshToken(request.RefreshToken.Trim());
                AuthSession? byHash = await db.AuthSessions.FirstOrDefaultAsync(s => s.RefreshTokenHash == hash, ct);
                if (byHash is not null)
                {
                    familyId = byHash.FamilyId;
                }
            }

            if (familyId.HasValue)
            {
                targets = await db.AuthSessions
                    .Where(s => s.FamilyId == familyId.Value && s.RevokedAtUtc == null)
                    .ToListAsync(ct);
            }
        }

        foreach (AuthSession s in targets)
        {
            s.RevokedAtUtc = now;
            s.RevocationReason = reason;
        }

        if (targets.Count > 0)
        {
            await db.SaveChangesAsync(ct);
        }

        return new RevokedSessionsDto([.. targets.Select(s => s.Id)]);
    }

    public async Task<bool> IsSessionActiveAsync(Guid sessionId, CancellationToken ct)
    {
        DateTime now = DateTime.UtcNow;
        AuthSession? session = await db.AuthSessions.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == sessionId, ct);
        return session is not null &&
               !session.RevokedAtUtc.HasValue &&
               now < session.IdleExpiresAtUtc &&
               now < session.AbsoluteExpiresAtUtc &&
               !await db.Employees.AnyAsync(e => e.Id == session.UserId && !e.IsActive, ct);
    }

    public static string GenerateRefreshToken() =>
        Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');

    public static string HashRefreshToken(string rawToken) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(rawToken)));
}
