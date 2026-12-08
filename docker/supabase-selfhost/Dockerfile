FROM supabase/postgres:17.6.1.136 AS database

COPY docker/supabase-selfhost/volumes/db/realtime.sql /docker-entrypoint-initdb.d/migrations/99-realtime.sql
COPY docker/supabase-selfhost/volumes/db/webhooks.sql /docker-entrypoint-initdb.d/init-scripts/98-webhooks.sql
COPY docker/supabase-selfhost/volumes/db/roles.sql /docker-entrypoint-initdb.d/init-scripts/99-roles.sql
COPY docker/supabase-selfhost/volumes/db/jwt.sql /docker-entrypoint-initdb.d/init-scripts/99-jwt.sql
COPY docker/supabase-selfhost/volumes/db/_supabase.sql /docker-entrypoint-initdb.d/migrations/97-_supabase.sql
COPY docker/supabase-selfhost/volumes/db/logs.sql /docker-entrypoint-initdb.d/migrations/99-logs.sql
COPY docker/supabase-selfhost/volumes/db/pooler.sql /docker-entrypoint-initdb.d/migrations/99-pooler.sql
COPY docs/supabase-schema.sql /docker-entrypoint-initdb.d/migrations/99-media-literacy-schema.sql

FROM envoyproxy/envoy:v1.39.6 AS api-gw

COPY docker/supabase-selfhost/volumes/api/envoy/envoy.yaml /etc/envoy/envoy.yaml
COPY docker/supabase-selfhost/volumes/api/envoy/cds.yaml /etc/envoy/cds.yaml
COPY docker/supabase-selfhost/volumes/api/envoy/lds.template.yaml /etc/envoy/lds.template.yaml
COPY docker/supabase-selfhost/volumes/api/envoy/docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

ENTRYPOINT ["/bin/sh", "/docker-entrypoint.sh"]
