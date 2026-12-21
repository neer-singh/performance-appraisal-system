namespace AppraisalService.Contracts;

public record DeleteRecordRequest(string? Kind, Guid ItemId, string? Reason);

public record TrashItemDto(Guid Id, string Label);

public record DeletedRecordDto(Guid Id, string Label, string By, string Reason, DateTime DeletedAtUtc);
