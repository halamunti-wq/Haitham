import { useState, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import LoginPage from "./pages/LoginPage";
import WorkerDashboard from "./pages/WorkerDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import ProfilePage from "./pages/ProfilePage";
import { Toaster } from "./components/ui/sonner";
import "./App.css";

// Helper function to apply theme
const applyTheme = (theme) => {
  if (theme === "dark") {
    document.documentElement.classList.add("dark");
  } else {
    document.documentElement.classList.remove("dark");
  }
};

function App() {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);

  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    if (savedToken && savedUser) {
      const parsedUser = JSON.parse(savedUser);
      setToken(savedToken);
      setUser(parsedUser);
      // Apply saved theme preference on app load
      if (parsedUser.preferences?.theme) {
        applyTheme(parsedUser.preferences.theme);
      }
    }
  }, []);

  const handleLogin = (token, user) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    setToken(token);
    setUser(user);
    // Apply theme on login
    if (user.preferences?.theme) {
      applyTheme(user.preferences.theme);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
  };

  return (
    <BrowserRouter>
      <Toaster position="top-right" richColors />
      <Routes>
        <Route 
          path="/login" 
          element={!token ? <LoginPage onLogin={handleLogin} /> : <Navigate to="/" />} 
        />
        <Route 
          path="/" 
          element={
            !token ? <Navigate to="/login" /> :
            user?.role === "admin" ? <AdminDashboard user={user} token={token} onLogout={handleLogout} /> :
            <WorkerDashboard user={user} token={token} onLogout={handleLogout} />
          } 
        />
        <Route 
          path="/profile" 
          element={!token ? <Navigate to="/login" /> : <ProfilePage user={user} token={token} onLogout={handleLogout} />} 
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
