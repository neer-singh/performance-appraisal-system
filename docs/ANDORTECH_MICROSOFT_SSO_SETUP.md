# AndorTech Microsoft 365 Business Basic SSO Setup Guide

**Good news:** **Microsoft 365 Business Basic** includes **Microsoft Entra ID Free** at **$0 extra cost**, supporting unlimited single-tenant OIDC/OAuth 2.0 SSO for internal company apps.

When configured as **Single Tenant ("Accounts in this organizational directory only")**, Microsoft Entra ID automatically blocks personal `@gmail.com` / `@outlook.com` accounts and gives AndorTech employees **seamless passwordless sign-in** if they are already signed into Microsoft 365 / Edge / Windows.

---

## Option A: Direct Microsoft Entra ID SSO (Recommended — Zero Extra Auth Server)

1. Sign into **https://entra.microsoft.com** with an AndorTech Microsoft 365 admin account.
2. Go to **Identity -> Applications -> App registrations -> + New registration**:
   - **Name:** `AndorTech PeoplePulse`
   - **Supported account types:** **`Accounts in this organizational directory only (AndorTech only - Single tenant)`**
   - **Redirect URI:** Platform = **Single-page application (SPA)**, URL = `http://localhost:5173/` (and your production URL later)
3. Copy your **Directory (tenant) ID** (`<TENANT_ID>`) and **Application (client) ID** (`<CLIENT_ID>`).
4. Under **Expose an API**:
   - Set Application ID URI: `api://<CLIENT_ID>`
   - Add scope: `access_as_user`
5. *(Optional App Roles for HR / L1 / L2)* Under **App roles -> Create app role**:
   - `HR`, `L1Manager`, `L2Manager`, `Employee` -> assign users/groups under **Enterprise applications -> Users and groups**.
6. Configure `.env` / build args:
   - Gateway:
     - `OIDC_AUTHORITY=https://login.microsoftonline.com/<TENANT_ID>/v2.0`
     - `OIDC_AUDIENCE=<CLIENT_ID>`
     - `OIDC_REQUIRE_HTTPS=true` (in prod)
     - `SsoPolicy__AllowedTenantIds__0=<TENANT_ID>`
     - `SsoPolicy__AllowedEmailDomains__0=andortech.com`
   - Frontend build env:
     - `VITE_SSO_PROVIDER=entra`
     - `VITE_ENTRA_TENANT_ID=<TENANT_ID>`
     - `VITE_OIDC_CLIENT_ID=<CLIENT_ID>`

---

## Option B: Keycloak Brokered to Microsoft 365 (Local Dev / Multi-IdP)
1. In the same Entra App Registration, add a **Web** redirect URI:
   `http://localhost:8080/realms/appraisal/broker/microsoft/endpoint`
2. Create a client secret under **Certificates & secrets**.
3. Put `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, and `ENTRA_CLIENT_SECRET` in `.env`, set `"enabled": true` on `"microsoft"` in `infra/keycloak/andotech-realm.json`, and start with `--profile keycloak`.
