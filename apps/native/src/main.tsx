import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initBench } from '@agent-ui-bench/fixtures';
import { App } from './App.tsx';
import './styles.css';

initBench('native');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
