FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY shared/Contracts/Contracts.csproj shared/Contracts/
COPY services/AppraisalService/AppraisalService.csproj services/AppraisalService/
RUN dotnet restore services/AppraisalService/AppraisalService.csproj
COPY shared/ shared/
COPY services/AppraisalService/ services/AppraisalService/
RUN dotnet publish services/AppraisalService/AppraisalService.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
RUN useradd -m -u 10001 appuser
USER appuser
COPY --from=build /app/publish .
EXPOSE 8080
ENV ASPNETCORE_URLS=http://+:8080
ENTRYPOINT ["dotnet", "AppraisalService.dll"]
