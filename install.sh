#!/bin/sh
set -eu

fail() {
  echo "pigmento: $1" >&2
  exit 1
}

system() {
  case "$(uname -s)" in
    Darwin) os=darwin ;;
    Linux) os=linux ;;
    *) fail "this script is for macOS and Linux. With Node 24, use: npx pigmento" ;;
  esac
  case "$(uname -m)" in
    arm64 | aarch64) cpu=arm64 ;;
    x86_64 | amd64) cpu=x64 ;;
    *) fail "there is no download for $(uname -m). With Node 24, use: npx pigmento" ;;
  esac
  if [ "$os" = darwin ] && [ "$(sysctl -n sysctl.proc_translated 2>/dev/null)" = 1 ]; then
    cpu=arm64
  fi
  if [ "$os" = linux ] && ldd --version 2>&1 | grep -qi musl; then
    fail "there is no download for Alpine and other musl systems. With Node 24, use: npx pigmento"
  fi
  echo "$os-$cpu"
}

sha256() {
  if command -v sha256sum >/dev/null; then
    sha256sum "$1"
  else
    shasum -a 256 "$1"
  fi | cut -d ' ' -f 1
}

main() {
  from=${PIGMENTO_DOWNLOADS:-https://github.com/chinmaykunkikar/pigmento/releases/latest/download}
  home=${PIGMENTO_HOME:-$HOME/.pigmento}
  file=pigmento-$(system).tar.gz

  mkdir -p "$home" "$HOME/.local/bin"
  home=$(cd "$home" && pwd -P)
  installed=$home/app/bin/pigmento
  commands=$HOME/.local/bin
  command=$commands/pigmento

  if [ -e "$home/app" ] && [ ! -e "$installed" ]; then
    fail "$home/app is already there and isn't ours. Move it, then run this again."
  fi
  if [ -e "$command" ] || [ -L "$command" ]; then
    [ "$(readlink "$command")" = "$installed" ] ||
      fail "$command is already there and isn't ours. Move it, then run this again."
  fi

  new=$(mktemp -d "$home/new.XXXXXX")
  trap 'rm -rf "$new"' EXIT
  trap 'exit 1' HUP INT TERM

  echo "Downloading Pigmento..."
  curl -fsSL "$from/SHA256SUMS" -o "$new/SHA256SUMS" || fail "couldn't download from $from"
  curl -f#L "$from/$file" -o "$new/$file" || fail "couldn't download $file"
  expected=$(grep "  $file\$" "$new/SHA256SUMS" | cut -d ' ' -f 1)
  [ -n "$expected" ] || fail "there is no checksum for $file"
  [ "$(sha256 "$new/$file")" = "$expected" ] || fail "$file arrived damaged. Run this again."

  tar --no-same-owner -xzf "$new/$file" -C "$new"
  version=$("$new/pigmento/bin/pigmento" --version) || fail "Pigmento can't run on this system"

  trap '' HUP INT TERM
  if [ -d "$home/app" ]; then
    "$installed" stop >/dev/null 2>&1 || true
    mv "$home/app" "$new/old"
  fi
  if ! mv "$new/pigmento" "$home/app"; then
    [ ! -d "$new/old" ] || mv "$new/old" "$home/app"
    fail "couldn't write to $home/app"
  fi
  ln -sf "$installed" "$command"

  echo "Pigmento $version is installed. To start it, go to a project and run:"
  echo
  case ":$PATH:" in
    *":$commands:"*) echo "  pigmento" ;;
    *)
      echo "  $command"
      echo
      echo "To run it as just \"pigmento\", add this line to your shell's settings, such as ~/.zshrc:"
      echo
      echo "  export PATH=\"\$HOME/.local/bin:\$PATH\""
      ;;
  esac
}

main "$@"
