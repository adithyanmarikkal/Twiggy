import { useState } from "react";
import { Check, LogOut, Save, ShieldCheck } from "lucide-react";
import { updateProfile } from "../api";
import { SUPPORTED_CITIES, type DietType, type UserProfile } from "../types";

interface ProfileViewProps {
  profile: UserProfile;
  onProfileUpdated: (profile: UserProfile) => void;
  onLogout: () => void;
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
  const [selectedAllergens, setSelectedAllergens] = useState<string[]>(
    profile.allergens.map((a) => a.toLowerCase()),
  );
  const [budget, setBudget] = useState(String(profile.default_budget));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleAllergen = (item: string) => {
    const key = item.toLowerCase();
    setSelectedAllergens((prev) =>
      prev.includes(key) ? prev.filter((a) => a !== key) : [...prev, key],
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const updated = await updateProfile({
        full_name: fullName.trim(),
        city,
        delivery_address: deliveryAddress.trim(),
        diet,
        allergens: selectedAllergens,
        default_budget: Number(budget) || 0,
      });
      onProfileUpdated(updated);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save preferences");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="profile-container">
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
        <div className="row-between">
          <div>
            <h2>Profile &amp; dietary guardrails</h2>
            <p className="muted small">
              Set your delivery location, dietary preference, allergens, and default budget.
            </p>
          </div>
          <button type="button" className="btn-reject" onClick={onLogout}>
            <LogOut size={15} />
            Log out
          </button>
        </div>

        {saved && <div className="alert-success">Preferences saved successfully.</div>}
        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handleSave} className="auth-form">
          <div className="grid-2">
            <label>
              Full name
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
            Delivery address
            <input
              type="text"
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              placeholder="Flat 402, 100 Feet Road, Indiranagar"
            />
          </label>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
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

          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            <div className="row-between">
              <span style={{ fontSize: "14px", fontWeight: 600 }}>
                Allergens to exclude
              </span>
              <span className="muted small">{selectedAllergens.length} selected</span>
            </div>
            <div className="chip-group">
              {COMMON_ALLERGENS.map((item) => {
                const selected = selectedAllergens.includes(item.toLowerCase());
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={selected}
                    className={`filter-chip ${selected ? "selected" : ""}`}
                    onClick={() => toggleAllergen(item)}
                  >
                    {selected && <Check size={14} />}
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          <label>
            Default budget (₹)
            <input
              type="number"
              min={0}
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
            <span className="muted small">
              Orders above ₹2,000 always ask for extra confirmation.
            </span>
          </label>

          <div className="guardrail-banner">
            <ShieldCheck size={18} />
            <span>
              Genie will never add food that breaks your diet or contains your excluded
              allergens.
            </span>
          </div>

          <button type="submit" className="btn-primary" disabled={saving}>
            <Save size={16} />
            {saving ? "Saving..." : "Save preferences"}
          </button>
        </form>
      </div>
    </div>
  );
}
