import { QueryClientProvider } from '@tanstack/react-query';
import { Navigate, Route, Routes } from 'react-router-dom';
import { queryClient } from './queryClient';
import { ROUTES } from './routes';
import { LandingPage } from '../routes/LandingPage';

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Routes>
        <Route path={ROUTES.home} element={<LandingPage />} />
        <Route path="*" element={<Navigate to={ROUTES.home} replace />} />
      </Routes>
    </QueryClientProvider>
  );
}
