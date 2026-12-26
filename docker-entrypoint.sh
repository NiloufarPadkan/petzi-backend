#!/bin/sh
set -e

# Named volumes mount over the image's uploads/ and backups/ and are root-owned by
# default. Ensure the non-root app user can write profile pictures / docs.
mkdir -p /app/uploads/profile-pictures /app/uploads/pet-documents \
  /app/uploads/pet-photos /app/uploads/support-attachments \
  /app/uploads/vet-documents /app/uploads/clinic-media \
  /app/uploads/pet-gallery /app/backups
chown -R petzi:petzi /app/uploads /app/backups

exec runuser -u petzi -- "$@"
