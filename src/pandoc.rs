use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::io::{self, Read, Write};
use anyhow::{Result, anyhow};
use which::which;
use crate::styles::Profile;
use tracing::{info, debug, error};

pub struct PandocWrapper;

// Native installers use these private tools. Source builds and manually
// extracted binaries continue to use the tools on PATH.
fn tools() -> Result<Option<(PathBuf, PathBuf)>> {
    let exe = std::env::current_exe()?;
    let directory = exe.with_file_name(".quoin-runtime");
    if !directory.try_exists()? {
        return Ok(None);
    }

    // Keep these versions in sync with scripts/install.sh and scripts/install.ps1.
    let suffix = std::env::consts::EXE_SUFFIX;
    let pandoc = directory.join("pandoc-3.8.3").join(format!("pandoc{suffix}"));
    let typst = directory.join("typst-0.14.2").join(format!("typst{suffix}"));
    if !pandoc.is_file() || !typst.is_file() {
        return Err(anyhow!("Quoin's private Pandoc or Typst is missing. Rerun the Quoin installer to repair it."));
    }
    Ok(Some((pandoc, typst)))
}

impl PandocWrapper {
    pub fn convert(profile: &Profile, input: &str, output: &str, is_typst: bool) -> Result<()> {
        info!("Starting conversion: {} -> {}", input, output);

        let (pandoc, typst) = match tools()? {
            Some(paths) => paths,
            None => (
                which("pandoc").map_err(|_| anyhow!("Pandoc not found in system PATH. Install Pandoc or use the native Quoin installer."))?,
                PathBuf::from("typst"),
            ),
        };
        let mut cmd = Command::new(pandoc);
        cmd.stderr(Stdio::piped());

        // Set input format to GFM
        cmd.arg("-f").arg("gfm");

        // Set input
        if input == "-" {
            cmd.stdin(Stdio::piped());
        } else {
            cmd.arg(input);
        }

        // Set output
        let actual_output = if output == "-" {
            if is_typst {
                "__quoin_temp.typ".to_string()
            } else {
                "__quoin_temp.pdf".to_string()
            }
        } else {
            output.to_string()
        };
        debug!("Pandoc output path set to: {}", actual_output);
        cmd.arg("-o").arg(&actual_output);

        // Set engine or output format
        if is_typst {
            cmd.arg("-t").arg("typst");
            cmd.arg("--standalone");
        } else {
            cmd.arg("--pdf-engine").arg(typst);
        }

        // Create temporary metadata YAML file
        let metadata_path = format!("{}_metadata.yaml", actual_output);
        let header_path = format!("{}_header.typ", actual_output);
        let after_body_path = format!("{}_after_body.typ", actual_output);
        let lua_path = format!("{}_table.lua", actual_output);
        
        // Write Lua filter
        if profile.use_lua_table_filter {
            debug!("Writing Lua table filter to {}", lua_path);
            let lua_content = include_str!("assets/lua/table_dimensions.lua");
            std::fs::write(&lua_path, lua_content)?;
            cmd.arg("--lua-filter").arg(&lua_path);
        }

        // Serialize metadata to YAML
        debug!("Writing metadata to {}", metadata_path);
        let yaml_content = serde_yaml::to_string(&profile.metadata)?;
        std::fs::write(&metadata_path, yaml_content)?;
        cmd.arg("--metadata-file").arg(&metadata_path);

        // Write header includes to a separate file to prevent escaping
        if !profile.header_includes.is_empty() {
            debug!("Writing header includes to {}", header_path);
            let header_content = profile.header_includes.join("\n");
            std::fs::write(&header_path, header_content)?;
            cmd.arg("--include-in-header").arg(&header_path);
        }

        // Write after body includes to a separate file
        if !profile.after_body_includes.is_empty() {
            debug!("Writing after-body includes to {}", after_body_path);
            let after_body_content = profile.after_body_includes.join("\n");
            std::fs::write(&after_body_path, after_body_content)?;
            cmd.arg("--include-after-body").arg(&after_body_path);
        }

        debug!("Executing Pandoc: {:?}", cmd);
        let mut child = cmd.spawn().map_err(|e| {
            error!("Failed to spawn Pandoc process: {}", e);
            e
        })?;

        // Drain stderr while passing stdin so Pandoc can report errors on large inputs.
        let mut stderr = child.stderr.take().expect("Pandoc stderr was piped");
        let diagnostics = std::thread::spawn(move || {
            let mut bytes = Vec::new();
            stderr.read_to_end(&mut bytes)?;
            Ok::<_, io::Error>(bytes)
        });
        let mut input_result = Ok(());
        if input == "-" {
            let mut stdin = child.stdin.take().ok_or_else(|| anyhow!("Failed to open stdin"))?;
            let mut buffer = Vec::new();
            input_result = io::stdin().read_to_end(&mut buffer).and_then(|_| stdin.write_all(&buffer));
        }

        let status = child.wait().map_err(|e| {
            error!("Pandoc process wait failed: {}", e);
            e
        })?;
        let diagnostics = diagnostics.join().map_err(|_| anyhow!("Could not read Pandoc diagnostics"))??;
        
        // Cleanup temporary files
        debug!("Cleaning up temporary files...");
        let _ = std::fs::remove_file(&metadata_path);
        let _ = std::fs::remove_file(&header_path);
        let _ = std::fs::remove_file(&after_body_path);
        if profile.use_lua_table_filter {
            let _ = std::fs::remove_file(&lua_path);
        }

        if !status.success() {
            let diagnostics = String::from_utf8_lossy(&diagnostics);
            return Err(anyhow!("Pandoc failed ({status}).\n{}", diagnostics.trim()));
        }
        input_result?;
        let _ = io::stderr().write_all(&diagnostics);

        // If output was stdout, stream the temp file and then delete it
        if output == "-" {
            let mut file = std::fs::File::open(&actual_output)?;
            let mut buffer = Vec::new();
            file.read_to_end(&mut buffer)?;
            io::stdout().write_all(&buffer)?;
            std::fs::remove_file(&actual_output)?;
        }

        Ok(())
    }
}
