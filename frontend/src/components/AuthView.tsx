import { useState } from "react";
import { Sparkles, UtensilsCrossed } from "lucide-react";
import { login, register } from "../api";
import { SUPPORTED_CITIES, type DietType } from "../types";

interface AuthViewProps {
  onAuthenticated: () => Promise<void>;
}

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [city, setCity] = useState<string>("Bengaluru");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [diet, setDiet] = useState<DietType>("veg");
  const [allergensText, setAllergensText] = useState("");
  const [budget, setBudget] = useState("500");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "register") {
        const allergens = allergensText
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        await register({
          email,
          password,
          full_name: fullName,
          city,
          delivery_address: deliveryAddress || undefined,
          diet,
          allergens,
          default_budget: Number(budget) || 500,
        });
      }
      await login(email, password);
      await onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-icon">
            <UtensilsCrossed size={24} />
          </div>
          <div>
            <h1>Twiggy</h1>
            <p className="muted">AI-powered food discovery & ordering</p>
          </div>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={mode === "login" ? "active" : ""}
            onClick={() => {
              setMode("login");
              setError(null);
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={mode === "register" ? "active" : ""}
            onClick={() => {
              setMode("register");
              setError(null);
            }}
          >
            Create Account
          </button>
        </div>

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="auth-form">
          {mode === "register" && (
            <label>
              Full Name
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Aarav Sharma"
              />
            </label>
          )}

          <label>
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </label>

          <label>
            Password
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
            />
          </label>

          {mode === "register" && (
            <>
              <div className="grid-2">
                <label>
                  City
                  <select value={city} onChange={(e) => setCity(e.target.value)}>
                    {SUPPORTED_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Diet Preference
                  <select
                    value={diet}
                    onChange={(e) => setDiet(e.target.value as DietType)}
                  >
                    <option value="veg">Vegetarian</option>
                    <option value="jain">Jain</option>
                    <option value="eggetarian">Eggetarian</option>
                    <option value="nonveg">Non-Veg</option>
                  </select>
                </label>
              </div>

              <label>
                Delivery Address
                <input
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="12 MG Road, Indiranagar"
                />
              </label>

              <div className="grid-2">
                <label>
                  Allergens (comma-separated)
                  <input
                    type="text"
                    value={allergensText}
                    onChange={(e) => setAllergensText(e.target.value)}
                    placeholder="peanuts, dairy"
                  />
                </label>

                <label>
                  Default Budget (₹)
                  <input
                    type="number"
                    min={0}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                  />
                </label>
              </div>
            </>
          )}

          <button type="submit" className="btn-primary" disabled={loading}>
            <Sparkles size={16} />
            {loading
              ? "Please wait..."
              : mode === "login"
                ? "Sign In to Twiggy"
                : "Create Account"}
          </button>
        </form>
      </div>
    </div>
  );
}
