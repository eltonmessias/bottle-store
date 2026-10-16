import { Navigate, Route, Routes } from 'react-router-dom';
import { EcraDeProdutos } from '../features/products/EcraDeProdutos';
import { EcraDePontoDeVenda } from '../features/pos/EcraDePontoDeVenda';
import { EcraDeRelatorios } from '../features/reports/EcraDeRelatorios';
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
        <Route path="produtos" element={<EcraDeProdutos />} />
        <Route
          path="relatorios"
          element={
            <RotaProtegida apenasDono>
              <EcraDeRelatorios />
            </RotaProtegida>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
