import Shell from './components/Shell';
import { UIProvider } from './state/ui';

export default function App() {
  return (
    <UIProvider>
      <Shell />
    </UIProvider>
  );
}
