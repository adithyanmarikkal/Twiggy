import { useState } from "react";
import { updateMe } from "../api";

const DIET_OPTIONS = ["nonveg", "veg", "jain", "eggetarian"];

export default function ProfileEditor({ user, onUpdated, onClose }) {
  const [fullName, setFullName] = useState(user.full_name || "");
  const [city, setCity] = useState(user.city || "");
  const [deliveryAddress, setDeliveryAddress] = useState(
    user.delivery_address || ""
  );
  const [diet, setDiet] = useState(user.diet || "nonveg");
  const [allergens, setAllergens] = useState((user.allergens || []).join(", "));
  const [defaultBudget, setDefaultBudget] = useState(
    String(user.default_budget ?? 500)
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSaved(false);
    setLoading(true);

    try {
      const updated = await updateMe({
        full_name: fullName.trim(),
        city: city.trim() || null,
        delivery_address: deliveryAddress.trim() || null,
        diet,
        allergens: allergens
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
        default_budget: Number(defaultBudget),
      });
      onUpdated(updated);
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="panel">
      <div className="row-between">
        <h2>Profile</h2>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>

      <form onSubmit={handleSubmit} className="stack">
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
          />
        </label>

        <label>
          Default Budget
          <input
            type="number"
            min="0"
            step="1"
            required
            value={defaultBudget}
            onChange={(e) => setDefaultBudget(e.target.value)}
          />
        </label>

        {error && <p className="error">{error}</p>}
        {saved && <p className="success">Profile updated.</p>}

        <button type="submit" disabled={loading}>
          {loading ? "Saving..." : "Save Profile"}
        </button>
      </form>
    </div>
  );
}
