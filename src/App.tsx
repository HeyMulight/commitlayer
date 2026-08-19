import { Routes, Route } from "react-router";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import Create from "./pages/Create";
import Explore from "./pages/Explore";
import CommitmentDetail from "./pages/CommitmentDetail";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/create" element={<Create />} />
        <Route path="/explore" element={<Explore />} />
        <Route path="/commitment/:address" element={<CommitmentDetail />} />
      </Route>
    </Routes>
  );
}
