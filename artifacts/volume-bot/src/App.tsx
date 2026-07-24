import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Route, Switch, Router as WouterRouter } from 'wouter';
import { Toaster } from 'sonner';

import Dashboard from '@/pages/dashboard';
import Tokens from '@/pages/tokens';
import Wallets from '@/pages/wallets';
import Config from '@/pages/config';
import Transactions from '@/pages/transactions';
import Layout from '@/components/layout/Layout';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

function NotFound() {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="text-center font-mono">
        <h1 className="text-4xl font-bold text-primary mb-2">404</h1>
        <p className="text-muted-foreground">SYSTEM_NOT_FOUND</p>
      </div>
    </div>
  );
}

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/tokens" component={Tokens} />
        <Route path="/wallets" component={Wallets} />
        <Route path="/config" component={Config} />
        <Route path="/transactions" component={Transactions} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <WouterRouter base={import.meta.env.BASE_URL?.replace(/\/$/, '') || ''}>
        <Router />
      </WouterRouter>
      <Toaster theme="dark" position="bottom-right" className="font-mono text-xs" />
    </QueryClientProvider>
  );
}

export default App;
