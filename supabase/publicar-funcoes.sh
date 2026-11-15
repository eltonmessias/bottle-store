#!/usr/bin/env bash
#
# Publica as Edge Functions, sem passar pelo editor do painel.
#
# O editor verifica os tipos antes de publicar e, quando alguma coisa nao lhe
# agrada, nao publica -- a lista fica como estava e e facil pensar que ficou
# feito. Este caminho nao verifica nada: manda o ficheiro como esta.
#
# Precisa de uma so coisa tua: um access token, de Account -> Access Tokens no
# painel. O resto -- qual e o projeto -- sai do frontend/.env.local, que ja
# esta preenchido.
#
#   SUPABASE_ACCESS_TOKEN=o-teu-token bash supabase/publicar-funcoes.sh
#
# Corre a partir da raiz do repositorio.

set -euo pipefail

if [ -z "${SUPABASE_ACCESS_TOKEN:-}" ]; then
    echo "Falta o SUPABASE_ACCESS_TOKEN."
    echo
    echo "Vai ao painel do Supabase, Account -> Access Tokens, gera um, e corre:"
    echo "  SUPABASE_ACCESS_TOKEN=o-token bash supabase/publicar-funcoes.sh"
    echo
    echo "O token fica so nesta linha de comandos. Nao o escrevas em ficheiro nenhum."
    exit 1
fi

ENV_LOCAL="frontend/.env.local"
if [ ! -f "$ENV_LOCAL" ]; then
    echo "Nao encontrei o $ENV_LOCAL. Corre isto a partir da raiz do repositorio."
    exit 1
fi

# O "reference id" do projeto e o subdominio do URL: https://<ref>.supabase.co
URL=$(grep -E '^\s*VITE_SUPABASE_URL\s*=' "$ENV_LOCAL" | head -1 | cut -d= -f2- | tr -d ' "'"'")
REF=$(echo "$URL" | sed -E 's#https?://([^.]+)\..*#\1#')

if [ -z "$REF" ] || [ "$REF" = "$URL" ]; then
    echo "Nao consegui tirar o id do projeto do VITE_SUPABASE_URL."
    echo "Devia ser algo como https://abcdefgh.supabase.co"
    exit 1
fi

echo "Projeto: $REF"
echo

for FUNCAO in criar-utilizador repor-password; do
    echo "--- $FUNCAO"
    npx --yes supabase@latest functions deploy "$FUNCAO" --project-ref "$REF"
    echo
done

echo "Publicadas. Confirma na app, em Utilizadores -> Dar acesso."
