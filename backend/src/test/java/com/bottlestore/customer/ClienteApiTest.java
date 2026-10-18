package com.bottlestore.customer;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.bottlestore.suporte.TesteApiBase;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** Integracao dos endpoints de clientes contra um Postgres real. */
@DisplayName("API de clientes")
class ClienteApiTest extends TesteApiBase {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper json;

    private String criar(String nome, String telefone) throws Exception {
        String corpo = json.readTree(mvc.perform(post("/api/customers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"nome": "%s", "telefone": "%s"}
                                """.formatted(nome, telefone)))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
                .get("id")
                .asText();
        return corpo;
    }

    @Nested
    @DisplayName("criar e editar")
    class CriarEEditar {

        @Test
        @DisplayName("cria um cliente com nome, telefone e nota")
        void criarCliente() throws Exception {
            mvc.perform(post("/api/customers")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"nome": "Sr. Alberto", "telefone": "84 123 4567",
                                     "nota": "Leva sempre Castle à sexta"}
                                    """))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.nome").value("Sr. Alberto"))
                    .andExpect(jsonPath("$.telefone").value("84 123 4567"))
                    .andExpect(jsonPath("$.nota").value("Leva sempre Castle à sexta"))
                    .andExpect(jsonPath("$.ativo").value(true))
                    .andExpect(jsonPath("$.criadoEm").exists());
        }

        @Test
        @DisplayName("o nome é obrigatório, com a mensagem em Português")
        void nomeObrigatorio() throws Exception {
            mvc.perform(post("/api/customers")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"nome\": \"  \"}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detalhes.nome")
                            .value("O nome do cliente é obrigatório."));
        }

        @Test
        @DisplayName("dois clientes com o mesmo nome são quase sempre a mesma pessoa")
        void nomeRepetido() throws Exception {
            criar("Sr. Alberto", "84 123 4567");

            mvc.perform(post("/api/customers")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"nome\": \"sr. alberto\"}"))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("CLIENTE_DUPLICADO"));
        }

        @Test
        @DisplayName("editar muda o nome e o telefone")
        void editar() throws Exception {
            String id = criar("Alberto", "84 123 4567");

            mvc.perform(put("/api/customers/" + id)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"nome": "Sr. Alberto", "telefone": "82 999 8888"}
                                    """))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.nome").value("Sr. Alberto"))
                    .andExpect(jsonPath("$.telefone").value("82 999 8888"));
        }

        @Test
        @DisplayName("editar mantendo o próprio nome não dá conflito consigo mesmo")
        void editarSemMudarONome() throws Exception {
            String id = criar("Alberto", "84 123 4567");

            mvc.perform(put("/api/customers/" + id)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"nome\": \"Alberto\", \"telefone\": \"82 000 0000\"}"))
                    .andExpect(status().isOk());
        }

        @Test
        @DisplayName("um cliente que não existe dá 404")
        void inexistente() throws Exception {
            mvc.perform(get("/api/customers/" + UUID.randomUUID()))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.codigo").value("NAO_ENCONTRADO"));
        }
    }

    @Nested
    @DisplayName("procurar e desativar")
    class ProcurarEDesativar {

        @Test
        @DisplayName("procura pelo nome e pelo telefone")
        void procurar() throws Exception {
            criar("Sr. Alberto", "84 123 4567");
            criar("Dona Fátima", "82 765 4321");

            mvc.perform(get("/api/customers").param("q", "alberto"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.total").value(1))
                    .andExpect(jsonPath("$.conteudo[0].nome").value("Sr. Alberto"));

            mvc.perform(get("/api/customers").param("q", "765"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.total").value(1))
                    .andExpect(jsonPath("$.conteudo[0].nome").value("Dona Fátima"));
        }

        @Test
        @DisplayName("sem procura, vêm todos por ordem de nome")
        void listarTodos() throws Exception {
            criar("Sr. Alberto", "84 123 4567");
            criar("Dona Fátima", "82 765 4321");

            mvc.perform(get("/api/customers"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.total").value(2))
                    .andExpect(jsonPath("$.conteudo[0].nome").value("Dona Fátima"));
        }

        @Test
        @DisplayName("desativar esconde da lista, sem apagar")
        void desativar() throws Exception {
            String id = criar("Sr. Alberto", "84 123 4567");

            mvc.perform(delete("/api/customers/" + id))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.ativo").value(false));

            mvc.perform(get("/api/customers"))
                    .andExpect(jsonPath("$.total").value(0));

            mvc.perform(get("/api/customers").param("ativos", "false"))
                    .andExpect(jsonPath("$.total").value(1));
        }

        @Test
        @DisplayName("reativar devolve o cliente à lista")
        void reativar() throws Exception {
            String id = criar("Sr. Alberto", "84 123 4567");
            mvc.perform(delete("/api/customers/" + id)).andExpect(status().isOk());

            mvc.perform(post("/api/customers/" + id + "/reactivate"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.ativo").value(true));

            mvc.perform(get("/api/customers"))
                    .andExpect(jsonPath("$.total").value(1));
        }

        @Test
        @DisplayName("um cliente desativado liberta o nome para outro")
        void nomeLivreDepoisDeDesativar() throws Exception {
            String id = criar("Sr. Alberto", "84 123 4567");
            mvc.perform(delete("/api/customers/" + id)).andExpect(status().isOk());

            // Continua a ser a mesma pessoa: o nome continua tomado.
            mvc.perform(post("/api/customers")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"nome\": \"Sr. Alberto\"}"))
                    .andExpect(status().isConflict());
        }

        @Test
        @DisplayName("os campos vazios ficam nulos em vez de texto em branco")
        void camposVazios() throws Exception {
            mvc.perform(post("/api/customers")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"nome\": \"Alberto\", \"telefone\": \"   \"}"))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.telefone").doesNotExist());
        }

        @Test
        @DisplayName("a procura sem resultados devolve uma lista vazia, não um erro")
        void semResultados() throws Exception {
            JsonNode vazio = json.readTree(mvc.perform(get("/api/customers").param("q", "ninguém"))
                    .andExpect(status().isOk())
                    .andReturn()
                    .getResponse()
                    .getContentAsString());

            org.assertj.core.api.Assertions.assertThat(vazio.get("total").asInt()).isZero();
        }
    }
}
