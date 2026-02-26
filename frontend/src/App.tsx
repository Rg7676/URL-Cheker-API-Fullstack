import { DashboardPage } from './pages/DashboardPage';

function App(): JSX.Element {
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 md:px-6">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-cyan-600">Fullstack Monitor</p>
            <h1 className="text-xl font-semibold text-ink">URL Checker Dashboard</h1>
          </div>
        </div>
      </header>

      <DashboardPage />
    </div>
  );
}

export default App;
