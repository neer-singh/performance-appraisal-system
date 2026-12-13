using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;

namespace ApiGateway.Security;

public sealed class CloudflareJwksConfigurationRetriever(string issuer)
    : IConfigurationRetriever<OpenIdConnectConfiguration>
{
    public async Task<OpenIdConnectConfiguration> GetConfigurationAsync(
        string address,
        IDocumentRetriever retriever,
        CancellationToken cancel)
    {
        string document = await retriever.GetDocumentAsync(address, cancel);
        JsonWebKeySet keySet = new(document);
        var configuration = new OpenIdConnectConfiguration { Issuer = issuer };

        foreach (SecurityKey key in keySet.GetSigningKeys())
        {
            configuration.SigningKeys.Add(key);
        }

        if (configuration.SigningKeys.Count == 0)
        {
            throw new InvalidOperationException("Cloudflare Access returned no signing keys.");
        }

        return configuration;
    }
}
