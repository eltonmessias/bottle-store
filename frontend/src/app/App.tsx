import { Navigate, Route, Routes } from 'react-router-dom';
import { EcraDeCaixa } from '../features/cash/EcraDeCaixa';
import { EcraDeFiado } from '../features/credit/EcraDeFiado';
import { EcraDeClientes } from '../features/customers/EcraDeClientes';
import { EcraDeProdutos } from '../features/products/EcraDeProdutos';
import { EcraDePontoDeVenda } from '../features/pos/EcraDePontoDeVenda';
import { EcraDeRelatorios } from '../features/reports/EcraDeRelatorios';
import { EcraDeVendas } from '../features/sales/EcraDeVendas';
import { EcraDeStock } from '../features/stock/EcraDeStock';
import { EcraDeUtilizadores } from '../features/users/EcraDeUtilizadores';
import { EcraDeEstilos } from '../estilos/EcraDeEstilos';
import { Layout } from './Layout';
import { RotaProtegida } from './RotaProtegida';

/** Rotas da aplicação. O balcão é a página inicial: é onde se passa o dia. */
export function App() {
  return (
    <Routes>
      <Route
        element={
          <RotaProtegida>
            <Layout />
          </RotaProtegida>
        }
      >
        <Route index element={<EcraDePontoDeVenda />} />
        <Route
          path="vendas"
          element={
            <RotaProtegida permissao="vendas">
              <EcraDeVendas />
            </RotaProtegida>
          }
        />
        <Route
          path="produtos"
          element={
            <RotaProtegida permissao="catalogo">
              <EcraDeProdutos />
            </RotaProtegida>
          }
        />
        <Route
          path="stock"
          element={
            <RotaProtegida permissao="stock">
              <EcraDeStock />
            </RotaProtegida>
          }
        />
        <Route
          path="clientes"
          element={
            <RotaProtegida permissao="clientes">
              <EcraDeClientes />
            </RotaProtegida>
          }
        />
        <Route
          path="fiado"
          element={
            <RotaProtegida permissao="fiado">
              <EcraDeFiado />
            </RotaProtegida>
          }
        />
        <Route
          path="relatorios"
          element={
            <RotaProtegida permissao="relatorios">
              <EcraDeRelatorios />
            </RotaProtegida>
          }
        />
        <Route
          path="utilizadores"
          element={
            <RotaProtegida permissao="utilizadores">
              <EcraDeUtilizadores />
            </RotaProtegida>
          }
        />
        <Route
          path="caixa"
          element={
            <RotaProtegida permissao="caixa">
              <EcraDeCaixa />
            </RotaProtegida>
          }
        />
      </Route>

      {/* Catálogo do sistema de design: ajuda a manter a interface coerente.
          Só em desenvolvimento, e fora do Layout por não precisar de sessão. */}
      {import.meta.env.DEV && (
        <Route
          path="/estilos"
          element={
            <div className="conteudo">
              <EcraDeEstilos />
            </div>
          }
        />
      )}

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
