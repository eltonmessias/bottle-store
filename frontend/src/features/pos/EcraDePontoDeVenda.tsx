import { Aviso } from '../../components/Aviso';
import { useSessao } from '../auth/useSessao';

/** O balcão. O carrinho, o pagamento e o recibo chegam na Fase 7. */
export function EcraDePontoDeVenda() {
  const { perfil } = useSessao();

  return (
    <section>
      <h1>Balcão</h1>
      <p>Olá, {perfil?.nome}.</p>
      <Aviso>
        O registo de vendas — procurar produto, escolher nível, carrinho, desconto, pagamento e
        recibo — chega na Fase 7.
      </Aviso>
    </section>
  );
}
