import { useState } from "react";
import { LogOut, Save } from "lucide-react";
import { updateProfile } from "../api";
import { SUPPORTED_CITIES, type DietType, type UserProfile } from "../types";

interface ProfileViewProps {
  profile: UserProfile;
  onProfileUpdated: (profile: UserProfile) => void;
  onLogout: () => void;
}

export function ProfileView({
  profile,
  onProfileUpdated,
  onLogout,
}: ProfileViewProps) {
  const [fullName, setFullName] = useState(profile.full_name);
  const [city, setCity] = useState(profile.city || "Bengaluru");
  const [deliveryAddress, setDeliveryAddress] = useState(
    profile.delivery_address || "",
  );
  const [diet, setDiet] = useState<DietType>(profile.diet);
  const [allergensText, setAllergensText] = useState(
    profile.allergens.join(", "),
  );
  const [budget, setBudget] = useState(String(profile.default_budget));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const allergens = allergensText
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const updated = await updateProfile({
        full_name: fullName.trim(),
        city,
        delivery_address: deliveryAddress.trim(),
        diet,
        allergens,
        default_budget: Number(budget) || 0,
      });
      onProfileUpdated(updated);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card profile-card">
      <div className="row-between">
        <div>
          <h2>Profile &amp; Dietary Settings</h2>
          <p className="muted small">{profile.email}</p>
        </div>
        <button type="button" className="btn-reject" onClick={onLogout}>
          <LogOut size={15} />
          Sign Out
        </button>
      </div>

      {saved && <div className="alert-success">Profile updated successfully.</div>}
      {error && <div className="alert-error">{error}</div>}

      <form onSubmit={handleSave} className="auth-form">
        <div className="grid-2">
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
            <select value={city} onChange={(e) => setCity(e.target.value)}>
              {SUPPORTED_CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label>
          Delivery Address
          <input
            type="text"
            value={deliveryAddress}
            onChange={(e) => setDeliveryAddress(e.target.value)}
            placeholder="Your street address"
          />
        </label>

        <div className="grid-2">
          <label>
            Dietary Preference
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

        <label>
          Allergens (comma-separated)
          <input
            type="text"
            value={allergensText}
            onChange={(e) => setAllergensText(e.target.value)}
            placeholder="peanuts, dairy, gluten"
          />
        </label>

        <button type="submit" className="btn-primary" disabled={saving}>
          <Save size={16} />
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </form>
    </div>
  );
}
