#!/usr/bin/env bash
# Corre as migracoes e os testes numa base limpa, no Postgres que ja esta no
# Docker. Nao precisa de conta Supabase nem da CLI: o auth.users e o auth.uid()
# sao imitados em 00_auth_falso.sql, e as politicas nao sabem a diferenca.
#
#   ./supabase/testes/correr.sh
set -euo pipefail

CONTENTOR=${CONTENTOR:-bottlestore-postgres}
UTILIZADOR=${UTILIZADOR:-bottlestore}
BASE=${BASE:-supa_teste}
AQUI=$(cd "$(dirname "$0")/.." && pwd)

psql_f() {
    docker exec -i "$CONTENTOR" psql -U "$UTILIZADOR" -d "$1" -q -v ON_ERROR_STOP=1
}

echo "== base limpa: $BASE"
docker exec "$CONTENTOR" psql -U "$UTILIZADOR" -d postgres -q \
    -c "drop database if exists $BASE" -c "create database $BASE" 2>&1 | grep -vi notice || true

FALHAS=0
for f in "$AQUI"/testes/0*.sql "$AQUI"/migrations/*.sql "$AQUI"/testes/[1-9]*.sql; do
    nome=$(basename "$f")
    saida=$(psql_f "$BASE" < "$f" 2>&1) || {
        echo "== FALHOU  $nome"
        echo "$saida" | grep -E 'ERROR|FALHOU' | head -5
        FALHAS=$((FALHAS + 1))
        continue
    }
    passou=$(printf '%s' "$saida" | grep -c 'NOTICE:  ok  ' || true)
    if [ "$passou" -gt 0 ]; then
        echo "== ok  $nome  ($passou afirmacoes)"
    else
        echo "== ok  $nome"
    fi
done

if [ "$FALHAS" -gt 0 ]; then
    echo "== $FALHAS ficheiro(s) com falhas"
    exit 1
fi
echo "== tudo verde"
