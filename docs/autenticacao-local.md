# Tirar o Supabase do caminho: autenticação local

Guia para fazer à mão. A ordem importa — enquanto não acabar o passo 7, o backend novo
não aceita os tokens antigos e ninguém entra.

## O que muda

Hoje: o ecrã de entrada pede o token ao Supabase, e o backend valida-o contra as chaves
públicas do projeto. Duas idas à internet para alguém entrar.

Depois: o email e a password vivem na tabela `users` (a password em BCrypt, nunca em
claro), o backend emite o seu próprio token e valida a assinatura dele com uma chave que
está no `.env`. A loja passa a abrir sem rede nenhuma.

**O que se perde:** a recuperação de password que o Supabase dava. Passa a ser o dono a
repor a password de quem a esquecer.

**O que não muda:** o `sub` do token continua a ser o `id` do perfil, por isso tudo o que
está a jusante — papéis, `created_by` nas vendas, `/api/me` — fica igual.

> **Este guia foi escrito antes da `V6__multi_tenant.sql`, e ela já fez parte do trabalho.**
> A tabela `users` passou a chamar-se `users`, e já tem as colunas `email`,
> `password_hash` e `auth_id`, com um índice único no email. O passo 1 abaixo está, por
> isso, **feito** — fica aqui só para se ver o que ele era. A migração nova passa a ser a
> `V7`, não a `V6`.
>
> O `auth_id` existe precisamente para isto: é onde vive o `sub` do Supabase. Quando a
> autenticação for local, um utilizador novo nasce com `auth_id` nulo e `password_hash`
> preenchido, e o `PerfilService.doToken` passa a procurar pelo email em vez do `auth_id` —
> sem mexer em nada do que aponta para `users.id`.

---

## 1. Migração: email e password — ~~a fazer~~ **já feito pela V6**

A `V6__multi_tenant.sql` já criou o que este passo pedia:

```sql
alter table users add column email text;
alter table users add column password_hash text;
create unique index idx_users_email on users (lower(email)) where email is not null;
```

O índice é parcial (`where email is not null`) porque enquanto a autenticação é do Supabase
há perfis sem email — o Supabase guarda-o do lado dele. Quando a autenticação passar a ser
local, o email passa a obrigatório, e isso sim é uma migração nova (`V7`):

```sql
-- Só depois de o passo 7 ter posto email em todos os perfis.
alter table users alter column email set not null;
```

## 2. Entidade — **já feito**

O `Perfil` já tem o `email` mapeado. Falta-lhe só a password:

```java
@Column(name = "password_hash")
private String passwordHash;
```

Com os `@Getter`/`@Setter` do Lombok que a classe já tem, não é preciso mais nada.

## 3. Como se guarda uma password

Novo bean, em `backend/src/main/java/com/bottlestore/config/ConfiguracaoSeguranca.java`:

```java
/**
 * BCrypt: guarda-se o resultado, nunca a password. Mesmo com a base de dados
 * roubada, as passwords não se leem.
 */
@Bean
public PasswordEncoder encriptadorDePasswords() {
    return new BCryptPasswordEncoder();
}
```

`BCryptPasswordEncoder` vem do `spring-boot-starter-security`, que já está no `pom.xml`.

## 4. Emitir o token

A chave fica no ambiente. Em `backend/src/main/resources/application.yml`, dentro de
`app.auth`:

```yaml
    # Chave que assina os tokens desta loja. HS256 precisa de 32 bytes ou mais.
    # Gerar uma: openssl rand -base64 48
    segredo: ${AUTH_SEGREDO:}
    # Quanto tempo vale um token. Ao balcão, um dia evita voltar a escrever a
    # password a meio do turno.
    duracao-horas: ${AUTH_DURACAO_HORAS:24}
```

E no `backend/.env`:

```
AUTH_SEGREDO=<o que o openssl deu>
```

Novo ficheiro `backend/src/main/java/com/bottlestore/auth/ServicoDeAutenticacao.java`:

```java
@Service
public class ServicoDeAutenticacao {

    private final PerfilRepository perfis;
    private final PasswordEncoder encriptador;
    private final JwtEncoder emissor;
    private final long duracaoHoras;

    // construtor com @Value("${app.auth.duracao-horas}") long duracaoHoras

    /** Email e password certos devolvem um token; errados, a mesma recusa. */
    @Transactional(readOnly = true)
    public String entrar(String email, String password) {
        Perfil perfil = perfis.findByEmailIgnoreCase(email.trim())
                .filter(Perfil::isAtivo)
                .filter(p -> p.getPasswordHash() != null)
                .filter(p -> encriptador.matches(password, p.getPasswordHash()))
                .orElseThrow(CredenciaisInvalidasException::new);

        Instant agora = Instant.now();
        JwtClaimsSet dados = JwtClaimsSet.builder()
                .issuer("bottle-store")
                .subject(perfil.getId().toString())   // o mesmo `sub` de antes
                .issuedAt(agora)
                .expiresAt(agora.plus(duracaoHoras, ChronoUnit.HOURS))
                .claim("nome", perfil.getNome())
                .build();

        JwsHeader cabecalho = JwsHeader.with(MacAlgorithm.HS256).build();
        return emissor.encode(JwtEncoderParameters.from(cabecalho, dados)).getTokenValue();
    }
}
```

> **Importante:** a recusa tem de ser a mesma para email que não existe e para password
> errada. Mensagens diferentes dizem a quem tenta quais os emails que existem.

O `JwtEncoder`, como bean na configuração de segurança:

```java
@Bean
public JwtEncoder emissorDeJwt() {
    return new NimbusJwtEncoder(new ImmutableSecret<>(chave()));
}

private SecretKey chave() {
    if (segredo == null || segredo.isBlank()) {
        throw new IllegalStateException("Falta AUTH_SEGREDO (ver backend/.env.example).");
    }
    return new SecretKeySpec(segredo.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
}
```

`NimbusJwtEncoder` e `ImmutableSecret` vêm do `spring-security-oauth2-jose`, que já entra
com o resource server.

## 5. O endpoint de entrada

Em `PerfilController`, ou num `AutenticacaoController` novo:

```java
@PostMapping("/api/auth/login")
public Map<String, String> entrar(@Valid @RequestBody CredenciaisPedido pedido) {
    return Map.of("token", servico.entrar(pedido.email(), pedido.password()));
}
```

Com `CredenciaisPedido` a validar que nenhum dos dois vem vazio, e
`CredenciaisInvalidasException` a dar **401** com `{codigo: "CREDENCIAIS_INVALIDAS"}` no
`TratadorGlobalDeErros` — a mesma forma dos outros erros.

Não é preciso endpoint de saída: o token é apátrida, e sair é apagá-lo no dispositivo.

## 6. Validar o nosso token em vez do do Supabase

Em `ConfiguracaoSeguranca`, substituir o `descodificadorDeJwt()`:

```java
@Bean
@ConditionalOnMissingBean(JwtDecoder.class)
public JwtDecoder descodificadorDeJwt() {
    NimbusJwtDecoder descodificador = NimbusJwtDecoder
            .withSecretKey(chave())
            .macAlgorithm(MacAlgorithm.HS256)
            .build();
    descodificador.setJwtValidator(JwtValidators.createDefaultWithIssuer("bottle-store"));
    return descodificador;
}
```

E abrir a porta da entrada, **antes** da linha que exige autenticação em `/api/**`:

```java
.requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
```

Pode apagar `app.auth.issuer` e `app.auth.jwks-uri`, e as variáveis `SUPABASE_*` do `.env`.

## 7. Não ficar fechado de fora

Neste ponto já ninguém entra: os perfis que existem não têm password. Um arranque que
trate disso, em `backend/src/main/java/com/bottlestore/auth/PrimeiroDono.java`:

```java
/**
 * Dá password ao primeiro dono, quando ainda não há nenhuma na loja.
 *
 * É a mesma ideia do "primeiro utilizador fica dono": sem isto, uma loja acabada
 * de migrar não tinha por onde começar. Corre uma vez e cala-se para sempre.
 */
@Component
public class PrimeiroDono implements ApplicationRunner {

    @Override
    public void run(ApplicationArguments argumentos) {
        if (perfis.existsByPasswordHashIsNotNull()) {
            return;   // a loja já tem quem entre
        }
        if (email.isBlank() || password.isBlank()) {
            log.warn("Nenhum perfil tem password. Defina AUTH_DONO_EMAIL e AUTH_DONO_SENHA.");
            return;
        }
        // procura o dono existente, ou cria um; grava email e encriptador.encode(password)
    }
}
```

No `.env`, só para o primeiro arranque:

```
AUTH_DONO_EMAIL=dono@bigbrother.co.mz
AUTH_DONO_SENHA=<escolha uma, com 10 ou mais caracteres>
```

Depois de entrar uma vez, **apague as duas linhas**: ficam no disco em claro, e já não
fazem falta.

## 8. Dar acesso aos outros

O `POST /api/profiles` pede hoje o `id` do Supabase. Passa a pedir **email e password**, e
o `id` passa a ser gerado pelo backend (`UUID.randomUUID()`). O `PerfilPedido` troca
`UUID id` por `String email` e `String password`.

Vale a pena acrescentar dois endpoints:

- `PUT /api/me/password` — cada um muda a sua, dando a antiga.
- `PUT /api/profiles/{id}/password` — o dono repõe a de quem a esqueceu. É isto que
  substitui a recuperação por email do Supabase.

## 9. Os testes do backend

Dois ficheiros param de compilar, e é bom sinal:

- `src/test/java/com/bottlestore/suporte/ChaveJwtDeTeste.java` — assina em ES256. Passa a
  assinar em **HS256** com o mesmo segredo dos testes, e o `descodificador()` idem.
- `SegurancaApiTest` — os testes "token de outro projeto" e "token expirado" continuam a
  fazer sentido; o de "token inventado" também.

Acrescente os que faltam: entrar com a password certa dá token; errada dá 401; um perfil
sem acesso não entra mesmo com a password certa.

**Ponto de controlo:** `./mvnw test` verde, e depois

```bash
curl -s -X POST localhost:8080/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"dono@bigbrother.co.mz","password":"..."}'
```

tem de devolver um token. Com ele:

```bash
curl -s localhost:8080/api/me -H "Authorization: Bearer <token>"
```

tem de devolver o perfil. Até aqui, nada do frontend precisa de existir.

---

## 10. O frontend

### `src/lib/sessao.ts` — novo, substitui `lib/supabase.ts`

Guarda o token no dispositivo e devolve-o a quem precisa:

```ts
const CHAVE = 'bottle-store.token';

export function guardarToken(token: string): void { /* localStorage, em try/catch */ }
export function tokenGuardado(): string | null { /* idem */ }
export function esquecerToken(): void { /* idem */ }
```

O `try/catch` não é decoração: em janela privada o `localStorage` rebenta ao ser lido.

### `src/lib/api.ts`

A função `cabecalhos()` deixa de perguntar ao Supabase:

```ts
const token = tokenGuardado();
if (token) {
  cabecalhos.Authorization = `Bearer ${token}`;
}
```

Desaparece o `ErroDeSessao` ligado ao Supabase — mas **mantenha-o** para o 401: quando a
API responde 401, o token expirou, e a app deve esquecê-lo e voltar ao ecrã de entrada.

### `src/features/auth/SessaoProvider.tsx`

- `entrar(email, password)` → `pedir('/auth/login', { metodo: 'POST', corpo: {...} })`,
  guarda o token, e carrega o perfil como já faz.
- `sair()` → `esquecerToken()` e limpar a cache.
- O arranque deixa de perguntar `supabase.auth.getSession()`: há token guardado? tenta
  `/me`; 401 → esquecer e mostrar a entrada.

### `src/features/auth/traducaoDeErros.ts`

Traduz mensagens do Supabase. Passa a traduzir o `codigo` da nossa API —
`CREDENCIAIS_INVALIDAS` → "Email ou password errados."

### `src/features/users/EcraDeUtilizadores.tsx`

O formulário "Dar acesso" pede o UID do Supabase. Passa a pedir **nome, email e password**,
e o aviso que explica o Supabase desaparece. É aqui que entra o botão de repor a password.

### Limpeza

```bash
cd frontend && npm uninstall @supabase/supabase-js
```

E fora do `.env.local`: `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.

---

## 11. Verificação final

1. `cd backend && ./mvnw test` — verde.
2. `cd frontend && npx vitest run && npm run build` — verde.
3. Arrancar os dois, entrar com o email e a password do passo 7.
4. **Desligar a internet da máquina** e recarregar a página. Tem de entrar à mesma: é este
   o teste que diz se o trabalho ficou feito.
5. Apagar `AUTH_DONO_EMAIL` e `AUTH_DONO_SENHA` do `.env`.

## O que isto não resolve

O **service worker** — a peça que faz a app abrir sem internet no telemóvel — continua a
exigir contexto seguro. `localhost` serve; `http://192.168.x.x` não. Para o balcão ficar
mesmo offline no telemóvel, falta HTTPS na rede local, com certificado próprio. É outro
trabalho, e independente deste.
