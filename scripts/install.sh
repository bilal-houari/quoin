#!/bin/sh
set -eu

repo=https://github.com/bilal-houari/quoin
pandoc_version=3.8.3
typst_version=0.14.2
bin_dir=${QUOIN_BIN_DIR:-"$HOME/.local/bin"}
version=
archive=
uninstall=no
dry_run=no
yes=no

usage() {
    cat <<'EOF'
Usage: sh install.sh [--bin-dir DIR] [--version vX.Y.Z | --archive FILE]
       sh install.sh --uninstall [--bin-dir DIR] [--dry-run | --yes]

Installs per user into ~/.local/bin by default. Set QUOIN_BIN_DIR or use
--bin-dir to override it. Uninstall keeps documents and browser drafts.
EOF
}

fail() { printf 'quoin: %s\n' "$*" >&2; exit 1; }

while [ "$#" -gt 0 ]; do
    case "$1" in
        --bin-dir|--version|--archive)
            [ "$#" -ge 2 ] && [ -n "$2" ] || fail "$1 requires a value"
            case "$1" in
                --bin-dir) bin_dir=$2 ;;
                --version) version=$2 ;;
                --archive) archive=$2 ;;
            esac
            shift ;;
        --uninstall) uninstall=yes ;;
        --dry-run) dry_run=yes ;;
        --yes) yes=yes ;;
        -h|--help) usage; exit 0 ;;
        *) fail "Unknown option: $1" ;;
    esac
    shift
done

if [ "$uninstall" = yes ]; then
    [ -z "$version$archive" ] || fail "--version and --archive are for installation"
    [ -d "$bin_dir" ] || fail "No Quoin installation in $bin_dir"
else
    [ "$dry_run$yes" = nono ] || fail "--dry-run and --yes require --uninstall"
    [ -z "$version" ] || [ -z "$archive" ] || fail "Choose --version or --archive"
    mkdir -p -- "$bin_dir"
fi
bin_dir=$(CDPATH='' cd -P -- "$bin_dir" && pwd -P)
binary=$bin_dir/quoin
receipt=$bin_dir/.quoin-install
runtime=$bin_dir/.quoin-runtime
lock=$bin_dir/.quoin-install.lock

sha256() {
    if command -v sha256sum >/dev/null 2>&1; then
        sha256sum < "$1"
    else
        shasum -a 256 < "$1"
    fi
}

fingerprint() {
    sum=$(sha256 "$1") || fail "Could not checksum $1"
    printf '%s\n' "${sum%% *}"
}

check_ownership() {
    [ ! -L "$receipt" ] || fail "Refusing to use linked receipt $receipt"
    [ ! -L "$binary" ] || fail "Refusing to replace or remove linked file $binary"
    if [ -e "$receipt" ]; then
        [ -f "$receipt" ] && [ "$(head -n 1 "$receipt")" = "quoin-install-v1" ] ||
            fail "Unrecognized install receipt: $receipt"
    fi
    if [ -e "$binary" ]; then
        if [ ! -f "$receipt" ] || [ ! -f "$binary" ]; then
            fail "Refusing to replace or remove an unmanaged file: $binary"
        fi
        hash=$(fingerprint "$binary")
        grep -Fxq "$hash" "$receipt" || fail "Refusing to replace or remove an unmanaged file: $binary"
    fi
    [ ! -L "$runtime" ] || fail "Refusing to use linked runtime $runtime"
    if [ -e "$runtime" ]; then
        marker=$runtime/.managed
        [ ! -L "$marker" ] && [ -f "$marker" ] && [ "$(cat "$marker")" = "quoin-runtime-v1" ] ||
            fail "Refusing to use unmanaged runtime directory: $runtime"
    fi
}

if [ "$dry_run" = no ]; then
    mkdir -m 700 -- "$lock" || fail "Another operation may be in progress. If interrupted and no installer is running, remove $lock and retry."
    cleanup() {
        rm -rf -- "$lock"
    }
    trap cleanup EXIT
    trap 'exit 130' INT
    trap 'exit 143' TERM HUP
fi

check_ownership

if [ "$uninstall" = yes ]; then
    [ -f "$receipt" ] || [ -d "$runtime" ] || fail "No managed Quoin installation in $bin_dir"
    printf 'Remove Quoin files:\n  %s\n  %s\n  %s\nDocuments and browser drafts are kept.\n' "$binary" "$runtime" "$receipt"
    [ "$dry_run" = no ] || exit 0
    if [ "$yes" = no ]; then
        [ -t 0 ] || fail "Pass --yes to confirm without a terminal"
        printf 'Continue? [y/N] '
        IFS= read -r answer || exit 1
        case "$answer" in y|Y|yes|YES) ;; *) exit 1 ;; esac
    fi
    rm -f -- "$binary"
    rm -rf -- "$runtime"
    rm -f -- "$receipt"
    printf 'Quoin uninstalled.\n'
    exit 0
fi

case "$(uname -s):$(uname -m)" in
    Linux:x86_64)
        platform=linux-x86_64 pandoc_target=linux-amd64 typst_target=x86_64-unknown-linux-musl
        pandoc_ext=tar.gz
        pandoc_hash=c224fab89f827d3623380ecb7c1078c163c769c849a14ac27e8d3bfbb914c9b4
        typst_hash=a6044cbad2a954deb921167e257e120ac0a16b20339ec01121194ff9d394996d ;;
    Darwin:x86_64)
        platform=macos-x86_64 pandoc_target=x86_64-macOS typst_target=x86_64-apple-darwin
        pandoc_ext=zip
        pandoc_hash=922e35c0210d7ca20ee9327811361d6d7f0ef0adda089e0e74cb3756c3d713f9
        typst_hash=4e91d8e1e33ab164f949c5762e01ee3faa585c8615a2a6bd5e3677fa8506b249 ;;
    Darwin:arm64)
        platform=macos-aarch64 pandoc_target=arm64-macOS typst_target=aarch64-apple-darwin
        pandoc_ext=zip
        pandoc_hash=3eaeb3bd10982aecba5dd76158745a4f805afb39ab72a519bba2533c98ce002d
        typst_hash=470aa49a2298d20b65c119a10e4ff8808550453e0cb4d85625b89caf0cedf048 ;;
    *) fail "No installer support for this system. See Building from source in the README." ;;
esac

command -v curl >/dev/null 2>&1 || fail "curl is required to download Quoin's runtime"
fetch() { curl --proto '=https' --proto-redir '=https' -fLsS "$@"; }
verified_download() {
    fetch "$1" -o "$2" || fail "Could not download $1"
    [ "$(fingerprint "$2")" = "$3" ] || fail "Checksum did not match for $1"
}

if [ -z "$archive" ]; then
    if [ -z "$version" ]; then
        latest=$(fetch -o /dev/null -w '%{url_effective}' "$repo/releases/latest")
        version=${latest##*/}
    fi
    case "$version" in
        v[0-9]*) ;;
        *) fail "Expected a release tag such as v0.2.0" ;;
    esac
    case "$version" in *[!a-zA-Z0-9._-]*) fail "Invalid release tag: $version" ;; esac

    asset=quoin-$platform.tar.gz
    base=$repo/releases/download/$version
    archive=$lock/release.tar.gz
    fetch "$base/SHA256SUMS" -o "$lock/SHA256SUMS"
    expected=$(awk -v asset="$asset" '$2 == asset { print $1 }' "$lock/SHA256SUMS")
    [ -n "$expected" ] || fail "No checksum for $asset"
    verified_download "$base/$asset" "$archive" "$expected"
fi

tar -xOzf "$archive" quoin > "$lock/binary" || fail "Could not read quoin from $archive"
[ -s "$lock/binary" ] || fail "Archive contains an empty Quoin binary"
chmod 755 "$lock/binary"

pandoc_dir=pandoc-$pandoc_version
typst_dir=typst-$typst_version
pandoc_asset=$pandoc_dir-$pandoc_target.$pandoc_ext
typst_asset=typst-$typst_target.tar.xz
mkdir "$lock/runtime" "$lock/pandoc" "$lock/typst"
printf 'quoin-runtime-v1\n' > "$lock/runtime/.managed"

printf 'Downloading Pandoc %s and Typst %s for Quoin…\n' "$pandoc_version" "$typst_version"
verified_download "https://github.com/jgm/pandoc/releases/download/$pandoc_version/$pandoc_asset" "$lock/pandoc.$pandoc_ext" "$pandoc_hash"
verified_download "https://github.com/typst/typst/releases/download/v$typst_version/$typst_asset" "$lock/typst.tar.xz" "$typst_hash"
if [ "$pandoc_ext" = zip ]; then
    unzip -p "$lock/pandoc.zip" '*/pandoc' > "$lock/pandoc/pandoc"
else
    tar -xOzf "$lock/pandoc.tar.gz" "$pandoc_dir/bin/pandoc" > "$lock/pandoc/pandoc"
fi
tar -xOJf "$lock/typst.tar.xz" "typst-$typst_target/typst" > "$lock/typst/typst"
chmod 755 "$lock/pandoc/pandoc" "$lock/typst/typst"
"$lock/pandoc/pandoc" --version >/dev/null
"$lock/typst/typst" --version >/dev/null

if [ ! -d "$runtime" ]; then mv -- "$lock/runtime" "$runtime"; fi
for tool_dir in "$runtime/$pandoc_dir" "$runtime/$typst_dir"; do
    [ ! -L "$tool_dir" ] || fail "Refusing to write through linked tool directory $tool_dir"
    mkdir -p -- "$tool_dir"
done
for tool in "$runtime/$pandoc_dir/pandoc" "$runtime/$typst_dir/typst"; do
    if [ -L "$tool" ] || { [ -e "$tool" ] && [ ! -f "$tool" ]; }; then
        fail "Refusing to overwrite non-regular file $tool"
    fi
done
mv -f -- "$lock/pandoc/pandoc" "$runtime/$pandoc_dir/pandoc"
mv -f -- "$lock/typst/typst" "$runtime/$typst_dir/typst"

new_hash=$(fingerprint "$lock/binary")
{
    printf 'quoin-install-v1\n%s\n' "$new_hash"
    # Keep the previous hash valid if the process stops before the binary swap.
    if [ -f "$binary" ]; then fingerprint "$binary"; fi
} > "$lock/receipt"
mv -f -- "$lock/receipt" "$receipt"
mv -f -- "$lock/binary" "$binary"
printf 'Installed Quoin at %s\n' "$binary"
case ":$PATH:" in *":$bin_dir:"*) ;; *) printf 'Add %s to PATH, or run the executable by its full path.\n' "$bin_dir" ;; esac
printf 'Start the editor with quoin server and open http://127.0.0.1:3232.\n'
