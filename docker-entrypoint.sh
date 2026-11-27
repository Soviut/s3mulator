#!/bin/sh
# Start as root, give the node user ownership of the storage directory if needed,
# then drop privileges. Volumes written by a root-run s3mulator would otherwise be
# readable but not writable by node (uid 1000).
set -eu

# Works out the storage directory the server will use, mirroring server.ts:
# flags beat env vars, and S3_MEMORY=true beats S3_STORAGE when both come from env.
# Prints nothing when storage is in memory or the arguments are invalid.
storage_dir() {
  memory_flag=
  storage_flag=
  while [ $# -gt 0 ]; do
    case "$1" in
      --) break ;;
      -h|--help) return 0 ;;
      -m|--memory) memory_flag=1 ;;
      --storage=*) storage_flag="${1#--storage=}" ;;
      -s|--storage)
        [ $# -ge 2 ] || return 0
        storage_flag="$2"
        shift
        ;;
      -p|--port|-b|--bucket) shift ;; # skip the value
      -[!-]*)
        # grouped short options, e.g. -qm or -qs /data
        case "$1" in *m*) memory_flag=1 ;; esac
        case "$1" in
          *s)
            [ $# -ge 2 ] || return 0
            storage_flag="$2"
            shift
            ;;
        esac
        ;;
    esac
    shift
  done

  if [ -n "$memory_flag" ]; then
    return 0 # memory mode (or --memory with --storage, which the server rejects)
  elif [ -n "$storage_flag" ]; then
    printf '%s\n' "$storage_flag"
  elif [ "${S3_MEMORY:-}" = true ]; then
    return 0
  else
    printf '%s\n' "${S3_STORAGE:-./s3-data}"
  fi
}

if [ "$(id -u)" = 0 ]; then
  if [ "${S3_SKIP_CHOWN:-}" != true ]; then
    dir="$(storage_dir "$@")"
    if [ -n "$dir" ] && [ "$dir" != / ]; then
      mkdir -p "$dir"
      # Cheap check that stops at the first match, so a correct volume skips the chown
      if [ -n "$(find "$dir" ! -user node -print -quit)" ]; then
        echo "Fixing ownership of $dir for the node user" >&2
        chown -R node:node "$dir"
      fi
    fi
  fi
  exec su-exec node node dist/server.js "$@"
fi

# Started with --user: change nothing; the server's own writability check reports problems
exec node dist/server.js "$@"
