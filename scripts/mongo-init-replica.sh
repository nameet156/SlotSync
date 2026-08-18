#!/bin/bash
# This script is mounted to /docker-entrypoint-initdb.d/ and runs on first mongo boot.
# The healthcheck in docker-compose.yml handles replica set initiation,
# so this script is a backup/no-op for documentation purposes.
echo "MongoDB replica set initialization is handled by the healthcheck."
