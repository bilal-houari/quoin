use axum::{
    extract::Json,
    http::{header, StatusCode, Uri},
    response::{Html, IntoResponse, Response},
    routing::{get, post},
    Router,
};
use rust_embed::RustEmbed;
use serde::Deserialize;
use std::net::SocketAddr;
use tempfile::Builder;
use tower_http::cors::CorsLayer;

use crate::pandoc::PandocWrapper;
use crate::styles::Profile;
use tracing::{debug, error};

#[derive(RustEmbed)]
#[folder = "web/dist/"]
struct Assets;

#[derive(Deserialize)]
pub struct ConvertRequest {
    pub markdown: String,
    pub density: Option<String>,
    pub two_cols: Option<bool>,
    pub latex_font: Option<bool>,
    pub alt_table: Option<bool>,
    pub pretty_code: Option<bool>,
    pub section_numbering: Option<bool>,
    pub outline: Option<bool>,
    pub paper: Option<Paper>,
    pub font_size: Option<f64>,
    pub margin_x: Option<f64>,
    pub margin_y: Option<f64>,
}

#[derive(Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Paper {
    A4,
    A5,
    UsLetter,
    UsLegal,
}

impl Paper {
    fn typst_name(self) -> &'static str {
        match self {
            Self::A4 => "a4",
            Self::A5 => "a5",
            Self::UsLetter => "us-letter",
            Self::UsLegal => "us-legal",
        }
    }
}

pub async fn start_server(port: u16, api_only: bool, allow_external: bool) -> anyhow::Result<()> {
    let mut app = Router::new()
        .route("/api/convert", post(handle_convert_pdf))
        .route("/api/convert/typ", post(handle_convert_typ))
        .route("/api/health", get(|| async { "OK" }));

    if !api_only {
        app = app.fallback(static_handler);
    }

    let app = app.layer(CorsLayer::permissive());

    let host = if allow_external { [0, 0, 0, 0] } else { [127, 0, 0, 1] };
    let addr = SocketAddr::from((host, port));
    tracing::info!("Quoin server listening on http://{}", addr);
    
    let listener = match tokio::net::TcpListener::bind(addr).await {
        Ok(l) => l,
        Err(e) => {
            if e.kind() == std::io::ErrorKind::AddrInUse {
                anyhow::bail!("Port {} is already in use. Please choose a different port using --port.", port);
            } else {
                return Err(anyhow::anyhow!("Failed to bind to port {}: {}", port, e));
            }
        }
    };
    axum::serve(listener, app).await?;
    
    Ok(())
}

async fn handle_convert_pdf(payload: Json<ConvertRequest>) -> Result<impl IntoResponse, (StatusCode, String)> {
    tracing::info!("Received PDF conversion request");
    handle_convert(payload, true).await
}

async fn handle_convert_typ(payload: Json<ConvertRequest>) -> Result<impl IntoResponse, (StatusCode, String)> {
    tracing::info!("Received Typst conversion request");
    handle_convert(payload, false).await
}

async fn handle_convert(Json(payload): Json<ConvertRequest>, is_pdf: bool) -> Result<impl IntoResponse, (StatusCode, String)> {
    let bytes = tokio::task::spawn_blocking(move || convert_document(payload, is_pdf))
        .await
        .map_err(|err| {
            error!("Conversion task failed: {err}");
            (StatusCode::INTERNAL_SERVER_ERROR, "Conversion task failed".to_owned())
        })??;

    let content_type = if is_pdf { "application/pdf" } else { "text/plain" };
    Ok(([(header::CONTENT_TYPE, content_type)], bytes))
}

fn convert_document(payload: ConvertRequest, is_pdf: bool) -> Result<Vec<u8>, (StatusCode, String)> {
    let mut profile = Profile::new();
    profile.set_global_defaults();
    
    if let Some(density) = payload.density {
        profile.set_density(&density);
    }
    if let Some(paper) = payload.paper {
        profile.metadata.papersize = paper.typst_name().to_owned();
    }
    for (name, value, range, unit) in [
        ("fontsize", payload.font_size, 6.0..=32.0, "pt"),
        ("margin.x", payload.margin_x, 0.0..=5.0, "cm"),
        ("margin.y", payload.margin_y, 0.0..=8.0, "cm"),
    ] {
        if let Some(value) = value {
            if !range.contains(&value) {
                return Err((
                    StatusCode::BAD_REQUEST,
                    format!("{name} must be between {} and {} {unit}.", range.start(), range.end()),
                ));
            }
            profile.override_variable(name, &format!("{value}{unit}"));
        }
    }
    if let Some(true) = payload.two_cols {
        profile.set_two_cols(true);
    }
    if let Some(true) = payload.latex_font {
        profile.set_latex_font();
    }
    if let Some(true) = payload.alt_table {
        profile.set_alt_table();
    }
    if let Some(true) = payload.pretty_code {
        profile.set_pretty_code();
    }
    if let Some(true) = payload.section_numbering {
        profile.set_section_numbering(true);
    }
    if let Some(true) = payload.outline {
        profile.set_outline();
    }

    // Create a temporary directory for conversion
    let tmp_dir = Builder::new().prefix("quoin-web-").tempdir()
        .map_err(|e| {
            error!("Failed to create temporary directory: {}", e);
            (StatusCode::INTERNAL_SERVER_ERROR, e.to_string())
        })?;
    
    let input_path = tmp_dir.path().join("input.md");
    let ext = if is_pdf { "pdf" } else { "typ" };
    let output_path = tmp_dir.path().join(format!("output.{}", ext));

    std::fs::write(&input_path, payload.markdown)
        .map_err(|e| {
            error!("Failed to write markdown to temporary file: {}", e);
            (StatusCode::INTERNAL_SERVER_ERROR, e.to_string())
        })?;

    debug!("Running pandoc conversion to {:?}", output_path);
    let as_str = |path: &std::path::Path| {
        path.to_str().map(str::to_owned).ok_or((
            StatusCode::INTERNAL_SERVER_ERROR,
            "The temporary directory path must be valid UTF-8.".to_owned(),
        ))
    };
    if let Err(e) = PandocWrapper::convert(&profile, &as_str(&input_path)?, &as_str(&output_path)?, !is_pdf) {
        error!("Conversion failed: {}", e);
        return Err((StatusCode::INTERNAL_SERVER_ERROR, e.to_string()));
    }

    std::fs::read(&output_path)
        .map_err(|e| {
            error!("Failed to read output file: {}", e);
            (StatusCode::INTERNAL_SERVER_ERROR, e.to_string())
        })
}

async fn static_handler(uri: Uri) -> impl IntoResponse {
    let path = uri.path().trim_start_matches('/');

    if path.is_empty() || path == "index.html" {
        return index_html().await;
    }

    match Assets::get(path) {
        Some(content) => {
            let mime = mime_guess::from_path(path).first_or_octet_stream();
            Response::builder()
                .header(header::CONTENT_TYPE, mime.as_ref())
                .body(axum::body::Body::from(content.data))
                .unwrap()
        }
        None => {
            if path.contains('.') {
                StatusCode::NOT_FOUND.into_response()
            } else {
                index_html().await
            }
        }
    }
}

async fn index_html() -> Response {
    match Assets::get("index.html") {
        Some(content) => Html(content.data).into_response(),
        None => (StatusCode::NOT_FOUND, "Index file not found").into_response(),
    }
}
