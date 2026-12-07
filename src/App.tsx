import { Routes, Route } from 'react-router'
import Home from './pages/Home'
import Rating from './pages/Rating'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/rating" element={<Rating />} />
    </Routes>
  )
}
