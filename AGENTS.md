# Armada Single System Frontend Migration

This repository is the migration frontend. Its baseline is the current V17.37 working-tree snapshot from `armada-single-system-fe-source`.

The standalone backend is `D:\Armada Ivan\RepoSystemASS\armada-single-system-be`.

## Migration rules

1. Replace direct Supabase calls progressively with the standalone Node API.
2. Change one business module per vertical slice; do not change multiple business modules at once.
3. Preserve existing UI and business behavior first. Refactor later.
4. Do not touch production during migration unless explicitly instructed.
5. Never add backend or database secrets to frontend code or Git.
6. The frontend must never connect directly to PostgreSQL.
7. Remove Supabase dependencies per vertical slice, not in one global rewrite.
8. Backend authorization is authoritative. Frontend role guards are for UI convenience only.
9. Treat the source snapshot as historical working-tree content; do not reconstruct it from its Git HEAD.
