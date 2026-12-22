use laravel::config::Section;

#[derive(Debug, Clone, Section)]
pub struct Sentry {
    #[env("SENTRY_DSN")]
    pub dsn: Option<String>,
}

#[derive(Clone, Section)]
pub struct Landbase {
    #[env("LANDBASE_API_KEY")]
    pub api_key: Option<String>,

    #[env("LANDBASE_API_URL")]
    pub api_url: Option<String>,
}

#[derive(Clone, Section)]
pub struct EmbeddingKeys {
    #[env("OPENAI_API_KEY")]
    pub openai: Option<String>,

    #[env("VOYAGE_API_KEY")]
    pub voyage: Option<String>,
}
