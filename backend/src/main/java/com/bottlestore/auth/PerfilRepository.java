package com.bottlestore.auth;

import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PerfilRepository extends JpaRepository<Perfil, UUID> {

    Page<Perfil> findAllByOrderByNomeAsc(Pageable paginacao);
}
