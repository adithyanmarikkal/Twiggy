import { useState } from "react";
import { login, register, setToken } from "../api";

const DIET_OPTIONS = ["nonveg", "veg", "jain", "eggetarian"];

export default function AuthForm({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [city, setCity] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [diet, setDiet] = useState("nonveg");
  const [allergens, setAllergens] = useState("");
  const [defaultBudget, setDefaultBudget] = useState("500");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (mode === "register") {
        await register({
          email,
          password,
          full_name: fullName,
          city: city.trim() || null,
          delivery_address: deliveryAddress.trim() || null,
          diet,
          allergens: allergens
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
          default_budget: defaultBudget === "" ? 500 : Number(defaultBudget),
        });
      }

      const tokenData = await login(email, password);
      setToken(tokenData.access_token);
      await onAuthenticated();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="panel">
      <div className="tabs">
        <button
          type="button"
          className={mode === "login" ? "active" : ""}
          onClick={() => {
            setMode("login");
            setError("");
          }}
        >
          Login
        </button>
        <button
          type="button"
          className={mode === "register" ? "active" : ""}
          onClick={() => {
            setMode("register");
            setError("");
          }}
        >
          Register
        </button>
      </div>

      <form onSubmit={handleSubmit} className="stack">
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
            minLength={mode === "register" ? 8 : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === "register" ? "Min 8 characters" : ""}
          />
        </label>

        {mode === "register" && (
          <>
            <label>
              Full Name
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </label>

            <label>
              City
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Bengaluru"
              />
            </label>

            <label>
              Delivery Address
              <input
                type="text"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
              />
            </label>

            <label>
              Diet
              <select value={diet} onChange={(e) => setDiet(e.target.value)}>
                {DIET_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Allergens (comma-separated)
              <input
                type="text"
                value={allergens}
                onChange={(e) => setAllergens(e.target.value)}
                placeholder="e.g. peanuts, dairy"
              />
            </label>

            <label>
              Default Budget
              <input
                type="number"
                min="0"
                step="1"
                value={defaultBudget}
                onChange={(e) => setDefaultBudget(e.target.value)}
              />
            </label>
          </>
        )}

        {error && <p className="error">{error}</p>}

        <button type="submit" disabled={loading}>
          {loading
            ? "Please wait..."
            : mode === "login"
              ? "Login"
              : "Register & Login"}
        </button>
      </form>
    </div>
  );
}
