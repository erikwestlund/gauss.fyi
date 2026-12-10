use laravel::config::Section;

/// Proxies allowed to set X-Forwarded-* headers. Loopback covers both the local
/// preview chain and production (cloudflared and nginx on the same box). A server
/// behind another hop, like staging behind a LAN reverse proxy, adds its address.
#[derive(Clone, Section)]
pub struct Proxies {
    /// Extra addresses or networks, comma-separated, e.g. `TRUSTED_PROXIES=192.168.1.103`.
    #[env("TRUSTED_PROXIES", separator = ",")]
    pub extra: Vec<String>,
}

impl Proxies {
    pub fn trusted(&self) -> Vec<String> {
        let mut trusted = vec!["127.0.0.1".to_string(), "::1".to_string()];
        trusted.extend(
            self.extra
                .iter()
                .map(|proxy| proxy.trim().to_string())
                .filter(|proxy| !proxy.is_empty()),
        );

        trusted
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn loopback_is_always_trusted() {
        assert_eq!(Proxies { extra: vec![] }.trusted(), ["127.0.0.1", "::1"]);
    }

    #[test]
    fn extra_proxies_are_trimmed_and_blanks_dropped() {
        let proxies = Proxies {
            extra: vec![" 192.168.1.103".into(), "".into(), "10.0.0.0/8 ".into()],
        };

        assert_eq!(proxies.trusted(), ["127.0.0.1", "::1", "192.168.1.103", "10.0.0.0/8"]);
    }
}
