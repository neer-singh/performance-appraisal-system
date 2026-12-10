FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY shared/Contracts/Contracts.csproj shared/Contracts/
COPY gateway/ApiGateway/ApiGateway.csproj gateway/ApiGateway/
RUN dotnet restore gateway/ApiGateway/ApiGateway.csproj
COPY shared/ shared/
COPY gateway/ApiGateway/ gateway/ApiGateway/
RUN dotnet publish gateway/ApiGateway/ApiGateway.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
RUN useradd -m -u 10001 appuser
USER appuser
COPY --from=build /app/publish .
EXPOSE 8080
ENV ASPNETCORE_URLS=http://+:8080
ENTRYPOINT ["dotnet", "ApiGateway.dll"]
