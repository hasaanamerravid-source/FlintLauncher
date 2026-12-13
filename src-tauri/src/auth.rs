//! Authentication providers: Microsoft (Xbox Live + Minecraft services) and
//! Ely.by. No tokens are ever logged; profiles store only what the launcher
//! needs to launch the game and show the current skin.

use serde::{Deserialize, Serialize};
use serde_json::Value;

// ---------------------------------------------------------------------------
// Microsoft
// ---------------------------------------------------------------------------

/// Built-in client id. Empty on purpose: Microsoft requires a registered
/// Azure application. Users (or a product build) supply one explicitly, or via
/// the FLINT_MS_CLIENT_ID / MICROSOFT_CLIENT_ID environment variables.
pub const MICROSOFT_CLIENT_ID_DEFAULT: &str = "";

pub const MICROSOFT_SCOPE: &str = "XboxLive.signin offline_access";

pub fn microsoft_client_id(explicit: Option<String>) -> Result<String, String> {
    let explicit = explicit.map(|value| value.trim().to_string());
    let resolved = if let Some(id) = explicit.filter(|value| !value.is_empty()) {
        Some(id)
    } else {
        let from_env = ["FLINT_MS_CLIENT_ID", "MICROSOFT_CLIENT_ID", "MSA_CLIENT_ID"]
            .iter()
            .filter_map(|var| std::env::var(var).ok())
            .map(|value| value.trim().to_string())
            .find(|value| !value.is_empty());
        from_env.or_else(|| {
            (!MICROSOFT_CLIENT_ID_DEFAULT.is_empty())
                .then(|| MICROSOFT_CLIENT_ID_DEFAULT.to_string())
        })
    };
    let Some(id) = resolved else {
        return Err(
            "Microsoft login needs an Azure application (client) ID. Open Settings → Accounts \
             for step-by-step setup, then paste the Application (client) ID (or set \
             FLINT_MS_CLIENT_ID)."
                .to_string(),
        );
    };
    // Azure application ids are GUIDs. Catching a pasted secret or URL here
    // gives a useful message instead of a generic sign-in failure.
    let is_guid = id.len() == 36
        && id.chars().all(|c| c.is_ascii_hexdigit() || c == '-')
        && id.split('-').map(str::len).eq([8, 4, 4, 4, 12]);
    if !is_guid {
        return Err(
            "That Microsoft client ID is not valid. Use the Application (client) ID from the \
             Azure app registration overview; it looks like 00000000-0000-0000-0000-000000000000."
                .to_string(),
        );
    }
    Ok(id)
}

#[derive(Debug, Clone, Serialize)]
pub struct MicrosoftDeviceStart {
    pub device_code: String,
    pub user_code: String,
    pub verification_uri: String,
    pub message: String,
    pub expires_in: u64,
    pub interval: u64,
    /// Client id echoed back so polling uses the same registration.
    pub client_id: String,
}

#[derive(Debug, Clone)]
pub struct MicrosoftTokens {
    pub access_token: String,
    pub refresh_token: Option<String>,
}

#[derive(Debug, Clone)]
pub struct MicrosoftAccount {
    pub access_token: String,
    pub refresh_token: Option<String>,
    pub uuid: String,
    pub name: String,
    pub xuid: Option<String>,
    pub skin_url: Option<String>,
    pub skin_variant: Option<String>,
    pub client_id: String,
}

fn json_str<'a>(value: &'a Value, key: &str) -> Option<&'a str> {
    value.get(key).and_then(|v| v.as_str())
}

pub async fn microsoft_device_start(
    client: &reqwest::Client,
    client_id: &str,
) -> Result<MicrosoftDeviceStart, String> {
    let response = client
        .post("https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode")
        .form(&[("client_id", client_id), ("scope", MICROSOFT_SCOPE)])
        .send()
        .await
        .map_err(|e| format!("Could not reach Microsoft login: {}", e))?;
    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|e| format!("Could not read Microsoft login response: {}", e))?;
    if !status.is_success() {
        return Err(microsoft_error_message(&body, status));
    }
    let value: Value =
        serde_json::from_str(&body).map_err(|e| format!("Microsoft login response: {}", e))?;
    Ok(MicrosoftDeviceStart {
        device_code: json_str(&value, "device_code")
            .ok_or("Microsoft login response was missing device_code.")?
            .to_string(),
        user_code: json_str(&value, "user_code")
            .unwrap_or_default()
            .to_string(),
        verification_uri: json_str(&value, "verification_uri")
            .or_else(|| json_str(&value, "verification_url"))
            .unwrap_or("https://microsoft.com/devicelogin")
            .to_string(),
        message: json_str(&value, "message").unwrap_or_default().to_string(),
        expires_in: value
            .get("expires_in")
            .and_then(|v| v.as_u64())
            .unwrap_or(900),
        interval: value.get("interval").and_then(|v| v.as_u64()).unwrap_or(5),
        client_id: client_id.to_string(),
    })
}

fn microsoft_error_message(body: &str, status: reqwest::StatusCode) -> String {
    if let Ok(value) = serde_json::from_str::<Value>(body) {
        if let Some(desc) =
            json_str(&value, "error_description").or_else(|| json_str(&value, "error"))
        {
            return format!("Microsoft login failed: {}", desc);
        }
    }
    format!("Microsoft login failed with HTTP {}", status)
}

/// One polling attempt. `Ok(None)` means "still pending; try again".
pub async fn microsoft_device_poll(
    client: &reqwest::Client,
    client_id: &str,
    device_code: &str,
) -> Result<Option<MicrosoftAccount>, String> {
    let response = client
        .post("https://login.microsoftonline.com/consumers/oauth2/v2.0/token")
        .form(&[
            ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
            ("client_id", client_id),
            ("device_code", device_code),
        ])
        .send()
        .await
        .map_err(|e| format!("Could not reach Microsoft login: {}", e))?;
    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|e| format!("Could not read Microsoft login response: {}", e))?;

    if !status.is_success() {
        let error_code = serde_json::from_str::<Value>(&body)
            .ok()
            .and_then(|value| json_str(&value, "error").map(|s| s.to_string()))
            .unwrap_or_default();
        match error_code.as_str() {
            "authorization_pending" => return Ok(None),
            "slow_down" => return Ok(None),
            "expired_token" => {
                return Err("The Microsoft login code expired. Try again.".to_string());
            }
            "authorization_declined" => {
                return Err("Microsoft login was declined.".to_string());
            }
            _ => return Err(microsoft_error_message(&body, status)),
        }
    }

    let value: Value =
        serde_json::from_str(&body).map_err(|e| format!("Microsoft login response: {}", e))?;
    let msa_access_token = json_str(&value, "access_token")
        .ok_or("Microsoft login response was missing access_token.")?
        .to_string();
    let refresh_token = json_str(&value, "refresh_token").map(|s| s.to_string());

    let account = microsoft_account_from_msa(
        client,
        client_id,
        MicrosoftTokens {
            access_token: msa_access_token,
            refresh_token,
        },
    )
    .await?;
    Ok(Some(account))
}

/// Refresh a previously granted Microsoft account using its refresh token.
pub async fn microsoft_refresh(
    client: &reqwest::Client,
    client_id: &str,
    refresh_token: &str,
) -> Result<MicrosoftAccount, String> {
    let response = client
        .post("https://login.microsoftonline.com/consumers/oauth2/v2.0/token")
        .form(&[
            ("grant_type", "refresh_token"),
            ("client_id", client_id),
            ("refresh_token", refresh_token),
            ("scope", MICROSOFT_SCOPE),
        ])
        .send()
        .await
        .map_err(|e| format!("Could not reach Microsoft login: {}", e))?;
    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|e| format!("Could not read Microsoft login response: {}", e))?;
    if !status.is_success() {
        return Err(microsoft_error_message(&body, status));
    }
    let value: Value =
        serde_json::from_str(&body).map_err(|e| format!("Microsoft login response: {}", e))?;
    let msa_access_token = json_str(&value, "access_token")
        .ok_or("Microsoft login response was missing access_token.")?
        .to_string();
    let new_refresh = json_str(&value, "refresh_token")
        .map(|s| s.to_string())
        .or_else(|| Some(refresh_token.to_string()));
    microsoft_account_from_msa(
        client,
        client_id,
        MicrosoftTokens {
            access_token: msa_access_token,
            refresh_token: new_refresh,
        },
    )
    .await
}

async fn microsoft_account_from_msa(
    client: &reqwest::Client,
    client_id: &str,
    tokens: MicrosoftTokens,
) -> Result<MicrosoftAccount, String> {
    // Xbox Live user token.
    let xbl_response = client
        .post("https://user.auth.xboxlive.com/user/authenticate")
        .json(&serde_json::json!({
            "Properties": {
                "AuthMethod": "RPS",
                "SiteName": "user.auth.xboxlive.com",
                "RpsTicket": format!("d={}", tokens.access_token),
            },
            "RelyingParty": "http://auth.xboxlive.com",
            "TokenType": "JWT",
        }))
        .header("Accept", "application/json")
        .send()
        .await
        .map_err(|e| format!("Could not reach Xbox Live: {}", e))?;
    if !xbl_response.status().is_success() {
        let status = xbl_response.status();
        let body = xbl_response.text().await.unwrap_or_default();
        return Err(format!(
            "Xbox Live sign-in failed (HTTP {}): {}",
            status,
            trimmed(&body)
        ));
    }
    let xbl: Value = xbl_response
        .json()
        .await
        .map_err(|e| format!("Xbox Live response could not be read: {}", e))?;
    let xbl_token = json_str(&xbl, "Token")
        .ok_or("Xbox Live response was missing a token.")?
        .to_string();
    let uhs = xbl
        .get("DisplayClaims")
        .and_then(|claims| claims.get("xui"))
        .and_then(|xui| xui.as_array())
        .and_then(|xui| xui.first())
        .and_then(|first| first.get("uhs"))
        .and_then(|uhs| uhs.as_str())
        .ok_or("Xbox Live response was missing a user hash.")?
        .to_string();

    // XSTS token for Minecraft services.
    let xsts_response = client
        .post("https://xsts.auth.xboxlive.com/xsts/authorize")
        .json(&serde_json::json!({
            "Properties": {
                "SandboxId": "RETAIL",
                "UserTokens": [xbl_token],
            },
            "RelyingParty": "rp://api.minecraftservices.com/",
            "TokenType": "JWT",
        }))
        .header("Accept", "application/json")
        .send()
        .await
        .map_err(|e| format!("Could not reach Xbox security services: {}", e))?;
    if !xsts_response.status().is_success() {
        let status = xsts_response.status();
        let body = xsts_response.text().await.unwrap_or_default();
        return Err(xsts_error_message(&body, status));
    }
    let xsts: Value = xsts_response
        .json()
        .await
        .map_err(|e| format!("Xbox security response could not be read: {}", e))?;
    let xsts_token = json_str(&xsts, "Token")
        .ok_or("Xbox security response was missing a token.")?
        .to_string();
    let xui = xsts
        .get("DisplayClaims")
        .and_then(|claims| claims.get("xui"))
        .and_then(|xui| xui.as_array())
        .and_then(|xui| xui.first())
        .cloned()
        .unwrap_or(Value::Null);
    let xuid = json_str(&xui, "xid").map(|s| s.to_string());
    // Some responses return a fresh user hash; prefer it when present.
    let uhs = json_str(&xui, "uhs").unwrap_or(&uhs).to_string();

    // Minecraft services login.
    let mc_response = client
        .post("https://api.minecraftservices.com/authentication/login_with_xbox")
        .json(&serde_json::json!({
            "identityToken": format!("XBL3.0 x={};{}", uhs, xsts_token),
        }))
        .send()
        .await
        .map_err(|e| format!("Could not reach Minecraft services: {}", e))?;
    if !mc_response.status().is_success() {
        let status = mc_response.status();
        let body = mc_response.text().await.unwrap_or_default();
        return Err(format!(
            "Minecraft services login failed (HTTP {}): {}",
            status,
            trimmed(&body)
        ));
    }
    let mc: Value = mc_response
        .json()
        .await
        .map_err(|e| format!("Minecraft services response could not be read: {}", e))?;
    let access_token = json_str(&mc, "access_token")
        .ok_or("Minecraft services response was missing access_token.")?
        .to_string();

    // Player profile + skin.
    let profile_response = client
        .get("https://api.minecraftservices.com/minecraft/profile")
        .header("Authorization", format!("Bearer {}", access_token))
        .send()
        .await
        .map_err(|e| format!("Could not reach Minecraft profile service: {}", e))?;
    if !profile_response.status().is_success() {
        let status = profile_response.status();
        let body = profile_response.text().await.unwrap_or_default();
        if status.as_u16() == 404 {
            return Err("This Microsoft account does not own Minecraft: Java Edition.".to_string());
        }
        return Err(format!(
            "Minecraft profile request failed (HTTP {}): {}",
            status,
            trimmed(&body)
        ));
    }
    let profile: Value = profile_response
        .json()
        .await
        .map_err(|e| format!("Minecraft profile could not be read: {}", e))?;

    let uuid = json_str(&profile, "id")
        .ok_or("Minecraft profile was missing an id.")?
        .to_string();
    let name = json_str(&profile, "name")
        .ok_or("Minecraft profile was missing a name.")?
        .to_string();
    let skin = profile
        .get("skins")
        .and_then(|skins| skins.as_array())
        .and_then(|skins| {
            skins.iter().find(|skin| {
                json_str(skin, "state").map(|s| s.eq_ignore_ascii_case("active")) == Some(true)
            })
        })
        .or_else(|| {
            profile
                .get("skins")
                .and_then(|skins| skins.as_array())
                .and_then(|skins| skins.first())
        });
    let skin_url = skin
        .and_then(|skin| json_str(skin, "url"))
        .map(|s| s.to_string());
    let skin_variant = skin.and_then(|skin| json_str(skin, "variant")).map(|v| {
        if v.eq_ignore_ascii_case("slim") || v.eq_ignore_ascii_case("slim_arm") {
            "slim".to_string()
        } else {
            "classic".to_string()
        }
    });

    Ok(MicrosoftAccount {
        access_token,
        refresh_token: tokens.refresh_token,
        uuid,
        name,
        xuid,
        skin_url,
        skin_variant,
        client_id: client_id.to_string(),
    })
}

fn trimmed(body: &str) -> String {
    let body = body.trim();
    if body.len() > 300 {
        // Never slice inside a multi-byte UTF-8 character: server errors can
        // contain non-ASCII text and a byte-index panic would abort the login.
        let end = body
            .char_indices()
            .map(|(index, _)| index)
            .take_while(|index| *index <= 300)
            .last()
            .unwrap_or(0);
        format!("{}…", &body[..end])
    } else {
        body.to_string()
    }
}

fn xsts_error_message(body: &str, status: reqwest::StatusCode) -> String {
    let parsed: Option<Value> = serde_json::from_str(body).ok();
    let xerr = parsed
        .as_ref()
        .and_then(|value| value.get("XErr"))
        .and_then(|value| {
            value
                .as_u64()
                .or_else(|| value.as_str().and_then(|s| s.parse().ok()))
        });
    let message = match xerr {
        Some(2148916227) => "This Microsoft account was banned by Xbox.".to_string(),
        Some(2148916229) | Some(2148916234) | Some(2148916237) | Some(2148916238) => {
            "This account needs Xbox age verification or parental consent.".to_string()
        }
        Some(2148916233) => {
            "This Microsoft account has no Xbox profile. Create one at xbox.com first.".to_string()
        }
        Some(2148916235) => "Xbox Live is not available in this account's region.".to_string(),
        Some(2148916236) => "This account needs Xbox adult verification.".to_string(),
        _ => {
            if let Some(desc) = parsed
                .as_ref()
                .and_then(|value| json_str(value, "Message").or_else(|| json_str(value, "message")))
            {
                format!("Xbox security check failed: {}", desc)
            } else {
                format!(
                    "Xbox security check failed (HTTP {}): {}",
                    status,
                    trimmed(body)
                )
            }
        }
    };
    message
}

/// Upload a custom skin. `variant` is `classic` or `slim`. `png_bytes` must be
/// a valid PNG skin. Returns refreshed skin info.
pub async fn microsoft_upload_skin(
    client: &reqwest::Client,
    access_token: &str,
    variant: &str,
    png_bytes: Vec<u8>,
    file_name: &str,
) -> Result<(Option<String>, Option<String>), String> {
    let variant = if variant == "slim" { "slim" } else { "classic" };
    let form = reqwest::multipart::Form::new()
        .text("variant", variant)
        .part(
            "file",
            reqwest::multipart::Part::bytes(png_bytes)
                .file_name(file_name.to_string())
                .mime_str("image/png")
                .map_err(|e| e.to_string())?,
        );
    let response = client
        .post("https://api.minecraftservices.com/minecraft/profile/skins")
        .header("Authorization", format!("Bearer {}", access_token))
        .multipart(form)
        .send()
        .await
        .map_err(|e| format!("Could not reach Minecraft skin service: {}", e))?;
    if !response.status().is_success() {
        let status = response.status();
        let body = response.text().await.unwrap_or_default();
        return Err(format!(
            "Skin upload failed (HTTP {}): {}",
            status,
            trimmed(&body)
        ));
    }
    // Refresh profile to learn the new active skin.
    let profile: Value = client
        .get("https://api.minecraftservices.com/minecraft/profile")
        .header("Authorization", format!("Bearer {}", access_token))
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json()
        .await
        .map_err(|e| e.to_string())?;
    let skin = profile
        .get("skins")
        .and_then(|skins| skins.as_array())
        .and_then(|skins| {
            skins.iter().find(|skin| {
                json_str(skin, "state").map(|s| s.eq_ignore_ascii_case("active")) == Some(true)
            })
        })
        .or_else(|| {
            profile
                .get("skins")
                .and_then(|skins| skins.as_array())
                .and_then(|skins| skins.first())
        });
    let skin_url = skin
        .and_then(|skin| json_str(skin, "url"))
        .map(|s| s.to_string());
    let skin_variant = skin.and_then(|skin| json_str(skin, "variant")).map(|v| {
        if v.eq_ignore_ascii_case("slim") {
            "slim".to_string()
        } else {
            "classic".to_string()
        }
    });
    Ok((skin_url, skin_variant))
}

/// Microsoft profile refresh for currently stored skin info.
pub async fn microsoft_refresh_skin(
    client: &reqwest::Client,
    access_token: &str,
) -> Result<(Option<String>, Option<String>), String> {
    let profile: Value = client
        .get("https://api.minecraftservices.com/minecraft/profile")
        .header("Authorization", format!("Bearer {}", access_token))
        .send()
        .await
        .map_err(|e| format!("Could not reach Minecraft profile service: {}", e))?
        .json()
        .await
        .map_err(|e| e.to_string())?;
    let skin = profile
        .get("skins")
        .and_then(|skins| skins.as_array())
        .and_then(|skins| {
            skins.iter().find(|skin| {
                json_str(skin, "state").map(|s| s.eq_ignore_ascii_case("active")) == Some(true)
            })
        })
        .or_else(|| {
            profile
                .get("skins")
                .and_then(|skins| skins.as_array())
                .and_then(|skins| skins.first())
        });
    let skin_url = skin
        .and_then(|skin| json_str(skin, "url"))
        .map(|s| s.to_string());
    let skin_variant = skin.and_then(|skin| json_str(skin, "variant")).map(|v| {
        if v.eq_ignore_ascii_case("slim") {
            "slim".to_string()
        } else {
            "classic".to_string()
        }
    });
    Ok((skin_url, skin_variant))
}

// ---------------------------------------------------------------------------
// Ely.by
// ---------------------------------------------------------------------------

pub const ELYBY_API_ROOT: &str = "https://account.ely.by/api/authlib-injector";
pub const ELYBY_AUTH_SERVER: &str = "https://authserver.ely.by";
pub const ELYBY_SKINS_SERVER: &str = "https://skinsystem.ely.by";

#[derive(Debug, Clone)]
pub struct ElybyAccount {
    pub access_token: String,
    pub client_token: String,
    pub uuid: String,
    pub name: String,
}

/// Log in with an Ely.by username/email + password. If `totp` is given it is
/// appended as `password:code`, the documented Ely.by 2FA format.
pub async fn elyby_authenticate(
    client: &reqwest::Client,
    username: &str,
    password: &str,
    totp: Option<&str>,
) -> Result<ElybyAccount, String> {
    let username = username.trim();
    if username.is_empty() {
        return Err("Enter your Ely.by username or email.".to_string());
    }
    if password.is_empty() {
        return Err("Enter your Ely.by password.".to_string());
    }
    let mut password_field = password.to_string();
    if let Some(code) = totp.map(str::trim).filter(|code| !code.is_empty()) {
        password_field.push(':');
        password_field.push_str(code);
    }
    let client_token = uuid::Uuid::new_v4().to_string();
    let response = client
        .post(format!("{}/auth/authenticate", ELYBY_AUTH_SERVER))
        .json(&serde_json::json!({
            "agent": { "name": "Minecraft", "version": 1 },
            "username": username,
            "password": password_field,
            "clientToken": client_token,
            "requestUser": false,
        }))
        .send()
        .await
        .map_err(|e| format!("Could not reach Ely.by: {}", e))?;
    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|e| format!("Could not read Ely.by response: {}", e))?;
    if !status.is_success() {
        let message = serde_json::from_str::<Value>(&body)
            .ok()
            .and_then(|value| json_str(&value, "errorMessage").map(|s| s.to_string()))
            .unwrap_or_else(|| format!("HTTP {}", status));
        if message.to_ascii_lowercase().contains("two factor") {
            return Err(
                "This Ely.by account uses two-factor authentication. Enter the 6-digit code from your authenticator app and sign in again."
                    .to_string(),
            );
        }
        if message.to_ascii_lowercase().contains("invalid credentials") {
            return Err(format!(
                "Ely.by rejected that username or password{}. Check both and try again.",
                if totp.is_some() {
                    " (or the 2FA code)"
                } else {
                    ""
                }
            ));
        }
        return Err(format!("Ely.by login failed: {}", message));
    }
    let value: Value =
        serde_json::from_str(&body).map_err(|e| format!("Ely.by response: {}", e))?;
    let access_token = json_str(&value, "accessToken")
        .ok_or("Ely.by response was missing accessToken.")?
        .to_string();
    let returned_client_token = json_str(&value, "clientToken")
        .unwrap_or(&client_token)
        .to_string();
    let chosen = value
        .get("selectedProfile")
        .filter(|profile| !profile.is_null())
        .or_else(|| {
            value
                .get("availableProfiles")
                .and_then(|profiles| profiles.as_array())
                .and_then(|profiles| profiles.first())
        })
        .ok_or("This Ely.by account has no Minecraft profile.")?;
    let uuid = json_str(chosen, "id")
        .ok_or("Ely.by profile was missing an id.")?
        .to_string();
    let name = json_str(chosen, "name")
        .ok_or("Ely.by profile was missing a name.")?
        .to_string();
    Ok(ElybyAccount {
        access_token,
        client_token: returned_client_token,
        uuid,
        name,
    })
}

/// Check whether an Ely.by access token is still accepted.
pub async fn elyby_validate(client: &reqwest::Client, access_token: &str) -> bool {
    if access_token.is_empty() {
        return false;
    }
    match client
        .post(format!("{}/auth/validate", ELYBY_AUTH_SERVER))
        .json(&serde_json::json!({ "accessToken": access_token }))
        .send()
        .await
    {
        Ok(response) => response.status().is_success(),
        Err(_) => true, // Network failure is not proof of an invalid session.
    }
}

/// Validate + refresh an Ely.by access token. Returns a refreshed token.
pub async fn elyby_refresh(
    client: &reqwest::Client,
    access_token: &str,
    client_token: &str,
) -> Result<String, String> {
    if access_token.is_empty() {
        return Err("Ely.by session is missing. Sign in again.".to_string());
    }
    let response = client
        .post(format!("{}/auth/refresh", ELYBY_AUTH_SERVER))
        .json(&serde_json::json!({
            "accessToken": access_token,
            "clientToken": client_token,
            "requestUser": false,
        }))
        .send()
        .await
        .map_err(|e| format!("Could not reach Ely.by: {}", e))?;
    if !response.status().is_success() {
        let body = response.text().await.unwrap_or_default();
        let message = serde_json::from_str::<Value>(&body)
            .ok()
            .and_then(|value| json_str(&value, "errorMessage").map(|s| s.to_string()))
            .unwrap_or_default();
        return Err(format!("Ely.by session refresh failed: {}", message));
    }
    let value: Value = response.json().await.map_err(|e| e.to_string())?;
    Ok(json_str(&value, "accessToken")
        .unwrap_or(access_token)
        .to_string())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SkinInfo {
    pub url: Option<String>,
    pub cape_url: Option<String>,
    pub model: String,
}

/// Percent-encode one URL path segment (player names are normally plain
/// ASCII, but never let a name inject `/`, `?`, or `#` into a request path).
fn encode_path_segment(value: &str) -> String {
    let mut out = String::new();
    for byte in value.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(byte as char)
            }
            _ => out.push_str(&format!("%{:02X}", byte)),
        }
    }
    out
}

/// Current skin + cape for an Ely.by player.
///
/// The skin server reports texture URLs over plain `http://`, which the
/// launcher webview blocks as insecure content, so they are upgraded to
/// `https://`. A player with no skin gets no URL at all: the old
/// `/skins/<name>.png` fallback returned 404 and rendered a broken image.
pub async fn elyby_skin_info(client: &reqwest::Client, name: &str) -> Result<SkinInfo, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("No profile name.".to_string());
    }
    let encoded_name = encode_path_segment(name);
    let url = format!("{}/textures/{}", ELYBY_SKINS_SERVER, encoded_name);
    let (value, reachable): (Option<Value>, bool) = match client.get(&url).send().await {
        Ok(response) if response.status().is_success() => {
            (response.json::<Value>().await.ok(), true)
        }
        Ok(_) => (None, true),
        Err(_) => (None, false),
    };
    let skin_obj = value.as_ref().and_then(|value| value.get("SKIN"));
    let mut skin_url = skin_obj
        .and_then(|skin| json_str(skin, "url"))
        .map(secure_url);
    if skin_url.is_none() && !reachable {
        // Offline or skin server unreachable: the conventional location is a
        // reasonable guess, still forced to HTTPS.
        skin_url = Some(secure_url(format!(
            "{}/skins/{}.png",
            ELYBY_SKINS_SERVER, encoded_name
        )));
    }
    let model = skin_obj
        .and_then(|skin| skin.get("metadata"))
        .and_then(|meta| json_str(meta, "model"))
        .unwrap_or("classic")
        .to_string();
    let cape_url = value
        .as_ref()
        .and_then(|value| value.get("CAPE"))
        .and_then(|cape| json_str(cape, "url"))
        .map(secure_url);
    Ok(SkinInfo {
        url: skin_url,
        cape_url,
        model,
    })
}

/// Texture URLs must be HTTPS; the webview refuses mixed content.
fn secure_url(url: impl Into<String>) -> String {
    let url = url.into();
    if let Some(rest) = url.strip_prefix("http://") {
        format!("https://{}", rest)
    } else {
        url
    }
}

// ---------------------------------------------------------------------------
// authlib-injector
// ---------------------------------------------------------------------------

pub const AUTHLIB_INJECTOR_REPO: &str = "yushijinhun/authlib-injector";

/// Download authlib-injector into `<game_dir>/authlib-injector.jar` when it is
/// missing. Returns the jar path. Network is used only for Ely.by launches.
pub async fn ensure_authlib_injector(
    client: &reqwest::Client,
    game_dir: &std::path::Path,
) -> Result<std::path::PathBuf, String> {
    let dest = game_dir.join("authlib-injector.jar");
    if dest.exists() && dest.metadata().map(|m| m.len()).unwrap_or(0) > 1024 {
        // Basic integrity: a jar is a zip; don't reuse an obviously damaged
        // or partially-written file. Downloaded releases are checksum-checked.
        if let Ok(mut file) = std::fs::File::open(&dest) {
            use std::io::Read as _;
            let mut magic = [0u8; 2];
            if file.read_exact(&mut magic).is_ok() && magic == *b"PK" {
                return Ok(dest);
            }
        }
    }
    let mut url = format!(
        "https://github.com/{}/releases/download/v1.2.5/authlib-injector-1.2.5.jar",
        AUTHLIB_INJECTOR_REPO
    );
    let mut expected_size: Option<u64> = None;
    let mut expected_sha256: Option<String> = None;
    // Prefer the current published release; fall back to the pinned URL.
    if let Ok(response) = client
        .get(format!(
            "https://api.github.com/repos/{}/releases/latest",
            AUTHLIB_INJECTOR_REPO
        ))
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
    {
        if response.status().is_success() {
            if let Ok(release) = response.json::<Value>().await {
                if let Some(assets) = release.get("assets").and_then(|a| a.as_array()) {
                    let asset = assets
                        .iter()
                        .find(|asset| {
                            json_str(asset, "name")
                                .map(|name| name.ends_with(".jar") && !name.contains("sources"))
                                .unwrap_or(false)
                        })
                        .or_else(|| assets.first());
                    if let Some(asset) = asset {
                        if let Some(download_url) = json_str(asset, "browser_download_url") {
                            url = download_url.to_string();
                        }
                        expected_size = asset.get("size").and_then(|s| s.as_u64());
                        expected_sha256 = json_str(asset, "digest")
                            .and_then(|digest| digest.strip_prefix("sha256:"))
                            .map(|digest| digest.to_lowercase());
                    }
                }
            }
        }
    }

    let response = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Could not download authlib-injector: {}", e))?
        .error_for_status()
        .map_err(|e| format!("Could not download authlib-injector: {}", e))?;
    let bytes = response
        .bytes()
        .await
        .map_err(|e| format!("Could not read authlib-injector download: {}", e))?;
    if let Some(expected) = expected_size {
        if expected > 0 && bytes.len() as u64 != expected {
            return Err(format!(
                "authlib-injector download was incomplete ({} of {} bytes). Try again.",
                bytes.len(),
                expected
            ));
        }
    }
    if bytes.len() < 1024 {
        return Err("authlib-injector download was empty or damaged. Try again.".to_string());
    }
    if let Some(expected_digest) = expected_sha256 {
        use sha2::Digest as _;
        let mut hasher = sha2::Sha256::new();
        hasher.update(&bytes);
        let actual = hasher
            .finalize()
            .iter()
            .map(|byte| format!("{:02x}", byte))
            .collect::<String>();
        if actual != expected_digest {
            return Err(
                "authlib-injector download failed its checksum verification. Try again."
                    .to_string(),
            );
        }
    }
    let tmp = dest.with_extension("jar.part");
    std::fs::write(&tmp, &bytes).map_err(|e| e.to_string())?;
    if dest.exists() {
        let _ = std::fs::remove_file(&dest);
    }
    std::fs::rename(&tmp, &dest).map_err(|e| e.to_string())?;
    Ok(dest)
}
