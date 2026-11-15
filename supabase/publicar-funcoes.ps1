# Publica as Edge Functions, sem passar pelo editor do painel.
#
# O mesmo que o publicar-funcoes.sh, para o PowerShell do Windows -- que e a
# linha de comandos que abre por omissao.
#
# O editor do painel verifica os tipos antes de publicar e, quando alguma coisa
# nao lhe agrada, nao publica: a lista fica como estava e nada diz que falhou.
# Este caminho nao verifica nada, e diz o que correu mal se correr.
#
# Precisa de uma so coisa tua: um access token, de Account -> Access Tokens no
# painel. Qual e o projeto sai do frontend/.env.local, que ja esta preenchido.
#
#   $env:SUPABASE_ACCESS_TOKEN = "o-teu-token"
#   .\supabase\publicar-funcoes.ps1
#
# Corre a partir da raiz do repositorio.

$ErrorActionPreference = 'Stop'

if (-not $env:SUPABASE_ACCESS_TOKEN) {
    Write-Output 'Falta o SUPABASE_ACCESS_TOKEN.'
    Write-Output ''
    Write-Output 'Vai ao painel do Supabase, Account -> Access Tokens, gera um, e corre:'
    Write-Output '  $env:SUPABASE_ACCESS_TOKEN = "o-token"'
    Write-Output '  .\supabase\publicar-funcoes.ps1'
    Write-Output ''
    Write-Output 'O token fica so nesta janela. Nao o escrevas em ficheiro nenhum.'
    exit 1
}

$envLocal = 'frontend/.env.local'
if (-not (Test-Path $envLocal)) {
    Write-Output "Nao encontrei o $envLocal. Corre isto a partir da raiz do repositorio."
    exit 1
}

# O "reference id" do projeto e o subdominio do URL: https://<ref>.supabase.co
$linha = Get-Content $envLocal | Where-Object { $_ -match '^\s*VITE_SUPABASE_URL\s*=' } | Select-Object -First 1
$url = ($linha -replace '^\s*VITE_SUPABASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'")
$ref = ''
if ($url -match '^https?://([^.]+)\.') { $ref = $Matches[1] }

if (-not $ref) {
    Write-Output 'Nao consegui tirar o id do projeto do VITE_SUPABASE_URL.'
    Write-Output 'Devia ser algo como https://abcdefgh.supabase.co'
    exit 1
}

Write-Output "Projeto: $ref"
Write-Output ''

foreach ($funcao in @('criar-utilizador', 'repor-password')) {
    Write-Output "--- $funcao"
    npx --yes supabase@latest functions deploy $funcao --project-ref $ref
    if ($LASTEXITCODE -ne 0) {
        Write-Output ''
        Write-Output "O deploy do $funcao falhou. A razao esta nas linhas acima."
        exit 1
    }
    Write-Output ''
}

Write-Output 'Publicadas. Confirma na app, em Utilizadores -> Dar acesso.'
