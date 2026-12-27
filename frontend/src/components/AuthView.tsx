import { useState } from "react";
import { AlertCircle, Bot, Eye, EyeOff } from "lucide-react";
import { login, register } from "../api";
import { SUPPORTED_CITIES, type DietType } from "../types";

interface AuthViewProps {
  onAuthenticated: () => Promise<void>;
}

const COMMON_ALLERGENS = [
  "Peanut",
  "Tree nuts",
  "Dairy",
  "Gluten",
  "Soy",
  "Egg",
  "Sesame",
  "Shellfish",
];

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [city, setCity] = useState<string>("Bengaluru");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [diet, setDiet] = useState<DietType>("veg");
  const [selectedAllergens, setSelectedAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState("500");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleAllergen = (item: string) => {
    const key = item.toLowerCase();
    setSelectedAllergens((prev) =>
      prev.includes(key) ? prev.filter((a) => a !== key) : [...prev, key],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "register") {
        await register({
          email,
          password,
          full_name: fullName,
          city,
          delivery_address: deliveryAddress || undefined,
          diet,
          allergens: selectedAllergens,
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
            <Bot size={24} />
          </div>
          <div>
            <h1>Genie</h1>
            <p className="muted small">AI food ordering assistant by Twiggy</p>
          </div>
        </div>

        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={mode === "login" ? "active" : ""}
            onClick={() => {
              setMode("login");
              setError(null);
            }}
          >
            Log in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            className={mode === "register" ? "active" : ""}
            onClick={() => {
              setMode("register");
              setError(null);
            }}
          >
            Sign up
          </button>
        </div>

        {error && (
          <div className="alert-error" role="alert">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          {mode === "register" && (
            <label>
              Full name
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ananya Rao"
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
            <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                style={{ width: "100%", paddingRight: "2.5rem" }}
              />
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowPassword((v) => !v)}
                aria-label="Toggle password visibility"
                style={{ position: "absolute", right: "0.35rem" }}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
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
                  Default budget (₹)
                  <input
                    type="number"
                    min={0}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                  />
                </label>
              </div>

              <label>
                Delivery address
                <input
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="100 Feet Road, Indiranagar"
                />
              </label>

              <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                <span style={{ fontSize: "14px", fontWeight: 600 }}>Diet preference</span>
                <div className="segmented-control">
                  {(
                    [
                      ["veg", "Veg"],
                      ["jain", "Jain"],
                      ["eggetarian", "Eggetarian"],
                      ["nonveg", "Non-veg"],
                    ] as [DietType, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      className={diet === val ? "active" : ""}
                      onClick={() => setDiet(val)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                <span style={{ fontSize: "14px", fontWeight: 600 }}>
                  Allergens to exclude
                </span>
                <div className="chip-group">
                  {COMMON_ALLERGENS.map((item) => {
                    const selected = selectedAllergens.includes(item.toLowerCase());
                    return (
                      <button
                        key={item}
                        type="button"
                        className={`filter-chip ${selected ? "selected" : ""}`}
                        onClick={() => toggleAllergen(item)}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <button type="submit" className="btn-primary full-width" disabled={loading}>
            {loading
              ? "Please wait..."
              : mode === "login"
                ? "Log in to Genie"
                : "Create account"}
          </button>
        </form>

        <p className="auth-footer-note">
          Available across Bengaluru, Mumbai, Delhi, Hyderabad, Pune &amp; Chennai
        </p>
      </div>
    </div>
  );
}
