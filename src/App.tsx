import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import Board from './pages/Board.tsx';
import CreateBoard from './pages/CreateBoard.tsx';
import Host from './pages/Host.tsx';
import Join from './pages/Join.tsx';
import Landing from './pages/Landing.tsx';
import NotFound from './pages/NotFound.tsx';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/new" element={<CreateBoard />} />
        <Route path="/j/:code" element={<Join />} />
        <Route path="/board/:code" element={<Board />} />
        <Route path="/host/:code" element={<Host />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}
